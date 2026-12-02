/**
 * The giver's seal on a profile: six levels of Kurdish hospitality, earned by giving to more and more people. Each is a
 * round seal painted flat in the gifts' hand (gift-paint.ts), a deep enamel field with the welcome it stands for: the
 * first glass of tea, bread and salt, the pomegranate split to share, the samovar, the lantern lit for a guest on the
 * road, and a house with its door open at night. The setting grows richer with the level, from a plain clay ring to
 * gold with a crimson band, pearls, wheat and a ribbon; the sixth is the rare one. Below `GIVER_SEAL_FINE` pixels the
 * small things go so the welcome keeps its shape. The level comes from the server's count of people given to.
 */
import { band, brush, ellipse, outline, paint, polygon, roundish, scaleAbout, side, touch, tremble, within, type Rnd, type Tone } from './gift-paint.js';
import { Drawing, checkSize, prefixFor, seeded, type Pt } from './svg.js';

export const GIVER_SEAL_LEVELS = [1, 2, 3, 4, 5, 6] as const;
export type GiverSealLevel = (typeof GIVER_SEAL_LEVELS)[number];

export function isGiverSealLevel(level: number): level is GiverSealLevel {
  return (GIVER_SEAL_LEVELS as readonly number[]).includes(level);
}

/**
 * Each level's Kurmancî name, shown as written in every app with its meaning underneath in the reader's language, as a
 * gift's is; and what its picture shows.
 */
export const GIVER_SEALS: Readonly<Record<GiverSealLevel, { name: string; label: string }>> = {
  1: { name: 'Çay', label: 'A glass of tea offered' },
  2: { name: 'Nan û xwê', label: 'Bread and salt shared' },
  3: { name: 'Hinar', label: 'A pomegranate split to share' },
  4: { name: 'Semawer', label: 'The samovar, tea for the whole house' },
  5: { name: 'Çira', label: 'A lantern lit for a guest still on the road' },
  6: { name: 'Ser çavan', label: 'A house with its door open at night: you are most welcome' },
};

/** Below this many pixels the steam, the seeds, the stars and the small beads go. */
export const GIVER_SEAL_FINE = 40;

// ─────────────────────────────────────────────────────────────── the settings

interface Metal {
  base: string;
  light: string;
  shade: string;
  deep: string;
}
const CLAY: Metal = { base: '#c07246', light: '#e39a6c', shade: '#8a4326', deep: '#58260f' };
const COPPER: Metal = { base: '#d8794e', light: '#f6ad86', shade: '#a2462b', deep: '#5a1d16' };
const SILVER: Metal = { base: '#b9c6d8', light: '#eef3fa', shade: '#7d8eab', deep: '#38425e' };
const GOLD: Metal = { base: '#f0b331', light: '#ffe08a', shade: '#c98512', deep: '#6b3d04' };
const CRIMSON: Tone = { base: '#a3202f', light: '#d14a55', shade: '#6a1020' };
const TURQUOISE: Tone = { base: '#22a99c', light: '#7fe0d3', shade: '#126b63' };
const PEARL: Tone = { base: '#f5ecd9', light: '#ffffff', shade: '#bfae8c' };

interface Setting {
  /** the seal's radius, growing with the level */
  r: number;
  metal: Metal;
  /** the enamel the welcome is painted on */
  field: string;
  /** how the rim is worked: plain, scalloped, beaded, a woven band, a turquoise band, a crimson band with pearls */
  rim: 'plain' | 'scallop' | 'beads' | 'kilim' | 'enamel' | 'grand';
  ribbon: boolean;
  wheat: boolean;
  /** how far the welcome reaches from the middle in its own units, so each fills its field alike */
  reach: number;
}

const SETTINGS: Readonly<Record<GiverSealLevel, Setting>> = {
  1: { r: 38, metal: CLAY, field: '#1d5560', rim: 'plain', ribbon: false, wheat: false, reach: 24 },
  2: { r: 40, metal: COPPER, field: '#2b3a7a', rim: 'scallop', ribbon: false, wheat: false, reach: 24 },
  3: { r: 42, metal: SILVER, field: '#1f5a3a', rim: 'beads', ribbon: false, wheat: false, reach: 25 },
  4: { r: 43, metal: GOLD, field: '#5a1f2c', rim: 'kilim', ribbon: false, wheat: false, reach: 21 },
  5: { r: 44, metal: GOLD, field: '#1c2f63', rim: 'enamel', ribbon: true, wheat: false, reach: 25 },
  6: { r: 44, metal: GOLD, field: '#0f1d33', rim: 'grand', ribbon: true, wheat: true, reach: 27 },
};

