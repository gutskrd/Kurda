/**
 * The trees of the valley, grown leaf by leaf: a trunk, its limbs and twigs, and thousands of leaves on them, looked at a
 * little from above. A picture keeps no colours but how the light reaches each leaf: the low sun that stands behind the tree
 * and to its left in red, the open sky in green, what the piece is made of in blue (wood below a tenth, leaf above).
 */
import { TAU, chances, clamp01, mix, type Picture } from './grain';

const FINE = 2;
export const TREES = { width: 1024, height: 1024, tall: 512, narrow: 128, cell: 256 } as const;

interface Leaf {
  x: number;
  y: number;
  z: number;
  r: number;
  hue: number;
}
type Point = readonly [number, number, number];

const G = 72;
/** Where the sun stands as the tree is looked at: behind it, to the left and low. */
const SUN: Point = [-0.44, 0.3, -0.85];

function shade(leaves: readonly Leaf[], wide: number, thick: number): { sun: Float32Array; sky: Float32Array } {
  const grid = new Float32Array(G * G * G);
  const cell = (v: number, from: number, size: number): number => Math.floor(((v - from) / size) * G);
  const at = (x: number, y: number, z: number): number => {
    const i = cell(x, -wide, wide * 2);
    const j = cell(y, 0, 1.04);
    const k = cell(z, -wide, wide * 2);
    return i < 0 || j < 0 || k < 0 || i >= G || j >= G || k >= G ? -1 : (j * G + k) * G + i;
  };
  for (const l of leaves) {
    const i = at(l.x, l.y, l.z);
    if (i >= 0) grid[i]! += l.r * l.r;
  }
  const volume = ((wide * 2) / G) ** 2 * (1.04 / G);
  const march = (l: Leaf, d: Point, far: number): number => {
    let sum = 0;
    const step = 0.017;
    for (let t = step * 1.5; t < far; t += step) {
      const i = at(l.x + d[0] * t, l.y + d[1] * t, l.z + d[2] * t);
      if (i >= 0) sum += grid[i]!;
    }
    return Math.exp((-sum * step * thick) / volume);
  };
  const ups: Point[] = [[0, 1, 0], [0.6, 0.75, 0.25], [-0.6, 0.75, 0.25], [0, 0.6, 0.8], [0, 0.45, 0.89]];
  const sun = new Float32Array(leaves.length);
  const sky = new Float32Array(leaves.length);
  leaves.forEach((l, i) => {
    sun[i] = march(l, SUN, 0.8);
    sky[i] = ups.reduce((v, d) => v + march(l, d, 0.5), 0) / ups.length;
  });
  return { sun, sky };
}

interface Tree {
  leaves: Leaf[];
  wood: Array<readonly [from: Point, to: Point, thick: number]>;
  wide: number;
  thick: number;
}

const round = (r: () => number): number => (r() + r() + r() - 1.5) / 1.5;

function poplar(seed: number): Tree {
  const r = chances(seed);
  const leaves: Leaf[] = [];
  const wood: Tree['wood'] = [[[0, 0, 0], [0.004, 0.9, 0], 0.012]];
  const broad = 0.074 + r() * 0.03;
  const sway = (r() - 0.5) * 0.03;
  for (let b = 0; b < 190; b++) {
    const t = 0.05 + 0.86 * (b / 190);
    const a = b * 2.4 + r();
    const out = broad * Math.sin(Math.min(1, t * 1.5 + 0.22) * Math.PI * 0.6) ** 0.8 * (t > 0.45 ? 1 - ((t - 0.45) / 0.55) ** 1.5 * 0.94 : 1) * (0.75 + r() * 0.5);
    const rise = 0.07 + r() * 0.07;
    const tip: Point = [Math.cos(a) * out + sway * t, Math.min(0.995, t + rise), Math.sin(a) * out];
    wood.push([[sway * t, t, 0], tip, 0.0025]);
    for (let i = 0; i < 150; i++) {
      const u = 0.25 + 0.8 * r();
      const s = 0.011 + 0.008 * u;
      leaves.push({ x: mix(sway * t, tip[0], u) + round(r) * s * 1.2, y: Math.min(1, mix(t, tip[1], u) + round(r) * s * 1.6), z: mix(0, tip[2], u) + round(r) * s * 1.2, r: 0.0027 + r() * 0.0018, hue: r() });
    }
  }
  return { leaves, wood, wide: 0.17, thick: 0.95 };
}

