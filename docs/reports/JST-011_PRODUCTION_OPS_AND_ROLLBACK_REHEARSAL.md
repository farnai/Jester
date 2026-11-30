# JST-011 — Production Hosting, Backup & Rollback Rehearsal Report

**Task:** `JST-011` — Production hosting, backup და rollback რეპეტიცია  
**Scope:** Public vs Internal route isolation, environment separation, error monitoring readiness, non-destructive backup/restore rehearsal, and rollback runbook.  
**Authorization Gate:** No production deployment or destructive database operation was performed.

---

## 1. Public vs Internal Route Matrix

### Frontend (`frontend/src/navigation/AppRoutes.tsx`)
Internal QA, debug, and design lab routes are gated behind `ENABLE_INTERNAL_ROUTES = import.meta.env.DEV || import.meta.env.VITE_ENABLE_INTERNAL_ROUTES === "true"`. In standard production builds (`DEV === false`), they fall through to `<Navigate to="/" replace />`:
- `/visual-lab`, `/__lab` — Internal only
- `/__debug/backend-audit`, `/__lab/backend-audit`, `/debug/backend-audit` — Internal only
- `/smoke-test`, `/ux-test` — Internal only
- `/content-inspector`, `/inspector` — Internal only
- Public routes: `/auth/register`, `/auth/login`, `/auth/reset-password`, `/auth/callback`, `/auth/verify-email`
- Protected 18+ product routes: `/`, `/discover`, `/people/:id`, `/people/:id/why`, `/compare/:id`, `/connections`, `/messages`, `/chat/:conversation_id`, `/me`, `/notifications`, `/ai`

### Backend (`backend/app/main.py`)
- When `ENV=production`, `create_app()` disables `/openapi.json`, `/docs`, and `/redoc` (returns HTTP `404`).
- `validate_production_security(settings)` fails closed on startup if `"*"` appears in `CORS_ORIGINS` or `ALLOWED_HOSTS`, or if `SUPABASE_URL` / `DATABASE_URL` points to `127.0.0.1` / `localhost`.

---

## 2. Environment Separation

| Environment | Purpose | Supabase / PostgreSQL Port | Env File | Destructive Policy |
| :--- | :--- | :--- | :--- | :--- |
| `development` | Local product work | `54321` / `54322` | `.env` | Strictly forbidden (`AGENTS.md`) |
| `test` | Isolated `pytest` execution | `54421` / `54422` | `.env.test` | Fail-closed isolated (`tests/conftest.py`) |
| `production` | Hosted deployment | Remote TLS DB / JWKS | Cloud secret store | Strictly read-only/append migrations |

---

## 3. Error Monitoring & Health Checks

- **Liveness:** `GET /healthz` (`backend/app/api/health.py`)
- **Readiness & Schema Verification:** `GET /v1/health` (validates PostgreSQL connectivity and schema identity via `verify_database_identity`)
- **Error Tracking Hook:** `SENTRY_DSN` configured in `backend/app/config.py` (`Settings.SENTRY_DSN`), ready for production DSN injection without storing secrets in repository code.
- **Structured Error Envelope:** Global `jester_exception_handler` in `backend/app/core/errors.py` guarantees consistent `{"error": {"code": ..., "message": ...}}` responses without stack trace leakage.

---

## 4. Non-Destructive Backup & Restore Rehearsal (Isolated TEST DB `:54422`)

- **Command Executed:** `docker exec supabase_db_jester_test pg_dump -U postgres --schema=public --schema-only`
- **Verified Artifact Summary:** `200,496 bytes`, `29` `CREATE TABLE public.*` statements, `41` `CREATE POLICY` statements captured cleanly.
- **Verification Tests:**
  - `pytest tests/backend/test_production_guardrails.py tests/backend/test_cors_and_openapi.py` -> `4 passed`
  - `npm --prefix frontend test` -> `24 passed` (includes `internalRoutesIsolation.test.ts`)

---

## 5. Production Rollback Runbook

1. **Application Rollback (Frontend / Backend / JesterAI):**
   - Pin deployment artifact or container tag to the previous known-good release SHA.
   - Re-verify `/healthz`, `/v1/health`, and JesterAI `/api/health` before reopening traffic.
2. **Database Migration Policy:**
   - All schema migrations (`supabase/migrations/001..036+`) are additive and idempotent (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`).
   - Application rollbacks run cleanly against additive columns/tables without destructive down-migrations.
3. **Backup Restoration Procedure (Target Isolated Recovery DB First):**
   - Restore latest point-in-time snapshot or encrypted logical backup into a fresh staging recovery DB, run `verify_database_identity()`, verify row counts on `auth.users`, `public.profiles`, `public.birth_data`, `public.wallets`, and only then swap connection string.
