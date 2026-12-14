export const DIMENSION_LABELS = {
  emotional_harmony: 'ემოციური თანხვედრა',
  communication: 'ერთმანეთის გაგება',
  attraction: 'მიზიდულობა',
  growth_long_term: 'ერთად ზრდის პოტენციალი',
} as const;

export function displayedDimensionScore(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
    ? Math.round(value)
    : null;
}
