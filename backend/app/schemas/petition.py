from datetime import datetime
from typing import List, Optional
import uuid

from pydantic import BaseModel, Field

from app.models.enums import PetitionPriority, PetitionStatus


class PetitionCreate(BaseModel):
    petitioner_name: str = Field(min_length=2, max_length=150)
    contact_information: str = Field(min_length=5, max_length=120)
    address: str = Field(min_length=5, max_length=500)
    district: str = Field(min_length=2, max_length=100)
    taluk: str = Field(min_length=2, max_length=100)
    village: str = Field(min_length=2, max_length=120)
    subject: str = Field(min_length=4, max_length=255)
    description: str = Field(min_length=10, max_length=10000)
    category_id: uuid.UUID
    priority: PetitionPriority = PetitionPriority.NORMAL
    registration_remarks: Optional[str] = Field(default=None, max_length=1000)
    submission_date: Optional[datetime] = None
    document_ids: List[uuid.UUID] = Field(default_factory=list)
    ai_suggested_category: Optional[str] = Field(default=None, max_length=100)
    ai_confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    ai_prediction_source: Optional[str] = Field(default=None, max_length=40)
    ocr_reviewed: bool = False


class PetitionUpdate(BaseModel):
    petitioner_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    contact_information: Optional[str] = Field(default=None, min_length=5, max_length=120)
    address: Optional[str] = Field(default=None, min_length=5, max_length=500)
    district: Optional[str] = Field(default=None, min_length=2, max_length=100)
    taluk: Optional[str] = Field(default=None, min_length=2, max_length=100)
    village: Optional[str] = Field(default=None, min_length=2, max_length=120)
    subject: Optional[str] = Field(default=None, min_length=4, max_length=255)
    description: Optional[str] = Field(default=None, min_length=10, max_length=10000)
    category_id: Optional[uuid.UUID] = None
    priority: Optional[PetitionPriority] = None
    registration_remarks: Optional[str] = Field(default=None, max_length=1000)


class StatusUpdateRequest(BaseModel):
    new_status: PetitionStatus
    remarks: str = Field(min_length=3, max_length=2000)


class RemarkRequest(BaseModel):
    remarks: str = Field(min_length=2, max_length=2000)
    action_type: Optional[str] = Field(default="remark", max_length=40)


class StatusHistoryItem(BaseModel):
    id: uuid.UUID
    petition_id: uuid.UUID
    previous_status: Optional[str] = None
    new_status: str
    remarks: str
    changed_by: uuid.UUID
    changed_by_name: str
    changed_by_role: str
    changed_at: datetime


class AssignmentItem(BaseModel):
    id: uuid.UUID
    petition_id: uuid.UUID
    official_id: uuid.UUID
    official_name: str
    official_designation: Optional[str] = None
    assigned_by: uuid.UUID
    assigned_by_name: str
    assignment_reason: str
    assigned_at: datetime
    ended_at: Optional[datetime] = None


class DocumentSummary(BaseModel):
    id: uuid.UUID
    original_filename: str
    file_type: str
    mime_type: str
    file_size: int
    ocr_status: str
    ocr_confidence: Optional[float] = None
    ocr_engine: Optional[str] = None
    uploaded_at: datetime


class PetitionSummary(BaseModel):
    id: uuid.UUID
    reference_number: str
    petitioner_name: str
    contact_information: str
    district: str
    taluk: str
    village: str
    subject: str
    category_id: uuid.UUID
    category_name: str
    status: str
    priority: str
    assigned_official_id: Optional[uuid.UUID] = None
    assigned_official_name: Optional[str] = None
    pending_days: int
    threshold_days: int
    is_overdue: bool
    registered_at: datetime
    resolved_at: Optional[datetime] = None
    updated_at: datetime


class PetitionDetail(PetitionSummary):
    address: str
    description: str
    registration_remarks: Optional[str] = None
    ai_suggested_category: Optional[str] = None
    ai_confidence: Optional[float] = None
    ai_prediction_source: Optional[str] = None
    ocr_reviewed: bool
    created_by: uuid.UUID
    created_by_name: str
    documents: List[DocumentSummary] = Field(default_factory=list)
    allowed_next_statuses: List[str] = Field(default_factory=list)
