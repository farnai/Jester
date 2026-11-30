# JST-MAP P1 Acceptance QA Report (Wave 4 — 38 User Journey Nodes Across 5 Domain Batches)

**Scope:** Code-grounded acceptance QA across all **38 P1** nodes in `JesterControlCenter/lib/journey-map.json`, audited against current `frontend/src/`, `backend/app/`, and `tests/`.  
**Branch:** `codex/home-geometric-humanism`  
**Honesty Rule:** Every check is classified strictly (`PASS`, `PARTIAL/GAP`, `BLOCKED/NOT RUN`). External hosted dependencies (live Google/Apple OAuth consoles, production SMTP mailers, hosted DNS/analytics consent policy) are never forged as passing.

---

## Batch 4A — Entry & Auth (7 Nodes)

| Task ID | Summary Outcome | Findings & Scoped Gaps |
| :--- | :--- | :--- |
| `JST-MAP-ENTRY` | **4 PASS** | Unauth `/` redirects to `/auth/register` while preserving `location.search` UTM params (`ProtectedRoute.tsx:22`); authed routes go to Home/onboarding; `frontend/index.html` uses `lang="ka"` & Georgian title/OG (`onboardingFixesGuard.test.ts`). |
| `JST-MAP-REGISTER` | **5 PASS** | `RegisterPage.tsx:34-49` validates email, `>=6` char password, confirm mismatch; duplicate-email offers `/auth/login` & `/auth/reset-password`; error clears safely and `loading` guards double-submit (`context.tsx:119-160`). |
| `JST-MAP-OAUTH` | **2 PASS, 2 BLOCKED** | `SocialAuthButtons.tsx:15-24` invokes Supabase OAuth with `${origin}/auth/callback` and error propagation (**PASS** `#2,#3`). Live Google/Apple console credentials & existing-email account linking require hosted provider setup (**BLOCKED** `#1,#4`). |
| `JST-MAP-VERIFY` | **2 PASS, 2 BLOCKED** | `VerifyEmailPage.tsx:23-45` handles resend, loading, errors, and refresh (**PASS** `#2,#3`). Production SMTP email delivery & live expired-link click require hosted mailer (**BLOCKED** `#1,#4`). |
| `JST-MAP-CALLBACK` | **4 PASS** | `AuthCallbackPage.tsx:9-20,38-51` routes to `/onboarding` or `/`, parses URL hash/query `error_description`, shows resend/login links, and enforces 15s timeout (**PASS**). |
| `JST-MAP-LOGIN` | **4 PASS** | `LoginPage.tsx:38-73` handles bad credentials/unconfirmed email redirects, deep-link `from` restoration, and `context.tsx:94-101` clears previous user query cache on user switch (**PASS**). |
| `JST-MAP-RESET` | **2 PASS, 2 BLOCKED** | `ResetPasswordPage.tsx` enforces confirm-password & error recovery (**PASS** `#3,#4` locally); production SMTP delivery & expired email token require hosted mailer (**BLOCKED** `#1,#2`). |

---

## Batch 4B — Onboarding (9 Nodes)

| Task ID | Summary Outcome | Findings & Scoped Gaps |
| :--- | :--- | :--- |
| `JST-MAP-IDENTITY` | **5 PASS** | `BasicProfileStep.tsx` + `BirthDataOnboardingPage.tsx:160-189` + `profiles/router.py` validate trimmed names, advance to step 2, recover on `signOut` back error, and restore on refresh. |
| `JST-MAP-BIRTHTIME` | **4 PASS** | Exact/approximate/unknown save modes & `unknown -> null` enforcement verified in `validation.py:57-76`; `BirthDataOnboardingPage.tsx` & `BirthTimeStep.tsx` initialize `precision` unset (`""`) with no fake `12:00` default (`onboardingFixesGuard.test.ts`). |
| `JST-MAP-BIRTHPLACE` | **5 PASS** | `BirthPlaceStep.tsx` + `backend/app/geo/service.py` + `astrology/router.py` resolve canonical city & IANA timezone (`test_phase3a_onboarding_engine.py`, `test_calculation_validation.py` enforce `placidus_polar_error` HTTP 400). |
| `JST-MAP-CITY` | **4 PASS** | `WhereYouLiveStep.tsx` requires `currentCityId`; `profiles/router.py:180-191` validates canonical `city_id` (`invalid_city_id` 400) and persists across refresh. |
| `JST-MAP-INTERESTS` | **5 PASS** | `InterestsStep.tsx` supports KA/EN/alias filtering (`interestsFiltering.test.ts` 5/5 passed), 3–7 rules match `interests/router.py`, skip advances cleanly; `ProfileEnrichmentModule.tsx` now surfaces preload errors with retry (`setPreloadFailed(true)`) instead of silencing to `[]` (`onboardingFixesGuard.test.ts`). |
| `JST-MAP-TRAITS` | **5 PASS** | `PersonalityStep.tsx` + `ProfileEnrichmentModule.tsx` + `backend/app/enrichment/router.py` + migration `035` enforce visibility (`public`/`connections_only`/`private`) & retry/back navigation. |
| `JST-MAP-INTENTIONS` | **5 PASS** | `IntentionsStep.tsx` + `backend/app/enrichment/router.py` support catalog load, optional skip, profile updates, and keep `backend/app/compatibility/` synastry math untouched. |
| `JST-MAP-PHOTO` | **4 PASS, 1 NOT RUN** | `ProfilePhotoStep.tsx` + `backend/app/profiles/photos.py:58-78,115-153` enforce 5 MB / MIME limits, PIL WEBP re-encode strips EXIF/GPS, skip is supported, `authorize_profile` blocks unauthorized viewers (**PASS** `#1,#3,#4,#5`). Interrupted upload mid-network check marked **NOT RUN** interactively. |
| `JST-MAP-RESUME` | **4 PASS** | `BirthDataOnboardingPage.tsx:130-147` & `ProtectedRoute.tsx:44` enforce prerequisite resume across all 8 steps, `ProfileEnrichmentModule.tsx` persists Step 6 `subStage` in `sessionStorage` across refresh (`onboardingFixesGuard.test.ts`), and completed users cannot return to `/onboarding`. |

