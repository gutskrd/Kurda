/**
 * The clouds, as real ones are: heaps of rising air with a flat foot, frayed at the rim, through which light has to find its
 * way. Kept is how much of the low sun behind them comes through in red, how much of the sky's light in green, a grain
 * by which they come apart in blue, and how thick they are.
 */
import { chances, clamp01, mix, noise3, smoothstep, type Picture } from './grain';
import { bleed } from './trees';

export const CLOUDS = { width: 1024, height: 1024, wide: 512, tall: 320, wisp: 256, small: 128 } as const;

interface Ball {
  x: number;
  y: number;
  z: number;
  r: number;
}
const fbm = (x: number, y: number, z: number, seed: number, n: number): number => {
  let v = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < n; i++) {
    v += a * noise3(x * f, y * f, z * f, seed + i);
    a *= 0.5;
    f *= 2.07;
  }
  return v / (1 - 0.5 ** n);
};

/** A cauliflower's grain: round heads with creases between them, on every scale. */
const heaps = (x: number, y: number, z: number, seed: number, n: number): number => {
  let v = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < n; i++) {
    v += a * Math.abs(2 * noise3(x * f, y * f, z * f, seed + i) - 1);
    a *= 0.56;
    f *= 2.03;
    // each scale lies turned against the last, so no grid shows
    [x, y, z] = [0.36 * x + 0.48 * y - 0.8 * z, -0.8 * x + 0.6 * y, 0.48 * x + 0.64 * y + 0.6 * z];
  }
  return v;
};

