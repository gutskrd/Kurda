/**
 * The crown among the gifts (gift-art.ts): the royal set's crown (scripts/cosmetic-art/royal.mjs) laid on in flat
 * paint as the gifts are. A band of gold seen a little from above, beaded along its top and its foot, with the flag's
 * colours set into it: a ruby, the sun of twenty-one rays on white enamel, an emerald. Five points stand on it, each
 * with a pearl at its tip.
 */
import type { Drawing, Pt } from './svg.js';
import { mix } from './svg.js';
import { FLOOR, brush, ellipse, floor, paint, polygon, scaleAbout, streaks, touch, within, type Rnd } from './gift-paint.js';
import { layer } from './gift-canvas.js';
import type { GiftLoopBox } from './gift-loop.js';

const INK = '#331704';
const rad = (deg: number): number => (deg * Math.PI) / 180;
/** On the tenth the paint is written to, so a round and the rim showing round it share one middle. */
const tenth = (v: number): number => Math.round(v * 10) / 10;

/** The band's edges as ellipses about the crown's middle: its top, open, and its foot, standing on the ground. */
const CX = 60;
const TOP = { cy: 66.6, rx: 42.6, ry: 9 };
const FOOT = { cy: 92.2, rx: 39.2, ry: 8.6 };

/** A point on the band's front: `deg` round it (0 facing us), `t` of the way down from its top edge to its foot. */
function at(deg: number, t: number): Pt {
  const mid = (a: number, b: number): number => a + (b - a) * t;
  return [CX + mid(TOP.rx, FOOT.rx) * Math.sin(rad(deg)), mid(TOP.cy, FOOT.cy) + mid(TOP.ry, FOOT.ry) * Math.cos(rad(deg))];
}

/** The band's front between two heights and two bearings, as one closed shape. */
function strip(t0: number, t1: number, from = -90, to = 90, step = 6): Pt[] {
  const steps = Math.max(1, Math.round((to - from) / step));
  const across = Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
  return [...across.map((d) => at(d, t0)), ...across.reverse().map((d) => at(d, t1))];
}

const POINTS = [
  { deg: -72, half: 17, tall: 29.8, pearl: 4.7 },
  { deg: -38, half: 17, tall: 38, pearl: 5.3 },
  { deg: 0, half: 21, tall: 47.4, pearl: 6.1 },
  { deg: 38, half: 17, tall: 38, pearl: 5.3 },
  { deg: 72, half: 17, tall: 29.8, pearl: 4.7 },
].map((p) => {
  const l = at(p.deg - p.half, 0.1);
  const r = at(p.deg + p.half, 0.1);
  const mid = at(p.deg, 0.1);
  const foot = at(p.deg, 0);
  const tip: Pt = [foot[0] + Math.sin(rad(p.deg)) * p.tall * 0.12, foot[1] - p.tall];
  // each side drawn in a little toward the middle, as the point of a crown is cut
  const waist = (from: Pt, t: number, pull: number): Pt => [from[0] + (tip[0] - from[0]) * t + (mid[0] - from[0]) * pull, from[1] + (tip[1] - from[1]) * t];
  const left: Pt[] = [l, waist(l, 0.35, 0.08), waist(l, 0.7, 0.05), tip];
  const right: Pt[] = [tip, waist(r, 0.7, 0.05), waist(r, 0.35, 0.08), r];
  return { ...p, l, r, mid, tip, left: [...left, mid], right: [mid, ...right], whole: [...left, ...right.slice(1), mid], ball: [tenth(tip[0]), tenth(tip[1] - p.pearl * 0.55)] as Pt };
});

const RAMP: ReadonlyArray<readonly [number, string]> = [[0, '#3a1c04'], [0.25, '#86480a'], [0.5, '#d48a16'], [0.72, '#f5b932'], [0.88, '#ffe27c'], [1, '#fff8da']];

/** Gold as brightly as it is lit, 0 deep in shade to 1 full in the light. */
function gold(lit: number): string {
  const v = Math.max(0, Math.min(1, lit));
  const i = Math.max(1, RAMP.findIndex(([share]) => v <= share));
  const [a, from] = RAMP[i - 1]!;
  const [b, to] = RAMP[i]!;
  return mix(from, to, (v - a) / (b - a));
}

/** How the light lies across the band, from its left side round to its right. */
const ACROSS: ReadonlyArray<readonly [number, number]> = [[0, 0.34], [0.08, 0.56], [0.2, 0.78], [0.31, 0.96], [0.4, 0.8], [0.58, 0.64], [0.8, 0.42], [1, 0.16]];
function lightAt(deg: number): number {
  const x = (1 + Math.sin(rad(deg))) / 2;
  const i = Math.max(1, ACROSS.findIndex(([share]) => x <= share));
  const [a, from] = ACROSS[i - 1]!;
  const [b, to] = ACROSS[i]!;
  return from + ((to - from) * (x - a)) / (b - a);
}

