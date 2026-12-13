"""Multi-factor deterministic discovery copy composer (zero LLM calls, zero extra SQL)."""

from __future__ import annotations

import hashlib
from typing import Any, Sequence

from backend.app.interpretation.models import ResolvedInterpretation

ZODIAC_SIGNS = (
    "aries",
    "taurus",
    "gemini",
    "cancer",
    "leo",
    "virgo",
    "libra",
    "scorpio",
    "sagittarius",
    "capricorn",
    "aquarius",
    "pisces",
)

# 12 signs x 4 crisp third-person JESTER leads (primary social vibe)
_PRIMARY_LEADS: dict[str, tuple[str, ...]] = {
    "aries": (
        "ოთახში უშუალო სისწრაფით შემოდის და ზედმეტ შესავალს ვერ იტანს.",
        "ყალბ თავაზიანობას წამში სცდება და საუბარი პირდაპირ საქმეზე გადაჰყავს.",
        "აზარტით სავსე ტემპი აქვს და მოსაწყენ პაუზებს იოლად არ გაპატიებს.",
        "პირველივე წუთებიდან იგრძნობა, რომ ნახევარი გულით თამაში მისი სტილი არაა.",
    ),
    "taurus": (
        "მშვიდი და დამაჯერებელი აურა მოაქვს — თითქოს არსად ეჩქარება.",
        "ხარისხს წამში გრძნობს და უშინაარსო ხმაურს ახლოს არ იკარებს.",
        "ერთი შეხედვით რბილი ჩანს, მაგრამ მისი სიმშვიდის მიღმა მყარი საყრდენი დგას.",
        "დაკვირვებული ტემპი აქვს: ჯერ აკვირდება, რამდენად ღირს შენზე დროის დახარჯვა.",
    ),
    "gemini": (
        "ცოცხალი გონება და სწრაფი იუმორი აქვს — მის გვერდით სიჩუმე იშვიათად ჩერდება.",
        "ერთ წინადადებაში სამ მოულოდნელ აზრს დააკავშირებს და ინტრიგას დაგიტოვებს.",
        "მუდმივ მოძრაობაშია და მოსაწყენ შაბლონებს სხარტი ირონიით შლის.",
        "ადვილად იწყებს დიალოგს, თუმცა მის ყურადღებას მხოლოდ გონებამახვილობით დაიჭერ.",
    ),
    "cancer": (
        "პირველივე შეხვედრაზე სითბოს გრძნობ, მაგრამ ზუსტ საზღვრებსაც უთქმელად ხაზავს.",
        "ინტუიციურად იჭერს განწყობას და სხვის ყალბ ტონს ერთ ფრაზაში ხვდება.",
        "რბილი მანერა აქვს, თუმცა ნდობას მხოლოდ მაშინ გასცემს, როცა გულწრფელობას ხედავს.",
        "ახლო წრეს ფრთხილად ირჩევს და ზედაპირულ ლაქლაქს მყუდრო სიჩუმე ურჩევნია.",
    ),
    "leo": (
        "ყურადღებას ზედმეტი ძალისხმევის გარეშე იპყრობს და საკუთარი ღირსების ფასიც კარგად იცის.",
        "გულუხვი და თბილია, თუმცა უინტერესო ფონად ყოფნას არავის დასთანხმდება.",
        "თუ სიმპათია გაუჩნდა, ამას პირდაპირ და ღიად აჩვენებს — თამაშები არ სჭირდება.",
        "შეუძლია ჩვეულებრივი შეხვედრა პატარა სცენად აქციოს, ოღონდ გულწრფელობას ითხოვს.",
    ),
    "virgo": (
        "წვრილმანებსაც კი ისე ამჩნევს, თითქოს ხალხს დეტალების მიხედვით კითხულობდეს.",
        "მოწესრიგებული და გონებადალაგებული ჩანს, ქაოსს კი ირონიული ღიმილით ხვდება.",
        "სიტყვებს ზუსტად არჩევს და უაზრო პათოსს მშვიდი სკეპტიციზმით პასუხობს.",
        "ჯერ სანდოობას ამოწმებს და მხოლოდ მერე ხსნის თავის იუმორის გრძნობას.",
    ),
    "libra": (
        "ელეგანტური დისტანცია და ზომიერების გრძნობა მისი მთავარი სავიზიტო ბარათია.",
        "დახვეწილი ტაქტით საუბრობს, მაგრამ გადამწყვეტ მომენტში პრინციპს არ თმობს.",
        "უკონფლიქტო და სასიამოვნო ჩანს, სანამ უსამართლობაზე თვალს არ დაახუჭინებ.",
        "ესთეტიკასა და ტონს განსაკუთრებით აფასებს — უხეში სვლები მასთან არ მუშაობს.",
    ),
    "scorpio": (
        "მშვიდი გამომეტყველების უკან ისეთი მზერა იმალება, ყალბ ნიღბებს წამში რომ კითხულობს.",
        "ბევრს არ ლაპარაკობს, მაგრამ ერთი კითხვით შეუძლია ზუსტად მთავარ ნერვს შეეხოს.",
        "ზედაპირული ნაცნობობა მალე ბეზრდება — ან სიღრმე, ან საერთოდ არაფერი.",
        "ინტრიგას უსიტყვოდ ტოვებს: რაც უფრო თავშეკავებულია, მით მეტი ცეცხლი აქვს შიგნით.",
    ),
    "sagittarius": (
        "თავისუფლების სიყვარული პირველივე ფრაზაში ჩანს — ჩარჩოებში მისი ჩასმა შეუძლებელია.",
        "სერიოზულ თემასაც კი მსუბუქი ირონიით უყურებს და დოგმებს ადვილად არღვევს.",
        "გულწრფელობა უყვარს და პირდაპირ გეტყვის იმას, რაზეც სხვები ზრდილობიანად ჩუმდებიან.",
        "მუდმივად ახალ ჰორიზონტს ეძებს — მოსაწყენ რუტინას დიდხანს ვერ უძლებს.",
    ),
    "capricorn": (
        "თავდაჭერილი და მშვიდი ჩანს, მაგრამ სწორედ ამ სიმშვიდეში იკითხება ძლიერი ხასიათი.",
        "ფუჭ დაპირებებს სერიოზულად არ უსმენს — მისთვის მხოლოდ რეალური საქმე ფასობს.",
        "თავიდან ცოტა დისტანციურია, სამაგიეროდ ნათქვამი ყოველი სიტყვა ზუსტი და მყარია.",
        "ირონიული იუმორი მაშინ იხსნება, როცა ხვდება, რომ სერიოზულ ნიღაბს იქითაც ხედავ.",
    ),
    "aquarius": (
        "მეგობრულია, მაგრამ უხილავ დისტანციას ინარჩუნებს — თითქოს თამაშს გვერდიდან აკვირდებოდეს.",
        "სხვისი მოწონებისთვის როლს არ მოირგებს — უჩვეულო და ცოცხალი აზრები იზიდავს.",
        "გრილი გონება და არასტანდარტული ხედვა აქვს, შაბლონურ კითხვებზე კი ეცინება.",
        "თავისუფალი სივრცე მისთვის წმინდაა: რაც ნაკლებ ჩარჩოს დაუდებ, მით უფრო გაგეხსნება.",
    ),
    "pisces": (
        "მშვიდი იუმორი და ღრმა დაკვირვება აქვს — გარემოს სიტყვებზე ადრე გრძნობს.",
        "რბილი ჩანს, მაგრამ საჭირო დროს ზუსტად იცის, საით მოუხვიოს და რა თქვას.",
        "ფანტაზიაც მდიდარი აქვს და ინტუიციაც, ამიტომ მისი მოტყუება ტყუილი წვალებაა.",
        "ხმაურიან თვითპრეზენტაციას ნამდვილ ემოციას და უთქმელ გაგებას არჩევს.",
    ),
}

