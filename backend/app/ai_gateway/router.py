from typing import Any
import uuid
import httpx
from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse, StreamingResponse

from backend.app.astrology.calculator import longitude_to_sign
from backend.app.auth.dependencies import get_current_user
from backend.app.auth.models import AuthenticatedUser
from backend.app.compatibility.engine import CompatibilityEngine, fetch_user_intent_slugs
from backend.app.compatibility.synastry_v2 import build_context_lenses
from backend.app.config import get_settings
from backend.app.core.canonical import canonical_pair, canonical_pair_seed
from backend.app.core.database import get_db
from backend.app.core.errors import JesterAPIException
from backend.app.wallet.service import (
    AI_QUESTION_PACK_QUESTIONS,
    PRICING_CONFIG,
    get_or_create_wallet,
    refund_ai_pack_stars,
    spend_stars_for_ai_pack,
)
from backend.app.ai_gateway.models import (
    AiChatRequest,
    AiSurfaceContextInput,
    AiUnlockPackRequest,
    DailyEnergyContextInput,
)

router = APIRouter(prefix="/ai", tags=["ai"])
_COMPAT_SERVICE = CompatibilityEngine()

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
    "retrogrades",
    "sun_longitude",
    "moon_longitude",
    "mercury_longitude",
    "venus_longitude",
    "mars_longitude",
    "jupiter_longitude",
    "saturn_longitude",
    "uranus_longitude",
    "neptune_longitude",
    "pluto_longitude",
    "ascendant_longitude",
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


def _build_safe_relationship_context(
    cur: Any,
    viewer_id: uuid.UUID,
    target_id: uuid.UUID,
) -> dict[str, Any] | None:
    """
    Build strictly authorized, non-private relational context for two users.
    Returns None (fail-closed, no existence leak) if blocked or non-discoverable without connection.
    """
    if viewer_id == target_id:
        return None
    cur.execute("SELECT public.is_user_blocked(%s, %s) AS blocked;", (viewer_id, target_id))
    blk = cur.fetchone()
    if blk and blk.get("blocked"):
        return None

    u_a, u_b = canonical_pair(viewer_id, target_id)
    cur.execute(
        """
        SELECT
            p.id, p.first_name, p.display_name, p.city, p.occupation, p.is_discoverable,
            a.sun_sign, a.moon_sign, a.ascendant_sign,
            public.has_active_connection(%s, %s) AS is_connected
        FROM public.profiles p
        LEFT JOIN public.astro_safe_profile a ON a.user_id = p.id
        WHERE p.id = %s;
        """,
        (u_a, u_b, str(target_id)),
    )
    t_row = cur.fetchone()
    if not t_row:
        return None
    if not t_row.get("is_discoverable") and not t_row.get("is_connected"):
        return None

    rel: dict[str, Any] = {}
    t_name = (t_row.get("first_name") or t_row.get("display_name") or "").strip()
    if t_name:
        rel["target_name"] = t_name[:80]
    if t_row.get("city") and str(t_row["city"]).strip():
        rel["target_city"] = str(t_row["city"]).strip()[:80]
    if t_row.get("occupation") and str(t_row["occupation"]).strip():
        rel["target_occupation"] = str(t_row["occupation"]).strip()[:80]
    for k in ("sun_sign", "moon_sign", "ascendant_sign"):
        if t_row.get(k):
            rel[f"target_{k}"] = str(t_row[k])

    cur.execute(
        """
        SELECT i.name,
            EXISTS(SELECT 1 FROM public.user_interests mine WHERE mine.user_id = %s AND mine.interest_id = i.id) AS shared
        FROM public.user_interests ui
        JOIN public.interests i ON i.id = ui.interest_id
        WHERE ui.user_id = %s AND i.status = 'active'
        ORDER BY shared DESC, i.sort_order, i.id
        LIMIT 10;
        """,
        (str(viewer_id), str(target_id)),
    )
    shared_interests: list[str] = []
    distinct_interests: list[str] = []
    for irow in cur.fetchall():
        iname = (irow.get("name") or "").strip()[:48]
        if not iname:
            continue
        if irow.get("shared"):
            shared_interests.append(iname)
        elif len(distinct_interests) < 4:
            distinct_interests.append(iname)
    if shared_interests:
        rel["shared_interests"] = shared_interests[:8]
    if distinct_interests:
        rel["distinct_interests"] = distinct_interests

    cur.execute(
        "SELECT user_id, data_version, birth_time_precision FROM public.birth_data WHERE user_id IN (%s, %s);",
        (u_a, u_b),
    )
    bd_map = {r["user_id"]: r for r in cur.fetchall()}
    cur.execute("SELECT * FROM public.astro_private WHERE user_id IN (%s, %s);", (u_a, u_b))
    ap_map = {r["user_id"]: r for r in cur.fetchall()}

    if (
        u_a in bd_map
        and u_b in bd_map
        and u_a in ap_map
        and u_b in ap_map
        and ap_map[u_a].get("source_birth_data_version") == bd_map[u_a].get("data_version")
        and ap_map[u_b].get("source_birth_data_version") == bd_map[u_b].get("data_version")
    ):
        calc = _COMPAT_SERVICE.calculate_v2(
            person_a_id=u_a,
            person_a_version=int(bd_map[u_a]["data_version"]),
            person_a_precision=str(bd_map[u_a].get("birth_time_precision") or "exact"),
            person_a_placements=ap_map[u_a],
            person_b_id=u_b,
            person_b_version=int(bd_map[u_b]["data_version"]),
            person_b_precision=str(bd_map[u_b].get("birth_time_precision") or "exact"),
            person_b_placements=ap_map[u_b],
        )
        intent_map = fetch_user_intent_slugs(cur, u_a, u_b)
        pair_seed = canonical_pair_seed(u_a, int(bd_map[u_a]["data_version"]), u_b, int(bd_map[u_b]["data_version"]))
        lenses = build_context_lenses(
            dimensions=calc.dimensions,
            friction_index=calc.friction_index,
            signals=calc.signals,
            house_themes=calc.house_themes,
            source_intent_slugs=intent_map.get(viewer_id, set()),
            target_intent_slugs=intent_map.get(target_id, set()),
            seed=pair_seed,
        )
        rel["overall_score"] = int(round(calc.score))
        rel["dimensions"] = {k: int(round(v)) for k, v in calc.dimensions.items()}
        rel["balance_label"] = calc.balance_label
        if lenses:
            rel["friendship_tag"] = lenses[0].get("dynamic_tag")

    return rel


