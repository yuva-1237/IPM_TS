import csv
import io
from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.assignment import Assignment
from app.models.category import Category
from app.models.enums import PetitionStatus, TERMINAL_STATUSES, UserRole
from app.models.petition import Petition
from app.models.user import User
from app.services.dashboard_service import get_official_workload
from app.services.petition_service import serialize_petition_summary
from app.services.workflow_service import (
    calculate_pending_days,
    ensure_utc,
    get_evaluation_reference_date,
    is_petition_overdue,
)


def _sanitize_csv_cell(value: Any) -> str:
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


def _filter_petitions(
    db: Session,
    *,
    current_user: User,
    category_id: Optional[uuid.UUID] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
) -> List[Petition]:
    stmt = select(Petition).options(
        selectinload(Petition.category),
        selectinload(Petition.assignments).selectinload(Assignment.official),
    )
    if current_user.role == UserRole.CONCERNED_OFFICIAL.value:
        assigned_ids = select(Assignment.petition_id).where(
            Assignment.official_id == current_user.id, Assignment.ended_at.is_(None)
        )
        stmt = stmt.where(Petition.id.in_(assigned_ids))
    if category_id:
        stmt = stmt.where(Petition.category_id == category_id)
    if date_from:
        stmt = stmt.where(Petition.registered_at >= ensure_utc(date_from))
    if date_to:
        stmt = stmt.where(Petition.registered_at <= ensure_utc(date_to))

    return db.execute(stmt.order_by(Petition.registered_at.desc())).scalars().unique().all()


def get_petition_report(
    db: Session,
    *,
    current_user: User,
    category_id: Optional[uuid.UUID] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
) -> Dict[str, Any]:
    evaluation_now = get_evaluation_reference_date(db)
    petitions = _filter_petitions(
        db,
        current_user=current_user,
        category_id=category_id,
        date_from=date_from,
        date_to=date_to,
    )
    categories = db.execute(select(Category).order_by(Category.name.asc())).scalars().all()

    status_counts = defaultdict(int)
    monthly_buckets = defaultdict(lambda: {"registered": 0, "resolved": 0, "pending": 0})
    by_cat_petitions: Dict[uuid.UUID, List[Petition]] = defaultdict(list)

    overdue_count = 0
    resolved_count = 0
    rejected_count = 0
    reassignment_count = 0
    petitions_with_reassignments = 0

    for p in petitions:
        status_counts[p.status] += 1
        by_cat_petitions[p.category_id].append(p)
        days = calculate_pending_days(p.registered_at, evaluation_now, p.resolved_at)
        if is_petition_overdue(p.status, days, p.category.pending_threshold_days):
            overdue_count += 1
        if p.status == PetitionStatus.RESOLVED.value:
            resolved_count += 1
        elif p.status == PetitionStatus.REJECTED.value:
            rejected_count += 1

        assign_count = len(p.assignments)
        if assign_count > 1:
            reassignment_count += assign_count - 1
            petitions_with_reassignments += 1

        reg_period = ensure_utc(p.registered_at).strftime("%Y-%m")
        monthly_buckets[reg_period]["registered"] += 1
        if p.status in TERMINAL_STATUSES:
            res_dt = ensure_utc(p.resolved_at) if p.resolved_at else ensure_utc(p.updated_at)
            monthly_buckets[res_dt.strftime("%Y-%m")]["resolved"] += 1
        else:
            monthly_buckets[reg_period]["pending"] += 1

    pending_count = len(petitions) - resolved_count - rejected_count

    by_category = []
    for cat in categories:
        if category_id and cat.id != category_id:
            continue
        cat_list = by_cat_petitions.get(cat.id, [])
        cat_resolved = sum(1 for p in cat_list if p.status in TERMINAL_STATUSES)
        cat_overdue = sum(
            1
            for p in cat_list
            if is_petition_overdue(
                p.status,
                calculate_pending_days(p.registered_at, evaluation_now, p.resolved_at),
                cat.pending_threshold_days,
            )
        )
        by_category.append(
            {
                "category_id": cat.id,
                "category_name": cat.name,
                "total": len(cat_list),
                "pending": len(cat_list) - cat_resolved,
                "resolved": cat_resolved,
                "overdue": cat_overdue,
                "threshold_days": cat.pending_threshold_days,
            }
        )

    by_status = [{"status": s.value, "count": status_counts[s.value]} for s in PetitionStatus]
    monthly_trends = [
        {
            "period": period,
            "registered": monthly_buckets[period]["registered"],
            "resolved": monthly_buckets[period]["resolved"],
            "pending": monthly_buckets[period]["pending"],
        }
        for period in sorted(monthly_buckets.keys())
    ]

    return {
        "total_received": len(petitions),
        "pending_count": pending_count,
        "resolved_count": resolved_count,
        "rejected_count": rejected_count,
        "overdue_count": overdue_count,
        "reassignment_count": reassignment_count,
        "petitions_with_reassignments": petitions_with_reassignments,
        "by_category": by_category,
        "by_status": by_status,
        "monthly_trends": monthly_trends,
    }


