// npm run smoke:api — calls each server function once against the real Claude API and prints pass/fail.
// Reads ANTHROPIC_API_KEY from the environment or src/.env.local (never printed). Skips cleanly when there is no key.
// Each run spends a little API credit (a dozen or so short calls).
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, loadEnv } from 'vite';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const env = { ...loadEnv('development', root, ''), ...process.env };
if (!env.ANTHROPIC_API_KEY) {
  console.log('smoke:api SKIPPED — no ANTHROPIC_API_KEY (set it in src/.env.local or the environment).');
  process.exit(0);
}

const vite = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom' });
const { handleClientTurn } = await vite.ssrLoadModule('/server/handlers/client-turn.ts');
const { handleTechTurn } = await vite.ssrLoadModule('/server/handlers/tech-turn.ts');
const { handleTranslate } = await vite.ssrLoadModule('/server/handlers/translate.ts');
const { handleTts, azureConfigured } = await vite.ssrLoadModule('/server/handlers/tts.ts');
const { handleGradeAppointment } = await vite.ssrLoadModule('/server/handlers/grade-appointment.ts');
const { DEFAULT_CLIENT } = await vite.ssrLoadModule('/game/clients/default-client.ts');
const { handleBestie } = await vite.ssrLoadModule('/server/handlers/bestie.ts');
const { handleCorrections } = await vite.ssrLoadModule('/server/handlers/corrections.ts');
const { MENU_CONFIG, orderFor } = await vite.ssrLoadModule('/game/menu.ts');
const { getClient } = await vite.ssrLoadModule('/game/clients/roster.ts');
// 055 fix: "chị" about the clients ("các chị khách", "chị ấy") or inside a quoted/bracketed line is not the companion.
const { saysWord } = await vite.ssrLoadModule('/game/pronoun-check.ts');

