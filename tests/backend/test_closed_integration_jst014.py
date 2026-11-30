import uuid
import pytest
from httpx import ASGITransport, AsyncClient

from backend.app.main import app
from backend.app.ai_gateway import router as ai_router
from backend.app.astrology.natal import recalculate_user_astrology
from tests.backend.test_jwt_verification import generate_test_jwt
from tests.database.test_database_security import create_test_user, db_conn, clean_db, set_auth_context


@pytest.mark.asyncio
async def test_closed_vertical_integration_slice(db_conn, clean_db, monkeypatch):
    """
    JST-014 Closed Vertical Integration Test (isolated TEST DB :54422):
    Auth JWT -> Profile Init -> 18+ Birth Data + Swiss Ephemeris -> Safe Astro ->
    Daily Energy -> AI Gateway (3+5 quota & PII strip) -> Discovery ->
    Connection Accept -> Direct Chat -> Support Report & Non-Destructive Deletion Request.
    """
    user_a = str(uuid.uuid4())
    user_b = str(uuid.uuid4())
    email_a = f"int_a_{uuid.uuid4().hex[:6]}@test.jester.app"
    email_b = f"int_b_{uuid.uuid4().hex[:6]}@test.jester.app"

    create_test_user(db_conn, user_a, email_a, "Nino Integration")
    create_test_user(db_conn, user_b, email_b, "Levan Integration")

    with db_conn.cursor() as cur:
        set_auth_context(cur, None, "admin")
        for uid, bdate in ((user_a, "1993-03-21"), (user_b, "1991-10-14")):
            cur.execute(
                """
                INSERT INTO public.birth_data (
                    user_id, birth_date, birth_time, birth_time_precision,
                    birth_timezone, latitude, longitude, place_label
                )
                VALUES (%s, %s, '10:15:00', 'exact', 'Asia/Tbilisi', 41.7151, 44.8271, 'Tbilisi')
                ON CONFLICT (user_id) DO UPDATE SET birth_date = EXCLUDED.birth_date;
                """,
                (uid, bdate),
            )
            cur.execute(
                "UPDATE public.profiles SET onboarding_completed = true, is_discoverable = true WHERE id = %s;",
                (uid,),
            )

    recalculate_user_astrology(uuid.UUID(user_a), db_conn)
    recalculate_user_astrology(uuid.UUID(user_b), db_conn)

    quota_state = {"remaining": 3, "gift_available": False, "gift_claimed": False}
    forwarded_ai_payloads = []

    async def mock_jester_ai(method, path, json_body=None, params=None):
        if method == "GET" and path.startswith("/api/quota/"):
            return 200, {
                "user_id": user_a,
                "remaining_free_questions": quota_state["remaining"],
                "is_paid_user": False,
                "allowed": quota_state["remaining"] > 0,
                "gift_available": quota_state["gift_available"],
                "gift_claimed": quota_state["gift_claimed"],
                "gift_questions_amount": 5,
            }
        if method == "POST" and path == "/api/chat":
            forwarded_ai_payloads.append(json_body)
            if quota_state["remaining"] <= 0:
                quota_state["gift_available"] = not quota_state["gift_claimed"]
                return 402, {
                    "error": "QUOTA_EXCEEDED",
                    "message": "სამი კითხვა ამოიწურა",
                    "user_id": user_a,
                    "remaining_free_questions": 0,
                    "gift_available": quota_state["gift_available"],
                    "gift_claimed": quota_state["gift_claimed"],
                    "gift_questions_amount": 5,
                }
            quota_state["remaining"] -= 1
            if quota_state["remaining"] == 0 and not quota_state["gift_claimed"]:
                quota_state["gift_available"] = True
            return 200, {
                "conversation_id": "conv-int-1",
                "response": "კითხვას პასუხი აქვს.",
                "model": "qwen3.6:latest",
                "provider": "jester-ai",
                "usage": {
                    "remaining_free_questions": quota_state["remaining"],
                    "is_paid_user": False,
                    "gift_available": quota_state["gift_available"],
                    "gift_claimed": quota_state["gift_claimed"],
                },
            }
        if method == "POST" and path.endswith("/claim-gift"):
            quota_state["gift_available"] = False
            quota_state["gift_claimed"] = True
            quota_state["remaining"] = 5
            return 200, {
                "user_id": user_a,
                "remaining_free_questions": 5,
                "is_paid_user": False,
                "allowed": True,
                "gift_available": False,
                "gift_claimed": True,
                "gift_questions_amount": 5,
            }
        return 404, {"detail": "Unknown path"}

    monkeypatch.setattr(ai_router, "forward_to_jester_ai", mock_jester_ai)

    headers_a = {"Authorization": f"Bearer {generate_test_jwt(user_id=user_a, email=email_a)}"}
    headers_b = {"Authorization": f"Bearer {generate_test_jwt(user_id=user_b, email=email_b)}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        # 1. Profile & Safe Astro
        res_me = await ac.get("/v1/profiles/me", headers=headers_a)
        assert res_me.status_code == 200
        res_astro = await ac.get("/v1/astrology/profile/safe-astro", headers=headers_a)
        assert res_astro.status_code == 200
        assert res_astro.json()["sun_sign"]

        # 2. Daily Energy -> JesterAI (3 questions -> 402 -> +5 gift)
        res_daily = await ac.get("/v1/interpretations/daily-energy?energy_type=auto&locale=ka", headers=headers_a)
        assert res_daily.status_code == 200
        daily_data = res_daily.json()

        for i in range(3):
            res_ai = await ac.post(
                "/v1/ai/chat",
                headers=headers_a,
                json={
                    "message": f"კითხვა {i+1}",
                    "idempotency_key": f"int-k-{i}",
                    "daily_context": {
                        "date": daily_data.get("date"),
                        "label": daily_data.get("label"),
                    },
                },
            )
            assert res_ai.status_code == 200

        assert all(p["user_context"]["birth_date"] is None for p in forwarded_ai_payloads)
        assert all("1993-03-21" not in str(p) and "41.7151" not in str(p) for p in forwarded_ai_payloads)

        res_ai_4th = await ac.post("/v1/ai/chat", headers=headers_a, json={"message": "მეოთხე"})
        assert res_ai_4th.status_code == 402
        assert res_ai_4th.json()["gift_available"] is True

        res_gift = await ac.post("/v1/ai/quota/claim-gift", headers=headers_a)
        assert res_gift.status_code == 200
        assert res_gift.json()["remaining_free_questions"] == 5

        # 3. Discovery -> Connection Request -> Accept -> Direct Chat
        res_disc = await ac.get("/v1/discovery/people?limit=12", headers=headers_a)
        assert res_disc.status_code == 200

        res_conn = await ac.post("/v1/connections", headers=headers_a, json={"target_user_id": user_b})
        assert res_conn.status_code == 201
        conn_id = res_conn.json()["id"]

        res_acc = await ac.post(
            f"/v1/connections/{conn_id}/transition",
            headers=headers_b,
            json={"action": "accept"},
        )
        assert res_acc.status_code == 200
        assert res_acc.json()["status"] == "accepted"

        res_conv = await ac.post("/v1/conversations", headers=headers_a, json={"target_user_id": user_b})
        assert res_conv.status_code in (200, 201)
        conv_id = res_conv.json()["id"]

        res_msg = await ac.post(
            f"/v1/conversations/{conv_id}/messages",
            headers=headers_a,
            json={"body": "გამარჯობა, სასიამოვნოა კავშირი!"},
        )
        assert res_msg.status_code == 201

        # 4. Support Report & Non-Destructive Account Deletion Request + Cancel
        res_rep = await ac.post(
            "/v1/support/reports",
            headers=headers_a,
            json={"reported_user_id": user_b, "reason_category": "other", "details": "Test report", "also_block": False},
        )
        assert res_rep.status_code == 201

        res_del = await ac.post(
            "/v1/support/account-deletion-request",
            headers=headers_a,
            json={"reason": "Integration check", "hide_profile": False},
        )
        assert res_del.status_code == 201

        res_cancel = await ac.post("/v1/support/account-deletion-request/cancel", headers=headers_a)
        assert res_cancel.status_code == 200
        assert res_cancel.json()["status"] == "cancelled"
