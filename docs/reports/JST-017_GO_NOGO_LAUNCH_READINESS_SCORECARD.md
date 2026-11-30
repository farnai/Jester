# JST-017 — Go / No-Go Launch Readiness Scorecard

**Task:** `JST-017` — Go / No-go და საჯარო გაშვება  
**Branch:** `codex/home-geometric-humanism`  
**Recommendation:** **CONDITIONAL GO** — All engineering, security, QA audit, ops runbook, and Launch Control artifacts are delivered in `Review`; **NO production deployment has been executed**, pending Founder `Done` sign-off and hosted environment credential wiring.

---

## 1. Launch Gate Readiness (`GATE-0` – `GATE-8`)

| Gate | Title | Linked Tasks | Engineering / QA Status | Pre-Deploy Sign-Off Needed |
| :--- | :--- | :--- | :--- | :--- |
| **GATE-0** | ფუნქციური მზადყოფნა | `JST-001`, `JST-007` | **Ready for Review** — `/v1/ai/*`, Daily Energy Share + Ask Jester Drawer built & verified | Founder approval on scope (`DEC-1..6`) |
| **GATE-1** | უსაფრთხოება და კონფიდენციალურობა | `JST-009`, `JST-010`, `JST-MAP-BIRTHDATE/VISIBILITY/INTERNAL` | **Ready for Review** — 18+ server gate, `/v1/support/*`, `/debug` & `inspector-data` prod `403`, non-destructive deletion queue verified | Founder `Review -> Done` |
| **GATE-2** | JesterAI ინტეგრაცია | `JST-005`, `JST-006`, `JST-MAP-AI`, `JST-MAP-AI-GIFT` | **Ready for Review** — JWT `sub`, PII sanitizer, 3+5 quota, idempotency, refund verified | Wire persistent `SQLite*` & `require_jwt=True` in hosted `JesterAI` runner |
| **GATE-3** | მობილური UX | `JST-015`, `JST-002`, `JST-003`, `JST-004` | **Ready for Review** — 74-route API parity & CSS audit verified | Visual + 1 physical iOS/Android chat keyboard pass |
| **GATE-4** | ტესტირება | `JST-013`, `JST-014`, `45 x JST-MAP-*` | **Ready for Review** — 436+ Jester tests, 47 JesterAI tests, 24 frontend tests passing | Hosted OAuth/SMTP smoke test |
| **GATE-5** | ჰოსტინგი და deployment | `JST-011` | **Ready for Review** — prod guardrails, internal route isolation, runbook written | Hosted DNS / TLS / env provisioning by Operator |
| **GATE-6** | მონიტორინგი და აღდგენა | `JST-011` | **Ready for Review** — `pg_dump` rehearsal passed (`29` tables, `41` RLS policies), rollback plan & `SENTRY_DSN` hook ready | Supply production `SENTRY_DSN` & scheduled backups |
| **GATE-7** | ანალიტიკა | `JST-012`, `JST-MAP-ANALYTICS` | **Ready for Review** — PII-safe GA4/Clarity/GSC wrapper & `data-clarity-mask="true"` verified | Supply `VITE_GA4_*` / `VITE_CLARITY_*` / `VITE_GSC_*` + decide cookie banner policy |
| **GATE-8** | მომხმარებლის მხარდაჭერა | `JST-016`, `JST-MAP-SUPPORT` | **Ready for Review** — `support@jester.ge` SLA matrix, triage SOP & deletion checklist documented | Confirm `support@jester.ge` mailbox routing |

---

## 2. Release Gate Compliance Summary

- **Zero User Data Deleted:** Verified across all migrations (`036` additive only) and tests.
- **No Unauthorized `main` Merge / Prod Deploy:** All work remains cleanly staged on `codex/home-geometric-humanism` (and JesterAI feature branch `feat/jst005-jst006-security-and-quotas`); zero deployment commands triggered.
- **Launch Control Status:** Pending Founder review of all **62/62** tasks in `შესამოწმებელი` (`Review`).
