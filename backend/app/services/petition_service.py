import math
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AuthorizationError, NotFoundError, ValidationAppError
from app.models.assignment import Assignment
from app.models.category import Category
from app.models.document import Document
from app.models.enums import PetitionStatus, TERMINAL_STATUSES, UserRole
from app.models.petition import Petition, PetitionSequence
from app.models.status_history import StatusHistory
from app.models.user import User
from app.schemas.petition import (
    PetitionCreate,
    PetitionUpdate,
    RemarkRequest,
    StatusUpdateRequest,
)
from app.services.audit_service import record_audit_event
from app.services.notification_service import create_notification
from app.services.workflow_service import (
    calculate_pending_days,
    ensure_utc,
    get_allowed_next_statuses,
    get_evaluation_reference_date,
    is_petition_overdue,
    validate_status_transition,
)


def generate_reference_number(db: Session, year: int) -> str:
    """Safely generate the next unique JS-YYYY-NNNNNN reference inside a DB transaction."""
    bind = db.get_bind()
    use_for_update = bind is not None and bind.dialect.name != "sqlite"

    stmt = select(PetitionSequence).where(PetitionSequence.year == year)
    if use_for_update:
        stmt = stmt.with_for_update()

    seq = db.execute(stmt).scalar_one_or_none()
    if seq is None:
        try:
            with db.begin_nested():
                seq = PetitionSequence(year=year, last_number=0)
                db.add(seq)
                db.flush()
        except IntegrityError:
            seq = db.execute(stmt).scalar_one()

    # Guard against pre-seeded references higher than sequence counter
    prefix = f"JS-{year}-"
    existing_refs = (
        db.execute(
            select(Petition.reference_number).where(Petition.reference_number.like(f"{prefix}%"))
        )
        .scalars()
        .all()
    )
    max_existing = seq.last_number
    for ref in existing_refs:
        try:
            num = int(ref.split("-")[-1])
            if num > max_existing:
                max_existing = num
        except ValueError:
            continue

    next_number = max_existing + 1
    seq.last_number = next_number
    db.flush()
    return f"JS-{year}-{next_number:06d}"


def get_active_assignment(db: Session, petition_id: uuid.UUID) -> Optional[Assignment]:
    return db.execute(
        select(Assignment)
        .options(selectinload(Assignment.official), selectinload(Assignment.assigner))
        .where(Assignment.petition_id == petition_id, Assignment.ended_at.is_(None))
        .order_by(Assignment.assigned_at.desc())
    ).scalar_one_or_none()


def assert_petition_access(db: Session, petition: Petition, current_user: User) -> None:
    """Enforce server-side access control on a specific petition record."""
    if current_user.role in {UserRole.ADMINISTRATOR.value, UserRole.OFFICE_STAFF.value}:
        return

    active_assignment = get_active_assignment(db, petition.id)
    if active_assignment is None or active_assignment.official_id != current_user.id:
        raise AuthorizationError("You are only permitted to access petitions assigned to you.")


def serialize_petition_summary(
    petition: Petition,
    *,
    category: Category,
    active_assignment: Optional[Assignment],
    evaluation_now: datetime,
) -> Dict[str, Any]:
    pending_days = calculate_pending_days(
        petition.registered_at, evaluation_now, petition.resolved_at
    )
    overdue = is_petition_overdue(petition.status, pending_days, category.pending_threshold_days)
    return {
        "id": petition.id,
        "reference_number": petition.reference_number,
        "petitioner_name": petition.petitioner_name,
        "contact_information": petition.contact_information,
        "district": petition.district,
        "taluk": petition.taluk,
        "village": petition.village,
        "subject": petition.subject,
        "category_id": petition.category_id,
        "category_name": category.name,
        "status": petition.status,
        "priority": petition.priority,
        "assigned_official_id": active_assignment.official_id if active_assignment else None,
        "assigned_official_name": (
            active_assignment.official.name
            if active_assignment and active_assignment.official
            else None
        ),
        "pending_days": pending_days,
        "threshold_days": category.pending_threshold_days,
        "is_overdue": overdue,
        "registered_at": petition.registered_at,
        "resolved_at": petition.resolved_at,
        "updated_at": petition.updated_at,
    }


