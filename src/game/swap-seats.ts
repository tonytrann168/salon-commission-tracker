import swapJson from './config/swap-seats.json';
import { NAIL_ART_CONFIG, NAIL_LENGTHS } from './nail-art/design';
import type { NailLength, NailRequest, NailShape } from './nail-art/design';

/**
 * Story 076 (owner 11-26): Swap seats. The player is the CUSTOMER and the AI is the nail tech. The player gets a wish
 * (service, colour, shape, length, art) and one small task; the tech never sees them and reports, each turn, what she
 * has understood. Pure: the config, the wish from a seed, matching what she heard, the XP. Config:
 * config/swap-seats.json. UI: game/ui/swap-seats-screen.ts. Server: server/handlers/tech-turn.ts.
 */
export type SwapService = 'manicure' | 'pedicure';
export type SwapArt = 'none' | 'gems' | 'stickers';
export const SWAP_ITEMS = ['service', 'colour', 'shape', 'length', 'art'] as const;
export type SwapItem = (typeof SWAP_ITEMS)[number];

export interface SwapTask {
  id: string;
  en: string;
  vi: string;
  /** What the AI looks for to say the task is done. */
  judge: string;
}

export interface SwapSeatsConfig {
  unlockAfterVisits: number;
  xp: { base: number; perMatch: number };
  tech: { name: string; portraitId: string; look: { skin: string; hair: string; accent: string; hairStyle?: 'long' | 'short' }; personality: string; greeting: string };
  services: Record<SwapService, number>;
  colours: string[];
  shapes: Record<SwapService, NailShape[]>;
  lengths: Record<SwapService, NailLength[]>;
  art: Record<SwapArt, number>;
  tasks: SwapTask[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseSwapSeatsConfig(raw: unknown): SwapSeatsConfig {
  const c = isRecord(raw) ? raw : {};
  const fail = (what: string): never => {
    throw new Error(`swap-seats.json: ${what}`);
  };
  const whole = (v: unknown, what: string, min: number, max: number): number => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : fail(`"${what}" must be a whole number ${min}-${max}`));
  const weights = <K extends string>(v: unknown, keys: readonly K[], what: string): Record<K, number> => {
    const r = isRecord(v) ? v : fail(`"${what}" must be an object`);
    const out = Object.fromEntries(keys.map((k) => [k, typeof r[k] === 'number' && (r[k] as number) >= 0 ? r[k] : fail(`"${what}.${k}" must be a weight from 0`)])) as Record<K, number>;
    if (keys.every((k) => out[k] === 0)) fail(`"${what}" needs a weight above 0`);
    return out;
  };
  const xp = isRecord(c.xp) ? c.xp : fail('"xp" must be an object');
  const tech = isRecord(c.tech) ? c.tech : fail('"tech" must be an object');
  const look = isRecord(tech.look) ? tech.look : fail('"tech.look" must be an object');
  const colour = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fail('"tech.look" colours must be #rrggbb'));
  const text = (v: unknown, what: string) => (typeof v === 'string' && v.trim() ? v : fail(`"${what}" must be text`));
  const colours = Array.isArray(c.colours) && c.colours.length > 0 ? (c.colours as unknown[]).map((id) => (NAIL_ART_CONFIG.palette.some((p) => p.id === id && !p.shop) ? (id as string) : fail(`"colours": "${String(id)}" is not a free palette colour`))) : fail('"colours" needs palette ids');
  const byService = <T>(v: unknown, what: string, ok: (x: unknown) => x is T): Record<SwapService, T[]> => {
    const r = isRecord(v) ? v : fail(`"${what}" must be an object`);
    return { manicure: list(r.manicure, `${what}.manicure`, ok), pedicure: list(r.pedicure, `${what}.pedicure`, ok) };
  };
  const list = <T>(v: unknown, what: string, ok: (x: unknown) => x is T): T[] => (Array.isArray(v) && v.length > 0 && v.every(ok) ? (v as T[]) : fail(`"${what}" has an unknown value`));
  const isShape = (x: unknown): x is NailShape => NAIL_ART_CONFIG.shapes.includes(x as NailShape);
  const isLength = (x: unknown): x is NailLength => NAIL_LENGTHS.includes(x as NailLength);
  const tasks = Array.isArray(c.tasks) && c.tasks.length > 0
    ? (c.tasks as unknown[]).map((t, i) => {
        const r = isRecord(t) ? t : fail(`"tasks[${i}]" must be an object`);
        return { id: text(r.id, `tasks[${i}].id`), en: text(r.en, `tasks[${i}].en`), vi: text(r.vi, `tasks[${i}].vi`), judge: text(r.judge, `tasks[${i}].judge`) };
      })
    : fail('"tasks" needs tasks');
  return {
    unlockAfterVisits: whole(c.unlockAfterVisits, 'unlockAfterVisits', 0, 100),
    xp: { base: whole(xp.base, 'xp.base', 0, 200), perMatch: whole(xp.perMatch, 'xp.perMatch', 0, 100) },
    tech: {
      name: text(tech.name, 'tech.name'),
      portraitId: text(tech.portraitId, 'tech.portraitId'),
      look: { skin: colour(look.skin), hair: colour(look.hair), accent: colour(look.accent), ...(look.hairStyle === 'long' || look.hairStyle === 'short' ? { hairStyle: look.hairStyle } : {}) },
      personality: text(tech.personality, 'tech.personality'),
      greeting: text(tech.greeting, 'tech.greeting'),
    },
    services: weights(c.services, ['manicure', 'pedicure'] as const, 'services'),
    colours,
    shapes: byService(c.shapes, 'shapes', isShape),
    lengths: byService(c.lengths, 'lengths', isLength),
    art: weights(c.art, ['none', 'gems', 'stickers'] as const, 'art'),
    tasks,
  };
}

