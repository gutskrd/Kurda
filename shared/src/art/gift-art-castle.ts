/**
 * The castle among the gifts (gift-art.ts), the dearest of them: a mountain fortress as the Kurdish emirs built them, on
 * its own crag. Two wards of wall climb to a keep, their round towers battlemented or under a ribbed stone cone, and a
 * road winds up through the rock to the lit gate. All of it is seen from the foot of the crag, so every ring of stone
 * bows upward, and lit from the left.
 */
import { mix, type Drawing, type Pt } from './svg.js';
import { brush, ellipse, form, paint, polygon, rest, roundish, tremble, within, type Rnd, type Tone } from './gift-paint.js';
import { layer } from './gift-canvas.js';

const rad = (deg: number): number => (deg * Math.PI) / 180;

const STONE: ReadonlyArray<readonly [number, string]> = [[0, '#4b3627'], [0.25, '#7e5f41'], [0.5, '#b78f5c'], [0.72, '#dfbd84'], [0.88, '#f4dfaf'], [1, '#fff4d6']];
const HAZE = '#e6d3b0';
/** The castle's stone as brightly as it is lit, 0 deep in shade to 1 full in the light, paler the farther off it stands. */
function stone(lit: number, far = 0): string {
  const v = Math.max(0, Math.min(1, lit));
  const i = Math.max(1, STONE.findIndex(([share]) => v <= share));
  const [a, b] = [STONE[i - 1]!, STONE[i]!];
  return mix(mix(a[1], b[1], (v - a[0]) / (b[0] - a[0])), HAZE, far);
}
/** How brightly a round wall is lit at `deg` round it, 0 facing us: full a little to the left, dark on the right, and a breath of light back at its very edge. */
const litAt = (deg: number): number => 0.17 + 0.75 * Math.max(0, Math.cos(rad(deg + 36))) + (deg > 74 ? 0.1 : 0);

/** The height the eye is at: a ring of stone above it bows up toward us. */
const EYE = 104;
const FACETS = [-90, -64, -38, -12, 14, 38, 62, 90] as const;

interface Ring {
  y: number;
  r: number;
}
interface Round {
  cx: number;
  top: Ring;
  foot: Ring;
  far?: number;
}

const bow = ({ y, r }: Ring): number => Math.max(-0.1, (EYE - y) / EYE) * r * 0.27;
/** The point `deg` round a ring of the tower. */
const on = (cx: number, ring: Ring, deg: number): Pt => [cx + ring.r * Math.sin(rad(deg)), ring.y - bow(ring) * Math.cos(rad(deg))];
const between = (a: Ring, b: Ring, t: number): Ring => ({ y: a.y + (b.y - a.y) * t, r: a.r + (b.r - a.r) * t });

/** A round wall between two rings, laid on in upright strips from its lit side to its dark one. */
function drum(dr: Drawing, { cx, top, foot, far = 0 }: Round, lift = 0): void {
  for (let i = 0; i < FACETS.length - 1; i++) {
    const [a, b] = [FACETS[i]!, FACETS[i + 1]!];
    // each strip runs on a little under the next, so no light shows between them
    const under = Math.min(90, b + 4);
    paint(dr, polygon([on(cx, top, a), on(cx, top, under), on(cx, foot, under), on(cx, foot, a)]), stone(litAt((a + b) / 2) + lift, far));
  }
}

/** Single stones picked out of a round wall, some catching the light and some darker, in courses that bow with it. */
function masonry(dr: Drawing, rnd: Rnd, { cx, top, foot }: Round, count: number): void {
  let pale = '';
  let dark = '';
  for (let i = 0; i < count; i++) {
    const t = Math.floor(rnd() * 11) / 11 + 0.05;
    const h = 1.5 / (foot.y - top.y);
    const from = -76 + rnd() * 128;
    const wide = 12 + rnd() * 9;
    const [a, b] = [between(top, foot, t), between(top, foot, Math.min(1, t + h))];
    const d = polygon([on(cx, a, from), on(cx, a, from + wide), on(cx, b, from + wide), on(cx, b, from)]);
    if (rnd() < 0.5 && from < 10) pale += d;
    else dark += d;
  }
  paint(dr, pale, '#fff6dc', 0.42);
  paint(dr, dark, '#5a4028', 0.2);
}

