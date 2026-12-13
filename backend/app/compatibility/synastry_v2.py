"""
Synastry V2 Prototype Engine & Contextual Relationship Lenses for JESTER.

Addresses key architectural and mathematical limitations of V1:
1. True bipolar scoring across all 4 dimensions (5.0 - 98.0), removing V1's
   artificial ~50 floor on communication, attraction, and growth.
2. Honest separation of constructive resilience (growth_long_term) vs raw
   friction/tension (friction_index), instead of inflating squares as pure growth.
3. Optional Placidus House Overlay context tags when both users have valid
   exact/approximate birth times and 12 stored cusps.
4. Contextual Interpretation Lenses (friendship, collaboration, and strictly
   intent-gated romance) without inventing pseudoscientific category percentages.
"""
from dataclasses import dataclass, field
from datetime import datetime, timezone
import hashlib
from typing import Any

from backend.app.astrology.aspects import detect_aspect
from backend.app.astrology.calculator import longitude_to_sign
from backend.app.astrology.constants import ELEMENT_MAP, MODALITY_MAP
from backend.app.compatibility.rules import (
    extract_best_topics,
    extract_conversation_starters,
    extract_signals_from_aspects,
)
from backend.app.compatibility.synastry import (
    ELEMENT_COMPATIBILITY_SCORES,
    OUTER_PLANETS,
    NatalInputPayload,
    calculate_elemental_harmony,
    get_planet_pair_weight,
)

ENGINE_VERSION_V2 = "synastry-v2.0.0"

ROMANTIC_OR_OPEN_INTENT_SLUGS: frozenset[str] = frozenset({"romantic-connection", "just-exploring"})


def _has_strict_platonic_boundary(intent_slugs: set[str]) -> bool:
    """True only when user explicitly selected non-romantic intentions without romantic/exploring openness."""
    return bool(intent_slugs) and not bool(intent_slugs & ROMANTIC_OR_OPEN_INTENT_SLUGS)

_HOUSE_THEME_MAP: dict[tuple[str, int], str] = {
    # Friendship & Dialogue (3rd & 11th houses)
    ("sun", 11): "friendship_11th",
    ("moon", 11): "friendship_11th",
    ("mercury", 11): "friendship_11th",
    ("jupiter", 11): "friendship_11th",
    ("mercury", 3): "dialogue_3rd",
    ("sun", 3): "dialogue_3rd",
    ("jupiter", 3): "dialogue_3rd",
    # Work, Structure & Ambition (2nd, 6th, 10th houses)
    ("sun", 10): "ambition_10th",
    ("mars", 10): "ambition_10th",
    ("saturn", 10): "ambition_10th",
    ("jupiter", 10): "ambition_10th",
    ("mercury", 6): "work_6th",
    ("mars", 6): "work_6th",
    ("saturn", 6): "work_6th",
    ("jupiter", 2): "resources_2nd",
    ("venus", 2): "resources_2nd",
    # Playful Flirt & Intimate Intensity (5th, 7th, 8th, 1st houses)
    ("venus", 5): "flirt_5th",
    ("mars", 5): "flirt_5th",
    ("sun", 5): "flirt_5th",
    ("venus", 8): "intensity_8th",
    ("mars", 8): "intensity_8th",
    ("pluto", 8): "intensity_8th",
    ("moon", 8): "intensity_8th",
    ("venus", 7): "partnership_7th",
    ("moon", 7): "partnership_7th",
    ("sun", 7): "partnership_7th",
    ("venus", 1): "presence_1st",
    ("mars", 1): "presence_1st",
    ("sun", 1): "presence_1st",
}


@dataclass
class SynastryV2Result:
    score: float
    dimensions: dict[str, float]
    friction_index: float
    balance_label: str
    signals: list[dict[str, Any]]
    best_topics: list[str]
    conversation_starters: list[str]
    data_quality: dict[str, Any]
    evidence_trace: list[dict[str, Any]]
    house_themes: list[str] = field(default_factory=list)
    engine_version: str = ENGINE_VERSION_V2
    calculated_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


def _planet_house(lon: float, cusps: list[float]) -> int | None:
    """Returns Placidus house index [1..12] for ecliptic longitude lon."""
    if len(cusps) != 12:
        return None
    norm_lon = lon % 360.0
    for idx in range(12):
        start = cusps[idx] % 360.0
        end = cusps[(idx + 1) % 12] % 360.0
        span = (end - start) % 360.0
        offset = (norm_lon - start) % 360.0
        if span > 0.0 and offset < span:
            return idx + 1
    return 1