/** How quickly the air grows dense from the rim inward: slowly, so that the light shows through the edge. */
const SOFT = 1.15;
const NX = 88;
const NY = 56;
const NZ = 44;
function paint(out: Picture, left: number, top: number, wide: number, tall: number, balls: readonly Ball[], seed: number, foot: number, fray: number, thick: number): void {
  const half = 0.5 * (tall / wide);
  const deepHalf = 0.26;
  const at = (i: number, j: number, k: number): number => (k * NY + j) * NX + i;
  const X = (i: number): number => -0.5 + (i + 0.5) / NX;
  const Y = (j: number): number => -half + ((j + 0.5) / NY) * half * 2;
  const Z = (k: number): number => -deepHalf + ((k + 0.5) / NZ) * deepHalf * 2;
  // how deep within the nearest ball a place lies, and from there how dense the air is: eaten into the more the nearer the rim
  const within = new Float32Array(NX * NY * NZ);
  const grid = new Float32Array(NX * NY * NZ);
  const density = (near: number, x: number, y: number, z: number, fine: number): number => clamp01((near * SOFT + (0.36 - heaps(x * 6, y * 6, z * 6, seed, fine)) * fray - smoothstep(foot + 0.07, foot - 0.03, y) * 1.2) * 5);
  /** Beyond these the air is clear, or solid cloud, whatever the grain. */
  const empty = (-0.36 * fray) / SOFT;
  const solid = (1.4 + 0.8 * fray) / SOFT;
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    let near = -9;
    for (const b of balls) near = Math.max(near, 1 - Math.hypot(X(i) - b.x, Y(j) - b.y, Z(k) - b.z) / b.r);
    within[at(i, j, k)] = Math.max(-1.5, near);
    if (near > empty) grid[at(i, j, k)] = near > solid ? 1 : density(near, X(i), Y(j), Z(k), 3);
  }
  const look = (g: Float32Array, x: number, y: number, z: number): number => {
    const fx = Math.max(0, Math.min(NX - 1.001, (x + 0.5) * NX - 0.5));
    const fy = Math.max(0, Math.min(NY - 1.001, ((y + half) / (half * 2)) * NY - 0.5));
    const fz = Math.max(0, Math.min(NZ - 1.001, ((z + deepHalf) / (deepHalf * 2)) * NZ - 0.5));
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const k = Math.floor(fz);
    const u = fx - i;
    const v = fy - j;
    const w = fz - k;
    const row = (jj: number, kk: number): number => mix(g[at(i, jj, kk)]!, g[at(i + 1, jj, kk)]!, u);
    return mix(mix(row(j, k), row(j + 1, k), v), mix(row(j, k + 1), row(j + 1, k + 1), v), w);
  };
  const through = (dir: readonly [number, number, number], steps: number, k_: number): Float32Array => {
    const g = new Float32Array(grid.length);
    const step = 0.017;
    for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      let sum = 0;
      const x = X(i);
      const y = Y(j);
      const z = Z(k);
      for (let n = 1; n <= steps; n++) {
        const px = x + dir[0] * step * n;
        const py = y + dir[1] * step * n;
        const pz = z + dir[2] * step * n;
        if (px < -0.5 || px > 0.5 || py < -half || py > half || pz < -deepHalf || pz > deepHalf) break;
        sum += look(grid, px, py, pz);
      }
      // light that has gone round many corners still arrives where the straight way is shut
      g[at(i, j, k)] = 0.72 * Math.exp(-sum * step * k_) + 0.28 * Math.exp(-sum * step * k_ * 0.22);
    }
    return g;
  };
  const sun = through([-0.44, 0.36, 0.82], 26, thick * 0.85);
  const sky = through([0.1, 0.97, -0.2], 20, thick * 0.5);
  const STEPS = 52;
  const step = (deepHalf * 2) / STEPS;
  for (let y = 0; y < tall; y++) {
    for (let x = 0; x < wide; x++) {
      const wx = (x + 0.5) / wide - 0.5;
      const wy = half - ((y + 0.5) / tall) * half * 2;
      let clear = 1;
      let a = 0;
      let b = 0;
      for (let n = 0; n < STEPS && clear > 0.01; n++) {
        const z = -deepHalf + (n + 0.5) * step;
        const near = look(within, wx, wy, z);
        if (near < empty) continue;
        const d = near > solid ? 1 : density(near, wx, wy, z, 6);
        if (d <= 0) continue;
        const stop = 1 - Math.exp(-d * step * thick * 2.4);
        a += clear * stop * look(sun, wx, wy, z);
        b += clear * stop * look(sky, wx, wy, z);
        clear *= 1 - stop;
      }
      const cover = 1 - clear;
      const o = ((top + y) * out.width + left + x) * 4;
      if (cover > 0.001) {
        out.data[o] = Math.sqrt(clamp01(a / cover)) * 255;
        out.data[o + 1] = Math.sqrt(clamp01(b / cover)) * 255;
      }
      out.data[o + 2] = fbm(wx * 9 + 3, wy * 9, seed, seed + 40, 5) * 255;
      const rim = Math.min(x, y, wide - 1 - x, tall - 1 - y);
      out.data[o + 3] = cover * clamp01(rim / 6) * 255;
    }
  }
}

/** Four heaped clouds, broad enough to carry a word, and four torn wisps. */
export function paintClouds(): Picture {
  const out: Picture = { width: CLOUDS.width, height: CLOUDS.height, data: new Uint8Array(CLOUDS.width * CLOUDS.height * 4) };
  for (let n = 0; n < 4; n++) {
    const r = chances(211 + n * 37);
    const balls: Ball[] = [];
    for (let i = 0; i < 7; i++) {
      const u = i / 6 - 0.5;
      balls.push({ x: u * 0.62, y: -0.055 + (r() - 0.5) * 0.03, z: (r() - 0.5) * 0.08, r: 0.165 - Math.abs(u) * 0.09 + r() * 0.03 });
    }
    for (let i = 0; i < 9; i++) {
      const u = (r() + r()) / 2 - 0.5;
      balls.push({ x: u * 0.78, y: 0.03 + (0.1 - Math.abs(u) * 0.24) * r() * 1.4, z: (r() - 0.5) * 0.2, r: 0.075 + r() * 0.055 });
    }
    paint(out, (n % 2) * CLOUDS.wide, n > 1 ? CLOUDS.tall : 0, CLOUDS.wide, CLOUDS.tall, balls, 300 + n * 20, -0.17, 1.15, 15);
  }
  for (let n = 0; n < 4; n++) {
    const r = chances(977 + n * 13);
    const balls = Array.from({ length: 6 }, () => ({ x: (r() - 0.5) * 0.4, y: (r() - 0.5) * 0.4, z: (r() - 0.5) * 0.2, r: 0.13 + r() * 0.1 }));
    paint(out, n * CLOUDS.wisp, CLOUDS.tall * 2, CLOUDS.wisp, CLOUDS.wisp, balls, 500 + n * 20, -0.9, 2.3, 4);
  }
  bleed(out, 10);
  small(out);
  return out;
}

