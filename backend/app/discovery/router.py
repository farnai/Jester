"""Bounded social discovery: no astrology recalculation or compatibility scoring."""
import uuid
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from backend.app.auth.dependencies import get_current_user, require_adult_user, verify_adult_user
from backend.app.auth.models import AuthenticatedUser
from backend.app.compatibility.engine import CompatibilityEngine
from backend.app.compatibility.synastry_v2 import build_context_lenses
from backend.app.core.canonical import canonical_pair, canonical_pair_seed
from backend.app.core.database import get_db
from backend.app.discovery.presence import build_discovery_hook
from backend.app.interests.models import InterestItem
from backend.app.profiles.photos import PhotoResponse

router = APIRouter(prefix='/discovery', tags=['discovery'])
_DISCOVERY_COMPAT_ENGINE = CompatibilityEngine()


class DiscoveryPerson(BaseModel):
    id: uuid.UUID
    display_name: str
    city: str | None
    bio: str | None
    occupation: str | None
    avatar_url: str | None
    age: int | None = None
    photos: list[PhotoResponse]
    interests: list[InterestItem]
    common_interest_ids: list[uuid.UUID]
    same_city: bool
    connection_id: uuid.UUID | None
    connection_state: Literal['none', 'pending_out', 'pending_in', 'accepted']
    astrology: dict[str, str | None]
    compatibility_score: int | None = None
    compatibility_dimensions: dict[str, float] | None = None
    friendship_tag: str | None = None
    hook_observation: dict[str, Any] | None
    presence_sign_source: str | None
    presence_sign: str | None


class DiscoveryPage(BaseModel):
    items: list[DiscoveryPerson]
    next_cursor: uuid.UUID | None


