import assert from 'node:assert/strict';
import { test } from 'node:test';
import { displayedDimensionScore, DIMENSION_LABELS } from '../dimensionPresentation.ts';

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
