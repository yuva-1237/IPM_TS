from datetime import datetime
from typing import List, Optional
import uuid

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.models.enums import PetitionPriority, PetitionStatus, UserRole
from app.models.user import User
from app.schemas.assignment import AssignPetitionRequest, ReassignPetitionRequest
from app.schemas.common import PaginatedResponse
from app.schemas.petition import (
    AssignmentItem,
    PetitionCreate,
    PetitionDetail,
    PetitionSummary,
    PetitionUpdate,
    RemarkRequest,
    StatusHistoryItem,
    StatusUpdateRequest,
)
from app.services.assignment_service import assign_petition, reassign_petition
from app.services.petition_service import (
    add_petition_remark,
    create_petition,
    get_petition_assignments,
    get_petition_detail,
    get_petition_history,
    list_petitions,
    update_petition_fields,
    update_petition_status,
)

router = APIRouter(prefix="/petitions", tags=["Petitions"])


@router.post("", response_model=PetitionDetail, status_code=status.HTTP_201_CREATED)
def register_petition(
    request: Request,
    payload: PetitionCreate,
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
):
    ip = request.client.host if request.client else None
    petition = create_petition(db, payload=payload, current_user=current_user, ip_address=ip)
    return get_petition_detail(db, petition_id=petition.id, current_user=current_user)


@router.get("", response_model=PaginatedResponse[PetitionSummary])
def get_petitions(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[PetitionStatus] = Query(default=None, alias="status"),
    category_id: Optional[uuid.UUID] = Query(default=None),
    official_id: Optional[uuid.UUID] = Query(default=None),
    priority: Optional[PetitionPriority] = Query(default=None),
    overdue: Optional[bool] = Query(default=None),
    min_pending_days: Optional[int] = Query(default=None, ge=0),
    max_pending_days: Optional[int] = Query(default=None, ge=0),
    date_from: Optional[datetime] = Query(default=None),
    date_to: Optional[datetime] = Query(default=None),
    sort_by: str = Query(default="registered_at"),
    sort_order: str = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=15, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_petitions(
        db,
        current_user=current_user,
        search=search,
        status_filter=status_filter.value if status_filter else None,
        category_id=category_id,
        official_id=official_id,
        priority=priority.value if priority else None,
        overdue=overdue,
        min_pending_days=min_pending_days,
        max_pending_days=max_pending_days,
        date_from=date_from,
        date_to=date_to,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@router.get("/{petition_id}", response_model=PetitionDetail)
def get_petition(
    petition_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_petition_detail(db, petition_id=petition_id, current_user=current_user)


@router.patch("/{petition_id}", response_model=PetitionDetail)
def patch_petition(
    request: Request,
    petition_id: uuid.UUID,
    payload: PetitionUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
):
    ip = request.client.host if request.client else None
    return update_petition_fields(
        db, petition_id=petition_id, payload=payload, current_user=current_user, ip_address=ip
    )


@router.get("/{petition_id}/history", response_model=List[StatusHistoryItem])
def get_history(
    petition_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_petition_history(db, petition_id=petition_id, current_user=current_user)


@router.get("/{petition_id}/assignments", response_model=List[AssignmentItem])
def get_assignments(
    petition_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_petition_assignments(db, petition_id=petition_id, current_user=current_user)


@router.post("/{petition_id}/assign", response_model=PetitionDetail)
def assign(
    request: Request,
    petition_id: uuid.UUID,
    payload: AssignPetitionRequest,
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    ip = request.client.host if request.client else None
    return assign_petition(
        db,
        petition_id=petition_id,
        official_id=payload.official_id,
        reason=payload.reason,
        current_user=current_user,
        ip_address=ip,
    )


@router.post("/{petition_id}/reassign", response_model=PetitionDetail)
def reassign(
    request: Request,
    petition_id: uuid.UUID,
    payload: ReassignPetitionRequest,
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    ip = request.client.host if request.client else None
    return reassign_petition(
        db,
        petition_id=petition_id,
        new_official_id=payload.new_official_id,
        reason=payload.reason,
        current_user=current_user,
        ip_address=ip,
    )


@router.patch("/{petition_id}/status", response_model=PetitionDetail)
def change_status(
    request: Request,
    petition_id: uuid.UUID,
    payload: StatusUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ip = request.client.host if request.client else None
    return update_petition_status(
        db,
        petition_id=petition_id,
        payload=payload,
        current_user=current_user,
        ip_address=ip,
    )


@router.post("/{petition_id}/remarks", response_model=PetitionDetail)
def add_remark(
    request: Request,
    petition_id: uuid.UUID,
    payload: RemarkRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ip = request.client.host if request.client else None
    return add_petition_remark(
        db,
        petition_id=petition_id,
        payload=payload,
        current_user=current_user,
        ip_address=ip,
    )
