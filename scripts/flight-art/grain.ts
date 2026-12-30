/** Random numbers and noise for the pictures the flight is made of: the same ones each time, so a picture can be made again. */
export const TAU = Math.PI * 2;
export const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function chances(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const easeTurn = (t: number): number => 30 * t * t * (t * (t - 2) + 1);

/** Soft noise from -1 to 1 with its slopes, which meets itself every `lap` cells across, and every `lapY` up. */
export function noise2(x: number, y: number, lap: number, seed: number, lapY = 1 << 20): readonly [v: number, dx: number, dy: number] {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = ease(fx);
  const v = ease(fy);
  const x0 = ((ix % lap) + lap) % lap;
  const x1 = (x0 + 1) % lap;
  const y0 = ((iy % lapY) + lapY) % lapY;
  const y1 = (y0 + 1) % lapY;
  const a = hash(x0, y0, seed);
  const b = hash(x1, y0, seed);
  const c = hash(x0, y1, seed);
  const d = hash(x1, y1, seed);
  const k = a - b - c + d;
  return [2 * (a + (b - a) * u + (c - a) * v + k * u * v) - 1, 2 * easeTurn(fx) * (b - a + k * v), 2 * easeTurn(fy) * (c - a + k * u)];
}

/** Soft noise in the round, from 0 to 1. */
export function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const u = ease(x - ix);
  const v = ease(y - iy);
  const w = ease(z - iz);
  const k = iz * 57 + seed * 1013;
  const at = (dx: number, dy: number, dz: number): number => hash(ix + dx, iy + dy, k + dz * 57);
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
}

/** A picture as its bytes: red, green, blue and how solid it is. */
export interface Picture {
  width: number;
  height: number;
  data: Uint8Array;
}
