"""
Unit and contract tests for Synastry V2 Engine and Contextual Relationship Lenses.
Validates true bipolar subscores, friction index isolation, symmetry,
house overlay resilience across unknown/exact birth times, strict intent gating
for the romance lens, and JESTER tone compliance across all lens outputs.
"""
import uuid
import pytest
from httpx import ASGITransport, AsyncClient

from backend.app.compatibility.synastry import NatalInputPayload
from backend.app.compatibility.synastry_v2 import (
    ENGINE_VERSION_V2,
    SynastryV2Engine,
    build_context_lenses,
)
from backend.app.interpretation.jester import validate_jester_copy
from backend.app.main import app
from tests.backend.test_jwt_verification import generate_test_jwt
from tests.database.test_database_security import create_test_user, db_conn, set_auth_context


def make_v2_payload(
    precision: str = "exact",
    ascendant: float | None = 0.0,
    houses: list[float] | None = None,
    **planets: float,
) -> NatalInputPayload:
    default_planets = {
        "sun": 0.0,
        "moon": 30.0,
        "mercury": 15.0,
        "venus": 45.0,
        "mars": 60.0,
        "jupiter": 90.0,
        "saturn": 120.0,
        "uranus": 150.0,
        "neptune": 180.0,
        "pluto": 210.0,
    }
    default_planets.update(planets)
    if houses is None and precision != "unknown":
        houses = [float(i * 30) for i in range(12)]
    return NatalInputPayload(
        user_id=uuid.uuid4(),
        birth_data_version=1,
        birth_time_precision=precision,  # type: ignore
        planet_longitudes=default_planets,
        ascendant_longitude=ascendant if precision != "unknown" else None,
        houses=houses if precision != "unknown" else None,
    )


def test_v2_bipolar_low_scores_are_achievable():
    """
    Unlike V1's 50+ floor on communication/attraction/growth, hard squares and
    oppositions across Mercury, Saturn, Moon, and Venus must genuinely push
    incompatible V2 subscores well below 45.
    """
    engine = SynastryV2Engine()
    p_a = make_v2_payload(
        sun=0.0,      # Aries
        moon=0.0,     # Aries
        mercury=0.0,  # Aries
        venus=0.0,    # Aries
        mars=0.0,     # Aries
        jupiter=150.0,
        saturn=180.0,
        uranus=210.0,
        neptune=240.0,
        pluto=270.0,
    )
    p_b = make_v2_payload(
        sun=90.0,     # Cancer (square)
        moon=90.0,    # Cancer (square)
        mercury=90.0, # Cancer (square)
        venus=90.0,   # Cancer
        mars=90.0,    # Cancer
        saturn=90.0,  # Cancer (square to A's Aries cluster & opposition to Saturn)
        jupiter=30.0,
        uranus=60.0,
        neptune=120.0,
        pluto=150.0,
    )

    res = engine.calculate(p_a, p_b)
    assert res.engine_version == ENGINE_VERSION_V2
    assert res.dimensions["emotional_harmony"] < 40.0
    assert res.dimensions["communication"] < 40.0
    assert res.dimensions["growth_long_term"] < 45.0
    assert res.friction_index >= 60.0
    assert res.score < 50.0


def test_v2_symmetry_with_houses():
    engine = SynastryV2Engine()
    p_a = make_v2_payload(
        sun=15.0, moon=75.0, mercury=22.0, venus=310.0, mars=140.0, saturn=200.0,
        houses=[float((i * 30 + 10) % 360) for i in range(12)],
    )
    p_b = make_v2_payload(
        sun=135.0, moon=195.0, mercury=262.0, venus=70.0, mars=20.0, saturn=320.0,
        houses=[float((i * 30 + 55) % 360) for i in range(12)],
    )

    ab = engine.calculate(p_a, p_b)
    ba = engine.calculate(p_b, p_a)

    assert ab.score == ba.score
    assert ab.dimensions == ba.dimensions
    assert ab.friction_index == ba.friction_index
    assert ab.house_themes == ba.house_themes
    assert ab.data_quality["houses_used"] is True


def test_v2_unknown_time_omits_houses():
    engine = SynastryV2Engine()
    p_a = make_v2_payload(precision="unknown")
    p_b = make_v2_payload(precision="exact")

    res = engine.calculate(p_a, p_b)
    assert res.data_quality["houses_used"] is False
    assert res.data_quality["ascendant_used"] is False
    assert res.data_quality["confidence"] == 0.75
    assert res.house_themes == []


