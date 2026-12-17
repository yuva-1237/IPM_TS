from typing import List, Optional
import uuid

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_roles
from app.core.exceptions import ConflictError, NotFoundError, ValidationAppError
from app.core.security import hash_password
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.user import UserCreate, UserResponse, UserUpdate
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("", response_model=List[UserResponse])
def list_users(
    role: Optional[UserRole] = Query(default=None),
    active: Optional[bool] = Query(default=None),
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    stmt = select(User).order_by(User.created_at.desc())
    if role is not None:
        stmt = stmt.where(User.role == role.value)
    if active is not None:
        stmt = stmt.where(User.active.is_(active))
    return db.execute(stmt).scalars().all()


@router.post("", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    request: Request,
    payload: UserCreate,
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    normalized_email = payload.email.lower().strip()
    existing = db.execute(select(User).where(User.email == normalized_email)).scalar_one_or_none()
    if existing is not None:
        raise ConflictError("A user with this email address already exists.")

    user = User(
        name=payload.name.strip(),
        email=normalized_email,
        password_hash=hash_password(payload.password),
        role=payload.role.value,
        department=payload.department.strip() if payload.department else None,
        designation=payload.designation.strip() if payload.designation else None,
        active=True,
    )
    db.add(user)
    db.flush()

    record_audit_event(
        db,
        actor_id=current_user.id,
        action="USER_CREATED",
        entity_type="user",
        entity_id=str(user.id),
        metadata={"email": user.email, "role": user.role},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(user)
    return user


@router.get("/{user_id}", response_model=UserResponse)
def get_user(
    user_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User account not found.")
    return user


@router.patch("/{user_id}", response_model=UserResponse)
def update_user(
    request: Request,
    user_id: uuid.UUID,
    payload: UserUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User account not found.")

    data = payload.model_dump(exclude_unset=True)
    if user.id == current_user.id and data.get("active") is False:
        raise ValidationAppError("You cannot deactivate your own administrator account.")

    changes = {}
    for field, value in data.items():
        if field == "role" and value is not None:
            value = value.value
        if isinstance(value, str):
            value = value.strip()
        if getattr(user, field) != value:
            changes[field] = {"from": str(getattr(user, field)), "to": str(value)}
            setattr(user, field, value)

    if changes:
        record_audit_event(
            db,
            actor_id=current_user.id,
            action="USER_UPDATED",
            entity_type="user",
            entity_id=str(user.id),
            metadata={"changes": changes},
            ip_address=request.client.host if request.client else None,
        )
        db.commit()
        db.refresh(user)
    return user


@router.patch("/{user_id}/deactivate", response_model=UserResponse)
def deactivate_user(
    request: Request,
    user_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User account not found.")
    if user.id == current_user.id:
        raise ValidationAppError("You cannot deactivate your own administrator account.")

    user.active = False
    record_audit_event(
        db,
        actor_id=current_user.id,
        action="USER_DEACTIVATED",
        entity_type="user",
        entity_id=str(user.id),
        metadata={"email": user.email},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(user)
    return user
