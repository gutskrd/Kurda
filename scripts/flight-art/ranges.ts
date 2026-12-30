/**
 * The far mountains, all round the valley. They are real heights, folded and worn the way water wears rock, and looked at
 * from the valley's floor; what is kept is not their colour but which way each piece of them faces, so the flight can light
 * them for any hour: the slope across in red, the slope toward us in green, how far away it is in blue.
 */
import { clamp01, mix, noise2, smoothstep, type Picture } from './grain';

/** The picture goes round the horizon three times. */
const WIDE = 2048;
const TALL = 256;
/** How steep a slope is written: this much of the colour for a rise as high as it is long. */
export const SLOPE = 0.16;
/** The angle the picture reaches up, and how far below the horizon it begins. */
export const RANGE_UP = 0.2;
export const RANGE_DOWN = 0.012;

const ARC = 26;
const FINE = 2;
/** How high the land is, `a` along the arc and `d` away: ridges on ridges, each worn smoother where it is already steep. */
function height(a: number, d: number): number {
  let sum = 0;
  let amp = 1;
  let sx = 0;
  let sy = 0;
  let cells = ARC / 2;
  for (let i = 0; i < 8; i++) {
    const f = cells / ARC;
    const [v, dx, dy] = noise2(a * f, d * f + i * 13.7, cells, 11 + i * 7);
    sx += dx * amp;
    sy += dy * amp;
    const ridge = 1 - Math.abs(v);
    sum += (amp * ridge ** (i < 2 ? 1.9 : 1.5)) / (1 + 0.28 * (sx * sx + sy * sy));
    amp *= 0.48;
    cells *= 2;
  }
  const [low] = noise2(a * (5 / ARC), d * 0.17, 5, 91);
  const back = smoothstep(5.8, 9.5, d);
  const front = smoothstep(2.2, 4.2, d) * (1 - smoothstep(4.6, 7, d));
  return sum * (0.24 * front + back * (0.94 + low * 0.34)) - 0.02;
}

export function paintRanges(): Picture {
  const data = new Uint8Array(WIDE * TALL * 4);
  const W = WIDE * FINE;
  const T = TALL * FINE;
  const sums = new Float32Array(WIDE * TALL * 4);
  const column = new Float32Array(T * 4);
  for (let x = 0; x < W; x++) {
    column.fill(0);
    const a = (x / W) * ARC;
    let top = -1;
    for (let d = 2.4; d < 16; d *= 1.0016) {
      const h = height(a, d);
      const row = ((Math.atan2(h - 0.02, d) + RANGE_DOWN) / (RANGE_UP + RANGE_DOWN)) * T;
      if (row <= top) continue;
      const e = 0.01;
      const across = (height(a + e, d) - height(a - e, d)) / (2 * e);
      const toward = (height(a, d - e) - height(a, d + e)) / (2 * e);
      for (let y = Math.max(0, Math.floor(top + 1)); y <= Math.min(T - 1, row); y++) {
        const o = (T - 1 - y) * 4;
        column[o] = clamp01(0.5 + across * SLOPE);
        column[o + 1] = clamp01(0.5 + toward * SLOPE);
        column[o + 2] = clamp01((d - 2.4) / 13.6);
        column[o + 3] = 1;
      }
      top = row;
    }
    const to = Math.floor(x / FINE);
    for (let y = 0; y < T; y++) for (let k = 0; k < 4; k++) sums[(Math.floor(y / FINE) * WIDE + to) * 4 + k]! += column[y * 4 + k]!;
  }
  for (let i = 0; i < WIDE * TALL; i++) {
    const n = sums[i * 4 + 3]!;
    for (let k = 0; k < 3; k++) data[i * 4 + k] = n ? (sums[i * 4 + k]! / n) * 255 : 0;
    data[i * 4 + 3] = (n / (FINE * FINE)) * 255;
  }
  // the see-through sky keeps the colours of the summits under it, so no seam shows round them
  for (let x = 0; x < WIDE; x++) {
    for (let y = TALL - 2; y >= 0; y--) {
      const o = (y * WIDE + x) * 4;
      if (data[o + 3]! > 20) continue;
      for (let k = 0; k < 3; k++) data[o + k] = data[o + WIDE * 4 + k]!;
    }
  }
  return { width: WIDE, height: TALL, data };
}
