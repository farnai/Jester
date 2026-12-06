"""
FastAPI Router exposing Interpretation Contract and Content Architecture V2 endpoints.
Supports multi-asset authoring, status transitions, inventory inspection, and deterministic resolution.
"""
import uuid
from datetime import date, datetime, timezone
from typing import Any, Literal
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field
import psycopg

from backend.app.astrology.natal import recalculate_user_astrology
from backend.app.astrology.transits import compute_daily_transits, compute_weekly_transits, get_daily_guidance
from backend.app.config import get_settings
from backend.app.interpretation.weekly_energy import (
    EPISTEMIC_ASTRONOMY_NOTICE_KA,
    EPISTEMIC_INTERPRETATION_NOTICE_KA,
    TEMPORARY_WALLET_NOTICE_KA,
    WEEKLY_ENERGY_STAR_COST,
    get_weekly_energy_content,
    get_weekly_peak_description_ka,
    is_weekly_energy_unlocked,
    record_weekly_energy_unlock,
    _WEEKLY_CACHE,
)
from backend.app.auth.dependencies import get_current_user, get_optional_user, require_adult_user, require_copywriter_or_admin
from backend.app.auth.models import AuthenticatedUser
from backend.app.compatibility.engine import CompatibilityEngine, fetch_user_intent_slugs
from backend.app.compatibility.synastry_v2 import build_context_lenses
from backend.app.core.canonical import canonical_pair, canonical_pair_seed
from backend.app.core.database import get_db, db_manager
from backend.app.core.errors import ForbiddenException, JesterAPIException, PrivacySafeNotFoundException
from backend.app.interpretation.engine import interpretation_engine
from backend.app.interpretation.library import content_library
from backend.app.interpretation.personal_catalog import get_personal_catalog
from backend.app.wallet.service import has_entitlement, spend_stars_and_entitle, PRICING_CONFIG
from backend.app.interpretation.models import (
    ContentAsset,
    ContentAssetCreatePayload,
    ContentAssetUpdatePayload,
    ContentInventoryItem,
    ContentRecord,
    ContentStatus,
    ContentUpdatePayload,
    InterpretationContract,
    ResolvedInterpretation,
)

router = APIRouter(prefix="", tags=["interpretations"])