def build_safe_ai_user_context(
    conn: Any,
    user_id: uuid.UUID,
    daily_context: DailyEnergyContextInput | None = None,
    surface_context: AiSurfaceContextInput | None = None,
) -> dict[str, Any]:
    """
    Assemble strictly safe, symbolic user context for JesterAI.
    Never exposes birth_data, coordinates, degrees, houses, or raw astro_private fields;
    planetary longitudes are reduced server-side to categorical zodiac sign names only.
    """
    display_name: str | None = None
    occupation: str | None = None
    bio: str | None = None
    current_city: str | None = None
    sun_sign: str | None = None
    moon_sign: str | None = None
    ascendant_sign: str | None = None
    element_primary: str | None = None
    modality_primary: str | None = None
    planets: dict[str, str] = {}
    interests: list[str] = []
    relationship_context: dict[str, Any] | None = None

    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                p.display_name, p.first_name, p.occupation, p.bio, p.city,
                a.sun_sign, a.moon_sign, a.ascendant_sign,
                a.element_primary, a.modality_primary,
                ap.sun_longitude, ap.moon_longitude, ap.mercury_longitude,
                ap.venus_longitude, ap.mars_longitude, ap.jupiter_longitude,
                ap.saturn_longitude, ap.uranus_longitude, ap.neptune_longitude,
                ap.pluto_longitude
            FROM public.profiles p
            LEFT JOIN public.astro_safe_profile a ON a.user_id = p.id
            LEFT JOIN public.astro_private ap
                ON ap.user_id = p.id
                AND (a.user_id IS NULL OR ap.source_birth_data_version = a.source_birth_data_version)
            WHERE p.id = %s;
            """,
            (str(user_id),),
        )
        row = cur.fetchone()
        if row:
            display_name = row.get("first_name") or row.get("display_name")
            occ_raw = row.get("occupation")
            occupation = str(occ_raw).strip()[:80] if occ_raw and str(occ_raw).strip() else None
            bio_raw = row.get("bio")
            bio = str(bio_raw).strip()[:240] if bio_raw and str(bio_raw).strip() else None
            city_raw = row.get("city")
            current_city = str(city_raw).strip()[:80] if city_raw and str(city_raw).strip() else None
            sun_sign = row.get("sun_sign") or longitude_to_sign(row.get("sun_longitude"))
            moon_sign = row.get("moon_sign") or longitude_to_sign(row.get("moon_longitude"))
            ascendant_sign = row.get("ascendant_sign")
            element_primary = row.get("element_primary")
            modality_primary = row.get("modality_primary")

            if sun_sign:
                planets["sun"] = str(sun_sign)
            if moon_sign:
                planets["moon"] = str(moon_sign)
            if ascendant_sign:
                planets["ascendant"] = str(ascendant_sign)

            for body in ("mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"):
                sign_name = longitude_to_sign(row.get(f"{body}_longitude"))
                if sign_name:
                    planets[body] = sign_name

        cur.execute(
            """
            SELECT i.name
            FROM public.user_interests ui
            JOIN public.interests i ON i.id = ui.interest_id
            WHERE ui.user_id = %s AND i.status = 'active'
            ORDER BY i.sort_order, i.id
            LIMIT 12;
            """,
            (str(user_id),),
        )
        for int_row in cur.fetchall():
            name = (int_row.get("name") or "").strip()
            if name:
                interests.append(name[:60])

        if surface_context and surface_context.target_user_id:
            relationship_context = _build_safe_relationship_context(
                cur,
                user_id,
                surface_context.target_user_id,
            )

    custom_attributes: dict[str, Any] = {}
    if moon_sign:
        custom_attributes["moon_sign"] = str(moon_sign)
    if ascendant_sign:
        custom_attributes["ascendant_sign"] = str(ascendant_sign)
    if element_primary:
        custom_attributes["element_primary"] = str(element_primary)
    if modality_primary:
        custom_attributes["modality_primary"] = str(modality_primary)
    if planets:
        custom_attributes["planets"] = planets
    if occupation:
        custom_attributes["occupation"] = occupation
    if current_city:
        custom_attributes["current_city"] = current_city
    if bio:
        custom_attributes["bio"] = bio
    if interests:
        custom_attributes["interests"] = interests
    if relationship_context:
        custom_attributes["relationship_context"] = relationship_context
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
    if surface_context:
        safe_surface: dict[str, Any] = {
            "surface": (surface_context.surface or "ai")[:32],
        }
        if surface_context.title:
            safe_surface["title"] = surface_context.title[:140]
        if surface_context.summary:
            safe_surface["summary"] = surface_context.summary[:500]
        if surface_context.target_name:
            safe_surface["target_name"] = surface_context.target_name[:80]
        elif relationship_context and relationship_context.get("target_name"):
            safe_surface["target_name"] = relationship_context["target_name"]
        shared = surface_context.shared_interests or (
            relationship_context.get("shared_interests", []) if relationship_context else []
        )
        if shared:
            safe_surface["shared_interests"] = [
                str(item).strip()[:40]
                for item in shared[:8]
                if str(item).strip()
            ]
        custom_attributes["surface_context"] = safe_surface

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


def _with_wallet_quota_fields(conn: Any, user_id: uuid.UUID, data: Any) -> Any:
    if not isinstance(data, dict):
        return data
    wallet = get_or_create_wallet(user_id, conn)
    enriched = dict(data)
    enriched["wallet_balance"] = int(wallet.get("balance", 0))
    enriched["pack_stars_cost"] = int(PRICING_CONFIG["ai_question_pack"])
    enriched["pack_questions_amount"] = int(AI_QUESTION_PACK_QUESTIONS)
    return enriched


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
        surface_context=payload.surface_context,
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


@router.post("/chat/stream")
async def stream_chat_with_jester_ai(
    payload: AiChatRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    conn=Depends(get_db),
):
    """
    Privacy-safe SSE streaming gateway to JesterAI /api/chat/stream.
    Handles 402 paywall and upstream errors cleanly before streaming chunks.
    """
    safe_context = build_safe_ai_user_context(
        conn=conn,
        user_id=current_user.id,
        daily_context=payload.daily_context,
        surface_context=payload.surface_context,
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

    settings = get_settings()
    url = f"{settings.JESTER_AI_BASE_URL.rstrip('/')}/api/chat/stream"
    client = httpx.AsyncClient(timeout=settings.JESTER_AI_TIMEOUT_SECONDS)
    stream_ctx = client.stream("POST", url, json=upstream_payload, headers=_jester_ai_headers())

    try:
        upstream_resp = await stream_ctx.__aenter__()
    except (httpx.RequestError, httpx.TimeoutException) as exc:
        await client.aclose()
        raise JesterAPIException(
            status_code=503,
            error_code="ai_service_unavailable",
            message="JesterAI დროებით მიუწვდომელია. სცადეთ მოგვიანებით.",
        ) from exc

    if upstream_resp.status_code >= 400:
        try:
            raw_body = await upstream_resp.aread()
            try:
                err_data = upstream_resp.json()
            except ValueError:
                err_data = {"detail": raw_body.decode("utf-8", errors="ignore")}
            status_code = upstream_resp.status_code
        finally:
            await stream_ctx.__aexit__(None, None, None)
            await client.aclose()
        return _handle_upstream_status(status_code, err_data)

    async def _proxy_sse():
        try:
            async for chunk in upstream_resp.aiter_bytes():
                if chunk:
                    yield chunk
        finally:
            await stream_ctx.__aexit__(None, None, None)
            await client.aclose()

    return StreamingResponse(
        _proxy_sse(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/quota")
async def get_jester_ai_quota(
    current_user: AuthenticatedUser = Depends(get_current_user),
    conn=Depends(get_db),
):
    """Returns remaining free/promo/paid questions plus current Stars wallet balance."""
    status_code, data = await forward_to_jester_ai("GET", f"/api/quota/{current_user.id}")
    handled = _handle_upstream_status(status_code, data)
    if isinstance(handled, JSONResponse):
        return handled
    return _with_wallet_quota_fields(conn, current_user.id, handled)


@router.post("/quota/claim-gift")
async def claim_jester_ai_gift(
    current_user: AuthenticatedUser = Depends(get_current_user),
    conn=Depends(get_db),
):
    """Claims the promotional +5 gift questions after initial 3 free questions are exhausted."""
    status_code, data = await forward_to_jester_ai("POST", f"/api/quota/{current_user.id}/claim-gift")
    handled = _handle_upstream_status(status_code, data)
    if isinstance(handled, JSONResponse):
        return handled
    return _with_wallet_quota_fields(conn, current_user.id, handled)


@router.post("/quota/unlock-pack")
async def unlock_jester_ai_question_pack(
    payload: AiUnlockPackRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    conn=Depends(get_db),
):
    """
    Spends Stars from the authenticated user's wallet to unlock +5 JesterAI questions.
    Automatically refunds Stars if upstream JesterAI grant-paid fails.
    """
    with conn.transaction():
        spend_res = spend_stars_for_ai_pack(
            user_id=current_user.id,
            idempotency_key=payload.idempotency_key,
            db=conn,
            pack_questions=AI_QUESTION_PACK_QUESTIONS,
        )

    try:
        status_code, data = await forward_to_jester_ai(
            "POST",
            f"/api/quota/{current_user.id}/grant-paid",
            json_body={
                "questions": AI_QUESTION_PACK_QUESTIONS,
                "idempotency_key": payload.idempotency_key,
            },
        )
        if status_code >= 400:
            raise JesterAPIException(
                status_code=503,
                error_code="ai_service_unavailable",
                message="JesterAI კითხვების პაკეტის გააქტიურება ვერ მოხერხდა.",
            )
    except Exception:
        if not spend_res["already_processed"] and spend_res["stars_spent"] > 0:
            with conn.transaction():
                refund_ai_pack_stars(
                    user_id=current_user.id,
                    reference_id=spend_res["reference_id"],
                    cost=int(spend_res["stars_spent"]),
                    db=conn,
                )
        raise

    handled = _handle_upstream_status(status_code, data)
    if isinstance(handled, JSONResponse):
        return handled
    enriched = _with_wallet_quota_fields(conn, current_user.id, handled)
    enriched["stars_spent"] = int(spend_res["stars_spent"])
    return enriched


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
