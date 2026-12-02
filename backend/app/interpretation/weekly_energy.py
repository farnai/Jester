"""
Weekly Energy Interpretation & Synthesis Engine for JESTER V1.
Provides deterministic, multi-day planetary transit interpretations, structured 3-point guidance,
preview teasers, and server-side unlock access control.
"""
from dataclasses import dataclass
from datetime import date, datetime, timezone
import hashlib
import json
from pathlib import Path
from typing import Any
import uuid

from backend.app.astrology.transits import (
    ActiveWeeklyTransitSignal,
    SignificantPeriod,
    WeeklyTransitsResult,
    compute_weekly_transits,
)

# Server-side unlock price in stars (Pending Founder approval: unapproved price removed)
WEEKLY_ENERGY_STAR_COST: int | None = None

# Epistemic boundary notices
EPISTEMIC_ASTRONOMY_NOTICE_KA = (
    "პლანეტების ზუსტი ციური კოორდინატები, 7-დღიანი მოძრაობა, ასპექტები და პიკური მომენტები "
    "გამოთვლილია შვეიცარიული ეფემერიდების (Swiss Ephemeris) მაღალი სიზუსტის ძრავით."
)
EPISTEMIC_INTERPRETATION_NOTICE_KA = (
    "ტექსტური ინტერპრეტაცია, არქეტიპული აქცენტები და JESTER-ის კომენტარი წარმოადგენს "
    "ფსიქოლოგიური რეფლექსიის საავტორო მოდელს და არა დადასტურებულ სამომავლო წინასწარმეტყველებას."
)

TEMPORARY_WALLET_NOTICE_KA = (
    "ვარსკვლავების სისტემა დამტკიცების პროცესშია. კვირის სრული ენერგია მალე გაიხსნება ვარსკვლავებით."
)

_WEEKLY_CORPUS_PATH = Path(__file__).resolve().parent / "data" / "weekly_energy_corpus.json"
_WEEKLY_REQUIRED_FIELDS = (
    "label_ka",
    "quote_ka",
    "theme_ka",
    "reflection_ka",
    "focus_ka",
    "preview_teaser_ka",
)


def _load_weekly_variants() -> dict[str, list[dict[str, str]]]:
    with open(_WEEKLY_CORPUS_PATH, "r", encoding="utf-8") as fh:
        raw: dict[str, list[dict[str, str]]] = json.load(fh)
    return raw


WEEKLY_ARCHETYPES_VARIANTS: dict[str, list[dict[str, str]]] = _load_weekly_variants()

WEEKLY_ARCHETYPES_DATA: dict[str, dict[str, str]] = {
    arch_id: {field: variants[0][field] for field in _WEEKLY_REQUIRED_FIELDS}
    for arch_id, variants in WEEKLY_ARCHETYPES_VARIANTS.items()
    if variants
}

# Cache for calculated weekly transits:
# Key: f"{user_id}:{iso_year}:{iso_week}:{data_ver}:{user_tz}"
_WEEKLY_CACHE: dict[str, dict[str, Any]] = {}

# Session unlock set for unlocked state during current runtime/session:
# Key: f"{user_id}:{iso_year}:{iso_week}"
_UNLOCKED_SESSIONS: set[str] = set()


def get_weekly_energy_content(
    archetype_id: str,
    *,
    is_applying: bool | None = None,
    seed: str | None = None,
) -> dict[str, str]:
    """
    Returns the rich, deterministic Georgian weekly energy copy for a given archetype.
    Supports phase-aware selection (`applying_surge` vs `separating_audit`) or deterministic seed rotation.
    """
    clean_id = archetype_id.lower().strip()
    variants = WEEKLY_ARCHETYPES_VARIANTS.get(clean_id) or WEEKLY_ARCHETYPES_VARIANTS["neutral"]

    if is_applying is True:
        matched = next((v for v in variants if v.get("variant_key") == "applying_surge"), variants[0])
    elif is_applying is False:
        matched = next((v for v in variants if v.get("variant_key") == "separating_audit"), variants[-1])
    elif seed and len(variants) > 1:
        digest = int(hashlib.sha256(f"{seed}:{clean_id}".encode("utf-8")).hexdigest(), 16)
        matched = variants[digest % len(variants)]
    else:
        matched = variants[0]

    return {field: matched[field] for field in _WEEKLY_REQUIRED_FIELDS}


