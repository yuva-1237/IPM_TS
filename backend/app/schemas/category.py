from datetime import datetime
from typing import Optional
import uuid

from pydantic import BaseModel, Field


class CategoryCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    description: Optional[str] = Field(default=None, max_length=500)
    pending_threshold_days: int = Field(default=15, ge=1, le=365)


class CategoryUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    description: Optional[str] = Field(default=None, max_length=500)
    pending_threshold_days: Optional[int] = Field(default=None, ge=1, le=365)
    active: Optional[bool] = None


class CategoryResponse(BaseModel):
    id: uuid.UUID
    name: str
    description: Optional[str] = None
    pending_threshold_days: int
    active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
