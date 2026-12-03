"""
Automated Guardrail & Resolution Verification Suite for Stage A — Block B1:
1. Master Prompt Builder (`placement_modifier`, `address_mode`: `you_singular` | `you_plural` | `third_person`)
2. Strict Jester Validator (`validate_jester_copy`, `validate_dodont_chip`, clichés, `[min..max]`, `()`/`*`, jargon)
3. Daily Energy B1 Corpus (13 archetypes × 4 phase/nature variants = 52 `approved` assets + 13 explanations + 78 DO/DON'T chips)
4. Weekly Energy B1 Corpus (13 archetypes × 2 6-field variants = 26 sets / 156 fields)
5. Engine & Weekly phase-aware deterministic resolution
"""
import json
from pathlib import Path

from backend.app.astrology.transits import get_daily_guidance
from backend.app.interpretation.engine import InterpretationEngine
from backend.app.interpretation.jester import (
    validate_address_mode,
    validate_dodont_chip,
    validate_jester_copy,
)
from backend.app.interpretation.prompts import (
    AstroSemanticPromptInput,
    build_astro_semantic_jester_prompt,
)
from backend.app.interpretation.router import (
    DAILY_ENERGY_ARCHETYPES,
    DAILY_ENERGY_EXPLANATIONS_KA,
)
from backend.app.interpretation.weekly_energy import (
    WEEKLY_ARCHETYPES_VARIANTS,
    get_weekly_energy_content,
)

DATA_DIR = Path(__file__).resolve().parent.parent.parent / "backend" / "app" / "interpretation" / "data"


def test_master_prompt_supports_placement_modifier_and_address_modes():
    # Single-body placement with placement_modifier and you_singular
    p_single = AstroSemanticPromptInput(
        block_type="me_medium",
        min_chars=180,
        max_chars=300,
        narrative_mode="compressed_3_step",
        address_mode="you_singular",
        body_a="sun",
        placement_modifier="leo / fixed fire: theatrical pride and need for applause",
        human_meaning=["projects regal confidence", "secretly craves validation"],
    )
    rendered_single = build_astro_semantic_jester_prompt(p_single)
    assert "you_singular" in rendered_single
    assert "leo / fixed fire" in rendered_single
    assert "[180 .. 300]" in rendered_single

    # Synastry pair with you_plural
    p_pair = AstroSemanticPromptInput(
        block_type="synastry_card",
        min_chars=160,
        max_chars=270,
        narrative_mode="compressed_3_step",
        address_mode="you_plural",
        body_a="mars",
        body_b="saturn",
        aspect_type="square",
        aspect_strength=0.92,
        overall_score=64.0,
        attraction=88.0,
        harmony=41.0,
    )
    rendered_pair = build_astro_semantic_jester_prompt(p_pair)
    assert "you_plural" in rendered_pair
    assert "თქვენ" in rendered_pair

    # Discovery card with third_person
    p_third = AstroSemanticPromptInput(
        block_type="discovery_presence",
        min_chars=110,
        max_chars=190,
        address_mode="third_person",
        body_a="venus",
        placement_modifier="scorpio / fixed water: magnetic secrecy",
    )
    rendered_third = build_astro_semantic_jester_prompt(p_third)
    assert "third_person" in rendered_third
    assert "მე-3 პირი" in rendered_third


def test_jester_validator_catches_all_prohibited_patterns():
    # Valid singular copy
    good = (
        "ამბიცია საათობით გემატება და ყველა კარის წიხლით შეღებას ლამობ, თუმცა მოუთმენლობას ტყუილად ასაღებ ლიდერობად. "
        "სანამ შტურმს დაიწყებ, იქნებ სახელური უბრალოდ ჩამოგეწია?"
    )
    res_good = validate_jester_copy(good, min_chars=140, max_chars=270, address_mode="you_singular")
    assert res_good.is_valid, res_good.violations

    # Parentheses / asterisks / stage directions
    bad_stage = "თავდაჯერება გემატება *(იცინის)* და ყველაფერს ერთი ხელის მოსმით წყვეტ (თავს აქნევს), მაგრამ შედეგი სად ჩანს?"
    res_stage = validate_jester_copy(bad_stage, min_chars=50, max_chars=270)
    assert not res_stage.is_valid
    assert any("forbidden_symbol" in v for v in res_stage.violations)
    assert any("stage_direction" in v for v in res_stage.violations)

    # Forbidden clichés & astrology jargon
    bad_cliche = "დღეს ცაზე მარსი კვადრატშია სატურნთან — ფაქტი ერთია, მიჰყევი საკუთარ გეგმას და ყველაფერი კარგად იქნება."
    res_cliche = validate_jester_copy(bad_cliche, min_chars=40, max_chars=270)
    assert not res_cliche.is_valid
    assert any("astro_jargon" in v for v in res_cliche.violations)
    assert any("forbidden_cliche" in v for v in res_cliche.violations)

    # Length bounds check
    res_short = validate_jester_copy("ძალიან მოკლე ტექსტი.", min_chars=140, max_chars=270)
    assert not res_short.is_valid
    assert any("char_bounds" in v for v in res_short.violations)

    # Address mode leaks
    assert validate_address_mode("თქვენ დღეს ყველაფერს აკონტროლებთ.", "you_singular") != []
    assert validate_address_mode("შენ დღეს ყველაფერს აკონტროლებ.", "third_person") != []
    assert validate_address_mode("შენ მარტო იღებ გადაწყვეტილებას.", "you_plural") != []


