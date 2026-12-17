from typing import List, Optional
import uuid

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.exceptions import ConflictError, NotFoundError
from app.models.category import Category
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.category import CategoryCreate, CategoryResponse, CategoryUpdate
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/categories", tags=["Categories"])


@router.get("", response_model=List[CategoryResponse])
def list_categories(
    active_only: Optional[bool] = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Category).order_by(Category.name.asc())
    if active_only:
        stmt = stmt.where(Category.active.is_(True))
    return db.execute(stmt).scalars().all()


@router.post("", response_model=CategoryResponse, status_code=status.HTTP_201_CREATED)
def create_category(
    request: Request,
    payload: CategoryCreate,
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    existing = db.execute(
        select(Category).where(Category.name.ilike(payload.name.strip()))
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError("A category with this name already exists.")

    cat = Category(
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        pending_threshold_days=payload.pending_threshold_days,
        active=True,
    )
    db.add(cat)
    db.flush()

    record_audit_event(
        db,
        actor_id=current_user.id,
        action="CATEGORY_CREATED",
        entity_type="category",
        entity_id=str(cat.id),
        metadata={"name": cat.name, "pending_threshold_days": cat.pending_threshold_days},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(cat)
    return cat


@router.patch("/{category_id}", response_model=CategoryResponse)
def update_category(
    request: Request,
    category_id: uuid.UUID,
    payload: CategoryUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    cat = db.get(Category, category_id)
    if cat is None:
        raise NotFoundError("Category not found.")

    data = payload.model_dump(exclude_unset=True)
    changes = {}
    for field, value in data.items():
        if isinstance(value, str):
            value = value.strip()
        if getattr(cat, field) != value:
            changes[field] = {"from": getattr(cat, field), "to": value}
            setattr(cat, field, value)

    if changes:
        record_audit_event(
            db,
            actor_id=current_user.id,
            action="CATEGORY_UPDATED",
            entity_type="category",
            entity_id=str(cat.id),
            metadata={"name": cat.name, "changes": changes},
            ip_address=request.client.host if request.client else None,
        )
        db.commit()
        db.refresh(cat)
    return cat
