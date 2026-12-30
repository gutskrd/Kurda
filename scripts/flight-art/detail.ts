/**
 * What the land is made of, seen close: a tile of worn ground whose edges meet. Its slopes are in red and green, and how
 * light or dark the stuff itself is in blue. Rock, grass, scree and the ripples of the river are all laid from it.
 */
import { clamp01, noise2, type Picture } from './grain';

const SIDE = 512;
const STEEP = 0.13;

export function paintDetail(): Picture {
  const data = new Uint8Array(SIDE * SIDE * 4);
  const at = (px: number, py: number): readonly [high: number, tone: number] => {
    // the noise is bent before it is read, so its squares do not show
    const bend = (seed: number): number => noise2((px / SIDE) * 3, (py / SIDE) * 3, 3, seed, 3)[0] * 0.07 + noise2((px / SIDE) * 9, (py / SIDE) * 9, 9, seed + 1, 9)[0] * 0.028 + noise2((px / SIDE) * 31, (py / SIDE) * 31, 31, seed + 2, 31)[0] * 0.007;
    const x = px + bend(51) * SIDE;
    const y = py + bend(61) * SIDE;
    let sum = 0;
    let amp = 1;
    let sx = 0;
    let sy = 0;
    let cells = 5;
    for (let i = 0; i < 6; i++) {
      const [v, dx, dy] = noise2((x / SIDE) * cells, (y / SIDE) * cells, cells, 401 + i * 9, cells);
      sx += dx * amp;
      sy += dy * amp;
      sum += (amp * (1 - Math.abs(v)) ** 1.5) / (1 + 0.22 * (sx * sx + sy * sy));
      amp *= 0.55;
      cells *= 2;
    }
    let tone = 0;
    let k = 0.5;
    for (let i = 0; i < 6; i++) {
      const n = 4 << i;
      tone += k * noise2((x / SIDE) * n, (y / SIDE) * n, n, 733 + i, n)[0];
      k *= 0.62;
    }
    return [sum, tone];
  };
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      const [h, tone] = at(x, y);
      const o = (y * SIDE + x) * 4;
      data[o] = clamp01(0.5 + (at(x + 1, y)[0] - h) * SIDE * STEEP * 0.05) * 255;
      data[o + 1] = clamp01(0.5 + (at(x, y + 1)[0] - h) * SIDE * STEEP * 0.05) * 255;
      data[o + 2] = clamp01(0.5 + tone * 0.62) * 255;
      data[o + 3] = 255;
    }
  }
  return { width: SIDE, height: SIDE, data };
}
