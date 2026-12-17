from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.rate_limit import limiter
from app.models.user import User
from app.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserProfile,
)
from app.schemas.common import MessageResponse
from app.services.auth_service import (
    authenticate_user,
    change_user_password,
    logout_user,
    refresh_access_token,
    request_password_reset,
    reset_password_with_token,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login", response_model=TokenResponse)
@limiter.limit("15/minute")
def login(request: Request, payload: LoginRequest, db: Session = Depends(get_db)):
    ip = request.client.host if request.client else None
    return authenticate_user(db, email=payload.email, password=payload.password, ip_address=ip)


@router.post("/refresh", response_model=TokenResponse)
@limiter.limit("30/minute")
def refresh(request: Request, payload: RefreshRequest, db: Session = Depends(get_db)):
    ip = request.client.host if request.client else None
    return refresh_access_token(db, raw_refresh_token=payload.refresh_token, ip_address=ip)


@router.post("/logout", response_model=MessageResponse)
def logout(
    request: Request,
    payload: LogoutRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ip = request.client.host if request.client else None
    raw_token = payload.refresh_token if payload else None
    logout_user(db, user=current_user, raw_refresh_token=raw_token, ip_address=ip)
    return MessageResponse(message="Logged out successfully.")


@router.get("/me", response_model=UserProfile)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/forgot-password")
@limiter.limit("5/minute")
def forgot_password(
    request: Request, payload: ForgotPasswordRequest, db: Session = Depends(get_db)
):
    ip = request.client.host if request.client else None
    raw_token = request_password_reset(db, email=payload.email, ip_address=ip)
    settings = get_settings()
    response = {
        "message": (
            "If an active account matches that email, a password reset request has been logged "
            "for administrative verification."
        )
    }
    if settings.app_env == "development" and raw_token:
        response["dev_reset_token"] = raw_token
    return response


@router.post("/reset-password", response_model=MessageResponse)
@limiter.limit("10/minute")
def reset_password(
    request: Request, payload: ResetPasswordRequest, db: Session = Depends(get_db)
):
    ip = request.client.host if request.client else None
    reset_password_with_token(
        db, token=payload.token, new_password=payload.new_password, ip_address=ip
    )
    return MessageResponse(message="Password has been reset successfully.")


@router.post("/change-password", response_model=MessageResponse)
def change_password(
    request: Request,
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ip = request.client.host if request.client else None
    change_user_password(
        db,
        user=current_user,
        current_password=payload.current_password,
        new_password=payload.new_password,
        ip_address=ip,
    )
    return MessageResponse(message="Password updated successfully.")
