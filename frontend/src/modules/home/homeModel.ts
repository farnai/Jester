import type { ConnectionResponse, DiscoveryDeckPerson, DiscoveryPerson, InterestItem } from '../../core/api/types';

export function connectionFor(connections: ConnectionResponse[], viewer: string, target: string) {
  return connections.find(
    (c) => (c.user_a_id === viewer && c.user_b_id === target) || (c.user_b_id === viewer && c.user_a_id === target)
  );
}

export function visibleHomePeople<T extends Pick<DiscoveryPerson, 'id'>>(
  people: T[],
  connections: ConnectionResponse[],
  viewer: string
): T[] {
  // Preserve the backend's order, never substitute a local compatibility ranking.
  const seenIds = new Set<string>();
  return people.filter((person) => {
    if (!person || !person.id || person.id === viewer) return false;
    if (seenIds.has(person.id)) return false;
    seenIds.add(person.id);

    return connectionFor(connections, viewer, person.id)?.status !== 'blocked';
  });
}

export function verifiedSharedInterests(
  person?: Pick<DiscoveryDeckPerson, 'interests' | 'common_interest_ids'> | null
): InterestItem[] {
  if (!person || !Array.isArray(person.common_interest_ids) || person.common_interest_ids.length === 0) {
    return [];
  }
  const commonSet = new Set(person.common_interest_ids);
  return (person.interests || []).filter((interest) => commonSet.has(interest.id));
}

export function verifiedSharedInterest(
  person?: Pick<DiscoveryDeckPerson, 'interests' | 'common_interest_ids'> | null
): InterestItem | null {
  return verifiedSharedInterests(person)[0] || null;
}

export function hasAuthorizedPhoto(person?: Pick<DiscoveryDeckPerson, 'photos' | 'avatar_url'> | null): boolean {
  if (!person) return false;
  return Boolean(person.photos?.[0]?.url || person.avatar_url);
}

export function selectHeroDiscoveryCandidates(
  people: DiscoveryDeckPerson[],
  connections: ConnectionResponse[],
  viewer: string
): DiscoveryDeckPerson[] {
  const eligible = visibleHomePeople(people, connections, viewer);
  const sharedWithPhoto: DiscoveryDeckPerson[] = [];
  const sharedWithoutPhoto: DiscoveryDeckPerson[] = [];
  const neutralWithPhoto: DiscoveryDeckPerson[] = [];
  const neutralWithoutPhoto: DiscoveryDeckPerson[] = [];

  for (const person of eligible) {
    const hasShared = verifiedSharedInterests(person).length > 0;
    const withPhoto = hasAuthorizedPhoto(person);
    if (hasShared && withPhoto) {
      sharedWithPhoto.push(person);
    } else if (hasShared) {
      sharedWithoutPhoto.push(person);
    } else if (withPhoto) {
      neutralWithPhoto.push(person);
    } else {
      neutralWithoutPhoto.push(person);
    }
  }

  return [...sharedWithPhoto, ...sharedWithoutPhoto, ...neutralWithPhoto, ...neutralWithoutPhoto];
}

export function excludeHeroPerson<T extends { id: string }>(people: T[], heroId?: string | null): T[] {
  if (!heroId) return people;
  return people.filter((person) => person.id !== heroId);
}

export function personObservation(person: DiscoveryPerson) {
  // Only personalize observations with supported signal provenance.
  return ['sun', 'ascendant'].includes(person.presence_sign_source ?? '')
    ? person.hook_observation?.text?.trim() || null
    : null;
}

const ELEMENT_LABELS_KA: Record<string, string> = {
  fire: 'ცეცხლი',
  earth: 'მიწა',
  air: 'ჰაერი',
  water: 'წყალი',
};

const MODALITY_LABELS_KA: Record<string, string> = {
  cardinal: 'ინიციატორი',
  fixed: 'მყარი',
  mutable: 'მოქნილი',
};

export interface HeroAxisItem {
  label: string;
  isShared?: boolean;
}

export const DEFAULT_HERO_AXIS_ITEMS: HeroAxisItem[] = [
  { label: 'ხასიათი' },
  { label: 'ინტერესები' },
  { label: 'ღირებულებები' },
  { label: 'რიტმი' },
  { label: 'თავსებადობა' },
];

export function heroAxisItems(person?: DiscoveryDeckPerson | null): HeroAxisItem[] {
  if (!person) return DEFAULT_HERO_AXIS_ITEMS;

  const items: HeroAxisItem[] = [];
  const seen = new Set<string>();
  const push = (label?: string | null, isShared = false) => {
    const clean = label?.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key) || items.length >= 5) return;
    seen.add(key);
    items.push({ label: clean, isShared });
  };

  const elemKey = person.astrology?.element_primary?.trim().toLowerCase();
  if (elemKey && ELEMENT_LABELS_KA[elemKey]) {
    push(ELEMENT_LABELS_KA[elemKey]);
  }

  const occ = person.occupation?.trim();
  const modKey = person.astrology?.modality_primary?.trim().toLowerCase();
  if (occ && occ.length <= 24) {
    push(occ);
  } else if (modKey && MODALITY_LABELS_KA[modKey]) {
    push(MODALITY_LABELS_KA[modKey]);
  }

  const shared = verifiedSharedInterests(person);
  const sharedIds = new Set(shared.map((i) => i.id));
  for (const interest of shared) {
    push(interest.name, true);
  }
  for (const interest of person.interests || []) {
    if (sharedIds.has(interest.id)) continue;
    push(interest.name, false);
  }

  if (items.length < 5 && modKey && MODALITY_LABELS_KA[modKey]) {
    push(MODALITY_LABELS_KA[modKey]);
  }

  return items;
}

export function guidanceItems(value?: string[] | string) {
  return (Array.isArray(value) ? value : value ? [value] : [])
    .map((item) => item.trim())
    .filter(Boolean);
}

const months = [
  'იანვარი',
  'თებერვალი',
  'მარტი',
  'აპრილი',
  'მაისი',
  'ივნისი',
  'ივლისი',
  'აგვისტო',
  'სექტემბერი',
  'ოქტომბერი',
  'ნოემბერი',
  'დეკემბერი',
];
export function georgianDate(iso?: string) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [, month, day] = iso.split('-').map(Number);
  return months[month - 1] && day >= 1 && day <= 31 ? `${day} ${months[month - 1]}` : '';
}

export function calendarKey(now: Date, timezone?: string) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || undefined,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    return ['year', 'month', 'day']
      .map((type) => parts.find((p) => p.type === type)?.value)
      .join('-');
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