/** The stone flaring out under a tower's head: it carries the wider ring from the wall, so nothing hangs in the air. */
function flare(dr: Drawing, { cx, top, foot, far = 0 }: Round, out: Ring, deep: number): void {
  const wall = between(top, foot, (out.y + deep - top.y) / (foot.y - top.y));
  drum(dr, { cx, top: { y: out.y - 0.6, r: out.r }, foot: wall, far }, -0.13);
  // the shadow the head throws on the wall
  const line = [-90, -50, -10, 30, 64, 90];
  paint(dr, polygon([...line.map((d) => on(cx, wall, d)), ...[...line].reverse().map((d) => on(cx, { y: wall.y + 1.2, r: wall.r }, d))]), '#4b3627', 0.3);
}

/** The head of a tower: a ring standing out on its flared stone, and the battlements along it. */
function battlements(dr: Drawing, { cx, top, foot, far = 0 }: Round, { deep = 4.4, merlon = 3.4, step = 25 } = {}): void {
  const out = top.r + 1.4;
  const [upper, lower]: [Ring, Ring] = [{ y: top.y - deep + 1.6, r: out }, { y: top.y + 0.8, r: out }];
  flare(dr, { cx, top, foot, far }, lower, 2.8);
  drum(dr, { cx, top: upper, foot: lower, far }, 0.05);
  // the ledge the merlons stand on, catching the light
  paint(dr, polygon([...FACETS.map((d) => on(cx, { ...upper, y: upper.y - 0.1 }, d)), ...[...FACETS].reverse().map((d) => on(cx, { ...upper, y: upper.y + 0.8 }, d))]), stone(0.95, far), 0.55);
  const [half, crest] = [step * 0.31, { y: upper.y - merlon, r: out }];
  for (let d = -3 * step; d <= 3 * step; d += step) {
    paint(dr, polygon([on(cx, upper, d - half), on(cx, crest, d - half), on(cx, crest, d + half), on(cx, upper, d + half)]), stone(litAt(d) + 0.06, far));
    if (d >= 0 && d <= step) paint(dr, polygon([on(cx, upper, d + half * 0.55), on(cx, crest, d + half * 0.55), on(cx, crest, d + half), on(cx, upper, d + half)]), stone(litAt(d) - 0.2, far));
  }
}

/** A cone of dressed stone over a tower, ribbed as the old tombs and towers of Xelat are, with a gilt ball at its tip. */
function cone(dr: Drawing, { cx, top, foot, far = 0 }: Round, high: number): void {
  const eaves: Ring = { y: top.y + 0.6, r: top.r + 1.1 };
  flare(dr, { cx, top, foot, far }, eaves, 2.2);
  drum(dr, { cx, top: { y: top.y - 1.2, r: top.r + 1.1 }, foot: eaves, far }, 0.08);
  const [rim, tip]: [Ring, Pt] = [{ y: top.y - 0.8, r: top.r + 1.6 }, [cx, top.y - high]];
  const ribs = [-90, -66, -44, -22, 0, 22, 44, 66, 90];
  for (let i = 0; i < ribs.length - 1; i++) {
    const [a, b] = [ribs[i]!, ribs[i + 1]!];
    const lit = litAt((a + b) / 2) - 0.04;
    paint(dr, polygon([tip, on(cx, rim, a), on(cx, rim, Math.min(90, b + 4))]), stone(lit, far));
    paint(dr, polygon([tip, on(cx, rim, a + (b - a) * 0.62), on(cx, rim, b)]), stone(lit - 0.17, far));
  }
  paint(dr, ellipse(tip[0], tip[1] - 0.8, 1.2, 1.2), '#c98a1c');
  paint(dr, ellipse(tip[0] - 0.3, tip[1] - 1.1, 0.6, 0.6), '#ffe08a');
}

/** A slit or a small arched window standing at `deg` round a tower. */
function opening({ cx, top, foot }: Round, deg: number, t: number, w: number, h: number): string {
  const mid = on(cx, between(top, foot, t), deg);
  const half = (w / 2) * Math.cos(rad(deg));
  return polygon([[mid[0] - half, mid[1] + h / 2], [mid[0] - half, mid[1] - h / 4], [mid[0], mid[1] - h / 2], [mid[0] + half, mid[1] - h / 4], [mid[0] + half, mid[1] + h / 2]]);
}

