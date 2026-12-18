# JESTER — Product & Frontend Architecture v1.2

**Date:** 2026-10-18; reconciled with source 2026-12-18  
**Status:** Founder-directed architecture for **local-only development**; product decisions distinguished from proposals and implementation state.  
**Source basis:** October 2026 JESTER Frontend Product Inventory, Product/Marketing Foundation, the approved JESTER brand direction, Founder feedback on Home, and Architecture v1.1. **Not a claim that all planned changes are already implemented in code.**

---

## 0. What Changed from v1.1

1. **Environment:** Only a local development instance is running. There is no deployed product or real production user base. Existing data are development/test fixtures; do not describe them as real customers. There may still be local accounts with unknown DOB; do not assume specific ages without checking.
2. **Git:** Local changes follow repository governance. Commits and remote pushes require explicit user authorization; this document does not provide standing push permission. Preserve secrets, avoid force-pushing or rewriting history, and never commit `.env`, generated test fixtures, credentials or large unlicensed image assets.
3. **18+:** First **public** MVP will be for 18+ users (approved policy). Server-side eligibility is now enforced on social endpoints and in Discover (section 9).
4. **Immediate Work:** Move from repeated audits and generic Dashboard redesigns to real coherent, modern React visual design. This was the October plan for **Wave 1: Application Shell + Home**. Visual design has since been [reopened](../design/README.md). Prepare the component patterns / contracts needed for Discover, Person and ME. Do not try to implement every subsystem in one unbounded run.
5. **No Production Migrations / Deploy:** Local database migrations may be made with informed, scoped changes and tests; no destructive reset unless explicitly needed for dev fixtures, with backup/confirmation and clear reporting. Git push is **not** the same as public production launch.

---

## 1. Product Thesis

**JESTER = People Discovery + Relationship Intelligence + Communication.** It is not a dating clone and not a horoscope portal. User journey: **ME → YOU → US → MORE PEOPLE**. Its distinctiveness is that it makes social discovery emotionally compelling, helps people communicate, and offers optional, privacy-safe explanations of its astrological interpretation.

Astrology is **secondary in visual hierarchy but central to explanation provenance**. Mathematical chart/aspect calculation is distinct from scientifically validated personality assessment; don't present derived narrative as psychological fact. An interpretation must have a valid source rule and show the appropriate "რატომ ამბობს ამას JESTER?" pathway without exposing private birth data or exact longitudes.

---

## 2. Five Main User Destinations

| Destination | Existing route | Core user question | Primary interaction |
|---|---|---|---|
| **Home** | `/` | What is worth seeing or doing now? | Open one useful insight or meaningful social action |
| **Discover** | `/discover` | Who could be interesting to meet? | Open real person profile, optionally filter |
| **Connections** | `/connections` | Who is in my circle / awaiting a response? | Manage request / open existing relationship |
| **Messages** | `/messages` | Which conversations can I continue? | Open actual conversation thread |
| **ME** | `/me` | What can others see, and what can I discover about myself? | Edit own profile / explore grounded self insight |

Contextual pages: `/people/:id`, `/compare/:id`, `/people/:id/why`, `/chat/:conversation_id`; auth and onboarding routes remain separate. Mobile navigation must not merely shrink desktop nav.

---

## 3. UX Priority Model

**Home is a curated entry point, not a component catalogue.** Clear hierarchy: one narrative hero / one main CTA, one contextual relationship or inbox module, one visually rich discovery preview. Avoid repeating the same person or the same generic paragraph in multiple sections. Use only real returned data and real evidence; handle zero-connection / sparse / empty states deliberately. Displaying a score without explaining it is not a satisfying interaction. How people are shown is an [open design question](../design/README.md).

**Discover is photo-/interest-first.** Profile imagery, identity, city and common interests are primary. Astrology is a soft optional second layer; no synastry calculation for all discoverable users, only for the current page. Discover implements bounded server pagination, city and shared-interest filtering; personalized ranking remains a target specification.

**Person profile** = photo gallery, public identity, bio, city, interests, human conversation context, then safe astrology and compare preview. Connection request is easy to find; accepted state enables chat / deeper Why; blocking must remain safe.

**ME** = public presentation editing (avatar/gallery, interests, bio, privacy) separated from self interpretation; don't confuse editing a profile with reading natal analysis.

**Messages** = true inbox from conversations endpoint (as supported), not an ersatz list of accepted connections.

