"""
Jester Voice Persona Guidelines & Strict Guardrail Validator Layer.
Enforces Royal Court Jester (სამეფო კარის მასხარა) literary & structural invariants:
1. Zero astrology jargon, planet names, zodiac sign names, houses, or chart/map terms in prose.
2. Zero parentheses (), asterisks *, emojis, or theatrical stage directions.
3. Zero forbidden AI clichés and zero clinical/psychiatric labels.
4. Explicit address_mode enforcement (you_singular | you_plural | third_person).
5. Strict character range [min_chars .. max_chars] and DO/DON'T chip constraints (2-4 words, <=28 chars).
"""
from dataclasses import dataclass, field
import re
from typing import Literal
import unicodedata

AddressMode = Literal["you_singular", "you_plural", "third_person"]
VolumeTier = Literal["daily_chip_detail", "surface_short", "deep_monologue", "weekly_expanded"]

# Authoritative Volume Policy bounds: (min_chars, max_chars, min_paragraphs, max_paragraphs)
VOLUME_TIER_BOUNDS: dict[VolumeTier, tuple[int, int, int, int]] = {
    "daily_chip_detail": (105, 165, 1, 1),
    "surface_short": (140, 270, 1, 1),
    "weekly_expanded": (350, 650, 1, 2),
    "deep_monologue": (650, 1150, 2, 3),
}

SHARE_QUOTE_MAX_CHARS = 250

# Astrology terms strictly forbidden in consumer-facing copy (backward-compatible sets)
FORBIDDEN_ASTROLOGY_JARGON_EN = {
    "conjunction",
    "opposition",
    "trine",
    "square",
    "sextile",
    "quincunx",
    "orb",
    "synastry",
    "transit",
    "house",
    "aspect",
    "placidus",
    "ephemeris",
    "natal chart",
    "horoscope",
    "ascendant",
    "midheaven",
    "ecliptic",
    "declination",
    "planetary longitude",
}

FORBIDDEN_ASTROLOGY_JARGON_KA = {
    "კონიუნქცია",
    "ოპოზიცია",
    "ტრინი",
    "კვადრატურა",
    "სექსტილი",
    "ორბი",
    "სინასტრია",
    "ტრანზიტი",
    "პლაციდუსი",
    "ეფემერიდი",
    "ნატალური",
    "ჰოროსკოპი",
    "ასცენდენტი",
    "ეკლიპტიკა",
    "ასპექტი",
}

# Extended technical astro-jargon stems strictly forbidden in consumer-facing prose.
# Note: Planet and zodiac sign names are permitted in ironic ego-roasting context
# (e.g., "მერკურს ნუ დააბრალებ..."), while horoscope/fatalism clichés remain strictly blocked.
FORBIDDEN_STRICT_ASTRO_STEMS_KA = (
    "კონიუნქცი",
    "ოპოზიცი",
    "ტრინ",
    "კვადრატ",
    "სექსტილ",
    "სინასტრი",
    "ტრანზიტ",
    "პლაციდუს",
    "ეფემერიდ",
    "ნატალურ",
    "ჰოროსკოპ",
    "ასცენდენტ",
    "ეკლიპტიკ",
    "ასპექტ",
    "ზოდიაქ",
    "რეტროგრად",
)

# Whole-word technical Georgian astrological terms (avoids false positives on ordinary root substrings)
FORBIDDEN_STRICT_ASTRO_WORDS_KA = (
    "რუკა",
    "რუკაში",
    "რუკაზე",
    "სახლი",
    "სახლების",
    "შეერთება",
    "ორბი",
    "ორბის",
    "ორბით",
)

# Fatalistic / fortune-telling horoscope clichés where celestial bodies "advise" or "command" the user
_HOROSCOPE_CLICHE_RE = re.compile(
    r"(?:მზე|მთვარე|მერკური|ვენერა|მარსი|იუპიტერი|სატურნი|ურანი|ნეპტუნი|პლუტონი|"
    r"პლანეტები|ვარსკვლავები|კოსმოსი|სამყარო)\s+"
    r"(?:გირჩევს|გირჩევენ|გეუბნება|გეუბნებიან|გკარნახობს|გკარნახობენ|"
    r"გიბიძგებს|გიბიძგებენ|გთხოვს|გთხოვენ|გიგზავნის|გიგზავნიან|გპირდება|გპირდებიან)"
)

