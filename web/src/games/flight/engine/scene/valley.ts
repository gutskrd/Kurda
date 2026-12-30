/**
 * The shape of the land the pigeon flies over: a river valley between folded hills, one length of it repeated without a
 * seam. Places in it are told as `u`, across from the middle of the river, and `s`, along the flight. The painter of the
 * valley's floor (scripts/flight-art/floor.ts) measures by the same river.
 */
import { TAU } from '../paint';

/** One length of the land, and of the painted floor, which repeats three times in it. */
export const LAND = 3072;
export const FLOOR = 1024;
/** Half the width of the painted floor. */
export const FLOOR_HALF = 96;

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function hash(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Soft noise from 0 to 1 that meets itself after one length of the land, `cells` of it to the length. */
export function noise(u: number, s: number, cells: number, seed: number): number {
  const cell = LAND / cells;
  const gx = u / cell;
  const gy = s / cell;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const y0 = ((iy % cells) + cells) % cells;
  const y1 = (y0 + 1) % cells;
  const a = hash(ix, y0, seed);
  const b = hash(ix + 1, y0, seed);
  const c = hash(ix, y1, seed);
  const d = hash(ix + 1, y1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Where the river runs, and which way it heads there. */
export const riverX = (s: number): number =>
  58 * Math.sin((TAU * s) / LAND + 0.4) + 34 * Math.sin((3 * TAU * s) / LAND + 1.1) + 9 * Math.sin((8 * TAU * s) / LAND + 2.3);
export const riverTurn = (s: number): number => (riverX(s + 4) - riverX(s - 4)) / 8;
/** Half the river's width: the same in every painted length. */
export const riverHalf = (s: number): number => 7.5 + 1.4 * Math.sin((3 * TAU * s) / FLOOR + 0.6) + 0.8 * Math.sin((7 * TAU * s) / FLOOR);
/** How far the fields reach on a side before the hills begin. */
export const valleyHalf = (s: number, side: number): number =>
  62 + 13 * Math.sin((2 * TAU * s) / LAND + 0.9 + side) + 9 * Math.sin((7 * TAU * s) / LAND + side * 2.1) + 4 * Math.sin((17 * TAU * s) / LAND + side);

export interface Ground {
  y: number;
  /** how far past the end of the fields, below 0 within them */
  past: number;
}

/** Noise from -1 to 1 with its slopes, for the folds of the hills. */
function fold(x: number, s: number, cells: number, seed: number): readonly [v: number, dx: number, ds: number] {
  const cell = LAND / cells;
  const gx = x / cell;
  const gy = s / cell;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const y0 = ((iy % cells) + cells) % cells;
  const y1 = (y0 + 1) % cells;
  const a = hash(ix, y0, seed);
  const b = hash(ix + 1, y0, seed);
  const c = hash(ix, y1, seed);
  const d = hash(ix + 1, y1, seed);
  const k = a - b - c + d;
  return [2 * (a + (b - a) * ux + (c - a) * uy + k * ux * uy) - 1, 12 * fx * (1 - fx) * (b - a + k * uy), 12 * fy * (1 - fy) * (c - a + k * ux)];
}

/** Hills as water leaves them: ridges on ridges, each scale worn smooth where the land is steep already. From 0 to about 1.6. */
function worn(x: number, s: number): number {
  let sum = 0;
  let amp = 1;
  let sx = 0;
  let sy = 0;
  let cells = 11;
  for (let i = 0; i < 6; i++) {
    // each scale lies askew to the last, so no line of the reckoning shows in the land
    const [v, dx, dy] = fold(x + i * 311 + 90 * Math.sin((TAU * s * (2 + i)) / LAND + i), s + 60 * Math.sin(x / (210 - i * 22) + i), cells, 23 + i * 8);
    sx += dx * amp;
    sy += dy * amp;
    sum += (amp * (1 - Math.abs(v)) ** (i < 2 ? 1.9 : 1.4)) / (1 + 0.3 * (sx * sx + sy * sy));
    amp *= 0.47;
    cells *= 2;
  }
  return sum;
}

/** The height of the land. */
export function groundAt(u: number, s: number): Ground {
  const side = u < 0 ? -1 : 1;
  const wide = Math.abs(u);
  const past = wide - valleyHalf(s, side) + (noise(u, s, 48, 11) - 0.5) * 22;
  const bed = smoothstep(riverHalf(s) + 3, riverHalf(s) - 2, wide) * -2.4;
  const floor = bed + (noise(u, s, 64, 5) - 0.5) * 2.4;
  if (past <= 0) return { y: floor, past };
  const high = worn(u + riverX(s), s);
  const foot = 16 * (1 - Math.exp(-((past / 40) ** 2))) + past * 0.12;
  return { y: floor + foot * (0.55 + 0.6 * high) + smoothstep(18, 300, past) * high * high * 128, past };
}
