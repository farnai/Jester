import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  displayedDimensionScore,
  DIMENSION_LABELS,
  formatLensTitleKa,
  formatSignalPolarityMeta,
  formatTopicKa,
  pickTopCompatibilityDimensions,
} from '../dimensionPresentation.ts';

test('preserves real dimension values, including zero, without inventing missing scores', () => {
  assert.equal(displayedDimensionScore(0), 0);
  assert.equal(displayedDimensionScore(61.3), 61);
  for (const invalid of [undefined, null, NaN, Infinity, -5, 110, '50']) {
    assert.equal(displayedDimensionScore(invalid), null);
  }
  assert.deepEqual(Object.keys(DIMENSION_LABELS), [
    'emotional_harmony', 'communication', 'attraction', 'growth_long_term',
  ]);
});

test('picks top valid compatibility dimensions and normalizes lens titles', () => {
  const top = pickTopCompatibilityDimensions(
    { emotional_harmony: 64, communication: 82, attraction: 58, growth_long_term: 75 },
    2
  );
  assert.equal(top.length, 2);
  assert.equal(top[0].key, 'communication');
  assert.equal(top[0].score, 82);
  assert.equal(top[1].key, 'growth_long_term');
  assert.equal(formatLensTitleKa('friendship'), 'მეგობრობა');
});

test('translates canonical topic keys and signal polarities into Georgian', () => {
  assert.equal(formatTopicKa('music'), 'მუსიკა');
  assert.equal(formatTopicKa('psychology'), 'ფსიქოლოგია');
  assert.equal(
    formatSignalPolarityMeta({ type: 'sun_square_mars', category: 'growth', label: 'Dynamic Spark' }).tone,
    'contrast'
  );
  assert.equal(
    formatSignalPolarityMeta({ type: 'venus_trine_mars', category: 'attraction', label: 'Magnetic Chemistry' }).badge,
    '✦ მიზიდულობა'
  );
});
