# JESTER design

**Status: OPEN** since 2026-12-18 ([FDR-2026-05](../FOUNDER_DECISION_RECORDS.md#fdr-2026-05-visual-design-reopened))

No visual direction is approved. Earlier directions did not fit the product, so we are looking for the right one step by step. This is the only document that sets design rules. If another file sounds stricter, this one wins.

## What design has to serve

- **The product:** people understanding themselves and each other. ME → YOU → US → MORE PEOPLE. See [Product Foundation](../JESTER_PRODUCT_FOUNDATION.md).
- **The voice:** sharp, funny, perceptive, never cruel. The Georgian text is JESTER's most distinctive asset. See [Tone of Voice](../JESTER_TONE_OF_VOICE.md).
- **The people:** adults, mainly 18–28, Georgian-first, mostly on a phone.

## What stays fixed

These come from product, privacy and legibility, not from taste.

1. Birth data, exact chart positions and private information never appear to others.
2. Nothing fabricated: no invented scores, people, activity or quotes.
3. Sending an invitation is a deliberate act, and the recipient decides separately. Moving between people never sends anything.
4. JESTER is not presented as dating-only or as a horoscope product. Non-romantic intents are not framed romantically.
5. Safety, error, billing and account screens are calm and clear.
6. Text is readable: at least 4.5:1 contrast for normal text and 3:1 for large text and essential controls. Meaning is never carried by color alone, keyboard focus is visible, and reduced motion is respected.
7. Georgian is set properly: the typeface covers Mkhedruli, lines do not collide, and layouts survive words 20–35% longer than English.
8. Real states are designed, not only ideal ones: no photo, long text, empty, loading, error.

## What is open

Everything else, including:

| Question | Where we are |
| :--- | :--- |
| Main color and palette | Two candidates exist: the logo palette (terracotta, dusty rose, cream, espresso, copper) and the carrot orange now in the app. A third is possible. |
| Typeface | The app uses Noto Sans Georgian. Serif, display and mixed pairings are open. |
| How far the jester identity goes | The logo is a three-pointed hat with bells. Using the hat, bells, stage or pattern in the interface is allowed to be explored. |
| Light, dark or both | Open. |
| Photo shapes and ratios | The app uses 3:4 and circles. Open. |
| What a profile without a photo looks like | Open, and important: many real profiles have none. |
| Layout, density, cards or no cards, corners, motion | Open. |
| How people are browsed | Grid, list, deck, carousel or something else. Rule 3 applies to all of them. |
| Whether and how a score is shown | Open. A real score always comes with an explanation. |
| Whether sign symbols appear in the interface | They do today. Open. |

Earlier experiments warned against equal white card grids, purple cosmic imagery, clown or medieval costume and cartoon mascots. Treat these as lessons about what felt generic, not as bans.

## How we decide

1. Try an idea on real screens with real Georgian text, in `design/visual-studio/`, without changing the app.
2. The Founder looks at the rendered result on a phone-sized screen.
3. Only an explicit Founder "yes" makes something a rule. Record it in the [decision records](../FOUNDER_DECISION_RECORDS.md) and move it from "open" to "fixed" here.
4. Critics' scores and passing tests are not approval.

One idea is enough to start. Three concepts are not required.

## Assets

- [Brand identity board](jester_brand_identity_board.png): hat logo and logo palette. Logo files are in `frontend/src/assets/brand/`.
- [Earlier UI mockup](JESTER_SELECTED_UI_MOCKUP_REFERENCE.png): source of the carrot orange palette. A reference, no longer the target.

## What the app uses now

These describe existing code so that engineers can maintain it. They do not limit new design.

- [Current colors](JESTER_COLOR_DESIGN_SYSTEM_V1.md), with [`jester.tokens.json`](jester.tokens.json) and [`jester.reference-tokens.css`](jester.reference-tokens.css)
- [Current photo formats](JESTER_MEDIA_DESIGN_SYSTEM_V1.md)

Two automated tests, `colorTokensGuard.test.ts` and `mediaFormatGuard.test.ts`, protect the current interface from accidental drift. When a new design is approved, the code, these tests and these pages change together.

Older proposals are in the [design archive](../archive/design/).