const along = (t: number, seed: number): number => {
  const i = Math.floor(t);
  const f = t - i;
  const at = (k: number): number => Math.abs(Math.sin((k + seed) * 127.1) * 43758.5453) % 1;
  return at(i) + (at(i + 1) - at(i)) * f * f * (3 - 2 * f);
};

/** A feather at a place across it and along it, from its quill at 0 to its tip at 1: how light it is and how much of it is there. */
function plume(u: number, t: number): [number, number] {
  if (t < 0 || t > 1) return [0.8, 0];
  const off = u - (0.2 * Math.sin(t * 2.1) - 0.13);
  const side = off < 0 ? 0 : 41;
  const far = Math.abs(off);
  const full = (off < 0 ? 0.36 : 0.29) * Math.sqrt(smoothstep(0.08, 0.42, t)) * Math.sqrt(Math.max(0, 1 - clamp01((t - 0.55) / 0.42) ** 2.6));
  // the barbs run out and up from the shaft, lie close in the vane and part in the down at its foot
  const barb = t - far * 0.9;
  const strand = along(barb * 34, side + 19);
  const down = smoothstep(0.5, 0.24, t);
  const split = smoothstep(0.8, 0.95, along(barb * 13, side + 3)) * smoothstep(0.25, 1, far / Math.max(full, 0.01)) * smoothstep(0.9, 0.7, t);
  const wide = full * (1 + down * (0.5 * along(barb * 22, side + 7) - 0.3));
  const there = smoothstep(0, 0.05, full) * clamp01((wide - far) * (30 - 22 * down) + 0.5) * (1 - split) * (1 - down * smoothstep(0, 0.12, far) * smoothstep(0.35, 0.75, strand) * 0.85);
  const shaft = t < 0.93 ? clamp01((0.022 - 0.014 * t - far) * 70 + 0.5) : 0;
  const light = (0.95 - 0.24 * smoothstep(0.35, 0.9, t) - (off < 0 ? 0.02 : 0.13) - 0.12 * smoothstep(0.02, 0.07, far) * smoothstep(0.16, 0.07, far)) * (0.88 + 0.2 * strand);
  return [light + (0.97 - light) * shaft * 0.8, Math.max(there, shaft)];
}

/** The last row: a soft breath of mist, a small body feather with its quill below, and a scrap of cloth. */
function small(out: Picture): void {
  const S = CLOUDS.small;
  const top = CLOUDS.tall * 2 + CLOUDS.wisp;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = ((x + 0.5) / S) * 2 - 1;
      const v = ((y + 0.5) / S) * 2 - 1;
      const put = (cell: number, light: number, a: number): void => {
        const o = ((top + y) * out.width + cell * S + x) * 4;
        out.data[o] = light * 255;
        out.data[o + 1] = light * 255;
        out.data[o + 2] = 128;
        out.data[o + 3] = clamp01(a) * 255;
      };
      put(0, 1, smoothstep(1, 0, Math.hypot(u, v)) ** 1.6);
      const [light, a] = plume(u, (0.96 - v) / 1.9);
      put(1, light, a);
      put(2, 0.95, Math.min(0.7 - Math.abs(u + v * 0.12), 0.8 - Math.abs(v - u * 0.14)) * 40 + 0.5);
    }
  }
}