def create_petition(
    db: Session,
    *,
    payload: PetitionCreate,
    current_user: User,
    ip_address: Optional[str] = None,
) -> Petition:
    category = db.get(Category, payload.category_id)
    if category is None or not category.active:
        raise ValidationAppError("Selected petition category does not exist or is inactive.")

    registered_at = (
        ensure_utc(payload.submission_date)
        if payload.submission_date is not None
        else datetime.now(timezone.utc)
    )
    ref_number = generate_reference_number(db, registered_at.year)

    petition = Petition(
        reference_number=ref_number,
        petitioner_name=payload.petitioner_name.strip(),
        contact_information=payload.contact_information.strip(),
        address=payload.address.strip(),
        district=payload.district.strip(),
        taluk=payload.taluk.strip(),
        village=payload.village.strip(),
        subject=payload.subject.strip(),
        description=payload.description.strip(),
        category_id=category.id,
        status=PetitionStatus.REGISTERED.value,
        priority=payload.priority.value,
        registration_remarks=payload.registration_remarks.strip()
        if payload.registration_remarks
        else None,
        ai_suggested_category=payload.ai_suggested_category,
        ai_confidence=payload.ai_confidence,
        ai_prediction_source=payload.ai_prediction_source,
        ocr_reviewed=payload.ocr_reviewed,
        registered_at=registered_at,
        created_by=current_user.id,
        updated_at=registered_at,
    )
    db.add(petition)
    db.flush()

    if payload.document_ids:
        docs = (
            db.execute(select(Document).where(Document.id.in_(payload.document_ids)))
            .scalars()
            .all()
        )
        found_ids = {doc.id for doc in docs}
        missing = [str(did) for did in payload.document_ids if did not in found_ids]
        if missing:
            raise ValidationAppError(f"Referenced document IDs not found: {', '.join(missing)}")
        for doc in docs:
            if doc.petition_id is not None and doc.petition_id != petition.id:
                raise ValidationAppError(
                    f"Document '{doc.original_filename}' is already attached to another petition."
                )
            doc.petition_id = petition.id

    db.add(
        StatusHistory(
            petition_id=petition.id,
            previous_status=None,
            new_status=PetitionStatus.REGISTERED.value,
            remarks=payload.registration_remarks.strip()
            if payload.registration_remarks
            else "Petition registered and verified by office staff.",
            changed_by=current_user.id,
            changed_at=registered_at,
        )
    )

    record_audit_event(
        db,
        actor_id=current_user.id,
        action="PETITION_REGISTERED",
        entity_type="petition",
        entity_id=str(petition.id),
        metadata={
            "reference_number": petition.reference_number,
            "category": category.name,
            "priority": petition.priority,
            "ocr_reviewed": petition.ocr_reviewed,
        },
        ip_address=ip_address,
        occurred_at=registered_at,
    )

    # Notify administrators of newly registered petition
    admins = (
        db.execute(
            select(User).where(User.role == UserRole.ADMINISTRATOR.value, User.active.is_(True))
        )
        .scalars()
        .all()
    )
    for admin in admins:
        if admin.id != current_user.id:
            create_notification(
                db,
                recipient_id=admin.id,
                title=f"New Petition Registered: {petition.reference_number}",
                message=f"'{petition.subject}' ({category.name}) registered by {current_user.name}.",
                notification_type="petition_registered",
                related_petition_id=petition.id,
                created_at=registered_at,
            )

    db.commit()
    db.refresh(petition)
    return petition