/** A length of straight wall from `a` to `b` along its foot, `high` tall, lit as its face is turned, battlemented. */
function curtain(dr: Drawing, rnd: Rnd, a: Pt, b: Pt, high: number, lit: number, far = 0): void {
  const up = ([x, y]: Pt, h: number): Pt => [x, y - h];
  const spot = (t: number, h: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - h];
  paint(dr, polygon([up(a, high), up(b, high), b, a]), stone(lit, far));
  const wide = Math.abs(b[0] - a[0]);
  let pale = '';
  let dark = '';
  for (let i = 0; i < wide * high * 0.034; i++) {
    const [t, h] = [rnd() * 0.92, Math.floor(rnd() * ((high - 4) / 1.7)) * 1.7 + 0.4];
    const long = (1.6 + rnd() * 1.6) / wide;
    const d = polygon([spot(t, h), spot(t, h + 1.4), spot(t + long, h + 1.4), spot(t + long, h)]);
    if (rnd() < 0.5) pale += d;
    else dark += d;
  }
  paint(dr, pale, '#fff6dc', 0.32);
  paint(dr, dark, '#5a4028', 0.18);
  // the wall-walk's band, the shadow under it, and the merlons along it
  paint(dr, polygon([spot(0, high - 3.2), spot(1, high - 3.2), spot(1, high - 4.2), spot(0, high - 4.2)]), stone(lit - 0.3, far), 0.8);
  paint(dr, polygon([spot(0, high), spot(1, high), spot(1, high - 3.2), spot(0, high - 3.2)]), stone(lit + 0.08, far));
  const count = Math.max(1, Math.round(wide / 3.9));
  let merlons = '';
  let returns = '';
  for (let i = 0; i < count; i++) {
    const [t0, t1] = [(i + 0.22) / count, (i + 0.82) / count];
    merlons += polygon([spot(t0, high - 0.1), spot(t0, high + 2.8), spot(t1, high + 2.8), spot(t1, high - 0.1)]);
    returns += polygon([spot(t1 - 0.2 / count, high - 0.1), spot(t1 - 0.2 / count, high + 2.8), spot(t1, high + 2.8), spot(t1, high - 0.1)]);
  }
  paint(dr, merlons, stone(lit + 0.14, far));
  paint(dr, returns, stone(lit - 0.16, far));
}

const ROCK = ['#574a42', '#76675a', '#95836f', '#b3a088', '#cdbca1', '#e2d4ba'] as const;
/**
 * The crag: one cliff about the castle's foot, folded into buttresses. Each fold's left face takes the light and its right
 * one lies in shade, darker the farther round to the right it stands, and ledges break the faces.
 */
function crag(dr: Drawing, rnd: Rnd): void {
  const folds = [16.5, 22, 27.5, 33.5, 39.5, 46, 53, 60, 67, 74, 80.5, 86.5, 92.5, 98, 103.5];
  const round = (x: number): number => Math.sqrt(Math.max(0, 1 - ((x - 60) / 46) ** 2));
  const rows = [0, 0.3, 0.62, 1].map((t, row) => folds.map((x, i): Pt => {
    const out = i % 2 ? 1 : 0;
    const loose = row % 3 ? 1.5 : 0;
    return [60 + (x - 60) * (1 + 0.13 * t) + (rnd() - 0.5) * loose, 75.4 + round(x) * 4.6 + (i === 0 || i === folds.length - 1 ? 2.8 * (1 - t) : 0) + t * (20 + round(x) * 4.6) + out * 1.3 * Math.min(1, row) + (rnd() - 0.5) * loose * 1.6];
  }));
  const down = (i: number): Pt[] => rows.map((row) => row[i]!);
  for (let i = 0; i < folds.length - 1; i++) {
    const lit = i % 2 === 0;
    const tone = Math.max(0, Math.min(5, (lit ? 4.4 : 1.9) - (folds[i]! - 16) / 48));
    const shade = (v: number): string => mix(ROCK[Math.floor(v)]!, ROCK[Math.min(5, Math.floor(v) + 1)]!, v % 1);
    paint(dr, polygon([...down(i), ...down(i + 1).reverse()]), shade(tone));
    for (let row = 0; row < 3; row++) {
      const [a, b, c, d] = [rows[row]![i]!, rows[row]![i + 1]!, rows[row + 1]![i + 1]!, rows[row + 1]![i]!];
      const v = Math.max(0, Math.min(4.99, tone + [0.35, -0.55, 0.05][row]! + (rnd() - 0.5) * 0.5));
      paint(dr, row % 2 === (lit ? 0 : 1) ? polygon([a, b, d]) : polygon([b, c, d]), shade(v));
    }
  }
}

