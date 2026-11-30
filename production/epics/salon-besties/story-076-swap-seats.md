# Story 076 — Swap seats: be the customer

Type: Feature (owner signs off) · Owner request, 26 Nov ("let's add it now").
Idea recorded in design/game-brief.md (Later), now built as an MVP.

## Why
In the main game the player is always the nail tech. Swap seats lets her sit in the customer's chair: she practises asking for what she wants (colour, shape, length, art, "how much?", "how long?") and hears how a good, patient tech talks. It's the same English, from the other side of the table.

## What (MVP)
- **Where:** a "🔄 Swap seats" button on the salon path (next to Back / More clients), open once the player has had 2 visits (`unlockAfterVisits`).
- **Your wish:** a goal card for this visit, generated from a seed (pure: game/swap-seats.ts, config/swap-seats.json):
  - the service (manicure or pedicure), a colour, a shape, a length (pedicure: short; square or round), and art (none, gems or stickers)
  - one small task: ask the price, ask how long it takes, ask what the service includes, or thank her and say you like your nails
  - each item shows in English with the Vietnamese under it
- **The chat:** the AI nail tech, Linh (her own placeholder face). She does **not** know the wish: the player has to say it.
  - Each turn the server reports what Linh has understood so far (service, colour, shape, length, art) and whether the task is done. The wish chips on the card tick ✓ live.
  - She speaks at the player's English level, one question at a time, and moves consultation → service (a line or two about the steps) → checkout (states a price from the salon menu) → done.
  - Help me say it works here too.
- **She stays the nail tech.** The prompt forbids the customer's lines, and the server checks her reply. If she speaks as the customer ("I'd like red nails, please"), it asks once more with a correction; if she does it again, that sentence is dropped (the mirror of story 074).
- **The end:** "Your nails" is drawn by the game's own nail renderer from what Linh understood, then "Your wish vs what you got": each item ✓ or ✗, plus the task. XP is `base` + `perMatch` for each ✓ (no coins and no money; pretend money only, as always).
- **Server:** a new AI route, `tech-turn` (server/handlers/tech-turn.ts), with the same guard and budget as the other AI routes. The API key stays on the server.

## Built details
- Once the chat starts, the wish card shrinks to a sticky strip at the top, so the ✓ ticks stay in view. Leave visit is a full-width button at the bottom.
- The tech quotes prices from the salon's Mid template menu, not the player's own menu yet.
- XP is added once at the end. No coins and no money.

## Acceptance
- [x] Unit (tests/swap-seats.test.ts):
  - the wish is stable for a seed, valid for the service (pedicure: short, square or round), and every task has en/vi text
  - matching what she heard against the wish
  - XP
  - config validated
  - the tech-turn request and output parsers
  - the prompt has the tech's ROLES and doesn't contain the wish
  - a customer-style reply is asked again, then dropped
- [x] e2e (en + vi, 320 px): path → Swap seats → wish card → chat (tech-turn mocked: she hears colour and shape) → those chips tick ✓ → done → results with "Your nails" and wish vs got; locked before 2 visits.
- [x] Smoke (live API, scripts/smoke-api.mjs): the tech greets and asks a question and never orders for herself; "coral manicure, short and round" is heard. These need the real AI, so they run in the overseer's review.
- [x] Evidence (en + vi, 320×568 @2×) in production/qa/evidence/story-076/:
  - `*-1-path-button.png`
  - `*-2-wish-card.png`
  - `*-3-chat-ticks.png` (the wish as a sticky strip once the chat starts, so each ✓ is seen)
  - `*-4-results.png`
  - `*-5-wish-vs-got.png`

## OWNER
- OWNER: the tech's name and look (Linh), and the XP (base 10, +4 per ✓).
- OWNER: later, should Swap seats also grade the player's lines (the ✨ chips) and offer pedicure + manicure combos?
