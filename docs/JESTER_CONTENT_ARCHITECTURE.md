# JESTER V1 — Content Architecture V2 Specification

## Scalable Interpretation, Copy Library, Voice Variants & Copywriter Content System

> **Capability boundary:** Contracts, repository corpus, deterministic resolution and in-memory editorial operations exist. Automated external LLM generation, persistent CMS storage, production publishing and rollback are not established by those components. Lifecycle descriptions below need separate implementation evidence.

---

## 🃏 1. Executive Summary & Architectural Paradigm

**JESTER** is a **People Discovery and Relationship Intelligence** engine.
Astrology provides the deterministic, mathematical intelligence layer, but **JESTER is not positioned as an astrology app**.
The product is about human connection, personality dynamics, and relationship intelligence:
> *"They show the match. JESTER explains the connection."*

### The Core Architectural Axiom: Rejection of $1\text{ Signal} = 1\text{ Text}$

Content Architecture V2 explicitly rejects the naive model where one astrological aspect maps to a single hardcoded sentence.
Instead, JESTER implements a decoupled 5-layer pipeline:

```text
Layer A: ASTROLOGICAL CALCULATION (PySwissEph, Synastry V1)
      ↓ (Deterministic planetary positions, orbs, aspects, scores)
Layer B: ASTROLOGICAL SIGNAL (e.g., venus_mars_aspect, strength 0.91)
      ↓ (Deterministic mapping to human relationship meaning)
Layer C: SEMANTIC INTERPRETATION (e.g., relationship.attraction.strong_chemistry.v1)
      ↓ (Voice persona, constraints, brevity, tone directives)
Layer D: VOICE & EDITORIAL CONSTRAINTS (Tone: witty/playful/soft/bold/savage/romantic)
      ↓ (Multi-asset catalog: hundreds/thousands of copy assets)
Layer E: CONTENT ASSET LIBRARY (ka, en, approved, ai_draft, variants)
      ↓ (Context, locale, tone, status hierarchy, seed-based rotation)
DETERMINISTIC CONTENT RESOLVER
      ↓
RESOLVED USER COPY (Safe, jargon-free, rendering-ready JSON)
```

### Architectural Invariants
1. **Mathematical Independence**: The astrology engine (`calculator.py`, `aspects.py`, `synastry.py`) knows **nothing** about copy, Georgian strings, tones, variants, or editorial metadata.
2. **Semantic Meaning Independence**: Semantic interpretations describe **WHAT** is happening in psychological/relational terms. They contain **zero user-facing copy strings**.
3. **Copy Multiplicity**: A single semantic meaning has **many** copy assets across tones, personas, variants, contexts, and locales.
4. **Copywriter Dominance**: Approved copywriter assets **always beat** temporary AI launch drafts.
5. **Archived Isolation**: Archived assets are strictly and permanently excluded from resolution.
6. **Zero Jargon Invariant**: Consumer copy contains 0% technical astrology jargon (*conjunction, trine, orb, synastry, etc.*).
7. **Stateless Frontend Contract**: The client application receives rendered user copy. It contains zero astrology rules or interpretation logic.
8. **Brand Voice & Content Engine v2.0**: All copy conforms to [`docs/JESTER_TONE_OF_VOICE.md`](JESTER_TONE_OF_VOICE.md) and is validated by [`backend/app/interpretation/jester.py`](../backend/app/interpretation/jester.py) and [`backend/app/interpretation/prompts.py`](../backend/app/interpretation/prompts.py) (`177/177` contracts `approved`): `surface_short` (`140–270` chars), `weekly_expanded` (`350–650` chars, 1–2 paragraphs), `deep_monologue` (`650–1,150` chars, 2–3 paragraphs + `share_quote <= 250`), astro-mathematical translation without astro jargon, gender-neutral `address_mode`, and `0%` sarcasm on safety/moderation/critical error screens.

---

## 🏛️ 2. Domain Models & Architecture

All domain models are formally defined in [backend/app/interpretation/models.py](../backend/app/interpretation/models.py).