def _extract_symmetric_house_themes(
    bodies_a: dict[str, float],
    houses_a: list[float] | None,
    bodies_b: dict[str, float],
    houses_b: list[float] | None,
) -> tuple[list[str], bool]:
    """Deterministically extracts symmetric house-overlay theme tags if both charts have valid houses."""
    if not houses_a or not houses_b or len(houses_a) != 12 or len(houses_b) != 12:
        return [], False

    themes: set[str] = set()
    for p_name, lon in sorted(bodies_a.items()):
        h_num = _planet_house(lon, houses_b)
        if h_num and (p_name, h_num) in _HOUSE_THEME_MAP:
            themes.add(_HOUSE_THEME_MAP[(p_name, h_num)])

    for p_name, lon in sorted(bodies_b.items()):
        h_num = _planet_house(lon, houses_a)
        if h_num and (p_name, h_num) in _HOUSE_THEME_MAP:
            themes.add(_HOUSE_THEME_MAP[(p_name, h_num)])

    return sorted(themes), True


def _pick_variant(seed: str | None, lens_id: str, pool: list[dict[str, Any]]) -> dict[str, Any]:
    if len(pool) == 1 or not seed:
        return pool[0]
    digest = hashlib.sha256(f"{seed}:v2_lens:{lens_id}".encode("utf-8")).hexdigest()
    return pool[int(digest, 16) % len(pool)]


