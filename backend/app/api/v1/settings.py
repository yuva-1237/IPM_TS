from typing import List
import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_roles
from app.core.exceptions import NotFoundError
from app.models.enums import UserRole
from app.models.setting import SystemSetting
from app.models.user import User
from app.models.workflow import WorkflowTransition
from app.schemas.setting import (
    SystemSettingResponse,
    SystemSettingUpdate,
    WorkflowTransitionItem,
    WorkflowTransitionUpdate,
)
from app.services.audit_service import record_audit_event
from app.services.workflow_service import ensure_default_transitions

router = APIRouter(prefix="/settings", tags=["System Settings"])


@router.get("", response_model=List[SystemSettingResponse])
def list_settings(
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    return db.execute(select(SystemSetting).order_by(SystemSetting.key.asc())).scalars().all()


@router.get("/workflow-transitions", response_model=List[WorkflowTransitionItem])
def list_workflow_transitions(
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    ensure_default_transitions(db)
    db.commit()
    return (
        db.execute(
            select(WorkflowTransition).order_by(
                WorkflowTransition.from_status.asc(), WorkflowTransition.to_status.asc()
            )
        )
        .scalars()
        .all()
    )


@router.patch("/workflow-transitions/{transition_id}", response_model=WorkflowTransitionItem)
def update_workflow_transition(
    request: Request,
    transition_id: uuid.UUID,
    payload: WorkflowTransitionUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    transition = db.get(WorkflowTransition, transition_id)
    if transition is None:
        raise NotFoundError("Workflow transition rule not found.")

    transition.allowed_roles = payload.allowed_roles
    transition.requires_remark = payload.requires_remark
    transition.active = payload.active

    record_audit_event(
        db,
        actor_id=current_user.id,
        action="WORKFLOW_TRANSITION_UPDATED",
        entity_type="workflow_transition",
        entity_id=str(transition.id),
        metadata={
            "from_status": transition.from_status,
            "to_status": transition.to_status,
            "allowed_roles": transition.allowed_roles,
            "active": transition.active,
        },
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(transition)
    return transition


@router.put("/{key}", response_model=SystemSettingResponse)
def upsert_setting(
    request: Request,
    key: str,
    payload: SystemSettingUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    setting = db.get(SystemSetting, key)
    if setting is None:
        setting = SystemSetting(
            key=key,
            value_json=payload.value_json,
            description=payload.description,
            updated_by=current_user.id,
        )
        db.add(setting)
    else:
        setting.value_json = payload.value_json
        if payload.description is not None:
            setting.description = payload.description
        setting.updated_by = current_user.id

    record_audit_event(
        db,
        actor_id=current_user.id,
        action="SYSTEM_SETTING_UPDATED",
        entity_type="system_setting",
        entity_id=key,
        metadata={"key": key},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(setting)
    return setting