---

## 4. Visual Language

Visual design is **open**. [Design](../design/README.md) is the only source for what is fixed and what is undecided. The October direction, palette and layout list that stood here are withdrawn.

Engineering expectations that apply to any design: verify widths 320, 375/390, 768, 1280 and 1440, cause no horizontal overflow, set Georgian as live text rather than images, and reuse the original logo files.

**Image policy:** use genuine authored or lawfully sourced photo assets with documented provenance and right of use. Show **adult** people in diverse genuine social settings (friends, interests, neighborhood/city, groups), not stereotype romance-only stock. Photos must have clear purpose, object position, responsive crops, alt text and performance sizes. Never ship flattened image mockups as HTML substitutes or tiny upscaled crop images. During dev distinguish project-generated decorative imagery from actual user-uploaded photos.

**Components:** build shared components only as the approved design justifies them. Explicit loading/empty/error, keyboard/focus, tap target states.

---

## 5. Existing Functionality vs. Planned Work Separation

The October inventory is a historical baseline; the following reflects source inspection for this documentation correction, not a fresh runtime or release certification:
- **Implemented / Reusable:** Auth/onboarding (locally verified earlier), basic profile and self insights, Sun/Moon safe DTO, deterministic compatibility + corpus, connections, real-time chat, interests schema and own-interest endpoints, existing design tokens, TanStack Query, routes, smoke/visual/debug surfaces.
- **Implemented locally in Waves 2–4:** Up to six gallery photos with upload/reorder/delete, shared interests, bounded discovery with UUID pagination and filters, and a Messages inbox using `GET /v1/conversations`. See [media](../SOCIAL_PROFILE_MEDIA.md), [discovery](../DISCOVERY_WAVE3.md) and [messaging](../MESSAGING_WAVE4.md) for limitations.
- **Also implemented since:** JESTER AI chat, Stars wallet with ledger and entitlements, personality traits and connection intentions, user reports and account-deletion requests, 18+ enforcement in the API, and Synastry V2 scores in Discover.
- **Visual design:** Open. No existing screen has Founder visual approval.
- **Missing / Planned:** Personalized discovery ranking, moderator workspace, payment provider, Jester Plus subscription, photo verification.
- **Unknown / Verify:** Exact coverage and privacy safety of `evidence_trace`, Synastry dimension count (inventory says 5; older spec differs), ability to update and display interests on Person, current `welcome` routing, debug-route production guards, actual registry of original logo/image assets.

A status saying `IMPLEMENTED` is not a substitute for browser/DB verification. Do not relabel planned work as complete.

---

## 6. Media, Interests, Explainability — Target Contracts

**Photos:** Up to 6 per user, primary/order/edit/delete, image normalization, EXIF/GPS removal, size validation and authenticated private media access are implemented locally in [Wave 2](../SOCIAL_PROFILE_MEDIA.md). Abuse reports can be submitted; a moderator workspace remains planned. The old single `avatar_url` must remain compatible during transition. Avoid asserting one public Storage bucket can revoke access immediately after sharing.

**Interests:** Existing tables and endpoints can be reused. Show own selected tags and shared interest intersections where accurately calculable; if absent, omit counts, do not fabricate. User should edit tags after onboarding.

**Explainability:** Calculation → structured signals → rule/corpus provenance → displayed narrative → privacy-filtered explanation DTO. A sentence may derive from multiple aspects, never fake a singular Mars–Venus aspect. Public preview, self, accepted connection have different authorization. Optional sheet/dialog / accordion based on UX context. Unknown birth time means no invented rising/houses.

---

## 7. Discovery Performance Contract

First DB-filter candidate rows (exclude self, blocked, not discoverable, under 18), indexed stable server pagination, lightweight enrichment (photo, bio, interest tags, shared counts) for just current page. Compute compatibility only for the people on the returned page, from placements fetched in the same query. Do not run synastry on all candidates each request. Filtering by city + interests first; detailed affinity scoring deferred.

**Implemented:** [Discovery and social profiles](../DISCOVERY_WAVE3.md) documents the current grid and list. There are no Likes, Matches or permanent rejections. Canonical connection transitions remain authoritative, and a request always needs explicit confirmation.

---

## 8. Commercial Architecture