# 12 signs x 2 contrasting inner-core twists (secondary signal: moon or sun)
_SECONDARY_TWISTS: dict[str, tuple[str, ...]] = {
    "aries": (
        "შიგნიდან კი მოუთმენელი ნაპერწკალი აქვს, რომელიც სწრაფ ნაბიჯს ითხოვს.",
        "ახლოდან კი ბევრად მეტი პირდაპირობა და სითამამე უდევს, ვიდრე თავიდან ჩანს.",
    ),
    "taurus": (
        "თუმცა შიგნით ღრმა ერთგულება და მყარი, აუჩქარებელი ტემპი აქვს.",
        "უფრო ახლოდან კი სიმშვიდესთან ერთად საოცარ სიჯიუტესაც აღმოაჩენ.",
    ),
    "gemini": (
        "შიგნიდან კი მუდმივად სიტყვების, იდეებისა და ცოცხალი დებატის შიმშილი აქვს.",
        "დახურულ წრეში კი ერთბაშად უამრავ ისტორიასა და ხუმრობას ჰყვება.",
    ),
    "cancer": (
        "შიგნიდან კი ყველაფერს ბევრად უფრო ღრმად და გულთან ახლოს განიცდის.",
        "ახლო ადამიანებთან კი გამორჩეულ ზრუნვასა და თბილ ერთგულებას აჩენს.",
    ),
    "leo": (
        "შიგნიდან კი დიდი გული აქვს და ერთნაირად უყვარს სითბოს გაცემაც და მიღებაც.",
        "უფრო ახლოდან კი სიამაყის მიღმა გულწრფელი და მხიარული ხასიათი დგას.",
    ),
    "virgo": (
        "შიგნიდან კი სუფთა ანალიტიკური გონება მუდმივად აზრებს აწესრიგებს.",
        "ახლოდან კი მისი მზრუნველობა კონკრეტულ ქცევებში უფრო ჩანს, ვიდრე ხმამაღალ სიტყვებში.",
    ),
    "libra": (
        "შიგნიდან კი ჰარმონიასთან ერთად ზუსტი ინტელექტუალური გემოვნება ამოძრავებს.",
        "ახლო ურთიერთობაში კი თანასწორობა და ლამაზი დიალოგი მისთვის გადამწყვეტია.",
    ),
    "scorpio": (
        "შიგნიდან კი ძლიერი ემოციური სიმძაფრე აქვს, რომელსაც უცხო თვალს უმალავს.",
        "თუმცა თუ ნდობა დაიმსახურე, მისნაირ ერთგულ მოკავშირეს იშვიათად შეხვდები.",
    ),
    "sagittarius": (
        "შიგნიდან კი მუდმივი ცნობისმოყვარეობა და იუმორის გრძნობა არ ასვენებს.",
        "ახლოდან კი ყველაზე რთულ ამბებსაც მოულოდნელი ოპტიმიზმით უბრუნებს სიმსუბუქეს.",
    ),
    "capricorn": (
        "შიგნიდან კი სიცივის მიღმა იშვიათი სიმყარე და მშვიდი საიმედოობა იმალება.",
        "უფრო ახლოდან კი ჩუმი, სხარტი იუმორი და მიზანდასახულობა ერთად იხსნება.",
    ),
    "aquarius": (
        "შიგნიდან კი სულ რაღაც ახალ იდეას ატრიალებს და ჩარჩოებს გაურბის.",
        "ახლოდან კი მეგობრული გულწრფელობა და მოულოდნელი სითბო აქვს.",
    ),
    "pisces": (
        "შიგნიდან კი ნიუანსებს სიტყვების გარეშე კითხულობს და ემოციას ფრთხილად უვლის.",
        "ახლო წრეში კი წარმოსახვა და ნაზი იუმორი ერთად იშლება.",
    ),
}