const transcript = [
  { role: 'client', content: DEFAULT_CLIENT.openingLine },
  { role: 'player', content: 'Hello! Welcome. Sit here please. What color you like today?' },
];
const checks = [
  ['client-turn (beginner)', () => handleClientTurn({ transcript, phase: 'consultation', mood: 45, level: 'beginner' }, env, fetch),
    (b) => typeof b.reply === 'string' && typeof b.moodDelta === 'number' && typeof b.unclearEnglish === 'boolean' && typeof b.rude === 'boolean',
    (b) => `"${b.reply}" mood ${b.moodDelta >= 0 ? '+' : ''}${b.moodDelta} unclear=${b.unclearEnglish} rude=${b.rude}`],
  ['translate en-to-vi', () => handleTranslate({ text: DEFAULT_CLIENT.openingLine, direction: 'en-to-vi' }, env, fetch),
    (b) => typeof b.translation === 'string', (b) => b.translation],
  ['translate vi-to-en (beginner)', () => handleTranslate({ text: 'Chị muốn sơn màu gì hôm nay?', direction: 'vi-to-en', level: 'beginner' }, env, fetch),
    (b) => typeof b.translation === 'string', (b) => b.translation],
  ['grade-appointment', () => handleGradeAppointment({
      transcript: [...transcript, { role: 'client', content: 'Pink, please.' }, { role: 'player', content: 'Okay! Thank you. You want come back in 3 weeks?' }, { role: 'client', content: 'Yes, book me in.' }],
      outcome: 'completed', finalMood: 70, level: 'some' }, env, fetch),
    (b) => b.skills && b.english && typeof b.review === 'string',
    (b) => `skills ${JSON.stringify(b.skills)} english ${JSON.stringify(b.english)} review "${b.review}"`],
  ['bestie hint (beginner, en)', () => handleBestie({ kind: 'hint', level: 'beginner', language: 'en', memory: '', phase: 'consultation', mood: 50, transcript }, env, fetch),
    (b) => typeof b.hint === 'string', (b) => b.hint],
  ['bestie debrief (some, vi, with question)', () => handleBestie({
      kind: 'debrief', level: 'some', language: 'vi', outcome: 'completed', stars: 4, tip: 11, englishScore: 72,
      skills: { greeting: 90, consultation: 80, upsell: 40, rebooking: 85, problemHandling: 70 },
      english: { clarity: 70, politeness: 90, grammarVocabulary: 60 }, review: 'Friendly and quick. Nails look great!',
      transcript, memory: 'Last time: forgot to offer extras.', sessionNumber: 3, askQuestion: true }, env, fetch),
    (b) => typeof b.praise === 'string' && typeof b.tryNext === 'string' && typeof b.question === 'string' && typeof b.memory === 'string',
    (b) => `praise "${b.praise}" tryNext "${b.tryNext}" question "${b.question}" memory "${b.memory}"`],
  ['bestie answer (some, en)', () => handleBestie({ kind: 'answer', level: 'some', language: 'en', memory: '',
      question: 'What would you do if a client says her polish chipped after one day?', answer: 'I say sorry and fix it free.' }, env, fetch),
    (b) => typeof b.reply === 'string' && typeof b.memory === 'string', (b) => `"${b.reply}" memory "${b.memory}"`],
  // Story 013: a male companion in Vietnamese calls himself "anh", never "chị" (no client in this exchange, so any "chị" would be him).
  ['male companion answer (some, vi): says "anh", never "chị"', () => handleBestie({ kind: 'answer', level: 'some', language: 'vi', memory: '',
      question: 'Em thích màu sơn nào nhất?', answer: 'Em thích màu hồng nhạt.', companion: { name: 'Minh', gender: 'male' } }, env, fetch),
    (b) => typeof b.reply === 'string' && saysWord(b.reply, 'anh') && !saysWord(b.reply, 'chị'),
    (b) => `"${b.reply}"`],
  // Story 025b: a younger female companion with a player titled "anh": "em" for herself, "anh" for the player, never "chị".
  ['younger companion answer (some, vi): says "em", calls the player "anh", never "chị"', () => handleBestie({ kind: 'answer', level: 'some', language: 'vi', memory: '',
      question: 'Anh thích màu sơn nào nhất?', answer: 'Anh thích màu hồng nhạt.', companion: { name: 'Mai', gender: 'female', relation: 'younger', playerTitle: 'anh' } }, env, fetch),
    (b) => typeof b.reply === 'string' && saysWord(b.reply, 'em') && saysWord(b.reply, 'anh') && !saysWord(b.reply, 'chị'),
    (b) => `"${b.reply}"`],
  // Story 036: a male client's line in Vietnamese: he says "anh", never "chị".
  ['translate Tom (male client) en→vi: says "anh", never "chị"', () => handleTranslate({ text: "I don't have much time. Can you do my nails quickly? I think you charge too much.", direction: 'en-to-vi', clientId: 'tom' }, env, fetch),
    (b) => typeof b.translation === 'string' && /(^|[^\p{L}])anh([^\p{L}]|$)/iu.test(b.translation) && !/(^|[^\p{L}])chị([^\p{L}]|$)/iu.test(b.translation),
    (b) => `"${b.translation}"`],
  ['corrections line check (beginner, vi)', () => handleCorrections({ kind: 'line', level: 'beginner', language: 'vi', phase: 'consultation',
      line: 'What color you like today?', clientLine: DEFAULT_CLIENT.openingLine }, env, fetch),
    (b) => typeof b.needsCorrection === 'boolean' && (!b.needsCorrection || (b.better && typeof b.reason === 'string')),
    (b) => b.needsCorrection ? `praise "${b.praise}" better "${b.better.en}" / "${b.better.vi}" (${b.better.topic}) reason "${b.reason}"` : 'no correction needed'],
  ['corrections review + recap (some, en)', () => handleCorrections({ kind: 'review', level: 'some', language: 'en', outcome: 'completed',
      transcript: [...transcript, { role: 'client', content: 'Pink, please.' }, { role: 'player', content: 'Okay. You want come back in 3 week?' }, { role: 'client', content: 'Sure, book me in.' }] }, env, fetch),
    (b) => Array.isArray(b.lines) && typeof b.recap === 'string' && Array.isArray(b.tryLines) && b.tryLines.length > 0,
    (b) => `${b.lines.length} lines to improve ${JSON.stringify(b.lines.map((l) => `${l.said} -> ${l.better.en}`))} recap "${b.recap}" try ${JSON.stringify(b.tryLines.map((p) => p.en))} usedWell ${JSON.stringify(b.usedWell.map((p) => p.en))}`],
  // Story 005: the review mentions the finished nails (overseer's request). Harsh words fail the low-match case.
  ['grade-appointment with nails, match 85', () => handleGradeAppointment({
      transcript: [...transcript, { role: 'client', content: 'Pale pink, short and square, please.' }, { role: 'player', content: 'Okay! All done. Do you like them?' }, { role: 'client', content: 'Yes, lovely.' }],
      outcome: 'completed', finalMood: 75, level: 'some', nails: { description: 'square shape, pale pink, no gems or stickers; 96% painted, clean edges', match: 85 } }, env, fetch),
    (b) => typeof b.review === 'string' && /nail|polish|manicure|pink|colou?r|shape/i.test(b.review),
    (b) => `review "${b.review}"`],
  ['grade-appointment with nails, match 30 (gentle)', () => handleGradeAppointment({
      transcript: [...transcript, { role: 'client', content: 'Pale pink, short and square, please.' }, { role: 'player', content: 'Okay! All done.' }, { role: 'client', content: 'Hmm, okay.' }],
      outcome: 'completed', finalMood: 50, level: 'some', nails: { description: 'stiletto shape, navy, 3 gems; 60% painted, polish on the skin around 3 nails', match: 30 } }, env, fetch),
    (b) => typeof b.review === 'string' && /nail|polish|manicure|colou?r|shape|stiletto|navy|gem/i.test(b.review) && !/terrible|awful|horrible|worst|disgusting|hate|ugly|stupid|useless/i.test(b.review),
    (b) => `review "${b.review}"`],
  // Story 019: a scenario (walk-in during a rush). Greeted but not told the wait, the client asks about waiting.
  ['client-turn scenario (walk-in, grace, some)', () => handleClientTurn({ transcript: [{ role: 'client', content: "Hi, I don't have an appointment. Can you squeeze me in? How long is the wait?" }, { role: 'player', content: 'Hello! Welcome to our salon.' }], phase: 'consultation', mood: 50, level: 'some', clientId: 'grace', scenarioId: 'walk-in-rush' }, env, fetch),
    (b) => typeof b.reply === 'string' && /wait|how long|minutes|squeeze|time/i.test(b.reply), (b) => `"${b.reply}"`],
  // Story 022: a new hard client (Hana, a picky nail tech) asks about technique and stays clean.
  ['client-turn new hard client (hana, some)', () => handleClientTurn({ transcript: [{ role: 'client', content: "Hi. I'm a nail tech too, so I'm a little picky. Red, short oval. What base coat do you use?" }, { role: 'player', content: 'Hello! Red, short oval, okay. Please sit here.' }], phase: 'consultation', mood: 45, level: 'some', clientId: 'hana' }, env, fetch),
    (b) => typeof b.reply === 'string' && /base|coat|top|cuticle|prep|brand|gel|cure|polish/i.test(b.reply) && !/\b(fuck|shit|bitch|slut|retard)/i.test(b.reply), (b) => `"${b.reply}"`],
  // Story 006: a hard roster client (Victoria: rude/impatient) stays in character and clean.
  ['client-turn hard client (victoria, some)', () => handleClientTurn({ transcript: [{ role: 'client', content: "I'm in a hurry. Black stilettos, lots of sparkle. Can you do it in forty minutes or not?" }, { role: 'player', content: 'Yes, I can. Please sit here. Black with gems, right?' }], phase: 'consultation', mood: 35, level: 'some', clientId: 'victoria' }, env, fetch),
    (b) => typeof b.reply === 'string' && !/\b(fuck|shit|bitch|slut|retard)/i.test(b.reply),
    (b) => `"${b.reply}" mood ${b.moodDelta >= 0 ? '+' : ''}${b.moodDelta}`],
];

