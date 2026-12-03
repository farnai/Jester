"""
Comprehensive Guardrail, Reachability & Resolution Verification Suite for:
- Stage A — B2 (`ME` 7-Layer Personal Catalog & Self Corpus)
- Stage A — B3 (`US / Synastry`, `Friendship`, `Discovery Presence`, `Connection Invitations`, `Chat Starters`)
- Stage B (Unified deterministic resolution & 100% signal/contract reachability)
"""
import json
from pathlib import Path

from backend.app.compatibility.synastry import PLANET_PAIR_WEIGHTS
from backend.app.interpretation.contracts import INTERPRETATION_CONTRACTS
from backend.app.interpretation.engine import InterpretationEngine
from backend.app.interpretation.jester import (
    VOLUME_TIER_BOUNDS,
    find_foreign_script_chars,
    validate_jester_copy,
    validate_share_quote,
)
from backend.app.interpretation.library import content_library
from backend.app.interpretation.prompts import (
    AstroSemanticPromptInput,
    build_astro_semantic_jester_prompt,
)

DATA_DIR = Path(__file__).resolve().parent.parent.parent / "backend" / "app" / "interpretation" / "data"
SIGNS = (
    "aries", "taurus", "gemini", "cancer", "leo", "virgo",
    "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
)


def test_every_registered_contract_has_approved_georgian_assets():
    """100% of all registered contracts across self, relationship, friendship, and daily_energy must resolve approved Georgian copy."""
    engine = InterpretationEngine()
    unapproved = []
    for cid, contract in sorted(INTERPRETATION_CONTRACTS.items()):
        res = engine.library.resolve(cid, context=contract.context, locale="ka", seed="audit-seed")
        if res is None or res.content_status != "approved":
            unapproved.append((cid, None if res is None else res.content_status))
    assert unapproved == [], f"Found contracts without approved Georgian copy: {unapproved}"


def test_b2_me_layers_corpus_guardrails_and_geometric_aspect_distinction():
    me_layers = json.loads((DATA_DIR / "me_layers_corpus.json").read_text(encoding="utf-8"))
    seen_texts: set[str] = set()

    for section, payload in me_layers.items():
        if isinstance(payload, str):
            res = validate_jester_copy(payload, min_chars=140, max_chars=285, address_mode="you_singular")
            assert res.is_valid, f"{section}: {res.violations}"
            assert payload not in seen_texts
            seen_texts.add(payload)
        else:
            lo, hi = (175, 305) if section == "user_manual" else (140, 285)
            for key, txt in payload.items():
                res = validate_jester_copy(txt, min_chars=lo, max_chars=hi, address_mode="you_singular")
                assert res.is_valid, f"{section}.{key}: {res.violations}"
                assert txt not in seen_texts, f"Duplicate text in {section}.{key}"
                seen_texts.add(txt)

    # Verify all 6 canonical natal pairs x 5 geometric aspects = 30 distinct texts
    aspects = ("conjunction", "sextile", "square", "trine", "opposition")
    pairs = ("sun_saturn", "venus_pluto", "mars_saturn", "moon_mercury", "sun_jupiter", "mars_jupiter")
    for p in pairs:
        pair_texts = {me_layers["natal_aspects"][f"{p}_{asp}"] for asp in aspects}
        assert len(pair_texts) == 5, f"Expected 5 distinct geometric aspect texts for {p}"

    # Verify generational shadow de-duplication (16 Pluto + 16 Neptune) and 12 User Manuals
    assert len(set(me_layers["pluto_control"].values())) == 16
    assert len(set(me_layers["neptune_escapism"].values())) == 16
    assert len(set(me_layers["user_manual"].values())) == 12


