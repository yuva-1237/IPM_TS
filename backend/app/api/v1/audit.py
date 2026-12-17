from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.deps import require_roles
from app.models.audit import AuditEvent
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.audit import AuditEventResponse

router = APIRouter(prefix="/audit", tags=["Audit Logs"])


@router.get("", response_model=List[AuditEventResponse])
def list_audit_events(
    action: Optional[str] = Query(default=None),
    entity_type: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    stmt = (
        select(AuditEvent)
        .options(selectinload(AuditEvent.actor))
        .order_by(AuditEvent.occurred_at.desc())
        .limit(limit)
    )
    if action:
        stmt = stmt.where(AuditEvent.action == action)
    if entity_type:
        stmt = stmt.where(AuditEvent.entity_type == entity_type)

    rows = db.execute(stmt).scalars().all()
    return [
        AuditEventResponse(
            id=ev.id,
            actor_id=ev.actor_id,
            actor_name=ev.actor.name if ev.actor else "System / Anonymous",
            actor_role=ev.actor.role if ev.actor else None,
            action=ev.action,
            entity_type=ev.entity_type,
            entity_id=ev.entity_id,
            metadata_json=ev.metadata_json,
            ip_address=ev.ip_address,
            occurred_at=ev.occurred_at,
        )
        for ev in rows
    ]
