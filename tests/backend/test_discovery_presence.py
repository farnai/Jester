"""Tests for multi-factor deterministic discovery presence copy engine."""

import uuid

from backend.app.discovery.presence import (
    ZODIAC_SIGNS,
    _ELEMENT_TWISTS,
    _PRIMARY_LEADS,
    _SECONDARY_TWISTS,
    _SHARED_INTEREST_BRIDGES,
    _SOLO_INTEREST_CLOSERS,
    build_discovery_hook,
)
from backend.app.interpretation.jester import find_foreign_script_chars, validate_jester_copy


def test_discovery_hook_returns_none_without_safe_astro_signs():
    hook = build_discovery_hook(
        uid=str(uuid.uuid4()),
        sun_sign=None,
        moon_sign="taurus",
        ascendant_sign=None,
        element_primary="Earth",
    )
    assert hook is None


def test_discovery_hook_deduplicates_across_same_page():
    used_lead_keys: set[str] = set()
    used_twist_keys: set[str] = set()
    used_texts: set[str] = set()

    # Even if 12 users share the exact same primary sign (libra), varying moon/interests yields 12 unique texts
    rendered_texts: list[str] = []
    for idx, secondary in enumerate(ZODIAC_SIGNS):
        iid = str(uuid.uuid4())
        hook = build_discovery_hook(
            uid=str(uuid.uuid4()),
            sun_sign=secondary,
            moon_sign=secondary,
            ascendant_sign="libra",
            element_primary="Air",
            interests=[{"id": iid, "name": f"ინტერესი {idx}"}],
            used_lead_keys=used_lead_keys,
            used_twist_keys=used_twist_keys,
            used_texts=used_texts,
        )
        assert hook is not None
        assert hook["content_status"] == "approved"
        assert hook["source"] == "deterministic_multi_signal"
        rendered_texts.append(hook["text"])

    assert len(set(rendered_texts)) == len(ZODIAC_SIGNS)


def test_discovery_hook_surfaces_verified_shared_interest_name():
    shared_id = str(uuid.uuid4())
    other_id = str(uuid.uuid4())
    hook = build_discovery_hook(
        uid=str(uuid.uuid4()),
        sun_sign="leo",
        moon_sign="aquarius",
        ascendant_sign="virgo",
        interests=[
            {"id": other_id, "name": "ცურვა"},
            {"id": shared_id, "name": "კინო"},
        ],
        common_interest_ids=[shared_id],
    )
    assert hook is not None
    assert "კინო" in hook["text"]
    assert "ცურვა" not in hook["text"]


def test_all_discovery_presence_phrases_pass_jester_brand_guardrails():
    all_phrases = []
    for sign, leads in _PRIMARY_LEADS.items():
        all_phrases.extend(leads)
        all_phrases.extend(_SECONDARY_TWISTS[sign])
    for twists in _ELEMENT_TWISTS.values():
        all_phrases.extend(twists)
    for tmpl in (*_SHARED_INTEREST_BRIDGES, *_SOLO_INTEREST_CLOSERS):
        all_phrases.append(tmpl.format(name="მუსიკა"))

    for phrase in all_phrases:
        assert not find_foreign_script_chars(phrase), f"Foreign script in: {phrase}"
        assert "(" not in phrase and ")" not in phrase and "*" not in phrase
        result = validate_jester_copy(
            phrase,
            min_chars=25,
            max_chars=160,
            address_mode="third_person",
        )
        assert result.is_valid, f"JESTER violation in '{phrase}': {result.violations}"
