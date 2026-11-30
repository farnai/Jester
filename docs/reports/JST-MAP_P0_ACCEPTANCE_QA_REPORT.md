# JST-MAP P0 Acceptance QA Report (Wave 3 — 7 Critical User Journey Nodes)

**Scope:** Code-grounded & test-verified acceptance QA across all **7 P0** nodes in `JesterControlCenter/lib/journey-map.json`.  
**Branch:** `codex/home-geometric-humanism`  
**Honesty Standard:** Every criterion is marked individually as `PASS`, `FAIL`, `BLOCKED`, or `NOT RUN` with concrete repository paths and test evidence. No real user data modified.

---

## Summary Table

| Task ID | Route / Surface | Criteria Outcome | Flagged Follow-up / Gap |
| :--- | :--- | :--- | :--- |
| `JST-MAP-BIRTHDATE` | `/onboarding/birth-data · 2/8` | **5 PASS** | None |
| `JST-MAP-FINISH` | `/onboarding/birth-data · 8/8` | **5 PASS** | Fixed: `BirthDataOnboardingPage.tsx` now syncs `selectedInterests` after Step 6 enrichment (`onInterestsChange` + `API.interests.getMyInterests()`) |
| `JST-MAP-VISIBILITY` | `/me · ხილვადობა` | **5 PASS** | None |
| `JST-MAP-CHAT` | `/chat/:conversation_id` | **5 PASS, 1 NOT RUN** | Criterion #6 (physical iOS/Android hardware keyboard test) requires real mobile device QA |
| `JST-MAP-AI` | `/ai` & Daily Energy Drawer | **6 PASS** | Ensure prod startup of `JesterAI` wires `SQLiteQuotaService` + `SQLiteConversationStore` / `require_jwt=True` |
| `JST-MAP-AI-GIFT` | JesterAI 3+5 Quota State | **6 PASS** | None |
| `JST-MAP-INTERNAL` | Internal QA / Debug Routes | **4 PASS** | Hardened `/v1/interpretations/inspector-data` prod `403` guard during Wave 3 |

---

## Detailed Criterion-by-Criterion Results

### 1. `JST-MAP-BIRTHDATE` (`/onboarding/birth-data · 2/8`)
1. Exact 18th birthday accepted: **PASS** — `frontend/src/shared/ui/birthDateUtils.ts` + `birthDateUtils.test.ts` (13/13 passed); `backend/app/astrology/validation.py:38`.
2. Feb 29 leap year & future dates: **PASS** — leap-year rules & future-date rejection verified in `birthDateUtils.test.ts` (cases 9, 11) and `validation.py:24`.
3. Incomplete date blocked: **PASS** — `BirthDateStep.tsx:116` disables submit when incomplete; partial-date guard verified in `birthDateUtils.test.ts` (case 8).
4. Backend rejects bypass: **PASS** — `validation.py:38-44` (`underage_user`, HTTP 400); `test_age_gate_social_enforcement.py` (8/8 passed).
5. Refresh & back navigation: **PASS** — `BirthDataOnboardingPage.tsx:108,467` restores persisted `birth_date`.

### 2. `JST-MAP-FINISH` (`/onboarding/birth-data · 8/8`)
1. Missing required field rejected: **PASS** — `POST /v1/profiles/me/complete-onboarding` in `backend/app/profiles/router.py:245-266` calls `validate_onboarding_completion`; verified by `test_onboarding_completion_boundary.py` (2/2 passed).
2. Jump back to missing step: **PASS** — `FinishStep.tsx:53-61` maps missing `first_name`/`last_name` (step 1), `birth_date` (2), `birth_city_id` (4), `current_city_id` (5).
3. Finish with unknown birth time: **PASS** — `FinishStep.tsx:68` & `backend/app/astrology/validation.py:64` accept `unknown` precision cleanly.
4. Repeat submit guard: **PASS** — `FinishStep.tsx:40` sets `submitting=true` and `BirthDataOnboardingPage.tsx` disables fieldset during save.
5. Query cache & `interestsCount` sync: **PASS** — `BirthDataOnboardingPage.tsx:333-338` invalidates `profile`, `birth-data`, `astrology` and navigates to `/`, AND `ProfileEnrichmentModule.tsx` / `handleStep6EnrichmentComplete` syncs `selectedInterests` via `onInterestsChange` and fresh `API.interests.getMyInterests()` (`onboardingFixesGuard.test.ts`).

