/**
 * Where each part of a game's cover is painted, as [x, y, width, height] in the cover's units, a part's place in the list
 * being its place in the cover (game-covers.ts). A phone keeps a drawing as large as the box it stands in, so each moving
 * part is drawn no larger than this. `painted.test.ts` holds the boxes to the art.
 */
import type { CoverName } from './game-hues.js';

export interface PaintedBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Edges = readonly [number, number, number, number];

/** A cover's ground reaches past every side. */
const GROUND: Edges = [-30, -30, 180, 180];

const PAINTED: Record<CoverName, readonly Edges[]> = {
  peyvok: [GROUND, [15, 69, 17, 19], [33, 69, 17, 19], [52, 69, 17, 19], [70, 69, 18, 19], [89, 69, 17, 19]],
  rhyme: [GROUND, [-8, 53, 61, 39], [67, 53, 61, 38], [10, 20, 40, 33], [70, 28, 40, 33]],
  race: [GROUND, [60, 40, 8, 28], [6, 72, 28, 32], [88, 80, 25, 29]],
  'memory-thief': [GROUND, [70, 40, 44, 68], [56, 28, 20, 22]],
  detective: [GROUND, [42, 36, 61, 62]],
  'last-letter': [GROUND, [5, 27, 21, 24], [27, 27, 21, 24], [50, 27, 20, 24], [50, 50, 20, 23], [50, 72, 20, 23], [72, 72, 21, 23], [94, 72, 21, 23]],
  impostor: [GROUND, [5, 27, 62, 74], [53, 27, 62, 74], [39, 26, 42, 67]],
  'who-am-i': [GROUND, [41, 32, 38, 41], [3, 82, 36, 31], [87, 82, 30, 31]],
  quiz: [GROUND, [32, 10, 56, 46], [62, 62, 46, 23]],
  'cloud-flight': [GROUND, [6, 13, 36, 21], [64, 19, 58, 34], [64, 19, 58, 34], [11, 48, 54, 54]],
  colouring: [GROUND, [26, 69, 44, 22], [57, 5, 57, 45], [60, 37, 13, 33]],
  'build-sentence': [GROUND, [73, 50, 42, 37]],
  'hear-it': [GROUND, [40, 63, 5, 14], [47, 57, 5, 26], [54, 51, 5, 38], [61, 59, 5, 22], [68, 54, 5, 32], [75, 62, 5, 16], [14, 50, 92, 45]],
  proverbs: [GROUND, [33, 40, 57, 110], [20, 12, 33, 18]],
  riddles: [GROUND, [10, 42, 61, 63], [55, 62, 54, 50], [72, 17, 34, 39]],
  'practice-mistakes': [GROUND, [44, 45, 19, 12], [65, 5, 40, 44]],
  'practice-words': [GROUND, [56, 29, 58, 74], [5, 22, 58, 76]],
  'practice-listen': [GROUND, [12, 38, 88, 67], [69, 25, 25, 12], [72, 12, 35, 16]],
  'practice-speak': [GROUND, [37, 35, 62, 76], [26, 22, 24, 20], [15, 10, 31, 25]],
  'practice-chapter': [GROUND, [68, 66, 36, 39]],
};

/** The box of every part of a cover, in the order they are laid. */
export function paintedParts(game: CoverName): PaintedBox[] {
  return PAINTED[game].map(([x, y, w, h]) => ({ x, y, w, h }));
}
