import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSafeEventPayload,
  sanitizeAnalyticsProps,
  sanitizePathForAnalytics,
} from '../analytics.ts';

test('allowlisted events pass through cleanly with safe props', () => {
  const payload = buildSafeEventPayload('onboarding_step_complete', {
    step_number: 2,
    surface: 'onboarding',
  });
  assert.deepEqual(payload, {
    event: 'onboarding_step_complete',
    params: {
      step_number: 2,
      surface: 'onboarding',
    },
  });
});

test('unknown events are dropped fail-closed', () => {
  const payload = buildSafeEventPayload('arbitrary_custom_event', { ok: true });
  assert.equal(payload, null);
});

test('strips sensitive birth, coordinate, email, and chat fields', () => {
  const cleaned = sanitizeAnalyticsProps({
    birth_date: '1994-05-15',
    birth_time: '14:30',
    latitude: 41.7151,
    longitude: 44.8271,
    email: 'user@example.com',
    message: 'private chat text',
    chat_text: 'another private message',
    astro_private: '{"sun":45}',
    raw_note: 'user@domain.ge',
    iso_value: '2026-11-30',
    long_free_text: 'x'.repeat(85),
    surface: 'home',
    step: 4,
  });

  assert.deepEqual(cleaned, {
    surface: 'home',
    step: 4,
  });
});

test('masks UUID segments in analytics page paths', () => {
  assert.equal(
    sanitizePathForAnalytics('/chat/123e4567-e89b-12d3-a456-426614174000?starter=hello'),
    '/chat/:id'
  );
  assert.equal(
    sanitizePathForAnalytics('/people/123e4567-e89b-12d3-a456-426614174000/why'),
    '/people/:id/why'
  );
  assert.equal(sanitizePathForAnalytics('/discover'), '/discover');
});
