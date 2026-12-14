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


@pytest.mark.asyncio
async def test_ai_quota_wallet_unlock_and_rollback(db_conn, clean_db, monkeypatch):
    """GET /v1/ai/quota includes wallet balance; POST /v1/ai/quota/unlock-pack deducts Stars, is idempotent, and refunds on upstream error."""
    from backend.app.wallet.service import grant_stars, get_or_create_wallet

    user_id = str(uuid.uuid4())
    email = f"aiwallet_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, user_id, email, "Wallet User")
    token = generate_test_jwt(user_id=user_id, email=email)
    headers = {"Authorization": f"Bearer {token}"}

    # Give user 7 Stars initially
    with db_conn.cursor() as cur:
        set_auth_context(cur, None, "admin")
        grant_stars(uuid.UUID(user_id), 7, "test_seed", "საწყისი ბალანსი", db_conn, reference_id=f"seed-{user_id}")

    async def fake_forward_ok(method, path, json_body=None, params=None):
        if path.endswith("/grant-paid"):
            return 200, {
                "user_id": user_id,
                "remaining_free_questions": 5,
                "is_paid_user": False,
                "allowed": True,
                "gift_available": False,
                "gift_claimed": True,
                "gift_questions_amount": 5,
                "paid_credits": 5,
                "promo_gift_enabled": True,
            }
        return 200, {
            "user_id": user_id,
            "remaining_free_questions": 0,
            "is_paid_user": False,
            "allowed": False,
            "gift_available": False,
            "gift_claimed": True,
            "gift_questions_amount": 5,
            "paid_credits": 0,
            "promo_gift_enabled": True,
        }

    monkeypatch.setattr(ai_router, "forward_to_jester_ai", fake_forward_ok)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        q_res = await ac.get("/v1/ai/quota", headers=headers)
        assert q_res.status_code == 200
        q_data = q_res.json()
        assert q_data["wallet_balance"] == 7
        assert q_data["pack_stars_cost"] == 5
        assert q_data["pack_questions_amount"] == 5

        # Unlock +5 pack (costs 5 -> 2 remaining Stars)
        u_res = await ac.post("/v1/ai/quota/unlock-pack", headers=headers, json={"idempotency_key": "pack-idem-1"})
        assert u_res.status_code == 200, u_res.text
        u_data = u_res.json()
        assert u_data["wallet_balance"] == 2
        assert u_data["stars_spent"] == 5
        assert u_data["paid_credits"] == 5

        # Idempotent retry -> 0 additional Stars spent
        u_retry = await ac.post("/v1/ai/quota/unlock-pack", headers=headers, json={"idempotency_key": "pack-idem-1"})
        assert u_retry.status_code == 200
        assert u_retry.json()["wallet_balance"] == 2
        assert u_retry.json()["stars_spent"] == 0

        # Next pack requires 5 Stars -> fails cleanly with 400 insufficient_stars
        u_poor = await ac.post("/v1/ai/quota/unlock-pack", headers=headers, json={"idempotency_key": "pack-idem-2"})
        assert u_poor.status_code == 400
        assert u_poor.json()["error"]["code"] == "insufficient_stars"

        # Seed +5 more Stars (total 7), simulate upstream JesterAI failure -> Stars must automatically refund to 7
        with db_conn.cursor() as cur:
            set_auth_context(cur, None, "admin")
            grant_stars(uuid.UUID(user_id), 5, "test_seed_2", "ბონუსი", db_conn, reference_id=f"seed2-{user_id}")

        async def fake_forward_fail(method, path, json_body=None, params=None):
            raise JesterAPIException(status_code=503, error_code="ai_service_unavailable", message="down")

        monkeypatch.setattr(ai_router, "forward_to_jester_ai", fake_forward_fail)
        u_fail = await ac.post("/v1/ai/quota/unlock-pack", headers=headers, json={"idempotency_key": "pack-idem-fail"})
        assert u_fail.status_code == 503
        wallet_after = get_or_create_wallet(uuid.UUID(user_id), db_conn)
        assert wallet_after["balance"] == 7


def test_build_safe_ai_user_context_includes_surface_context_without_leaks(db_conn, clean_db):
    user_id = str(uuid.uuid4())
    email = f"aisurf_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, user_id, email, "Surf User")
    sc = ai_router.AiSurfaceContextInput(
        surface="compare",
        title="დინამიკა",
        summary="ორივე თავისუფლებას აფასებთ.",
        target_name="ლუკა",
        shared_interests=["კინო", "კულინარია"],
    )
    ctx = ai_router.build_safe_ai_user_context(db_conn, uuid.UUID(user_id), surface_context=sc)
    surf = ctx["custom_attributes"]["surface_context"]
    assert surf["surface"] == "compare"
    assert surf["target_name"] == "ლუკა"
    assert surf["shared_interests"] == ["კინო", "კულინარია"]
    assert ctx["birth_date"] is None