class SynastryV2Engine:
    """
    100% deterministic, symmetric Synastry V2 calculation engine.
    True bipolar [-/+] scoring across all 4 dimensions plus explicit friction_index.
    """

    def calculate(self, person_a: NatalInputPayload, person_b: NatalInputPayload) -> SynastryV2Result:
        is_approx = person_a.birth_time_precision == "approximate" or person_b.birth_time_precision == "approximate"
        is_unknown = person_a.birth_time_precision == "unknown" or person_b.birth_time_precision == "unknown"

        bodies_a: dict[str, float] = {k.lower(): v for k, v in person_a.planet_longitudes.items()}
        if not is_unknown and person_a.ascendant_longitude is not None:
            bodies_a["ascendant"] = person_a.ascendant_longitude

        bodies_b: dict[str, float] = {k.lower(): v for k, v in person_b.planet_longitudes.items()}
        if not is_unknown and person_b.ascendant_longitude is not None:
            bodies_b["ascendant"] = person_b.ascendant_longitude

        house_themes: list[str] = []
        houses_used = False
        if not is_unknown:
            house_themes, houses_used = _extract_symmetric_house_themes(
                bodies_a,
                person_a.houses,
                bodies_b,
                person_b.houses,
            )

        all_aspects: list[dict[str, Any]] = []
        for body_a_name in sorted(bodies_a.keys()):
            lon_a = bodies_a[body_a_name]
            for body_b_name in sorted(bodies_b.keys()):
                lon_b = bodies_b[body_b_name]
                detected = detect_aspect(body_a_name, lon_a, body_b_name, lon_b)
                if not detected or detected.strength <= 0.0:
                    continue

                strength = detected.strength
                pair_weight = get_planet_pair_weight(body_a_name, body_b_name, is_approximate=is_approx)
                effect = pair_weight * detected.base_weight * strength
                asp = detected.aspect_type
                b_set = {body_a_name, body_b_name}

                sub_h = 0.0  # Emotional harmony / safety
                sub_c = 0.0  # Dialogue & mental clarity
                sub_a = 0.0  # Chemistry / charge
                sub_g = 0.0  # Long-term structural endurance
                sub_f_pos = 0.0  # Tension energy accumulation
                sub_f_neg = 0.0  # Soothing buffer reducing raw friction

                is_harmonious = asp in ("trine", "sextile")
                is_hard = asp in ("square", "opposition")

                # 1. Emotional Harmony (bipolar)
                if b_set & {"sun", "moon", "venus", "jupiter"}:
                    if is_harmonious:
                        sub_h += effect * 1.15
                    elif asp == "conjunction":
                        sub_h += (effect * 0.45) if ("saturn" in b_set or "pluto" in b_set) else (effect * 1.05)
                    elif asp == "square":
                        sub_h -= effect * 0.95
                    elif asp == "opposition":
                        sub_h -= effect * 0.70

                if "saturn" in b_set and (b_set & {"sun", "moon", "venus"}):
                    if is_hard:
                        sub_h -= effect * 0.55
                    elif is_harmonious:
                        sub_h += effect * 0.40

                # 2. Communication & Mind (Mercury-anchored bipolar)
                if "mercury" in b_set:
                    if is_harmonious or asp == "conjunction":
                        sub_c += effect * 1.30
                    elif asp == "square":
                        sub_c -= effect * 1.10
                    elif asp == "opposition":
                        sub_c -= effect * 0.85
                elif (b_set & {"sun", "moon", "jupiter"}) and is_harmonious:
                    sub_c += effect * 0.35
                elif (b_set & {"sun", "mars"}) and asp == "square":
                    sub_c -= effect * 0.35

                # 3. Chemistry & Charge (Attraction bipolar: passion sparks vs cold dampeners)
                chemistry_core = b_set in (
                    {"venus", "mars"},
                    {"venus", "pluto"},
                    {"mars", "pluto"},
                    {"sun", "venus"},
                    {"sun", "mars"},
                    {"moon", "venus"},
                    {"moon", "mars"},
                ) or ("ascendant" in b_set and bool(b_set & {"venus", "mars", "sun", "pluto"}))

                if chemistry_core:
                    if asp == "conjunction":
                        sub_a += effect * 1.15
                    elif is_harmonious:
                        sub_a += effect * 0.90
                    elif asp == "opposition":
                        sub_a += effect * 0.80
                    elif asp == "square":
                        sub_a += effect * 0.55

                if "saturn" in b_set and (b_set & {"venus", "mars", "sun"}):
                    if asp == "square":
                        sub_a -= effect * 1.10
                    elif asp == "opposition":
                        sub_a -= effect * 0.80
                    elif asp == "conjunction":
                        sub_a -= effect * 0.35

                if "neptune" in b_set and (b_set & {"venus", "mars"}) and is_hard:
                    sub_a -= effect * 0.45

                # 4. Long-Term Structural Endurance (bipolar: reliable anchors vs exhausting friction)
                if "saturn" in b_set:
                    if is_harmonious or asp == "conjunction":
                        sub_g += effect * 1.25
                    elif asp == "square":
                        sub_g -= effect * 0.90
                    elif asp == "opposition":
                        sub_g -= effect * 0.70

                if "jupiter" in b_set and (is_harmonious or asp == "conjunction"):
                    sub_g += effect * 0.80
                if b_set & {"sun", "moon", "venus"}:
                    if is_harmonious or asp == "conjunction":
                        sub_g += effect * 0.35
                    elif asp == "square":
                        sub_g -= effect * 0.50

                # 5. Friction / Tension tracking
                if asp == "square":
                    sub_f_pos += effect * 1.15
                elif asp == "opposition":
                    sub_f_pos += effect * 0.95
                elif asp == "conjunction" and (b_set & {"mars", "saturn", "pluto", "uranus"}):
                    sub_f_pos += effect * 0.55
                elif is_harmonious:
                    sub_f_neg += effect * 0.65

                # Per-pair clamp [-16.0, +16.0]
                sub_h = max(-16.0, min(16.0, sub_h))
                sub_c = max(-16.0, min(16.0, sub_c))
                sub_a = max(-16.0, min(16.0, sub_a))
                sub_g = max(-16.0, min(16.0, sub_g))

                all_aspects.append({
                    "planet_a": body_a_name,
                    "planet_b": body_b_name,
                    "canon_pair": tuple(sorted([body_a_name, body_b_name])),
                    "lon_a": lon_a,
                    "lon_b": lon_b,
                    "aspect": asp,
                    "target_angle": detected.target_angle,
                    "actual_distance": detected.actual_distance,
                    "orb_diff": detected.orb_diff,
                    "max_orb": detected.max_orb,
                    "strength": strength,
                    "pair_weight": pair_weight,
                    "sub_h": sub_h,
                    "sub_c": sub_c,
                    "sub_a": sub_a,
                    "sub_g": sub_g,
                    "sub_f_pos": sub_f_pos,
                    "sub_f_neg": sub_f_neg,
                })

        all_aspects.sort(key=lambda x: (x["canon_pair"], x["aspect"], x["planet_a"]))

        evidence_trace: list[dict[str, Any]] = []
        active_aspects_for_signals: list[dict[str, Any]] = []
        total_active_weight = 0.0

        delta_h = 0.0
        delta_c = 0.0
        delta_a = 0.0
        delta_g = 0.0
        total_f_pos = 0.0
        total_f_neg = 0.0
        outer_pos_pts = 0.0
        outer_neg_pts = 0.0

        for item in all_aspects:
            b_a = item["planet_a"]
            b_b = item["planet_b"]
            sh, sc, sa, sg = item["sub_h"], item["sub_c"], item["sub_a"], item["sub_g"]

            if b_a in OUTER_PLANETS or b_b in OUTER_PLANETS:
                pos_sum = max(0.0, sh) + max(0.0, sc) + max(0.0, sa) + max(0.0, sg)
                neg_sum = max(0.0, -sh) + max(0.0, -sc) + max(0.0, -sa) + max(0.0, -sg)
                if pos_sum > 0 and outer_pos_pts + pos_sum > 12.0:
                    scale = max(0.0, (12.0 - outer_pos_pts) / pos_sum)
                    if sh > 0: sh *= scale
                    if sc > 0: sc *= scale
                    if sa > 0: sa *= scale
                    if sg > 0: sg *= scale
                    outer_pos_pts = 12.0
                else:
                    outer_pos_pts += pos_sum

                if neg_sum > 0 and outer_neg_pts + neg_sum > 12.0:
                    scale = max(0.0, (12.0 - outer_neg_pts) / neg_sum)
                    if sh < 0: sh *= scale
                    if sc < 0: sc *= scale
                    if sa < 0: sa *= scale
                    if sg < 0: sg *= scale
                    outer_neg_pts = 12.0
                else:
                    outer_neg_pts += neg_sum

            delta_h += sh
            delta_c += sc
            delta_a += sa
            delta_g += sg
            total_f_pos += item["sub_f_pos"]
            total_f_neg += item["sub_f_neg"]
            total_active_weight += item["pair_weight"] * item["strength"]

            contributions = {}
            if abs(sh) > 0.01:
                contributions["harmony"] = round(sh, 2)
            if abs(sc) > 0.01:
                contributions["communication"] = round(sc, 2)
            if abs(sa) > 0.01:
                contributions["attraction"] = round(sa, 2)
            if abs(sg) > 0.01:
                contributions["growth"] = round(sg, 2)

            evidence_trace.append({
                "planet_a": b_a,
                "planet_b": b_b,
                "lon_a": round(item["lon_a"], 2),
                "lon_b": round(item["lon_b"], 2),
                "aspect": item["aspect"],
                "target_angle": item["target_angle"],
                "distance": round(item["actual_distance"], 2),
                "orb_diff": round(item["orb_diff"], 2),
                "max_orb": item["max_orb"],
                "strength": round(item["strength"], 4),
                "weight": item["pair_weight"],
                "subscore_contributions": contributions,
            })

            if item["strength"] >= 0.40:
                active_aspects_for_signals.append({
                    "planet_a": b_a,
                    "planet_b": b_b,
                    "aspect": item["aspect"],
                    "orb_diff": item["orb_diff"],
                    "strength": item["strength"],
                    "weight": item["pair_weight"],
                    "importance": item["pair_weight"] * item["strength"],
                })

        active_aspects_for_signals.sort(key=lambda x: x["importance"], reverse=True)
        signals = extract_signals_from_aspects(active_aspects_for_signals)

        # Elemental & modality baselines (bipolar around 50.0)
        sun_sign_a = longitude_to_sign(bodies_a.get("sun", 0.0))
        sun_sign_b = longitude_to_sign(bodies_b.get("sun", 0.0))
        moon_sign_a = longitude_to_sign(bodies_a.get("moon", 0.0))
        moon_sign_b = longitude_to_sign(bodies_b.get("moon", 0.0))
        venus_sign_a = longitude_to_sign(bodies_a.get("venus", 0.0))
        venus_sign_b = longitude_to_sign(bodies_b.get("venus", 0.0))
        mars_sign_a = longitude_to_sign(bodies_a.get("mars", 0.0))
        mars_sign_b = longitude_to_sign(bodies_b.get("mars", 0.0))
        merc_sign_a = longitude_to_sign(bodies_a.get("mercury", 0.0))
        merc_sign_b = longitude_to_sign(bodies_b.get("mercury", 0.0))

        elem_sun_a = ELEMENT_MAP.get(sun_sign_a, "Air")
        elem_sun_b = ELEMENT_MAP.get(sun_sign_b, "Air")
        elem_moon_a = ELEMENT_MAP.get(moon_sign_a, "Water")
        elem_moon_b = ELEMENT_MAP.get(moon_sign_b, "Water")

        e_harmony = calculate_elemental_harmony([elem_sun_a, elem_moon_a], [elem_sun_b, elem_moon_b])
        m_mercury = calculate_elemental_harmony(
            [ELEMENT_MAP.get(merc_sign_a, "Air")],
            [ELEMENT_MAP.get(merc_sign_b, "Air")],
        )
        e_chemistry = calculate_elemental_harmony(
            [ELEMENT_MAP.get(venus_sign_a, "Earth"), ELEMENT_MAP.get(mars_sign_a, "Fire")],
            [ELEMENT_MAP.get(venus_sign_b, "Earth"), ELEMENT_MAP.get(mars_sign_b, "Fire")],
        )

        fa_count = sum(
            1
            for e in (elem_sun_a, elem_sun_b, elem_moon_a, elem_moon_b)
            if e.lower() in ("fire", "air")
        )
        e_fire_air_bipolar = {0: 38.0, 1: 45.0, 2: 55.0, 3: 64.0, 4: 72.0}[fa_count]

        mod_sun_a = MODALITY_MAP.get(sun_sign_a, "Cardinal")
        mod_sun_b = MODALITY_MAP.get(sun_sign_b, "Cardinal")
        mod_moon_a = MODALITY_MAP.get(moon_sign_a, "Cardinal")
        mod_moon_b = MODALITY_MAP.get(moon_sign_b, "Cardinal")
        # Same modality clashes unless softened by good elemental harmony
        modality_score = 56.0 if mod_sun_a != mod_sun_b else 44.0
        if mod_moon_a != mod_moon_b:
            modality_score += 4.0
        else:
            modality_score -= 4.0

        # True bipolar subscores [5.0, 98.0]
        s_harmony = max(5.0, min(98.0, 50.0 + delta_h * 1.45 + 0.45 * (e_harmony - 50.0)))
        s_communication = max(5.0, min(98.0, 50.0 + delta_c * 1.65 + 0.45 * (m_mercury - 50.0)))
        s_attraction = max(
            5.0,
            min(
                98.0,
                50.0 + delta_a * 1.50 + 0.30 * (e_chemistry - 50.0) + 0.25 * (e_fire_air_bipolar - 50.0),
            ),
        )
        s_growth = max(5.0, min(98.0, 50.0 + delta_g * 1.55 + 0.35 * (modality_score - 50.0)))

        # Balanced overall weighting across all interpersonal contexts (not skewed solely toward passion)
        raw_overall = (
            0.28 * s_harmony
            + 0.27 * s_communication
            + 0.25 * s_attraction
            + 0.20 * s_growth
        )
        centered = (raw_overall - 50.0) / 50.0
        sign_c = 1.0 if centered >= 0 else -1.0
        stretched = 50.0 + 50.0 * sign_c * (abs(centered) ** 0.88)
        final_score = round(max(10.0, min(98.0, stretched)), 1)

        # Honest Friction Index [5.0, 95.0]
        if total_f_pos + total_f_neg > 0:
            friction_ratio = total_f_pos / (total_f_pos + total_f_neg)
            friction_index = round(max(5.0, min(95.0, friction_ratio * 100.0)), 1)
        else:
            friction_index = 25.0

        if friction_index >= 62.0:
            balance_label = "მაღალი ხახუნი და მუხტი"
        elif friction_index >= 40.0:
            balance_label = "ცოცხალი ბალანსი"
        else:
            balance_label = "მშვიდი სინერგია"

        confidence = 1.0
        if is_unknown:
            confidence = 0.75
        elif is_approx:
            confidence = 0.85

        if total_active_weight < 2.0:
            final_score = 52.0
            confidence = 0.50
            signals = [{
                "type": "insufficient_aspects",
                "category": "notice",
                "strength": "low",
                "source_aspects": [],
                "label": "Independent Chart Dynamics",
            }]

        dominant_elem = elem_sun_a if elem_sun_a == elem_sun_b else None
        dominant_pattern = signals[0]["type"] if signals else None
        best_topics = extract_best_topics(
            signals=signals,
            dominant_element=dominant_elem,
            dominant_aspect_pattern=dominant_pattern,
        )
        starters = extract_conversation_starters(signals)

        data_quality = {
            "time_precision": "unknown" if is_unknown else ("approximate" if is_approx else "exact"),
            "confidence": confidence,
            "houses_used": houses_used,
            "ascendant_used": (not is_unknown) and ("ascendant" in bodies_a) and ("ascendant" in bodies_b),
        }

        dimensions = {
            "emotional_harmony": round(s_harmony, 1),
            "communication": round(s_communication, 1),
            "attraction": round(s_attraction, 1),
            "growth_long_term": round(s_growth, 1),
        }

        return SynastryV2Result(
            score=final_score,
            dimensions=dimensions,
            friction_index=friction_index,
            balance_label=balance_label,
            signals=signals,
            best_topics=best_topics,
            conversation_starters=starters,
            data_quality=data_quality,
            evidence_trace=evidence_trace,
            house_themes=house_themes,
            engine_version=ENGINE_VERSION_V2,
        )


