import type { Dimensions } from '../../core/api/types';

export const DIMENSION_LABELS: Record<keyof Dimensions, string> = {
  emotional_harmony: 'ემოციური სიახლოვე',
  communication: 'ურთიერთგაგება და კომუნიკაცია',
  attraction: 'მიზიდულობა და მუხტი',
  growth_long_term: 'გრძელვადიანი საყრდენი',
};

export interface HumanDimensionMeta {
  key: keyof Dimensions;
  label: string;
  shortLabel: string;
  icon: string;
  hint: string;
  tone: 'orange' | 'sage';
}

export const HUMAN_DIMENSIONS: HumanDimensionMeta[] = [
  {
    key: 'emotional_harmony',
    label: DIMENSION_LABELS.emotional_harmony,
    shortLabel: 'ემოციური სიახლოვე',
    icon: '🌊',
    hint: 'რამდენად ბუნებრივად იქმნება ნდობა და სითბო ყოველდღიურ კონტაქტში.',
    tone: 'orange',
  },
  {
    key: 'communication',
    label: DIMENSION_LABELS.communication,
    shortLabel: 'ურთიერთგაგება',
    icon: '💬',
    hint: 'რამდენად მარტივად პოულობთ საერთო ენას და ინტელექტუალურ რიტმს.',
    tone: 'orange',
  },
  {
    key: 'attraction',
    label: DIMENSION_LABELS.attraction,
    shortLabel: 'მიზიდულობა',
    icon: '✦',
    hint: 'ორმხრივი ინტერესის, მუხტისა და ემოციური სიმძაფრის ინტენსივობა.',
    tone: 'orange',
  },
  {
    key: 'growth_long_term',
    label: DIMENSION_LABELS.growth_long_term,
    shortLabel: 'გრძელვადიანი ხედვა',
    icon: '🌱',
    hint: 'რამდენად სტაბილურად უწყობთ ხელს ერთმანეთის განვითარებას დროში.',
    tone: 'sage',
  },
];

export const COMPATIBILITY_DISCLAIMER_KA =
  'Jester-ის მოდელის შეფასება 100-დან — არა წარმატების გარანტირებული ალბათობა.';

const LENS_TITLES_KA: Record<string, string> = {
  friendship: 'მეგობრობა',
  collaboration: 'საერთო საქმე',
  romance: 'რომანტიკული მუხტი',
};

export function formatLensTitleKa(lensId: string, fallbackTitle?: string | null): string {
  return LENS_TITLES_KA[lensId] || fallbackTitle || lensId;
}

export function displayedDimensionScore(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
    ? Math.round(value)
    : null;
}

export function pickTopCompatibilityDimensions(
  dimensions: Dimensions | null | undefined,
  count = 2
): Array<HumanDimensionMeta & { score: number }> {
  if (!dimensions) return [];
  return HUMAN_DIMENSIONS.map((meta) => {
    const score = displayedDimensionScore(dimensions[meta.key]);
    return score === null ? null : { ...meta, score };
  })
    .filter((item): item is HumanDimensionMeta & { score: number } => item !== null)
    .sort((a, b) => b.score - a.score)
    .slice(0, count);
}

const TOPICS_KA: Record<string, string> = {
  ideas: 'იდეები',
  philosophy: 'ფილოსოფია',
  books: 'წიგნები',
  creative_work: 'შემოქმედება',
  travel: 'მოგზაურობა',
  adventure: 'თავგადასავალი',
  fitness: 'სპორტი და დრაივი',
  ambition: 'ამბიციები',
  art: 'ხელოვნება',
  music: 'მუსიკა',
  psychology: 'ფსიქოლოგია',
  cinema: 'კინო',
  architecture: 'არქიტექტურა',
  food: 'კულინარია',
  design: 'დიზაინი',
  lifestyle: 'ცხოვრების სტილი',
};

export function formatTopicKa(topic: string): string {
  const key = topic.trim().toLowerCase();
  return TOPICS_KA[key] || topic;
}

export function formatSignalPolarityMeta(signal: {
  type?: string | null;
  category?: string | null;
  label?: string | null;
}): { tone: 'contrast' | 'harmony'; badge: string } {
  const sigType = (signal.type || '').toLowerCase();
  const category = (signal.category || '').toLowerCase();
  const label = (signal.label || '').toLowerCase();
  const isTension =
    category === 'notice' ||
    sigType.includes('_square_') ||
    sigType.includes('_opposition_') ||
    sigType.includes('_opposite_') ||
    /friction|tension|დაძაბ|ხახუნ|შეჯახ|ეგო/.test(label);

  if (isTension) {
    return { tone: 'contrast', badge: '⚡ ყურადღების ზონა' };
  }
  if (category === 'attraction') {
    return { tone: 'harmony', badge: '✦ მიზიდულობა' };
  }
  if (category === 'communication') {
    return { tone: 'harmony', badge: '💬 დიალოგი' };
  }
  if (category === 'growth') {
    return { tone: 'harmony', badge: '🌱 ზრდის ბალანსი' };
  }
  return { tone: 'harmony', badge: '✓ ძლიერი საყრდენი' };
}