# =============================================================================
# Interpretation Contract Endpoints
# =============================================================================
@router.get("/interpretations", response_model=list[dict[str, Any]])
async def list_interpretations(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """
    Lists all registered interpretation contracts with summary asset counts
    and legacy approval states.
    """
    inventory = content_library.get_inventory()
    inv_map = {item.interpretation_id: item for item in inventory}

    results: list[dict[str, Any]] = []
    for rec in content_library.list_records():
        inv = inv_map.get(rec.interpretation_id)
        results.append({
            "interpretation_id": rec.interpretation_id,
            "meaning": rec.meaning,
            "draft": rec.draft.model_dump(),
            "final": rec.final.model_dump(),
            "asset_summary": {
                "total_assets": inv.total_assets if inv else 0,
                "approved_assets": inv.approved_assets if inv else 0,
                "available_locales": inv.available_locales if inv else ["ka"],
                "available_tones": inv.available_tones if inv else ["witty"],
            },
        })
    return results




# =============================================================================
# Content Asset Management Endpoints (V2)
# =============================================================================
@router.get("/interpretations/{interpretation_id}/assets", response_model=list[dict[str, Any]])
async def list_interpretation_assets(
    interpretation_id: str,
    locale: str | None = None,
    context: str | None = None,
    tone: str | None = None,
    status_filter: ContentStatus | None = Query(default=None, alias="status"),
    include_archived: bool = False,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """
    Lists content assets for an interpretation contract.
    Non-admin users see public asset fields; copywriters/admins see editorial metadata.
    """
    contract = interpretation_engine.get_contract(interpretation_id)
    if not contract:
        raise PrivacySafeNotFoundException(f"Interpretation contract '{interpretation_id}' not found")

    assets = content_library.list_assets(
        interpretation_id=interpretation_id,
        locale=locale,
        context=context,
        tone=tone,
        status=status_filter,
        include_archived=include_archived,
    )

    is_copywriter = current_user.role in ("copywriter", "admin", "service_role") or (
        current_user.app_metadata.get("role") in ("copywriter", "admin", "service_role")
    )

    clean_results: list[dict[str, Any]] = []
    for a in assets:
        dump = a.model_dump()
        if not is_copywriter:
            # Hide internal editorial metadata from normal consumers
            dump.pop("internal_notes", None)
            dump.pop("author", None)
            dump.pop("experiment_id", None)
            dump.pop("weight", None)
        clean_results.append(dump)

    return clean_results


@router.post(
    "/interpretations/{interpretation_id}/assets",
    response_model=ContentAsset,
    status_code=status.HTTP_201_CREATED,
)
async def create_interpretation_asset(
    interpretation_id: str,
    payload: ContentAssetCreatePayload,
    current_user: AuthenticatedUser = Depends(require_copywriter_or_admin),
) -> ContentAsset:
    """
    Creates a new ContentAsset for an interpretation contract.
    Protected to copywriters and administrators.
    """
    contract = interpretation_engine.get_contract(interpretation_id)
    if not contract:
        raise PrivacySafeNotFoundException(f"Interpretation contract '{interpretation_id}' not found")

    author = payload.author or current_user.email or "copywriter"
    return content_library.create_asset(
        interpretation_id=interpretation_id,
        payload=payload,
        author=author,
    )


@router.get("/content/assets/{asset_id}", response_model=dict[str, Any])
async def get_content_asset(
    asset_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    """Retrieves a single ContentAsset by its stable asset ID."""
    asset = content_library.get_asset(asset_id)
    if not asset:
        raise PrivacySafeNotFoundException(f"Content asset '{asset_id}' not found")

    dump = asset.model_dump()
    is_copywriter = current_user.role in ("copywriter", "admin", "service_role") or (
        current_user.app_metadata.get("role") in ("copywriter", "admin", "service_role")
    )
    if not is_copywriter:
        dump.pop("internal_notes", None)
        dump.pop("author", None)

    return dump


@router.patch("/content/assets/{asset_id}", response_model=ContentAsset)
async def update_content_asset(
    asset_id: str,
    payload: ContentAssetUpdatePayload,
    current_user: AuthenticatedUser = Depends(require_copywriter_or_admin),
) -> ContentAsset:
    """
    Updates text, status, tone, priority, or tags of a content asset.
    Protected to copywriters and administrators.
    """
    try:
        author = current_user.email or "copywriter"
        return content_library.update_asset(asset_id, payload, author=author)
    except KeyError:
        raise PrivacySafeNotFoundException(f"Content asset '{asset_id}' not found")


@router.post("/content/assets/{asset_id}/approve", response_model=ContentAsset)
async def approve_content_asset(
    asset_id: str,
    current_user: AuthenticatedUser = Depends(require_copywriter_or_admin),
) -> ContentAsset:
    """
    Marks a content asset as approved by copywriter.
    Protected to copywriters and administrators.
    """
    try:
        author = current_user.email or "copywriter"
        return content_library.approve_asset(asset_id, author=author)
    except KeyError:
        raise PrivacySafeNotFoundException(f"Content asset '{asset_id}' not found")


@router.post("/content/assets/{asset_id}/archive", response_model=ContentAsset)
async def archive_content_asset(
    asset_id: str,
    current_user: AuthenticatedUser = Depends(require_copywriter_or_admin),
) -> ContentAsset:
    """
    Archives a content asset, permanently excluding it from user resolution.
    Protected to copywriters and administrators.
    """
    archived = content_library.archive_asset(asset_id)
    if not archived:
        raise PrivacySafeNotFoundException(f"Content asset '{asset_id}' not found")
    return archived


@router.get("/content/inventory", response_model=list[ContentInventoryItem])
async def get_content_inventory(
    current_user: AuthenticatedUser = Depends(require_copywriter_or_admin),
) -> list[ContentInventoryItem]:
    """
    Returns a complete machine-readable inventory matrix across all contracts
    for editorial and copywriter auditing.
    """
    return content_library.get_inventory()


class NatalResolveRequest(BaseModel):
    sun_sign: str
    moon_sign: str | None = None
    ascendant_sign: str | None = None
    mercury_sign: str | None = None
    venus_sign: str | None = None
    mars_sign: str | None = None
    element_primary: str | None = None
    modality_primary: str | None = None
    locale: str = "ka"
    tone: str | None = None
    depth: str | None = None
    angle: str | None = None


class ComparePreviewRequest(BaseModel):
    target_user_id: uuid.UUID
    source_user_id: uuid.UUID | None = None
    locale: str = "ka"
    tone: str | None = None
    scoring_version: Literal["v1", "v2"] = "v1"


DAILY_ENERGY_ARCHETYPES = [
    {"id": "confidence", "label_ka": "თავდაჯერება და მოქმედება", "transit": "sun_mars_transit"},
    {"id": "clarity", "label_ka": "სტრატეგიული სიცხადე", "transit": "mercury_saturn_transit"},
    {"id": "vitality", "label_ka": "ენერგიის მოზღვავება", "transit": "mars_jupiter_transit"},
    {"id": "creativity", "label_ka": "შემოქმედებითი ძიება", "transit": "venus_neptune_transit"},
    {"id": "communication", "label_ka": "პირდაპირი კომუნიკაცია", "transit": "mercury_transit"},
    {"id": "social", "label_ka": "სოციალური მაგნეტიზმი", "transit": "sun_venus_transit"},
    {"id": "introspection", "label_ka": "შინაგანი გადატვირთვა", "transit": "sun_pluto_transit"},
    {"id": "curiosity", "label_ka": "სპონტანური ცნობისმოყვარეობა", "transit": "mercury_uranus_transit"},
    {"id": "discipline", "label_ka": "მყარი დისციპლინა", "transit": "sun_saturn_transit"},
    {"id": "receptivity", "label_ka": "ემოციური პაუზა", "transit": "moon_transit_soft"},
    {"id": "restlessness", "label_ka": "იმპულსური მუხტი", "transit": "mars_uranus_transit"},
    {"id": "focus", "label_ka": "გაფანტული ფოკუსი", "transit": "jupiter_mercury_transit"},
    {"id": "neutral", "label_ka": "სტაბილური ფონი", "transit": "none"},
]

DAILY_ENERGY_EXPLANATIONS_KA: dict[str, str] = {
    "confidence": "დღევანდელი ფონი ამბიციასა და სწრაფ გადაწყვეტილებებს აძლიერებს — მთავარია, თავდაჯერებულობა ბრმა სიჯიუტეში არ გადაგეზარდოს და სხვებსაც დაუტოვო საარსებო სივრცე.",
    "clarity": "ემოციური ნისლი იწმინდება და წინ ცივი ანგარიში გამოდის — საუკეთესო მომენტია გადადებული ვალდებულებებისა და პირობების ზედმეტი ლირიკის გარეშე მოსაწესრიგებლად.",
    "vitality": "ფიზიკური და გონებრივი ტონუსი ჩვეულზე მაღალია — მიაბი ეს ენერგია ერთ რთულ შედეგს, თორემ საღამომდე ათ სხვადასხვა ხმაურიან წვრილმანში გაგეფანტება.",
    "creativity": "სტანდარტული შაბლონები დღეს აღარ მუშაობს — გაბედე ჩარჩოდან გასვლა, ოღონდ შემოქმედებით თავისუფლებას ჩვეულებრივი უპასუხისმგებლობის გასამართლებლად ნუ გამოიყენებ.",
    "communication": "სიტყვას დღეს ორმაგი სიმწვავე აქვს — პირდაპირი საუბარი გაჭიანურებულ გაუგებრობას წამში გაჭრის, თუ მოსმენას კამათის მოგებას არ ანაცვალებ.",
    "social": "ადამიანებთან კონტაქტი დღეს უჩვეულოდ მარტივად ეწყობა — გამოიყენე ეს მომხიბვლელობა რეალური კავშირებისთვის და არა ყველასთვის თავის მოსაწონებლად.",
    "introspection": "ზედაპირული სოციალური თამაშების რესურსი ამოწურულია — შეამცირე ხმაური, ჩამოიშორე ფუჭი კონტაქტები და გულწრფელად გადახედე საკუთარ მოტივებს.",
    "curiosity": "გონება სიახლეებსა და სწრაფ გადახვევებს ითხოვს — მოსინჯე ახალი მიდგომა, ოღონდ მოწყენილობის პირველივე წუთზე ძველ საქმეებს ნუ გადაყრი.",
    "discipline": "დღეს მხოლოდ ცივი თანმიმდევრულობა და შესრულებული სამუშაო ფასობს — მოიხსენი წამებულის მანტია, გადაანაწილე ტვირთი და მიიყვანე დაწყებული ბოლომდე.",
    "receptivity": "გარემოს განწყობების მიმართ მგრძნობელობა გამძაფრებულია — ნუ იქცევი სხვისი დრამების შემგროვებლად, დროულად გაავლე პირადი საზღვარი და დაწიე ტემპი.",
    "restlessness": "შინაგანი მოუსვენრობა სწრაფ გამოსავალს ეძებს — მიეცი ადრენალინს ფიზიკური ან სამუშაო გასაქანი, სანამ ნაჩქარევი რეაქციით ზედმეტ კონფლიქტს შექმნი.",
    "focus": "ყურადღების გაფანტვის რისკი პიკზეა — ჩააქრე ხმაურიანი შეტყობინებები, შეკვეცე სია ერთ მთავარ ამოცანამდე და ნუ აურევ ფორიაქს პროდუქტიულობაში.",
    "neutral": "გარედან არანაირი დამატებითი წნეხი არ მოქმედებს — შეწყვიტე საგანგებო ნიშნების ლოდინი და მშვიდი თანმიმდევრულობით მიხედე მიმდინარე საქმეებს.",
}

DEFAULT_DEMO_USER_ID = uuid.UUID("26098ac8-f8f0-4cd3-9bbb-78dc8467ba07")
compatibility_engine_instance = CompatibilityEngine()


SIGN_TO_DAILY_ENERGY: dict[str, str] = {
    "Aries": "confidence",        # sun_mars_transit: თავდაჯერება და მოქმედება
    "Taurus": "discipline",       # sun_saturn_transit: მყარი დისციპლინა
    "Gemini": "communication",    # mercury_transit: პირდაპირი კომუნიკაცია
    "Cancer": "receptivity",      # moon_transit_soft: ემოციური პაუზა
    "Leo": "social",              # sun_venus_transit: სოციალური მაგნეტიზმი
    "Virgo": "clarity",           # mercury_saturn_transit: სტრატეგიული სიცხადე
    "Libra": "creativity",        # venus_neptune_transit: შემოქმედებითი ძიება
    "Scorpio": "introspection",   # sun_pluto_transit: შინაგანი გადატვირთვა
    "Sagittarius": "vitality",    # mars_jupiter_transit: ენერგიის მოზღვავება
    "Capricorn": "discipline",    # sun_saturn_transit: მყარი დისციპლინა
    "Aquarius": "curiosity",      # mercury_uranus_transit: სპონტანური ცნობისმოყვარეობა
    "Pisces": "creativity",       # venus_neptune_transit: შემოქმედებითი ძიება
}


# =============================================================================
# Resolution Endpoints
# =============================================================================
@router.get("/interpretations/daily-energy", response_model=dict[str, Any])
async def get_daily_energy_interpretation(
    energy_type: str = "auto",
    locale: str = "ka",
    tone: str | None = None,
    target_date: str | None = None,
    current_user: AuthenticatedUser | None = Depends(get_optional_user),
    db: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    """
    Returns the resolved Daily Energy / Day Vibe interpretation in Georgian,
    personalized to the user's real astrological planetary transits, local timezone day,
    and birth data version.
    """
    calc_date: date
    effective_energy_type = energy_type
    primary_transit: dict[str, Any] | None = None
    supporting_transits: list[dict[str, Any]] = []
    user_tz_str = "UTC"
    seed = ""

    if current_user:
        with db.cursor() as cur:
            cur.execute(
                """
                SELECT 
                    b.birth_timezone,
                    b.birth_time_precision,
                    b.data_version,
                    p.sun_longitude,
                    p.moon_longitude,
                    p.mercury_longitude,
                    p.venus_longitude,
                    p.mars_longitude,
                    p.jupiter_longitude,
                    p.saturn_longitude,
                    p.uranus_longitude,
                    p.neptune_longitude,
                    p.pluto_longitude,
                    p.ascendant_longitude,
                    s.sun_sign
                FROM public.birth_data b
                LEFT JOIN public.astro_private p ON b.user_id = p.user_id
                LEFT JOIN public.astro_safe_profile s ON b.user_id = s.user_id
                WHERE b.user_id = %s;
                """,
                (current_user.id,),
            )
            row = cur.fetchone()

            if row:
                user_tz_str = row["birth_timezone"] or "UTC"
                if target_date:
                    try:
                        calc_date = date.fromisoformat(target_date)
                    except ValueError:
                        calc_date = datetime.now(ZoneInfo(user_tz_str)).date()
                else:
                    try:
                        calc_date = datetime.now(ZoneInfo(user_tz_str)).date()
                    except Exception:
                        calc_date = datetime.now(timezone.utc).date()

                # If calculated natal planetary positions exist in astro_private, compute real transits
                if row["sun_longitude"] is not None:
                    natal_placements: dict[str, float | None] = {
                        "sun": row["sun_longitude"],
                        "moon": row["moon_longitude"],
                        "mercury": row["mercury_longitude"],
                        "venus": row["venus_longitude"],
                        "mars": row["mars_longitude"],
                        "jupiter": row["jupiter_longitude"],
                        "saturn": row["saturn_longitude"],
                        "uranus": row["uranus_longitude"],
                        "neptune": row["neptune_longitude"],
                        "pluto": row["pluto_longitude"],
                        "ascendant": row["ascendant_longitude"],
                    }
                    precision = row.get("birth_time_precision") or "unknown"

                    transit_result = compute_daily_transits(
                        natal_placements=natal_placements,
                        target_date=calc_date,
                        user_timezone=user_tz_str,
                        birth_time_precision=precision,
                    )

                    if energy_type in [None, "", "auto"]:
                        effective_energy_type = transit_result.active_archetype

                    if transit_result.dominant_transit:
                        primary_transit = transit_result.dominant_transit.to_dict()
                    supporting_transits = [t.to_dict() for t in transit_result.supporting_transits]
                else:
                    # Fallback if astro_private hasn't been calculated yet
                    sun_sign = row["sun_sign"] or ""
                    if energy_type in [None, "", "auto"]:
                        effective_energy_type = SIGN_TO_DAILY_ENERGY.get(sun_sign, "confidence")

                data_ver = row["data_version"] or 1
                seed = f"{current_user.id}:{effective_energy_type}:{data_ver}:{calc_date.isoformat()}"
            else:
                calc_date = datetime.now(timezone.utc).date()
                seed = f"{current_user.id}:{calc_date.isoformat()}"
    else:
        # Unauthenticated / guest session
        if target_date:
            try:
                calc_date = date.fromisoformat(target_date)
            except ValueError:
                calc_date = datetime.now(timezone.utc).date()
        else:
            calc_date = datetime.now(timezone.utc).date()

        seed = f"daily-seed:{calc_date.isoformat()}"

    if effective_energy_type in [None, "", "auto"]:
        effective_energy_type = "confidence"

    transit_variant_key: str | None = None
    if primary_transit:
        phase_part = "applying" if primary_transit.get("is_applying") else "separating"
        nature_part = "hard" if primary_transit.get("aspect_type") in ("square", "opposition") else "soft"
        transit_variant_key = f"{nature_part}_{phase_part}"

    resolved = interpretation_engine.resolve_daily_energy(
        energy_type=effective_energy_type,
        locale=locale,
        tone=tone,
        seed=seed,
        variant_key=transit_variant_key,
    )
    if not resolved:
        resolved = interpretation_engine.resolve_daily_energy(
            energy_type="confidence",
            locale=locale,
            tone=tone,
            seed=seed,
            variant_key=transit_variant_key,
        )

    contract = interpretation_engine.get_contract(resolved.id) if resolved else None

    # Find current archetype info
    curr_arch = next((a for a in DAILY_ENERGY_ARCHETYPES if a["id"] == effective_energy_type), DAILY_ENERGY_ARCHETYPES[0])
    if primary_transit:
        guidance = get_daily_guidance(
            effective_energy_type,
            locale=locale,
            transit_planet=primary_transit.get("transit_planet"),
            natal_point=primary_transit.get("natal_point"),
            aspect_type=primary_transit.get("aspect_type"),
        )
    else:
        guidance = get_daily_guidance(effective_energy_type, locale=locale)

    if primary_transit:
        detection_mode = "real_transit"
    elif effective_energy_type == "neutral":
        detection_mode = "neutral_baseline"
    else:
        detection_mode = "fallback_sun_sign"

    return {
        "date": calc_date.isoformat(),
        "archetype": effective_energy_type,
        "energy_type": effective_energy_type,
        "label": curr_arch["label_ka"],
        "interpretation": resolved.model_dump() if resolved else None,
        "contract": contract.model_dump() if contract else None,
        "available_archetypes": DAILY_ENERGY_ARCHETYPES,
        "primary_transit": primary_transit,
        "supporting_transits": supporting_transits,
        "detection_mode": detection_mode,
        "explanation": DAILY_ENERGY_EXPLANATIONS_KA.get(
            effective_energy_type,
            DAILY_ENERGY_EXPLANATIONS_KA["neutral"],
        ),
        "do": guidance["do"],
        "dont": guidance["dont"],
        "do_items": guidance.get("do_items", []),
        "dont_items": guidance.get("dont_items", []),
    }


class WeeklyEnergyUnlockRequest(BaseModel):
    target_date: str | None = None
    timezone: str | None = None


@router.get("/interpretations/weekly-energy", response_model=dict[str, Any])
async def get_weekly_energy_interpretation(
    target_date: str | None = None,
    locale: str = "ka",
    current_user: AuthenticatedUser | None = Depends(get_optional_user),
    db: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    """
    Returns the resolved Weekly Energy interpretation for the ISO calendar week in Georgian.
    Uses real Swiss Ephemeris 7-day transit calculations against the user's natal placements,
    taking planetary velocities, peak detection, and duration factor into account.

    Star-Based Unlock Policy:
    If locked: returns preview teaser, period badge, star cost (5), and wallet status notice.
    The full 3-point interpretation, significant peak periods, and astronomical breakdown are returned
    ONLY when legitimately unlocked via Entitlements. No HTTP query parameter bypass is permitted.
    """
    user_tz_str = "UTC"
    calc_date: date
    has_birth_data = False
    natal_placements: dict[str, float | None] | None = None
    precision = "unknown"
    data_ver = 1

    if current_user:
        with db.cursor() as cur:
            cur.execute(
                """
                SELECT 
                    b.birth_timezone,
                    b.birth_time_precision,
                    b.data_version,
                    p.sun_longitude,
                    p.moon_longitude,
                    p.mercury_longitude,
                    p.venus_longitude,
                    p.mars_longitude,
                    p.jupiter_longitude,
                    p.saturn_longitude,
                    p.uranus_longitude,
                    p.neptune_longitude,
                    p.pluto_longitude,
                    p.ascendant_longitude,
                    s.sun_sign
                FROM public.birth_data b
                LEFT JOIN public.astro_private p ON b.user_id = p.user_id
                LEFT JOIN public.astro_safe_profile s ON b.user_id = s.user_id
                WHERE b.user_id = %s;
                """,
                (current_user.id,),
            )
            row = cur.fetchone()
            if row:
                user_tz_str = row["birth_timezone"] or "UTC"
                precision = row.get("birth_time_precision") or "unknown"
                data_ver = row["data_version"] or 1
                if row["sun_longitude"] is not None:
                    has_birth_data = True
                    natal_placements = {
                        "sun": row["sun_longitude"],
                        "moon": row["moon_longitude"],
                        "mercury": row["mercury_longitude"],
                        "venus": row["venus_longitude"],
                        "mars": row["mars_longitude"],
                        "jupiter": row["jupiter_longitude"],
                        "saturn": row["saturn_longitude"],
                        "uranus": row["uranus_longitude"],
                        "neptune": row["neptune_longitude"],
                        "pluto": row["pluto_longitude"],
                        "ascendant": row["ascendant_longitude"],
                    }

    if target_date:
        try:
            calc_date = date.fromisoformat(target_date)
        except ValueError:
            calc_date = datetime.now(ZoneInfo(user_tz_str)).date()
    else:
        try:
            calc_date = datetime.now(ZoneInfo(user_tz_str)).date()
        except Exception:
            calc_date = datetime.now(timezone.utc).date()

    iso_year, iso_week, _ = calc_date.isocalendar()
    item_key = f"{iso_year}-W{iso_week:02d}"

    # Determine server-side unlock status strictly via database entitlements
    is_unlocked = False
    if current_user:
        is_unlocked = has_entitlement(current_user.id, "weekly_energy", item_key, db)

    # Check Cache
    cache_key = f"{current_user.id if current_user else 'guest'}:{iso_year}:{iso_week}:{data_ver}:{user_tz_str}"
    if cache_key in _WEEKLY_CACHE:
        weekly_result = _WEEKLY_CACHE[cache_key]
    else:
        if natal_placements:
            weekly_result = compute_weekly_transits(
                natal_placements=natal_placements,
                target_date=calc_date,
                user_timezone=user_tz_str,
                birth_time_precision=precision,
            )
        else:
            # Fallback for users without calculated natal data
            start_d = calc_date - (calc_date.weekday() * date.resolution)
            end_d = start_d + (6 * date.resolution)
            from backend.app.astrology.transits import format_georgian_week_period, WeeklyTransitsResult
            weekly_result = WeeklyTransitsResult(
                iso_year=iso_year,
                iso_week=iso_week,
                start_date=start_d,
                end_date=end_d,
                period_ka=format_georgian_week_period(start_d, end_d),
                dominant_transit=None,
                supporting_transits=[],
                significant_periods=[],
                active_archetype="confidence",
            )
        _WEEKLY_CACHE[cache_key] = weekly_result

    weekly_is_applying = (
        weekly_result.dominant_transit.is_applying_start
        if weekly_result.dominant_transit is not None
        else None
    )
    weekly_seed = f"{current_user.id if current_user else 'guest'}:{iso_year}:{iso_week}"
    content = get_weekly_energy_content(
        weekly_result.active_archetype,
        is_applying=weekly_is_applying,
        seed=weekly_seed,
    )

    preview_payload = {
        "archetype_id": weekly_result.active_archetype,
        "archetype_label": content["label_ka"],
        "teaser": content["preview_teaser_ka"],
    }

    if is_unlocked:
        interpretation_payload = {
            "archetype": weekly_result.active_archetype,
            "label": content["label_ka"],
            "quote": content["quote_ka"],
            "theme": content["theme_ka"],
            "reflection": content["reflection_ka"],
            "focus": content["focus_ka"],
        }
        # Map each peak day to its Jester-voiced psychological description (zero astro jargon)
        signal_arch_by_label = {}
        if weekly_result.dominant_transit:
            signal_arch_by_label[weekly_result.dominant_transit.context_label_ka] = weekly_result.dominant_transit.archetype_id
        for sup in weekly_result.supporting_transits:
            signal_arch_by_label[sup.context_label_ka] = sup.archetype_id

        significant_periods_payload = []
        for p in weekly_result.significant_periods:
            p_dict = p.to_dict()
            peak_arch = signal_arch_by_label.get(p.transit_label_ka, weekly_result.active_archetype)
            p_dict["significance_description_ka"] = get_weekly_peak_description_ka(peak_arch, p.aspect_type)
            significant_periods_payload.append(p_dict)
        basis_payload = {
            "primary_transit": weekly_result.dominant_transit.to_dict() if weekly_result.dominant_transit else None,
            "supporting_transits": [t.to_dict() for t in weekly_result.supporting_transits],
            "detection_mode": "real_transit" if weekly_result.dominant_transit else "neutral_baseline",
            "epistemic_astronomy": EPISTEMIC_ASTRONOMY_NOTICE_KA,
            "epistemic_interpretation": EPISTEMIC_INTERPRETATION_NOTICE_KA,
        }
    else:
        # Security invariant: zero paid content leaked when locked
        interpretation_payload = None
        significant_periods_payload = []
        basis_payload = None

    return {
        "period": weekly_result.period_ka,
        "iso_year": weekly_result.iso_year,
        "iso_week": weekly_result.iso_week,
        "week_start": weekly_result.start_date.isoformat(),
        "week_end": weekly_result.end_date.isoformat(),
        "is_unlocked": is_unlocked,
        "star_cost": PRICING_CONFIG["weekly_energy"],
        "wallet_available": True,
        "notice": "კვირის სრული ენერგია იხსნება 5 ვარსკვლავით.",
        "has_birth_data": has_birth_data,
        "preview": preview_payload,
        "interpretation": interpretation_payload,
        "significant_periods": significant_periods_payload,
        "astrological_basis": basis_payload,
    }


class PersonalLayerUnlockRequest(BaseModel):
    layer_id: str = Field(description="Layer identifier (e.g. 'layer_2')")


@router.post("/interpretations/weekly-energy/unlock", response_model=dict[str, Any])
async def unlock_weekly_energy(
    payload: WeeklyEnergyUnlockRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    """
    Unlocks Weekly Energy for the current ISO calendar week using 5 Stars.
    Enforces atomic wallet check, row-locking, and idempotency.
    """
    user_tz_str = payload.timezone or "UTC"
    if current_user:
        with db.cursor() as cur:
            cur.execute("SELECT birth_timezone FROM public.birth_data WHERE user_id = %s;", (current_user.id,))
            r = cur.fetchone()
            if r and r["birth_timezone"]:
                user_tz_str = r["birth_timezone"]

    if payload.target_date:
        try:
            calc_date = date.fromisoformat(payload.target_date)
        except ValueError:
            calc_date = datetime.now(ZoneInfo(user_tz_str)).date()
    else:
        calc_date = datetime.now(ZoneInfo(user_tz_str)).date()

    iso_year, iso_week, _ = calc_date.isocalendar()
    item_key = f"{iso_year}-W{iso_week:02d}"

    unlock_res = spend_stars_and_entitle(
        user_id=current_user.id,
        item_type="weekly_energy",
        item_key=item_key,
        db=db,
    )

    return {
        "success": True,
        "already_unlocked": unlock_res["already_unlocked"],
        "iso_year": iso_year,
        "iso_week": iso_week,
        "star_cost": PRICING_CONFIG["weekly_energy"],
        "balance_after": unlock_res["balance_after"],
        "wallet_available": True,
        "message": unlock_res["message"],
    }


@router.post("/interpretations/personal-catalog/unlock", response_model=dict[str, Any])
async def unlock_personal_catalog_layer(
    payload: PersonalLayerUnlockRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    """
    Unlocks a specific personal catalog layer (5 Stars).
    Permanent entitlement per layer per user.
    """
    unlock_res = spend_stars_and_entitle(
        user_id=current_user.id,
        item_type="personal_layer",
        item_key=payload.layer_id,
        db=db,
    )
    return {
        "success": True,
        "already_unlocked": unlock_res["already_unlocked"],
        "layer_id": payload.layer_id,
        "star_cost": PRICING_CONFIG["personal_layer"],
        "balance_after": unlock_res["balance_after"],
        "wallet_available": True,
        "message": unlock_res["message"],
    }



@router.post("/interpretations/resolve-natal", response_model=list[dict[str, Any]])
async def resolve_natal_profile_interpretations(
    payload: NatalResolveRequest,
    current_user: AuthenticatedUser | None = Depends(get_optional_user),
) -> list[dict[str, Any]]:
    """
    Resolves personal Self/Me profile signals (Sun, Moon, Rising, Element, Modality)
    into resolved Georgian JESTER copy.
    """
    seed = str(current_user.id) if current_user else "natal-seed"
    resolved_list = interpretation_engine.resolve_natal_profile(
        profile=payload.model_dump(),
        locale=payload.locale,
        tone=payload.tone,
        seed=seed,
        depth=payload.depth,
        variant_key=payload.angle,
    )

    results: list[dict[str, Any]] = []
    dimension_titles = {
        "self.identity": "ვინ ხარ სინამდვილეში",
        "self.emotional": "შინაგანი ამინდი და ემოციები",
        "self.persona": "პირველი შთაბეჭდილება",
        "self.cognition": "როგორ აზროვნებ და ლაპარაკობ",
        "self.relation": "მიზიდულობა და სიყვარულის ენა",
        "self.action": "როგორ მოქმედებ და უტევ",
        "self.element": "დომინანტური სტიქია",
        "self.modality": "შენი ცხოვრების ტემპი",
        "self.synthesis": "გარეგანი და შინაგანი კონტრასტი",
        "self.verdict": "JESTER-ის მთავარი დასკვნა",
    }

    for res in resolved_list:
        contract = interpretation_engine.get_contract(res.id)
        # Determine dimension prefix
        dim_key = ".".join(res.id.split(".")[:2])
        title = dimension_titles.get(dim_key, "პირადი დაკვირვება")
        results.append({
            "dimension": dim_key,
            "title": title,
            "interpretation": res.model_dump(),
            "contract": contract.model_dump() if contract else None,
        })

    return results


@router.get("/interpretations/personal-catalog", response_model=dict[str, Any])
async def get_user_personal_catalog(
    locale: str = "ka",
    current_user: AuthenticatedUser | None = Depends(get_optional_user),
    db: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    """
    Returns the deterministic 7-Layer Personal Insights Catalog for the user.
    """
    if not current_user:
        return {
            "has_data": False,
            "data_quality": {
                "has_birth_data": False,
                "has_exact_time": False,
                "missing_fields": ["unauthenticated"],
            },
            "layers": [],
        }
    return get_personal_catalog(current_user.id, db, locale=locale)



@router.get("/interpretations/discovery-people", response_model=list[dict[str, Any]])
def get_discovery_people(
    viewer_id: uuid.UUID | None = None,
    limit: int = Query(12, ge=1, le=24),
    after: uuid.UUID | None = None,
    city_id: uuid.UUID | None = None,
    shared_only: bool = False,
    q: str = Query("", max_length=80),
    current_user: AuthenticatedUser = Depends(require_adult_user),
    db: psycopg.Connection = Depends(get_db),
) -> list[dict[str, Any]]:
    """Bounded legacy list contract; cursor envelope is /v1/discovery/people."""
    from backend.app.discovery.router import discovery_page
    if viewer_id is not None and viewer_id != current_user.id:
        raise ForbiddenException(message="Cannot request discovery results as another user.",
                                 error_code="forbidden_viewer_impersonation")
    return [item.model_dump(mode="json") for item in discovery_page(
        db, current_user.id, limit, after, city_id, shared_only, q.strip()).items]


@router.post("/interpretations/compare-preview", response_model=dict[str, Any])
async def compare_preview(
    payload: ComparePreviewRequest,
    current_user: AuthenticatedUser | None = Depends(get_optional_user),
    db: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    """
    Computes full Synastry V1 compatibility between two users with real Swiss Ephemeris data,
    resolves all signals in Georgian, and builds structured Deep Analysis.
    Strictly prevents viewer impersonation when authenticated, enforces block checks,
    and respects discoverability rules.
    """
    if current_user:
        if payload.source_user_id is not None and payload.source_user_id != current_user.id:
            raise ForbiddenException(
                message="Cannot request comparison preview as another user.",
                error_code="forbidden_viewer_impersonation",
            )
        source_id = current_user.id
    else:
        source_id = payload.source_user_id or DEFAULT_DEMO_USER_ID

    target_id = payload.target_user_id

    if source_id == target_id:
        raise JesterAPIException(
            status_code=400,
            error_code="self_comparison_not_allowed",
            message="Cannot compare a user with themselves.",
        )

    with db.cursor() as cur:
        # Enforce block status in either direction
        cur.execute("SELECT public.is_user_blocked(%s, %s) as is_blocked;", (source_id, target_id))
        block_res = cur.fetchone()
        if block_res and block_res["is_blocked"]:
            raise PrivacySafeNotFoundException("User not found or unavailable.")

        # Check target profile existence and discoverability
        cur.execute("SELECT is_discoverable FROM public.profiles WHERE id = %s;", (target_id,))
        target_prof = cur.fetchone()
        if not target_prof:
            raise PrivacySafeNotFoundException("User not found or unavailable.")

        if not target_prof["is_discoverable"]:
            u_min, u_max = canonical_pair(source_id, target_id)
            cur.execute("SELECT public.has_active_connection(%s, %s) as is_active;", (u_min, u_max))
            conn_res = cur.fetchone()
            if not conn_res or not conn_res["is_active"]:
                raise PrivacySafeNotFoundException("User not found or unavailable.")

        # Validate source birth data existence (fallback to DEFAULT_DEMO_USER_ID for unonboarded demo sessions)
        cur.execute("SELECT 1 FROM public.birth_data WHERE user_id = %s;", (source_id,))
        if not cur.fetchone():
            cur.execute("SELECT 1 FROM public.birth_data WHERE user_id = %s;", (DEFAULT_DEMO_USER_ID,))
            if cur.fetchone():
                source_id = DEFAULT_DEMO_USER_ID
            else:
                raise PrivacySafeNotFoundException("Birth data required for relationship preview.")

        if source_id == target_id:
            raise JesterAPIException(
                status_code=400,
                error_code="self_comparison_not_allowed",
                message="Cannot compare a user with themselves.",
            )

        # Validate target birth data existence
        cur.execute("SELECT 1 FROM public.birth_data WHERE user_id = %s;", (target_id,))
        if not cur.fetchone():
            raise PrivacySafeNotFoundException("Target user birth data unavailable.")

        cur.execute("SELECT * FROM public.astro_private WHERE user_id IN (%s, %s);", (source_id, target_id))
        placements_map = {r["user_id"]: r for r in cur.fetchall()}

        cur.execute("SELECT user_id, data_version, birth_time_precision FROM public.birth_data WHERE user_id IN (%s, %s);", (source_id, target_id))
        bd_map = {r["user_id"]: r for r in cur.fetchall()}

    user_a, user_b = canonical_pair(source_id, target_id)
    bd_a = bd_map.get(user_a, {"data_version": 1, "birth_time_precision": "exact"})
    bd_b = bd_map.get(user_b, {"data_version": 1, "birth_time_precision": "exact"})

    if (
        user_a not in placements_map
        or placements_map[user_a] is None
        or placements_map[user_a].get("source_birth_data_version") != bd_a["data_version"]
    ):
        recalculate_user_astrology(user_a, db)
        with db.cursor() as cur:
            cur.execute("SELECT * FROM public.astro_private WHERE user_id = %s;", (user_a,))
            placements_map[user_a] = cur.fetchone()

    if (
        user_b not in placements_map
        or placements_map[user_b] is None
        or placements_map[user_b].get("source_birth_data_version") != bd_b["data_version"]
    ):
        recalculate_user_astrology(user_b, db)
        with db.cursor() as cur:
            cur.execute("SELECT * FROM public.astro_private WHERE user_id = %s;", (user_b,))
            placements_map[user_b] = cur.fetchone()

    use_v2 = payload.scoring_version == "v2"
    pair_seed = canonical_pair_seed(user_a, bd_a["data_version"], user_b, bd_b["data_version"])

    if use_v2:
        calc_result = compatibility_engine_instance.calculate_v2(
            person_a_id=user_a,
            person_a_version=bd_a["data_version"],
            person_a_precision=bd_a["birth_time_precision"],
            person_a_placements=placements_map[user_a],
            person_b_id=user_b,
            person_b_version=bd_b["data_version"],
            person_b_precision=bd_b["birth_time_precision"],
            person_b_placements=placements_map[user_b],
        )
        with db.cursor() as cur:
            intent_map = fetch_user_intent_slugs(cur, source_id, target_id)
        context_lenses = build_context_lenses(
            dimensions=calc_result.dimensions,
            friction_index=calc_result.friction_index,
            signals=calc_result.signals,
            house_themes=calc_result.house_themes,
            source_intent_slugs=intent_map.get(source_id, set()),
            target_intent_slugs=intent_map.get(target_id, set()),
            seed=pair_seed,
        )
        friction_index: float | None = calc_result.friction_index
        balance_label: str | None = calc_result.balance_label
    else:
        calc_result = compatibility_engine_instance.calculate(
            person_a_id=user_a,
            person_a_version=bd_a["data_version"],
            person_a_precision=bd_a["birth_time_precision"],
            person_a_placements=placements_map[user_a],
            person_b_id=user_b,
            person_b_version=bd_b["data_version"],
            person_b_precision=bd_b["birth_time_precision"],
            person_b_placements=placements_map[user_b],
        )
        context_lenses = []
        friction_index = None
        balance_label = None

    enriched_signals = interpretation_engine.resolve_signals(
        calc_result.signals,
        locale=payload.locale,
        tone=payload.tone,
        seed=pair_seed,
    )

    primary_interp = interpretation_engine.get_primary_relationship_interpretation(
        score=calc_result.score,
        signals=calc_result.signals,
        locale=payload.locale,
        tone=payload.tone,
        seed=pair_seed,
    )

    conn_invitation = interpretation_engine.resolve_connection_invitation(
        signals=calc_result.signals,
        seed=pair_seed,
        locale=payload.locale or "ka",
    )

    conversation_starters = interpretation_engine.resolve_conversation_starters(
        signals=calc_result.signals,
        seed=pair_seed,
        locale=payload.locale or "ka",
    )

    conversation_starter_details = interpretation_engine.resolve_conversation_starter_details(
        signals=calc_result.signals,
        seed=pair_seed,
        locale=payload.locale or "ka",
    )

    deep_payload = interpretation_engine.build_deep_analysis_payload(
        score=calc_result.score,
        signals=calc_result.signals,
        evidence_trace=calc_result.evidence_trace,
        confidence=calc_result.data_quality.get("confidence", 1.0),
        locale=payload.locale,
        tone=payload.tone,
        seed=pair_seed,
    )

    return {
        "source_user_id": str(source_id),
        "target_user_id": str(target_id),
        "score": calc_result.score,
        "dimensions": calc_result.dimensions,
        "friction_index": friction_index,
        "balance_label": balance_label,
        "context_lenses": context_lenses,
        "signals": enriched_signals,
        "interpretation": primary_interp.model_dump(),
        "connection_invitation": conn_invitation.model_dump() if conn_invitation else None,
        "best_topics": calc_result.best_topics,
        "conversation_starters": conversation_starters,
        "conversation_starter_details": conversation_starter_details,
        "data_quality": calc_result.data_quality,
        "deep_analysis": deep_payload.model_dump(),
        "engine_version": calc_result.engine_version,
        "calculated_at": calc_result.calculated_at,
    }


@router.post("/interpretations/resolve-signal", response_model=dict[str, Any])
async def resolve_signal_interpretation(
    payload: dict[str, Any],
    current_user: AuthenticatedUser | None = Depends(get_optional_user),
) -> dict[str, Any]:
    """
    Resolves an astrological signal into its human interpretation contract and copy.
    Accepts optional context, locale, tone, and seed.
    """
    context = payload.get("context")
    locale = payload.get("locale", "ka")
    tone = payload.get("tone")
    seed = payload.get("seed") or (str(current_user.id) if current_user else "signal-seed")

    resolved = interpretation_engine.resolve_signal(
        signal=payload,
        context=context,
        locale=locale,
        tone=tone,
        seed=seed,
    )
    if not resolved:
        raise JesterAPIException(
            status_code=status.HTTP_404_NOT_FOUND,
            error_code="signal_interpretation_not_found",
            message="No interpretation registered for this signal type",
        )

    contract = interpretation_engine.get_contract(resolved.id)
    return {
        "interpretation": resolved.model_dump(),
        "contract": contract.model_dump() if contract else None,
    }


@router.post("/interpretations/deep-analysis", response_model=dict[str, Any])
async def generate_deep_analysis(
    payload: dict[str, Any],
    current_user: AuthenticatedUser | None = Depends(get_optional_user),
) -> dict[str, Any]:
    """
    Generates a structured Deep Analysis payload from synastry evidence and ranked signals.
    Supports optional locale, tone, and seed.
    """
    score = float(payload.get("score", 70.0))
    signals = payload.get("signals", [])
    evidence = payload.get("evidence_trace", [])
    confidence = float(payload.get("data_confidence", 1.0))
    locale = payload.get("locale", "ka")
    tone = payload.get("tone")
    seed = payload.get("seed") or (str(current_user.id) if current_user else "deep-seed")

    deep_payload = interpretation_engine.build_deep_analysis_payload(
        score=score,
        signals=signals,
        evidence_trace=evidence,
        confidence=confidence,
        locale=locale,
        tone=tone,
        seed=seed,
    )
    return deep_payload.model_dump()


@router.get("/interpretations/inspector-data", response_model=dict[str, Any])
async def get_content_inspector_data(
    refresh: bool = False,
    current_user: AuthenticatedUser | None = Depends(get_optional_user),
) -> dict[str, Any]:
    """
    Returns read-only comprehensive content and logic inspection projection
    encompassing all 11 frozen batch corpora, interpretation contracts,
    synastry aspect rules, discovery presence, connection invitations,
    conversation starters, and daily energy transit archetypes.
    """
    from backend.app.interpretation.inspector import build_inspector_projection
    if get_settings().is_production:
        raise ForbiddenException("Inspector endpoints are disabled in production environment")
    return build_inspector_projection(force_refresh=refresh)


@router.get("/interpretations/{interpretation_id}", response_model=dict[str, Any])
async def get_interpretation_by_id(
    interpretation_id: str,
    locale: str = "ka",
    tone: str | None = None,
    current_user: AuthenticatedUser | None = Depends(get_optional_user),
) -> dict[str, Any]:
    """
    Retrieves the formal Interpretation Contract and currently resolved text
    for a given locale and tone.
    """
    contract = interpretation_engine.get_contract(interpretation_id)
    if not contract:
        raise PrivacySafeNotFoundException(f"Interpretation contract '{interpretation_id}' not found")

    seed = str(current_user.id) if current_user else "interp-seed"
    record = content_library.get_record(interpretation_id)
    resolved = content_library.resolve(
        interpretation_id=interpretation_id,
        locale=locale,
        tone=tone,
        seed=seed,
    ) or content_library.resolve_text(interpretation_id)

    # Asset counts
    assets = content_library.list_assets(interpretation_id=interpretation_id)

    return {
        "contract": contract.model_dump(),
        "record": record.model_dump() if record else None,
        "resolved": resolved.model_dump() if resolved else None,
        "asset_count": len(assets),
    }




# =============================================================================
# Legacy Endpoints (Maintained for Backward Compatibility)
# =============================================================================
@router.patch("/interpretations/{interpretation_id}/copy", response_model=ContentRecord)
async def update_copywriter_text(
    interpretation_id: str,
    payload: ContentUpdatePayload,
    current_user: AuthenticatedUser = Depends(require_copywriter_or_admin),
) -> ContentRecord:
    """Legacy endpoint for updating copy."""
    contract = interpretation_engine.get_contract(interpretation_id)
    if not contract:
        raise PrivacySafeNotFoundException(f"Interpretation contract '{interpretation_id}' not found")

    author = payload.author or current_user.email or "copywriter"
    return content_library.update_approved_copy(
        interpretation_id=interpretation_id,
        text=payload.text,
        author=author,
    )


@router.post("/interpretations/{interpretation_id}/reset", response_model=ContentRecord)
async def reset_interpretation_copy(
    interpretation_id: str,
    current_user: AuthenticatedUser = Depends(require_copywriter_or_admin),
) -> ContentRecord:
    """Legacy endpoint for resetting copy to draft."""
    rec = content_library.get_record(interpretation_id)
    if not rec:
        raise PrivacySafeNotFoundException(f"Interpretation record '{interpretation_id}' not found")

    return content_library.reset_to_draft(interpretation_id)