def test_build_safe_ai_user_context_includes_bilateral_target_and_blocks_private_leaks(db_conn, clean_db):
    viewer_id = str(uuid.uuid4())
    target_id = str(uuid.uuid4())
    blocked_id = str(uuid.uuid4())
    create_test_user(db_conn, viewer_id, f"aiv_{uuid.uuid4().hex[:6]}@test.jester.app", "Nino Beridze")
    create_test_user(db_conn, target_id, f"ait_{uuid.uuid4().hex[:6]}@test.jester.app", "Luka Kapanadze")
    create_test_user(db_conn, blocked_id, f"aib_{uuid.uuid4().hex[:6]}@test.jester.app", "Blocked User")

    with db_conn.cursor() as cur:
        set_auth_context(cur, None, "admin")
        cur.execute(
            "UPDATE public.profiles SET bio = 'მიყვარს კინო', city = 'თბილისი' WHERE id = %s;",
            (viewer_id,),
        )
        cur.execute(
            "UPDATE public.profiles SET is_discoverable = true, occupation = 'დიზაინერი' WHERE id = %s;",
            (target_id,),
        )
        cur.execute(
            """
            INSERT INTO public.birth_data (user_id, birth_date, birth_time, birth_time_precision, birth_timezone, latitude, longitude, place_label)
            VALUES
              (%s, '1994-05-15', '12:00:00', 'exact', 'Asia/Tbilisi', 41.71, 44.82, 'Tbilisi'),
              (%s, '1993-08-20', '15:30:00', 'exact', 'Asia/Tbilisi', 41.71, 44.82, 'Batumi')
            ON CONFLICT (user_id) DO UPDATE SET birth_date = EXCLUDED.birth_date;
            """,
            (viewer_id, target_id),
        )
        cur.execute(
            """
            INSERT INTO public.astro_safe_profile (user_id, source_birth_data_version, engine_version, sun_sign, moon_sign, ascendant_sign, element_primary, modality_primary)
            VALUES
              (%s, 1, '1.0.0', 'Taurus', 'Leo', 'Scorpio', 'Earth', 'Fixed'),
              (%s, 1, '1.0.0', 'Leo', 'Sagittarius', 'Aries', 'Fire', 'Fixed')
            ON CONFLICT (user_id) DO UPDATE SET sun_sign = EXCLUDED.sun_sign;
            """,
            (viewer_id, target_id),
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
            VALUES
              (%s, 1, '1.0.0', 54.0, 134.0, 65.0, 15.0, 345.0, 192.0, 310.0, 285.0, 292.0, 236.0, 220.0, '{"1": 220.0}'::jsonb, '{}'::jsonb),
              (%s, 1, '1.0.0', 147.0, 250.0, 155.0, 110.0, 180.0, 200.0, 320.0, 290.0, 289.0, 233.0, 12.0, '{"1": 12.0}'::jsonb, '{}'::jsonb)
            ON CONFLICT (user_id) DO UPDATE SET sun_longitude = EXCLUDED.sun_longitude;
            """,
            (viewer_id, target_id),
        )
        pair_a, pair_b = sorted([uuid.UUID(viewer_id), uuid.UUID(blocked_id)])
        cur.execute(
            """
            INSERT INTO public.connections (user_a_id, user_b_id, status, initiated_by, blocked_by)
            VALUES (%s, %s, 'blocked', %s, %s)
            ON CONFLICT (user_a_id, user_b_id) DO UPDATE SET status = 'blocked', blocked_by = %s;
            """,
            (str(pair_a), str(pair_b), blocked_id, blocked_id, blocked_id),
        )

    sc = ai_router.AiSurfaceContextInput(surface="person_profile", target_user_id=uuid.UUID(target_id))
    ctx = ai_router.build_safe_ai_user_context(db_conn, uuid.UUID(viewer_id), surface_context=sc)
    assert ctx["custom_attributes"]["bio"] == "მიყვარს კინო"
    assert ctx["custom_attributes"]["current_city"] == "თბილისი"
    rel = ctx["custom_attributes"]["relationship_context"]
    assert rel["target_name"]
    assert isinstance(rel["overall_score"], int)
    assert "dimensions" in rel
    assert "1993-08-20" not in str(ctx) and "Batumi" not in str(ctx) and "147.0" not in str(ctx)

    # Blocked target must omit relationship_context completely (zero existence oracle)
    sc_blk = ai_router.AiSurfaceContextInput(surface="person_profile", target_user_id=uuid.UUID(blocked_id))
    ctx_blk = ai_router.build_safe_ai_user_context(db_conn, uuid.UUID(viewer_id), surface_context=sc_blk)
    assert "relationship_context" not in ctx_blk["custom_attributes"]
