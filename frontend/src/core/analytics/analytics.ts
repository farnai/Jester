export const ALLOWED_ANALYTICS_EVENTS = new Set([
  'page_view',
  'auth_register_start',
  'auth_register_complete',
  'auth_login_complete',
  'onboarding_step_complete',
  'onboarding_complete',
  'daily_energy_view',
  'daily_energy_share',
  'jester_ai_open',
  'jester_ai_question_sent',
  'jester_ai_gift_claimed',
  'jester_ai_pack_unlocked',
  'discover_view',
  'connection_request_sent',
  'support_report_submitted',
  'account_deletion_requested',
] as const);

export type AllowedAnalyticsEvent =
  | 'page_view'
  | 'auth_register_start'
  | 'auth_register_complete'
  | 'auth_login_complete'
  | 'onboarding_step_complete'
  | 'onboarding_complete'
  | 'daily_energy_view'
  | 'daily_energy_share'
  | 'jester_ai_open'
  | 'jester_ai_question_sent'
  | 'jester_ai_gift_claimed'
  | 'jester_ai_pack_unlocked'
  | 'discover_view'
  | 'connection_request_sent'
  | 'support_report_submitted'
  | 'account_deletion_requested';

const FORBIDDEN_KEY_PATTERN =
  /birth|dob|date_of_birth|time|lat|lon|lng|coord|place|email|phone|password|token|secret|message|chat|content|prompt|astro_private|houses|name/i;

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(?:[T\s].*)?$/;
const UUID_SEGMENT_PATTERN =
  /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi;

export interface AnalyticsEnvConfig {
  ga4Id: string;
  clarityId: string;
  gscToken: string;
}

export function readAnalyticsEnvConfig(): AnalyticsEnvConfig {
  const env = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env) || {};
  return {
    ga4Id: (env.VITE_GA4_MEASUREMENT_ID || '').trim(),
    clarityId: (env.VITE_CLARITY_PROJECT_ID || '').trim(),
    gscToken: (env.VITE_GSC_VERIFICATION_TOKEN || '').trim(),
  };
}

export function sanitizePathForAnalytics(pathname: string): string {
  if (!pathname || typeof pathname !== 'string') return '/';
  const cleaned = pathname.split('?')[0].split('#')[0] || '/';
  return cleaned.replace(UUID_SEGMENT_PATTERN, '/:id');
}

export function sanitizeAnalyticsProps(
  props?: Record<string, unknown>
): Record<string, string | number | boolean> {
  if (!props || typeof props !== 'object') return {};

  const safe: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(props)) {
    if (!key || FORBIDDEN_KEY_PATTERN.test(key)) continue;
    if (value === null || value === undefined) continue;

    if (typeof value === 'boolean' || typeof value === 'number') {
      if (typeof value === 'number' && !Number.isFinite(value)) continue;
      safe[key] = value;
      continue;
    }

    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed || trimmed.length > 80) continue;
      if (EMAIL_PATTERN.test(trimmed)) continue;
      if (ISO_DATE_PATTERN.test(trimmed)) continue;
      safe[key] = trimmed;
    }
  }
  return safe;
}

export function buildSafeEventPayload(
  eventName: string,
  props?: Record<string, unknown>
): { event: AllowedAnalyticsEvent; params: Record<string, string | number | boolean> } | null {
  if (!ALLOWED_ANALYTICS_EVENTS.has(eventName as AllowedAnalyticsEvent)) {
    return null;
  }
  return {
    event: eventName as AllowedAnalyticsEvent,
    params: sanitizeAnalyticsProps(props),
  };
}

let initialized = false;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: (...args: unknown[]) => void;
  }
}

export function initAnalytics(config: AnalyticsEnvConfig = readAnalyticsEnvConfig()): void {
  if (initialized || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  initialized = true;

  if (config.gscToken) {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="google-site-verification"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'google-site-verification';
      document.head.appendChild(meta);
    }
    meta.content = config.gscToken;
  }

  if (config.ga4Id) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
    window.gtag('js', new Date());
    window.gtag('config', config.ga4Id, {
      anonymize_ip: true,
      allow_google_signals: false,
      send_page_view: false,
    });

    const gaScript = document.createElement('script');
    gaScript.async = true;
    gaScript.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(config.ga4Id)}`;
    document.head.appendChild(gaScript);
  }

  if (config.clarityId) {
    const clarityFn =
      window.clarity ||
      function (...args: unknown[]) {
        const fn = clarityFn as unknown as { q?: unknown[] };
        fn.q = fn.q || [];
        fn.q.push(args);
      };
    window.clarity = clarityFn;
    const clarityScript = document.createElement('script');
    clarityScript.async = true;
    clarityScript.src = `https://www.clarity.ms/tag/${encodeURIComponent(config.clarityId)}`;
    document.head.appendChild(clarityScript);
  }
}

export function trackEvent(
  eventName: AllowedAnalyticsEvent,
  props?: Record<string, unknown>
): void {
  const payload = buildSafeEventPayload(eventName, props);
  if (!payload || typeof window === 'undefined') return;

  if (typeof window.gtag === 'function') {
    window.gtag('event', payload.event, payload.params);
  }
}

export function trackPageView(pathname: string): void {
  const safePath = sanitizePathForAnalytics(pathname);
  trackEvent('page_view', { page_path: safePath });
}