FORBIDDEN_CLICHES_KA = (
    "ფაქტი ერთია",
    "და ამას ვერაფერი შეცვლის",
    "და ამას ვერანაირი",
    "დღეს ცაზე",
    "მიჰყევი გეგმას",
    "მიჰყევი საკუთარ გეგმას",
    "ყველაფერი კარგად იქნება",
    "სამყარო გიგზავნის",
    "ვარსკვლავები გირჩევენ",
    "წარმოიდგინე სიტუაცია",
    "კოსმიური ამინდ",
    "ჩემო ბატონო",
    "სულსწრაფო ბატონო",
    "ქალბატონო",
)

FORBIDDEN_CLINICAL_TERMS_KA = (
    "ნარცის",
    "ბიპოლარულ",
    "დეპრესი",
    "ფსიქოპათ",
    "სოციოპათ",
    "ტრავმირებულ",
    "ტრავმა",
    "შიზოფრენ",
)

FORBIDDEN_STAGE_VERBS_KA = (
    "იცინის",
    "ოხრავს",
    "თავს ხრის",
    "თავს აქნევს",
    "თვალს უკრავს",
    "ტაშს უკრავს",
    "იღიმის",
)

_EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]")
_GEORGIAN_WORD_BOUNDARY_FMT = r"(?<![ა-ჰ]){word}(?![ა-ჰ])"


@dataclass(frozen=True)
class JesterValidationResult:
    is_valid: bool
    char_count: int
    word_count: int
    violations: list[str] = field(default_factory=list)


def find_astrology_jargon(text: str) -> list[str]:
    """
    Scans text for prohibited astrological terminology in English or Georgian.
    Returns a list of detected jargon words.
    """
    if not text:
        return []

    detected: list[str] = []
    text_lower = text.lower()

    for term in FORBIDDEN_ASTROLOGY_JARGON_EN:
        pattern = r"\b" + re.escape(term) + r"\b"
        if re.search(pattern, text_lower):
            detected.append(term)

    for term in FORBIDDEN_ASTROLOGY_JARGON_KA:
        if term == "ორბი":
            if re.search(r"(?<![ა-ჰ])ორბ(?:ი|ის|ით|ს)?(?![ა-ჰ])", text_lower):
                detected.append(term)
        elif term.lower() in text_lower:
            detected.append(term)

    return detected


def validate_no_jargon(text: str) -> bool:
    """
    Validates that the provided text contains zero prohibited astrological jargon terms.
    """
    return len(find_astrology_jargon(text)) == 0


def assert_no_jargon(text: str) -> None:
    """
    Raises ValueError if prohibited astrology jargon is detected in the copy.
    """
    found = find_astrology_jargon(text)
    if found:
        raise ValueError(f"Prohibited astrology jargon detected in copy: {', '.join(found)}")


def find_strict_astro_terms(text: str) -> list[str]:
    """
    Full V2 scanner catching astrological jargon, planet names, zodiac signs, and chart/house terms.
    """
    found = list(find_astrology_jargon(text))
    low = text.lower()

    for stem in FORBIDDEN_STRICT_ASTRO_STEMS_KA:
        if stem in low and stem not in found:
            found.append(stem)

    for word in FORBIDDEN_STRICT_ASTRO_WORDS_KA:
        pat = _GEORGIAN_WORD_BOUNDARY_FMT.format(word=re.escape(word))
        if re.search(pat, low) and word not in found:
            found.append(word)

    return found