/** The stair from the gate down to us, broadening as it comes, between two sloping walls that end in a pillar each. */
function stair(dr: Drawing): void {
  const steps = 10;
  const at = (t: number): { y: number; half: number } => ({ y: 80.6 + 26 * t ** 1.25, half: 4 + 7.4 * t ** 1.15 });
  const [head, foot] = [at(0), at(1)];
  const wall = (dir: -1 | 1): void => {
    const x = (half: number, more: number): number => 58.9 + dir * (half + more);
    paint(dr, polygon([[x(head.half, 0), head.y - 1], [x(head.half, 1.1), head.y - 1], [x(foot.half, 3), foot.y - 2.6], [x(foot.half, 3), foot.y + 1.4], [x(foot.half, 0), foot.y + 1.4]]), stone(dir < 0 ? 0.5 : 0.24));
    paint(dr, polygon([[x(head.half, -0.1), head.y - 1.6], [x(head.half, 1.3), head.y - 1.6], [x(foot.half, 3.2), foot.y - 3.4], [x(foot.half, 3.2), foot.y - 2], [x(foot.half, -0.2), foot.y - 2]]), stone(dir < 0 ? 0.94 : 0.8));
  };
  paint(dr, polygon([[58.9 - head.half, head.y], [58.9 + head.half, head.y], [58.9 + foot.half, foot.y], [58.9 - foot.half, foot.y]]), stone(0.42));
  let treads = '';
  for (let i = 0; i < steps; i++) {
    const [a, b] = [at(i / steps), at((i + 1) / steps)];
    const lip = (a.half + b.half) / 2;
    const y = a.y + (b.y - a.y) * 0.56;
    treads += polygon([[58.9 - a.half, a.y], [58.9 + a.half, a.y], [58.9 + lip, y], [58.9 - lip, y]]);
  }
  paint(dr, treads, stone(0.88));
  paint(dr, polygon([[58.9 + head.half * 0.35, head.y], [58.9 + head.half, head.y], [58.9 + foot.half, foot.y], [58.9 + foot.half * 0.35, foot.y]]), stone(0.25), 0.3);
  wall(-1);
  wall(1);
  for (const dir of [-1, 1] as const) {
    const x = 58.9 + dir * (foot.half + 1.6);
    drum(dr, { cx: x, top: { y: foot.y - 5.4, r: 2.1 }, foot: { y: foot.y + 1.8, r: 2.3 } });
    drum(dr, { cx: x, top: { y: foot.y - 6.8, r: 2.7 }, foot: { y: foot.y - 5.2, r: 2.7 } }, 0.08);
    paint(dr, ellipse(x, foot.y - 9, 2.3, 2.3), '#9a6210');
    paint(dr, ellipse(x - 0.35, foot.y - 9.3, 1.85, 1.85), '#dda024');
    paint(dr, ellipse(x - 0.8, foot.y - 9.9, 0.85, 0.75), '#ffe9a6');
  }
}

const OAK: Tone = { base: '#5c7d42', light: '#8fae62', shade: '#3d5a30' };
const CYPRESS: Tone = { base: '#3f6240', light: '#658a57', shade: '#2a442e' };

/** The gate between its two towers: a pointed arch of dressed stone, its leaves standing open on the lamplit yard. */
function gate(dr: Drawing, x: number, y: number): void {
  const arch = (half: number, high: number): string => {
    const spring = y - high * 0.56;
    return `M${x - half} ${y}L${x - half} ${spring}Q${x - half} ${spring - high * 0.26} ${x} ${y - high}Q${x + half} ${spring - high * 0.26} ${x + half} ${spring}L${x + half} ${y}Z`;
  };
  paint(dr, arch(4.7, 17.4), stone(0.92));
  paint(dr, arch(3.8, 15.6), '#4a2d18');
  within(dr, arch(3.8, 15.6), () => {
    paint(dr, arch(2.9, 13.6), '#b5691f');
    paint(dr, arch(2.2, 11.4), '#eda43c');
    paint(dr, arch(1.4, 8.8), '#ffd98a');
  });
}