---

## Batch 4C — Home & Self (8 Nodes)

| Task ID | Summary Outcome | Findings & Scoped Gaps |
| :--- | :--- | :--- |
| `JST-MAP-HOME` | **4 PASS** | `HomePage.tsx:14-83` runs independent queries (`daily`, `personalCatalog`, `newPeople`) with independent loading/error/empty cards and Georgian responsive layout. |
| `JST-MAP-DAILY` | **5 PASS** | `HomeDailyEnergy.tsx` displays `real_transit` vs cosmic background badges, timezone-aware date/transit resolution (`backend/app/interpretation/router.py`, `test_daily_energy_content.py` 4/4 passed), Share card + Ask Jester AI drawer (`JST-007`), and silent clipboard fallback. |
| `JST-MAP-WEEKLY` | **5 PASS** | `HomeDailyEnergy.tsx:315-558` + `weekly_energy.py` + `wallet/service.py` handle locked teaser, ISO week boundaries, atomic 5-star unlock (`spend_stars_and_entitle` idempotent on repeat), and insufficient-balance errors (`test_weekly_energy_content.py` 3/3 passed). |
| `JST-MAP-GUIDANCE` | **4 PASS** | `HomeDoDont.tsx` + `daily_energy_tags.json` render Do/Don't guidance gracefully on missing arrays, long Georgian labels, and match active daily archetype. |
| `JST-MAP-INSIGHTS` | **5 PASS** | `HomePersonalInsights.tsx` + `personal_catalog.py` handle accordion expand/collapse, unknown birth time omissions (Ascendant/Houses omitted cleanly), wallet balance invalidation on unlock, and layer share cards. |
| `JST-MAP-NEWPEOPLE` | **5 PASS** | `HomeNewPeople.tsx` + `backend/app/discovery/router.py` exclude self, blocked, undiscoverable, and `<18` users, handle empty lists, portrait monograms, and `/people/:id` links (`test_discovery.py` 5/5 passed). |
| `JST-MAP-SHARE` | **5 PASS** | `ShareCardModal.tsx` renders Georgian `Noto Sans Georgian` onto `1080x1080` PNG canvas, handles `AbortError` cancel without counting success (`analytics` only tracks button click; `share.ts` checks `AbortError`), excludes all private birth/coordinate fields. |
| `JST-MAP-ME` | **6 PASS** | `MePage.tsx` loads profile + safe astro + natal observations, supports edit/save (`PUT/PATCH`), recalculation error handling, unknown birth time display, long Georgian text wrapping, and settings safety card (`JST-010`). |

---

## Batch 4D — Discovery, People & Connections (7 Nodes)

