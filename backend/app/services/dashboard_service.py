from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.assignment import Assignment
from app.models.audit import AuditEvent
from app.models.category import Category
from app.models.enums import PetitionStatus, TERMINAL_STATUSES, UserRole
from app.models.petition import Petition
from app.models.user import User
from app.services.petition_service import serialize_petition_summary
from app.services.workflow_service import (
    calculate_pending_days,
    ensure_utc,
    get_evaluation_reference_date,
    is_petition_overdue,
)


def _load_scoped_petitions(db: Session, current_user: User) -> List[Petition]:
    stmt = select(Petition).options(
        selectinload(Petition.category),
        selectinload(Petition.assignments).selectinload(Assignment.official),
    )
    if current_user.role == UserRole.CONCERNED_OFFICIAL.value:
        assigned_ids = select(Assignment.petition_id).where(
            Assignment.official_id == current_user.id, Assignment.ended_at.is_(None)
        )
        stmt = stmt.where(Petition.id.in_(assigned_ids))
    return db.execute(stmt).scalars().unique().all()


def get_dashboard_summary(db: Session, current_user: User) -> Dict[str, Any]:
    evaluation_now = get_evaluation_reference_date(db)
    petitions = _load_scoped_petitions(db, current_user)

    counts = defaultdict(int)
    overdue_count = 0
    pending_durations: List[int] = []
    summaries: List[Dict[str, Any]] = []

    for p in petitions:
        counts[p.status] += 1
        active_assign = next((a for a in p.assignments if a.ended_at is None), None)
        item = serialize_petition_summary(
            p,
            category=p.category,
            active_assignment=active_assign,
            evaluation_now=evaluation_now,
        )
        summaries.append(item)
        if item["is_overdue"]:
            overdue_count += 1
        if p.status not in TERMINAL_STATUSES:
            pending_durations.append(item["pending_days"])

    avg_pending = (
        round(sum(pending_durations) / len(pending_durations), 1)
        if pending_durations
        else 0.0
    )

    recent_petitions = sorted(
        summaries, key=lambda x: ensure_utc(x["registered_at"]), reverse=True
    )[:6]
    recently_updated = sorted(
        summaries, key=lambda x: ensure_utc(x["updated_at"]), reverse=True
    )[:6]

    audit_stmt = (
        select(AuditEvent)
        .options(selectinload(AuditEvent.actor))
        .order_by(AuditEvent.occurred_at.desc())
        .limit(10)
    )
    if current_user.role == UserRole.CONCERNED_OFFICIAL.value:
        audit_stmt = audit_stmt.where(AuditEvent.actor_id == current_user.id)
    audit_rows = db.execute(audit_stmt).scalars().all()
    recent_activities = [
        {
            "id": ev.id,
            "actor_name": ev.actor.name if ev.actor else "System",
            "action": ev.action,
            "entity_type": ev.entity_type,
            "entity_id": ev.entity_id,
            "summary": _format_audit_summary(ev),
            "occurred_at": ev.occurred_at,
        }
        for ev in audit_rows
    ]

    return {
        "total_petitions": len(petitions),
        "registered_petitions": counts[PetitionStatus.REGISTERED.value],
        "under_review_petitions": counts[PetitionStatus.UNDER_REVIEW.value],
        "assigned_petitions": counts[PetitionStatus.ASSIGNED.value],
        "under_enquiry_petitions": counts[PetitionStatus.UNDER_ENQUIRY.value],
        "awaiting_documents_petitions": counts[PetitionStatus.AWAITING_DOCUMENTS.value],
        "ready_for_closure_petitions": counts[PetitionStatus.READY_FOR_CLOSURE.value],
        "resolved_petitions": counts[PetitionStatus.RESOLVED.value],
        "rejected_petitions": counts[PetitionStatus.REJECTED.value],
        "overdue_petitions": overdue_count,
        "average_pending_days": avg_pending,
        "recent_petitions": recent_petitions,
        "recently_updated_petitions": recently_updated,
        "recent_activities": recent_activities,
        "evaluation_reference_date": evaluation_now,
    }


def _format_audit_summary(event: AuditEvent) -> str:
    meta = event.metadata_json or {}
    ref = meta.get("reference_number")
    if event.action == "PETITION_REGISTERED" and ref:
        return f"Registered petition {ref} ({meta.get('category', '')})"
    if event.action == "PETITION_ASSIGNED" and ref:
        return f"Assigned {ref} to {meta.get('official_name', 'official')}"
    if event.action == "PETITION_REASSIGNED" and ref:
        return f"Reassigned {ref} from {meta.get('previous_official_name', '')} to {meta.get('new_official_name', '')}"
    if event.action == "PETITION_STATUS_UPDATED" and ref:
        return f"Updated {ref} from {meta.get('previous_status', '')} to {meta.get('new_status', '')}"
    if event.action == "PETITION_REMARK_ADDED" and ref:
        return f"Added remark on {ref}"
    return event.action.replace("_", " ").title()


