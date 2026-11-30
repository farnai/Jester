# JST-013 — Closed Smoke QA Summary & Launch Evidence Package

**Task:** `JST-013` — დახურული smoke QA და საჯარო გაშვების გადაწყვეტილება  
**Owner:** Founder (Approval) | **Branch:** `codex/home-geometric-humanism`  
**Depends On:** `JST-011`, `JST-014`, `JST-015`

---

## 1. Consolidated Smoke QA Matrix Across Launch Pillars

| Launch Pillar | Evidence & Test Coverage | Outcome |
| :--- | :--- | :--- |
| **Auth & Session Boundaries** | `test_jwt_verification.py` (9), `test_phase2_auth_lifecycle.py` (18), `JST-MAP-LOGIN/CALLBACK/LOGOUT` | **PASS** (local/test stack); hosted SMTP & OAuth consoles flagged below |
| **18+ Enforcement & Onboarding** | `test_age_gate_social_enforcement.py` (8), `test_onboarding_completion_boundary.py` (2), `test_phase3a_onboarding_engine.py` (15), `birthDateUtils.test.ts` (13), `onboardingFixesGuard.test.ts` (3) | **PASS** (resolved `FinishStep` `interestsCount` sync, `BirthTimeStep` unset default, & Step 6 `subStage` resume) |
| **Deterministic Astrology & Daily/Weekly Energy** | `tests/astrology/*`, `tests/compatibility/*`, `test_daily_energy_content.py` (4), `test_weekly_energy_content.py` (3) | **PASS** |
| **JesterAI Gateway & 3+5 Quotas** | `test_ai_gateway.py` (4), `test_closed_integration_jst014.py` (1), `JesterAI` full suite (47) | **PASS** |
| **Discovery, Profiles, Connections & Chat** | `test_discovery.py` (5), `test_discovery_deck.py` (3), `test_social_profiles.py` (7), `test_conversations.py` (5), `test_messaging_wave4.py` (5) | **PASS** (1 transient timing flake observed once under full multi-suite load, passed `5/5` standalone and `436/436` on re-verification) |
| **Moderation, Reports & Deletion Requests** | `test_support_moderation_and_deletion.py` (2), `ReportUserModal.tsx`, `AccountSafetyCard.tsx` | **PASS** |
| **Analytics Masking & Production Isolation** | `analytics.test.ts` (4), `internalRoutesIsolation.test.ts` (1), `test_production_guardrails.py` (3) | **PASS** |
| **Brand Voice Corpus & API Contract Parity** | `test_brand_voice_30_ka.py` (1), `test_api_contract_parity_jst015.py` (2), `colorTokensGuard.test.ts` (1) | **PASS** |

---

## 2. Explicit Pre-Launch External Items Requiring Hosted / Physical Verification

1. **Production SMTP Delivery (`JST-MAP-VERIFY`, `JST-MAP-RESET`):** Live email delivery, SPF/DKIM/DMARC, and production domain callback URLs must be smoke-tested on the target hosted environment.
2. **Google & Apple OAuth Consoles (`JST-MAP-OAUTH`):** Configure production Client IDs/Secrets and verified `/auth/callback` redirect URIs in Supabase Auth dashboard.
3. **Physical Mobile Device Smoke Pass (`JST-MAP-CHAT` #6, `JST-015`):** Verify iOS Safari & Android Chrome virtual keyboard behavior in `/chat/:conversation_id` and `48px` mobile nav bar.
4. **Production Telemetry & Monitoring Env Vars (`JST-011`, `JST-012`):** Populate `VITE_GA4_MEASUREMENT_ID`, `VITE_CLARITY_PROJECT_ID`, `VITE_GSC_VERIFICATION_TOKEN`, and backend `SENTRY_DSN` in hosted secrets, plus ensure standalone `JesterAI` service runs with persistent `SQLite*`/DB store and `require_jwt=True`.
5. **Founder UI Approval (`JST-003`, `JST-004`, `JST-008`):** Confirm visual direction and 30 Georgian brand-voice texts. (Previously flagged UX items `FinishStep` `interestsCount` sync, `BirthTimeStep` default state, `/` query param preservation, `ProfileEnrichmentModule` Step 6 resume/preload error handling, and `AppShell` unread badge sync have now been fixed & tested via `onboardingFixesGuard.test.ts`.)
