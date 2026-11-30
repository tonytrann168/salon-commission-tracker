import { ENGLISH_LEVELS_CONFIG } from '../../game/english-level';
import { MENU_CONFIG } from '../../game/menu';
import { NAIL_ART_CONFIG, NAIL_LENGTHS } from '../../game/nail-art/design';
import { ROLE_GUARD_CONFIG, dropCustomerSentences, speaksAsCustomer } from '../../game/role-guard';
import { SWAP_SEATS_CONFIG } from '../../game/swap-seats';
import type { SwapArt, SwapService, TechHeard } from '../../game/swap-seats';
import { ENGLISH_LEVELS, PHASES } from '../../game/types';
import type { EnglishLevel, Phase, TurnErrorCode } from '../../game/types';

/**
 * Story 076 (owner 11-26): Swap seats. The AI is the NAIL TECH and the player is the customer. One Claude call per
 * turn with a forced tool: her spoken reply, the phase, what she has understood of the customer's wish so far, and
 * whether the customer did her small task. The tech never sees the wish (the player has to say it). She stays the
 * tech: a reply where she orders for herself is asked again with a correction, then dropped. The API key stays here.
 */
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';
const MODEL = 'claude-haiku-5-5';
const MAX_TOKENS = 400;
const UPSTREAM_TIMEOUT_MS = 20_000;
const TOOL_NAME = 'tech_turn';
const MAX_MESSAGES = 60;
const MAX_MESSAGE_CHARS = 600;
const MAX_REPLY_CHARS = 600;

export interface TechTurnRequest {
  transcript: { role: 'tech' | 'customer'; content: string }[];
  phase: Phase;
  level: EnglishLevel;
  /** The customer's small task (id from swap-seats.json), judged by the tech. */
  task: string;
}

export interface TechTurn {
  reply: string;
  phase: Phase;
  heard: TechHeard;
  taskDone: boolean;
}