# Element fallback twists when primary == secondary or moon/ascendant missing
_ELEMENT_TWISTS: dict[str, tuple[str, ...]] = {
    "fire": (
        "ტემპს არ აგდებს და უფერულ კომპრომისებს მკაფიო პოზიცია ურჩევნია.",
        "თუ ინტერესი გაჩნდა, არ დაგიმალავს — პირდაპირ გადმოვა საქმეზე.",
    ),
    "earth": (
        "ზედმეტი დრამა არ უყვარს: სიტყვებზე მეტად რეალურ საქციელს აკვირდება.",
        "მისი ნდობა ნელა ყალიბდება, მაგრამ თუ მოიპოვე, ადვილად არ ქრება.",
    ),
    "air": (
        "მთავარი კოზირი საუბარია: სწორი თემით ნებისმიერ ყინულს წამში გაადნობ.",
        "ცოცხალი აზრი და იუმორი მისთვის ბევრად მეტს ნიშნავს, ვიდრე პათოსი.",
    ),
    "water": (
        "ნათქვამზე მეტად ტონსა და ქვეტექსტს უსმენს — სიყალბე მასთან არ გადის.",
        "ემოციურ სიღრმეს ფრთხილად ფარავს, სანამ ნამდვილ ინტერესს არ იგრძნობს.",
    ),
}

