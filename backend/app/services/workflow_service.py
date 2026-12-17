from datetime import datetime, timezone
from typing import List, Optional, Tuple

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AuthorizationError, ValidationAppError
from app.models.enums import PetitionStatus, TERMINAL_STATUSES, UserRole
from app.models.setting import SystemSetting
from app.models.workflow import WorkflowTransition

DEFAULT_WORKFLOW_TRANSITIONS: List[Tuple[str, str, List[str], bool]] = [
    (
        PetitionStatus.REGISTERED.value,
        PetitionStatus.UNDER_REVIEW.value,
        [UserRole.ADMINISTRATOR.value, UserRole.OFFICE_STAFF.value],
        True,
    ),
    (
        PetitionStatus.REGISTERED.value,
        PetitionStatus.ASSIGNED.value,
        [UserRole.ADMINISTRATOR.value],
        True,
    ),
    (
        PetitionStatus.UNDER_REVIEW.value,
        PetitionStatus.ASSIGNED.value,
        [UserRole.ADMINISTRATOR.value],
        True,
    ),
    (
        PetitionStatus.UNDER_REVIEW.value,
        PetitionStatus.REJECTED.value,
        [UserRole.ADMINISTRATOR.value],
        True,
    ),
    (
        PetitionStatus.ASSIGNED.value,
        PetitionStatus.UNDER_ENQUIRY.value,
        [UserRole.ADMINISTRATOR.value, UserRole.CONCERNED_OFFICIAL.value],
        True,
    ),
    (
        PetitionStatus.ASSIGNED.value,
        PetitionStatus.AWAITING_DOCUMENTS.value,
        [UserRole.ADMINISTRATOR.value, UserRole.CONCERNED_OFFICIAL.value],
        True,
    ),
    (
        PetitionStatus.ASSIGNED.value,
        PetitionStatus.READY_FOR_CLOSURE.value,
        [UserRole.ADMINISTRATOR.value, UserRole.CONCERNED_OFFICIAL.value],
        True,
    ),
    (
        PetitionStatus.UNDER_ENQUIRY.value,
        PetitionStatus.AWAITING_DOCUMENTS.value,
        [UserRole.ADMINISTRATOR.value, UserRole.CONCERNED_OFFICIAL.value],
        True,
    ),
    (
        PetitionStatus.UNDER_ENQUIRY.value,
        PetitionStatus.READY_FOR_CLOSURE.value,
        [UserRole.ADMINISTRATOR.value, UserRole.CONCERNED_OFFICIAL.value],
        True,
    ),
    (
        PetitionStatus.UNDER_ENQUIRY.value,
        PetitionStatus.RESOLVED.value,
        [UserRole.ADMINISTRATOR.value],
        True,
    ),
    (
        PetitionStatus.AWAITING_DOCUMENTS.value,
        PetitionStatus.UNDER_ENQUIRY.value,
        [UserRole.ADMINISTRATOR.value, UserRole.CONCERNED_OFFICIAL.value],
        True,
    ),
    (
        PetitionStatus.AWAITING_DOCUMENTS.value,
        PetitionStatus.READY_FOR_CLOSURE.value,
        [UserRole.ADMINISTRATOR.value, UserRole.CONCERNED_OFFICIAL.value],
        True,
    ),
    (
        PetitionStatus.READY_FOR_CLOSURE.value,
        PetitionStatus.RESOLVED.value,
        [UserRole.ADMINISTRATOR.value, UserRole.CONCERNED_OFFICIAL.value],
        True,
    ),
    (
        PetitionStatus.READY_FOR_CLOSURE.value,
        PetitionStatus.UNDER_ENQUIRY.value,
        [UserRole.ADMINISTRATOR.value, UserRole.CONCERNED_OFFICIAL.value],
        True,
    ),
    (
        PetitionStatus.READY_FOR_CLOSURE.value,
        PetitionStatus.REJECTED.value,
        [UserRole.ADMINISTRATOR.value],
        True,
    ),
]


def ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def ensure_default_transitions(db: Session) -> None:
    existing = db.execute(select(WorkflowTransition)).scalars().all()
    existing_pairs = {(t.from_status, t.to_status) for t in existing}
    added = False
    for from_status, to_status, roles, requires_remark in DEFAULT_WORKFLOW_TRANSITIONS:
        if (from_status, to_status) not in existing_pairs:
            db.add(
                WorkflowTransition(
                    from_status=from_status,
                    to_status=to_status,
                    allowed_roles=roles,
                    requires_remark=requires_remark,
                    active=True,
                )
            )
            added = True
    if added:
        db.flush()


def get_evaluation_reference_date(db: Session) -> datetime:
    """Resolve current evaluation timestamp (supports controlled demo date if configured)."""
    settings = get_settings()
    if settings.demo_reference_date:
        try:
            return ensure_utc(datetime.fromisoformat(settings.demo_reference_date))
        except ValueError:
            pass

    setting = db.get(SystemSetting, "demo_reference_date")
    if setting and isinstance(setting.value_json, dict):
        raw_val = setting.value_json.get("iso_date")
        if raw_val:
            try:
                return ensure_utc(datetime.fromisoformat(str(raw_val)))
            except ValueError:
                pass

    return datetime.now(timezone.utc)


def calculate_pending_days(
    registered_at: datetime,
    evaluation_now: datetime,
    resolved_at: Optional[datetime] = None,
) -> int:
    """Calculate elapsed days from original registration timestamp.

    If a petition was registered after the demo reference date (e.g. a newly created live
    petition while demo mode is active), real UTC now is used so new cases also reflect
    accurate age.
    """
    reg_utc = ensure_utc(registered_at)
    eval_utc = ensure_utc(evaluation_now)
    real_now = datetime.now(timezone.utc)

    if resolved_at is not None:
        end_utc = ensure_utc(resolved_at)
    elif reg_utc > eval_utc:
        end_utc = real_now
    else:
        end_utc = eval_utc

    delta = end_utc.date() - reg_utc.date()
    return max(0, delta.days)


def is_petition_overdue(status_value: str, pending_days: int, threshold_days: int) -> bool:
    if status_value in TERMINAL_STATUSES:
        return False
    return pending_days > threshold_days


def get_allowed_next_statuses(db: Session, current_status: str, user_role: str) -> List[str]:
    ensure_default_transitions(db)
    transitions = (
        db.execute(
            select(WorkflowTransition).where(
                WorkflowTransition.from_status == current_status,
                WorkflowTransition.active.is_(True),
            )
        )
        .scalars()
        .all()
    )
    return [t.to_status for t in transitions if user_role in (t.allowed_roles or [])]


def validate_status_transition(
    db: Session,
    *,
    current_status: str,
    new_status: str,
    user_role: str,
    remarks: str,
) -> WorkflowTransition:
    ensure_default_transitions(db)
    if current_status == new_status:
        raise ValidationAppError(f"Petition is already in '{current_status}' status.")

    transition = db.execute(
        select(WorkflowTransition).where(
            WorkflowTransition.from_status == current_status,
            WorkflowTransition.to_status == new_status,
            WorkflowTransition.active.is_(True),
        )
    ).scalar_one_or_none()

    if transition is None:
        raise ValidationAppError(
            f"Status transition from '{current_status}' to '{new_status}' is not permitted by workflow rules."
        )

    if user_role not in (transition.allowed_roles or []):
        raise AuthorizationError(
            f"Role '{user_role}' is not authorized to move a petition from '{current_status}' to '{new_status}'."
        )

    if transition.requires_remark and not remarks.strip():
        raise ValidationAppError("Remarks are required for this status transition.")

    return transition
