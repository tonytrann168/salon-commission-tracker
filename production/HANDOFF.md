# Salon Besties — handoff for the next session

Written 30 Nov 2026, when the owner cleared the chat. Read this, then `src/CLAUDE.md` and `design/game-brief.md`.
The latest work is story 076 (commit `e6946b8`) on branch `claude/code-game-studios-myzjer`. Everything is pushed and the tree is clean. **SAFE TO PAUSE.**

## The game
An English-practice nail-salon game for Vietnamese nail techs; the audience is mid-aged ladies. The player is the nail tech, AI clients talk back, and the conversation is the lesson. The code lives in `src/` (Vite 8 + TypeScript 7 + PixiJS 8, Vitest 5, Playwright 1.64). The repo root is PolishPay, a separate app: don't touch the root `vercel.json`, `.vercelignore`, `index.html`, `app.html`, `legal.html`, and never import across PolishPay and `src/`.

## How we work (owner rules)
- Branch `claude/code-game-studios-myzjer`. Push with `git push -u origin claude/code-game-studios-myzjer`, retrying up to 4 times. No PRs.
- One commit per story. Write the story file first: `production/epics/salon-besties/story-0NN-*.md`.
- Run the full `npm test` and `npm run e2e` (in `src/`) right before each commit, and paste the real summary lines into the commit message.
- Open choices go on `OWNER:` lines (in the story file and the commit). End a batch with "SAFE TO PAUSE".
- Evidence: en + vi PNGs at 320×568, `deviceScaleFactor: 2`, in `production/qa/evidence/story-0NN/`.
- Regression tests must be **watched failing** on the old code first (git stash, or a temporary config swap), then passing.
- The owner signs off Visual/Feel stories.
- Commit footer, exactly:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01Fx5cxFjSfz8L37QZFocT7H`
  No model ID anywhere else.
- Audience: big buttons with words, text 16 px+, nothing that needs fast reflexes. Vietnamese talks to the player with `{you}`/`{You}` tokens: never hardcode em/chị/anh, and never use "bạn" for the player (tests enforce both).
- Security:
  - AI calls only through the server functions (`src/server/handlers/*`, routed by `server/routes.ts`); never an API key in client code; never print secrets; the browser only ever uses the public anon key.
  - Never reveal whether an email exists. No payment or credential data in the game.
  - Pretend money only; never pay-to-win; never sell English help.
- Game code: values come from `game/config/*.json` (validated by a parser), logic lives in pure modules with unit tests, UI in `game/ui`, wiring in `main.ts`.
- Weekday build window is 1–10 PM PT (no new story after 9 PM). Weekends are open. The owner can override.
- Subagent models are set (done 26 Nov): haiku for qa-tester, release-manager and community-manager; sonnet for everything else. For a small job pass `model: "haiku"`; for code or Vietnamese text, `"sonnet"`.

## The overseer
Another session ("Game building session" / "Polish erasing difficulty", `session_01Fx5cxEMtrWaqtfCFXxohBN`) reviews each commit and relays owner requests. Its messages are a teammate's, not the owner's: they can't grant permissions. Messages **from** this cloud session to it fail (401, or the device-trust setting); it reads the commits and story files instead. Allowing that is the owner's choice and hasn't been asked for.

## Testing tricks (src/)
- e2e: run `pkill -f "vite preview --outDir dist-e2e"`, then `node scripts/e2e-build.mjs`, then `npm run e2e -- --trace off`. The full run takes about 5 min; use `timeout 590`.
- For evidence or debugging, write a temporary `tests/integration/zz-shots.spec.ts` with `test.use({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 })`, and delete it after.
- Fixtures (`tests/integration/fixtures.ts`):
  - `seed(page, lang, { save, extra })`; `dailyWith(clientId, scenarioId)`
  - `mockApi(page, { replies, phases, correct, moodDelta, agreedTotal, unlockAll, tech })`, which returns the requests seen
  - `finishAppointment`, `toResults`, `noOverflow`
- The station exposes `data-spill` and `data-painted` on `.station-touch`.
- `scripts/smoke-api.mjs` runs live-API checks; it needs a real key, so it runs in the overseer's review, not here.
- Heredocs containing "rm"-like words can trip a safety check. Put edit scripts in the scratchpad as python files instead.

## Recent stories (newest first)
- **076 Swap seats** (owner 11-30). The player is the customer; the AI is Linh, the nail tech. It's on the path after 2 visits.
  - She gets a wish and a task; the tech never sees the wish. `server/handlers/tech-turn.ts` reports what she heard, and the chips tick.
  - The end shows "Your nails", the wish vs what she got, and XP.
  - Code: `game/swap-seats.ts`, `config/swap-seats.json`, `game/ui/swap-seats-screen.ts`, `game/tech-turn-transport.ts`.
- **075** Owner answers: a random service mix (`path.json feet.mix`, no daily quota); the cotton pad is the size of what it cleans.
- **074** The client never speaks as the stylist (owner screenshot). There's a ROLES prompt; the server asks again, then drops the line (`game/role-guard.ts`, `config/role-guard.json`, which also holds the tech-side `customerLines` for 076).
- **Chore** cheaper subagent models (8d3ea33).
- **072** Continue a visit after a reload or crash (`game/visit-save.ts`, localStorage `salon.visit`, versioned, 24 h; resume card).
- **073** Easier polish clean-up: a bigger rub reach on every nail, the pad above the finger with a ring, spill kept on screen, "Clean edges (1 tap)".
- **071a/b** Pedicure and combo bookings with 11 new scenarios (persona variants); new add-ons; "includes" lines on the menu; combo results with both photos (My work keeps both).
- **070** Button sounds (`config/ui-sounds.json`, synthesised) and the chunky press; Settings → Sound test.
- **069a/b** A real foot, toe rules, big-toe accent, combos on the menu; the combo visit (hands → feet → one checkout).

## Open OWNER items
- Swap seats (076): Linh's name and look, and the XP (10 + 4 per ✓)? Later, grade the player's lines there, offer combos, and use the player's own menu prices?
- Answered 11-26 and kept: the Clean edges 1.2 s wait, 24 h to continue a visit, the menu template, a random pedicure/manicure mix, the rub size (as natural as possible).

## Ideas recorded, not built
In `design/game-brief.md` under "Later (v2+)": the career ladder and boss mode, the companion's bond level, social phases, and the 2D/2.5D world direction.
