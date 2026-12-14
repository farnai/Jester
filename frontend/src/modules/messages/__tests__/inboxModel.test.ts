import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conversationMatches } from '../inboxModel.ts';

test('search only checks the already loaded name and latest message preview', () => {
  const item = { other_display_name: 'ნინო კ.', last_message: { body: 'Meet tomorrow' } };
  assert.equal(conversationMatches(item, ' ნინო  MEET '), true);
  assert.equal(conversationMatches(item, 'დღეს'), false);
  assert.equal(conversationMatches({}, '   '), true);
});