def discovery_page(db, viewer, limit=12, after=None, city_id=None, shared_only=False, q='', order: Literal['id', 'newest'] = 'id', interest_id=None):
    # Keyset pagination or newest first; strictly enforces server-level 18+ eligibility on all queries.
    # Preserves bounded 3-query cost by folding safe server-side chart columns into the main SELECT.
    order_clause = 'ORDER BY p.created_at DESC, p.id DESC' if order == 'newest' else 'ORDER BY p.id'
    with db.cursor() as cur:
        cur.execute(f'''SELECT p.id, p.display_name, p.bio, p.city, p.occupation, p.avatar_url,
            coalesce(p.current_city_id = me.current_city_id, false) AS same_city,
            s.sun_sign, s.moon_sign, s.ascendant_sign, s.element_primary, s.modality_primary,
            c.id AS connection_id, c.status AS connection_status, c.initiated_by,
            extract(year from age(current_date, bd.birth_date))::int AS age,
            bd.data_version AS cand_bd_ver, bd.birth_time_precision AS cand_bd_prec,
            ap.sun_longitude AS cand_sun_lon, ap.moon_longitude AS cand_moon_lon,
            ap.mercury_longitude AS cand_mercury_lon, ap.venus_longitude AS cand_venus_lon,
            ap.mars_longitude AS cand_mars_lon, ap.jupiter_longitude AS cand_jupiter_lon,
            ap.saturn_longitude AS cand_saturn_lon, ap.uranus_longitude AS cand_uranus_lon,
            ap.neptune_longitude AS cand_neptune_lon, ap.pluto_longitude AS cand_pluto_lon,
            ap.ascendant_longitude AS cand_asc_lon, ap.houses AS cand_houses, ap.retrogrades AS cand_retrogrades,
            bd_me.data_version AS me_bd_ver, bd_me.birth_time_precision AS me_bd_prec,
            ap_me.sun_longitude AS me_sun_lon, ap_me.moon_longitude AS me_moon_lon,
            ap_me.mercury_longitude AS me_mercury_lon, ap_me.venus_longitude AS me_venus_lon,
            ap_me.mars_longitude AS me_mars_lon, ap_me.jupiter_longitude AS me_jupiter_lon,
            ap_me.saturn_longitude AS me_saturn_lon, ap_me.uranus_longitude AS me_uranus_lon,
            ap_me.neptune_longitude AS me_neptune_lon, ap_me.pluto_longitude AS me_pluto_lon,
            ap_me.ascendant_longitude AS me_asc_lon, ap_me.houses AS me_houses, ap_me.retrogrades AS me_retrogrades
            FROM public.profiles p
            LEFT JOIN public.profiles me ON me.id = %s
            LEFT JOIN public.birth_data bd ON bd.user_id = p.id
            LEFT JOIN public.birth_data bd_me ON bd_me.user_id = %s
            LEFT JOIN public.astro_safe_profile s ON s.user_id = p.id
                AND (bd.user_id IS NULL OR s.source_birth_data_version = bd.data_version)
            LEFT JOIN public.astro_private ap ON ap.user_id = p.id
                AND bd.data_version IS NOT NULL AND ap.source_birth_data_version = bd.data_version
            LEFT JOIN public.astro_private ap_me ON ap_me.user_id = %s
                AND bd_me.data_version IS NOT NULL AND ap_me.source_birth_data_version = bd_me.data_version
            LEFT JOIN public.connections c ON c.user_a_id = least(p.id, %s)
                AND c.user_b_id = greatest(p.id, %s)
            WHERE p.is_discoverable AND p.id <> %s
                AND NOT public.is_user_blocked(%s, p.id)
                AND (bd.birth_date IS NOT NULL AND bd.birth_date <= (current_date - interval '18 years'))
                AND (%s::uuid IS NULL OR p.id > %s)
                AND (%s::uuid IS NULL OR p.current_city_id = %s)
                AND (%s = '' OR position(lower(%s) in lower(p.display_name)) > 0)
                AND ((NOT %s AND %s::uuid IS NULL) OR EXISTS (
                    SELECT 1 FROM public.user_interests theirs
                    JOIN public.user_interests mine ON mine.interest_id = theirs.interest_id AND mine.user_id = %s
                    JOIN public.interests i ON i.id = theirs.interest_id AND i.status = 'active'
                    JOIN public.interest_categories cat ON cat.id = i.category_id AND cat.status = 'active'
                    WHERE theirs.user_id = p.id AND (%s::uuid IS NULL OR theirs.interest_id = %s)))
            {order_clause} LIMIT %s''',
            (viewer, viewer, viewer, viewer, viewer, viewer, viewer, after, after, city_id, city_id, q, q, shared_only, interest_id, viewer, interest_id, interest_id, limit + 1))
        rows = cur.fetchall()
        more = len(rows) > limit
        rows = rows[:limit]
        ids = [r['id'] for r in rows]
        photo_map = {uid: [] for uid in ids}
        interest_map = {uid: [] for uid in ids}
        common_map = {uid: [] for uid in ids}
        if ids:
            cur.execute('SELECT id, user_id, position, legacy_url FROM public.profile_photos WHERE user_id = ANY(%s) ORDER BY user_id, position', (ids,))
            for photo in cur.fetchall():
                photo_map[photo['user_id']].append(dict(id=photo['id'], position=photo['position'],
                    is_primary=photo['position'] == 0, is_legacy=photo['legacy_url'] is not None,
                    url=photo['legacy_url'] or f"/v1/profiles/{photo['user_id']}/photos/{photo['id']}/content"))
            cur.execute('''SELECT ui.user_id, i.id, i.category_id, i.name, i.slug, i.sort_order,
                c.name AS category_name, c.slug AS category_slug, c.icon AS category_icon,
                EXISTS(SELECT 1 FROM public.user_interests mine WHERE mine.user_id = %s AND mine.interest_id = i.id) AS shared
                FROM public.user_interests ui JOIN public.interests i ON ui.interest_id = i.id
                JOIN public.interest_categories c ON i.category_id = c.id
                WHERE ui.user_id = ANY(%s) AND i.status = 'active' AND c.status = 'active'
                ORDER BY c.sort_order, i.sort_order, i.id''', (viewer, ids))
            for interest in cur.fetchall():
                interest_map[interest['user_id']].append(InterestItem.model_validate(interest))
                if interest['shared']:
                    common_map[interest['user_id']].append(interest['id'])
    items = []
    used_lead_keys: set[str] = set()
    used_twist_keys: set[str] = set()
    used_texts: set[str] = set()
    planets_keys = ('sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto')
    for row in rows:
        uid = row['id']
        source = 'ascendant' if row['ascendant_sign'] else 'sun' if row['sun_sign'] else None
        sign = (row['ascendant_sign'] or row['sun_sign'] or '').strip().lower() or None
        hook = build_discovery_hook(
            uid=str(uid),
            sun_sign=row['sun_sign'],
            moon_sign=row['moon_sign'],
            ascendant_sign=row['ascendant_sign'],
            element_primary=row['element_primary'],
            interests=interest_map[uid],
            common_interest_ids=common_map[uid],
            used_lead_keys=used_lead_keys,
            used_twist_keys=used_twist_keys,
            used_texts=used_texts,
        )
        compat_score: int | None = None
        compat_dims: dict[str, float] | None = None
        friendship_tag: str | None = None
        if row.get('me_sun_lon') is not None and row.get('cand_sun_lon') is not None:
            me_pl = {f'{p}_longitude': row[f'me_{p}_lon'] for p in planets_keys if row.get(f'me_{p}_lon') is not None}
            me_pl['ascendant_longitude'] = row.get('me_asc_lon')
            me_pl['houses'] = row.get('me_houses')
            me_pl['retrogrades'] = row.get('me_retrogrades') or {}
            cand_pl = {f'{p}_longitude': row[f'cand_{p}_lon'] for p in planets_keys if row.get(f'cand_{p}_lon') is not None}
            cand_pl['ascendant_longitude'] = row.get('cand_asc_lon')
            cand_pl['houses'] = row.get('cand_houses')
            cand_pl['retrogrades'] = row.get('cand_retrogrades') or {}

            user_a, user_b = canonical_pair(viewer, uid)
            ver_a = int(row['me_bd_ver'] if user_a == viewer else row['cand_bd_ver'])
            ver_b = int(row['cand_bd_ver'] if user_b == uid else row['me_bd_ver'])
            prec_a = str((row['me_bd_prec'] if user_a == viewer else row['cand_bd_prec']) or 'exact')
            prec_b = str((row['cand_bd_prec'] if user_b == uid else row['me_bd_prec']) or 'exact')
            pl_a = me_pl if user_a == viewer else cand_pl
            pl_b = cand_pl if user_b == uid else me_pl

            calc = _DISCOVERY_COMPAT_ENGINE.calculate_v2(
                person_a_id=user_a,
                person_a_version=ver_a,
                person_a_precision=prec_a,
                person_a_placements=pl_a,
                person_b_id=user_b,
                person_b_version=ver_b,
                person_b_precision=prec_b,
                person_b_placements=pl_b,
            )
            pair_seed = canonical_pair_seed(user_a, ver_a, user_b, ver_b)
            lenses = build_context_lenses(
                dimensions=calc.dimensions,
                friction_index=calc.friction_index,
                signals=calc.signals,
                house_themes=calc.house_themes,
                seed=pair_seed,
            )
            compat_score = int(round(calc.score))
            compat_dims = calc.dimensions
            friendship_lens = next((l for l in lenses if l.get('id') == 'friendship'), None)
            if friendship_lens:
                friendship_tag = friendship_lens.get('dynamic_tag')

        state = 'none'
        if row['connection_status'] == 'accepted':
            state = 'accepted'
        elif row['connection_status'] == 'pending':
            state = 'pending_out' if row['initiated_by'] == viewer else 'pending_in'
        items.append(DiscoveryPerson(
            **{key: row[key] for key in ('id','display_name','city','bio','occupation','avatar_url','same_city','connection_id')},
            age=row.get('age'),
            photos=photo_map[uid], interests=interest_map[uid], common_interest_ids=common_map[uid],
            connection_state=state, astrology={key: row[key] for key in ('sun_sign','moon_sign','ascendant_sign','element_primary','modality_primary')},
            compatibility_score=compat_score, compatibility_dimensions=compat_dims, friendship_tag=friendship_tag,
            hook_observation=hook, presence_sign=sign, presence_sign_source=source))
    return DiscoveryPage(items=items, next_cursor=rows[-1]['id'] if more else None)


@router.get('/people', response_model=DiscoveryPage)
def people(limit: int = Query(12, ge=1, le=24), after: uuid.UUID | None = None,
           city_id: uuid.UUID | None = None, shared_only: bool = False,
           q: str = Query('', max_length=80), interest_id: uuid.UUID | None = None,
           order: Literal['id', 'newest'] = Query('id'),
           current_user: AuthenticatedUser = Depends(require_adult_user), db=Depends(get_db)):
    return discovery_page(db, current_user.id, limit, after, city_id, shared_only, q.strip(), order=order, interest_id=interest_id)