/** Where every seal is centred: a little above the middle, leaving room under it for a ribbon. */
const CX = 60;
const CY = 57;

const circle = (r: number, rnd: Rnd, tremor = 0.12, count = 64): Pt[] => roundish(CX, CY, r, r, rnd, { wobble: 0.004, tremor, count });
const rad = (deg: number): number => (deg * Math.PI) / 180;

/** A flat disc of metal with its one shade and one light. */
function metalDisc(dr: Drawing, pts: readonly Pt[], m: Metal, r: number): void {
  paint(dr, outline(pts.map(([x, y]): Pt => [x + r * 0.02, y + r * 0.045])), m.deep);
  paint(dr, outline(pts), m.base);
  side(dr, pts, -r * 0.045, -r * 0.045, m.shade);
  side(dr, pts, r * 0.03, r * 0.03, m.light, { grow: 0.995 });
}

/** A scalloped edge: `n` soft lobes round a circle of radius `r`. */
function scallops(r: number, n: number, depth: number, count = 120): Pt[] {
  return Array.from({ length: count }, (_, i): Pt => {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    const rr = r * (1 + depth * Math.abs(Math.cos((n / 2) * (a + Math.PI / 2))) - depth * 0.5);
    return [CX + Math.cos(a) * rr, CY + Math.sin(a) * rr];
  });
}

/** A ring of beads at radius `at`, each lit on its upper left. */
function beads(dr: Drawing, at: number, n: number, size: number, tone: Tone): void {
  let shade = '';
  let face = '';
  let light = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const [x, y] = [CX + Math.cos(a) * at, CY + Math.sin(a) * at];
    shade += ellipse(x + size * 0.18, y + size * 0.26, size, size);
    face += ellipse(x, y, size, size);
    light += ellipse(x - size * 0.34, y - size * 0.36, size * 0.36, size * 0.32);
  }
  paint(dr, shade, tone.shade);
  paint(dr, face, tone.base);
  paint(dr, light, tone.light);
}

/** A band of small lozenges round the seal at radius `at`, as a woven border runs. */
function lozengeRing(dr: Drawing, at: number, n: number, size: number, colour: string): void {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    const [vx, vy] = [-uy, ux];
    const [x, y] = [CX + ux * at, CY + uy * at];
    d += polygon([[x + ux * size, y + uy * size], [x + vx * size * 0.75, y + vy * size * 0.75], [x - ux * size, y - uy * size], [x - vx * size * 0.75, y - vy * size * 0.75]]);
  }
  paint(dr, d, colour);
}

/** The ribbon under the seal: a crimson banner, its ends folded back behind into swallow tails. */
function ribbon(dr: Drawing, rnd: Rnd, y: number, half: number): void {
  for (const s of [-1, 1]) {
    const tail = tremble([[CX + s * (half - 14), y - 1], [CX + s * (half + 6), y + 1], [CX + s * (half + 1), y + 6.5], [CX + s * (half + 7), y + 12.5], [CX + s * (half - 12), y + 10]], rnd, 0.15);
    paint(dr, polygon(tail), CRIMSON.shade);
    paint(dr, polygon([[CX + s * (half - 12), y + 10], [CX + s * (half - 6), y + 6], [CX + s * (half - 14), y + 4]]), '#3e0912');
  }
  const top: Pt[] = [];
  const bottom: Pt[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const x = CX - half + 2 * half * t;
    const sag = 5.5 * Math.sin(Math.PI * t);
    top.push([x, y - 4 + sag]);
    bottom.push([x, y + 5 + sag]);
  }
  const front = tremble([...top, ...bottom.reverse()], rnd, 0.12);
  paint(dr, outline(front), CRIMSON.base);
  side(dr, front, 0, -1.4, CRIMSON.shade);
  within(dr, outline(front), () => {
    paint(dr, brush(top.map(([x, yy]): Pt => [x, yy + 1.6]).slice(1, -1), 0.9, rnd, { start: 0.5, end: 0.5, peak: 0.5, count: 20 }), CRIMSON.light, 0.9);
    // a row of gold lozenges woven along it
    let d = '';
    for (let i = 1; i < 8; i++) {
      const t = i / 8;
      const x = CX - half + 2 * half * t;
      const yy = y + 0.6 + 5.5 * Math.sin(Math.PI * t);
      d += polygon([[x - 2, yy], [x, yy - 1.5], [x + 2, yy], [x, yy + 1.5]]);
    }
    paint(dr, d, GOLD.light, 0.9);
  });
}