### 2.1 The `ContentAsset` Domain Model

```python
class ContentAsset(BaseModel):
    asset_id: str                          # Stable unique identifier, e.g. ca_rel_chem_001_ka_witty_a
    interpretation_id: str                 # Link to semantic contract, e.g. relationship.attraction.strong_chemistry.v1
    locale: str = "ka"                     # IANA language code (ka, en)
    context: str = "relationship"          # Product context (relationship, daily_energy, friendship, etc.)
    tone: str = "witty"                    # Voice persona (witty, playful, soft, bold, savage, romantic)
    persona: str = "jester"                # Brand persona
    text: str                              # Consumer-facing prose (zero jargon; follows 3-tier volume policy)
    share_quote: str | None = None         # Standalone <=250 char ShareCardModal quote for deep_monologue assets
    status: ContentStatus = "ai_draft"     # draft, ai_draft, review, approved, experimental, winner, archived
    version: int = 1                       # Monotonic copy version
    priority: int = 100                    # Editorial weight / priority override
    variant_key: str | None = None         # A/B variant key (variant_a, variant_b, etc.)
    source: str = "copywriter"             # ai | copywriter | agency | system
    author: str | None = None              # Internal author attribution
    tags: list[str] = Field(default_factory=list)
    internal_notes: str | None = None      # Internal copywriter notes (hidden from non-editors)
    experiment_id: str | None = None       # Associated A/B experiment flag
    weight: float = 1.0                    # Relative probability weight
    archived: bool = False                 # Soft deletion flag
    created_at: datetime
    updated_at: datetime
```

### 2.2 Content Status Lifecycle

```text
[DRAFT]
   ↓
[AI_DRAFT] ──────→ [REVIEW] ──────→ [APPROVED] ──────→ [WINNER]
   ↓                                    ↓
[EXPERIMENTAL] ─────────────────────────┘
   ↓
[ARCHIVED] (Excluded from all resolution)
```

- **`draft`**: Incomplete or scratch copy.
- **`ai_draft`**: Automated launch copy generated by batch LLM workflows. Fully validated for jargon and safety, serving as production-ready fallback until reviewed.
- **`review`**: Copy queued for copywriter review.
- **`approved`**: Verified, high-impact copywriter prose. Immediately takes priority over AI drafts.
- **`experimental`**: Variant undergoing A/B testing (resolved only when `include_experimental=True`).
- **`winner`**: Outperforming experiment variant promoted to permanent tier 1 status.
- **`archived`**: Deprecated or retired copy. Guaranteed never to resolve.

### 2.3 `ResolvedInterpretation` Frontend Delivery Contract

```json
{
  "id": "relationship.attraction.strong_chemistry.v1",
  "text": "აქ მიზიდულობას ზედმეტი ახსნა ნამდვილად არ სჭირდება.",
  "content_status": "approved",
  "language": "ka",
  "content_asset_id": "ca_rel_chem_001_ka_witty_a",
  "context": "relationship",
  "locale": "ka",
  "tone": "witty",
  "persona": "jester",
  "variant_key": "variant_a"
}
```

---

## ⚙️ 3. Deterministic Content Resolution Algorithm

The resolution algorithm ([ContentResolver](../backend/app/interpretation/library.py)) deterministically maps runtime requests to the optimal content asset:

```text
Resolver Inputs:
(interpretation_id, context, locale, tone, variant_key, seed, include_experimental)
```

### Step-by-Step Resolution Execution:
1. **Contract Validation**: Verify that `interpretation_id` exists in `INTERPRETATION_CONTRACTS`. Reject unknown/invented IDs (returns `None`).
2. **Context Matching & Fallback**:
   - Query non-archived assets matching `(interpretation_id, context, locale)`.
   - If no assets match the requested context, fall back to assets matching `(interpretation_id, fallback_context)`.
3. **Locale Matching & Fallback**:
   - If no candidates match the requested locale (e.g. `de`), fall back to Georgian (`ka`) or English (`en`).
