import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { formatGeorgianTimestamp } from '../birthDateUtils.ts';

test('renders a local message timestamp in Georgian and 24-hour time', () => {
  const time = new Date(2026, 11, 14, 3, 4, 0).toISOString();
  assert.equal(formatGeorgianTimestamp(time), '14 დეკემბერი · 03:04');
});

test('uses a neutral placeholder for invalid dates', () => {
  assert.equal(formatGeorgianTimestamp('not a date'), '—');
});