/** A sprig of wheat curving up one side of the seal from under the ribbon, its grains in pairs, smaller toward the ear. */
function wheat(dr: Drawing, rnd: Rnd, toward: 1 | -1, r: number): void {
  const flip = ([x, y]: Pt): Pt => [toward === 1 ? x : 2 * CX - x, y];
  const flipDeg = (deg: number): number => (toward === 1 ? deg : 180 - deg);
  const rr = r + 6.2;
  const on = (deg: number): Pt => [CX + Math.cos(rad(deg)) * rr, CY + Math.sin(rad(deg)) * rr];
  paint(dr, brush([96, 70, 40, 10, -22, -44].map(on).map(flip), 1.3, rnd, { start: 1, end: 0.4, peak: 0.2, count: 20 }), GOLD.shade);
  let grains = '';
  let lit = '';
  for (let i = 0; i < 9; i++) {
    const deg = 76 - i * 14;
    const p = on(deg);
    // up the stem: the way it curls, from the ribbon toward the top
    const up = (Math.atan2(-Math.cos(rad(deg)), Math.sin(rad(deg))) * 180) / Math.PI;
    const len = 7.2 - i * 0.3;
    for (const lean of [-30, 30]) {
      const a = up + lean;
      const [x, y] = flip([p[0] + Math.cos(rad(a)) * len * 0.5, p[1] + Math.sin(rad(a)) * len * 0.5]);
      grains += touch(x, y, len, 1.9, flipDeg(a));
      lit += touch(x - 0.3, y - 0.4, len * 0.55, 0.6, flipDeg(a));
    }
  }
  const end = on(-48);
  const [ex, ey] = flip([end[0] + Math.cos(rad(-138)) * 3, end[1] + Math.sin(rad(-138)) * 3]);
  grains += touch(ex, ey, 7, 2, flipDeg(-138));
  paint(dr, grains, GOLD.base);
  paint(dr, lit, GOLD.light, 0.9);
}

/** A few four-pointed stars on the night's enamel. */
function stars(dr: Drawing, at: (x: number, y: number) => Pt, k: number, spots: ReadonlyArray<readonly [number, number, number]>): void {
  let d = '';
  for (const [x, y, s] of spots) d += touch(...at(x, y), s * 2.4 * k, s * 0.42 * k, 0) + touch(...at(x, y), s * 2.4 * k, s * 0.42 * k, 90);
  paint(dr, d, '#fff1c8', 0.9);
}

// ─────────────────────────────────────────────────────────────── the welcomes

/** A wisp of steam rising from (x, y). */
function steam(dr: Drawing, rnd: Rnd, x: number, y: number, k: number, lean = 1): void {
  paint(dr, brush([[x, y], [x - 1.6 * k * lean, y - 4 * k], [x + 1.2 * k * lean, y - 8 * k], [x - 0.6 * k * lean, y - 12 * k]], 1.6 * k, rnd, { start: 0.3, end: 0.05, peak: 0.4, count: 14 }), '#f7efe2', 0.85);
}

