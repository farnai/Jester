import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discardUnconfirmedTurn, getChatAttempt } from '../chatRecovery.ts';

test('replays a network-interrupted send with the same key, but edited text or context gets a fresh key', () => {
  let sequence = 0;
  const createKey = () => String(++sequence);
  const first = getChatAttempt(null, 'userA:hello:home', createKey);
  assert.equal(first.key, '1');
  assert.equal(getChatAttempt(first, 'userA:hello:home', createKey).key, '1');
  assert.equal(getChatAttempt(first, 'userA:new text:home', createKey).key, '2');
  assert.equal(getChatAttempt(first, 'userA:hello:compare', createKey).key, '3');
  assert.equal(getChatAttempt(first, 'userB:hello:home', createKey).key, '4');
});

test('removes the failed optimistic pair even when response text arrived; leaves confirmed history alone', () => {
  const history = [
    { role: 'user' as const, content: 'earlier' },
    { role: 'assistant' as const, content: 'earlier response' },
  ];
  const messages = [
    ...history,
    { role: 'user' as const, content: 'new question' },
    { role: 'assistant' as const, content: 'unfinished' },
  ];
  assert.deepEqual(discardUnconfirmedTurn(messages, 'new question'), history);
  assert.equal(discardUnconfirmedTurn(history, 'new question'), history);
});
