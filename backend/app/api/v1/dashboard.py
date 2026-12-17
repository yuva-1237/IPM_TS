from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.schemas.dashboard import (
    CategoryDistributionItem,
    DashboardSummaryResponse,
    OfficialWorkloadItem,
    OverdueResponse,
    TrendPoint,
)
from app.services.dashboard_service import (
    get_category_distribution,
    get_dashboard_summary,
    get_dashboard_trends,
    get_official_workload,
    get_overdue_petitions,
)

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummaryResponse)
def dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_dashboard_summary(db, current_user)


@router.get("/trends", response_model=List[TrendPoint])
def dashboard_trends(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_dashboard_trends(db, current_user)


@router.get("/category-distribution", response_model=List[CategoryDistributionItem])
def category_distribution(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_category_distribution(db, current_user)


@router.get("/official-workload", response_model=List[OfficialWorkloadItem])
def official_workload(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_official_workload(db, current_user)


@router.get("/overdue", response_model=OverdueResponse)
def overdue_petitions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_overdue_petitions(db, current_user)