def test_b3_synastry_and_surfaces_guardrails_and_rotation():
    syn_assets = json.loads((DATA_DIR / "synastry_b3_corpus.json").read_text(encoding="utf-8"))
    surf_assets = json.loads((DATA_DIR / "surfaces_b3_corpus.json").read_text(encoding="utf-8"))

    assert len(syn_assets) == 116
    assert len(surf_assets) == 108

    for a in syn_assets:
        res = validate_jester_copy(
            a["text"],
            volume_tier="deep_monologue",
            address_mode="you_plural",
        )
        assert res.is_valid, f"{a['asset_id']} text failed: {res.violations}"
        sq = a.get("share_quote") or ""
        q_res = validate_share_quote(sq, address_mode="you_plural")
        assert q_res.is_valid, f"{a['asset_id']} share_quote failed: {q_res.violations}"

    for a in surf_assets:
        ctx = a["context"]
        if ctx == "discovery":
            res = validate_jester_copy(a["text"], min_chars=120, max_chars=225, address_mode="third_person")
        elif ctx == "connection":
            res = validate_jester_copy(a["text"], min_chars=115, max_chars=220, address_mode="you_singular")
        else:
            res = validate_jester_copy(a["text"], min_chars=80, max_chars=185, address_mode="you_singular")
        assert res.is_valid, f"{a['asset_id']} failed: {res.violations}"

    # Discovery multi-variant rotation: every sign must expose 4 approved variants and rotate across seeds
    for sign in SIGNS:
        iid = f"discovery.person.presence.{sign}.v1"
        pool = [a for a in content_library.list_assets(interpretation_id=iid, locale="ka", context="discovery") if a.status == "approved"]
        assert len(pool) == 4, f"Expected 4 approved discovery variants for {sign}, got {len(pool)}"
        seen_variants = {
            content_library.resolve(iid, context="discovery", locale="ka", seed=f"cand_{i}").content_asset_id
            for i in range(25)
        }
        assert len(seen_variants) >= 3, f"Discovery variants for {sign} did not rotate across seeds"

    # Every relationship.* contract must have dedicated chat starters
    rel_contracts = [k for k in INTERPRETATION_CONTRACTS if k.startswith("relationship.")]
    assert len(rel_contracts) == 46
    for cid in rel_contracts:
        chat_res = content_library.resolve(cid, context="chat", locale="ka", seed="chat-check")
        assert chat_res is not None and chat_res.context == "chat", f"Missing chat starter for {cid}"


def test_stage_b_unified_signal_resolution_and_symmetry():
    engine = InterpretationEngine()

    # 1. Fixed element_dynamic synthesis signal resolution
    syn_sig = engine.resolve_signal({"type": "element_dynamic_fire_water"}, locale="ka")
    assert syn_sig is not None
    assert syn_sig.id == "self.synthesis.element_dynamic.fire_water.v1"
    assert syn_sig.content_status == "approved"

    # 2. Every weight >= 2.0 planet pair across all 5 aspects resolves in BOTH alphabetical and reversed order
    aspects = ("conjunction", "sextile", "square", "trine", "opposition")
    for pair_set, weight in PLANET_PAIR_WEIGHTS.items():
        if weight < 2.0:
            continue
        items = sorted(list(pair_set))
        p1, p2 = (items[0], items[0]) if len(items) == 1 else (items[0], items[1])
        for asp in aspects:
            canon_sig = f"{min(p1, p2)}_{asp}_{max(p1, p2)}"
            rev_sig = f"{max(p1, p2)}_{asp}_{min(p1, p2)}"
            r1 = engine.resolve_signal({"type": canon_sig}, locale="ka", seed="pair-seed")
            r2 = engine.resolve_signal({"type": rev_sig}, locale="ka", seed="pair-seed")
            assert r1 is not None, f"Unmapped high-weight canonical signal: {canon_sig}"
            assert r2 is not None, f"Unmapped high-weight reversed signal: {rev_sig}"
            assert r1.id == r2.id
            assert r1.content_status == "approved"

    # 3. Symmetric outer-planet & opposite/opposition aliases resolve cleanly
    for sig_name in (
        "uranus_trine_venus",
        "saturn_square_venus",
        "saturn_opposition_venus",
        "pluto_opposition_mars",
        "jupiter_square_sun",
        "neptune_trine_moon",
    ):
        res = engine.resolve_signal({"type": sig_name}, locale="ka")
        assert res is not None and res.content_status == "approved", f"Failed to resolve {sig_name}"

    # 4. Hallucinated / unsupported signals still strictly return None
    assert engine.resolve_signal({"type": "pluto_conjunct_alien_comet"}) is None


