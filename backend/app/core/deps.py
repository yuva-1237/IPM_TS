import uuid
from typing import Callable

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt.exceptions import InvalidTokenError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import AuthenticationError, AuthorizationError
from app.core.security import decode_access_token
from app.models.enums import UserRole
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Resolve and authenticate the current active user from the JWT bearer token."""
    if not credentials or not credentials.credentials:
        raise AuthenticationError("Authentication token is required.")

    try:
        payload = decode_access_token(credentials.credentials)
        user_id = uuid.UUID(str(payload["sub"]))
    except (InvalidTokenError, ValueError, KeyError) as exc:
        raise AuthenticationError("Invalid or expired authentication token.") from exc

    user = db.get(User, user_id)
    if user is None:
        raise AuthenticationError("Authenticated user account no longer exists.")
    if not user.active:
        raise AuthenticationError("This user account has been deactivated.")

    return user


def require_roles(*allowed_roles: UserRole) -> Callable[[User], User]:
    """Dependency factory enforcing server-side role checks."""
    allowed_values = {role.value for role in allowed_roles}

    def _dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_values:
            raise AuthorizationError("You are not authorized to access this resource.")
        return current_user

    return _dependency
