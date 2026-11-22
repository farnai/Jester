import uuid
from datetime import date, timedelta
import pytest
from httpx import ASGITransport, AsyncClient

from backend.app.main import app
from tests.backend.test_jwt_verification import generate_test_jwt
from tests.database.test_database_security import create_test_user, db_conn, clean_db, set_auth_context


@pytest.mark.asyncio
async def test_social_access_rejects_unauthenticated():
    """Unauthenticated calls to /v1/discovery/people must return 401."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/v1/discovery/people")
        assert res.status_code == 401
        assert res.json()["error"]["code"] in ["missing_token", "unauthorized"]


@pytest.mark.asyncio
async def test_discovery_rejects_user_without_birth_data(db_conn, clean_db):
    """
    Scenario 2: User with valid JWT but WITHOUT birth data (unverified age).
    Must return 403 Forbidden with error code 'age_verification_required'.
    """
    user_id = str(uuid.uuid4())
    email = f"nobirth_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, user_id, email, "No Birth User")

    with db_conn.cursor() as cur:
        set_auth_context(cur, None, "admin")
        cur.execute("DELETE FROM public.birth_data WHERE user_id = %s;", (user_id,))

    token = generate_test_jwt(user_id=user_id, email=email)
    headers = {"Authorization": f"Bearer {token}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/v1/discovery/people", headers=headers)
        assert res.status_code == 403, f"Expected 403 Forbidden, got {res.status_code}: {res.text}"
        assert res.json()["error"]["code"] == "age_verification_required"


@pytest.mark.asyncio
async def test_discovery_rejects_underage_user(db_conn, clean_db):
    """
    Scenario 3: User with valid JWT and birth data indicating age < 18 (e.g. 16 years old).
    Must return 403 Forbidden with error code 'underage_social_access_denied'.
    """
    user_id = str(uuid.uuid4())
    email = f"underage_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, user_id, email, "Minor User")

    with db_conn.cursor() as cur:
        set_auth_context(cur, None, "admin")
        cur.execute(
            """
            INSERT INTO public.birth_data (user_id, birth_date, birth_time_precision, birth_timezone)
            VALUES (%s, (current_date - interval '16 years')::date, 'unknown', 'UTC')
            ON CONFLICT (user_id) DO UPDATE SET birth_date = EXCLUDED.birth_date;
            """,
            (user_id,),
        )

    token = generate_test_jwt(user_id=user_id, email=email)
    headers = {"Authorization": f"Bearer {token}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/v1/discovery/people", headers=headers)
        assert res.status_code == 403, f"Expected 403 Forbidden, got {res.status_code}: {res.text}"
        assert res.json()["error"]["code"] == "underage_social_access_denied"


@pytest.mark.asyncio
async def test_discovery_boundary_18_years_old(db_conn, clean_db):
    """
    Scenario 4: Boundary test for exactly 18 years old.
    - 18 years minus 1 day (17 years, 364 days): REJECTED (403)
    - Exactly 18 years old today: ALLOWED (200)
    """
    # 1. Day before 18th birthday
    user_minor = str(uuid.uuid4())
    email_minor = f"almost18_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, user_minor, email_minor, "Almost 18 User")

    # 2. Exactly 18 years old
    user_adult = str(uuid.uuid4())
    email_adult = f"exact18_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, user_adult, email_adult, "Exact 18 User")

    with db_conn.cursor() as cur:
        set_auth_context(cur, None, "admin")
        # Born 18 years ago tomorrow -> currently 17 years old
        cur.execute(
            """
            INSERT INTO public.birth_data (user_id, birth_date, birth_time_precision, birth_timezone)
            VALUES (%s, ((current_date - interval '18 years') + interval '1 day')::date, 'unknown', 'UTC')
            ON CONFLICT (user_id) DO UPDATE SET birth_date = EXCLUDED.birth_date;
            """,
            (user_minor,),
        )
        # Born exactly 18 years ago today -> exactly 18 years old
        cur.execute(
            """
            INSERT INTO public.birth_data (user_id, birth_date, birth_time_precision, birth_timezone)
            VALUES (%s, (current_date - interval '18 years')::date, 'unknown', 'UTC')
            ON CONFLICT (user_id) DO UPDATE SET birth_date = EXCLUDED.birth_date;
            """,
            (user_adult,),
        )

    token_minor = generate_test_jwt(user_id=user_minor, email=email_minor)
    token_adult = generate_test_jwt(user_id=user_adult, email=email_adult)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res_minor = await ac.get("/v1/discovery/people", headers={"Authorization": f"Bearer {token_minor}"})
        assert res_minor.status_code == 403
        assert res_minor.json()["error"]["code"] == "underage_social_access_denied"

        res_adult = await ac.get("/v1/discovery/people", headers={"Authorization": f"Bearer {token_adult}"})
        assert res_adult.status_code == 200


@pytest.mark.asyncio
async def test_discovery_allows_verified_adult(db_conn, clean_db):
    """
    Scenario 5: Verified adult user (25 years old) has full access to discovery.
    """
    user_id = str(uuid.uuid4())
    email = f"adult_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, user_id, email, "Adult User")

    with db_conn.cursor() as cur:
        set_auth_context(cur, None, "admin")
        cur.execute(
            """
            INSERT INTO public.birth_data (user_id, birth_date, birth_time_precision, birth_timezone)
            VALUES (%s, (current_date - interval '25 years')::date, 'unknown', 'UTC')
            ON CONFLICT (user_id) DO UPDATE SET birth_date = EXCLUDED.birth_date;
            """,
            (user_id,),
        )

    token = generate_test_jwt(user_id=user_id, email=email)
    headers = {"Authorization": f"Bearer {token}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/v1/discovery/people", headers=headers)
        assert res.status_code == 200


@pytest.mark.asyncio
async def test_onboarding_non_social_routes_remain_accessible_without_birth_data(db_conn, clean_db):
    """
    Scenario 6: Ensure NO onboarding lockout!
    A user without birth data MUST still be able to:
    1. Access their own profile via GET /v1/profiles/me
    2. Read candidate interests via GET /v1/interests
    3. Read candidate personality traits via GET /v1/personality-traits
    """
    user_id = str(uuid.uuid4())
    email = f"onboarding_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, user_id, email, "Onboarding User")

    with db_conn.cursor() as cur:
        set_auth_context(cur, None, "admin")
        cur.execute("DELETE FROM public.birth_data WHERE user_id = %s;", (user_id,))

    token = generate_test_jwt(user_id=user_id, email=email)
    headers = {"Authorization": f"Bearer {token}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res_me = await ac.get("/v1/profiles/me", headers=headers)
        assert res_me.status_code == 200
        assert res_me.json()["id"] == user_id

        res_interests = await ac.get("/v1/interests", headers=headers)
        assert res_interests.status_code == 200

        res_traits = await ac.get("/v1/personality-traits", headers=headers)
        assert res_traits.status_code == 200


@pytest.mark.asyncio
async def test_social_mutations_reject_underage_user(db_conn, clean_db):
    """
    Scenario 7: Underage user cannot perform social actions:
    - POST /v1/connections (create connection)
    - POST /v1/conversations (create direct conversation)
    - POST /v1/compare (compare users)
    - GET /v1/profiles/{other_id} (view other person's profile)
    """
    minor_id = str(uuid.uuid4())
    minor_email = f"minor_social_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, minor_id, minor_email, "Minor User")

    target_id = str(uuid.uuid4())
    target_email = f"target_social_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, target_id, target_email, "Target Adult")

    with db_conn.cursor() as cur:
        set_auth_context(cur, None, "admin")
        # Minor is 16
        cur.execute(
            """
            INSERT INTO public.birth_data (user_id, birth_date, birth_time_precision, birth_timezone)
            VALUES (%s, (current_date - interval '16 years')::date, 'unknown', 'UTC');
            """,
            (minor_id,),
        )
        # Target is 24
        cur.execute(
            """
            INSERT INTO public.birth_data (user_id, birth_date, birth_time_precision, birth_timezone)
            VALUES (%s, (current_date - interval '24 years')::date, 'unknown', 'UTC');
            """,
            (target_id,),
        )

    minor_token = generate_test_jwt(user_id=minor_id, email=minor_email)
    headers = {"Authorization": f"Bearer {minor_token}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        # 1. View other person's profile
        res_profile = await ac.get(f"/v1/profiles/{target_id}", headers=headers)
        assert res_profile.status_code == 403
        assert res_profile.json()["error"]["code"] == "underage_social_access_denied"

        # 2. Connections
        res_conn = await ac.post("/v1/connections", json={"target_user_id": target_id}, headers=headers)
        assert res_conn.status_code == 403
        assert res_conn.json()["error"]["code"] == "underage_social_access_denied"

        # 3. Conversations
        res_conv = await ac.post("/v1/conversations", json={"target_user_id": target_id}, headers=headers)
        assert res_conv.status_code == 403
        assert res_conv.json()["error"]["code"] == "underage_social_access_denied"

        # 4. Compare (with accepted connection)
        with db_conn.cursor() as cur:
            set_auth_context(cur, None, "admin")
            u_min, u_max = sorted([minor_id, target_id])
            cur.execute(
                """
                INSERT INTO public.connections (user_a_id, user_b_id, status, initiated_by)
                VALUES (%s, %s, 'accepted', %s);
                """,
                (u_min, u_max, minor_id),
            )
        res_comp = await ac.post("/v1/compare", json={"target_user_id": target_id}, headers=headers)
        assert res_comp.status_code == 403
        assert res_comp.json()["error"]["code"] == "underage_social_access_denied"



@pytest.mark.asyncio
async def test_social_mutations_reject_user_without_birth_data(db_conn, clean_db):
    """
    Scenario 8 (Regression): User without birth data (unverified age) attempting
    social endpoints must fail-closed with 403 and error_code='age_verification_required'.
    Tested across all social surfaces:
    - Discovery (/v1/discovery/people, /v1/interpretations/discovery-people)
    - Connections (/v1/connections GET & POST)
    - Conversations (/v1/conversations GET & POST)
    - Social Profiles & Photos (/v1/profiles/{id}, /v1/profiles/{id}/photos)
    - Compatibility & Why (/v1/compare, /v1/people/{id}/why)
    - Social Enrichment (/v1/interests/people/{id}, /v1/personality-traits/people/{id}, /v1/connection-intentions/people/{id})
    """
    caller_id = str(uuid.uuid4())
    caller_email = f"caller_no_age_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, caller_id, caller_email, "Unverified Caller")

    target_id = str(uuid.uuid4())
    target_email = f"target_adult_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, target_id, target_email, "Target Adult")

    with db_conn.cursor() as cur:
        set_auth_context(cur, None, "admin")
        # Ensure caller has NO birth data
        cur.execute("DELETE FROM public.birth_data WHERE user_id = %s;", (caller_id,))
        # Target is a verified adult (25 years old)
        cur.execute(
            """
            INSERT INTO public.birth_data (user_id, birth_date, birth_time_precision, birth_timezone)
            VALUES (%s, (current_date - interval '25 years')::date, 'unknown', 'UTC')
            ON CONFLICT (user_id) DO UPDATE SET birth_date = EXCLUDED.birth_date;
            """,
            (target_id,),
        )

    caller_token = generate_test_jwt(user_id=caller_id, email=caller_email)
    headers = {"Authorization": f"Bearer {caller_token}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        # 1. Discovery
        res = await ac.get("/v1/discovery/people", headers=headers)
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "age_verification_required"

        res = await ac.get("/v1/interpretations/discovery-people", headers=headers)
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "age_verification_required"

        # 2. Connections
        res = await ac.get("/v1/connections", headers=headers)
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "age_verification_required"

        res = await ac.post("/v1/connections", json={"target_user_id": target_id}, headers=headers)
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "age_verification_required"

        # 3. Conversations
        res = await ac.get("/v1/conversations", headers=headers)
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "age_verification_required"

        res = await ac.post("/v1/conversations", json={"target_user_id": target_id}, headers=headers)
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "age_verification_required"

        # 4. Profile & Photos of other person
        res = await ac.get(f"/v1/profiles/{target_id}", headers=headers)
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "age_verification_required"

        res = await ac.get(f"/v1/profiles/{target_id}/photos", headers=headers)
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "age_verification_required"

        # 5. Comparisons & Why (requires active connection; without connection returns 403 forbidden)
        res = await ac.post("/v1/compare", json={"target_user_id": target_id}, headers=headers)
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "forbidden"

        res = await ac.get(f"/v1/people/{target_id}/why", headers=headers)
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "forbidden"

        # If connection was established, missing birth data fails closed with 404 birth_data_missing
        with db_conn.cursor() as cur:
            set_auth_context(cur, None, "admin")
            u_min, u_max = sorted([caller_id, target_id])
            cur.execute(
                """
                INSERT INTO public.connections (user_a_id, user_b_id, status, initiated_by)
                VALUES (%s, %s, 'accepted', %s);
                """,
                (u_min, u_max, caller_id),
            )
        res_comp_connected = await ac.post("/v1/compare", json={"target_user_id": target_id}, headers=headers)
        assert res_comp_connected.status_code == 404
        assert res_comp_connected.json()["error"]["code"] == "birth_data_missing"

        # 6. Social Enrichment
        res = await ac.get(f"/v1/interests/people/{target_id}", headers=headers)
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "age_verification_required"

        res = await ac.get(f"/v1/personality-traits/people/{target_id}", headers=headers)
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "age_verification_required"

        res = await ac.get(f"/v1/connection-intentions/people/{target_id}", headers=headers)
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "age_verification_required"