def test_b1_daily_energy_corpus_full_guardrail_audit():
    corpus_path = DATA_DIR / "daily_energy_corpus.json"
    with open(corpus_path, "r", encoding="utf-8") as fh:
        assets = json.load(fh)

    assert len(assets) == 52

    expected_variants = {"soft_applying", "soft_separating", "hard_applying", "hard_separating"}
    by_interp: dict[str, set[str]] = {}
    seen_texts: set[str] = set()

    for asset in assets:
        assert asset["status"] == "approved"
        assert asset["locale"] == "ka"
        assert asset["context"] == "daily_energy"
        assert asset["priority"] >= 200

        txt = asset["text"]
        assert txt not in seen_texts, f"Duplicate daily quote: {asset['asset_id']}"
        seen_texts.add(txt)

        res = validate_jester_copy(txt, min_chars=140, max_chars=270, address_mode="you_singular")
        assert res.is_valid, f"{asset['asset_id']} failed guardrails: {res.violations}"

        by_interp.setdefault(asset["interpretation_id"], set()).add(asset["variant_key"])

    assert len(by_interp) == 13
    for interp_id, vkeys in by_interp.items():
        assert vkeys == expected_variants, f"{interp_id} missing variants: {expected_variants - vkeys}"

    # Validate all 13 explanations and 78 Georgian DO/DON'T chips
    for arch in DAILY_ENERGY_ARCHETYPES:
        aid = arch["id"]
        expl = DAILY_ENERGY_EXPLANATIONS_KA[aid]
        expl_res = validate_jester_copy(expl, min_chars=120, max_chars=210, address_mode="you_singular")
        assert expl_res.is_valid, f"Explanation '{aid}' failed guardrails: {expl_res.violations}"

        guidance = get_daily_guidance(aid, locale="ka")
        assert len(guidance["do"]) == 3
        assert len(guidance["dont"]) == 3
        for chip in guidance["do"] + guidance["dont"]:
            cres = validate_dodont_chip(chip, min_words=2, max_words=4, max_chars=28)
            assert cres.is_valid, f"Chip '{chip}' ({aid}) failed guardrails: {cres.violations}"

    # Validate all 10 planets x hard/soft transit-bound chips (120 Georgian chips + 120 Jester details)
    planets = ("sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto")
    for planet in planets:
        for aspect in ("trine", "square"):
            pg = get_daily_guidance(
                "neutral",
                locale="ka",
                transit_planet=planet,
                aspect_type=aspect,
            )
            assert len(pg["do"]) == 3 and len(pg["dont"]) == 3
            assert len(pg["do_items"]) == 3 and len(pg["dont_items"]) == 3
            for item in pg["do_items"] + pg["dont_items"]:
                cres = validate_dodont_chip(item["label"], min_words=2, max_words=4, max_chars=28)
                assert cres.is_valid, f"Planet chip '{item['label']}' ({planet}:{aspect}) failed: {cres.violations}"
                dres = validate_jester_copy(
                    item["detail"],
                    volume_tier="daily_chip_detail",
                    address_mode="you_singular",
                )
                assert dres.is_valid, f"Planet chip detail '{item['label']}' ({planet}:{aspect}) failed: {dres.violations}"
                assert " — " in item["detail"], f"Missing em-dash split in {item['label']}"

    # Hard vs soft distinction on the same planet
    merc_soft = get_daily_guidance("clarity", locale="ka", transit_planet="mercury", aspect_type="trine")
    merc_hard = get_daily_guidance("clarity", locale="ka", transit_planet="mercury", aspect_type="square")
    assert merc_soft["do"] != merc_hard["do"]
    assert merc_soft["dont"] != merc_hard["dont"]


def test_b1_weekly_energy_corpus_full_guardrail_audit():
    assert len(WEEKLY_ARCHETYPES_VARIANTS) == 13

    field_bounds = {
        "label_ka": (18, 40),
        "preview_teaser_ka": (90, 150),
        "quote_ka": (140, 245),
    }

    seen_quotes: set[str] = set()
    for arch_id, variants in WEEKLY_ARCHETYPES_VARIANTS.items():
        assert len(variants) == 2
        assert {v["variant_key"] for v in variants} == {"applying_surge", "separating_audit"}

        for v in variants:
            assert v["quote_ka"] not in seen_quotes, f"Duplicate weekly quote in {arch_id}"
            seen_quotes.add(v["quote_ka"])

            for fname, (lo, hi) in field_bounds.items():
                res = validate_jester_copy(v[fname], min_chars=lo, max_chars=hi, address_mode="you_singular")
                assert res.is_valid, f"Weekly {arch_id}:{v['variant_key']}:{fname} failed: {res.violations}"

            for fname in ("theme_ka", "reflection_ka", "focus_ka"):
                res = validate_jester_copy(v[fname], volume_tier="weekly_expanded", address_mode="you_singular")
                assert res.is_valid, f"Weekly {arch_id}:{v['variant_key']}:{fname} failed: {res.violations}"


def test_b1_engine_and_weekly_phase_aware_resolution():
    engine = InterpretationEngine()

    for arch in DAILY_ENERGY_ARCHETYPES:
        aid = arch["id"]
        variant_texts = {}
        for vkey in ("soft_applying", "soft_separating", "hard_applying", "hard_separating"):
            res = engine.resolve_daily_energy(aid, locale="ka", variant_key=vkey)
            assert res is not None
            assert res.content_status == "approved"
            assert res.variant_key == vkey
            variant_texts[vkey] = res.text
        assert len(set(variant_texts.values())) == 4, f"Expected 4 distinct texts for {aid}"

        w_app = get_weekly_energy_content(aid, is_applying=True)
        w_sep = get_weekly_energy_content(aid, is_applying=False)
        assert w_app["quote_ka"] != w_sep["quote_ka"]
        assert w_app["theme_ka"] != w_sep["theme_ka"]