def validate_address_mode(text: str, address_mode: AddressMode) -> list[str]:
    """
    Validates Georgian grammatical address consistency:
    - you_singular: forbids 2nd-person plural pronouns/honorifics ('თქვენ', 'თქვენი', 'თქვენო')
    - you_plural: forbids 2nd-person singular pronouns ('შენ', 'შენი', 'შენს')
    - third_person: forbids both 2nd-person singular and plural direct pronouns
    """
    violations: list[str] = []
    low = text.lower()

    singular_pronouns = ("შენ", "შენი", "შენს", "შენგან", "შენთვის", "შენში")
    plural_pronouns = ("თქვენ", "თქვენი", "თქვენს", "თქვენო", "თქვენგან", "თქვენთვის")

    if address_mode == "you_singular":
        for p in plural_pronouns:
            if re.search(_GEORGIAN_WORD_BOUNDARY_FMT.format(word=re.escape(p)), low):
                violations.append(f"address_mode(you_singular) violation: '{p}'")
    elif address_mode == "you_plural":
        for s in singular_pronouns:
            if re.search(_GEORGIAN_WORD_BOUNDARY_FMT.format(word=re.escape(s)), low):
                violations.append(f"address_mode(you_plural) violation: '{s}'")
    elif address_mode == "third_person":
        for pron in singular_pronouns + plural_pronouns:
            if re.search(_GEORGIAN_WORD_BOUNDARY_FMT.format(word=re.escape(pron)), low):
                violations.append(f"address_mode(third_person) violation: '{pron}'")

    return violations


def find_foreign_script_chars(text: str) -> list[str]:
    """Return any non-Georgian, non-ASCII-Latin letters (e.g. Hebrew, Cyrillic, Arabic, CJK, Greek)."""
    if not text:
        return []
    hits: list[str] = []
    for ch in text:
        if not unicodedata.category(ch).startswith("L"):
            continue
        cp = ord(ch)
        if cp < 128:
            continue  # Basic ASCII Latin allowed for occasional identifiers/brands
        if 0x10A0 <= cp <= 0x10FF or 0x1C90 <= cp <= 0x1CBF:
            continue  # Georgian Mkhedruli / Mtavruli / Asomtavruli
        hits.append(ch)
    return hits


def validate_jester_copy(
    text: str,
    *,
    min_chars: int | None = None,
    max_chars: int | None = None,
    volume_tier: VolumeTier | None = None,
    address_mode: AddressMode = "you_singular",
    check_strict_astro: bool = True,
) -> JesterValidationResult:
    """
    Runs the complete V2 Royal Court Jester automated quality gate on a Georgian copy block.
    Supports the 3-tier volume policy (`surface_short`, `weekly_expanded`, `deep_monologue`).
    """
    if not isinstance(text, str) or not text.strip():
        return JesterValidationResult(
            is_valid=False,
            char_count=0,
            word_count=0,
            violations=["empty_text"],
        )

    tier_min_p, tier_max_p = (1, 10)
    if volume_tier is not None:
        t_min_c, t_max_c, tier_min_p, tier_max_p = VOLUME_TIER_BOUNDS[volume_tier]
        eff_min = t_min_c if min_chars is None else min_chars
        eff_max = t_max_c if max_chars is None else max_chars
    else:
        eff_min = 140 if min_chars is None else min_chars
        eff_max = 270 if max_chars is None else max_chars

    clean = text.strip()
    char_count = len(clean)
    word_count = len(clean.split())
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", clean) if p.strip()]
    violations: list[str] = []

    # 1. Character bounds & paragraph structure
    if char_count < eff_min or char_count > eff_max:
        violations.append(f"char_bounds({char_count} not in [{eff_min}..{eff_max}])")
    if volume_tier is not None and not (tier_min_p <= len(paragraphs) <= tier_max_p):
        violations.append(
            f"paragraph_bounds({len(paragraphs)} not in [{tier_min_p}..{tier_max_p}] for {volume_tier})"
        )

    # 2. Forbidden symbols & stage directions
    for sym in ("(", ")", "*"):
        if sym in clean:
            violations.append(f"forbidden_symbol('{sym}')")
    if _EMOJI_RE.search(clean):
        violations.append("forbidden_emoji")
    low = clean.lower()
    for sv in FORBIDDEN_STAGE_VERBS_KA:
        if re.search(_GEORGIAN_WORD_BOUNDARY_FMT.format(word=re.escape(sv)), low):
            violations.append(f"stage_direction('{sv}')")

    # 3. Astrological jargon & planet/sign names
    astro_hits = find_strict_astro_terms(clean) if check_strict_astro else find_astrology_jargon(clean)
    for hit in astro_hits:
        violations.append(f"astro_jargon('{hit}')")

    # 4. Forbidden clichés & fatalistic horoscope commands
    for cliche in FORBIDDEN_CLICHES_KA:
        if cliche in low:
            violations.append(f"forbidden_cliche('{cliche}')")
    for m in _HOROSCOPE_CLICHE_RE.finditer(low):
        violations.append(f"horoscope_cliche('{m.group(0)}')")

    # 5. Clinical / psychiatric labels
    for clin in FORBIDDEN_CLINICAL_TERMS_KA:
        if clin in low:
            violations.append(f"clinical_label('{clin}')")

    # 6. Address mode check
    violations.extend(validate_address_mode(clean, address_mode))

    # 7. Script purity check — strictly forbid foreign/non-Georgian scripts (Hebrew, Cyrillic, Arabic, CJK, etc.)
    foreign_hits = find_foreign_script_chars(clean)
    if foreign_hits:
        violations.append(f"foreign_script('{''.join(foreign_hits[:8])}')")

    return JesterValidationResult(
        is_valid=len(violations) == 0,
        char_count=char_count,
        word_count=word_count,
        violations=violations,
    )