/** The first glass: a tulip glass of red tea on its saucer, steam over it. */
function tea(dr: Drawing, rnd: Rnd, k: number, fine: boolean): void {
  const at = (x: number, y: number): Pt => [CX + x * k, CY + y * k];
  const saucer = roundish(...at(0, 15), 17 * k, 4.4 * k, rnd, { wobble: 0.01, tremor: 0.1 });
  paint(dr, outline(saucer.map(([x, y]): Pt => [x, y + 1.6 * k])), '#c9b48f');
  paint(dr, outline(saucer), '#f6ecda');
  side(dr, saucer, 0, -0.8 * k, '#d9c6a4');
  band(dr, saucer, scaleAbout(saucer, ...at(0, 15), 0.92, 0.84), '#d7a54a');
  // the glass: wide at the lip, drawn in to a waist, a belly low down, a small foot
  const rows: Array<[number, number]> = [[-17, 8.6], [-12, 7.4], [-6, 5.6], [0, 6.2], [6, 7.8], [10, 7.2], [13.4, 5]];
  const glass: Pt[] = [...rows.map(([y, w]) => at(-w, y)), ...rows.slice().reverse().map(([y, w]) => at(w, y))];
  const teaRows = rows.filter(([y]) => y >= -11);
  const liquid: Pt[] = [at(-7.2, -11), ...teaRows.slice(1).map(([y, w]) => at(-(w - 0.8), y)), ...teaRows.slice(1).reverse().map(([y, w]) => at(w - 0.8, y)), at(7.2, -11)];
  paint(dr, outline(glass), '#ffffff', 0.22);
  paint(dr, outline(liquid), '#a9301b');
  within(dr, outline(liquid), () => {
    paint(dr, outline(roundish(...at(0.6, 4.5), 5.6 * k, 5 * k, rnd)), '#d9662a');
    paint(dr, brush([at(-5, -8), at(-5.6, 0), at(-4.6, 9)], 1.6 * k, rnd), '#e98a3e', 0.8);
  });
  paint(dr, ellipse(...at(0, -11), 7.2 * k, 1.3 * k), '#e7843a');
  paint(dr, `${ellipse(...at(0, -17), 8.6 * k, 1.6 * k)}${ellipse(...at(0, -17), 7.8 * k, 1.1 * k)}`, '#ffffff', 0.7);
  paint(dr, brush([at(-6.6, -15), at(-5, -8), at(-6.4, -1)], 1.1 * k, rnd), '#ffffff', 0.7);
  if (fine) {
    steam(dr, rnd, ...at(-2, -20.6), k);
    steam(dr, rnd, ...at(3, -20), k * 0.8, -1);
  }
}

/** Bread and salt: a round loaf baked thin, its crust spotted from the oven, and a small turquoise bowl of salt. */
function breadAndSalt(dr: Drawing, rnd: Rnd, k: number, fine: boolean): void {
  const at = (x: number, y: number): Pt => [CX + x * k, CY + y * k];
  const loaf = roundish(...at(-3, -1), 21 * k, 14 * k, rnd, { wobble: 0.03, tremor: 0.2 });
  paint(dr, outline(loaf.map(([x, y]): Pt => [x + 0.4 * k, y + 1.6 * k])), '#8c5222');
  paint(dr, outline(loaf), '#dca15a');
  side(dr, loaf, -1.2 * k, -1.4 * k, '#b4762f');
  side(dr, loaf, 1 * k, 1.2 * k, '#f3c983');
  within(dr, outline(loaf), () => {
    // the rim stands up from the docked middle, and the oven browned it in spots
    const middle = roundish(...at(-3, -1), 15.4 * k, 9.6 * k, rnd, { wobble: 0.03 });
    paint(dr, outline(middle), '#cf9650');
    side(dr, middle, 0.8, 1, '#ad7231');
    if (fine) {
      let dots = '';
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        for (const rr of [0.42, 0.78]) dots += ellipse(...at(-3 + Math.cos(a) * 13.6 * rr, -1 + Math.sin(a) * 8.6 * rr), 0.55 * k, 0.5 * k);
      }
      paint(dr, dots, '#7e4719', 0.75);
    }
    let spots = '';
    for (let i = 0; i < 9; i++) {
      const a = rnd() * Math.PI * 2;
      const rr = 0.8 + rnd() * 0.18;
      spots += outline(roundish(...at(-3 + Math.cos(a) * 19 * rr, -1 + Math.sin(a) * 12.4 * rr), (1.2 + rnd()) * k, (0.8 + rnd() * 0.6) * k, rnd, { count: 10 }));
    }
    paint(dr, spots, '#9a5a24', 0.7);
  });
  // the salt bowl, in front and to the right
  const bowl: Pt[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    bowl.push(at(7 + 13 * t, 11.6 + 7 * Math.sin(Math.PI * t)));
  }
  const bowlPts = tremble([...bowl, at(20.4, 11), at(6.6, 11)], rnd, 0.1);
  paint(dr, outline(bowlPts), TURQUOISE.base);
  side(dr, bowlPts, -0.9, -0.9, TURQUOISE.shade);
  paint(dr, ellipse(...at(13.5, 11.6), 6.9 * k, 2 * k), TURQUOISE.light);
  const salt = roundish(...at(13.5, 10.6), 5.6 * k, 2.8 * k, rnd, { count: 14 });
  paint(dr, outline(salt), '#fbf8f2');
  side(dr, salt, 0.6, 0.8, '#d8d2c6');
}

