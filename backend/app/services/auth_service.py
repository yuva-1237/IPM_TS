from datetime import datetime, timedelta, timezone
from typing import Optional
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AuthenticationError, NotFoundError, ValidationAppError
from app.core.security import (
    create_access_token,
    generate_opaque_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.token import PasswordResetToken, RefreshToken
from app.models.user import User
from app.services.audit_service import record_audit_event


def authenticate_user(
    db: Session, *, email: str, password: str, ip_address: Optional[str] = None
) -> dict:
    user = db.execute(select(User).where(User.email == email.lower().strip())).scalar_one_or_none()
    if user is None or not verify_password(password, user.password_hash):
        record_audit_event(
            db,
            actor_id=user.id if user else None,
            action="USER_LOGIN_FAILED",
            entity_type="auth",
            entity_id=email.lower().strip(),
            metadata={"reason": "invalid_credentials"},
            ip_address=ip_address,
        )
        db.commit()
        raise AuthenticationError("Invalid email or password.")

    if not user.active:
        record_audit_event(
            db,
            actor_id=user.id,
            action="USER_LOGIN_BLOCKED",
            entity_type="user",
            entity_id=str(user.id),
            metadata={"reason": "inactive_account"},
            ip_address=ip_address,
        )
        db.commit()
        raise AuthenticationError("Your account has been deactivated. Contact an administrator.")

    return _issue_token_pair(db, user, ip_address=ip_address, action="USER_LOGIN")


def _issue_token_pair(
    db: Session, user: User, *, ip_address: Optional[str], action: str
) -> dict:
    settings = get_settings()
    access_token, _exp = create_access_token(str(user.id), user.role)
    raw_refresh = generate_opaque_token()
    refresh_expires = datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_expire_days)

    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_token(raw_refresh),
            expires_at=refresh_expires,
        )
    )
    record_audit_event(
        db,
        actor_id=user.id,
        action=action,
        entity_type="user",
        entity_id=str(user.id),
        metadata={"role": user.role},
        ip_address=ip_address,
    )
    db.commit()

    return {
        "access_token": access_token,
        "refresh_token": raw_refresh,
        "token_type": "bearer",
        "expires_in": settings.access_token_expire_minutes * 60,
        "user": user,
    }


def refresh_access_token(
    db: Session, *, raw_refresh_token: str, ip_address: Optional[str] = None
) -> dict:
    token_digest = hash_token(raw_refresh_token)
    stored = db.execute(
        select(RefreshToken).where(RefreshToken.token_hash == token_digest)
    ).scalar_one_or_none()

    now = datetime.now(timezone.utc)
    if stored is None or stored.revoked_at is not None:
        raise AuthenticationError("Refresh token is invalid or revoked.")

    expires_at = stored.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        raise AuthenticationError("Session has expired. Please sign in again.")

    user = db.get(User, stored.user_id)
    if user is None or not user.active:
        raise AuthenticationError("Account is inactive or unavailable.")

    # Rotate refresh token
    stored.revoked_at = now
    return _issue_token_pair(db, user, ip_address=ip_address, action="USER_TOKEN_REFRESH")


def logout_user(
    db: Session,
    *,
    user: User,
    raw_refresh_token: Optional[str],
    ip_address: Optional[str] = None,
) -> None:
    now = datetime.now(timezone.utc)
    if raw_refresh_token:
        token_digest = hash_token(raw_refresh_token)
        stored = db.execute(
            select(RefreshToken).where(
                RefreshToken.token_hash == token_digest,
                RefreshToken.user_id == user.id,
            )
        ).scalar_one_or_none()
        if stored and stored.revoked_at is None:
            stored.revoked_at = now
    else:
        tokens = (
            db.execute(
                select(RefreshToken).where(
                    RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)
                )
            )
            .scalars()
            .all()
        )
        for tok in tokens:
            tok.revoked_at = now

    record_audit_event(
        db,
        actor_id=user.id,
        action="USER_LOGOUT",
        entity_type="user",
        entity_id=str(user.id),
        metadata={},
        ip_address=ip_address,
    )
    db.commit()


def request_password_reset(
    db: Session, *, email: str, ip_address: Optional[str] = None
) -> Optional[str]:
    """Create a short-lived password reset token if account exists and is active."""
    user = db.execute(select(User).where(User.email == email.lower().strip())).scalar_one_or_none()
    if user is None or not user.active:
        return None

    raw_token = generate_opaque_token()
    expires_at = datetime.now(timezone.utc) + timedelta(hours=1)
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=expires_at,
        )
    )
    record_audit_event(
        db,
        actor_id=user.id,
        action="PASSWORD_RESET_REQUESTED",
        entity_type="user",
        entity_id=str(user.id),
        metadata={},
        ip_address=ip_address,
    )
    db.commit()
    return raw_token


def reset_password_with_token(
    db: Session, *, token: str, new_password: str, ip_address: Optional[str] = None
) -> None:
    digest = hash_token(token)
    reset_entry = db.execute(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == digest)
    ).scalar_one_or_none()

    now = datetime.now(timezone.utc)
    if reset_entry is None or reset_entry.used_at is not None:
        raise ValidationAppError("Password reset token is invalid or already used.")

    expires_at = reset_entry.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        raise ValidationAppError("Password reset token has expired.")

    user = db.get(User, reset_entry.user_id)
    if user is None or not user.active:
        raise NotFoundError("Account associated with reset token was not found.")

    user.password_hash = hash_password(new_password)
    reset_entry.used_at = now
    record_audit_event(
        db,
        actor_id=user.id,
        action="PASSWORD_RESET_COMPLETED",
        entity_type="user",
        entity_id=str(user.id),
        metadata={},
        ip_address=ip_address,
    )
    db.commit()


def change_user_password(
    db: Session,
    *,
    user: User,
    current_password: str,
    new_password: str,
    ip_address: Optional[str] = None,
) -> None:
    if not verify_password(current_password, user.password_hash):
        raise AuthenticationError("Current password is incorrect.")
    user.password_hash = hash_password(new_password)
    record_audit_event(
        db,
        actor_id=user.id,
        action="USER_PASSWORD_CHANGED",
        entity_type="user",
        entity_id=str(user.id),
        metadata={},
        ip_address=ip_address,
    )
    db.commit()
