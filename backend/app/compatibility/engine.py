"""
Deterministic compatibility calculation engine service.
Calculates score, dimensions, structured signals, topics, starters, and evidence trace
from private astrology placements.
"""
from typing import Any
import uuid

from backend.app.compatibility.models import CompatibilityScore
from backend.app.compatibility.synastry import NatalInputPayload, SynastryEngine, SynastryResult
from backend.app.compatibility.synastry_v2 import SynastryV2Engine, SynastryV2Result


def fetch_user_intent_slugs(cur: Any, user_a: uuid.UUID, user_b: uuid.UUID) -> dict[uuid.UUID, set[str]]:
    """Loads declared connection-intention slugs for both users in a comparison."""
    cur.execute(
        """
        SELECT uci.user_id, ci.slug
        FROM public.user_connection_intentions uci
        JOIN public.connection_intentions ci ON ci.id = uci.intention_id
        WHERE uci.user_id IN (%s, %s) AND ci.status = 'active';
        """,
        (user_a, user_b),
    )
    intents: dict[uuid.UUID, set[str]] = {user_a: set(), user_b: set()}
    for row in cur.fetchall():
        uid = row["user_id"]
        slug = row.get("slug")
        if uid in intents and slug:
            intents[uid].add(str(slug))
    return intents


def _extract_houses(placements: dict[str, Any]) -> list[float] | None:
    raw = placements.get("houses")
    if isinstance(raw, list) and len(raw) == 12:
        try:
            return [float(h) for h in raw]
        except (TypeError, ValueError):
            return None
    return None


class CompatibilityEngine:
    def __init__(self) -> None:
        self._engine = SynastryEngine()
        self._engine_v2 = SynastryV2Engine()

    def calculate_from_payloads(
        self,
        person_a: NatalInputPayload,
        person_b: NatalInputPayload,
    ) -> SynastryResult:
        return self._engine.calculate(person_a, person_b)

    def _build_payloads(
        self,
        person_a_id: uuid.UUID,
        person_a_version: int,
        person_a_precision: str,
        person_a_placements: dict[str, Any],
        person_b_id: uuid.UUID,
        person_b_version: int,
        person_b_precision: str,
        person_b_placements: dict[str, Any],
    ) -> tuple[NatalInputPayload, NatalInputPayload]:
        planets_a = {
            p: float(person_a_placements[f"{p}_longitude"])
            for p in ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"]
            if person_a_placements.get(f"{p}_longitude") is not None
        }
        planets_b = {
            p: float(person_b_placements[f"{p}_longitude"])
            for p in ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"]
            if person_b_placements.get(f"{p}_longitude") is not None
        }

        asc_a = person_a_placements.get("ascendant_longitude")
        if asc_a is not None:
            asc_a = float(asc_a)
        asc_b = person_b_placements.get("ascendant_longitude")
        if asc_b is not None:
            asc_b = float(asc_b)

        payload_a = NatalInputPayload(
            user_id=person_a_id,
            birth_data_version=person_a_version,
            birth_time_precision=person_a_precision,  # type: ignore
            planet_longitudes=planets_a,
            ascendant_longitude=asc_a,
            retrogrades=person_a_placements.get("retrogrades") or {},
            houses=_extract_houses(person_a_placements),
        )
        payload_b = NatalInputPayload(
            user_id=person_b_id,
            birth_data_version=person_b_version,
            birth_time_precision=person_b_precision,  # type: ignore
            planet_longitudes=planets_b,
            ascendant_longitude=asc_b,
            retrogrades=person_b_placements.get("retrogrades") or {},
            houses=_extract_houses(person_b_placements),
        )
        return payload_a, payload_b

    def calculate(
        self,
        person_a_id: uuid.UUID,
        person_a_version: int,
        person_a_precision: str,
        person_a_placements: dict[str, Any],
        person_b_id: uuid.UUID,
        person_b_version: int,
        person_b_precision: str,
        person_b_placements: dict[str, Any],
    ) -> SynastryResult:
        payload_a, payload_b = self._build_payloads(
            person_a_id, person_a_version, person_a_precision, person_a_placements,
            person_b_id, person_b_version, person_b_precision, person_b_placements,
        )
        return self._engine.calculate(payload_a, payload_b)

    def calculate_v2(
        self,
        person_a_id: uuid.UUID,
        person_a_version: int,
        person_a_precision: str,
        person_a_placements: dict[str, Any],
        person_b_id: uuid.UUID,
        person_b_version: int,
        person_b_precision: str,
        person_b_placements: dict[str, Any],
    ) -> SynastryV2Result:
        payload_a, payload_b = self._build_payloads(
            person_a_id, person_a_version, person_a_precision, person_a_placements,
            person_b_id, person_b_version, person_b_precision, person_b_placements,
        )
        return self._engine_v2.calculate(payload_a, payload_b)