def get_dashboard_trends(db: Session, current_user: User) -> List[Dict[str, Any]]:
    petitions = _load_scoped_petitions(db, current_user)
    buckets: Dict[str, Dict[str, int]] = defaultdict(
        lambda: {"registered": 0, "resolved": 0, "pending": 0}
    )

    for p in petitions:
        reg_key = ensure_utc(p.registered_at).strftime("%Y-%m")
        buckets[reg_key]["registered"] += 1
        if p.status in TERMINAL_STATUSES:
            res_dt = ensure_utc(p.resolved_at) if p.resolved_at else ensure_utc(p.updated_at)
            res_key = res_dt.strftime("%Y-%m")
            buckets[res_key]["resolved"] += 1
        else:
            buckets[reg_key]["pending"] += 1

    return [
        {
            "period": period,
            "registered": buckets[period]["registered"],
            "resolved": buckets[period]["resolved"],
            "pending": buckets[period]["pending"],
        }
        for period in sorted(buckets.keys())
    ]


def get_category_distribution(db: Session, current_user: User) -> List[Dict[str, Any]]:
    evaluation_now = get_evaluation_reference_date(db)
    categories = db.execute(select(Category).order_by(Category.name.asc())).scalars().all()
    petitions = _load_scoped_petitions(db, current_user)

    grouped: Dict[uuid.UUID, List[Petition]] = defaultdict(list)
    for p in petitions:
        grouped[p.category_id].append(p)

    results: List[Dict[str, Any]] = []
    for cat in categories:
        cat_petitions = grouped.get(cat.id, [])
        resolved_cnt = sum(1 for p in cat_petitions if p.status in TERMINAL_STATUSES)
        pending_cnt = len(cat_petitions) - resolved_cnt
        overdue_cnt = 0
        for p in cat_petitions:
            days = calculate_pending_days(p.registered_at, evaluation_now, p.resolved_at)
            if is_petition_overdue(p.status, days, cat.pending_threshold_days):
                overdue_cnt += 1
        results.append(
            {
                "category_id": cat.id,
                "category_name": cat.name,
                "total": len(cat_petitions),
                "pending": pending_cnt,
                "resolved": resolved_cnt,
                "overdue": overdue_cnt,
                "threshold_days": cat.pending_threshold_days,
            }
        )
    return results


def get_official_workload(db: Session, current_user: User) -> List[Dict[str, Any]]:
    evaluation_now = get_evaluation_reference_date(db)
    official_stmt = select(User).where(
        User.role == UserRole.CONCERNED_OFFICIAL.value, User.active.is_(True)
    )
    if current_user.role == UserRole.CONCERNED_OFFICIAL.value:
        official_stmt = official_stmt.where(User.id == current_user.id)
    officials = db.execute(official_stmt.order_by(User.name.asc())).scalars().all()

    active_assignments = (
        db.execute(
            select(Assignment)
            .options(selectinload(Assignment.petition).selectinload(Petition.category))
            .where(Assignment.ended_at.is_(None))
        )
        .scalars()
        .all()
    )

    by_official: Dict[uuid.UUID, List[Petition]] = defaultdict(list)
    for assign in active_assignments:
        if assign.petition is not None:
            by_official[assign.official_id].append(assign.petition)

    items: List[Dict[str, Any]] = []
    for official in officials:
        cases = by_official.get(official.id, [])
        active_cnt = sum(1 for p in cases if p.status not in TERMINAL_STATUSES)
        newly_assigned = sum(1 for p in cases if p.status == PetitionStatus.ASSIGNED.value)
        under_enquiry = sum(1 for p in cases if p.status == PetitionStatus.UNDER_ENQUIRY.value)
        awaiting_docs = sum(
            1 for p in cases if p.status == PetitionStatus.AWAITING_DOCUMENTS.value
        )
        ready_closure = sum(
            1 for p in cases if p.status == PetitionStatus.READY_FOR_CLOSURE.value
        )
        completed = sum(1 for p in cases if p.status in TERMINAL_STATUSES)
        overdue = 0
        for p in cases:
            days = calculate_pending_days(p.registered_at, evaluation_now, p.resolved_at)
            if is_petition_overdue(p.status, days, p.category.pending_threshold_days):
                overdue += 1

        items.append(
            {
                "official_id": official.id,
                "official_name": official.name,
                "designation": official.designation,
                "department": official.department,
                "active_petitions": active_cnt,
                "newly_assigned": newly_assigned,
                "under_enquiry": under_enquiry,
                "awaiting_documents": awaiting_docs,
                "ready_for_closure": ready_closure,
                "completed_petitions": completed,
                "overdue_petitions": overdue,
            }
        )
    return items


def get_overdue_petitions(db: Session, current_user: User) -> Dict[str, Any]:
    evaluation_now = get_evaluation_reference_date(db)
    petitions = _load_scoped_petitions(db, current_user)
    overdue_items: List[Dict[str, Any]] = []
    for p in petitions:
        active_assign = next((a for a in p.assignments if a.ended_at is None), None)
        item = serialize_petition_summary(
            p,
            category=p.category,
            active_assignment=active_assign,
            evaluation_now=evaluation_now,
        )
        if item["is_overdue"]:
            overdue_items.append(item)

    overdue_items.sort(key=lambda x: x["pending_days"], reverse=True)
    return {"total_overdue": len(overdue_items), "items": overdue_items}