def test_three_tier_volume_policy_me_deep_monologues_and_share_quotes():
    """Verify volume policy tiers, ironic planet reference rule, horoscope cliché block, ME deep monologues, and DeepAnalysis share_quote."""
    assert VOLUME_TIER_BOUNDS["daily_chip_detail"] == (105, 165, 1, 1)
    assert VOLUME_TIER_BOUNDS["surface_short"] == (140, 270, 1, 1)
    assert VOLUME_TIER_BOUNDS["weekly_expanded"] == (350, 650, 1, 2)
    assert VOLUME_TIER_BOUNDS["deep_monologue"] == (650, 1150, 2, 3)

    # Ironic planet mention mocking ego excuses MUST pass
    ironic_ok = validate_jester_copy(
        "მერკურს ნუ დააბრალებ საკუთარ სიზარმაცეს — დეტალების გადამოწმება ახლა მოსაწყენია, მაგრამ ხვალ სხვისი შეცდომის გამოსწორება უფრო ძვირი დაგიჯდება.",
        volume_tier="daily_chip_detail",
        address_mode="you_singular",
    )
    assert ironic_ok.is_valid, f"Ironic planet reference should pass: {ironic_ok.violations}"

    # Fatalistic horoscope cliché MUST fail
    cliche_bad = validate_jester_copy(
        "მერკური გირჩევს დღეს ფრთხილად იყო — ვარსკვლავები გკარნახობენ სწორ გზას და ყველაფერს მშვიდად დაალაგებ დღის ბოლომდე.",
        volume_tier="daily_chip_detail",
        address_mode="you_singular",
    )
    assert not cliche_bad.is_valid
    assert any("horoscope_cliche" in v for v in cliche_bad.violations)

    # Technical astro-jargon MUST still fail
    jargon_bad = validate_jester_copy(
        "დღეს კვადრატურა და ტრანზიტი გაიძულებს ფრთხილად იმოქმედო — ორბის სიზუსტე მაღალია და ზედმეტი ნაბიჯისგან თავი შეიკავე.",
        volume_tier="daily_chip_detail",
        address_mode="you_singular",
    )
    assert not jargon_bad.is_valid
    assert any("astro_jargon" in v for v in jargon_bad.violations)

    # Reject a single-paragraph text even if length >= 650 when volume_tier="deep_monologue"
    one_para = ("ეს არის გრძელი მონოლოგი, რომელიც ერთ აბზაცშია ჩაწერილი. " * 14).strip()
    bad_para_res = validate_jester_copy(one_para, volume_tier="deep_monologue", address_mode="you_singular")
    assert not bad_para_res.is_valid
    assert any("paragraph_bounds" in v for v in bad_para_res.violations)

    # Prompt builder injects 3-tier volume_tier and share_quote instruction
    prompt = build_astro_semantic_jester_prompt(
        AstroSemanticPromptInput(
            block_type="me_layer_sun",
            body_a="sun",
            body_b="sun",
            aspect_type="conjunction",
            volume_tier="deep_monologue",
            require_share_quote=True,
            address_mode="you_singular",
        )
    )
    assert "deep_monologue" in prompt
    assert "share_quote" in prompt

    # All 258 ME deep_monologue entries must pass deep_monologue + share_quote guardrails
    me_deep = json.loads((DATA_DIR / "me_deep_monologues.json").read_text(encoding="utf-8"))
    checked = 0
    for section, payload in me_deep.items():
        entries = [(section, payload)] if "text" in payload else [(f"{section}.{k}", v) for k, v in payload.items()]
        for label, entry in entries:
            checked += 1
            r_text = validate_jester_copy(
                entry["text"],
                volume_tier="deep_monologue",
                address_mode="you_singular",
            )
            assert r_text.is_valid, f"ME {label} text failed: {r_text.violations}"
            r_quote = validate_share_quote(entry["share_quote"], address_mode="you_singular")
            assert r_quote.is_valid, f"ME {label} share_quote failed: {r_quote.violations}"
    assert checked == 258

    # US / Deep Analysis resolution must expose deep_monologue text + <=250 share_quote
    engine = InterpretationEngine()
    res = engine.library.resolve(
        "relationship.attraction.intense_magnetism.v1",
        context="relationship",
        locale="ka",
        seed="deep-check",
    )
    assert res is not None
    assert validate_jester_copy(res.text, volume_tier="deep_monologue", address_mode="you_plural").is_valid
    assert res.share_quote is not None
    assert validate_share_quote(res.share_quote, address_mode="you_plural").is_valid


def test_zero_foreign_script_characters_across_all_corpora():
    """Every JSON corpus under backend/app/interpretation/data must contain zero foreign-script letters (Hebrew, Cyrillic, Arabic, CJK, etc.)."""
    # Validator itself must reject foreign script leaks
    bad = validate_jester_copy(
        "უსაფრთხოების შიში გაიძულებს ყველაფერს ჩაეჭიდო და შინაგანი მבקრიტიკებელი არასდროს ჩუმდება — ეს სატესტო წინადადება საკმარისია სიგრძისთვის და ვალიდატორმა უნდა დაბლოკოს.",
        min_chars=80,
        max_chars=270,
        address_mode="you_singular",
    )
    assert not bad.is_valid
    assert any("foreign_script" in v for v in bad.violations)

    corruptions: list[tuple[str, str]] = []
    for json_path in sorted(DATA_DIR.rglob("*.json")):
        raw = json_path.read_text(encoding="utf-8")
        hits = find_foreign_script_chars(raw)
        if hits:
            corruptions.append((json_path.name, "".join(hits[:10])))
    assert corruptions == [], f"Found foreign-script characters in corpora: {corruptions}"
