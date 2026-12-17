from typing import List

from pydantic import BaseModel

from app.schemas.dashboard import CategoryDistributionItem, OfficialWorkloadItem, StatusDistributionItem, TrendPoint


class PetitionReportResponse(BaseModel):
    total_received: int
    pending_count: int
    resolved_count: int
    rejected_count: int
    overdue_count: int
    reassignment_count: int
    petitions_with_reassignments: int
    by_category: List[CategoryDistributionItem]
    by_status: List[StatusDistributionItem]
    monthly_trends: List[TrendPoint]


class WorkloadReportResponse(BaseModel):
    officials: List[OfficialWorkloadItem]


class CategoryProcessingTime(BaseModel):
    category_name: str
    total_cases: int
    resolved_cases: int
    average_pending_days: float
    average_resolution_days: float
    overdue_cases: int


class ProcessingTimeReportResponse(BaseModel):
    overall_average_pending_days: float
    overall_average_resolution_days: float
    by_category: List[CategoryProcessingTime]
