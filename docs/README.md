# JESTER documentation map

**Last reconciled with source:** 2026-12-18

Start here. This page says which document answers which question, and whether it describes the app today, a plan, or history. Authority rules are in [AGENTS.md](../AGENTS.md#source-of-truth): for behavior, code and migrations win over any document.

## 1. Product intent

| Question | Document |
| :--- | :--- |
| What JESTER is and is not | [Product Foundation](JESTER_PRODUCT_FOUNDATION.md) |
| What the Founder decided, and what is open again | [Founder Decision Records](FOUNDER_DECISION_RECORDS.md) |
| How JESTER speaks | [Tone of Voice](JESTER_TONE_OF_VOICE.md) |
| Audience, positioning, growth | [Marketing Foundation](JESTER_STRATEGIC_MARKETING_FOUNDATION.md) |
| Visual design (currently **open**) | [Design](design/README.md) |

## 2. The app today

| Area | Document |
| :--- | :--- |
| Home | [Home Experience](HOME_EXPERIENCE.md) |
| Discover and person profiles | [Discovery](DISCOVERY_WAVE3.md) |
| Photos and interests | [Social profiles and media](SOCIAL_PROFILE_MEDIA.md) |
| Connections and messages | [Messaging](MESSAGING_WAVE4.md) |
| AI chat, interpretation layer | [AI](AI.md) |
| Astronomy and scoring | [Astrology Engine](ASTROLOGY_ENGINE.md), [Synastry V1](SYNASTRY_V1_SPEC.md) (V2 status is noted at its top) |
| Screens, routes, frontend rules | [Frontend Architecture v1.2](architecture/JESTER_PRODUCT_FRONTEND_ARCHITECTURE_V1_2.md) |
| API, database, security, tests | [API](API.md), [Database](DATABASE.md), [Security](SECURITY.md), [Testing](TESTING.md) |

[Architecture](ARCHITECTURE.md), API and Database also contain planned sections; their scope notes say which.

## 3. Target specifications (plans)

These describe an intended system. Words such as "Canonical", "Frozen" or "Authoritative" inside them mean "agreed plan", not "built". Check source before relying on any of them.

| Specification | What exists in the app today |
| :--- | :--- |
| [Interests](INTEREST_SYSTEM_V1_SPEC.md) | Catalog, selection (0–7) and shared interests. No affinity graph. |
| [Intent](INTENT_SYSTEM_V1_SPEC.md) | Six connection intentions with their own slugs and visibility (migration 035). No ranking by intent. |
| [Location](LOCATION_SYSTEM_V1_SPEC.md) | Birth city and current city, with same-city filtering. |
| [Connection and Messaging](CONNECTION_MESSAGING_SYSTEM_V1_SPEC.md) | The smaller contract in [Messaging](MESSAGING_WAVE4.md). |
| [AI Context](JESTER_AI_CONTEXT_SYSTEM_V1_SPEC.md) | A smaller safe context in `backend/app/ai_gateway/`; see [AI](AI.md). |
| [Astrology Integration](ASTROLOGY_INTEGRATION_SYSTEM_V1_SPEC.md) | Engine, safe profile and synastry. |
| [Trust and Verification](TRUST_VERIFICATION_SYSTEM_V1_SPEC.md) | User reports, blocking and account-deletion requests (migration 036). No photo verification. |
| [Discovery Preferences](DISCOVERY_PREFERENCES_SYSTEM_V1_SPEC.md) | Not built. |
| [Lifestyle](LIFESTYLE_SYSTEM_V1_SPEC.md), [Values](VALUES_SYSTEM_V1_SPEC.md), [Social Behavior](SOCIAL_BEHAVIOR_SYSTEM_V1_SPEC.md), [Communication](COMMUNICATION_SYSTEM_V1_SPEC.md) | Not built. Personality traits (migration 035) are a separate, simpler feature. |
| [Prompts](PROMPTS_SELF_EXPRESSION_SYSTEM_V1_SPEC.md), [Behavioral Intelligence](BEHAVIORAL_INTELLIGENCE_SYSTEM_V1_SPEC.md) | Not built. |
| [Frontend Architecture blueprint](FRONTEND_ARCHITECTURE_SPECIFICATION.md), [Frontend Capability blueprint](FRONTEND_CAPABILITY_SPECIFICATION.md) | A cross-platform target. The app today is React and Vite on the web. |

## 4. Content production

[Content Architecture](JESTER_CONTENT_ARCHITECTURE.md), [Workflow](JESTER_CONTENT_WORKFLOW.md), [Interpretation Contract](JESTER_INTERPRETATION_CONTRACT.md), [Semantic Universe](JESTER_SEMANTIC_UNIVERSE_V1.md), [ME Architecture](ME_SEMANTIC_ARCHITECTURE.md), [ME Matrix](ME_CONTENT_MATRIX.md), [ME Generation](ME_CONTENT_GENERATION_SPEC.md), [Inventory, September 2026](JESTER_CONTENT_INVENTORY_V1.md).

Where an older content document differs on tone or length, Tone of Voice wins. Contract and asset counts in these files are snapshots.

## 5. History

[Archive](archive/README.md) and [dated reports](reports/README.md) are evidence of a moment, never current requirements.

## Keeping this clean

- One topic has one home. Link to it instead of copying it.
- Mark plans as plans. Do not write "implemented" without checking source.
- Move finished plans and superseded proposals to `docs/archive/`.
- Run `python scripts/check_documentation.py` after edits.