const FRONT = polygon(strip(0, 1));
const RUBY = at(-37, 0.5);
const SUN = at(0, 0.5);
const EMERALD = at(37, 0.5);

/** An eight-sided stone standing `hw` by `hh` about the emerald's middle, its corners cut by `cut`. */
function cutStone(hw: number, hh: number, cut: number): Pt[] {
  const [x, y] = EMERALD;
  return [[x - hw + cut, y - hh], [x + hw - cut, y - hh], [x + hw, y - hh + cut], [x + hw, y + hh - cut], [x + hw - cut, y + hh], [x - hw + cut, y + hh], [x - hw, y + hh - cut], [x - hw, y - hh + cut]];
}

/** A stone's setting: its shadow on the band, then a collar of gold lit along its upper left. */
function setting(dr: Drawing, [x, y]: Pt, rx: number, ry: number): void {
  paint(dr, ellipse(x + 0.6, y + 0.9, rx + 0.3, ry + 0.3), INK, 0.4);
  paint(dr, ellipse(x, y, rx, ry), INK);
  paint(dr, ellipse(x, y, rx - 0.35, ry - 0.35), gold(0.4));
  paint(dr, ellipse(x - 0.2, y - 0.25, rx - 0.65, ry - 0.65), gold(0.72));
  paint(dr, ellipse(x - 0.35, y - 0.45, rx - 1.1, ry - 1.1), gold(0.9));
}

function ruby(dr: Drawing): void {
  const [x, y] = RUBY;
  setting(dr, RUBY, 6.4, 8.3);
  paint(dr, ellipse(x, y, 5.1, 7), '#4a0208');
  paint(dr, ellipse(x, y, 4.75, 6.65), '#8e0a14');
  paint(dr, ellipse(x - 0.3, y - 0.4, 4.1, 5.9), '#bd1420');
  paint(dr, ellipse(x + 0.7, y + 1.7, 3, 3.6), '#dc2a32');
  paint(dr, ellipse(x + 1.1, y + 2.5, 1.8, 2.1), '#f2544f');
  paint(dr, touch(x - 1.5, y - 3.3, 3.4, 2.7, -32), '#ffece4');
}

function emerald(dr: Drawing): void {
  const [x, y] = EMERALD;
  setting(dr, EMERALD, 5.9, 8.2);
  paint(dr, polygon(cutStone(4.6, 6.8, 1.9)), '#02280f');
  paint(dr, polygon(cutStone(4.25, 6.45, 1.75)), '#0f8a48');
  const [out, table] = [cutStone(4.25, 6.45, 1.75), cutStone(2.4, 4.2, 1)];
  const face = (i: number, colour: string): void => paint(dr, polygon([out[i]!, out[(i + 1) % 8]!, table[(i + 1) % 8]!, table[i]!]), colour);
  for (const [i, colour] of [[7, '#8ff0bb'], [6, '#4ad88a'], [0, '#37c077'], [1, '#148f4c'], [2, '#0a6c36'], [3, '#045024'], [4, '#065a2a'], [5, '#0c7a3e']] as const) face(i, colour);
  paint(dr, polygon(table), '#17a25a');
  within(dr, polygon(table), () => paint(dr, polygon([[x - 3, y + 1.6], [x + 3, y - 1.8], [x + 3, y + 5], [x - 3, y + 5]]), '#0c7c41'));
  paint(dr, polygon([[x - 1.9, y - 2.6], [x - 0.6, y - 3.7], [x + 0.5, y - 3.7], [x - 1.9, y - 0.6]]), '#dffbea', 0.8);
}

function sun(dr: Drawing): void {
  const [x, y] = SUN;
  setting(dr, SUN, 10.1, 10.1);
  paint(dr, ellipse(x, y, 8.6, 8.6), INK);
  paint(dr, ellipse(x, y, 8.3, 8.3), '#dccfba');
  paint(dr, ellipse(x - 0.4, y - 0.5, 7.8, 7.8), '#fbf6ea');
  const rays: Pt[] = [];
  for (let i = 0; i < 42; i++) {
    const a = rad((i * 360) / 42 - 90);
    const r = i % 2 ? 3.3 : 7.1;
    rays.push([x + r * Math.cos(a), y + r * Math.sin(a)]);
  }
  paint(dr, polygon(rays), '#e9a51e');
  paint(dr, ellipse(x, y, 3.6, 3.6), '#c07c10');
  paint(dr, ellipse(x - 0.15, y - 0.2, 3.3, 3.3), '#f3b52c');
  paint(dr, ellipse(x - 0.6, y - 0.8, 2.1, 2), '#ffd968');
}