_PEAK_DAY_JESTER_COPY: dict[str, dict[str, str]] = {
    "confidence": {
        "hard": "ეგო ზღვარს გადადის და კამათის პროვოკაციას ითხოვს — თუ დღეს უხეშად გაიტან შენსას, ხვალ მარტო დარჩები გამარჯვების თასით.",
        "soft": "თავდაჯერება უშრომლად მუშაობს შენს სასარგებლოდ — გამოიყენე ეს დღე იმ თამამი ნაბიჯისთვის, რომელსაც კვირებია უვლი გვერდს.",
    },
    "clarity": {
        "hard": "ვარდისფერი სათვალე იმსხვრევა და მშრალი ფაქტები პირდაპირ სახეში გხვდება — დღეს თავის მოტყუება ყველაზე ძვირი სიამოვნებაა.",
        "soft": "გონება სკალპელივით ჭრის ქაოსს — ერთ საათში დაალაგებ იმას, რაზეც სხვა დღეებში მთელი კვირა ფუჭად წუწუნებდი.",
    },
    "vitality": {
        "hard": "ენერგია დუღს, მაგრამ მოთმინება ნულზეა — თუ ამ მუხტს საქმეში არ ჩადებ, გარშემომყოფებზე დაცლი და მერე გაგიკვირდება, რატომ გერიდებიან.",
        "soft": "ძალა და ტემპი იდეალურ ბალანსშია — დღეს შეგიძლია ყველაზე მძიმე, გადადებული საქმე ერთი ხელის მოსმით დახურო.",
    },
    "creativity": {
        "hard": "წარმოსახვა რეალობისგან გაქცევას გთავაზობს — სანამ ლამაზ ილუზიას ააშენებ, შეამოწმე, საძირკველი საერთოდ არსებობს თუ არა.",
        "soft": "არასტანდარტული იდეა დღეს ყველაზე მოკლე გზაა — რაც სხვებს უცნაურად ეჩვენებათ, ზუსტად ის მოგიტანს მოულოდნელ უპირატესობას.",
    },
    "communication": {
        "hard": "ენა გონებაზე სწრაფად მუშაობს და ირონია იარაღად იქცევა — სანამ ბასრ პასუხს გაგზავნი, დაფიქრდი, მოგება გინდა თუ საქმის გაფუჭება.",
        "soft": "სიტყვა ზუსტად მიზანში ხვდება — საუკეთესო დღეა იმ რთული საუბრისთვის, რომლის დაწყებაც აქამდე უხერხულად გეჩვენებოდა.",
    },
    "social": {
        "hard": "სხვების მოწონების წყურვილი საკუთარ საზღვრებს გათმობინებს — ნუ იტყვი თავაზიან თანხმობას იქ, სადაც გულში უკვე უარი გაქვს ნათქვამი.",
        "soft": "შარმი და სწორი კავშირები თავისით მუშაობს — დღეს ერთი უბრალო შეხვედრაც კი იმაზე მეტ კარს გაგიღებს, ვიდრე მთელი თვის შრომა.",
    },
    "introspection": {
        "hard": "ძველი ეჭვები და ჩუმი წყენები ზედაპირზე ამოდის — ნუ მოაწყობ შინაგან სასამართლოს, უბრალოდ გაუშვი ის, რაც დიდი ხანია დასრულდა.",
        "soft": "სიჩუმე დღეს ყველაზე გონიერი მრჩეველია — ერთი საათი გარე ხმაურის გარეშე იმაზე ზუსტ პასუხს მოგცემს, ვიდრე ათი სხვისი რჩევა.",
    },
    "curiosity": {
        "hard": "მოწყენილობა პროვოკაციას გიწყობს და ყველა გეგმის აყირავებას გთხოვს — ნუ დაანგრევ კარგ საქმეს მხოლოდ ახალი შეგრძნების გამო.",
        "soft": "მოულოდნელი გადახვევა დღეს შენს სასარგებლოდ თამაშობს — მიჰყევი ახალ იდეას იქამდე, სანამ რუტინამ ისევ დაგიბრუნა ძველი ჩარჩო.",
    },
    "discipline": {
        "hard": "წნეხი და ვალდებულებები ყელში გიჭერს — წუწუნი დროს გაკარგვინებს, ცივი თანმიმდევრულობა კი ამ დღეს შენს სასარგებლოდ შემოატრიალებს.",
        "soft": "რკინის მოთმინება და სიზუსტე დღეს საოცარ შედეგს დებს — ჩაყარე საძირკველი იმ საქმისთვის, რომელიც მომავალ თვეებში იმუშავებს.",
    },
    "receptivity": {
        "hard": "სხვების დარდსა და ნერვიულობას ღრუბელივით ისრუტავ — თუ საზღვარს ახლავე არ დააყენებ, საღამოს სხვისი ცუდი განწყობით დაიძინებ.",
        "soft": "ინტუიცია სიტყვებზე ადრე კითხულობს ადამიანებს — ენდე პირველ შეგრძნებას, ოღონდ სხვის გადარჩენას საკუთარი სიმშვიდე არ შესწირო.",
    },
    "restlessness": {
        "hard": "ნერვული დაძაბულობა პიკზეა და ცხელ გულზე ხიდების დაწვის რისკი მაღალია — დღეს მწვავე გადაწყვეტილება მხოლოდ ძვირი სანანებელი გახდება.",
        "soft": "მოუთმენელი ენერგია გარღვევის შანსს გაძლევს — მიაბი ეგ ადრენალინი ერთ კონკრეტულ საქმეს და უაზრო ჩხუბს გვერდი აუარე.",
    },
    "focus": {
        "hard": "ათი წვრილმანი საქმე ერთდროულად გეპატიჟება და მთავარს გაცდენს — თუ დღეს უარის თქმას ვერ ისწავლი, საღამოს ხელცარიელი დარჩები.",
        "soft": "ყურადღება ლაზერივით იკრიბება — დახურე ყველა ზედმეტი ტაბი და დაამთავრე ერთი მთავარი საქმე, რომელსაც აქამდე გაურბოდი.",
    },
    "neutral": {
        "hard": "გარედან არავინ გაწვება, მაგრამ საკუთარი მოუსვენრობა მაინც დრამას ეძებს — დააკვირდი, ხომ არ იგონებ პრობლემას მოწყენილობისგან.",
        "soft": "მშვიდი და სუფთა ფონია — იდეალური დღეა საკუთარი წესებით წინსვლისთვის, სხვების ხმაურისა და ზედმეტი აურზაურის გარეშე.",
    },
}


def get_weekly_peak_description_ka(archetype_id: str, aspect_type: str) -> str:
    """Return a concise, jargon-free Jester-voiced description for a weekly peak day."""
    clean_id = (archetype_id or "neutral").lower().strip()
    bucket = _PEAK_DAY_JESTER_COPY.get(clean_id) or _PEAK_DAY_JESTER_COPY["neutral"]
    polarity = "hard" if (aspect_type or "").lower() in ("square", "opposition") else "soft"
    return bucket[polarity]


def is_weekly_energy_unlocked(user_id: uuid.UUID | str, iso_year: int, iso_week: int) -> bool:
    """
    Checks if this user has unlocked this ISO calendar week.
    """
    key = f"{str(user_id)}:{iso_year}:{iso_week}"
    return key in _UNLOCKED_SESSIONS


def record_weekly_energy_unlock(user_id: uuid.UUID | str, iso_year: int, iso_week: int) -> None:
    """
    Marks this user's ISO calendar week as unlocked.
    """
    key = f"{str(user_id)}:{iso_year}:{iso_week}"
    _UNLOCKED_SESSIONS.add(key)