### 3. `JST-MAP-VISIBILITY` (`/me · ხილვადობა`)
1. Disable discoverability visible to other session: **PASS** — `MePage.tsx:479` persists `is_discoverable`; `profiles/router.py:302`, `photos.py:37`, `discovery/router.py` filter `is_discoverable = true`; verified by `test_messaging_wave4.py` and `test_social_profiles.py` (7/7 passed).
2. Old URL & cache behavior: **PASS** — `PersonProfilePage.tsx:78` renders `PrivacySafeNotFoundState` on 403/404; backend enforces server-side 404.
3. Private media direct URL: **PASS** — `backend/app/profiles/photos.py:32-40` (`authorize_profile`) enforces adult + discoverability + non-blocked on `/v1/profiles/{owner}/photos*` including content proxy; verified by `test_social_profiles.py`.
4. Mutual block enforcement: **PASS** — `public.is_user_blocked` enforced across profiles, photos, discovery, comparisons, connections, conversations.
5. Cache reset on logout: **PASS** — `frontend/src/core/auth/context.tsx:99` runs `queryClient.clear()` whenever `nextId !== activeUserId.current` and clears user state.

### 4. `JST-MAP-CHAT` (`/chat/:conversation_id`)
1. Send & receive response: **PASS** — `ChatPage.tsx:41-56`, `test_conversations.py` (5/5 passed).
2. Network retry does not duplicate: **PASS** — `client_nonce` idempotency in `ChatPage.tsx:28,54`, verified concurrently in `test_messaging_wave4.py`.
3. Older history scroll: **PASS** — `useInfiniteQuery` + `olderAnchor` preservation in `ChatPage.tsx:31-36,74-77`; `test_messaging_wave4.py` pagination verified.
4. Background message not marked read: **PASS** — `ChatPage.tsx:24,58,63` requires `visible && atBottom` before `API.conversations.markRead`.
5. Block / send race: **PASS** — `backend/app/conversations/router.py:14-26` uses `FOR UPDATE OF connection` checking `status == 'accepted'` and `blocked_by IS NULL`.
6. iOS / Android hardware keyboard: **NOT RUN** — `ChatPage.tsx:80-94` implements `window.visualViewport` resize/scroll listeners and `.chat-keyboard-open`, but physical mobile hardware check is `NOT RUN` (desktop environment).

### 5. `JST-MAP-AI` (`/ai` & Daily Energy Drawer)
1. Identity derived from JWT: **PASS** — `backend/app/ai_gateway/router.py` uses `get_current_user`; `JesterAI/backend/routes.py` verifies JWT `sub`; verified by `test_ai_gateway.py` (4/4) & `JesterAI` `test_jst005_jst006_security_and_quotas.py` (5/5).
2. Other user's conversation forbidden: **PASS** — owner binding verified (`403`) in `JesterAI/backend/routes.py`.
3. Context allowlist: **PASS** — `sanitize_context_dict` + `birth_date=None` verified in `test_ai_gateway.py` & `JesterAI/tests/test_user_context.py`.
4. Provider timeout & retry: **PASS** — 503 `ai_service_unavailable` in `ai_gateway/router.py`; idempotency & refund in `JesterAI`.
5. Gift once & restart persistence: **PASS** — `SQLiteQuotaService` + `SQLiteConversationStore` verified (`47/47` in `JesterAI`); note: production launch config of standalone `JesterAI` service must wire `SQLite*` (or DB) & `require_jwt=True` rather than default `create_app()` in-memory dev harness.
6. Sarcasm without humiliation: **PASS** — `JesterAI/persona/forbidden.yaml` + `brand_voice_30_ka.json` (`test_brand_voice_30_ka.py`).

### 6. `JST-MAP-AI-GIFT` (JesterAI 3+5 Quota State)
1. Initial 3 questions: **PASS** — verified in `test_closed_integration_jst014.py` & `JesterAI` (`47/47`).
2. Concurrent requests: **PASS** — atomic lock reservation + `idempotency_key` in `SQLiteQuotaService` & `InMemoryQuotaService`.
3. Refund on failed response: **PASS** — `/api/quota/{user_id}/refund` + automatic refund on LLM failure verified in `JesterAI`.
4. Gift never repeats: **PASS** — `gift_claimed` one-time guard verified in `JesterAI`.
5. No invented real-world events: **PASS** — probabilistic epistemic disclaimer present in `HomeDailyEnergy.tsx:296-304` and corpus.
6. No fake checkout after limit: **PASS** — `JesterAiChatPanel.tsx` displays clear post-3+5 limit notice ("მალე" per `DEC-4`).

### 7. `JST-MAP-INTERNAL` (Internal Debug/QA Isolation)
1. Debug aliases on prod build: **PASS** — gated behind `ENABLE_INTERNAL_ROUTES` in `frontend/src/navigation/AppRoutes.tsx:66-92`; verified by `internalRoutesIsolation.test.ts` and `npm --prefix frontend run build`.
2. Anonymous & logged-in user isolation: **PASS** — `DebugBar.tsx:11` requires `import.meta.env.DEV`; non-DEV builds fall through to `<Navigate to="/" replace />`.
3. Private endpoint server guard: **PASS** — `backend/app/astrology/debug.py:31` AND `backend/app/interpretation/router.py:1080` both raise `403` when `ENV == "production"`; verified by `test_production_guardrails.py` (3/3 passed).
4. Zero internal links in navigation: **PASS** — `HomeNavigation.tsx:9-15` exposes only `/`, `/discover`, `/connections`, `/messages`, `/me`.