type ParseResult<T> = { ok: true; value: T } | { ok: false; message: string };
export interface HandlerResponse {
  status: number;
  body: TechTurn | { error: { code: TurnErrorCode; message: string } };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const failure = (status: number, code: TurnErrorCode, message: string): HandlerResponse => ({ status, body: { error: { code, message } } });
const SERVICES: SwapService[] = ['manicure', 'pedicure'];
const ARTS: SwapArt[] = ['none', 'gems', 'stickers'];
const COLOURS = NAIL_ART_CONFIG.palette.filter((p) => !p.shop).map((p) => p.id);

export function parseTechTurnRequest(body: unknown): ParseResult<TechTurnRequest> {
  if (!isRecord(body)) return { ok: false, message: 'Body must be an object.' };
  const { transcript, phase, level, task } = body;
  if (!Array.isArray(transcript) || transcript.length === 0 || transcript.length > MAX_MESSAGES) return { ok: false, message: 'Invalid transcript.' };
  const messages: TechTurnRequest['transcript'] = [];
  for (const m of transcript) {
    if (!isRecord(m) || (m.role !== 'tech' && m.role !== 'customer') || typeof m.content !== 'string' || !m.content.trim() || m.content.length > MAX_MESSAGE_CHARS) return { ok: false, message: 'Invalid message.' };
    messages.push({ role: m.role, content: m.content });
  }
  if (messages.at(-1)?.role !== 'customer') return { ok: false, message: 'The last message must be the customer\'s.' };
  if (!PHASES.includes(phase as Phase) || phase === 'done') return { ok: false, message: 'Invalid phase.' };
  if (!ENGLISH_LEVELS.includes(level as EnglishLevel)) return { ok: false, message: 'Invalid level.' };
  if (typeof task !== 'string' || !SWAP_SEATS_CONFIG.tasks.some((t) => t.id === task)) return { ok: false, message: 'Invalid task.' };
  return { ok: true, value: { transcript: messages, phase: phase as Phase, level: level as EnglishLevel, task } };
}

/** What she heard: only known values are kept (anything else is "not heard yet"). */
function parseHeard(raw: unknown): TechHeard {
  const h = isRecord(raw) ? raw : {};
  return {
    ...(SERVICES.includes(h.service as SwapService) ? { service: h.service as SwapService } : {}),
    ...(COLOURS.includes(h.colour as string) ? { colour: h.colour as string } : {}),
    ...(NAIL_ART_CONFIG.shapes.includes(h.shape as never) ? { shape: h.shape as TechHeard['shape'] } : {}),
    ...(NAIL_LENGTHS.includes(h.length as never) ? { length: h.length as TechHeard['length'] } : {}),
    ...(ARTS.includes(h.art as SwapArt) ? { art: h.art as SwapArt } : {}),
  };
}

export function parseTechOutput(upstream: unknown): ParseResult<TechTurn> {
  if (!isRecord(upstream) || !Array.isArray(upstream.content)) return { ok: false, message: 'No content in model response.' };
  const block = upstream.content.find((item) => isRecord(item) && item.type === 'tool_use' && item.name === TOOL_NAME);
  if (!isRecord(block) || !isRecord(block.input)) return { ok: false, message: 'Model did not call the tool.' };
  const { reply, phase, heard, taskDone } = block.input;
  if (typeof reply !== 'string' || !reply.trim() || reply.length > MAX_REPLY_CHARS) return { ok: false, message: 'Invalid reply.' };
  if (!PHASES.includes(phase as Phase)) return { ok: false, message: 'Invalid phase.' };
  if (typeof taskDone !== 'boolean') return { ok: false, message: 'Invalid taskDone.' };
  return { ok: true, value: { reply: reply.trim(), phase: phase as Phase, heard: parseHeard(heard), taskDone } };
}

/** The salon menu lines the tech quotes from (the Mid template; a later story may use the player's own menu). */
const priceList = (): string => {
  const items = MENU_CONFIG.presets[MENU_CONFIG.default];
  return items.map((item) => `${item.name.en}: $${item.price}${item.includes ? ` (${item.includes.en})` : ''}`).join('\n');
};

export function buildTechPrompt(level: EnglishLevel, task: string): string {
  const tech = SWAP_SEATS_CONFIG.tech;
  const judge = SWAP_SEATS_CONFIG.tasks.find((t) => t.id === task)?.judge ?? '';
  return `You are roleplaying ${tech.name}, a nail tech in a friendly nail salon, in an English-practice game. The player is the CUSTOMER and is practising how to ask for what she wants. Stay in character at all times.

ROLES
- You are the NAIL TECH serving the customer. Never swap roles: never ask for nails, colours or a service for yourself, never say what YOU would like done, never ask what you owe.
- You do not know what the customer wants. Find out by asking, ONE question at a time: manicure or pedicure, the colour, the shape, the length, and any art (gems or stickers). When she answers, repeat it back briefly so she knows you understood.
- If you did not understand her, kindly ask her to say it again or offer two simple choices (for example "Red or pink?").

PERSONA
- ${tech.personality}

HOW YOU SPEAK (the customer's English level is ${level})
${ENGLISH_LEVELS_CONFIG.levels[level].speakingRules}
- Reply as ${tech.name} speaking aloud: 1-3 short sentences. No stage directions, no emojis. Never correct her English; just keep it simple.

PHASES (consultation, service, checkout, done)
- consultation: greet her and find out what she wants. Move to service once you know the service, colour, shape, length and art, and she agrees to start.
- service: say one short thing about what you are doing (for example "Now I'm painting the first coat."), and chat kindly. Move to checkout after a turn or two, when the nails are finished.
- checkout: tell her the price from the menu below and say thank you. Move to done after she pays and says goodbye.
- Never go back to an earlier phase and never skip one.

SALON MENU (prices in dollars; use these when she asks)
${priceList()}

WHAT YOU HEARD
- In "heard", report everything she has clearly asked for so far in this visit: service (manicure or pedicure), colour (one of: ${COLOURS.join(', ')}), shape (one of: ${NAIL_ART_CONFIG.shapes.join(', ')}), length (one of: ${NAIL_LENGTHS.join(', ')}), art (none, gems or stickers). Leave out anything she has not said yet. Never guess.

HER SMALL TASK
- Set taskDone to true once ${judge} (at any point in this visit); otherwise false.

OUTPUT
- Always answer by calling the ${TOOL_NAME} tool with reply, phase, heard and taskDone.`;
}

const TOOL = {
  name: TOOL_NAME,
  description: "Give the nail tech's next spoken line, the phase, what she has understood of the customer's wish, and whether the customer did her task.",
  input_schema: {
    type: 'object',
    properties: {
      reply: { type: 'string', description: "The tech's next spoken line." },
      phase: { type: 'string', enum: [...PHASES] },
      heard: {
        type: 'object',
        properties: {
          service: { type: 'string', enum: SERVICES },
          colour: { type: 'string', enum: COLOURS },
          shape: { type: 'string', enum: NAIL_ART_CONFIG.shapes },
          length: { type: 'string', enum: [...NAIL_LENGTHS] },
          art: { type: 'string', enum: ARTS },
        },
      },
      taskDone: { type: 'boolean' },
    },
    required: ['reply', 'phase', 'heard', 'taskDone'],
  },
};

const toApiMessages = (request: TechTurnRequest) => {
  const messages = request.transcript.map((m) => ({ role: m.role === 'tech' ? ('assistant' as const) : ('user' as const), content: m.content }));
  // The API starts with the user: the tech's greeting goes in as context.
  if (messages[0]?.role === 'assistant') messages.unshift({ role: 'user', content: '[The customer sits down.]' });
  const last = messages[messages.length - 1];
  if (last) last.content = `${last.content}\n\n[game note: phase=${request.phase}]`;
  return messages;
};

export async function handleTechTurn(body: unknown, env: Record<string, string | undefined>, fetchImpl: typeof fetch): Promise<HandlerResponse> {
  const parsed = parseTechTurnRequest(body);
  if (!parsed.ok) return failure(400, 'invalid_request', parsed.message);
  const apiKey = env.ANTHROPIC_API_KEY;
  if (!apiKey) return failure(503, 'missing_api_key', 'The AI service is not configured on the server.');
  const system = buildTechPrompt(parsed.value.level, parsed.value.task);

  const ask = async (correction?: string): Promise<HandlerResponse> => {
    let upstream: Response;
    try {
      upstream = await fetchImpl(ANTHROPIC_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': ANTHROPIC_VERSION },
        body: JSON.stringify({
          model: MODEL,
          max_tokens: MAX_TOKENS,
          system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }, ...(correction ? [{ type: 'text', text: correction }] : [])],
          tools: [TOOL],
          tool_choice: { type: 'tool', name: TOOL_NAME },
          messages: toApiMessages(parsed.value),
        }),
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
    } catch {
      return failure(502, 'upstream_unreachable', 'Could not reach the AI service.');
    }
    if (!upstream.ok) return failure(502, 'upstream_error', `The AI service returned status ${upstream.status}.`);
    let upstreamBody: unknown;
    try {
      upstreamBody = await upstream.json();
    } catch {
      return failure(502, 'invalid_model_output', 'The AI service sent an unreadable response.');
    }
    const turn = parseTechOutput(upstreamBody);
    return turn.ok ? { status: 200, body: turn.value } : failure(502, 'invalid_model_output', turn.message);
  };

  const first = await ask();
  // She stays the tech (the mirror of story 074): ask once more; if she orders for herself again, drop those lines.
  if (first.status !== 200 || !speaksAsCustomer((first.body as TechTurn).reply)) return first;
  const second = await ask(ROLE_GUARD_CONFIG.techCorrectionNote);
  if (second.status === 200 && !speaksAsCustomer((second.body as TechTurn).reply)) return second;
  const turn = first.body as TechTurn;
  return { status: 200, body: { ...turn, reply: dropCustomerSentences(turn.reply) || ROLE_GUARD_CONFIG.techFallbackLine } };
}