/** The pomegranate, its crown on top, split open at the front to show its seeds, with a leaf. */
function pomegranate(dr: Drawing, rnd: Rnd, k: number, fine: boolean): void {
  const at = (x: number, y: number): Pt => [CX + x * k, CY + y * k];
  const leafPts = tremble([at(-6, -14), at(-14, -21), at(-22, -20), at(-15, -15)], rnd, 0.1);
  paint(dr, outline(leafPts), '#5e9b48');
  side(dr, leafPts, 0.6, 0.6, '#8cc46a');
  const fruit = roundish(...at(0, 3), 17.5 * k, 16.5 * k, rnd, { wobble: 0.03, tremor: 0.15 });
  paint(dr, outline(fruit), '#c4283a');
  side(dr, fruit, -2.2 * k, -2.2 * k, '#7c1222');
  side(dr, fruit, 1.6 * k, 1.6 * k, '#ea5b6c', { grow: 0.99 });
  // the calyx: a short neck and its points
  const calyx = tremble([at(-4.2, -12), at(-5.6, -18), at(-2.6, -15.4), at(0, -19.6), at(2.6, -15.4), at(5.6, -18), at(4.2, -12)], rnd, 0.1);
  paint(dr, polygon(calyx), '#9c1c2e');
  paint(dr, polygon([at(-1.6, -15), at(0, -18.4), at(1.4, -15)]), '#c4283a');
  // the split: the skin opened in a lens on its front, the pale pith and the seeds packed in it
  const split = tremble([at(-1, -4), at(8, -6), at(14, 2), at(11, 11), at(2, 13), at(-3, 5)], rnd, 0.15);
  paint(dr, outline(split), '#f4d9bc');
  within(dr, outline(split), () => {
    paint(dr, outline(split.map(([x, y]): Pt => [x - 0.8 * k, y - 0.9 * k])), '#e9c4a0');
    let seeds = '';
    let glints = '';
    const spots: Pt[] = [[2, -1], [6, -2.6], [10, 0], [3, 4], [7, 3.4], [11, 5.4], [4.2, 8.8], [8, 8.4], [0.6, 2]];
    for (const [x, y] of spots) {
      seeds += ellipse(...at(x, y), 1.7 * k, 1.45 * k);
      if (fine) glints += ellipse(...at(x - 0.5, y - 0.5), 0.45 * k, 0.4 * k);
    }
    paint(dr, seeds, '#d81f3e');
    paint(dr, glints, '#ffd2d8');
  });
  if (fine) paint(dr, brush([at(-11, -6), at(-12, 2), at(-9, 9)], 1.2 * k, rnd), '#f17a88', 0.8);
}

