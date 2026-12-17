from datetime import datetime, timezone
from typing import Optional
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, NotFoundError, ValidationAppError
from app.models.assignment import Assignment
from app.models.enums import PetitionStatus, TERMINAL_STATUSES, UserRole
from app.models.petition import Petition
from app.models.status_history import StatusHistory
from app.models.user import User
from app.services.audit_service import record_audit_event
from app.services.notification_service import create_notification
from app.services.petition_service import get_petition_detail


def _validate_target_official(db: Session, official_id: uuid.UUID) -> User:
    official = db.get(User, official_id)
    if official is None or not official.active:
        raise ValidationAppError("Selected official does not exist or is inactive.")
    if official.role != UserRole.CONCERNED_OFFICIAL.value:
        raise ValidationAppError("Petitions can only be assigned to an active Concerned Official.")
    return official


def assign_petition(
    db: Session,
    *,
    petition_id: uuid.UUID,
    official_id: uuid.UUID,
    reason: str,
    current_user: User,
    ip_address: Optional[str] = None,
):
    bind = db.get_bind()
    use_for_update = bind is not None and bind.dialect.name != "sqlite"

    stmt = select(Petition).where(Petition.id == petition_id)
    if use_for_update:
        stmt = stmt.with_for_update()

    petition = db.execute(stmt).scalar_one_or_none()
    if petition is None:
        raise NotFoundError("Petition not found.")
    if petition.status in TERMINAL_STATUSES:
        raise ValidationAppError(f"Cannot assign a petition in '{petition.status}' status.")

    existing_active = db.execute(
        select(Assignment).where(Assignment.petition_id == petition_id, Assignment.ended_at.is_(None))
    ).scalar_one_or_none()
    if existing_active is not None:
        raise ConflictError(
            "Petition already has an active assignment. Use the reassignment workflow to transfer it."
        )

    official = _validate_target_official(db, official_id)
    now = datetime.now(timezone.utc)
    previous_status = petition.status

    db.add(
        Assignment(
            petition_id=petition.id,
            official_id=official.id,
            assigned_by=current_user.id,
            assignment_reason=reason.strip(),
            assigned_at=now,
            ended_at=None,
        )
    )

    if petition.status in {PetitionStatus.REGISTERED.value, PetitionStatus.UNDER_REVIEW.value}:
        petition.status = PetitionStatus.ASSIGNED.value
    petition.updated_at = now

    db.add(
        StatusHistory(
            petition_id=petition.id,
            previous_status=previous_status,
            new_status=petition.status,
            remarks=f"Assigned to {official.name}. Reason: {reason.strip()}",
            changed_by=current_user.id,
            changed_at=now,
        )
    )

    record_audit_event(
        db,
        actor_id=current_user.id,
        action="PETITION_ASSIGNED",
        entity_type="petition",
        entity_id=str(petition.id),
        metadata={
            "reference_number": petition.reference_number,
            "official_id": str(official.id),
            "official_name": official.name,
            "reason": reason.strip(),
        },
        ip_address=ip_address,
        occurred_at=now,
    )

    create_notification(
        db,
        recipient_id=official.id,
        title=f"Petition Assigned: {petition.reference_number}",
        message=f"You have been assigned petition '{petition.subject}'. Reason: {reason.strip()}",
        notification_type="petition_assigned",
        related_petition_id=petition.id,
        created_at=now,
    )

    db.commit()
    return get_petition_detail(db, petition_id=petition.id, current_user=current_user)


def reassign_petition(
    db: Session,
    *,
    petition_id: uuid.UUID,
    new_official_id: uuid.UUID,
    reason: str,
    current_user: User,
    ip_address: Optional[str] = None,
):
    bind = db.get_bind()
    use_for_update = bind is not None and bind.dialect.name != "sqlite"

    stmt = select(Petition).where(Petition.id == petition_id)
    if use_for_update:
        stmt = stmt.with_for_update()

    petition = db.execute(stmt).scalar_one_or_none()
    if petition is None:
        raise NotFoundError("Petition not found.")
    if petition.status in TERMINAL_STATUSES:
        raise ValidationAppError(f"Cannot reassign a petition in '{petition.status}' status.")

    active_assignment = db.execute(
        select(Assignment).where(Assignment.petition_id == petition_id, Assignment.ended_at.is_(None))
    ).scalar_one_or_none()
    if active_assignment is None:
        raise ValidationAppError("Petition is not currently assigned. Assign an official first.")

    if active_assignment.official_id == new_official_id:
        raise ValidationAppError("Petition is already assigned to the selected official.")

    new_official = _validate_target_official(db, new_official_id)
    previous_official = db.get(User, active_assignment.official_id)
    now = datetime.now(timezone.utc)

    # Preserve historical assignment by closing ended_at rather than overwriting
    active_assignment.ended_at = now
    db.add(
        Assignment(
            petition_id=petition.id,
            official_id=new_official.id,
            assigned_by=current_user.id,
            assignment_reason=reason.strip(),
            assigned_at=now,
            ended_at=None,
        )
    )

    # Note: petition.registered_at is NEVER modified during reassignment
    petition.updated_at = now
    prev_name = previous_official.name if previous_official else "Previous Official"

    db.add(
        StatusHistory(
            petition_id=petition.id,
            previous_status=petition.status,
            new_status=petition.status,
            remarks=f"Reassigned from {prev_name} to {new_official.name}. Reason: {reason.strip()}",
            changed_by=current_user.id,
            changed_at=now,
        )
    )

    record_audit_event(
        db,
        actor_id=current_user.id,
        action="PETITION_REASSIGNED",
        entity_type="petition",
        entity_id=str(petition.id),
        metadata={
            "reference_number": petition.reference_number,
            "previous_official_id": str(active_assignment.official_id),
            "previous_official_name": prev_name,
            "new_official_id": str(new_official.id),
            "new_official_name": new_official.name,
            "reason": reason.strip(),
        },
        ip_address=ip_address,
        occurred_at=now,
    )

    create_notification(
        db,
        recipient_id=new_official.id,
        title=f"Petition Reassigned to You: {petition.reference_number}",
        message=f"Transferred from {prev_name}. Subject: '{petition.subject}'. Reason: {reason.strip()}",
        notification_type="petition_reassigned",
        related_petition_id=petition.id,
        created_at=now,
    )
    if previous_official and previous_official.id != current_user.id:
        create_notification(
            db,
            recipient_id=previous_official.id,
            title=f"Petition Reassigned: {petition.reference_number}",
            message=f"'{petition.subject}' has been transferred to {new_official.name}. Reason: {reason.strip()}",
            notification_type="petition_reassigned",
            related_petition_id=petition.id,
            created_at=now,
        )

    db.commit()
    return get_petition_detail(db, petition_id=petition.id, current_user=current_user)
