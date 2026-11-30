import { describe, expect, it } from 'vitest';
import swapJson from '../game/config/swap-seats.json';
import { SWAP_SEATS_CONFIG, heardAsRequest, matchWish, mergeHeard, parseSwapSeatsConfig, swapXp, wishFor } from '../game/swap-seats';
import { buildTechPrompt, handleTechTurn, parseTechOutput, parseTechTurnRequest } from '../server/handlers/tech-turn';
import { getPortraitDefinition } from '../game/portraits/definitions';

/** Story 076 (owner 11-26): Swap seats: the player is the customer, the AI is the nail tech. */

describe('the wish', () => {
  it('is stable for a seed, valid for its service, and every task has English and Vietnamese', () => {
    expect(wishFor('a')).toEqual(wishFor('a'));
    const wishes = Array.from({ length: 300 }, (_, i) => wishFor(`seed-${i}`));
    for (const wish of wishes) {
      expect(SWAP_SEATS_CONFIG.shapes[wish.service]).toContain(wish.shape);
      expect(SWAP_SEATS_CONFIG.lengths[wish.service]).toContain(wish.length);
      expect(SWAP_SEATS_CONFIG.colours).toContain(wish.colour);
      expect(SWAP_SEATS_CONFIG.tasks.map((t) => t.id)).toContain(wish.task);
    }
    // A pedicure is short, square or round.
    for (const wish of wishes.filter((w) => w.service === 'pedicure')) {
      expect(wish.length).toBe('short');
      expect(['square', 'round']).toContain(wish.shape);
    }
    // Both services, every art and every task come up.
    expect(new Set(wishes.map((w) => w.service)).size).toBe(2);
    expect(new Set(wishes.map((w) => w.art)).size).toBe(3);
    expect(new Set(wishes.map((w) => w.task)).size).toBe(SWAP_SEATS_CONFIG.tasks.length);
    for (const task of SWAP_SEATS_CONFIG.tasks) expect(task.en && task.vi && task.judge).toBeTruthy();
  });

  it('ticks what the tech heard right (a later answer replaces an earlier one), and gives XP for each', () => {
    const wish = { service: 'manicure' as const, colour: 'coral', shape: 'oval' as const, length: 'medium' as const, art: 'gems' as const, task: 'askPrice' };
    let heard = mergeHeard({}, { service: 'manicure', colour: 'red' });
    heard = mergeHeard(heard, { colour: 'coral', shape: 'oval' });
    expect(heard).toEqual({ service: 'manicure', colour: 'coral', shape: 'oval' });
    const matched = matchWish(wish, heard, true);
    expect(matched).toEqual({ service: true, colour: true, shape: true, length: false, art: false, task: true });
    expect(swapXp(matched)).toBe(SWAP_SEATS_CONFIG.xp.base + 4 * SWAP_SEATS_CONFIG.xp.perMatch);
    // "Your nails" from what she understood.
    expect(heardAsRequest(heard, wish)).toMatchObject({ service: 'manicure', colors: ['coral'], shapes: ['oval'], gems: 'none' });
  });

  it('reads swap-seats.json and refuses bad values; the tech has her own face', () => {
    expect(parseSwapSeatsConfig(swapJson)).toEqual(SWAP_SEATS_CONFIG);
    expect(() => parseSwapSeatsConfig({ ...swapJson, colours: ['gold-leaf'] })).toThrow('swap-seats.json');
    expect(() => parseSwapSeatsConfig({ ...swapJson, shapes: { ...swapJson.shapes, pedicure: ['triangle'] } })).toThrow('swap-seats.json');
    expect(getPortraitDefinition(SWAP_SEATS_CONFIG.tech.portraitId).name).toBe(SWAP_SEATS_CONFIG.tech.name);
  });
});

describe('the tech-turn server function', () => {
  const body = { transcript: [{ role: 'tech', content: 'Hi, welcome in! What can I do for you today?' }, { role: 'customer', content: 'I want coral nails, please.' }], phase: 'consultation', level: 'beginner', task: 'askPrice' };
  const tool = (input: unknown) => new Response(JSON.stringify({ content: [{ type: 'tool_use', name: 'tech_turn', input }] }), { status: 200 });
  const fetchWith = (inputs: unknown[]) => {
    const calls: RequestInit[] = [];
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      calls.push(init);
      return tool(inputs[Math.min(calls.length - 1, inputs.length - 1)]);
    }) as unknown as typeof fetch;
    return { fetchImpl, calls };
  };

  it('checks the request: the customer speaks last; a known task and level', () => {
    expect(parseTechTurnRequest(body).ok).toBe(true);
    expect(parseTechTurnRequest({ ...body, task: 'robTheBank' }).ok).toBe(false);
    expect(parseTechTurnRequest({ ...body, transcript: body.transcript.slice(0, 1) }).ok).toBe(false);
    expect(parseTechTurnRequest({ ...body, phase: 'done' }).ok).toBe(false);
  });

  it('keeps only known values of what she heard', () => {
    const out = parseTechOutput({ content: [{ type: 'tool_use', name: 'tech_turn', input: { reply: 'Coral, lovely!', phase: 'consultation', heard: { colour: 'coral', shape: 'triangle', art: 'glitter' }, taskDone: false } }] });
    expect(out.ok && out.value.heard).toEqual({ colour: 'coral' });
  });

  it('the prompt makes her the tech, asks one question at a time, and never contains the wish', () => {
    const prompt = buildTechPrompt('beginner', 'askPrice');
    expect(prompt).toContain('You are the NAIL TECH');
    expect(prompt).toContain('ONE question at a time');
    expect(prompt).toContain('the customer asked the price');
    expect(prompt).not.toMatch(/the customer wants (coral|red)/i);
  });

  it('she stays the tech: a reply where she orders for herself is asked again, then dropped', async () => {
    const swapped = { reply: "Coral is nice. I'd like red nails too!", phase: 'consultation', heard: { colour: 'coral' }, taskDone: false };
    const good = { reply: 'Coral, lovely! Which shape would you like?', phase: 'consultation', heard: { colour: 'coral' }, taskDone: false };
    const once = fetchWith([swapped, good]);
    const fixed = await handleTechTurn(body, { ANTHROPIC_API_KEY: 'k' }, once.fetchImpl);
    expect((fixed.body as { reply: string }).reply).toBe(good.reply);
    expect(once.calls).toHaveLength(2);
    const twice = fetchWith([swapped, swapped]);
    const dropped = await handleTechTurn(body, { ANTHROPIC_API_KEY: 'k' }, twice.fetchImpl);
    expect((dropped.body as { reply: string }).reply).toBe('Coral is nice.');
    const fine = fetchWith([good]);
    await handleTechTurn(body, { ANTHROPIC_API_KEY: 'k' }, fine.fetchImpl);
    expect(fine.calls).toHaveLength(1);
  });
});
