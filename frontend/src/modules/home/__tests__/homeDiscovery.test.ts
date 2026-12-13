import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import type { ConnectionResponse, DiscoveryDeckPerson, InterestItem } from '../../../core/api/types.ts';
import {
  DEFAULT_HERO_AXIS_ITEMS,
  excludeHeroPerson,
  heroAxisItems,
  selectHeroDiscoveryCandidates,
  verifiedSharedInterests,
} from '../homeModel.ts';

function makeInterest(id: string, name: string): InterestItem {
  return {
    id,
    name,
    slug: id,
    category_id: 'cat-1',
    category_name: 'კულტურა',
    category_slug: 'culture',
    category_icon: '✦',
    sort_order: 0,
  };
}

function makePerson(
  id: string,
  displayName: string,
  interests: InterestItem[] = [],
  commonIds: string[] = [],
  hasPhoto = true
): DiscoveryDeckPerson {
  return {
    id,
    display_name: displayName,
    city: 'Tbilisi, Georgia',
    bio: null,
    occupation: null,
    avatar_url: hasPhoto ? `/v1/profiles/${id}/avatar` : null,
    age: 26,
    photos: hasPhoto ? [{ id: `p-${id}`, position: 0, is_primary: true, is_legacy: false, url: `/v1/profiles/${id}/photos/p1/content` }] : [],
    interests,
    common_interest_ids: commonIds,
    same_city: true,
    connection_id: null,
    connection_state: 'none',
    astrology: { sun_sign: 'Leo', moon_sign: 'Libra', ascendant_sign: null, element_primary: 'fire', modality_primary: 'fixed' },
    compatibility_score: null,
    hook_observation: null,
    presence_sign_source: 'sun',
    presence_sign: 'leo',
  };
}

function makeBlockedConnection(viewer: string, other: string): ConnectionResponse {
  return {
    id: `conn-${other}`,
    user_a_id: viewer < other ? viewer : other,
    user_b_id: viewer < other ? other : viewer,
    status: 'blocked',
    initiated_by: viewer,
    blocked_by: viewer,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  };
}

describe('Home Live Discovery Selection & Privacy Rules', () => {
  const iMusic = makeInterest('int-1', 'მუსიკა');
  const iBooks = makeInterest('int-2', 'ლიტერატურა');

  test('prefers eligible profiles with verified common interests first, with photo tie-break, while preserving server order', () => {
    const viewer = 'viewer-a';
    const p1 = makePerson('u-1', 'გიორგი ბ.', [iMusic], [], true);
    const p2 = makePerson('u-2', 'ნინო კ.', [iMusic, iBooks], ['int-1'], false);
    const p3 = makePerson('u-3', 'ლუკა მ.', [iBooks], ['int-2'], true);
    const p4 = makePerson('u-4', 'სალომე ტ.', [iBooks], [], false);

    const selected = selectHeroDiscoveryCandidates([p4, p1, p2, p3], [], viewer);
    assert.deepEqual(selected.map((p) => p.id), ['u-3', 'u-2', 'u-1', 'u-4']);
    assert.deepEqual(verifiedSharedInterests(selected[0]).map((i) => i.name), ['ლიტერატურა']);
    assert.deepEqual(verifiedSharedInterests(p1), []);
  });

  test('never fabricates shared interests for another viewer with zero common_interest_ids', () => {
    const viewerB = 'viewer-b';
    const p1 = makePerson('u-1', 'გიორგი ბ.', [iMusic], [], true);
    const p2 = makePerson('u-2', 'ნინო კ.', [iBooks], [], false);

    const selected = selectHeroDiscoveryCandidates([p1, p2], [], viewerB);
    assert.deepEqual(selected.map((p) => p.id), ['u-1', 'u-2']);
    assert.equal(verifiedSharedInterests(selected[0]).length, 0);
  });

  test('filters self, blocked users, duplicates, and excludes featured hero from lower showcase', () => {
    const viewer = 'viewer-a';
    const self = makePerson(viewer, 'მე ვარ', [iMusic], ['int-1']);
    const blocked = makePerson('u-blocked', 'დაბლოკილი', [iMusic], ['int-1']);
    const p1 = makePerson('u-1', 'ანა დ.', [iMusic], ['int-1']);
    const p2 = makePerson('u-2', 'დათო გ.', [iBooks], []);

    const selected = selectHeroDiscoveryCandidates(
      [self, blocked, p1, p1, p2],
      [makeBlockedConnection(viewer, 'u-blocked')],
      viewer
    );

    assert.deepEqual(selected.map((p) => p.id), ['u-1', 'u-2']);
    const lower = excludeHeroPerson([p1, p2], selected[0].id);
    assert.deepEqual(lower.map((p) => p.id), ['u-2']);
  });

  test('returns empty list safely when no eligible candidates exist', () => {
    assert.deepEqual(selectHeroDiscoveryCandidates([], [], 'viewer-a'), []);
  });

  test('builds dynamic right-axis items from real element, occupation/modality, and shared-first interests without inventing missing fields', () => {
    assert.deepEqual(heroAxisItems(null), DEFAULT_HERO_AXIS_ITEMS);

    const iFood = makeInterest('int-3', 'კულინარია');
    const rich = makePerson('u-rich', 'მარიამ თ.', [iFood, iBooks], ['int-2'], true);
    rich.occupation = 'არქიტექტორი';
    assert.deepEqual(heroAxisItems(rich), [
      { label: 'ცეცხლი', isShared: false },
      { label: 'არქიტექტორი', isShared: false },
      { label: 'ლიტერატურა', isShared: true },
      { label: 'კულინარია', isShared: false },
      { label: 'მყარი', isShared: false },
    ]);

    const sparse = makePerson('u-sparse', 'დათო კ.', [iMusic], [], false);
    sparse.astrology = { sun_sign: null, moon_sign: null, ascendant_sign: null, element_primary: null, modality_primary: null };
    assert.deepEqual(heroAxisItems(sparse), [{ label: 'მუსიკა', isShared: false }]);
  });
});
