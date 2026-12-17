import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.exceptions import NotFoundError
from app.models.user import User
from app.schemas.notification import NotificationListResponse
from app.services.notification_service import list_user_notifications, mark_notification_read

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", response_model=NotificationListResponse)
def get_notifications(
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_user_notifications(db, current_user.id, limit=limit)


@router.patch("/{notification_id}/read")
def read_notification(
    notification_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = mark_notification_read(db, notification_id, current_user.id)
    if notif is None:
        raise NotFoundError("Notification not found.")
    return {"id": notif.id, "is_read": notif.is_read, "read_at": notif.read_at}
