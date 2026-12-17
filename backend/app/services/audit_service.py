import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.models.audit import AuditEvent

SENSITIVE_KEYS = {"password", "password_hash", "token", "access_token", "refresh_token", "secret"}


def _sanitize_metadata(data: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    if not data:
        return {}
    cleaned: Dict[str, Any] = {}
    for key, value in data.items():
        if key.lower() in SENSITIVE_KEYS:
            cleaned[key] = "[REDACTED]"
        elif isinstance(value, dict):
            cleaned[key] = _sanitize_metadata(value)
        else:
            cleaned[key] = str(value) if isinstance(value, uuid.UUID) else value
    return cleaned


def record_audit_event(
    db: Session,
    *,
    actor_id: Optional[uuid.UUID],
    action: str,
    entity_type: str,
    entity_id: str,
    metadata: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None,
    occurred_at: Optional[datetime] = None,
) -> AuditEvent:
    """Append an immutable audit event within the caller's database transaction."""
    event = AuditEvent(
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        metadata_json=_sanitize_metadata(metadata),
        ip_address=ip_address,
        occurred_at=occurred_at or datetime.now(timezone.utc),
    )
    db.add(event)
    return event