function broad(seed: number, o: { stem: number; spread: number; flat: number; limbs: number; leaf: number; thin: number }): Tree {
  const r = chances(seed);
  const leaves: Leaf[] = [];
  const wood: Tree['wood'] = [];
  const top: Point = [round(r) * 0.03, o.stem, 0];
  wood.push([[0, 0, 0], top, 0.022]);
  const twig = (from: Point, dir: Point, long: number, depth: number, thick: number): void => {
    const to: Point = [from[0] + dir[0] * long, from[1] + dir[1] * long, from[2] + dir[2] * long];
    wood.push([from, to, thick]);
    if (depth === 0) {
      const n = Math.round(190 * o.thin);
      const s = 0.036 + r() * 0.02;
      for (let i = 0; i < n; i++) leaves.push({ x: to[0] + round(r) * s * 1.5, y: to[1] + round(r) * s * 1.25, z: to[2] + round(r) * s * 1.5, r: o.leaf * (0.7 + r() * 0.6), hue: r() });
      return;
    }
    const kids = depth === 2 ? 5 : 4;
    for (let i = 0; i < kids; i++) {
      const a = (i / kids) * TAU + r() * 1.3;
      const open = 0.75 + r() * 0.35;
      const d: Point = [dir[0] + Math.cos(a) * open, (dir[1] + (r() - 0.3) * 0.5) * o.flat, dir[2] + Math.sin(a) * open];
      const l = Math.hypot(...d);
      twig(to, [d[0] / l, d[1] / l, d[2] / l], long * (0.62 + r() * 0.2), depth - 1, thick * 0.55);
    }
  };
  for (let i = 0; i < o.limbs; i++) {
    const a = (i / o.limbs) * TAU + r() * 0.8;
    const out = o.spread * (0.6 + r() * 0.5);
    const d: Point = [Math.cos(a) * out, (i % 3 === 0 ? 1.2 : 0.55) + r() * 0.5, Math.sin(a) * out];
    const l = Math.hypot(...d);
    twig([top[0], o.stem * (0.75 + 0.25 * r()), 0], [d[0] / l, d[1] / l, d[2] / l], 0.17 + r() * 0.06, 2, 0.011);
  }
  // it fills its picture from the ground to its crown
  const high = Math.max(...leaves.map((l) => l.y)) + 0.01;
  const wide = Math.max(...leaves.map((l) => Math.abs(l.x)), 0.4);
  const k = Math.min(1 / high, 0.49 / wide);
  for (const l of leaves) {
    l.x *= k;
    l.y *= k;
    l.z *= k;
  }
  return { leaves, wood: wood.map(([p, q, t]) => [[p[0] * k, p[1] * k, p[2] * k], [q[0] * k, q[1] * k, q[2] * k], t * k]), wide: 0.52, thick: 0.5 };
}

/** A sheep, its wool in the place of leaves. */
function sheep(seed: number): Tree {
  const r = chances(seed);
  const leaves: Leaf[] = [];
  for (let i = 0; i < 9000; i++) {
    const a = r() * TAU;
    const b = Math.acos(2 * r() - 1);
    const d = 0.94 + r() * 0.06;
    leaves.push({ x: Math.cos(a) * Math.sin(b) * 0.33 * d + 0.04, y: 0.5 + Math.cos(b) * 0.21 * d, z: Math.sin(a) * Math.sin(b) * 0.19 * d, r: 0.011 + r() * 0.009, hue: r() });
  }
  const wood: Tree['wood'] = [[[-0.27, 0.62, 0], [-0.37, 0.55, 0.03], 0.05]];
  for (const [x, z] of [[-0.18, 0.08], [-0.15, -0.08], [0.22, 0.08], [0.25, -0.08]] as const) wood.push([[x, 0.4, z], [x, 0, z], 0.018]);
  return { leaves, wood, wide: 0.52, thick: 1.6 };
}

