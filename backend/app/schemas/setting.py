from datetime import datetime
from typing import Any, Dict, List, Optional
import uuid

from pydantic import BaseModel, Field


class WorkflowTransitionItem(BaseModel):
    id: uuid.UUID
    from_status: str
    to_status: str
    allowed_roles: List[str]
    requires_remark: bool
    active: bool

    model_config = {"from_attributes": True}


class WorkflowTransitionUpdate(BaseModel):
    allowed_roles: List[str] = Field(min_length=1)
    requires_remark: bool = True
    active: bool = True


class SystemSettingResponse(BaseModel):
    key: str
    value_json: Dict[str, Any]
    description: Optional[str] = None
    updated_at: datetime

    model_config = {"from_attributes": True}


class SystemSettingUpdate(BaseModel):
    value_json: Dict[str, Any]
    description: Optional[str] = None