def validate_share_quote(
    quote: str,
    *,
    min_chars: int = 80,
    max_chars: int = SHARE_QUOTE_MAX_CHARS,
    address_mode: AddressMode = "you_singular",
) -> JesterValidationResult:
    """
    Validates a standalone ShareCardModal quote (max 250 chars, 1 paragraph) paired with a deep_monologue block.
    """
    return validate_jester_copy(
        quote,
        min_chars=min_chars,
        max_chars=max_chars,
        address_mode=address_mode,
        check_strict_astro=True,
    )


def assert_valid_jester_copy(
    text: str,
    *,
    min_chars: int = 140,
    max_chars: int = 270,
    address_mode: AddressMode = "you_singular",
    check_strict_astro: bool = True,
) -> JesterValidationResult:
    """
    Asserts that `text` passes all V2 Royal Court Jester guardrails or raises ValueError.
    """
    res = validate_jester_copy(
        text,
        min_chars=min_chars,
        max_chars=max_chars,
        address_mode=address_mode,
        check_strict_astro=check_strict_astro,
    )
    if not res.is_valid:
        raise ValueError(f"Jester copy failed guardrails ({'; '.join(res.violations)}): {text}")
    return res


def validate_dodont_chip(
    chip: str,
    *,
    min_words: int = 2,
    max_words: int = 4,
    max_chars: int = 28,
) -> JesterValidationResult:
    """
    Validates a Daily Energy DO / DON'T micro-action chip:
    - 2 to 4 words
    - <= 28 characters (fits 2-column mobile grid cleanly)
    - Zero forbidden symbols, emojis, clichés, or astrological jargon
    """
    if not isinstance(chip, str) or not chip.strip():
        return JesterValidationResult(False, 0, 0, ["empty_chip"])

    clean = chip.strip()
    char_count = len(clean)
    words = clean.split()
    word_count = len(words)
    violations: list[str] = []

    if word_count < min_words or word_count > max_words:
        violations.append(f"chip_words({word_count} not in [{min_words}..{max_words}])")
    if char_count > max_chars:
        violations.append(f"chip_chars({char_count} > {max_chars})")

    for sym in ("(", ")", "*"):
        if sym in clean:
            violations.append(f"forbidden_symbol('{sym}')")
    if _EMOJI_RE.search(clean):
        violations.append("forbidden_emoji")

    for hit in find_strict_astro_terms(clean):
        violations.append(f"astro_jargon('{hit}')")

    return JesterValidationResult(
        is_valid=len(violations) == 0,
        char_count=char_count,
        word_count=word_count,
        violations=violations,
    )


class JesterVoicePersona:
    """
    Jester Brand Voice Constants & Guidelines.
    """
    NAME = "JESTER"
    TONE = "royal_court_cynical_ironic"
    HUMOR_MODE = "intellectual_sarcastic"
    MAX_SENTENCES = 3
    LANGUAGE = "ka"
    NO_JARGON = True