/** The samovar: a gold urn on its foot, two handles, a tap, and the teapot keeping warm on its crown, steaming. */
function samovar(dr: Drawing, rnd: Rnd, k: number, fine: boolean): void {
  const at = (x: number, y: number): Pt => [CX + x * k, CY + y * k];
  const g = GOLD;
  for (const s of [-1, 1]) paint(dr, brush([at(s * 9.4, -5), at(s * 13.6, -4.6), at(s * 14, 0.6), at(s * 10.4, 3)], 1.5 * k, rnd, { start: 1, end: 1, peak: 0.5 }), g.shade);
  const body = tremble([at(-8, -8), at(8, -8), at(10.4, 0), at(9.6, 8), at(5.4, 12), at(-5.4, 12), at(-9.6, 8), at(-10.4, 0)], rnd, 0.1);
  paint(dr, outline(body), g.base);
  side(dr, body, -1.6 * k, -1.2 * k, g.shade);
  side(dr, body, 1.2 * k, 0.8 * k, g.light, { grow: 0.98 });
  within(dr, outline(body), () => {
    paint(dr, brush([at(-10, -1), at(0, 0), at(10, -1)], 0.7 * k, rnd, { start: 1, end: 1, peak: 0.5 }), g.deep, 0.45);
    paint(dr, brush([at(-9.6, 6), at(0, 7.2), at(9.6, 6)], 0.6 * k, rnd, { start: 1, end: 1, peak: 0.5 }), g.deep, 0.45);
  });
  const foot = tremble([at(-3.4, 12), at(3.4, 12), at(4.6, 15), at(7.6, 17), at(-7.6, 17), at(-4.6, 15)], rnd, 0.1);
  paint(dr, outline(foot), g.shade);
  side(dr, foot, 0.6, 0.6, g.base);
  paint(dr, brush([at(9.6, 3.4), at(13.4, 4), at(14, 6.6)], 1.2 * k, rnd, { start: 1, end: 0.8, peak: 0.4 }), g.shade);
  // the crown it is lidded with, and the teapot on it
  paint(dr, outline(tremble([at(-4.6, -8), at(4.6, -8), at(3.6, -10.6), at(-3.6, -10.6)], rnd, 0.08)), g.shade);
  const pot = roundish(...at(0, -14), 5.4 * k, 3.6 * k, rnd, { wobble: 0.02 });
  paint(dr, brush([at(4.8, -14), at(7.6, -16), at(8.6, -18.2)], 1.2 * k, rnd, { start: 1, end: 0.6 }), '#efe2c8');
  paint(dr, outline(pot), '#f4eadb');
  side(dr, pot, -0.8, -0.8, '#cfbf9f');
  paint(dr, `${ellipse(...at(-1.8, -14.4), 0.9 * k, 0.8 * k)}${ellipse(...at(1.6, -13.2), 0.9 * k, 0.8 * k)}`, '#c4283a');
  paint(dr, ellipse(...at(0, -17.8), 1.2 * k, 0.8 * k), g.shade);
  if (fine) steam(dr, rnd, ...at(9, -19), k * 0.7);
}

/** The lantern lit for a guest still on the road: brass over warm glass, the flame inside, hung from its hook. */
function lantern(dr: Drawing, rnd: Rnd, k: number, fine: boolean): void {
  const at = (x: number, y: number): Pt => [CX + x * k, CY + y * k];
  const g = GOLD;
  // its light on the enamel round it
  for (const [rx, alpha] of [[23, 0.1], [17, 0.14]] as const) {
    paint(dr, outline(roundish(...at(0, -1), rx * k, rx * 1.05 * k, rnd, { wobble: 0.02, count: 40 })), '#ffcf6a', alpha);
  }
  if (fine) stars(dr, at, k, [[-17, -16, 1.2], [16, -19, 1], [19, 4, 0.9], [-19, 8, 1]]);
  paint(dr, brush([at(0, -26), at(0, -18.5)], 0.9 * k, rnd, { start: 1, end: 1 }), g.shade);
  paint(dr, `${ellipse(...at(0, -19.6), 2.2 * k, 2 * k)}${ellipse(...at(0, -19.6), 1.1 * k, 1 * k)}`, g.shade);
  // the cap, the glass between its bars, and the foot
  const cap = tremble([at(-8.6, -11.6), at(-5.6, -15.4), at(-1.6, -17.6), at(1.6, -17.6), at(5.6, -15.4), at(8.6, -11.6)], rnd, 0.08);
  paint(dr, outline(cap), g.base);
  side(dr, cap, -0.8, -0.8, g.shade);
  side(dr, cap, 0.6, 0.6, g.light);
  const glass = polygon([at(-7.4, -11.4), at(7.4, -11.4), at(8.4, 9.6), at(-8.4, 9.6)]);
  paint(dr, glass, '#ffc95a');
  within(dr, glass, () => {
    paint(dr, ellipse(...at(0, 1), 6.4 * k, 9 * k), '#ffe39a');
    const flame = tremble([at(0, -6.4), at(2.4, -1), at(2.2, 2.4), at(0, 4), at(-2.2, 2.4), at(-2.4, -1)], rnd, 0.06);
    paint(dr, outline(flame), '#fff8e2');
    paint(dr, outline(scaleAbout(flame, CX, CY + 2 * k, 0.5)), '#ff9a3a');
    paint(dr, brush([at(-5.2, -9), at(-5.6, 0), at(-5.4, 8)], 1 * k, rnd), '#fff8e2', 0.6);
  });
  let bars = '';
  for (const x of [-7.6, -2.6, 2.6, 7.6]) bars += polygon([at(x - 0.6, -11.6), at(x + 0.6, -11.6), at(x * 1.13 + 0.6, 9.8), at(x * 1.13 - 0.6, 9.8)]);
  bars += polygon([at(-8.4, -12.4), at(8.4, -12.4), at(8.4, -10.6), at(-8.4, -10.6)]);
  paint(dr, bars, g.shade);
  const foot = tremble([at(-9.6, 9.2), at(9.6, 9.2), at(8.6, 12.6), at(4.4, 13.6), at(4.4, 15.6), at(-4.4, 15.6), at(-4.4, 13.6), at(-8.6, 12.6)], rnd, 0.08);
  paint(dr, outline(foot), g.base);
  side(dr, foot, -0.8, -0.8, g.shade);
  side(dr, foot, 0.5, 0.5, g.light);
}

