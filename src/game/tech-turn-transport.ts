import type { TechHeard } from './swap-seats';
import type { EnglishLevel, Phase } from './types';

/** Story 076: the Swap seats turn from the server (the AI nail tech). */
export interface TechTurnResult {
  reply: string;
  phase: Phase;
  heard: TechHeard;
  taskDone: boolean;
}
export type TechMessage = { role: 'tech' | 'customer'; content: string };
export type TakeTechTurn = (transcript: TechMessage[], phase: Phase, level: EnglishLevel, task: string) => Promise<TechTurnResult>;

const ENDPOINT = '/api/tech-turn';
const TIMEOUT_MS = 30_000;

export const fetchTechTurn: TakeTechTurn = async (transcript, phase, level, task) => {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ transcript, phase, level, task }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = (await response.json().catch(() => null)) as TechTurnResult | { error?: { message?: string } } | null;
  if (!response.ok || !body || !('reply' in body)) throw new Error((body as { error?: { message?: string } } | null)?.error?.message ?? `Server returned ${response.status}.`);
  return body;
};