function pearl(dr: Drawing, [x, y]: Pt, r: number): void {
  paint(dr, ellipse(x, y + r * 0.72, r * 0.68, r * 0.62), INK);
  paint(dr, ellipse(x, y + r * 0.68, r * 0.6, r * 0.56), gold(0.5));
  paint(dr, ellipse(x, y, r, r), '#5a3f33');
  paint(dr, ellipse(x, y, r - 0.4, r - 0.4), '#b79a85');
  within(dr, ellipse(x, y, r - 0.4, r - 0.4), () => {
    paint(dr, ellipse(x - r * 0.12, y - r * 0.14, r * 0.9, r * 0.9), '#dcc7b0');
    paint(dr, ellipse(x - r * 0.2, y - r * 0.24, r * 0.76, r * 0.76), '#f1e2cd');
    paint(dr, ellipse(x - r * 0.28, y - r * 0.32, r * 0.55, r * 0.55), '#fcf4e5');
  });
  paint(dr, touch(x - r * 0.36, y - r * 0.42, r * 0.66, r * 0.5, -35), '#ffffff');
}

/** Where the light stands at each step as it passes round the crown, in degrees round the band. */
const PASSING = [-78, -58, -38, -19, 0, 19, 38, 58, 78] as const;
export const TAC_GLEAMS = PASSING.length;
const passing = (i: number): { band: Pt[]; faces: ReadonlyArray<readonly Pt[]>; balls: ReadonlyArray<{ c: Pt; r: number }> } => {
  const deg = PASSING[i]!;
  const near = POINTS.filter((p) => Math.abs(p.deg - deg) < 12);
  return {
    band: strip(0.03, 0.97, Math.max(-88, deg - 12), Math.min(88, deg + 12), 4),
    faces: near.map((p) => p.left),
    balls: near.map((p) => ({ c: p.ball, r: p.pearl })),
  };
};

/** The box each step of the passing light is painted in. */
export const TAC_GLEAM_BOXES: readonly GiftLoopBox[] = PASSING.map((_, i) => {
  const { band, faces, balls } = passing(i);
  const pts: Pt[] = [...band, ...faces.flat(), ...balls.flatMap(({ c, r }): Pt[] => [[c[0] - r, c[1] - r], [c[0] + r, c[1] + r]])];
  const [x0, y0] = [Math.floor(Math.min(...pts.map((p) => p[0]))) - 1, Math.floor(Math.min(...pts.map((p) => p[1]))) - 1];
  return [x0, y0, Math.ceil(Math.max(...pts.map((p) => p[0]))) + 1 - x0, Math.ceil(Math.max(...pts.map((p) => p[1]))) + 1 - y0];
});