def test_context_lenses_strict_intent_gating_and_jester_voice():
    """
    Friendship and collaboration lenses are always unlocked.
    Romance lens is open for romantic, exploring, or unset profiles, and strictly
    locked whenever either side declared platonic/business-only boundaries.
    All unlocked lens Georgian variants must pass strict JESTER brand-voice validation.
    """
    scenarios = [
        {"emotional_harmony": 78.0, "communication": 82.0, "attraction": 74.0, "growth_long_term": 70.0},
        {"emotional_harmony": 32.0, "communication": 66.0, "attraction": 69.0, "growth_long_term": 41.0},
        {"emotional_harmony": 65.0, "communication": 44.0, "attraction": 52.0, "growth_long_term": 62.0},
        {"emotional_harmony": 38.0, "communication": 35.0, "attraction": 39.0, "growth_long_term": 34.0},
    ]

    for idx, dims in enumerate(scenarios):
        # 1. Explicit platonic boundary on either side -> romance MUST be locked
        locked_lenses = build_context_lenses(
            dimensions=dims,
            friction_index=62.0 if idx % 2 else 34.0,
            signals=[{"type": "mars_square_saturn", "label": "ტემპების შეჯახება"}],
            house_themes=["friendship_11th", "work_6th", "flirt_5th"],
            source_intent_slugs={"romantic-connection"},
            target_intent_slugs={"new-friends"},
            seed=f"seed-{idx}",
        )
        by_id = {lens["id"]: lens for lens in locked_lenses}
        assert by_id["friendship"]["unlocked"] is True
        assert by_id["collaboration"]["unlocked"] is True
        assert by_id["romance"]["unlocked"] is False
        assert by_id["romance"]["headline"] is None
        assert by_id["romance"]["summary"] is None
        assert by_id["romance"]["gate_notice"]

        # 2. Exploring / open / unset intentions -> romance unlocked & all variants pass JESTER rules
        for pair_intents in (
            ({"romantic-connection"}, {"just-exploring"}),
            (set(), set()),
            ({"romantic-connection"}, {"romantic-connection"}),
        ):
            for variant_salt in ("a", "b", "c", "d"):
                open_lenses = build_context_lenses(
                    dimensions=dims,
                    friction_index=62.0 if idx % 2 else 34.0,
                    signals=[{"type": "venus_trine_mars", "label": "მაგნიტური ქიმია"}],
                    house_themes=["flirt_5th", "intensity_8th"],
                    source_intent_slugs=pair_intents[0],
                    target_intent_slugs=pair_intents[1],
                    seed=f"seed-{idx}-{variant_salt}",
                )
                for lens in open_lenses:
                    assert lens["unlocked"] is True
                    res = validate_jester_copy(
                        lens["summary"],
                        volume_tier="surface_short",
                        address_mode="you_plural",
                    )
                    assert res.is_valid, f"Lens {lens['id']} scenario {idx} violated JESTER rules: {res.violations}"


@pytest.mark.asyncio
async def test_compare_and_preview_v2_endpoints(db_conn):
    u1 = str(uuid.uuid4())
    u2 = str(uuid.uuid4())
    email1 = f"v2_u1_{uuid.uuid4().hex[:6]}@test.jester.app"
    email2 = f"v2_u2_{uuid.uuid4().hex[:6]}@test.jester.app"
    create_test_user(db_conn, u1, email1, "V2 User One")
    create_test_user(db_conn, u2, email2, "V2 User Two")
    token_u1 = generate_test_jwt(user_id=u1, email=email1)

    with db_conn.cursor() as cur:
        u_min, u_max = sorted([u1, u2])
        set_auth_context(cur, None, "admin")
        cur.execute(
            """
            INSERT INTO public.connections (user_a_id, user_b_id, status, initiated_by)
            VALUES (%s, %s, 'accepted', %s);
            """,
            (u_min, u_max, u1),
        )
        cur.execute(
            """
            INSERT INTO public.birth_data (user_id, birth_date, birth_time, birth_time_precision, birth_timezone, latitude, longitude)
            VALUES
                (%s, '1991-04-12', '10:30:00', 'exact', 'UTC', 41.7151, 44.8271),
                (%s, '1993-07-19', '18:45:00', 'exact', 'UTC', 41.7151, 44.8271);
            """,
            (u1, u2),
        )

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        # 1. Unset intentions -> romance is unlocked by default for discovery/exploration
        prev_res = await ac.post(
            "/v1/interpretations/compare-preview",
            headers={"Authorization": f"Bearer {token_u1}"},
            json={"target_user_id": u2, "scoring_version": "v2"},
        )
        assert prev_res.status_code == 200
        prev_data = prev_res.json()
        assert prev_data["engine_version"] == ENGINE_VERSION_V2
        assert isinstance(prev_data["friction_index"], float)
        assert prev_data["balance_label"]
        assert len(prev_data["context_lenses"]) == 3
        rom_prev = next(l for l in prev_data["context_lenses"] if l["id"] == "romance")
        assert rom_prev["unlocked"] is True
        assert rom_prev["headline"]
        assert rom_prev["summary"]

        # 2. Target sets explicit platonic boundary (new-friends only) -> romance locks!
        with db_conn.cursor() as cur:
            set_auth_context(cur, None, "admin")
            cur.execute("SELECT id FROM public.connection_intentions WHERE slug = 'new-friends';")
            friends_id = cur.fetchone()["id"]
            cur.execute(
                """
                INSERT INTO public.user_connection_intentions (user_id, intention_id)
                VALUES (%s, %s)
                ON CONFLICT DO NOTHING;
                """,
                (u2, friends_id),
            )

        comp_res = await ac.post(
            "/v1/compare",
            headers={"Authorization": f"Bearer {token_u1}"},
            json={"target_user_id": u2, "scoring_version": "v2"},
        )
        assert comp_res.status_code == 200
        comp_data = comp_res.json()
        assert comp_data["engine_version"] == ENGINE_VERSION_V2
        assert comp_data["score"] == prev_data["score"]
        assert comp_data["dimensions"] == prev_data["dimensions"]
        rom_comp = next(l for l in comp_data["context_lenses"] if l["id"] == "romance")
        assert rom_comp["unlocked"] is False
        assert rom_comp["headline"] is None
        assert rom_comp["summary"] is None
