# JESTER design brief

**Status:** Working context, refreshed 2026-12-18  
**Design direction:** Open. What is fixed and what is undecided is listed only in [docs/design/README.md](../../docs/design/README.md).

## The product

JESTER helps adults understand themselves, other people and what happens between them: friendship, collaboration, shared activities, conversation and dating. The loop is ME → YOU → US → MORE PEOPLE.

- *They show the match. JESTER explains the connection.*
- *Score creates curiosity. Interpretation creates value.*
- *The insight becomes the invitation.* People share a line because it is funny and true.

Astronomy is the engine, not the brand. JESTER AI chat exists, but people are the center.

Source: [Product Foundation](../../docs/JESTER_PRODUCT_FOUNDATION.md), [Marketing Foundation](../../docs/JESTER_STRATEGIC_MARKETING_FOUNDATION.md).

## The voice

A royal court jester: says what others are too polite to say, and makes you smile. Witty, sarcastic, perceptive, never cruel. Written natively in Georgian.

> „კომპრომისი შენთვის ეგოს კაპიტულაციაა. ოთახში შემოსვლისთანავე ჰაერს ისე ითვისებ, თითქოს ჟანგბადზე ექსკლუზიური საავტორო უფლება გქონდეს.“

Text lengths to design for: short 140–270 characters, weekly 350–650, deep 650–1,150, shareable quote up to 250. Real texts are in `backend/app/interpretation/data/`. Source: [Tone of Voice](../../docs/JESTER_TONE_OF_VOICE.md).

## The people

Socially curious adults, mainly 18–28, Georgian-first, mostly on a phone. They want a sharp line about their day, a way to understand someone new, something to laugh about with a friend, and a reason to start a conversation.

## Screens today

| Route | Purpose |
| :--- | :--- |
| `/` | Daily message, one person, entry points, new people, personal layers |
| `/discover` | Browse people in a grid or list, filter by interest, name and city |
| `/people/:id` | One person |
| `/people/:id/why`, `/compare/:id` | Us: what happens between two connected people |
| `/connections` | Requests and accepted connections |
| `/messages`, `/chat/:conversation_id` | Conversations with people; JESTER is pinned first |
| `/ai` | JESTER AI chat |
| `/me`, `/me/birth-data` | Own profile and personal insight |
| `/notifications`, `/onboarding`, `/auth/*` | Supporting flows |

Details: [Home](../../docs/HOME_EXPERIENCE.md), [Discovery](../../docs/DISCOVERY_WAVE3.md), [Messaging](../../docs/MESSAGING_WAVE4.md).

## Data reality

- Many profiles have no photo, so the photo-less state is a main case.
- Discover returns age, city, occupation, bio, interests, shared interests, a short observation, sign names and, when available, a real compatibility score.
- `/compare` and `/why` need an accepted connection.
- Not built: profile prompts, lifestyle, values, photo verification. Label them as proposals if a concept uses them.
- Never show birth date, time, place or exact chart positions of another person. Use synthetic people in concepts.

## What we learned from earlier attempts

- The text is bold while the interface around it was pale and generic. The best lines were set small, inside equal cards.
- The logo and the app use different palettes, and attempts averaged them.
- Layouts depended on excellent photos that real profiles often lack.
- Long lists of prohibitions pushed every attempt toward the same safe result.
- Critics' high scores did not match the Founder's judgment.

Earlier experiments are kept in `experiments/` and `canvas/` as history. None is an approved direction.