| Task ID | Summary Outcome | Findings & Scoped Gaps |
| :--- | :--- | :--- |
| `JST-MAP-DISCOVER` | **4 PASS, 1 PARTIAL/GAP** | `DiscoverPage.tsx` clears filters, handles empty/exhausted states, preserves filter `searchParams` via `returnTo`, and backend excludes self/blocked/hidden/underage (`test_discovery.py` + `test_discovery_deck.py` 8/8 passed). **GAP:** `order='newest'` keyset cursor parity noted for regression watch in `DiscoverPage` vs `HomePage`. |
| `JST-MAP-DECK` | **6 PASS** | `DiscoverSwipeCard.tsx:18-58` separates vertical scroll from horizontal pointer drag (`Math.abs(dx) > Math.abs(dy) * 1.5`), tap cycles photos cleanly, keyboard `ArrowLeft`/`ArrowRight` supported, confirmation modal prevents accidental sends (`ConnectionActions.tsx`). |
| `JST-MAP-PERSON` | **6 PASS** | `PersonProfilePage.tsx:15-16,78-80` redirects invalid UUID to `/discover`, displays self-badge, turns 403/404/blocked into `PrivacySafeNotFoundState`, isolates gallery/interest queries, preserves `returnTo`, and never shows raw birth data; includes `ReportUserModal` (`JST-010`). |
| `JST-MAP-GALLERY` | **6 PASS** | `SocialIdentity.tsx` + `backend/app/profiles/photos.py` enforce owner-only reorder/upload/delete (`photo_limit_reached` at 6, 5 MB limit, MIME checks, network error recovery; `test_social_profiles.py` 7/7 passed). |
| `JST-MAP-CONNECTIONS` | **6 PASS** | `ConnectionsPage.tsx` + `backend/app/connections/router.py` enforce idempotent pending requests, accept/decline/cancel/remove/block transitions, block chat cutoff, `unblock` does NOT auto-restore `accepted`, and advisory lock serializes concurrent actions. |
| `JST-MAP-WHY` | **5 PASS** | `WhyPage.tsx` + `comparisons/router.py` enforce connection gate (stranger/pending 403, blocked 404, accepted 200), missing birth data 404, intention-aware copy, and starter handoff to `/chat/:id?starter=...` prefilling composer without auto-sending. |
| `JST-MAP-COMPARE` | **5 PASS** | `ComparePage.tsx` + `comparisons/router.py` reject self-compare (`400`), hide blocked/hidden targets (`404`), distinguish preview vs accepted detail, invalidate caches via `SocialSync`, and share `/people/:id/why` semantics (`test_runtime_e2e_integration.py` 9/9 passed). |

---

## Batch 4E — Messaging, Wallet, Shell & Ops (7 Nodes)

| Task ID | Summary Outcome | Findings & Scoped Gaps |
| :--- | :--- | :--- |
| `JST-MAP-MESSAGES` | **5 PASS** | `MessagesPage.tsx` + `conversations/router.py` + `SocialSync.tsx` handle empty inbox, latest-activity ordering, unread badges cleared upon active chat read, immediate removal on block/remove, and `online`/`visibilitychange` reconnect refresh. |
| `JST-MAP-NOTIFICATIONS` | **5 PASS** | `NotificationsPage.tsx` & `AppShell.tsx` share `["notifications", user?.id]` React Query cache (`unreadCount` updates immediately on read & realtime `INSERT` invalidates cache), `daily_energy` routes directly to `/`, and `context.tsx` clears cache on logout (`onboardingFixesGuard.test.ts`). |
| `JST-MAP-WALLET` | **5 PASS** | `WalletModal.tsx` + `useWallet.ts` + `backend/app/wallet/service.py` distinguish load errors from zero balance, read server pricing, serialize concurrent unlocks via DB constraints (`test_stars_concurrent_purchases.py` 4/4, `test_stars_wallet.py` 5/5 passed), and align with `DEC-4` (no live money intake). |
| `JST-MAP-LOGOUT` | **4 PASS** | `AppRoutes.tsx:28-47` (`LogoutHandler`) supports retry on `signOut` failure, `context.tsx:99` runs `queryClient.clear()`, `SocialSync.tsx:46-51` unsubscribes Supabase realtime channel and clears interval timer cleanly. |
| `JST-MAP-SHELL` | **6 PASS** | `HomeNavigation.tsx` & `AppRoutes.tsx` implement 5 primary destinations, mobile safe-area padding (`48px` min-height), `from` deep-link restore, legacy redirects, wildcard `* -> /`, and Escape-key dismissal on modals (`ShareCardModal`, `WalletModal`, `ReportUserModal`). |
| `JST-MAP-SUPPORT` | **3 PASS, 1 PARTIAL/GAP** | In-app `ReportUserModal.tsx` + `AccountSafetyCard.tsx` + `/v1/support/*` handle moderation reports (adult gate) and non-destructive deletion requests (`test_support_moderation_and_deletion.py` 2/2 passed). **GAP (#1):** Blocked/locked-out users who cannot sign in rely on documented `support@jester.ge` (`JST-016`) until public unauthenticated help route is added. |
| `JST-MAP-ANALYTICS` | **4 PASS, 1 PARTIAL/GAP** | `frontend/src/core/analytics/analytics.ts` strips all PII/birth/coord/chat fields (`analytics.test.ts` 4/4 passed), prevents retry inflation on `daily_energy_share`, sets `anonymize_ip: true`, and `data-clarity-mask="true"` masks auth/onboarding/P2P chat/JesterAI forms (**PASS** `#1-#4`). **GAP (#5):** Cookie/telemetry consent banner UI not implemented yet (currently gated via deploy env IDs). |
