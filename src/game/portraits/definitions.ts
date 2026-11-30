import { BESTIE_CONFIG } from '../bestie';
import { ROSTER } from '../clients/roster';
import { SWAP_SEATS_CONFIG } from '../swap-seats';
import { createPlaceholderFace } from './placeholder-faces';
import type { Portrait, PortraitKind, PortraitPalette, Pose } from './portrait';

/** Portrait definitions and renderer registry. Story: story-009. Characters name a definition by id. */

export interface PortraitDefinition {
  id: string;
  name: string;
  kind: PortraitKind;
  palette: PortraitPalette;
}

type PortraitFactory = (definition: PortraitDefinition, size: number) => Portrait;

/** One entry per renderer kind. Final art adds a kind and an entry here; callers do not change. */
const RENDERERS: Record<PortraitKind, PortraitFactory> = {
  'placeholder-face': (definition, size) => createPlaceholderFace(definition.palette, size),
};

const hex = (value: string): number => parseInt(value.slice(1), 16);

/** Every roster client's placeholder face comes from its `look` (story 006: a new client needs only its file). */
export const PORTRAIT_DEFINITIONS: Readonly<Record<string, PortraitDefinition>> = {
  ...Object.fromEntries(
    ROSTER.map((client) => [client.portraitId, { id: client.portraitId, name: client.name, kind: 'placeholder-face' as const, palette: { skin: hex(client.look.skin), hair: hex(client.look.hair), accent: hex(client.look.accent), ...(client.look.hairStyle ? { hairStyle: client.look.hairStyle } : {}) } }]),
  ),
  bestie: { id: 'bestie', name: BESTIE_CONFIG.name, kind: 'placeholder-face', palette: { skin: 0xffd9c2, hair: 0xb98cf0, accent: 0xff5c9a } },
  // Story 013: the male companion's placeholder portrait (short hair, no bow).
  'bestie-male': { id: 'bestie-male', name: BESTIE_CONFIG.name, kind: 'placeholder-face', palette: { skin: 0xffd9c2, hair: 0x7d68c9, accent: 0xff5c9a, hairStyle: 'short' } },
  // Story 076: the nail tech in Swap seats.
  [SWAP_SEATS_CONFIG.tech.portraitId]: {
    id: SWAP_SEATS_CONFIG.tech.portraitId,
    name: SWAP_SEATS_CONFIG.tech.name,
    kind: 'placeholder-face',
    palette: { skin: hex(SWAP_SEATS_CONFIG.tech.look.skin), hair: hex(SWAP_SEATS_CONFIG.tech.look.hair), accent: hex(SWAP_SEATS_CONFIG.tech.look.accent), ...(SWAP_SEATS_CONFIG.tech.look.hairStyle ? { hairStyle: SWAP_SEATS_CONFIG.tech.look.hairStyle } : {}) },
  },
};

/** The companion's portrait id for a gender (story 013). */
export const companionPortraitId = (gender: 'female' | 'male'): string => (gender === 'male' ? 'bestie-male' : 'bestie');

/** Look up a definition by id. Throws when the id is unknown (a bad reference in character data). */
export function getPortraitDefinition(id: string): PortraitDefinition {
  const definition = PORTRAIT_DEFINITIONS[id];
  if (!definition) throw new Error(`Unknown portrait id "${id}"`);
  return definition;
}

/** Create a portrait for the character's portrait id, already showing `pose`. */
export function createPortrait(id: string, size: number, pose: Pose): Portrait {
  const definition = getPortraitDefinition(id);
  const portrait = RENDERERS[definition.kind](definition, size);
  portrait.setPose(pose);
  return portrait;
}