/** A cypress standing on `foot`: one tapering flame of green, lit down its left side. */
function cypress(dr: Drawing, rnd: Rnd, [x, y]: Pt, high: number): void {
  const w = high * 0.17;
  const flame = tremble([[x - w * 0.5, y], [x - w, y - high * 0.3], [x - w * 0.62, y - high * 0.7], [x, y - high], [x + w * 0.62, y - high * 0.68], [x + w, y - high * 0.28], [x + w * 0.5, y]], rnd, 0.3);
  form(dr, flame, CYPRESS, [-w * 0.5, 0], [w * 0.9, 0.6]);
}

/** A low oak bush growing out of the rock. */
function bush(dr: Drawing, rnd: Rnd, x: number, y: number, r: number): void {
  form(dr, roundish(x, y - r * 0.55, r * 1.25, r * 0.8, rnd, { wobble: 0.09, count: 11 }), OAK, [-0.7, -0.6], [0.6, 0.7]);
}

/** The castle's towers, the upper ward's a little paler for standing farther off. */
const TOWERS = {
  keep: { cx: 55, top: { y: 27, r: 10.4 }, foot: { y: 70, r: 11.4 }, far: 0.1 },
  westCone: { cx: 35, top: { y: 42, r: 5.8 }, foot: { y: 74, r: 6.4 }, far: 0.16 },
  eastCone: { cx: 77, top: { y: 36.6, r: 6.4 }, foot: { y: 74, r: 7 }, far: 0.12 },
  west: { cx: 25, top: { y: 60, r: 7.4 }, foot: { y: 90, r: 8.2 } },
  east: { cx: 93, top: { y: 61, r: 7 }, foot: { y: 89, r: 7.8 } },
  gateWest: { cx: 48.6, top: { y: 58, r: 5.4 }, foot: { y: 92, r: 6 } },
  gateEast: { cx: 69, top: { y: 58, r: 5.4 }, foot: { y: 92, r: 6 } },
} satisfies Record<string, Round>;

/** The windows: which tower, how far round it and down it, how big, and whether somebody has lit the lamp. */
const WINDOWS: ReadonlyArray<readonly [Round, number, number, number, number, boolean]> = [
  [TOWERS.keep, -22, 0.3, 2, 4.4, true], [TOWERS.keep, 20, 0.52, 1.9, 4.2, false], [TOWERS.eastCone, -14, 0.3, 1.7, 3.8, true], [TOWERS.westCone, 0, 0.32, 1.6, 3.6, false],
  [TOWERS.west, -12, 0.42, 1.8, 4, false], [TOWERS.east, -12, 0.42, 1.8, 4, true], [TOWERS.gateWest, 0, 0.4, 1.3, 4, false], [TOWERS.gateEast, 0, 0.4, 1.3, 4, false],
];
const lamps = (share: number): string => WINDOWS.filter(([, , , , , lit]) => lit).map(([tower, deg, t, w, h]) => opening(tower, deg, t, w * share, h * share)).join('');

/** Where the flag flies from the keep. */
const MAST: Pt = [55, 3.4];

/** The castle is drawn on the whole canvas and set down on its crag. */
const FRAME = 'translate(6.6 0.5) scale(0.89)';

