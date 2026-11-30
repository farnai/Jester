import uuid
from typing import Annotated
from fastapi import Depends, Header, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import psycopg
from psycopg.rows import dict_row

from backend.app.core.database import get_db
from backend.app.core.errors import ForbiddenException, UnauthorizedException
from backend.app.auth.jwt import verify_supabase_jwt
from backend.app.auth.models import AuthenticatedUser

http_bearer = HTTPBearer(auto_error=False)


def get_token_from_header(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(http_bearer)],
    authorization: Annotated[str | None, Header()] = None,
) -> str:
    if credentials is not None and credentials.scheme.lower() == "bearer":
        return credentials.credentials
    if authorization is not None and authorization.startswith("Bearer "):
        return authorization.split(" ", 1)[1].strip()
    raise UnauthorizedException(
        message="Missing Bearer authentication token",
        error_code="missing_token",
    )


def get_current_user(
    token: Annotated[str, Depends(get_token_from_header)],
) -> AuthenticatedUser:
    """
    Validates the Bearer token and returns the AuthenticatedUser context.
    The caller's authenticated identity is strictly derived from JWT.sub.
    """
    return verify_supabase_jwt(token)


def get_optional_user(
    request: Request,
) -> AuthenticatedUser | None:
    """
    Extracts user if a valid Bearer token is provided, otherwise returns None.
    """
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        return None
    token = auth_header.split(" ", 1)[1].strip()
    try:
        return verify_supabase_jwt(token)
    except UnauthorizedException:
        return None


def require_role(allowed_roles: list[str]):
    def role_checker(
        current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    ) -> AuthenticatedUser:
        user_roles = {current_user.role}
        if "role" in current_user.app_metadata:
            user_roles.add(str(current_user.app_metadata["role"]))
        if "roles" in current_user.app_metadata and isinstance(current_user.app_metadata["roles"], list):
            user_roles.update(str(r) for r in current_user.app_metadata["roles"])

        if not user_roles.intersection(set(allowed_roles)):
            raise ForbiddenException(
                message=f"Role '{current_user.role}' is not authorized to access this resource"
            )
        return current_user

    return role_checker


require_copywriter_or_admin = require_role(["copywriter", "admin", "service_role"])


def verify_adult_user(user_id: uuid.UUID | str, db: psycopg.Connection) -> None:
    """
    Authoritative server-side verification of adult eligibility (18+).
    Enforces that:
    1. A birth_data record exists with a non-null birth_date (age verification completed).
    2. The user is strictly at least 18 years old as of current_date.
    Fails closed with ForbiddenException:
    - 'age_verification_required' if birth_data/birth_date is missing.
    - 'underage_social_access_denied' if the user is under 18.
    """
    with db.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT birth_date,
                   (birth_date <= (current_date - interval '18 years')) AS is_adult
            FROM public.birth_data
            WHERE user_id = %s;
            """,
            (user_id,),
        )
        row = cur.fetchone()
        if not row or not row.get("birth_date"):
            raise ForbiddenException(
                message="Birth date is required to access social features",
                error_code="age_verification_required",
            )
        if not row.get("is_adult"):
            raise ForbiddenException(
                message="You must be at least 18 years old to access social features",
                error_code="underage_social_access_denied",
            )


def require_adult_user(
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    db: Annotated[psycopg.Connection, Depends(get_db)],
) -> AuthenticatedUser:
    """
    FastAPI dependency that enforces authenticated caller identity AND adult status (18+).
    Machine-to-machine service_role bypasses adult verification.
    """
    if current_user.role == "service_role":
        return current_user
    verify_adult_user(current_user.id, db)
    return current_user

