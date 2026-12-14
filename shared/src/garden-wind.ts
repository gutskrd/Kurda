/**
 * The soft wind over a garden: trees and flowers lean a little to and fro from where they stand, each in its own time,
 * so the hill is never quite still. The apps hold it still in a calm garden or on a device asking for less motion.
 */
import { GARDEN_KINDS, isTree, type GardenKey, type GardenStage } from './garden.js';
import { GARDEN_PICTURES, type GardenPictureName } from './garden-pictures.js';

/** How a thing leans in the wind. */
export interface GardenSway {
  /** how far its top leans to either side, as a skew in degrees, its foot staying put */
  lean: number;
  /** one lean to a side and back again, in milliseconds */
  period: number;
  /** where in its swing it starts, from 0 to 1, so things beside each other never move as one */
  phase: number;
  /** the point it leans from, as fractions of its picture: where it meets the ground */
  origin: [number, number];
}

/** A tree's crown moves less than a flower's head; both stay within what reads as a breeze, not a storm. */
const LEAN = { tree: 1.1, flower: 2 };
/** The slowest and quickest swing, in milliseconds. */
const PERIOD = [4_000, 7_000] as const;

/** A number from 0 to 1 that is always the same for the same text, so a thing keeps its own swing between visits. */
function spread(text: string, salt: number): number {
  let h = 2_166_136_261 ^ salt;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16_777_619);
  return ((h >>> 0) % 10_000) / 10_000;
}

/** How a thing leans in the wind, or null for what stands firm: only trees and flowers that have come up sway. */
export function gardenSway(thing: { id: string; kind: GardenKey; stage: GardenStage }, picture: GardenPictureName): GardenSway | null {
  if (thing.stage === 0) return null;
  const lean = isTree(thing.kind) ? LEAN.tree : GARDEN_KINDS[thing.kind].family === 'flower' ? LEAN.flower : 0;
  if (lean === 0) return null;
  const p = GARDEN_PICTURES[picture];
  return {
    lean,
    period: Math.round(PERIOD[0] + (PERIOD[1] - PERIOD[0]) * spread(thing.id, 1)),
    phase: spread(thing.id, 2),
    origin: [Math.min(1, Math.max(0, p.x / p.w)), Math.min(1, Math.max(0, p.y / p.h))],
  };
}