def list_petitions(
    db: Session,
    *,
    current_user: User,
    search: Optional[str] = None,
    status_filter: Optional[str] = None,
    category_id: Optional[uuid.UUID] = None,
    official_id: Optional[uuid.UUID] = None,
    priority: Optional[str] = None,
    overdue: Optional[bool] = None,
    min_pending_days: Optional[int] = None,
    max_pending_days: Optional[int] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    sort_by: str = "registered_at",
    sort_order: str = "desc",
    page: int = 1,
    page_size: int = 15,
) -> Dict[str, Any]:
    evaluation_now = get_evaluation_reference_date(db)

    stmt = (
        select(Petition)
        .options(
            selectinload(Petition.category),
            selectinload(Petition.assignments).selectinload(Assignment.official),
        )
    )

    if current_user.role == UserRole.CONCERNED_OFFICIAL.value:
        assigned_subquery = select(Assignment.petition_id).where(
            Assignment.official_id == current_user.id, Assignment.ended_at.is_(None)
        )
        stmt = stmt.where(Petition.id.in_(assigned_subquery))

    if status_filter:
        stmt = stmt.where(Petition.status == status_filter)
    if category_id:
        stmt = stmt.where(Petition.category_id == category_id)
    if priority:
        stmt = stmt.where(Petition.priority == priority)
    if official_id:
        official_subquery = select(Assignment.petition_id).where(
            Assignment.official_id == official_id, Assignment.ended_at.is_(None)
        )
        stmt = stmt.where(Petition.id.in_(official_subquery))
    if date_from:
        stmt = stmt.where(Petition.registered_at >= ensure_utc(date_from))
    if date_to:
        stmt = stmt.where(Petition.registered_at <= ensure_utc(date_to))

    if search and search.strip():
        term = f"%{search.strip()}%"
        cat_match = select(Category.id).where(Category.name.ilike(term))
        off_match = (
            select(Assignment.petition_id)
            .join(User, Assignment.official_id == User.id)
            .where(Assignment.ended_at.is_(None), User.name.ilike(term))
        )
        stmt = stmt.where(
            or_(
                Petition.reference_number.ilike(term),
                Petition.petitioner_name.ilike(term),
                Petition.subject.ilike(term),
                Petition.district.ilike(term),
                Petition.taluk.ilike(term),
                Petition.village.ilike(term),
                Petition.category_id.in_(cat_match),
                Petition.id.in_(off_match),
            )
        )

    sort_column_map = {
        "registered_at": Petition.registered_at,
        "updated_at": Petition.updated_at,
        "reference_number": Petition.reference_number,
        "petitioner_name": Petition.petitioner_name,
        "status": Petition.status,
        "priority": Petition.priority,
    }
    sort_col = sort_column_map.get(sort_by, Petition.registered_at)
    order_fn = asc if sort_order.lower() == "asc" else desc
    stmt = stmt.order_by(order_fn(sort_col))

    petitions = db.execute(stmt).scalars().unique().all()

    serialized: List[Dict[str, Any]] = []
    for p in petitions:
        active_assign = next((a for a in p.assignments if a.ended_at is None), None)
        item = serialize_petition_summary(
            p,
            category=p.category,
            active_assignment=active_assign,
            evaluation_now=evaluation_now,
        )
        if overdue is not None and item["is_overdue"] != overdue:
            continue
        if min_pending_days is not None and item["pending_days"] < min_pending_days:
            continue
        if max_pending_days is not None and item["pending_days"] > max_pending_days:
            continue
        serialized.append(item)

    if sort_by == "pending_days":
        serialized.sort(
            key=lambda x: x["pending_days"], reverse=(sort_order.lower() != "asc")
        )

    total = len(serialized)
    total_pages = max(1, math.ceil(total / page_size))
    offset = (page - 1) * page_size
    paginated_items = serialized[offset : offset + page_size]

    return {
        "items": paginated_items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


def get_petition_detail(
    db: Session, *, petition_id: uuid.UUID, current_user: User
) -> Dict[str, Any]:
    petition = (
        db.execute(
            select(Petition)
            .options(
                selectinload(Petition.category),
                selectinload(Petition.creator),
                selectinload(Petition.documents),
                selectinload(Petition.assignments).selectinload(Assignment.official),
            )
            .where(Petition.id == petition_id)
        )
        .scalar_one_or_none()
    )
    if petition is None:
        raise NotFoundError("Petition not found.")

    assert_petition_access(db, petition, current_user)
    evaluation_now = get_evaluation_reference_date(db)
    active_assign = next((a for a in petition.assignments if a.ended_at is None), None)
    summary = serialize_petition_summary(
        petition,
        category=petition.category,
        active_assignment=active_assign,
        evaluation_now=evaluation_now,
    )
    summary.update(
        {
            "address": petition.address,
            "description": petition.description,
            "registration_remarks": petition.registration_remarks,
            "ai_suggested_category": petition.ai_suggested_category,
            "ai_confidence": petition.ai_confidence,
            "ai_prediction_source": petition.ai_prediction_source,
            "ocr_reviewed": petition.ocr_reviewed,
            "created_by": petition.created_by,
            "created_by_name": petition.creator.name if petition.creator else "Unknown",
            "documents": [
                {
                    "id": doc.id,
                    "original_filename": doc.original_filename,
                    "file_type": doc.file_type,
                    "mime_type": doc.mime_type,
                    "file_size": doc.file_size,
                    "ocr_status": doc.ocr_status,
                    "ocr_confidence": doc.ocr_confidence,
                    "ocr_engine": doc.ocr_engine,
                    "uploaded_at": doc.uploaded_at,
                }
                for doc in sorted(petition.documents, key=lambda d: d.uploaded_at)
            ],
            "allowed_next_statuses": get_allowed_next_statuses(
                db, petition.status, current_user.role
            ),
        }
    )
    return summary


def update_petition_fields(
    db: Session,
    *,
    petition_id: uuid.UUID,
    payload: PetitionUpdate,
    current_user: User,
    ip_address: Optional[str] = None,
) -> Dict[str, Any]:
    petition = db.get(Petition, petition_id)
    if petition is None:
        raise NotFoundError("Petition not found.")
    if current_user.role not in {UserRole.ADMINISTRATOR.value, UserRole.OFFICE_STAFF.value}:
        raise AuthorizationError("Only administrators or office staff can edit petition details.")

    changes: Dict[str, Any] = {}
    data = payload.model_dump(exclude_unset=True)
    if "category_id" in data and data["category_id"] is not None:
        cat = db.get(Category, data["category_id"])
        if cat is None or not cat.active:
            raise ValidationAppError("Selected category does not exist or is inactive.")

    for field, value in data.items():
        if field == "priority" and value is not None:
            value = value.value
        if getattr(petition, field) != value:
            changes[field] = {"from": str(getattr(petition, field)), "to": str(value)}
            setattr(petition, field, value)

    if changes:
        petition.updated_at = datetime.now(timezone.utc)
        record_audit_event(
            db,
            actor_id=current_user.id,
            action="PETITION_UPDATED",
            entity_type="petition",
            entity_id=str(petition.id),
            metadata={"reference_number": petition.reference_number, "changes": changes},
            ip_address=ip_address,
        )
        db.commit()

    return get_petition_detail(db, petition_id=petition.id, current_user=current_user)


def update_petition_status(
    db: Session,
    *,
    petition_id: uuid.UUID,
    payload: StatusUpdateRequest,
    current_user: User,
    ip_address: Optional[str] = None,
) -> Dict[str, Any]:
    petition = db.get(Petition, petition_id)
    if petition is None:
        raise NotFoundError("Petition not found.")

    assert_petition_access(db, petition, current_user)
    validate_status_transition(
        db,
        current_status=petition.status,
        new_status=payload.new_status.value,
        user_role=current_user.role,
        remarks=payload.remarks,
    )

    now = datetime.now(timezone.utc)
    previous_status = petition.status
    petition.status = payload.new_status.value
    petition.updated_at = now
    if payload.new_status.value in TERMINAL_STATUSES:
        petition.resolved_at = now

    db.add(
        StatusHistory(
            petition_id=petition.id,
            previous_status=previous_status,
            new_status=payload.new_status.value,
            remarks=payload.remarks.strip(),
            changed_by=current_user.id,
            changed_at=now,
        )
    )
    record_audit_event(
        db,
        actor_id=current_user.id,
        action="PETITION_STATUS_UPDATED",
        entity_type="petition",
        entity_id=str(petition.id),
        metadata={
            "reference_number": petition.reference_number,
            "previous_status": previous_status,
            "new_status": payload.new_status.value,
        },
        ip_address=ip_address,
        occurred_at=now,
    )

    # Notify relevant stakeholders
    active_assign = get_active_assignment(db, petition.id)
    notify_ids = {petition.created_by}
    if active_assign:
        notify_ids.add(active_assign.official_id)
    admins = (
        db.execute(
            select(User.id).where(User.role == UserRole.ADMINISTRATOR.value, User.active.is_(True))
        )
        .scalars()
        .all()
    )
    notify_ids.update(admins)
    notify_ids.discard(current_user.id)

    notif_type = (
        "petition_resolved"
        if payload.new_status.value == PetitionStatus.RESOLVED.value
        else "documents_requested"
        if payload.new_status.value == PetitionStatus.AWAITING_DOCUMENTS.value
        else "status_changed"
    )
    for recipient_id in notify_ids:
        create_notification(
            db,
            recipient_id=recipient_id,
            title=f"{petition.reference_number} moved to {payload.new_status.value}",
            message=f"{current_user.name} updated status from {previous_status} to {payload.new_status.value}. Remark: {payload.remarks.strip()}",
            notification_type=notif_type,
            related_petition_id=petition.id,
            created_at=now,
        )

    db.commit()
    return get_petition_detail(db, petition_id=petition.id, current_user=current_user)


def add_petition_remark(
    db: Session,
    *,
    petition_id: uuid.UUID,
    payload: RemarkRequest,
    current_user: User,
    ip_address: Optional[str] = None,
) -> Dict[str, Any]:
    petition = db.get(Petition, petition_id)
    if petition is None:
        raise NotFoundError("Petition not found.")

    assert_petition_access(db, petition, current_user)
    now = datetime.now(timezone.utc)
    petition.updated_at = now

    db.add(
        StatusHistory(
            petition_id=petition.id,
            previous_status=petition.status,
            new_status=petition.status,
            remarks=payload.remarks.strip(),
            changed_by=current_user.id,
            changed_at=now,
        )
    )
    record_audit_event(
        db,
        actor_id=current_user.id,
        action="PETITION_REMARK_ADDED",
        entity_type="petition",
        entity_id=str(petition.id),
        metadata={
            "reference_number": petition.reference_number,
            "action_type": payload.action_type or "remark",
        },
        ip_address=ip_address,
        occurred_at=now,
    )
    db.commit()
    return get_petition_detail(db, petition_id=petition.id, current_user=current_user)


def get_petition_history(
    db: Session, *, petition_id: uuid.UUID, current_user: User
) -> List[Dict[str, Any]]:
    petition = db.get(Petition, petition_id)
    if petition is None:
        raise NotFoundError("Petition not found.")
    assert_petition_access(db, petition, current_user)

    rows = (
        db.execute(
            select(StatusHistory)
            .options(selectinload(StatusHistory.changer))
            .where(StatusHistory.petition_id == petition_id)
            .order_by(StatusHistory.changed_at.asc())
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": row.id,
            "petition_id": row.petition_id,
            "previous_status": row.previous_status,
            "new_status": row.new_status,
            "remarks": row.remarks,
            "changed_by": row.changed_by,
            "changed_by_name": row.changer.name if row.changer else "System",
            "changed_by_role": row.changer.role if row.changer else "system",
            "changed_at": row.changed_at,
        }
        for row in rows
    ]


def get_petition_assignments(
    db: Session, *, petition_id: uuid.UUID, current_user: User
) -> List[Dict[str, Any]]:
    petition = db.get(Petition, petition_id)
    if petition is None:
        raise NotFoundError("Petition not found.")
    assert_petition_access(db, petition, current_user)

    rows = (
        db.execute(
            select(Assignment)
            .options(selectinload(Assignment.official), selectinload(Assignment.assigner))
            .where(Assignment.petition_id == petition_id)
            .order_by(Assignment.assigned_at.desc())
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": row.id,
            "petition_id": row.petition_id,
            "official_id": row.official_id,
            "official_name": row.official.name if row.official else "Unknown",
            "official_designation": row.official.designation if row.official else None,
            "assigned_by": row.assigned_by,
            "assigned_by_name": row.assigner.name if row.assigner else "Unknown",
            "assignment_reason": row.assignment_reason,
            "assigned_at": row.assigned_at,
            "ended_at": row.ended_at,
        }
        for row in rows
    ]