export const SWAP_SEATS_CONFIG: SwapSeatsConfig = parseSwapSeatsConfig(swapJson);

/** The player's wish for this visit (the tech never sees it). */
export interface SwapWish {
  service: SwapService;
  colour: string;
  shape: NailShape;
  length: NailLength;
  art: SwapArt;
  task: string;
}

const hash = (text: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
};
const pick = <T>(items: readonly T[], seed: string): T => items[hash(seed) % items.length] as T;
const weighted = <K extends string>(weights: Record<K, number>, seed: string): K => {
  const keys = Object.keys(weights) as K[];
  const total = keys.reduce((sum, k) => sum + weights[k], 0);
  let roll = ((hash(seed) % 10_000) / 10_000) * total;
  for (const k of keys) {
    roll -= weights[k];
    if (roll < 0) return k;
  }
  return keys[keys.length - 1] as K;
};

/** A wish from a seed (stable for the same seed), always valid for its service. */
export function wishFor(seed: string, config: SwapSeatsConfig = SWAP_SEATS_CONFIG): SwapWish {
  const service = weighted(config.services, `${seed}:service`);
  return {
    service,
    colour: pick(config.colours, `${seed}:colour`),
    shape: pick(config.shapes[service], `${seed}:shape`),
    length: pick(config.lengths[service], `${seed}:length`),
    art: weighted(config.art, `${seed}:art`),
    task: pick(config.tasks, `${seed}:task`).id,
  };
}

/** What the tech has understood so far (from each turn; anything she has not heard yet is missing). */
export interface TechHeard {
  service?: SwapService;
  colour?: string;
  shape?: NailShape;
  length?: NailLength;
  art?: SwapArt;
}

/** Which wish items the tech has heard right, and whether the task is done. */
export function matchWish(wish: SwapWish, heard: TechHeard, taskDone: boolean): Record<SwapItem, boolean> & { task: boolean } {
  return {
    service: heard.service === wish.service,
    colour: heard.colour === wish.colour,
    shape: heard.shape === wish.shape,
    length: heard.length === wish.length,
    art: heard.art === wish.art,
    task: taskDone,
  };
}

/** The XP for a Swap seats visit: base + perMatch for every item she got right (and the task). */
export function swapXp(matched: Record<string, boolean>, config: SwapSeatsConfig = SWAP_SEATS_CONFIG): number {
  return config.xp.base + config.xp.perMatch * Object.values(matched).filter(Boolean).length;
}

/** Her understanding as a nail request (to draw "Your nails" with the game's own renderer). */
export function heardAsRequest(heard: TechHeard, wish: SwapWish): NailRequest {
  const art = heard.art ?? 'none';
  return {
    service: heard.service ?? wish.service,
    hands: 1,
    shapes: [heard.shape ?? 'round'],
    lengths: [heard.length ?? 'short'],
    colors: [heard.colour ?? 'nude'],
    gradient: 'no',
    gems: art === 'gems' ? 'few' : 'none',
    stickers: art === 'stickers' ? 'few' : 'none',
    ...(heard.service === 'pedicure' && art !== 'none' ? { accent: 'bigToe' as const } : {}),
  };
}

/** Merge a turn's report into what she had heard: a later answer replaces an earlier one; nothing is forgotten. */
export function mergeHeard(before: TechHeard, now: TechHeard): TechHeard {
  return { ...before, ...Object.fromEntries(Object.entries(now).filter(([, v]) => v !== undefined)) };
}