export function keleh(dr: Drawing, rnd: Rnd): void {
  const { keep, westCone, eastCone, west, east, gateWest, gateEast } = TOWERS;
  rest(dr, rnd, 60, 111.6, 53, 4);
  // the lawn at the crag's foot, its front edge in shade
  const lawn = (y: number, ry: number): string => {
    const full = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.72;
    return polygon(Array.from({ length: 28 }, (_, i): Pt => [60 + 53 * full(Math.cos((i / 14) * Math.PI)), y + ry * full(Math.sin((i / 14) * Math.PI))]));
  };
  paint(dr, lawn(104.4, 7.4), OAK.shade);
  paint(dr, lawn(102.6, 7.2), OAK.base);
  within(dr, lawn(102.6, 7.2), () => paint(dr, lawn(100.4, 6.6), OAK.light, 0.75));

  dr.add(`<g transform="${FRAME}">`);

  // the upper ward, farthest off: the keep, and a tower either side of it under its cone
  drum(dr, westCone);
  masonry(dr, rnd, westCone, 6);
  cone(dr, westCone, 15);
  curtain(dr, rnd, [38, 72], [48, 70], 20, 0.62, 0.14);
  paint(dr, polygon([[54.6, 25], [55.4, 25], [55.3, MAST[1] - 0.8], [54.7, MAST[1] - 0.8]]), '#4a3a2c');
  paint(dr, ellipse(55, MAST[1] - 1.6, 1, 1), '#c98a1c');
  paint(dr, ellipse(54.7, MAST[1] - 1.9, 0.5, 0.5), '#ffe08a');
  drum(dr, keep);
  masonry(dr, rnd, keep, 15);
  battlements(dr, keep, { deep: 5, merlon: 3.8, step: 25 });
  curtain(dr, rnd, [64, 70], [74, 72], 23, 0.44, 0.12);
  drum(dr, eastCone);
  masonry(dr, rnd, eastCone, 7);
  cone(dr, eastCone, 17.5);

  // the lower ward: a tower at each end, the gatehouse between, and the wall linking them
  curtain(dr, rnd, [31, 89], [45, 92], 21, 0.66);
  curtain(dr, rnd, [71, 92], [88, 88.6], 21, 0.42);
  curtain(dr, rnd, [52, 92], [66, 92], 27, 0.56);
  gate(dr, 58.8, 91);
  for (const tower of [west, east]) {
    drum(dr, tower);
    masonry(dr, rnd, tower, 9);
    battlements(dr, tower);
  }
  for (const tower of [gateWest, gateEast]) {
    drum(dr, tower);
    masonry(dr, rnd, tower, 6);
    battlements(dr, tower, { deep: 4, merlon: 3, step: 25 });
  }
  paint(dr, WINDOWS.map(([tower, deg, t, w, h]) => opening(tower, deg, t, w, h)).join(''), '#33241a');
  paint(dr, lamps(0.68), '#eda43c');
  dr.add('</g>');

  crag(dr, rnd);
  stair(dr);
  for (const [x, y, h] of [[16, 103.4, 16], [23, 105, 11.6], [104.2, 103.4, 17], [97.4, 105, 12.4]] as const) cypress(dr, rnd, [x, y], h);
  for (const [x, y, r] of [[30, 104.4, 3.2], [36.4, 105.6, 2.5], [83.6, 105.8, 2.7], [89.8, 104.6, 3.3], [10.6, 101.4, 2.4], [109.4, 101.2, 2.2]] as const) bush(dr, rnd, x, y, r);

  // what lives in it (gift-loop-homes.ts): the pennant flying from the keep, light breathing in the windows and the gate,
  // and two swifts wheeling round the keep; a layer on the castle opens its frame for itself
  const castle = (draw: () => void): void => {
    dr.add(`<g transform="${FRAME}">`);
    draw();
    dr.add('</g>');
  };
  const [mx, my] = MAST;
  layer(dr, 'pennant', () => castle(() => {
    // the cloth in one long wave, its two folds in shade, cut to a swallow's tail
    const wave = (u: number): number => 1.15 * Math.sin(u * 6.6 + 0.3) * Math.min(1, u * 3);
    const edge = (from: number, to: number, down: number): Pt[] =>
      Array.from({ length: 11 }, (_, i): Pt => { const u = from + ((to - from) * i) / 10; return [mx - 0.2 + u * 15, my + wave(u) + down * (6.4 - u * 1.2)]; });
    const cloth = polygon([...edge(0, 1, 0), [mx + 12, my + wave(0.8) + 2.8], ...edge(1, 0, 1)]);
    paint(dr, cloth, '#c8362c');
    within(dr, cloth, () => {
      paint(dr, polygon([...edge(0.3, 0.62, 0), ...edge(0.56, 0.24, 1)]), '#a3271f', 0.8);
      paint(dr, polygon([...edge(0, 0.24, 0), ...edge(0.18, 0, 1)]), '#e05a4c', 0.75);
    });
  }));
  layer(dr, 'lamps', () => castle(() => {
    paint(dr, lamps(0.6), '#ffe1a0');
    paint(dr, ellipse(58.8, 84.4, 2, 5), '#fff0c4');
  }));
  layer(dr, 'swift', () => paint(dr, brush([[27, 14.4], [29.6, 12.8], [30.8, 14], [32, 12.8], [34.6, 14.4]], 0.8, rnd, { start: 0.2, end: 0.2, peak: 0.5 }), '#6b5f66'));
  layer(dr, 'swiftNext', () => paint(dr, brush([[86, 25], [88.2, 23.6], [89.2, 24.6], [90.2, 23.6], [92.4, 25]], 0.7, rnd, { start: 0.2, end: 0.2, peak: 0.5 }), '#6b5f66'));
}