function paint(out: Picture, tree: Tree, left: number, top: number, wide: number, tall: number): void {
  const W = wide * FINE;
  const T = tall * FINE;
  const light = shade(tree.leaves, tree.wide, tree.thick);
  const px = new Float32Array(W * T * 4);
  const scale = (tall - 6) * FINE;
  const tilt = 0.3;
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const see = (p: Point): readonly [x: number, y: number, deep: number] => [W / 2 + p[0] * scale, T - 4 * FINE - (p[1] * c * 1.02 - p[2] * s) * scale + s * 0 , -p[2] * c - p[1] * s];
  const dots: Array<{ x: number; y: number; deep: number; a: number; b: number; turn: number; sun: number; sky: number; kind: number }> = [];
  const r = chances(left * 7 + top + 5);
  tree.leaves.forEach((l, i) => {
    const [x, y, deep] = see([l.x, l.y, l.z]);
    const face = r();
    dots.push({ x, y, deep, a: l.r * scale, b: l.r * scale * (0.45 + 0.5 * r()), turn: r() * Math.PI, sun: light.sun[i]! * (0.35 + 0.65 * face), sky: light.sky[i]! * (0.6 + 0.4 * r()), kind: 0.2 + 0.8 * l.hue });
  });
  for (const [p, q, thick] of tree.wood) {
    const n = Math.max(2, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / 0.004));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const [x, y, deep] = see([mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)]);
      const w = Math.max(0.7, thick * (1 - t * 0.35) * scale);
      dots.push({ x, y, deep: deep + 0.002, a: w, b: w, turn: 0, sun: 0.25 * r(), sky: 0.35 + 0.3 * r(), kind: 0.02 });
    }
  }
  dots.sort((a, b) => b.deep - a.deep);
  for (const d of dots) {
    const reach = d.a + 1;
    const ct = Math.cos(d.turn);
    const st = Math.sin(d.turn);
    for (let y = Math.max(0, Math.floor(d.y - reach)); y <= Math.min(T - 1, d.y + reach); y++) {
      for (let x = Math.max(0, Math.floor(d.x - reach)); x <= Math.min(W - 1, d.x + reach); x++) {
        const dx = x + 0.5 - d.x;
        const dy = y + 0.5 - d.y;
        const u = (dx * ct + dy * st) / d.a;
        const v = (dy * ct - dx * st) / d.b;
        const cover = clamp01((1 - Math.hypot(u, v)) * d.b + 0.5);
        if (cover <= 0) continue;
        const o = (y * W + x) * 4;
        px[o] = mix(px[o]!, d.sun, cover);
        px[o + 1] = mix(px[o + 1]!, d.sky, cover);
        px[o + 2] = mix(px[o + 2]!, d.kind, cover);
        px[o + 3] = mix(px[o + 3]!, 1, cover);
      }
    }
  }
  for (let y = 0; y < tall; y++) {
    for (let x = 0; x < wide; x++) {
      const sum = [0, 0, 0, 0];
      for (let j = 0; j < FINE; j++) {
        for (let i = 0; i < FINE; i++) {
          const o = ((y * FINE + j) * W + x * FINE + i) * 4;
          const a = px[o + 3]!;
          for (let k = 0; k < 3; k++) sum[k]! += (px[o + k]! / Math.max(a, 0.001)) * a;
          sum[3]! += a;
        }
      }
      const o = ((top + y) * out.width + left + x) * 4;
      const a = sum[3]!;
      for (let k = 0; k < 3; k++) out.data[o + k] = a > 0 ? Math.sqrt(clamp01(sum[k]! / a)) * 255 : 0;
      out.data[o + 3] = (a / (FINE * FINE)) * 255;
    }
  }
}

/** The see-through parts take on the colours beside them, so that nothing dark creeps in round a tree seen small. */
export function bleed(p: Picture, rounds: number): void {
  const { width: w, height: h, data } = p;
  let known = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) known[i] = data[i * 4 + 3]! > 8 ? 1 : 0;
  for (let round_ = 0; round_ < rounds; round_++) {
    const next = known.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (known[i]) continue;
        let n = 0;
        const sum = [0, 0, 0];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const X = x + dx;
          const Y = y + dy;
          if (X < 0 || Y < 0 || X >= w || Y >= h || !known[Y * w + X]) continue;
          n += 1;
          for (let k = 0; k < 3; k++) sum[k]! += data[(Y * w + X) * 4 + k]!;
        }
        if (!n) continue;
        next[i] = 1;
        for (let k = 0; k < 3; k++) data[i * 4 + k] = sum[k]! / n;
      }
    }
    known = next;
  }
}

/** Eight poplars above; below them three oaks, two walnuts, an almond, a bush and a sheep. */
export function paintTrees(): Picture {
  const out: Picture = { width: TREES.width, height: TREES.height, data: new Uint8Array(TREES.width * TREES.height * 4) };
  for (let i = 0; i < 8; i++) paint(out, poplar(31 + i * 17), i * TREES.narrow, 0, TREES.narrow, TREES.tall);
  const rest: Tree[] = [
    broad(5, { stem: 0.16, spread: 0.8, flat: 1.25, limbs: 8, leaf: 0.0056, thin: 1.1 }),
    broad(19, { stem: 0.2, spread: 0.9, flat: 1.15, limbs: 7, leaf: 0.0056, thin: 1 }),
    broad(47, { stem: 0.13, spread: 0.75, flat: 1.3, limbs: 8, leaf: 0.0056, thin: 1.2 }),
    broad(71, { stem: 0.2, spread: 0.95, flat: 1.2, limbs: 9, leaf: 0.0062, thin: 1.1 }),
    broad(83, { stem: 0.22, spread: 0.8, flat: 1.35, limbs: 8, leaf: 0.0062, thin: 1.1 }),
    broad(101, { stem: 0.2, spread: 0.9, flat: 1.1, limbs: 6, leaf: 0.005, thin: 0.8 }),
    broad(113, { stem: 0.05, spread: 1.1, flat: 0.9, limbs: 9, leaf: 0.0064, thin: 1 }),
    sheep(3),
  ];
  rest.forEach((t, i) => paint(out, t, (i % 4) * TREES.cell, TREES.tall + (i > 3 ? TREES.cell : 0), TREES.cell, TREES.cell));
  bleed(out, 12);
  return out;
}
