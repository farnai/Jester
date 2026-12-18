# JESTER — Founder Decision Records (FDR)

**Document Type:** Founder decision provenance and canonical-document index\
**Governance:** Product intent under [AGENTS.md — Source of Truth](../AGENTS.md#source-of-truth); no additional authority tier\
**Status:** ACTIVE; approval scope is recorded per decision\
**Last Updated:** 2026-12-18  

---

## Overview

This document records Founder decisions and their scope. Under `AGENTS.md`, approved owner decisions inform product intent; code, migrations and tests establish implementation, persistence/security and verified behavior respectively. This register does not override those authorities or create a competing specification. Conflicts follow the `AGENTS.md` Conflict Protocol.

Canonical ownership remains with [Product Foundation](JESTER_PRODUCT_FOUNDATION.md), [Home Experience](HOME_EXPERIENCE.md), [Discovery Wave 3](DISCOVERY_WAVE3.md), [Design](design/README.md) and [Architecture v1.2](architecture/JESTER_PRODUCT_FRONTEND_ARCHITECTURE_V1_2.md). Entries below summarize decisions and point to those owners; runtime details belong in source and the relevant capability document.

Approval terms follow [Architecture v1.2 approval criteria](architecture/JESTER_PRODUCT_FRONTEND_ARCHITECTURE_V1_2.md#12-approval--completion-criteria). `INTERACTION_POLICY_APPROVED`, `IMPLEMENTED_LOCAL` and `VISUAL_REVIEW_PENDING` can coexist. `FOUNDER_VISUAL_APPROVED` requires explicit approval of the specific rendered implementation; neither implementation nor direction selection supplies that evidence.

| Record | Status today |
| :--- | :--- |
| FDR-2026-01 Discovery and consent | Consent rules binding; browsing format open |
| FDR-2026-02 Photo framing | Reopened by FDR-2026-05 |
| FDR-2026-03 Home direction (`KZzuf` + `phkQC`) | Withdrawn by FDR-2026-05 |
| FDR-2026-04 Commercial model | Free core binding; Stars are implemented, final model pending |
| FDR-2026-05 Visual design reopened | Current |

---

## FDR-2026-01: Photo-First Human Discovery & Touch-Native Swipe Interaction Policy

- **Date:** 2026-10-28  
- **Status:** Consent and privacy principles BINDING; browsing format OPEN under [FDR-2026-05](#fdr-2026-05-visual-design-reopened)\
- **Source note (2026-12-18):** `DiscoverSwipeCard.tsx` was later removed. Discover now shows a grid or a list. The swipe details below record the October decision; they apply only if a swipe interface returns. Still binding: nothing is sent without an explicit confirmation, the recipient decides separately, skipping writes no rejection, and appearance is never scored.\
- **Supersedes:** Early "Anti-Swipe Mandate" (`docs/JESTER_PRODUCT_FOUNDATION.md` v1.0, the former design exploration §4.1)  
- **Applies to:** Home previews (`/`), Social Discovery (`/discover`), Mobile UX, Product Marketing, Brand Positioning\

### 1. Context & Motivation
Earlier documents restricted swipe gestures more broadly than the Founder direction intended. Photo-forward, swipeable discovery is approved as an interaction principle. This does not approve the visual quality of the current Wave 3 implementation.

Photography is a major, legitimate discovery signal. Users and relationship intents may prioritize shared interests, self-expression, conversation or other information; visual attraction is not a mandatory first step.

### 2. Decision & Core Principles

1. **Photo-First Human Discovery:**  
   High-quality, candid, expressive photography serves as the primary visual gateway into discovering someone's presence, personality, and vibe.
2. **An Illustrative Discovery Journey:**\
   One possible journey, not a required sequence for every user or intent:
   $$\mathbf{Visual\ Attraction} \longrightarrow \mathbf{Personal\ Curiosity} \longrightarrow \mathbf{Deeper\ Understanding} \longrightarrow \mathbf{Meaningful\ Connection}$$
   - **Stage 1: Visual Attraction:** Natural appreciation of human presence, style, and photographic aesthetic.
   - **Stage 2: Personal Curiosity:** Expressive bio statements, lifestyle cadence, values, and self-expression prompts.
   - **Stage 3: Deeper Understanding:** Declared human context and optional astrological interpretations. Deterministic calculations do not establish scientifically validated psychological conclusions.
   - **Stage 4: Meaningful Connection:** The sender explicitly confirms an invitation; the recipient separately accepts or declines.
3. **Touch-Native Mobile Discovery Deck:**  
   On mobile devices, candidates are browsed via an intuitive card deck (`DiscoverSwipeCard.tsx`):
   - **Swipe Left (or ArrowLeft / Next button):** Advances locally to the next candidate (skip/pass) without writing negative rejection telemetry to the database.
   - **Swipe Right (or ArrowRight / Connect button):** Opens connection confirmation; only Send submits the request.
4. **Intentional Connection Consent Safeguard:**  
   A right-swipe **never** triggers an instant, unprompted match or single-flick connection. It opens a focused **confirmation modal/drawer**, requiring an explicit tap on "მოწვევის გაგზავნა" (Send Invitation). Escape or "ჯერ არა" (Not Now) cancels cleanly without sending data.
5. **Decoupled Gesture Architecture:**  
   Candidate navigation is completely separated from photo browsing:
   - Photo taps and dedicated buttons step through the gallery without changing candidates. Dragging is candidate navigation, not an implemented photo-scrubbing gesture.
   - Wave 3 drag thresholds and keyboard behavior are implementation details in `DiscoverSwipeCard.tsx` and [Discovery Wave 3](DISCOVERY_WAVE3.md).
   - Full individual profiles may remain vertically scrollable; details and WHY access follow existing authorization and available data.
   - Home may show a horizontal, touch-friendly profile carousel on mobile. Discover uses the full candidate Swipe Deck; Home need not reproduce all Discover interactions. Avoid vertical stacking of multiple candidate cards on mobile. Vertical scrolling of the overall Home page remains compatible with this rule.
6. **Multi-Intent Dignity:**  
   JESTER is a **People Discovery & Relationship Intelligence** platform spanning friendship, creative collaboration, activity partnerships, intellectual dialogue and intentional romance.
7. **Absolute Separation of Appearance from Computation:**  
   JESTER never assigns numeric scores to physical attractiveness or derives compatibility from photographs. Photography informs human perception; Synastry scores summarize astrological rules, not scientifically validated psychological compatibility.

---

## FDR-2026-02: Photo Framing & Geometric Hierarchy

- **Date:** 2026-10-28  
- **Status:** REOPENED by [FDR-2026-05](#fdr-2026-05-visual-design-reopened); history only, not binding  
- **Applies to:** Design Tokens, Mobile & Desktop UI Components, Visual Studio Canvas  

### 1. Context & Motivation
Explorations used arch masks for both small portraits and large photographs. Exaggerated arches can constrain natural crops and obscure faces or posture, especially on mobile.

### 2. Decision & Framing Rules

1. **Large Candidate & Lifestyle Photography:**  
   - Normally use **natural photographic proportions** with **restrained corner radii**. Ratios such as 4:5 or 3:4 are examples, not an exclusive list.
   - Avoid exaggerated arch shapes, especially on mobile. This is a visual preference to evaluate against the actual crop and composition, not an absolute ban on all large-photo arches or a new fixed-radius token rule.
2. **Small Portraits, Avatars & Cameo Badges:**  
   - Distinctive arch framing (`arch-portrait`), circular cameo rings, and subtle brand apertures are authorized and encouraged for avatars, circular shared-interest seals, and thumbnail cards.
3. **Responsive Cropping:**  
   - Images must use `object-fit: cover` with face-safe focal points to preserve human dignity across all viewport widths.

---

## FDR-2026-03: Visual Exploration Synthesis (KZzuf Architecture + phkQC Stage)

- **Date:** 2026-10-28  
- **Status:** WITHDRAWN by [FDR-2026-05](#fdr-2026-05-visual-design-reopened); history only, not a target\
- **Applies to:** Authenticated Home, AppShell, Future Screen Modernization  

### 1. Context & Motivation
Visual Studio Exploration 02 produced eight distinct art-directed directions. An independent visual critique evaluated them against brand tokens, Georgian typography, spatial rhythm, and responsive viability.

### 2. Decision & Directional Selection

1. **Foundational Visual Architecture: `KZzuf` (Warm Paper Salon / Personal Court):**  
   - Selected for its warm, sophisticated editorial palette, elegant spatial hierarchy, restrained use of Carrot Orange (`#FF7A2F`), warm paper canvas (`#FAF7F2`), and mature cultural tone.
2. **Hero / Opening Stage Synthesis: `phkQC` (Theatrical Spotlight Stage with Truth-Flip & 4-Facet ME Lens):**  
   - Selected as the preferred interactive opening component for Home, introducing a playful, witty "Truth-Flip" daily hook alongside structured ME profile facets.
3. **Editorial Home Boundary:**  
   - Authenticated Home (`/`) remains a curated editorial overview. Its mobile people preview may use a horizontal, touch-friendly carousel; it need not duplicate Discover's full deck interactions.
   - Avoid vertical stacks of multiple mobile candidate cards. Full individual profiles may scroll vertically.
   - `KZzuf` + `phkQC` is the selected direction, not final approval of existing Home code or a future synthesized implementation. Neither has evidence here for `FOUNDER_VISUAL_APPROVED`.

---

## FDR-2026-04: Commercial Architecture & Feature Classification Boundaries

- **Date:** 2026-10-28  
- **Status:** Free social core BINDING; paid model needs Founder confirmation (see the note below)  
- **Applies to:** Monetization Strategy, Product Roadmap, Engineering Backlog  
- **Source note (2026-12-18):** The table in section 2 was updated to match source. The October text called Stars a proposal; they have since been built. Implementation is not a final commercial decision.

### 1. Approved Commercial Architecture
1. **Free Social Core:**  
   Profile creation, daily energy reading, browsing people, interest tags, reciprocal connections, and unmetered human-to-human messaging remain **100% free**.
2. **Jester Plus (Subscription):**  
   Recurring subscription for advanced multi-person group synastry, deep-dive conflict navigation, transit notifications, and premium relationship guides.
3. **On-Demand Credits:**  
   Unit-metered credits reserved exclusively for costly generative AI synthesis and external LLM voice expansion.

### 2. Feature Classification Boundaries

| Feature | Classification | Technical / Repository Reality |
| :--- | :--- | :--- |
| **Free Core Social & Messaging** | **APPROVED / CORE** | Implemented in backend & frontend (Wave 1–4). |
| **Jester Plus (subscription)** | **APPROVED ARCHITECTURE** | Not built. |
| **JESTER Stars** | **IMPLEMENTED; FINAL MODEL PENDING** | Wallet, ledger and entitlements exist (migration 032, `backend/app/wallet/`). Stars unlock weekly energy, personal layers and AI question packs, 5 each. There is no payment provider. Whether Stars replace the planned Credits is an open Founder decision. |
| **Paid Backtrack / Rewind** | **CONCEPTUAL PROPOSAL (`PROPOSED`)** | Exploratory paid deck feature; 0% schema or backend. Discovery does not permanently reject candidates. |
| **Personalized Discovery Ranking** | **SPECIFIED / NOT IMPLEMENTED** | Documented in `DISCOVERY_PREFERENCES_SYSTEM_V1_SPEC.md`; Discover orders by profile UUID or newest first. |
| **Server-Enforced 18+ Gate** | **APPROVED POLICY / IMPLEMENTED IN API** | `require_adult_user` blocks social endpoints when the birth date is missing or under 18, and Discover excludes such profiles. Age is self-reported. |

---

## FDR-2026-05: Visual Design Reopened

- **Date:** 2026-12-18
- **Status:** CURRENT
- **Supersedes:** FDR-2026-02, FDR-2026-03, the browsing format in FDR-2026-01, and every earlier statement that a palette, typeface, layout, photo ratio or visual mood is approved or binding
- **Applies to:** All visual design

### 1. Context
Many design attempts did not suit the product. Documentation contained two competing brand sources and a long list of visual prohibitions, so each attempt ended in a similar place.

### 2. Decision
The Founder asked to remove the strict design decisions and find out gradually which direction is best. Visual design is therefore open. Product, privacy, consent and legibility rules remain.

### 3. Where the rules live
[Design](design/README.md) is the only document that lists what is fixed and what is open. A visual choice becomes a rule only after the Founder approves a rendered result, and it is then recorded here.