/**
 * The house that keeps its door open: a village house of stone under its flat roof, the roof's beams showing, its door
 * open and its windows lit, a runner laid out over the step into the light, under the night's stars.
 */
function openHouse(dr: Drawing, rnd: Rnd, k: number, fine: boolean): void {
  const at = (x: number, y: number): Pt => [CX + x * k, CY + y * k];
  if (fine) stars(dr, at, k, [[-17, -19, 1.4], [14, -21, 1.1], [22, -13, 0.9], [-24, -9, 0.9], [-4, -24, 1]]);
  // the ground, and the light thrown out over it from the door
  paint(dr, polygon([at(-32, 17.6), at(32, 17.6), at(32, 32), at(-32, 32)]), '#0a1424');
  paint(dr, polygon([at(-4.6, 17.6), at(4.6, 17.6), at(15, 32), at(-15, 32)]), '#ffd57a', 0.3);
  const wall = tremble([at(-20, -7), at(20, -7), at(20, 17.6), at(-20, 17.6)], rnd, 0.12);
  paint(dr, polygon(wall), '#dcc5a0');
  side(dr, wall, 1.2, 0, '#efdcbb');
  side(dr, wall, -1.4, 0, '#a98c64');
  if (fine) {
    let joints = '';
    for (const [x, y, w] of [[-14, -2, 6], [-8, 4, 5], [12, 10, 6], [15, -1, 4], [-15, 12, 5]] as const) joints += touch(...at(x, y), w * k, 0.5 * k, 0);
    paint(dr, joints, '#b49a72', 0.8);
  }
  // the flat roof, its beam ends under the eave
  const roof = tremble([at(-23, -11.6), at(23, -11.6), at(22, -7), at(-22, -7)], rnd, 0.1);
  paint(dr, polygon(roof), '#8a5a34');
  side(dr, roof, 0, 0.8, '#ab7a4c');
  let beams = '';
  for (let x = -18; x <= 18; x += 6) beams += ellipse(...at(x, -5.6), 1.2 * k, 1.1 * k);
  paint(dr, beams, '#5e3a1e');
  // the windows, lit, in their wooden frames
  for (const x of [-13.4, 13.4]) {
    paint(dr, polygon([at(x - 3.6, -1.6), at(x + 3.6, -1.6), at(x + 3.6, 5.4), at(x - 3.6, 5.4)]), '#5e3a1e');
    paint(dr, polygon([at(x - 2.6, -0.6), at(x + 2.6, -0.6), at(x + 2.6, 4.4), at(x - 2.6, 4.4)]), '#ffcf6a');
    paint(dr, polygon([at(x - 0.3, -0.6), at(x + 0.3, -0.6), at(x + 0.3, 4.4), at(x - 0.3, 4.4)]), '#5e3a1e');
  }
  // the door open into the warm room: its leaf swung in on the left, the runner laid from the room over the step
  paint(dr, polygon([at(-6, -0.6), at(6, -0.6), at(6, 17.6), at(-6, 17.6)]), '#5e3a1e');
  const opening = polygon([at(-4.8, 0.6), at(4.8, 0.6), at(4.8, 17.6), at(-4.8, 17.6)]);
  paint(dr, opening, '#ffcf6a');
  within(dr, opening, () => {
    paint(dr, ellipse(...at(0.6, 6), 3.4 * k, 6 * k), '#ffe6a8');
    paint(dr, polygon([at(-4.8, 0.6), at(-2, 2.6), at(-2, 15.4), at(-4.8, 17.6)]), '#7a4a24');
  });
  paint(dr, polygon([at(-2.4, 12.6), at(2.4, 12.6), at(6.6, 26), at(-6.6, 26)]), CRIMSON.base);
  if (fine) {
    let d = '';
    for (const [y, w] of [[16, 1.5], [20, 2], [23.6, 2.4]] as const) d += polygon([at(-w, y), at(0, y - 1.1), at(w, y), at(0, y + 1.1)]);
    paint(dr, d, '#ffd57a');
  }
}

