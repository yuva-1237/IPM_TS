from datetime import datetime
from typing import Optional
import uuid

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_roles
from app.models.enums import PetitionStatus, UserRole
from app.models.user import User
from app.schemas.report import (
    PetitionReportResponse,
    ProcessingTimeReportResponse,
    WorkloadReportResponse,
)
from app.services.report_service import (
    export_petitions_csv,
    get_petition_report,
    get_processing_time_report,
    get_workload_report,
)

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/petitions", response_model=PetitionReportResponse)
def petitions_report(
    category_id: Optional[uuid.UUID] = Query(default=None),
    date_from: Optional[datetime] = Query(default=None),
    date_to: Optional[datetime] = Query(default=None),
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
):
    return get_petition_report(
        db,
        current_user=current_user,
        category_id=category_id,
        date_from=date_from,
        date_to=date_to,
    )


@router.get("/workload", response_model=WorkloadReportResponse)
def workload_report(
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
):
    return get_workload_report(db, current_user)


@router.get("/processing-time", response_model=ProcessingTimeReportResponse)
def processing_time_report(
    category_id: Optional[uuid.UUID] = Query(default=None),
    date_from: Optional[datetime] = Query(default=None),
    date_to: Optional[datetime] = Query(default=None),
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
):
    return get_processing_time_report(
        db,
        current_user=current_user,
        category_id=category_id,
        date_from=date_from,
        date_to=date_to,
    )


@router.get("/export")
def export_report_csv(
    category_id: Optional[uuid.UUID] = Query(default=None),
    status_filter: Optional[PetitionStatus] = Query(default=None, alias="status"),
    date_from: Optional[datetime] = Query(default=None),
    date_to: Optional[datetime] = Query(default=None),
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
):
    csv_content = export_petitions_csv(
        db,
        current_user=current_user,
        category_id=category_id,
        status_filter=status_filter.value if status_filter else None,
        date_from=date_from,
        date_to=date_to,
    )
    return Response(
        content=csv_content,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="janaseva-petitions-report.csv"',
            "Cache-Control": "private, no-store",
        },
    )
