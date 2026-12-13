import uuid
import pytest
import httpx
from httpx import ASGITransport, AsyncClient

from backend.app.main import app
from backend.app.ai_gateway import router as ai_router
from backend.app.core.errors import JesterAPIException
from tests.backend.test_jwt_verification import generate_test_jwt
from tests.database.test_database_security import create_test_user, db_conn, clean_db, set_auth_context


@pytest.mark.asyncio
async def test_ai_endpoints_require_auth():
    """Unauthenticated calls to /v1/ai/* must fail closed with 401."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res_chat = await ac.post("/v1/ai/chat", json={"message": "გამარჯობა"})
        assert res_chat.status_code == 401

        res_quota = await ac.get("/v1/ai/quota")
        assert res_quota.status_code == 401

        res_gift = await ac.post("/v1/ai/quota/claim-gift")
        assert res_gift.status_code == 401


@pytest.mark.asyncio
async def test_ai_chat_derives_user_id_from_jwt_and_strips_private_birth_data(db_conn, clean_db, monkeypatch):
    """
    Authenticated /v1/ai/chat must:
    1. Derive user_id strictly from JWT sub (never trust client-provided user_id).
    2. Strip all birth_date, birth_time, latitude, longitude, place_label, email, astro_private fields.
    3. Forward safe sun_sign, display_name, and safe daily_energy_context.
    """
    user_id = str(uuid.uuid4())
    email = f"aichat_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, user_id, email, "Nino Beridze")

    with db_conn.cursor() as cur:
        set_auth_context(cur, None, "admin")
        cur.execute(
            """
            INSERT INTO public.birth_data (
                user_id, birth_date, birth_time, birth_time_precision,
                birth_timezone, latitude, longitude, place_label
            )
            VALUES (%s, '1994-05-15', '14:30:00', 'exact', 'Asia/Tbilisi', 41.7151, 44.8271, 'Tbilisi')
            ON CONFLICT (user_id) DO UPDATE SET birth_date = EXCLUDED.birth_date;
            """,
            (user_id,),
        )
        cur.execute(
            """
            INSERT INTO public.astro_safe_profile (
                user_id, source_birth_data_version, engine_version,
                sun_sign, moon_sign, ascendant_sign, element_primary, modality_primary
            )
            VALUES (%s, 1, '1.0.0', 'Taurus', 'Leo', 'Scorpio', 'Earth', 'Fixed')
            ON CONFLICT (user_id) DO UPDATE SET sun_sign = EXCLUDED.sun_sign;
            """,
            (user_id,),
        )
        cur.execute(
            """
            INSERT INTO public.astro_private (
                user_id, source_birth_data_version, engine_version,
                sun_longitude, moon_longitude, mercury_longitude, venus_longitude,
                mars_longitude, jupiter_longitude, saturn_longitude,
                uranus_longitude, neptune_longitude, pluto_longitude,
                ascendant_longitude, houses, retrogrades
            )
            VALUES (
                %s, 1, '1.0.0',
                54.123, 134.567, 65.5, 15.25, 345.0, 192.4, 310.8, 285.1, 292.7, 236.4,
                220.99, '{"1": 220.99}'::jsonb, '{"mercury": true}'::jsonb
            )
            ON CONFLICT (user_id) DO UPDATE SET mercury_longitude = EXCLUDED.mercury_longitude;
            """,
            (user_id,),
        )
        cur.execute("SELECT id, name FROM public.interests WHERE status = 'active' LIMIT 2;")
        sample_interests = cur.fetchall()
        for idx_row in sample_interests:
            cur.execute(
                """
                INSERT INTO public.user_interests (user_id, interest_id)
                VALUES (%s, %s)
                ON CONFLICT DO NOTHING;
                """,
                (user_id, idx_row["id"]),
            )

    captured_calls = []

    async def fake_forward(method, path, json_body=None, params=None):
        captured_calls.append({"method": method, "path": path, "json": json_body, "params": params})
        return 200, {
            "conversation_id": "conv-123",
            "response": "კუროს სიჯიუტე დღეს გამოგადგება.",
            "model": "qwen3.6:latest",
            "provider": "ollama",
            "usage": {
                "remaining_free_questions": 2,
                "is_paid_user": False,
                "gift_available": False,
                "gift_claimed": False,
            },
        }

    monkeypatch.setattr(ai_router, "forward_to_jester_ai", fake_forward)

    token = generate_test_jwt(user_id=user_id, email=email)
    headers = {"Authorization": f"Bearer {token}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            "/v1/ai/chat",
            headers=headers,
            json={
                "message": "რას მეტყვი დღევანდელ დღეზე?",
                "user_id": str(uuid.uuid4()),  # Attempted spoofing — must be ignored
                "idempotency_key": "idk-test-1",
                "daily_context": {
                    "date": "2026-11-30",
                    "label": "მშვიდი სიცხადე",
                    "observation": "დღეს სიჩქარე საჭირო არ არის.",
                },
            },
        )

    assert res.status_code == 200, res.text
    assert len(captured_calls) == 1
    sent = captured_calls[0]["json"]
    assert sent["user_id"] == user_id
    assert sent["idempotency_key"] == "idk-test-1"

    ctx = sent["user_context"]
    assert ctx["birth_date"] is None
    assert ctx["zodiac"] == "Taurus"
    assert ctx["name"] == "Nino Beridze"
    assert ctx["custom_attributes"]["moon_sign"] == "Leo"
    assert ctx["custom_attributes"]["ascendant_sign"] == "Scorpio"
    assert ctx["custom_attributes"]["modality_primary"] == "Fixed"
    assert ctx["custom_attributes"]["planets"]["mercury"] == "Gemini"
    assert ctx["custom_attributes"]["planets"]["venus"] == "Aries"
    assert ctx["custom_attributes"]["planets"]["mars"] == "Pisces"
    assert isinstance(ctx["custom_attributes"].get("interests"), list)
    assert len(ctx["custom_attributes"]["interests"]) == len(sample_interests)
    assert ctx["custom_attributes"]["daily_energy_context"]["label"] == "მშვიდი სიცხადე"

    serialized = str(sent)
    for forbidden in (
        "1994-05-15",
        "14:30",
        "41.7151",
        "44.8271",
        "54.123",
        "134.567",
        "65.5",
        "220.99",
        "houses",
        "retrogrades",
        email,
        "astro_private",
    ):
        assert forbidden not in serialized


def test_sanitize_context_dict_removes_nested_private_fields():
    dirty = {
        "name": "Giorgi",
        "birth_date": "1990-01-01",
        "birth_time": "10:00",
        "latitude": 41.7,
        "longitude": 44.8,
        "email": "secret@example.com",
        "nested": {
            "astro_private": {"sun": 45.2},
            "houses": [1, 2, 3],
            "place_label": "Batumi",
            "safe_note": "ok",
        },
    }
    clean = ai_router.sanitize_context_dict(dirty)
    assert clean == {"name": "Giorgi", "nested": {"safe_note": "ok"}}


@pytest.mark.asyncio
async def test_ai_chat_propagates_402_quota_and_503_unavailable(db_conn, clean_db, monkeypatch):
    """402 QUOTA_EXCEEDED with gift_available and 503 upstream failure must propagate cleanly."""
    user_id = str(uuid.uuid4())
    email = f"aiquota_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, user_id, email, "Quota User")
    token = generate_test_jwt(user_id=user_id, email=email)
    headers = {"Authorization": f"Bearer {token}"}

    async def fake_quota_exceeded(method, path, json_body=None, params=None):
        return 402, {
            "error": "QUOTA_EXCEEDED",
            "message": "ლიმიტი ამოიწურა",
            "user_id": user_id,
            "remaining_free_questions": 0,
            "gift_available": True,
            "gift_claimed": False,
            "gift_questions_amount": 5,
        }

    monkeypatch.setattr(ai_router, "forward_to_jester_ai", fake_quota_exceeded)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res_402 = await ac.post("/v1/ai/chat", headers=headers, json={"message": "მეოთხე კითხვა"})
        assert res_402.status_code == 402
        body = res_402.json()
        assert body["error"] == "QUOTA_EXCEEDED"
        assert body["gift_available"] is True

        async def fake_unavailable(method, path, json_body=None, params=None):
            raise JesterAPIException(
                status_code=503,
                error_code="ai_service_unavailable",
                message="JesterAI დროებით მიუწვდომელია. სცადეთ მოგვიანებით.",
            )

        monkeypatch.setattr(ai_router, "forward_to_jester_ai", fake_unavailable)
        res_503 = await ac.post("/v1/ai/chat", headers=headers, json={"message": "კიდევ ერთი"})
        assert res_503.status_code == 503
        assert res_503.json()["error"]["code"] == "ai_service_unavailable"
