from typing import Any
import uuid
import httpx
from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from backend.app.auth.dependencies import get_current_user
from backend.app.auth.models import AuthenticatedUser
from backend.app.config import get_settings
from backend.app.core.database import get_db
from backend.app.core.errors import JesterAPIException
from backend.app.ai_gateway.models import (
    AiChatRequest,
    DailyEnergyContextInput,
)

router = APIRouter(prefix="/ai", tags=["ai"])

FORBIDDEN_CONTEXT_KEYS = frozenset({
    "birth_date",
    "birth_time",
    "birth_time_precision",
    "birth_timezone",
    "birth_city_id",
    "latitude",
    "longitude",
    "place_label",
    "astro_private",
    "houses",
    "email",
    "phone",
    "messages",
    "password",
    "token",
})


def sanitize_context_dict(payload: dict[str, Any]) -> dict[str, Any]:
    """Recursively remove forbidden private keys from outgoing AI payloads."""
    sanitized: dict[str, Any] = {}
    for key, value in payload.items():
        if key.lower() in FORBIDDEN_CONTEXT_KEYS:
            continue
        if isinstance(value, dict):
            sanitized[key] = sanitize_context_dict(value)
        elif isinstance(value, list):
            sanitized[key] = [
                sanitize_context_dict(item) if isinstance(item, dict) else item
                for item in value
            ]
        else:
            sanitized[key] = value
    return sanitized


def build_safe_ai_user_context(
    conn: Any,
    user_id: uuid.UUID,
    daily_context: DailyEnergyContextInput | None = None,
) -> dict[str, Any]:
    """
    Assemble strictly safe user context for JesterAI.
    Never queries public.birth_data or public.astro_private.
    """
    display_name: str | None = None
    sun_sign: str | None = None
    moon_sign: str | None = None
    element_primary: str | None = None

    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT p.display_name, p.first_name, a.sun_sign, a.moon_sign, a.element_primary
            FROM public.profiles p
            LEFT JOIN public.astro_safe_profile a ON a.user_id = p.id
            WHERE p.id = %s;
            """,
            (str(user_id),),
        )
        row = cur.fetchone()
        if row:
            display_name = row.get("first_name") or row.get("display_name")
            sun_sign = row.get("sun_sign")
            moon_sign = row.get("moon_sign")
            element_primary = row.get("element_primary")

    custom_attributes: dict[str, Any] = {}
    if moon_sign:
        custom_attributes["moon_sign"] = str(moon_sign)
    if element_primary:
        custom_attributes["element_primary"] = str(element_primary)
    if daily_context:
        safe_daily: dict[str, Any] = {}
        if daily_context.date:
            safe_daily["date"] = daily_context.date[:32]
        if daily_context.label:
            safe_daily["label"] = daily_context.label[:120]
        if daily_context.observation:
            safe_daily["observation"] = daily_context.observation[:500]
        if safe_daily:
            custom_attributes["daily_energy_context"] = safe_daily

    raw_context: dict[str, Any] = {
        "name": str(display_name)[:100] if display_name else None,
        "zodiac": str(sun_sign)[:50] if sun_sign else None,
        "custom_attributes": sanitize_context_dict(custom_attributes),
    }
    # Never send birth_date or private keys; explicit strip before leaving boundary
    sanitized = sanitize_context_dict(raw_context)
    sanitized["birth_date"] = None
    return sanitized


def _jester_ai_headers() -> dict[str, str]:
    settings = get_settings()
    headers = {"Content-Type": "application/json"}
    if settings.JESTER_AI_API_KEY:
        key_val = settings.JESTER_AI_API_KEY.get_secret_value().strip()
        if key_val:
            headers["X-Jester-API-Key"] = key_val
    return headers


async def forward_to_jester_ai(
    method: str,
    path: str,
    json_body: dict[str, Any] | None = None,
    params: dict[str, Any] | None = None,
) -> tuple[int, Any]:
    """Forward an HTTP request to JesterAI service with fail-closed timeout handling."""
    settings = get_settings()
    url = f"{settings.JESTER_AI_BASE_URL.rstrip('/')}{path}"
    try:
        async with httpx.AsyncClient(timeout=settings.JESTER_AI_TIMEOUT_SECONDS) as client:
            response = await client.request(
                method=method,
                url=url,
                json=json_body,
                params=params,
                headers=_jester_ai_headers(),
            )
    except (httpx.RequestError, httpx.TimeoutException) as exc:
        raise JesterAPIException(
            status_code=503,
            error_code="ai_service_unavailable",
            message="JesterAI დროებით მიუწვდომელია. სცადეთ მოგვიანებით.",
        ) from exc

    try:
        data = response.json()
    except ValueError:
        data = {"detail": response.text}

    return response.status_code, data


def _handle_upstream_status(status_code: int, data: Any) -> Any:
    if status_code == 402:
        return JSONResponse(status_code=402, content=data if isinstance(data, dict) else {"error": "QUOTA_EXCEEDED"})
    if status_code >= 500:
        raise JesterAPIException(
            status_code=503,
            error_code="ai_service_unavailable",
            message="JesterAI დროებით მიუწვდომელია. სცადეთ მოგვიანებით.",
        )
    if status_code >= 400:
        detail = data.get("detail", data) if isinstance(data, dict) else data
        msg = detail.get("message") if isinstance(detail, dict) else str(detail or "JesterAI მოთხოვნა ვერ შესრულდა.")
        code = detail.get("error", f"ai_upstream_{status_code}") if isinstance(detail, dict) else f"ai_upstream_{status_code}"
        raise JesterAPIException(
            status_code=status_code,
            error_code=str(code).lower(),
            message=str(msg),
        )
    return data


@router.post("/chat")
async def chat_with_jester_ai(
    payload: AiChatRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    conn=Depends(get_db),
):
    """
    Privacy-safe gateway to JesterAI /api/chat.
    Identity is derived strictly from verified JWT sub.
    """
    safe_context = build_safe_ai_user_context(
        conn=conn,
        user_id=current_user.id,
        daily_context=payload.daily_context,
    )
    upstream_payload: dict[str, Any] = {
        "message": payload.message,
        "user_id": str(current_user.id),
        "user_context": safe_context,
    }
    if payload.conversation_id:
        upstream_payload["conversation_id"] = payload.conversation_id
    if payload.idempotency_key:
        upstream_payload["idempotency_key"] = payload.idempotency_key

    status_code, data = await forward_to_jester_ai("POST", "/api/chat", json_body=upstream_payload)
    return _handle_upstream_status(status_code, data)


@router.get("/quota")
async def get_jester_ai_quota(
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Returns remaining free questions & 3+5 gift eligibility for the authenticated user."""
    status_code, data = await forward_to_jester_ai("GET", f"/api/quota/{current_user.id}")
    return _handle_upstream_status(status_code, data)


@router.post("/quota/claim-gift")
async def claim_jester_ai_gift(
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Claims the one-time +5 gift questions after initial 3 free questions are exhausted."""
    status_code, data = await forward_to_jester_ai("POST", f"/api/quota/{current_user.id}/claim-gift")
    return _handle_upstream_status(status_code, data)


@router.get("/conversations/{conversation_id}")
async def get_jester_ai_conversation(
    conversation_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Fetches a JesterAI conversation owned by the authenticated user."""
    status_code, data = await forward_to_jester_ai(
        "GET",
        f"/api/conversations/{conversation_id}",
        params={"user_id": str(current_user.id)},
    )
    return _handle_upstream_status(status_code, data)