def build_context_lenses(
    dimensions: dict[str, float],
    friction_index: float,
    signals: list[dict[str, Any]],
    house_themes: list[str] | None = None,
    source_intent_slugs: set[str] | None = None,
    target_intent_slugs: set[str] | None = None,
    seed: str | None = None,
) -> list[dict[str, Any]]:
    """
    Generates 3 deterministic contextual interpretation lenses (friendship, collaboration,
    and strictly intent-gated romance) without inventing fake category percentage scores.
    All Georgian strings strictly adhere to JESTER tone rules (zero astro jargon/cliches).
    """
    themes = set(house_themes or [])
    src_intents = source_intent_slugs or set()
    tgt_intents = target_intent_slugs or set()
    romance_unlocked = (
        not _has_strict_platonic_boundary(src_intents)
        and not _has_strict_platonic_boundary(tgt_intents)
    )

    comm = float(dimensions.get("communication", 50.0))
    harm = float(dimensions.get("emotional_harmony", 50.0))
    attr = float(dimensions.get("attraction", 50.0))
    grow = float(dimensions.get("growth_long_term", 50.0))
    signal_types = {str(s.get("type", "")) for s in signals}
    evidence_labels = [str(s.get("label")) for s in signals[:2] if s.get("label")]

    # -------------------------------------------------------------------------
    # 1. Friendship & Hangout Lens (always unlocked)
    # -------------------------------------------------------------------------
    if comm >= 68 and harm >= 60:
        fr_pool = [
            {
                "dynamic_tag": "ერთ ტალღაზე",
                "headline": "მარტივი რიტმი და უსასრულო დიალოგი",
                "summary": "თქვენთან უხერხული პაუზა თითქმის არ არსებობს — ყავაზე შეხვედრა სამსაათიან დისკუსიაში და საერთო შიდა ხუმრობებში გადადის. ოღონდ ერთმანეთის დაფარებას იმდენად ეჩვევით, რომ გვერდით მყოფებს სტატისტების როლი რჩებათ.",
            },
            {
                "dynamic_tag": "ბუნებრივი სიმსუბუქე",
                "headline": "მეგობრობა ზედმეტი დრამის გარეშე",
                "summary": "თვეების პაუზის შემდეგაც ზუსტად იქიდან აგრძელებთ საუბარს, სადაც გაჩერდით. ასეთი კომფორტი იშვიათია, მაგრამ სასარგებლო შეხსენებაა: ხანდახან სიმართლის მშვიდად თქმაც ისწავლეთ, სულ ხუმრობაში ნუ გაატარებთ.",
            },
        ]
    elif comm >= 60 and friction_index >= 52:
        fr_pool = [
            {
                "dynamic_tag": "ინტელექტუალური პინგ-პონგი",
                "headline": "კამათი, რომელიც არ გღლის",
                "summary": "იდეებსა და არგუმენტებს ისე სწრაფად უცვლით ერთმანეთს, თითქოს გონებრივ ტურნირზე ხართ. თუ ეგოს წყენაში არ გადაგივათ, ამ ურთიერთობაში მოწყენა უბრალოდ შეუძლებელია.",
            },
            {
                "dynamic_tag": "ცოცხალი იუმორი",
                "headline": "მწარე ხუმრობები, რომლებიც გაერთიანებთ",
                "summary": "ერთმანეთს ისე თამამად ეხუმრებით და აკრიტიკებთ, სხვას უკვე ეგონებოდა, რომ ჩხუბობთ. სინამდვილეში სწორედ ეგ ინტელექტუალური სიმკვეთრე გიჭერთ ერთად ყოველ შეხვედრაზე.",
            },
        ]
    elif harm >= 60 and comm < 52:
        fr_pool = [
            {
                "dynamic_tag": "ჩუმი კომფორტი",
                "headline": "უფრო საერთო განწყობა, ვიდრე ბევრი სიტყვა",
                "summary": "ერთმანეთის გვერდით სიმშვიდეს პოულობთ, თუმცა დიალოგში სხვადასხვა ტემპით მოძრაობთ. ერთობლივი აქტივობები აქ გაცილებით უკეთ მუშაობს, ვიდრე გრძელი თეორიული განხილვები.",
            },
            {
                "dynamic_tag": "უტყვი სიახლოვე",
                "headline": "კომფორტი თეორიული ლექციების გარეშე",
                "summary": "ბევრი ახსნა-განმარტების გარეშეც კარგად ხართ ერთ სივრცეში, უბრალოდ აზრების ფორმულირება სხვადასხვანაირი გაქვთ. საერთო მოგზაურობა ან კონცერტი აქ საუკეთესო ფორმატია.",
            },
        ]
    else:
        fr_pool = [
            {
                "dynamic_tag": "განსხვავებული ტემპი",
                "headline": "მეგობრობა მკაფიო საზღვრებით",
                "summary": "ერთნაირი ჩვევები არ გაქვთ და ყოველდღიურ სიახლოვეს არცერთი არ ეძებს. სამაგიეროდ, თუ ზუსტად იცით რაზე იკვეთებით, დროებითი შეხვედრებიც კი მოულოდნელად საინტერესო ხდება.",
            },
            {
                "dynamic_tag": "დოზირებული სიახლოვე",
                "headline": "კარგი კომპანია ზომიერ დისტანციაზე",
                "summary": "ზედმეტად ერთნაირები არ ხართ, ამიტომ ყოველდღიური მიწერ-მოწერა მალე მოგბეზრდებოდათ. სამაგიეროდ, იშვიათი და კონკრეტული შეხვედრები ორივესთვის ახალი ჰაერივით მუშაობს.",
            },
        ]

    fr_choice = _pick_variant(seed, "friendship", fr_pool)
    fr_highlights = list(evidence_labels)
    if "friendship_11th" in themes or "dialogue_3rd" in themes:
        fr_highlights.append("საერთო სოციალური და საუბრის რიტმი")

    # -------------------------------------------------------------------------
    # 2. Collaboration & Business Dynamics Lens (always unlocked)
    # -------------------------------------------------------------------------
    if comm >= 65 and grow >= 60:
        biz_pool = [
            {
                "dynamic_tag": "ძლიერი ტანდემი",
                "headline": "სტრატეგია და შესრულება ერთ კალათში",
                "summary": "გეგმის დალაგება და მისი ბოლომდე მიყვანა აქ ბუნებრივად ჯდება. ერთი თუ ფართო სურათს ხედავს, მეორე დეტალებს ამაგრებს — მთავარია, თავიდანვე გაყოთ ვინ რაზეა პასუხისმგებელი.",
            },
            {
                "dynamic_tag": "საიმედო რიტმი",
                "headline": "საქმე, სადაც სიტყვა ფასს არ კარგავს",
                "summary": "იდეებიც სწრაფად მიგაქვთ მიზნამდე და პასუხისმგებლობასაც არ გაურბიხართ. ერთადერთი რისკი ზედმეტი სიმკაცრეა საკუთარ თავთან, როცა დასვენებაც საჭიროა.",
            },
        ]
    elif friction_index >= 58 or any("saturn" in t or "mars" in t for t in signal_types):
        biz_pool = [
            {
                "dynamic_tag": "ტემპების შეჯახება",
                "headline": "ერთი გაზს აჭერს, მეორე — მუხრუჭს",
                "summary": "საქმეში სწრაფად გამოჩნდება ლიდერობისა და ტემპის საკითხი: ერთი დაუფიქრებელ სისწრაფეზე ღიზიანდება, მეორე — ზედმეტ სიფრთხილეზე. წესების წინასწარ შეთანხმების გარეშე კონფლიქტი გარდაუვალია.",
            },
            {
                "dynamic_tag": "ეგოს გამოცდა",
                "headline": "ორი კაპიტანი ერთ პატარა გემზე",
                "summary": "ორივეს გინდათ პროცესის კონტროლი და ბოლო სიტყვის თქმა, რაც ტემპს ან ძალიან აჩქარებს, ან აჩერებს. თუ როლები ქაღალდზე მკაფიოდ არ გაიყო, დაპირისპირება გარდაუვალია.",
            },
        ]
    elif comm >= 58:
        biz_pool = [
            {
                "dynamic_tag": "იდეების სინერგია",
                "headline": "კარგი გონებრივი შტურმი, სუსტი რუტინა",
                "summary": "ერთად იდეების გენერირება და ხედვის აწყობა მარტივად გამოგდით, მაგრამ ყოველდღიური დისციპლინა და ვადები ცალკე შეთანხმებას მოითხოვს — ენთუზიაზმი თავისით ვერ დაალაგებს ცხრილს.",
            },
            {
                "dynamic_tag": "კრეატიული დინამიკა",
                "headline": "სწრაფი კონცეპტები, მცურავი დედლაინები",
                "summary": "საუბარში ისეთი იდეები მოდის, რომ პროექტი ორ დღეში მზად გეჩვენებათ. ოღონდ შესრულების ნაწილში მესამე წესი გჭირდებათ, თორემ დაუმთავრებელი ჩანაწერები დაგროვდება.",
            },
        ]
    else:
        biz_pool = [
            {
                "dynamic_tag": "სხვადასხვა მეთოდი",
                "headline": "ცალ-ცალკე მუშაობა უკეთ გამოვა",
                "summary": "გადაწყვეტილების მიღების ლოგიკა განსხვავებული გაქვთ: ერთისთვის რაც ბუნებრივი ნაბიჯია, მეორეს ქაოსად ეჩვენება. საქმეში აჯობებს ცალ-ცალკე ზონები გქონდეთ და შედეგზე შეხვდეთ.",
            },
            {
                "dynamic_tag": "ავტონომიური როლები",
                "headline": "შედეგზე ფოკუსი უკეთესია, ვიდრე ერთ მაგიდაზე ჯდომა",
                "summary": "ყოველდღიური წვრილმანების შეთანხმება ორივეს დაგღლით, რადგან სხვადასხვა სტანდარტით ფიქრობთ. სამაგიეროდ, თუ თითოეული თავის ბლოკზეა პასუხისმგებელი, განსხვავება პლუსად მუშაობს.",
            },
        ]

    biz_choice = _pick_variant(seed, "collaboration", biz_pool)
    biz_highlights = []
    if comm >= 60:
        biz_highlights.append("მაღალი დიალოგის ინდექსი")
    if grow >= 58:
        biz_highlights.append("სტრუქტურული გამძლეობა")
    if "ambition_10th" in themes or "work_6th" in themes or "resources_2nd" in themes:
        biz_highlights.append("საქმიანი ხედვის თანხვედრა")
    if not biz_highlights:
        biz_highlights = list(evidence_labels)

    # -------------------------------------------------------------------------
    # 3. Romance & Flirt Lens (Open by default for exploring / romantic / unset;
    #    locked ONLY when either side explicitly declared a platonic-only boundary)
    # -------------------------------------------------------------------------
    if romance_unlocked:
        if attr >= 68 and harm >= 58:
            rom_pool = [
                {
                    "dynamic_tag": "ორმხრივი მიზიდულობა",
                    "headline": "ქიმია, რომელიც სითბოს არ კარგავს",
                    "summary": "მიზიდულობა აქ მხოლოდ პირველი ეფექტი არ არის — დაძაბულობის გარეშეც გაქვთ ფლირტის სიმსუბუქე და საერთო ემოციური ტონი. მთავარი ხაფანგი ზედმეტი იდეალიზაციაა პირველივე კვირაში.",
                },
                {
                    "dynamic_tag": "მაგნიტური სიმსუბუქე",
                    "headline": "ფლირტი, სადაც თამაში არ გჭირდებათ",
                    "summary": "პირველივე დიალოგში ჩნდება თბილი ინტრიგა და ფიზიკური მიზიდულობა, მაგრამ უხერხულობა თითქმის ნულია. ოღონდ ასეთ კომფორტში ეიფორიას ნუ დააბრალებთ იმას, რაც ჯერ არ შეგიმოწმებიათ.",
                },
            ]
        elif attr >= 62 and friction_index >= 50:
            rom_pool = [
                {
                    "dynamic_tag": "მაღალი ძაბვა",
                    "headline": "ფლირტი ნაპერწკლით და ეგოს თამაშით",
                    "summary": "მზერაშიც და ტონშიც იგრძნობა აზარტი, მაგრამ ერთი ნაბიჯით ზედმეტი ირონია ან სიჯიუტე ეგრევე ცეცხლს უმატებს. ეს ის დინამიკაა, სადაც სიმშვიდე იშვიათად ჩერდება.",
                },
                {
                    "dynamic_tag": "ცეცხლოვანი პროვოკაცია",
                    "headline": "მიზიდულობა, რომელიც მშვიდად არ გასვენებს",
                    "summary": "აქ სიმპათია წყნარი ღიმილით არ შემოიფარგლება — ყოველი რეპლიკა პატარა გამოწვევაა. ვნება და დაპირისპირება ერთ ხაზზე გადის, ამიტომ უკან დახევას ორივე სისუსტედ თვლით.",
                },
            ]
        elif harm >= 60:
            rom_pool = [
                {
                    "dynamic_tag": "რბილი სიახლოვე",
                    "headline": "სითბო მეტია, ვიდრე მკვეთრი დრამა",
                    "summary": "აქ ურთიერთობა ნელა და თავდაჯერებულად იხსნება — ხმაურიანი ფოიერვერკის ნაცვლად უსაფრთხო ფლირტი და ყურადღება მუშაობს. თუ ინიციატივას არ გადადებთ, კომფორტი მარტივად გაღრმავდება.",
                },
                {
                    "dynamic_tag": "ნელი გახსნა",
                    "headline": "მშვიდი მიზიდულობა ნდობის ტემპით",
                    "summary": "პირველივე წუთიდან სიგიჟეს არ გპირდებათ, მაგრამ სითბო და გულწრფელი ინტერესი სწრაფად გროვდება. ვინც მოუთმენელია, აქ შეიძლება სიმშვიდე მოწყენილობაში აერიოს.",
                },
            ]
        else:
            rom_pool = [
                {
                    "dynamic_tag": "რთული ქიმია",
                    "headline": "სხვადასხვა სიხშირის ფლირტი",
                    "summary": "სიახლოვის ენა განსხვავებული გაქვთ: ერთი როცა დისტანციას ამოწმებს, მეორე უკვე სხვა ტემპში მოძრაობს. აქ მხოლოდ პირდაპირი საუბარი და ნულოვანი თამაშები გახსნის რეალურ ინტერესს.",
                },
                {
                    "dynamic_tag": "აცდენილი რიტმი",
                    "headline": "საინტერესო მუხტი, განსხვავებული მოლოდინი",
                    "summary": "ერთის ფლირტი მეორისთვის შეიძლება არასაკმარისად მკაფიო ან პირიქით, ზედმეტად სწრაფი ჩანდეს. მინიშნებებით თამაშს აქ აზრი არ აქვს — პირდაპირი ნაბიჯი ბევრად სჯობს.",
                },
            ]
        rom_choice = _pick_variant(seed, "romance", rom_pool)
        rom_highlights = []
        if attr >= 60:
            rom_highlights.append("გამოკვეთილი ქიმია და მუხტი")
        if "flirt_5th" in themes or "intensity_8th" in themes or "partnership_7th" in themes:
            rom_highlights.append("პირადი სიახლოვის და ფლირტის აქცენტი")
        if not rom_highlights:
            rom_highlights = list(evidence_labels)
        rom_lens = {
            "id": "romance",
            "title": "ქიმია & ფლირტი",
            "unlocked": True,
            "dynamic_tag": rom_choice["dynamic_tag"],
            "headline": rom_choice["headline"],
            "summary": rom_choice["summary"],
            "gate_notice": None,
            "evidence_highlights": rom_highlights,
        }
    else:
        rom_lens = {
            "id": "romance",
            "title": "ქიმია & ფლირტი",
            "unlocked": False,
            "dynamic_tag": "პლატონური საზღვარი",
            "headline": None,
            "summary": None,
            "gate_notice": "ერთ-ერთ ან ორივე მომხმარებელს მკაფიოდ პლატონური/საქმიანი მიზანი აქვს მონიშნული — JESTER არჩეულ საზღვრებს იცავს.",
            "evidence_highlights": [],
        }

    return [
        {
            "id": "friendship",
            "title": "მეგობრობა & დროის ტარება",
            "unlocked": True,
            "dynamic_tag": fr_choice["dynamic_tag"],
            "headline": fr_choice["headline"],
            "summary": fr_choice["summary"],
            "gate_notice": None,
            "evidence_highlights": fr_highlights,
        },
        rom_lens,
        {
            "id": "collaboration",
            "title": "საქმე & თანამშრომლობა",
            "unlocked": True,
            "dynamic_tag": biz_choice["dynamic_tag"],
            "headline": biz_choice["headline"],
            "summary": biz_choice["summary"],
            "gate_notice": None,
            "evidence_highlights": biz_highlights,
        },
    ]