# Bridges mentioning verified shared interest name (avoiding duplicates on page)
_SHARED_INTEREST_BRIDGES: tuple[str, ...] = (
    "თანაც „{name}“ ორივეს გაერთიანებთ — პირველი თემა უკვე მაგიდაზეა.",
    "„{name}“ უკვე საერთო გაქვთ, ასე რომ პირველი ყავაც არ დაიწყება სიჩუმით.",
    "თანაც „{name}“ ორივეს გიზიდავთ — კარგი საბაბია უხერხული შესავლის გამოსატოვებლად.",
    "საერთო „{name}“ კი უკვე საკმარისი ნაპერწკალია, რომ სტანდარტულ მოკითხვას ასცდეთ.",
)

# Subtle real-interest closers when no shared interest exists & secondary twist fallback needed
_SOLO_INTEREST_CLOSERS: tuple[str, ...] = (
    "ხოლო „{name}“ კარგი მინიშნებაა, საიდან ღირს საუბრის დაწყება.",
    "თუ ყინულის გალღობა გინდა, „{name}“ სწორი პირველი კარია.",
    "„{name}“ კი აშკარად ის თემაა, რომელზეც თვალი გაუბრწყინდება.",
)


def _deterministic_index(seed: str, salt: str, modulo: int) -> int:
    if modulo <= 1:
        return 0
    digest = hashlib.sha256(f"{seed}:{salt}".encode("utf-8")).hexdigest()
    return int(digest, 16) % modulo


def _pick_unique(
    options: Sequence[str],
    seed: str,
    salt: str,
    key_prefix: str,
    used_keys: set[str],
) -> tuple[str, str]:
    """Select an option deterministically, skipping already-used keys on the page when possible."""
    count = len(options)
    start = _deterministic_index(seed, salt, count)
    for offset in range(count):
        idx = (start + offset) % count
        candidate_key = f"{key_prefix}:{idx}"
        if candidate_key not in used_keys:
            return options[idx], candidate_key
    fallback_key = f"{key_prefix}:{start}"
    return options[start], fallback_key


def _extract_interest_name(item: Any) -> str:
    if isinstance(item, dict):
        return str(item.get("name") or "").strip()
    return str(getattr(item, "name", "") or "").strip()


def _extract_interest_id(item: Any) -> str:
    if isinstance(item, dict):
        return str(item.get("id") or "")
    return str(getattr(item, "id", "") or "")


