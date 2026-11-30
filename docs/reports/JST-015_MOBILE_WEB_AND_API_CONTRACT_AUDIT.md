# JST-015 — Mobile Web & API Contract Parity Audit Report

**Task:** `JST-015` — მობილური ვებისა და API კონტრაქტების შემოწმება  
**Branch:** `codex/home-geometric-humanism`  
**Scope:** Automated parity check between frontend API client calls (`frontend/src/core/api/endpoints.ts`) and FastAPI OpenAPI schema routes, error envelope consistency (`frontend/src/core/api/client.ts` ↔ `backend/app/core/errors.py`), mobile viewport responsive CSS rules, and Georgian text overflow safety.

---

## 1. API Contract Parity Results

- **Automated Verification:** `tests/backend/test_api_contract_parity_jst015.py`
- **Registered OpenAPI Paths Audited:** `74` routes (`/healthz` + `73` `/v1/*` routes)
- **Result:** **PASS (`2/2` assertions passed)**
  - Every `/v1/...` endpoint called across `discovery`, `users`, `profiles`, `astrology`, `interests`, `personality`, `intentions`, `compatibility`, `conversations`, `notifications`, `interpretations`, `wallet`, `inspector`, `geo`, `ai`, and `support` in `frontend/src/core/api/endpoints.ts` resolves cleanly to a registered FastAPI route.
  - `ApiClientError` in `frontend/src/core/api/client.ts` parses the canonical backend error envelope `{"error": {"code": ..., "message": ...}}` (`errorData?.error?.code`, `errorData?.error?.message`) and preserves `data` for structured responses such as HTTP `402` (`QUOTA_EXCEEDED`).

---

## 2. Mobile-Web Viewport, Touch Targets & Georgian Overflow Audit

- **HTML Viewport & Locale (`frontend/index.html`):**
  - `<html lang="ka">`
  - `<meta name="viewport" content="width=device-width, initial-scale=1.0" />`
- **Touch Target Verification (`>= 44px / 48px`):**
  - `frontend/src/modules/home/home.css` & `homeEditorial.css`: `.home-mobile-tab`, `.home-icon-button`, `.home-account-trigger` enforce `min-height: 48px`; interactive drawers/chips enforce `min-height: 44px`.
  - `frontend/src/modules/chat/messaging.css` & `discover/discovery.css`: interactive buttons enforce `min-height: 44px`+.
  - `frontend/src/modules/ai/jester-ai.css`: added `@media (max-width: 480px)` stacking composer layout, `min-height: 44px` submit button, and `overflow-wrap: anywhere` for long Georgian words.
- **Responsive Breakpoints Verified:**
  - Extra-small mobile (`<= 359px`, `<= 360px`, `<= 380px`): `registration.css`, `home.css`.
  - Mobile (`<= 480px`, `<= 700px`, `<= 760px`, `<= 768px`, `<= 992px`, `<= 999px`): `homeRebuild.css`, `person-profile.css`, `messaging.css`, `discovery.css`, `jester-ai.css`.
  - `frontend/src/modules/auth/login.css`: `overflow-x: hidden` guards against horizontal mobile scroll.
- **Residual Polish Note (Non-Blocking):**
  - During `vite build`, Vite emits a chunk-size advisory (`index-*.js` ~824 kB) that can be optimized post-launch with lazy route splitting (`React.lazy`), without blocking launch contracts.

---

## 3. Build & Frontend Verification

- `npm --prefix frontend test` -> **24 passed** (`analytics.test.ts`, `internalRoutesIsolation.test.ts`, `birthDateUtils.test.ts`, `colorTokensGuard.test.ts`, `interestsFiltering.test.ts`)
- `npm --prefix frontend run build` -> **Exit 0** (`tsc && vite build`, 215 modules transformed)