4. **Tone Preference Filtering**:
   - If `tone` is specified (e.g. `playful`), filter candidates matching that tone.
   - If no candidates match that specific tone, gracefully keep the candidate pool as a fallback.
5. **Status Hierarchy Evaluation**:
   - **Tier 1 (Approved / Winner)**: Filter candidates where `status in ("approved", "winner")`. If found, this pool wins unconditionally.
   - **Tier 2 (Experimental)**: If `include_experimental=True`, filter `status == "experimental"`.
   - **Tier 3 (AI Draft)**: Filter `status == "ai_draft"`.
   - **Tier 4 (Draft)**: Non-empty draft text.
6. **Variant Key Matching**: If a specific `variant_key` is requested, filter matching assets.
7. **Deterministic Sorting**: Sort eligible pool by `(-priority, -version, asset_id)`.
8. **Repetition Management & Seed Rotation**:
   - If `seed` is provided (e.g. user ID or connection ID):
     $$\text{hash} = \text{SHA256}(\text{seed} : \text{interpretation\_id} : \text{context}) \pmod N$$
   - The selected index guarantees stable, repeatable variant delivery for the same user while rotating across distinct users.

---

## 🎭 4. Voice Personas & Product Context Taxonomy

### 4.1 Voice Personas
- **`witty`**: Observant, clever, socially intelligent, signature JESTER brand voice.
- **`playful`**: Lighthearted, mischievous, energetic banter.
- **`soft`**: Warm, gentle, emotionally supportive, subtle.
- **`bold`**: Direct, punchy, slightly provocative without being vulgar.
- **`savage`**: Sharp observational humor without ever being cruel or humiliating.
- **`romantic`**: Warm, chemistry-focused language free from generic horoscope clichés.

### 4.2 Product Context Taxonomy
- **`relationship`**: Synastry connection analysis, compatibility overview, dynamic insights.
- **`friendship`**: Platonic social connections and shared cadence.
- **`business`**: Professional synergy, communication flow, collaborative friction.
- **`daily_energy`**: Personal transit insights, daily focus, reflective prompts.
- **`deep_analysis`**: Traceable breakdown with astrological evidence tags and dimension deep-dives.
- **`discovery`**: Browse cards and initial impression previews.
- **`onboarding`**: Initial natal personality reveal.
- **`notification`**: Push notifications and in-app event teasers.
- **`share`**: Viral social sharing cards and connection links.

---

## 💾 5. Storage Abstraction & CMS Migration Boundary

The architecture enforces a strict storage abstraction boundary via the `ContentStore` abstract base class:

```python
class ContentStore(ABC):
    @abstractmethod
    def get_asset(self, asset_id: str) -> ContentAsset | None: ...
    @abstractmethod
    def list_assets(self, ...) -> list[ContentAsset]: ...
    @abstractmethod
    def save_asset(self, asset: ContentAsset) -> ContentAsset: ...
    @abstractmethod
    def delete_asset(self, asset_id: str) -> bool: ...
    @abstractmethod
    def archive_asset(self, asset_id: str) -> ContentAsset | None: ...
```

### 5.1 Current Implementation: `InMemoryContentStore`
- Thread-safe (`threading.RLock`) indexed in-memory dictionary.
- Sub-millisecond lookup and filtering over thousands of assets.
- Pre-seeded with production-quality Georgian (`ka`) and English (`en`) copy across all 30 interpretation contracts.

### 5.2 Future PostgreSQL / Headless CMS Integration Boundary
When scaling to tens of thousands of assets with headless CMS tooling (e.g., Strapi, Sanity, or Supabase PostgreSQL tables):
1. Implement `PostgresContentStore(ContentStore)`.
2. Connect `ContentLibrary(store=PostgresContentStore(pool))`.
3. **Zero code changes** required in the astrology engine, synastry engine, resolver algorithms, API schemas, or frontend clients.

---

## 🔒 6. Security & Role-Based Content Access Matrix