def build_discovery_hook(
    *,
    uid: str,
    sun_sign: str | None,
    moon_sign: str | None,
    ascendant_sign: str | None,
    element_primary: str | None = None,
    interests: Sequence[Any] = (),
    common_interest_ids: Sequence[Any] = (),
    used_lead_keys: set[str] | None = None,
    used_twist_keys: set[str] | None = None,
    used_texts: set[str] | None = None,
) -> dict[str, Any] | None:
    """
    Compose a unique, multi-factor JESTER hook using real safe astrology + interests.

    Returns None when neither ascendant_sign nor sun_sign exists, preserving the privacy/compute
    invariant (never fabricates astrology when astro_safe_profile has not been computed).
    """
    asc = (ascendant_sign or "").strip().lower() or None
    sun = (sun_sign or "").strip().lower() or None
    moon = (moon_sign or "").strip().lower() or None
    element = (element_primary or "").strip().lower() or None

    primary_sign = asc or sun
    if not primary_sign or primary_sign not in _PRIMARY_LEADS:
        return None

    lead_pool = _PRIMARY_LEADS[primary_sign]
    leads_used = used_lead_keys if used_lead_keys is not None else set()
    twists_used = used_twist_keys if used_twist_keys is not None else set()
    texts_used = used_texts if used_texts is not None else set()

    # Determine secondary sign for psychological contrast
    secondary_sign: str | None = None
    if moon and moon != primary_sign and moon in _SECONDARY_TWISTS:
        secondary_sign = moon
    elif sun and sun != primary_sign and sun in _SECONDARY_TWISTS:
        secondary_sign = sun

    common_set = {str(cid) for cid in common_interest_ids}
    shared_interests = [
        _extract_interest_name(item)
        for item in interests
        if _extract_interest_id(item) in common_set and _extract_interest_name(item)
    ]
    all_interest_names = [_extract_interest_name(item) for item in interests if _extract_interest_name(item)]

    # 1. Pick non-repeating primary lead
    lead_text, lead_key = _pick_unique(
        lead_pool,
        seed=uid,
        salt="lead",
        key_prefix=f"lead:{primary_sign}",
        used_keys=leads_used,
    )

    # 2. Pick secondary layer: shared interest bridge, secondary sign twist, solo interest, or element twist
    second_clause = ""
    second_key = ""
    if shared_interests:
        chosen_interest = shared_interests[_deterministic_index(uid, "shared-interest", len(shared_interests))]
        template, second_key = _pick_unique(
            _SHARED_INTEREST_BRIDGES,
            seed=uid,
            salt="shared-bridge",
            key_prefix="bridge",
            used_keys=twists_used,
        )
        second_clause = template.format(name=chosen_interest)
    elif secondary_sign:
        second_clause, second_key = _pick_unique(
            _SECONDARY_TWISTS[secondary_sign],
            seed=uid,
            salt="twist",
            key_prefix=f"twist:{secondary_sign}",
            used_keys=twists_used,
        )
    elif all_interest_names:
        chosen_interest = all_interest_names[_deterministic_index(uid, "solo-interest", len(all_interest_names))]
        template, second_key = _pick_unique(
            _SOLO_INTEREST_CLOSERS,
            seed=uid,
            salt="solo-closer",
            key_prefix="solo",
            used_keys=twists_used,
        )
        second_clause = template.format(name=chosen_interest)
    elif element and element in _ELEMENT_TWISTS:
        second_clause, second_key = _pick_unique(
            _ELEMENT_TWISTS[element],
            seed=uid,
            salt="elem",
            key_prefix=f"elem:{element}",
            used_keys=twists_used,
        )

    combined = f"{lead_text} {second_clause}".strip() if second_clause else lead_text

    # Guarantee zero exact text collisions within the same discovery page when any variation exists
    if combined in texts_used:
        for lead_idx, alt_lead in enumerate(lead_pool):
            alt_text = f"{alt_lead} {second_clause}".strip() if second_clause else alt_lead
            if alt_text not in texts_used:
                lead_text = alt_lead
                lead_key = f"lead:{primary_sign}:{lead_idx}"
                combined = alt_text
                break

    if combined in texts_used and secondary_sign:
        for t_idx, alt_twist in enumerate(_SECONDARY_TWISTS[secondary_sign]):
            alt_text = f"{lead_text} {alt_twist}".strip()
            if alt_text not in texts_used:
                second_key = f"twist:{secondary_sign}:{t_idx}"
                combined = alt_text
                break

    leads_used.add(lead_key)
    if second_key:
        twists_used.add(second_key)
    texts_used.add(combined)

    resolved = ResolvedInterpretation(
        id=f"discovery.person.presence.{primary_sign}.v2",
        text=combined,
        content_status="approved",
        language="ka",
        content_asset_id=f"{lead_key}+{second_key or 'base'}",
        context="discovery",
        locale="ka",
        tone="jester",
        persona="jester",
        source="deterministic_multi_signal",
        depth="micro",
    )
    return resolved.model_dump()