const WELCOMES: Readonly<Record<GiverSealLevel, (dr: Drawing, rnd: Rnd, k: number, fine: boolean) => void>> = {
  1: tea,
  2: breadAndSalt,
  3: pomegranate,
  4: samovar,
  5: lantern,
  6: openHouse,
};

// ─────────────────────────────────────────────────────────────── the seal

export interface GiverSealOptions {
  level: GiverSealLevel;
  size?: number;
  title?: string;
  idPrefix?: string;
}

/** A giver's seal at `level`, 1 to 6. */
export function giverSealSvg(opts: GiverSealOptions): string {
  const { level } = opts;
  if (!isGiverSealLevel(level)) throw new RangeError(`art: no giver seal at level ${String(level)}`);
  const size = checkSize(opts.size, 96);
  const fine = size >= GIVER_SEAL_FINE;
  const set = SETTINGS[level];
  const dr = new Drawing(prefixFor(opts.idPrefix, 'giver-seal', level, fine));
  const rnd = seeded(`giver-seal|${level}`);
  const m = set.metal;
  const r = set.r;

  if (set.wheat) {
    wheat(dr, rnd, -1, r);
    wheat(dr, rnd, 1, r);
  }
  // the disc: scalloped from the copper up, beaded and banded ones round
  const edge = set.rim === 'plain' ? circle(r, rnd) : set.rim === 'beads' || set.rim === 'kilim' ? circle(r, rnd, 0.1, 80) : scallops(r, set.rim === 'scallop' ? 18 : 24, 0.035);
  metalDisc(dr, edge, m, r);
  // the worked band between the edge and the field
  const fieldR = r * (set.rim === 'plain' ? 0.8 : set.rim === 'scallop' ? 0.79 : 0.74);
  const inner = circle(fieldR + r * 0.02, rnd, 0.06);
  if (set.rim === 'beads') beads(dr, (r + fieldR) / 2 + 0.4, fine ? 20 : 12, fine ? 1.7 : 2.4, { base: m.base, light: m.light, shade: m.shade });
  if (set.rim === 'kilim' || set.rim === 'enamel' || set.rim === 'grand') {
    const enamel = set.rim === 'kilim' ? '#8e1f2a' : set.rim === 'enamel' ? TURQUOISE.base : CRIMSON.base;
    const mid = (r * 0.93 + fieldR + r * 0.05) / 2;
    band(dr, circle(r * 0.93, rnd, 0.06), circle(fieldR + r * 0.05, rnd, 0.06), enamel);
    if (fine) {
      if (set.rim === 'enamel') beads(dr, mid, 16, 1.5, { base: GOLD.base, light: GOLD.light, shade: GOLD.shade });
      else lozengeRing(dr, mid, set.rim === 'grand' ? 20 : 16, 2.1, GOLD.light);
    }
  }
  // the field, set a step down into the metal
  band(dr, inner, circle(fieldR, rnd, 0.06), m.shade);
  const field = circle(fieldR, rnd, 0.06);
  paint(dr, outline(field), set.field);
  within(dr, outline(field), () => {
    WELCOMES[level](dr, rnd, fieldR / set.reach, fine);
    // the step's shadow along the field's upper left
    side(dr, field, fieldR * 0.05, fieldR * 0.05, '#000000', { opacity: 0.22 });
  });
  if (set.rim === 'grand') beads(dr, r * 1.005, fine ? 30 : 18, fine ? 1.5 : 2.2, PEARL);
  if (set.ribbon) ribbon(dr, rnd, CY + r * 0.86, r * 0.86);
  if (fine) {
    // one highlight on the metal: a brushed arc of light along its upper left
    const arc: Pt[] = [-150, -128, -106].map((deg): Pt => [CX + Math.cos(rad(deg)) * r * 0.9, CY + Math.sin(rad(deg)) * r * 0.9]);
    within(dr, outline(edge), () => paint(dr, brush(arc, r * 0.07, rnd, { start: 0.2, end: 0.1, peak: 0.5, count: 12 }), '#ffffff', 0.55));
  }
  return dr.svg(size, opts.title ?? `${GIVER_SEALS[level].name}: ${GIVER_SEALS[level].label}`);
}