Mutation of content assets is strictly protected via `require_copywriter_or_admin` in [backend/app/auth/dependencies.py](../backend/app/auth/dependencies.py):

| Role / Actor | Read Contracts & Assets | Resolve Copy | Create Asset | Update Asset | Approve Asset | Archive Asset | View Inventory | View Internal Notes |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Anonymous** | ❌ 401 | ❌ 401 | ❌ 401 | ❌ 401 | ❌ 401 | ❌ 401 | ❌ 401 | ❌ 401 |
| **User (`authenticated`)** | ✅ 200 | ✅ 200 | ❌ 403 | ❌ 403 | ❌ 403 | ❌ 403 | ❌ 403 | ❌ Filtered |
| **Copywriter (`copywriter`)**| ✅ 200 | ✅ 200 | ✅ 201 | ✅ 200 | ✅ 200 | ✅ 200 | ✅ 200 | ✅ Visible |
| **Administrator (`admin`)** | ✅ 200 | ✅ 200 | ✅ 201 | ✅ 200 | ✅ 200 | ✅ 200 | ✅ 200 | ✅ Visible |
| **Service Role (`service_role`)**| ✅ 200| ✅ 200 | ✅ 201 | ✅ 200 | ✅ 200 | ✅ 200 | ✅ 200 | ✅ Visible |

---

## 📊 7. Content Inventory Across All 30 Contracts

All 30 Interpretation Contracts are seeded with active assets, dual-locale support (`ka`, `en`), multi-tone coverage, and zero astrology jargon:

| # | Interpretation ID | Context | Meaning Type | Available Locales | Available Tones | Total Assets | Status | Source Signal |
| :- | :--- | :--- | :--- | :--- | :--- | :-: | :-: | :--- |
| 1 | `relationship.attraction.strong_chemistry.v1` | relationship | `strong_chemistry` | `ka`, `en` | witty, playful, bold | 4 | AI_DRAFT | `venus_mars_aspect` |
| 2 | `relationship.attraction.strong_chemistry.v2` | relationship | `strong_chemistry` | `ka`, `en` | witty | 2 | AI_DRAFT | `venus_mars_aspect` |
| 3 | `relationship.attraction.magnetic_chemistry.v1` | relationship | `magnetic_chemistry` | `ka`, `en` | witty | 2 | AI_DRAFT | `venus_mars_aspect` |
| 4 | `relationship.harmony.emotional_resonance.v1` | relationship | `emotional_resonance` | `ka`, `en` | witty | 2 | AI_DRAFT | `sun_moon_harmony` |
| 5 | `relationship.growth.complementary_balance.v1` | relationship | `complementary_balance` | `ka`, `en` | witty | 2 | AI_DRAFT | `sun_moon_opposition` |
| 6 | `relationship.growth.dynamic_emotional_tension.v1`| relationship | `dynamic_emotional_tension` | `ka`, `en` | witty | 2 | AI_DRAFT | `sun_moon_square` |
| 7 | `relationship.harmony.core_harmony.v1` | relationship | `core_harmony` | `ka`, `en` | witty | 2 | AI_DRAFT | `sun_sun_harmony` |
| 8 | `relationship.growth.contrasting_perspectives.v1`| relationship | `contrasting_perspectives` | `ka`, `en` | witty | 2 | AI_DRAFT | `sun_sun_opposition` |
| 9 | `relationship.growth.ego_friction.v1` | relationship | `ego_friction` | `ka`, `en` | witty | 2 | AI_DRAFT | `sun_sun_square` |
| 10 | `relationship.attraction.warm_affection.v1` | relationship | `warm_affection` | `ka`, `en` | witty | 2 | AI_DRAFT | `sun_venus_harmony` |
| 11 | `relationship.harmony.gentle_affinity.v1` | relationship | `gentle_affinity` | `ka`, `en` | witty | 2 | AI_DRAFT | `moon_venus_harmony` |
| 12 | `relationship.communication.intellectual_flow.v1`| relationship | `intellectual_flow` | `ka`, `en` | witty | 2 | AI_DRAFT | `mercury_mercury_harmony`|
| 13 | `relationship.communication.mutual_understanding.v1`| relationship | `mutual_understanding` | `ka`, `en` | witty | 2 | AI_DRAFT | `sun_mercury_harmony` |
| 14 | `relationship.growth.pacing_tension.v1` | relationship | `pacing_tension` | `ka`, `en` | witty | 2 | AI_DRAFT | `saturn_square_personal` |
| 15 | `relationship.growth.dynamic_spark.v1` | relationship | `dynamic_spark` | `ka`, `en` | witty | 2 | AI_DRAFT | `mars_sun_square` |
| 16 | `relationship.attraction.energized_collaboration.v1`| relationship | `energized_collaboration` | `ka`, `en` | witty | 2 | AI_DRAFT | `mars_mercury_harmony` |
| 17 | `relationship.communication.playful_friction.v1` | relationship | `playful_friction` | `ka`, `en` | witty | 2 | AI_DRAFT | `mercury_mars_square` |
| 18 | `relationship.depth.transformative_friction.v1` | relationship | `transformative_friction` | `ka`, `en` | witty | 2 | AI_DRAFT | `pluto_square_personal` |
| 19 | `relationship.stability.grounded_ease.v1` | relationship | `grounded_ease` | `ka`, `en` | witty | 2 | AI_DRAFT | `earth_balance` |
| 20 | `relationship.growth.grounding_friction.v1` | relationship | `grounding_friction` | `ka`, `en` | witty | 2 | AI_DRAFT | `fire_earth_friction` |
| 21 | `relationship.harmony.shared_vision.v1` | relationship | `shared_vision` | `ka`, `en` | witty | 2 | AI_DRAFT | `jupiter_harmony` |
| 22 | `relationship.attraction.intense_magnetism.v1` | relationship | `intense_magnetism` | `ka`, `en` | witty | 2 | AI_DRAFT | `venus_pluto_aspect` |
| 23 | `relationship.stability.long_term_grounding.v1` | relationship | `long_term_grounding` | `ka`, `en` | witty | 2 | AI_DRAFT | `saturn_trine_personal` |
| 24 | `relationship.notice.independent_dynamics.v1` | relationship | `independent_dynamics` | `ka`, `en` | witty | 2 | AI_DRAFT | `insufficient_aspects` |
| 25 | `relationship.overall.exceptional_flow.v1` | relationship | `exceptional_flow` | `ka`, `en` | witty | 2 | AI_DRAFT | `score_high` |
| 26 | `relationship.overall.balanced_synergy.v1` | relationship | `balanced_synergy` | `ka`, `en` | witty | 2 | AI_DRAFT | `score_balanced` |
| 27 | `relationship.overall.stimulating_friction.v1` | relationship | `stimulating_friction` | `ka`, `en` | witty | 2 | AI_DRAFT | `score_growth` |
| 28 | `relationship.overall.independent_paths.v1` | relationship | `independent_paths` | `ka`, `en` | witty | 2 | AI_DRAFT | `score_independent` |
| 29 | `daily_energy.confidence.elevated.v1` | daily_energy | `elevated_confidence` | `ka`, `en` | witty | 2 | AI_DRAFT | `sun_mars_transit` |
| 30 | `daily_energy.communication.direct.v1` | daily_energy | `direct_communication` | `ka`, `en` | witty | 2 | AI_DRAFT | `mercury_transit` |
| 31 | `daily_energy.focus.scattered.v1` | daily_energy | `scattered_focus` | `ka`, `en` | witty | 2 | AI_DRAFT | `jupiter_mercury_transit`|
| 32 | `daily_energy.creativity.exploration.v1` | daily_energy | `creative_exploration` | `ka`, `en` | witty | 2 | AI_DRAFT | `venus_neptune_transit` |

*(Note: Total contracts: 30 active semantic definitions + 2 versioning/redundancy compatibility definitions = 32 registered items).*