def get_workload_report(db: Session, current_user: User) -> Dict[str, Any]:
    return {"officials": get_official_workload(db, current_user)}


def get_processing_time_report(
    db: Session,
    *,
    current_user: User,
    category_id: Optional[uuid.UUID] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
) -> Dict[str, Any]:
    evaluation_now = get_evaluation_reference_date(db)
    petitions = _filter_petitions(
        db,
        current_user=current_user,
        category_id=category_id,
        date_from=date_from,
        date_to=date_to,
    )
    categories = db.execute(select(Category).order_by(Category.name.asc())).scalars().all()
    grouped: Dict[uuid.UUID, List[Petition]] = defaultdict(list)
    for p in petitions:
        grouped[p.category_id].append(p)

    all_pending: List[int] = []
    all_resolved: List[int] = []
    by_category = []

    for cat in categories:
        if category_id and cat.id != category_id:
            continue
        cases = grouped.get(cat.id, [])
        cat_pending = []
        cat_resolved = []
        overdue_cases = 0
        for p in cases:
            days = calculate_pending_days(p.registered_at, evaluation_now, p.resolved_at)
            if p.status in TERMINAL_STATUSES:
                cat_resolved.append(days)
                all_resolved.append(days)
            else:
                cat_pending.append(days)
                all_pending.append(days)
            if is_petition_overdue(p.status, days, cat.pending_threshold_days):
                overdue_cases += 1

        by_category.append(
            {
                "category_name": cat.name,
                "total_cases": len(cases),
                "resolved_cases": len(cat_resolved),
                "average_pending_days": round(sum(cat_pending) / len(cat_pending), 1)
                if cat_pending
                else 0.0,
                "average_resolution_days": round(sum(cat_resolved) / len(cat_resolved), 1)
                if cat_resolved
                else 0.0,
                "overdue_cases": overdue_cases,
            }
        )

    return {
        "overall_average_pending_days": round(sum(all_pending) / len(all_pending), 1)
        if all_pending
        else 0.0,
        "overall_average_resolution_days": round(sum(all_resolved) / len(all_resolved), 1)
        if all_resolved
        else 0.0,
        "by_category": by_category,
    }


def export_petitions_csv(
    db: Session,
    *,
    current_user: User,
    category_id: Optional[uuid.UUID] = None,
    status_filter: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
) -> str:
    evaluation_now = get_evaluation_reference_date(db)
    petitions = _filter_petitions(
        db,
        current_user=current_user,
        category_id=category_id,
        date_from=date_from,
        date_to=date_to,
    )
    if status_filter:
        petitions = [p for p in petitions if p.status == status_filter]

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Reference Number",
            "Petitioner Name",
            "Contact",
            "District",
            "Taluk",
            "Village",
            "Subject",
            "Category",
            "Status",
            "Priority",
            "Assigned Official",
            "Pending Days",
            "Threshold Days",
            "Overdue",
            "Registered At",
            "Last Updated",
        ]
    )

    for p in petitions:
        active_assign = next((a for a in p.assignments if a.ended_at is None), None)
        s = serialize_petition_summary(
            p,
            category=p.category,
            active_assignment=active_assign,
            evaluation_now=evaluation_now,
        )
        writer.writerow(
            [
                _sanitize_csv_cell(s["reference_number"]),
                _sanitize_csv_cell(s["petitioner_name"]),
                _sanitize_csv_cell(s["contact_information"]),
                _sanitize_csv_cell(s["district"]),
                _sanitize_csv_cell(s["taluk"]),
                _sanitize_csv_cell(s["village"]),
                _sanitize_csv_cell(s["subject"]),
                _sanitize_csv_cell(s["category_name"]),
                _sanitize_csv_cell(s["status"]),
                _sanitize_csv_cell(s["priority"]),
                _sanitize_csv_cell(s["assigned_official_name"] or "Unassigned"),
                s["pending_days"],
                s["threshold_days"],
                "Yes" if s["is_overdue"] else "No",
                ensure_utc(s["registered_at"]).isoformat(),
                ensure_utc(s["updated_at"]).isoformat(),
            ]
        )

    return buf.getvalue()
