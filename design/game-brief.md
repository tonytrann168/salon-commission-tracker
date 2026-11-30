# Game Brief: Salon Besties

**One-sentence pitch:** An educational phone game where Vietnamese nail techs build real-world English by working the chair: talk (typed or out loud) with AI clients who speak at your level, get Vietnamese help the moment you need it, and your AI best friend corrects you gently, remembers what you've learned, and grows with you from Junior Tech to Master Tech.

## Pillar: Mai, the soul of the game *(owner, 2026-11-10)*
Mai, the player's mascot best friend, is the main reason to play and to come back. She is a supportive companion and coach, not a fixer: she is there when the player wants her (an on-demand bubble), remembers them, greets them by name, notices their progress and streaks, cheers their wins and is gentle after a bad appointment, never shaming. Her look is drawn by an outside designer as a complete figure (full body; the bubble shows her head and shoulders, while her panel, conversations and dress-up show the full figure), built as a swappable skin with accessory slots so she can be dressed up, and later re-skinned for the hair salon.
- **Like raising and dressing up a pet** *(owner, 2026-11-10)*: the player cares for her, she grows with them, and dressing her up is part of the fun.
- **Female or male, and renamable**: the player picks a female or male companion at the first meeting (changeable later) and can rename them; "Mai" is only the default name. In Vietnamese the female companion calls herself "chị" and the male one "anh"; English uses she/he.
- **LATER (v2+, not scheduled; needs player accounts, a backend and moderation):** companion contests; social play where players have their own character with the companion alongside, or the companion visits other players' salons as their representative. See story 014.

## Core loop
- Pick a client (easy / medium / hard) or a shift of several; clients speak English pitched to your English level (Beginner / Some / Comfortable / Fluent).
- Run the appointment in English: consultation → service in the nail art station while keeping the conversation going → checkout and rebooking. Stuck? Tap a client line to translate it, or type in Vietnamese with "Help me say it" and re-type the English to send.
- Get stars, a tip and a review, plus a scorecard that includes an English score; the bestie whispers corrections and debriefs you, and a Vietnamese recap gives you better English lines to try. New salon phrases go into your phrasebook.
- The game raises or lowers your level as you improve; spend tips on upgrades, rank up, and come back for the daily challenge client.

## Player goal & fail state — what "working" looks like
- **Goal:** serve a client fully in English at your level — 5 stars, a good tip, a rebooking — and come away with new phrases learned.
- **Fail:** the client walks out (mood hits zero) or leaves a 1–2 star review. **At Beginner and Some, English mistakes never lower the client's mood or cause a walk-out** — only how you treat the client does; at Comfortable and Fluent, clients react to unclear English realistically.
- **A session is complete when** the client has checked out, the bestie debrief and the Vietnamese recap have been shown, and new phrases are in the phrasebook.

## MVP — what must exist to be the game
1. **Live client appointment:** a Claude-run client you talk to by text or voice — consultation, service, checkout — with a live mood meter and an expressive portrait; voice includes pronunciation practice.
2. **English in the chair:** pick your English level at the start; clients adapt (short, slow, simple sentences for Beginner → slang, idioms and speed for Fluent); level-fair mood rules as in the fail state above.
3. **Vietnamese help:** tap any client line to translate it; "Help me say it" (type Vietnamese → English shown → re-type it in English to send); a full Vietnamese mode with English shown side by side; menus and buttons in Vietnamese.
4. **Signature bestie & learning loop:** optional whispered hints and corrections right after a mistake ("You said… → Better: …"), a debrief with a full English review, a Vietnamese recap with better lines to try, a phrasebook of salon phrases learned, memory of past sessions, and level auto-adjust after a few appointments (up is automatic, with a small celebration; down is only ever a suggestion the player accepts or declines).
5. **Scoring:** stars, tip and review, plus a scorecard on greeting, consultation, upsell, rebooking and problem handling, and an English score (clarity, politeness, grammar/vocabulary) weighted by the player's level.
6. **Nail art station:** shape, base color, polish, core art tools (gradients, gems, stickers); the client judges the result against what they asked for.
7. **Clients & progression:** ~9 clients across easy / medium / hard (picky, rude/impatient, complaints & redos, price & booking issues; realistic but clean); tips buy upgrades and polishes; ranks Junior → Master Tech with badges; daily challenge client with a streak.

## Keep — what must survive every change
- Expressive faces: moods readable at a glance.
- 5–20 minute sessions that fit between real clients.
- A kind bestie: Mai is supportive, on demand, and the reason players return.
- Real-salon situations.