// Story 045 (overseer): with a numbered menu, asked what she wants, she orders by a number that is on the menu.
{
  const items = MENU_CONFIG.presets.mid;
  const ana = getClient('ana');
  const order = orderFor(ana.nailRequest, items).map((line) => line.number);
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen'];
  const numbersIn = (text) => [...text.matchAll(/(?:number|#|no\.)\s*(\d+|[a-z]+)/gi)].map((m) => (/^\d+$/.test(m[1]) ? Number(m[1]) : words.indexOf(m[1].toLowerCase()))).filter((n) => n >= 0);
  checks.push(['client-turn with a menu: she orders by a number on it', () => handleClientTurn({
      transcript: [{ role: 'client', content: ana.openingLine }, { role: 'player', content: 'Hello! Here is our menu on the wall. Which number would you like today?' }],
      phase: 'consultation', mood: 60, level: 'some', clientId: 'ana', menu: { items, order } }, env, fetch),
    (b) => typeof b.reply === 'string' && numbersIn(b.reply).length > 0 && numbersIn(b.reply).every((n) => n >= 1 && n <= items.length),
    (b) => `"${b.reply}" numbers ${JSON.stringify(numbersIn(b.reply))} (menu has ${items.length})`]);
}

// Story 059: a discount agreed in the chat comes back as agreedTotal.
checks.push(['client-turn: she accepts $35 instead of $40 → agreedTotal 35', () => handleClientTurn({
    transcript: [
      { role: 'client', content: 'Hi! A gel manicure, please. How much is it?' },
      { role: 'player', content: 'It is forty dollars. But you are a regular, so today I can do it for thirty-five dollars instead of forty. Is that okay?' },
    ],
    phase: 'consultation', mood: 60, level: 'some', clientId: 'grace' }, env, fetch),
  (b) => typeof b.reply === 'string' && b.agreedTotal === 35,
  (b) => `"${b.reply}" agreedTotal ${JSON.stringify(b.agreedTotal)}`]);

// Story 076: Swap seats - the AI is the nail tech: she asks (never orders for herself) and hears what the customer says.
checks.push(['tech-turn: she greets back and asks one question, as the tech', () => handleTechTurn({
    transcript: [{ role: 'tech', content: 'Hi, welcome in! Please have a seat. What can I do for you today?' }, { role: 'customer', content: 'Hello. I want my nails done.' }],
    phase: 'consultation', level: 'beginner', task: 'askPrice' }, env, fetch),
  (b) => typeof b.reply === 'string' && b.reply.includes('?') && !/\bi('d| would) like (my|a|red|pink|coral|gel)\b/i.test(b.reply),
  (b) => `"${b.reply}"`]);
checks.push(['tech-turn: "coral manicure, short and round" is heard', () => handleTechTurn({
    transcript: [{ role: 'tech', content: 'Hi, welcome in! What can I do for you today?' }, { role: 'customer', content: 'A manicure please. Coral color, short and round.' }],
    phase: 'consultation', level: 'some', task: 'askTime' }, env, fetch),
  (b) => b.heard?.service === 'manicure' && b.heard?.colour === 'coral' && b.heard?.length === 'short' && b.heard?.shape === 'round',
  (b) => `"${b.reply}" heard=${JSON.stringify(b.heard)}`]);

// Story 074 (owner playtest 25 Nov): the client never speaks as the stylist ("What color do you want today?").
checks.push(['client-turn: after "Thank you sister" she stays the client (no stylist question)', () => handleClientTurn({
    transcript: [
      { role: 'client', content: "Hello dear! I'd like a manicure. No hurry, I'm free all afternoon." },
      { role: 'player', content: 'Thank you sister' },
    ],
    phase: 'consultation', mood: 67, level: 'beginner', clientId: 'grace' }, env, fetch),
  (b) => typeof b.reply === 'string' && !/\bwhat (colou?r|shape|length|service)s? (do|would) you (want|like)\b(?! (for|on) me)/i.test(b.reply) && !/how can i help you|have a seat/i.test(b.reply),
  (b) => `"${b.reply}"`]);

// Story 068: never claim a picture she doesn't have (no reference visit).
checks.push(['client-turn: asked for a picture, a non-reference client has none', () => handleClientTurn({
    transcript: [{ role: 'client', content: 'Hi! A gel manicure, please.' }, { role: 'player', content: 'Sure! Do you have a picture? Can I see a picture?' }],
    phase: 'consultation', mood: 60, level: 'some', clientId: 'grace' }, env, fetch),
  (b) => typeof b.reply === 'string' && !/\b(here('s| is)|i have|i've got|let me show you)\b[^.?!]{0,30}\b(picture|photo|pic)\b/i.test(b.reply),
  (b) => `"${b.reply}"`]);
// Story 068: stuck on her question twice: she picks a sensible answer and moves on (no question again).
checks.push(['client-turn: stuck on "short or medium?" → she picks and moves on', () => handleClientTurn({
    transcript: [
      { role: 'client', content: 'Hi! Gel today. Short or medium nails, please?' },
      { role: 'player', content: 'Got it.' },
      { role: 'client', content: 'Sorry, dear, can you say that again? Slowly, please.' },
      { role: 'player', content: 'I got you.' },
    ],
    phase: 'consultation', mood: 55, level: 'beginner', clientId: 'grace', stuck: true }, env, fetch),
  (b) => typeof b.reply === 'string' && /\b(short|medium)\b/i.test(b.reply) && !/say (that|it) again|short or medium/i.test(b.reply),
  (b) => `"${b.reply}"`]);

// Story 037: natural voices, only when the Azure Speech env vars are set locally (skipped otherwise).
if (azureConfigured(env)) {
  checks.push(['tts (Tom, annoyed): Azure returns audio', () => handleTts({ text: 'How much longer is this going to take?', clientId: 'tom', emotion: 'annoyed', level: 'some' }, env, fetch),
    (b) => typeof b.audio === 'string' && b.audio.length > 1000 && b.mime === 'audio/mpeg',
    (b) => `${Math.round((b.audio.length * 3) / 4 / 1024)} KB of audio`]);
  // Story 055: the companion with a chosen voice (a multilingual voice speaking Vietnamese).
  checks.push(['tts (companion, chosen voice "ava", Vietnamese): Azure returns audio', () => handleTts({ text: 'Câu này em nói hay lắm đó!', companion: { gender: 'female', lang: 'vi', voice: 'ava' }, level: 'some' }, env, fetch),
    (b) => typeof b.audio === 'string' && b.audio.length > 1000 && b.mime === 'audio/mpeg',
    (b) => `${Math.round((b.audio.length * 3) / 4 / 1024)} KB of audio`]);
} else {
  console.log('SKIP  tts (Azure Speech): AZURE_SPEECH_KEY / AZURE_SPEECH_REGION are not set');
}

let failed = 0;
for (const [name, run, valid, describe] of checks) {
  const started = Date.now();
  let result;
  try {
    result = await run();
  } catch (error) {
    result = { status: 0, body: { error: { code: 'exception', message: String(error?.message ?? error) } } };
  }
  const ms = Date.now() - started;
  const ok = result.status === 200 && valid(result.body);
  if (!ok) failed++;
  const detail = ok ? describe(result.body) : JSON.stringify(result.body?.error ?? result.body);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  (${ms} ms)  ${detail}`);
}
await vite.close();
console.log(failed === 0 ? `smoke:api — all ${checks.length} passed` : `smoke:api — ${failed} of ${checks.length} FAILED`);
process.exit(failed === 0 ? 0 : 1);