export function tac(dr: Drawing, rnd: Rnd): void {
  floor(dr, rnd, 61.6, 99.6, 45, 5.6);
  paint(dr, ellipse(61, 98.2, 40, 4.6), FLOOR, 0.26);

  // the far side of the band, seen through the open top: its rim in the light, all below it in shade
  const opening = ellipse(CX, TOP.cy, TOP.rx, TOP.ry);
  paint(dr, ellipse(CX, TOP.cy, TOP.rx + 0.4, TOP.ry + 0.4), INK);
  paint(dr, opening, gold(0.56));
  within(dr, opening, () => {
    paint(dr, brush([[20, 62.4], [36, 58.9], [60, 57.9], [72, 58.2]], 0.8, rnd, { start: 0.2, end: 0.1, count: 14 }), gold(0.94));
    paint(dr, ellipse(CX, TOP.cy + 1.7, TOP.rx - 0.8, TOP.ry), '#71480f');
    paint(dr, ellipse(CX, TOP.cy + 4.4, TOP.rx - 1.4, TOP.ry), '#4a2a08');
    paint(dr, ellipse(CX, TOP.cy + 7.4, TOP.rx - 3, TOP.ry), '#2f1805');
    paint(dr, streaks(rnd, [22, 60, 98, 68], 22, 0, 7, 0.4), '#a8741f', 0.3);
  });

  // the points, each a blade of gold with a ridge down its middle, lit to the left of it and in shade to the right
  for (const p of POINTS) {
    const l = 0.5 - Math.sin(rad(p.deg + 18)) * 0.5;
    dr.add(`<path d="${polygon(p.whole)}" fill="${INK}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>`);
    paint(dr, polygon(p.left), gold(0.46 + l * 0.34));
    paint(dr, polygon(p.right), gold(0.2 + l * 0.2));
    const inset = (side: readonly Pt[], k: number): Pt[] => {
      const c: Pt = [(p.mid[0] + p.tip[0] + side[side === p.left ? 0 : side.length - 1]![0]) / 3, (p.mid[1] * 2 + p.tip[1]) / 3];
      return scaleAbout(side, c[0], c[1], k);
    };
    within(dr, polygon(p.left), () => {
      paint(dr, polygon(inset(p.left, 0.66)), gold(0.56 + l * 0.36));
      paint(dr, streaks(rnd, [p.l[0], p.tip[1] + 4, p.mid[0], p.mid[1]], 9, -84, 6, 0.4), gold(0.95), 0.35);
    });
    within(dr, polygon(p.right), () => {
      paint(dr, polygon(inset(p.right, 0.66)), gold(0.27 + l * 0.22));
      paint(dr, streaks(rnd, [p.mid[0], p.tip[1] + 4, p.r[0], p.mid[1]], 9, -96, 6, 0.4), gold(0.12), 0.3);
    });
    paint(dr, brush([p.mid, [(p.mid[0] + p.tip[0]) / 2, (p.mid[1] + p.tip[1]) / 2], p.tip], 0.75, rnd, { start: 0.7, end: 0.5, count: 6 }), gold(0.94), 0.6 + l * 0.4);
  }

  // the band, turning from the light on its left to the shade on its right, rolled along its top and its foot
  paint(dr, polygon([...strip(0, 1)].map(([x, y]): Pt => [CX + (x - CX) * 1.01, y + (y > 80 ? 0.45 : -0.45)])), INK);
  const turns = 30;
  for (let i = 0; i < turns; i++) {
    const [a, b] = [-90 + (i * 180) / turns, -90 + ((i + 1) * 180) / turns];
    // each reaches a little under the next, so no seam shows between them
    paint(dr, polygon(strip(0, 1, a, Math.min(90, b + 1.5), 4)), gold(lightAt((a + b) / 2)));
  }
  within(dr, FRONT, () => {
    paint(dr, polygon(strip(0.2, 0.8)), '#5a2a02', 0.13);
    paint(dr, polygon(strip(0.02, 0.06)) + polygon(strip(0.82, 0.86)), '#fff6d0', 0.5);
    paint(dr, polygon(strip(0.17, 0.2)) + polygon(strip(0.96, 1)), '#3a1802', 0.4);
    paint(dr, streaks(rnd, [20, 72, 58, 98], 26, 6, 9, 0.35), '#fff3c4', 0.28);
    paint(dr, streaks(rnd, [58, 70, 100, 98], 26, -6, 9, 0.35), '#5a2a02', 0.2);
  });
  let [grains, lights] = ['', ''];
  for (const t of [0.115, 0.905]) {
    for (let d = -84; d <= 84; d += 6) {
      const [x, y] = at(d, t);
      const across = Math.max(0.34, Math.cos(rad(d)));
      grains += ellipse(x, y, 1.08 * across, 1.08);
      lights += ellipse(x - 0.25 * across, y - 0.32, 0.58 * across, 0.55);
    }
  }
  paint(dr, grains, '#7a430a', 0.85);
  paint(dr, lights, '#ffe9a0', 0.9);

  ruby(dr);
  emerald(dr);
  sun(dr);
  for (const p of POINTS) pearl(dr, p.ball, p.pearl);

  // a light passing round it once a round: along the gold of the band, up each point it meets and over the pearl at its
  // tip, each stone answering with a glint of its own as it goes by
  const bare = dr.clip(FRONT + ellipse(RUBY[0], RUBY[1], 6.4, 8.3) + ellipse(SUN[0], SUN[1], 10.1, 10.1) + ellipse(EMERALD[0], EMERALD[1], 5.9, 8.2), true);
  const glints: Readonly<Record<number, () => void>> = {
    [-38]: () => paint(dr, touch(RUBY[0] - 1.3, RUBY[1] - 3, 5, 3.6, -32), '#ffffff', 0.9),
    0: () => paint(dr, ellipse(SUN[0], SUN[1], 3.3, 3.3), '#fff2b8', 0.8),
    38: () => paint(dr, polygon(cutStone(2.4, 4.2, 1)), '#c8ffe0', 0.6),
  };
  PASSING.forEach((_, i) => {
    layer(dr, `gleam${i + 1}`, () => {
      const { band, faces, balls } = passing(i);
      const mid = band.length / 2;
      const core = [...band.slice(1, mid - 1), ...band.slice(mid + 1, -1)];
      dr.add(`<g clip-path="url(#${bare})">`);
      paint(dr, polygon(band), '#fff3c0', 0.34);
      paint(dr, polygon(core), '#fffbe6', 0.42);
      dr.add('</g>');
      for (const face of faces) paint(dr, polygon(face), '#ffeeb0', 0.6);
      for (const { c, r } of balls) paint(dr, ellipse(c[0] - r * 0.2, c[1] - r * 0.24, r * 0.66, r * 0.66), '#ffffff', 0.75);
      glints[PASSING[i]!]?.();
    });
  });
}
