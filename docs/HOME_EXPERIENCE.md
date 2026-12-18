# Home Experience

Home is the authenticated front door to self-understanding, people discovery, and existing relationships. It reflects **ME → YOU → US → MORE PEOPLE**. Public registration and onboarding gates remain separate.

## What Home shows today

This records the current interface (`frontend/src/modules/home/HomePage.tsx`). Layout, order and look are [open](design/README.md); the purpose of Home and the rules below are not.

1. **Daily message and a person.** The viewer's Sun, Moon and Ascendant signs, the daily or weekly message with sharing and "ჰკითხე ჯესტერს", and one eligible person from Discover.
2. **Three entry points.** A compatibility entry based on a real accepted connection, progress through the personal layers, and the viewer's interests leading to Discover.
3. **New people.** Newest eligible people, without repeating the person above.
4. **იხეირე / არ მიჰქარო.** Daily guidance with details.
5. **Personal layers.** Seven layers about the viewer; some unlock with Stars.

## Rules for any version of Home

- Show only returned data. A failed request never becomes a zero, a person, a score or a quote.
- Each section handles loading, empty, error and retry on its own.
- A score appears only when the server returned one.
- Moving between people never sends a request or rejects anyone. Sending requires confirmation, and the recipient decides.
- "ჰკითხე ჯესტერს" opens JESTER AI with safe context. It never messages a person.
- Georgian copy follows [Tone of Voice](JESTER_TONE_OF_VOICE.md).
- Controls work by keyboard with visible focus, and reduced-motion preferences are respected.

## Data and Authorization

| Content | Source | Boundary |
| --- | --- | --- |
| Viewer identity / avatar / bio | `GET /v1/profiles/me` | Owner data; Home body never displays raw birth data |
| Personal observation | `GET /v1/interpretations/daily-energy` (`auto`, `ka`) | Returned text; distinguish daily signals from natal fallback |
| Personal signs and layers | `GET /v1/astrology/profile/safe-astro` and the personal catalog endpoint | Approved safe summary only |
| Discoverable people | `GET /v1/discovery/people` | Authenticated, 18+, server ordered, deduplicated and block-aware |
| Connections / requests | `GET /v1/connections` and existing create endpoint | Canonical pairs and explicit confirmation |
| Compatibility entry | `POST /v1/compare` (`scoring_version: v2`) | Only requested for an accepted connection |
| Notifications | Existing notification API and Supabase Realtime | Shared AppShell behavior |

A change to Home's design does not change discovery eligibility, scoring, API contracts, authentication or privacy rules.

## Verification

- `npm run build --prefix frontend`, then the frontend unit tests.
- Inspect 320, 360, 390, 768, 1280 and 1440px widths with real Georgian text: no horizontal overflow, nothing covering content, and independent failure and retry.

## Design status

Open. No version of Home has Founder visual approval. Earlier directions are history: see [FDR-2026-05](FOUNDER_DECISION_RECORDS.md#fdr-2026-05-visual-design-reopened).
