from datetime import datetime
from typing import Any, Dict, Optional
import uuid

from pydantic import BaseModel


class AuditEventResponse(BaseModel):
    id: uuid.UUID
    actor_id: Optional[uuid.UUID] = None
    actor_name: Optional[str] = None
    actor_role: Optional[str] = None
    action: str
    entity_type: str
    entity_id: str
    metadata_json: Dict[str, Any]
    ip_address: Optional[str] = None
    occurred_at: datetime