## Avoid — what this game must never do
- Mistakes punishing Beginner or Some players.
- Mocking accents or background.
- Walls of English text at Beginner.
- Nagging corrections.

## Out of scope — not building this (v1; all planned for later)
- Hair salon (next location)
- Languages other than English (learned) and Vietnamese (help)
- Mirror role swap (player as the client; tech copies the player, or a different tech)
- Story campaign chapters (beauty school → salon owner)
- Leaderboards and sharing
- Payments of any kind. **Monetization note (owner, 2026-11-10):** v1 is free, with no purchases. Later, a cosmetic shop sells accessories and outfits for Mai (free ones are earned by playing). Never pay-to-win, and never put English help, translations or corrections behind a payment. The tips-shop items that change play (Fine brush, Clean-up pen, Comfy chair, and any later tool or station upgrade) are earned with in-game tips only and must never be sold for real money.
- Native App Store / Google Play apps (v1 is an installable web app)
- PolishPay integration
- Managing the appointment book *(owner, 2026-11-15, story 062)*: the player schedules, accepts and reschedules bookings. For now the day's booked guests are given ("Today's appointments", with times and services from the menu, a small XP bonus each) and walk-ins come between them.

## Later (v2+): owner vision *(owner, 2026-11-15; documentation only, not being built)*
- Career ladder: Junior tech → Tech → Senior tech → Manager → Salon owner → several salons; the XP levels and titles feed it, with the big steps at level milestones.
- Boss mode (owner rank): hire nail techs, each with skill, speed, personality and English level.
- Boss mode money: earn by commission on their work (e.g. 60/40), minus supply costs and rent; spend on decorations and upgrades with small buffs.
- Boss mode problems: a client complains about a tech, a tech is late, two techs argue, a raise request, a supply runs out.
- Every boss problem is an English (or vi↔en) conversation the player handles, so learning stays at the centre.
- Mai/Long have their own bond level, separate from the player's, earned by daily practice, lessons and streaks (never money).
- Each bond level unlocks outfits or poses, new lesson types (phone calls, complaints, staff talk) and more expressive reactions.
- Phase 1: single-player is solid and published.
- Phase 2: async social: visit other players' salons and leave a gift or a review (no live chat).
- Phase 3: contests and leaderboards.
- Phase 4: a shared map of player-owned salons in different locations.
- Constraint: no free text between players without moderation and safety work in place first.
- Swap seats (owner idea, 11-25): sometimes the player can choose to be the CUSTOMER, and the AI is the nail tech. The player practises asking for what she wants (colour, shape, price, "can you fix this?") and hears how a good tech talks. Built as an MVP in story 076 (owner 11-30: "let's add it now"); the main game's client is still always the customer (story 074).
- World direction (owner 11-19): grow into a 2D / 2.5D world, not 3D. Order: (1) finish the core game; (2) a decoratable salon room (top-down or angled 2.5D, cozy life-sim style); (3) a town map with your salon and other salons; (4) visiting friends' salons and multiple locations. The nail station and chat stay as close-up screens. 3D only if the game grows big. Keep game logic, configs, state and the AI layer separate from rendering so the front end can change later.

## Build order
1. One client, text only, with mood meter and portraits *(built: stories 001, 009)*.
2. Scoring with the English score (002).
3. English in the chair: level pick, client adaptation, tap-to-translate, Help me say it, full Vietnamese mode (010) — the riskiest question now: can a Beginner actually get through an appointment and learn from it?
4. Menus and buttons in Vietnamese (008) — Beginners can't use English menus.
5. Signature bestie (003).
6. Learning loop: whispers and debrief corrections, Vietnamese recap, phrasebook, level auto-adjust (011).
7. Voice in and out, with pronunciation practice (004) — the free word-level check first; a paid pronunciation-assessment service only if playtests ask for it.
8. Nail art station (005).
9. Client roster (006), then progression and daily hooks (007).

---
**Who it's for / what they feel:** Vietnamese nail techs at any English level, playing 5–20 minutes between clients, who come away less nervous and more confident speaking English with real clients — and proud of how they handle people.

**Art & audio direction:** cute, stylish 2D with very expressive faces (moods readable at a glance), trendy pastel salon, upbeat lo-fi music, voiced characters.

**Reference game:** *Good Pizza, Great Pizza* — v1 keeps its read-the-customer-while-you-make-their-order loop, except the customers talk back live and the conversation is your English lesson.

**Notes:** educational first, still a real game: the hooks stay. Career sim is the frame (ranks, upgrades); quick single client vs full shift gives the arcade side. AI: Claude for clients, bestie, translation, corrections and scoring; a separate voice service for speech.