Current status and the open Stars/Credits question are in [FDR-2026-04](../FOUNDER_DECISION_RECORDS.md#fdr-2026-04-commercial-architecture--feature-classification-boundaries). The text below is the October plan.

**Business decision:** Retain **free core social loop** (profile, photos, browsing, interests, basic connections and human-to-human messages), reserve recurring advanced interpretive/AI value for **Jester Plus**, and on-demand costly generation for **Credits**. Detailed price, included allotments, refunds and chosen payment provider are **not yet approved**. Do not add a fake paywall or create payment forms in first design wave.

Plan later server-owned feature catalogue/entitlements, metering, idempotent transaction ledger, payment webhooks and cost monitoring. Use quotas before enabling expensive external AI requests. Unlike human messaging, AI chat incurs model cost; they must not share one quota. Closed/local beta may collect no payments while contracts are designed now; no premature promise of unlimited generative AI.

---

## 9. 18+ Policy (Enforced in the API)

This is a binding **public product policy**. `require_adult_user` (`backend/app/auth/dependencies.py`) implements it on social endpoints, and Discover excludes ineligible profiles. Required behavior: server verifies declared private DOB, enforces at completion and protected social APIs, returns fail-closed for missing/invalid, and excludes underage accounts from discoverable results; frontend appropriately explains eligibility. Existing development accounts are test fixtures and may be migrated after non-destructive inspection. No production users exist according to Founder. Birthday boundary and leap day tests required. Self-reported DOB ≠ independently verified age. Reports and account-deletion requests exist. Before public launch, image moderation, a moderator workflow and production isolation of debug routes still need verification.

---

## 10. Execution Sequence (October plan, historical)

| Wave | Action | Definition of Done |
|---|---|---|
| **1** | Update canonical docs; create coherent Visual System; implement AppShell + **Home** as a real modern, human-centered React experience | Screenshots at desktop/mobile + actual API data, responsive and keyboard QA; Home meaningful first-user state; tests/build pass; no fake data |
| **2** | ME / Person: public profile editor, interest display/edit, photo gallery (backend+storage+RLS) | End-to-end local upload/reorder/delete; safe person browse + real interests |
| **3** | Discover: DB pagination, filters, efficient profile cards | Test with pagination boundary and blocked/sparse cases; no N×Synastry |
| **4** | Connections, real inbox, explanation UI | Real 2-account social loop, authorized Why and conversational starter |
| **5** | Public launch gates | 18+ server policy, report/moderation, deletion, rate limits, secrets/privacy, debug isolation, SMTP, metrics |
| **6** | Paid offerings | Pricing/unit economics, entitlements, ledger, payment processor + recurring Plus, optional Credits |

**Wave 1 explicit scope:** Refine Home modules and shared navigation; prepare styles/components for Discover/Person/ME without claiming gallery/filters are implemented. Move on in small verified slices rather than a giant simultaneous redesign.

---

## 11. Git & Local Environment Rules

Inspect status/diff and preserve existing work. Create scoped commits only when the user requests them; push only with explicit, direct user authorization under `.agents/rules/autonomous_workflow.md`. A historical workflow description is not current push permission. No `reset --hard`, no force-push, no leaked secrets, no destructive DB reset. Current local Supabase users are dev fixtures, but don't delete them casually; test state migrations in local only. Never claim deployed/public-ready merely because pushed to GitHub.

---

## 12. Approval & Completion Criteria

Statuses record independent evidence, not an automatic approval ladder:

- `INTERACTION_POLICY_APPROVED`: Founder approved the behavior/principle, not its current visuals.
- `DESIGN_DIRECTION_SELECTED`: Founder selected a concept or synthesis; final implementation approval remains separate.
- `IMPLEMENTED_LOCAL`: Corresponding application code exists locally; this alone proves neither runtime correctness nor visual quality.
- `FUNCTIONALLY_VERIFIED`: Named checks passed for the stated revision and scope.
- `VISUAL_REVIEW_PENDING`: Rendered implementation still requires visual review and Founder sign-off.
- `VISUALLY_REVIEWED`: A specific render was evaluated; record reviewer, revision and findings.
- `FOUNDER_VISUAL_APPROVED`: Explicit Founder approval of a specific rendered implementation, with evidence. Do not infer this from policy approval or concept selection.
- `PUBLIC_READY`: All applicable launch gates verified; local implementation and visual approval alone are insufficient.

Do not self-issue Founder approval, and do not declare functionality done because it was visually mocked.
