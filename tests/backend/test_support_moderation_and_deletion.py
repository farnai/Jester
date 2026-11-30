import uuid
import pytest
from httpx import ASGITransport, AsyncClient

from backend.app.main import app
from tests.backend.test_jwt_verification import generate_test_jwt
from tests.database.test_database_security import create_test_user, db_conn, clean_db, set_auth_context


def _seed_adult_birth_data(db_conn, user_id: str):
    with db_conn.cursor() as cur:
        set_auth_context(cur, None, "admin")
        cur.execute(
            """
            INSERT INTO public.birth_data (user_id, birth_date, birth_time_precision, birth_timezone)
            VALUES (%s, '1993-04-12', 'unknown', 'UTC')
            ON CONFLICT (user_id) DO UPDATE SET birth_date = EXCLUDED.birth_date;
            """,
            (user_id,),
        )


@pytest.mark.asyncio
async def test_adult_user_can_report_and_also_block_isolated_from_others(db_conn, clean_db):
    reporter_id = str(uuid.uuid4())
    reporter_email = f"rep_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, reporter_id, reporter_email, "Reporter User")
    _seed_adult_birth_data(db_conn, reporter_id)

    target_id = str(uuid.uuid4())
    target_email = f"tgt_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, target_id, target_email, "Target User")
    _seed_adult_birth_data(db_conn, target_id)

    rep_headers = {"Authorization": f"Bearer {generate_test_jwt(user_id=reporter_id, email=reporter_email)}"}
    tgt_headers = {"Authorization": f"Bearer {generate_test_jwt(user_id=target_id, email=target_email)}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        # 1. Self report rejected with 400
        res_self = await ac.post(
            "/v1/support/reports",
            headers=rep_headers,
            json={"reported_user_id": reporter_id, "reason_category": "spam"},
        )
        assert res_self.status_code == 400
        assert res_self.json()["error"]["code"] == "self_report_not_allowed"

        # 2. Adult user submits report with also_block=True
        res_create = await ac.post(
            "/v1/support/reports",
            headers=rep_headers,
            json={
                "reported_user_id": target_id,
                "target_type": "profile",
                "target_id": target_id,
                "reason_category": "harassment",
                "details": "Repeated unsolicited messages",
                "also_block": True,
            },
        )
        assert res_create.status_code == 201, res_create.text
        created = res_create.json()
        assert created["reporter_id"] == reporter_id
        assert created["reported_user_id"] == target_id
        assert created["blocked_target"] is True
        assert created["status"] == "open"

        # 3. Reporter sees own report; target user does NOT see it
        res_my = await ac.get("/v1/support/reports/me", headers=rep_headers)
        assert res_my.status_code == 200
        assert any(r["id"] == created["id"] for r in res_my.json())

        res_tgt = await ac.get("/v1/support/reports/me", headers=tgt_headers)
        assert res_tgt.status_code == 200
        assert res_tgt.json() == []

    # 4. Canonical connection must now be blocked
    a, b = sorted([uuid.UUID(reporter_id), uuid.UUID(target_id)])
    with db_conn.cursor() as cur:
        set_auth_context(cur, None, "admin")
        row = cur.execute(
            "SELECT status, blocked_by FROM public.connections WHERE user_a_id = %s AND user_b_id = %s;",
            (a, b),
        ).fetchone()
        assert row is not None
        assert row["status"] == "blocked"
        assert str(row["blocked_by"]) == reporter_id


@pytest.mark.asyncio
async def test_no_birth_data_user_blocked_from_social_report_but_can_request_deletion(db_conn, clean_db):
    user_id = str(uuid.uuid4())
    email = f"delreq_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, user_id, email, "Pending Delete User")
    target_id = str(uuid.uuid4())
    create_test_user(db_conn, target_id, f"t2_{uuid.uuid4().hex[:6]}@test.jester.app", "Other")

    headers = {"Authorization": f"Bearer {generate_test_jwt(user_id=user_id, email=email)}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        # 1. User without birth_data cannot file social reports (18+ enforcement)
        res_report = await ac.post(
            "/v1/support/reports",
            headers=headers,
            json={"reported_user_id": target_id, "reason_category": "spam"},
        )
        assert res_report.status_code == 403
        assert res_report.json()["error"]["code"] == "age_verification_required"

        # 2. User without birth_data CAN submit non-destructive account deletion request
        res_del = await ac.post(
            "/v1/support/account-deletion-request",
            headers=headers,
            json={"reason": "Taking a break", "hide_profile": True},
        )
        assert res_del.status_code == 201, res_del.text
        req_id = res_del.json()["id"]
        assert res_del.json()["status"] == "pending"

        # 3. Repeat submit returns existing pending request idempotently (200)
        res_repeat = await ac.post(
            "/v1/support/account-deletion-request",
            headers=headers,
            json={"reason": "Second click", "hide_profile": True},
        )
        assert res_repeat.status_code == 200
        assert res_repeat.json()["id"] == req_id

        # 4. Status endpoint reflects pending request
        res_status = await ac.get("/v1/support/account-deletion-request", headers=headers)
        assert res_status.status_code == 200
        assert res_status.json()["has_pending_request"] is True

        # 5. Profile was hidden from discovery & user row is NEVER deleted
        with db_conn.cursor() as cur:
            set_auth_context(cur, None, "admin")
            auth_row = cur.execute("SELECT id FROM auth.users WHERE id = %s;", (user_id,)).fetchone()
            prof_row = cur.execute("SELECT id, is_discoverable FROM public.profiles WHERE id = %s;", (user_id,)).fetchone()
            assert auth_row is not None
            assert prof_row is not None
            assert prof_row["is_discoverable"] is False

        # 6. Cancel pending request cleanly
        res_cancel = await ac.post("/v1/support/account-deletion-request/cancel", headers=headers)
        assert res_cancel.status_code == 200
        assert res_cancel.json()["status"] == "cancelled"
        assert res_cancel.json()["cancelled_at"] is not None

        res_after_cancel = await ac.get("/v1/support/account-deletion-request", headers=headers)
        assert res_after_cancel.status_code == 200
        assert res_after_cancel.json()["has_pending_request"] is False
