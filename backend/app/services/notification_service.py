import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.models.petition import Petition


def create_notification(
    db: Session,
    *,
    recipient_id: uuid.UUID,
    title: str,
    message: str,
    notification_type: str = "info",
    related_petition_id: Optional[uuid.UUID] = None,
    created_at: Optional[datetime] = None,
) -> Notification:
    notification = Notification(
        recipient_id=recipient_id,
        title=title,
        message=message,
        notification_type=notification_type,
        related_petition_id=related_petition_id,
        is_read=False,
        created_at=created_at or datetime.now(timezone.utc),
    )
    db.add(notification)
    return notification


def list_user_notifications(db: Session, user_id: uuid.UUID, limit: int = 50):
    stmt = (
        select(Notification, Petition.reference_number)
        .outerjoin(Petition, Notification.related_petition_id == Petition.id)
        .where(Notification.recipient_id == user_id)
        .order_by(Notification.created_at.desc())
        .limit(limit)
    )
    rows = db.execute(stmt).all()
    unread_count = sum(1 for notif, _ref in rows if not notif.is_read)
    items = [
        {
            "id": notif.id,
            "title": notif.title,
            "message": notif.message,
            "notification_type": notif.notification_type,
            "related_petition_id": notif.related_petition_id,
            "related_reference_number": ref,
            "is_read": notif.is_read,
            "read_at": notif.read_at,
            "created_at": notif.created_at,
        }
        for notif, ref in rows
    ]
    return {"unread_count": unread_count, "items": items}


def mark_notification_read(
    db: Session, notification_id: uuid.UUID, user_id: uuid.UUID
) -> Optional[Notification]:
    notif = db.execute(
        select(Notification).where(
            Notification.id == notification_id, Notification.recipient_id == user_id
        )
    ).scalar_one_or_none()
    if notif is None:
        return None
    if not notif.is_read:
        notif.is_read = True
        notif.read_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(notif)
    return notif
