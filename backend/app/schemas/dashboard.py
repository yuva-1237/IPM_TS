from datetime import datetime
from typing import List, Optional
import uuid

from pydantic import BaseModel

from app.schemas.petition import PetitionSummary


class DashboardActivityItem(BaseModel):
    id: uuid.UUID
    actor_name: str
    action: str
    entity_type: str
    entity_id: str
    summary: str
    occurred_at: datetime


class DashboardSummaryResponse(BaseModel):
    total_petitions: int
    registered_petitions: int
    under_review_petitions: int
    assigned_petitions: int
    under_enquiry_petitions: int
    awaiting_documents_petitions: int
    ready_for_closure_petitions: int
    resolved_petitions: int
    rejected_petitions: int
    overdue_petitions: int
    average_pending_days: float
    recent_petitions: List[PetitionSummary]
    recently_updated_petitions: List[PetitionSummary]
    recent_activities: List[DashboardActivityItem]
    evaluation_reference_date: datetime


class TrendPoint(BaseModel):
    period: str
    registered: int
    resolved: int
    pending: int


class CategoryDistributionItem(BaseModel):
    category_id: uuid.UUID
    category_name: str
    total: int
    pending: int
    resolved: int
    overdue: int
    threshold_days: int


class StatusDistributionItem(BaseModel):
    status: str
    count: int


class OfficialWorkloadItem(BaseModel):
    official_id: uuid.UUID
    official_name: str
    designation: Optional[str] = None
    department: Optional[str] = None
    active_petitions: int
    newly_assigned: int
    under_enquiry: int
    awaiting_documents: int
    ready_for_closure: int
    completed_petitions: int
    overdue_petitions: int


class OverdueResponse(BaseModel):
    total_overdue: int
    items: List[PetitionSummary]
