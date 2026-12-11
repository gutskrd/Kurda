// The finer grounds a thing stands on once raised to a new look: a crop's bed gains woven willow, then fieldstones, then
// walls of brick and at the top of limestone set with blue tiles; a tree, the hive or a bush gains a ring round its foot,
// from pebbles in mulch to an apron of glazed tiles; a flower's long grass gains an edging; a bench's paving grows finer.
import { rng, gouache, soft, dense, along, raisedBed, stroke } from './painter.js';
import { TILES, N, HH, grid, paintBed, paintMeadow, tileOutline, footShadow } from './ground.js';
import { piece, box, lip } from './tiles.js';
import { iso } from './iso.js';
import { PLANTER_HALF, POST_HALF } from './planter.js';
import { leaf, ramp } from './trees.js';

const INK = 'rgba(48, 30, 16, 0.75)';

function shape(g, pts) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

function inked(g, colour, width = 0.25) {
  g.fillStyle = colour;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.stroke();
}

/** A point of a square, a and b across it from its far corner, z up from the ground. */
const pointOf = (t) => (a, b, z = 0) => {
  const [x, y] = grid(t.u + a, t.v + b);
  return [x, y - z];
};

/** Places spaced along the four edges of a ring inset from a square's own, furthest back first. */
function edgeSpots(inset, step) {
  const lo = inset;
  const hi = 1 - inset;
  const out = [];
  const n = Math.max(2, Math.round((hi - lo) / step));
  for (let k = 0; k <= n; k++) {
    const f = lo + ((hi - lo) * k) / n;
    out.push([f, lo, 'back'], [lo, f, 'back'], [f, hi, 'front'], [hi, f, 'front']);
  }
  const seen = new Set();
  return out.filter(([a, b]) => {
    const key = `${a.toFixed(3)}:${b.toFixed(3)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((p, q) => p[0] + p[1] - (q[0] + q[1]));
}

/** The bed's rim, where an edging stands: just inside the raised bed's own edge, on its top. */
const RIM = 0.1;
const LIFT = 3;

/** The four sides of a ring set in from a square's edge, the far two first. */
const ringSides = (rim) => [[[rim, rim], [1 - rim, rim]], [[rim, rim], [rim, 1 - rim]], [[1 - rim, rim], [1 - rim, 1 - rim]], [[rim, 1 - rim], [1 - rim, 1 - rim]]];

/**
 * Woven willow: stakes with withies wound between them along runs of the square, round its rim unless runs are given;
 * `rim` and `base` set it on a bed or on the grass.
 */
function wattle(g, at, r, _t, rim = RIM, base = LIFT, tall = 1, runs = ringSides(rim)) {
  for (const [[a0, b0], [a1, b1]] of runs) {
    for (const [z, phase] of [[base + 0.7 * tall, 0], [base + 1.5 * tall, Math.PI], [base + 2.2 * tall, 0]]) {
      g.beginPath();
      for (let k = 0; k <= 24; k++) {
        const f = k / 24;
        const [x, y] = at(a0 + (a1 - a0) * f, b0 + (b1 - b0) * f, z + Math.sin(f * Math.PI * 8 + phase) * 0.18);
        if (k) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.strokeStyle = INK;
      g.lineWidth = 0.95;
      g.stroke();
      g.strokeStyle = r() < 0.5 ? '#b58a52' : '#a17844';
      g.lineWidth = 0.6;
      g.stroke();
    }
  }
  // stakes spaced evenly along each run, one at each end, the furthest back first
  const stakes = new Map();
  for (const [[a0, b0], [a1, b1]] of runs) {
    const n = Math.max(2, Math.round(Math.hypot(a1 - a0, b1 - b0) / 0.13));
    for (let k = 0; k <= n; k++) {
      const [a, b] = [a0 + ((a1 - a0) * k) / n, b0 + ((b1 - b0) * k) / n];
      stakes.set(`${a.toFixed(3)}:${b.toFixed(3)}`, [a, b]);
    }
  }
  for (const [a, b] of [...stakes.values()].sort((p, q) => p[0] + p[1] - (q[0] + q[1]))) {
    const [x0, y0] = at(a, b, base - 0.3);
    const [, y1] = at(a, b, base + 2.8 * tall);
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x0, y1);
    g.strokeStyle = INK;
    g.lineWidth = 0.75;
    g.lineCap = 'round';
    g.stroke();
    g.strokeStyle = '#7c5530';
    g.lineWidth = 0.45;
    g.stroke();
  }
}

/** Rounded fieldstones laid shoulder to shoulder round the rim, each its own grey; `rim` and `base` as for the willow. */
function fieldstones(g, at, r, _t, rim = RIM, base = LIFT) {
  const greys = ['#bdb6a4', '#a9a290', '#cbc4b2', '#9d9686', '#b4ae9c'];
  for (const [a, b] of edgeSpots(rim, 0.1)) {
    const [x, y] = at(a, b, base + 0.3);
    const [w, h] = [1.6 + r() * 0.5, 1.1 + r() * 0.35];
    g.beginPath();
    g.ellipse(x, y, w, h, (r() - 0.5) * 0.4, 0, Math.PI * 2);
    inked(g, greys[Math.floor(r() * greys.length)], 0.22);
    g.beginPath();
    g.ellipse(x - w * 0.3, y - h * 0.35, w * 0.45, h * 0.3, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255, 252, 240, 0.4)';
    g.fill();
  }
}

/**
 * A square's raised bed as paintBed lays it: its top's edge, and that edge split into the run round the front from the
 * right corner to the left and the run round the back, so walls can be built over the bed's own soil sides.
 */
function frontOf(t) {
  const top = tileOutline(t.u, t.v, 2.4, 800 + t.u * 7 + t.v);
  const c = along(top, 4);
  const m = c.length;
  let [iL, iR] = [0, 0];
  c.forEach(([x], i) => {
    if (x < c[iL][0]) iL = i;
    if (x > c[iR][0]) iR = i;
  });
  const walk = (from, to) => {
    const out = [];
    for (let i = from; ; i = (i + 1) % m) {
      out.push(c[i]);
      if (i === to) break;
    }
    return out;
  };
  return { run: walk(iR, iL), back: walk(iL, iR) };
}

/** How far a wall stands above the soil it holds. */
const PARAPET = 1.4;

/** The run's points a height up, or down when the height is negative, in units of the bed's lift. */
const down = (run, f) => run.map(([x, y]) => [x, y + LIFT * f]);

/**
 * Builds the bed's walls in a material over its soil sides, standing a little above the soil: the inside of the back
 * walls, then the near faces lit toward the left and coursed, then a cap round the whole top.
 */
function walls(g, t, { lit, shade, inside, joint, courses, cap, capWidth }, r) {
  const { run, back } = frontOf(t);
  const up = -PARAPET / LIFT;
  shape(g, [...back, ...down(back, up).reverse()]);
  g.fillStyle = inside;
  g.fill();
  const middle = run.reduce((k, p, i) => (p[1] > run[k][1] ? i : k), 0);
  for (const [part, colour] of [[run.slice(0, middle + 1), shade], [run.slice(middle), lit]]) {
    shape(g, [...down(part, up), ...down(part, 1).reverse()]);
    g.fillStyle = colour;
    g.fill();
  }
  g.strokeStyle = joint;
  g.lineWidth = 0.22;
  const rows = courses.map((f) => up + (1 - up) * f);
  rows.forEach((f, row) => {
    const line = down(run, f);
    g.beginPath();
    line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    // upright joints between the stones or bricks of the course below, staggered row by row
    const below = rows[row + 1] ?? 1;
    const step = 2.2 + r() * 0.3;
    let walked = row % 2 ? step / 2 : 0;
    for (let i = 1; i < line.length; i++) {
      walked += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      if (walked < step) continue;
      walked = 0;
      g.beginPath();
      g.moveTo(line[i][0], line[i][1]);
      g.lineTo(line[i][0], line[i][1] + LIFT * (below - f));
      g.stroke();
    }
  });
  shape(g, [...down(run, up), ...down(run, 1).reverse()]);
  g.strokeStyle = INK;
  g.lineWidth = 0.25;
  g.stroke();
  // the cap along the walls' whole top
  g.beginPath();
  [...down(run, up), ...down(back, up)].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.strokeStyle = INK;
  g.lineWidth = capWidth + 0.5;
  g.stroke();
  g.strokeStyle = cap;
  g.lineWidth = capWidth;
  g.stroke();
  return { run, up };
}

/** A bed walled in red brick, mortar between the courses, a brick cap round its top. */
function bricks(g, _at, r, t) {
  walls(g, t, { lit: '#b9573b', shade: '#8f3f29', inside: '#6f2f1e', joint: 'rgba(236, 214, 186, 0.75)', courses: [0.25, 0.5, 0.75], cap: '#c86a4b', capWidth: 1.2 }, r);
}

/** A bed walled in dressed limestone, a band of blue glazed tiles let into its face. */
function kerb(g, _at, r, t) {
  const { run, up } = walls(g, t, { lit: '#e6ddc6', shade: '#c2b79c', inside: '#a89d82', joint: 'rgba(120, 108, 84, 0.5)', courses: [0.3, 0.7], cap: '#f1eadb', capWidth: 1.5 }, r);
  const [hi, lo] = [down(run, up + (1 - up) * 0.38), down(run, up + (1 - up) * 0.62)];
  let walked = 0;
  let k = 0;
  for (let i = 1; i < hi.length; i++) {
    walked += Math.hypot(hi[i][0] - hi[i - 1][0], hi[i][1] - hi[i - 1][1]);
    if (walked < 1.3) continue;
    walked = 0;
    const j = Math.max(0, i - 2);
    shape(g, [hi[j], hi[i], lo[i], lo[j]]);
    g.fillStyle = ['#2f6fae', '#3aa3a8', '#f2ede0'][k++ % 3];
    g.fill();
  }
}

const EDGINGS = [null, null, wattle, fieldstones, bricks, kerb];

/** A crop's bed at a level from 2: the plain bed, with that level's edging round its rim. */
export const paintBedAt = (level) => (ctx, u, v) => {
  paintBed(ctx, u, v);
  const t = TILES[v * N + u];
  EDGINGS[level](ctx, pointOf(t), rng(950 + level), t);
};

/** Points round a ring about a square's middle, r across in the square's own measure. */
function round(at, r, z = 0, count = 32) {
  const pts = [];
  for (let k = 0; k < count; k++) {
    const a = (k / count) * Math.PI * 2;
    pts.push(at(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, z));
  }
  return pts;
}

function mulch(g, at, r) {
  gouache(g, dense(round(at, 0.3), 4), { base: '#5a3a22', light: '#7a5434', lightAt: [0.35, 0.3], rim: '#3d2614', rimWidth: 1.2, rimSoft: 0.8, rimAlpha: 0.6 });
  for (let k = 0; k < 30; k++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.27;
    const [x, y] = at(0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d);
    soft(g, x, y, 0.5, 0.25, r() < 0.5 ? '#8a6040' : '#3a2412', 0.9, 0.05);
  }
}

/** Stones round a ring, `size` across, each its own grey, the ones behind first. */
function stonesRound(g, at, r, radius, count, size) {
  const greys = ['#d3ccb9', '#bfb8a5', '#c9c2ae', '#b2ab97'];
  const spots = [];
  for (let k = 0; k < count; k++) {
    const a = (k / count) * Math.PI * 2 + (r() - 0.5) * 0.1;
    spots.push(at(0.5 + Math.cos(a) * radius, 0.5 + Math.sin(a) * radius));
  }
  spots.sort((p, q) => p[1] - q[1]);
  for (const [x, y] of spots) {
    g.beginPath();
    g.ellipse(x, y + 0.3, size * 1.2, size * 0.62, 0, 0, Math.PI * 2);
    g.fillStyle = '#7d7664';
    g.fill();
    g.beginPath();
    g.ellipse(x, y, size * 1.2, size * 0.62, (r() - 0.5) * 0.3, 0, Math.PI * 2);
    inked(g, greys[Math.floor(r() * greys.length)], 0.18);
  }
}

/** Small marigolds and white chamomile in a ring outside the stones. */
function flowersRound(g, at, r) {
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 + r() * 0.2;
    const [x, y] = at(0.5 + Math.cos(a) * 0.43, 0.5 + Math.sin(a) * 0.43);
    for (let l = 0; l < 3; l++) soft(g, x + (l - 1) * 0.6, y + 0.3, 0.6, 0.3, '#3f7f2e', 0.9, 0.05);
    g.beginPath();
    g.arc(x, y - 0.7, 0.62, 0, Math.PI * 2);
    inked(g, k % 3 === 2 ? '#fbf6ea' : '#f0962a', 0.14);
    g.beginPath();
    g.arc(x, y - 0.7, 0.22, 0, Math.PI * 2);
    g.fillStyle = k % 3 === 2 ? '#f2c14e' : '#b5531a';
    g.fill();
  }
}

/** An apron of glazed tiles round the foot, cobalt, turquoise and white, inside a stone kerb. */
function tiles(g, at) {
  const count = 16;
  const [r0, r1] = [0.24, 0.42];
  const colours = ['#2f6fae', '#3aa3a8', '#f2ede0', '#3aa3a8'];
  for (let k = 0; k < count; k++) {
    const a0 = (k / count) * Math.PI * 2;
    const a1 = ((k + 1) / count) * Math.PI * 2;
    const p = (rad, a) => at(0.5 + Math.cos(a) * rad, 0.5 + Math.sin(a) * rad);
    shape(g, [p(r0, a0), p(r1, a0), p(r1, a1), p(r0, a1)]);
    inked(g, colours[k % colours.length], 0.16);
    const [x, y] = p((r0 + r1) / 2, (a0 + a1) / 2);
    g.beginPath();
    g.ellipse(x, y, 0.9, 0.45, 0, 0, Math.PI * 2);
    g.fillStyle = k % colours.length === 2 ? '#2f6fae' : 'rgba(255, 255, 255, 0.55)';
    g.fill();
  }
  g.beginPath();
  round(at, r1 + 0.02).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.strokeStyle = '#e8e0ca';
  g.lineWidth = 1.1;
  g.stroke();
  g.strokeStyle = INK;
  g.lineWidth = 0.2;
  g.stroke();
}

/** The ring round a tree's or the hive's foot at a level from 2. */
export const paintRingAt = (level) => (ctx, u, v) => {
  const t = TILES[v * N + u];
  const at = pointOf(t);
  const r = rng(970 + level);
  soft(ctx, t.x, t.y + HH * 0.1, 15, 7, '#1f4a1d', 0.15, 1.2);
  if (level === 5) {
    mulch(ctx, at, r);
    tiles(ctx, at);
    return;
  }
  mulch(ctx, at, r);
  if (level === 2) stonesRound(ctx, at, r, 0.32, 26, 0.6);
  else stonesRound(ctx, at, r, 0.34, 14, 1.1);
  if (level === 4) flowersRound(ctx, at, r);
};

/** White and grey pebbles laid along the meadow's edge. */
function pebbles(g, at, r) {
  const greys = ['#f1ece0', '#ddd6c6', '#c9c2b1', '#e8e2d2'];
  for (const [a, b] of edgeSpots(0.07, 0.065)) {
    const [x, y] = at(a + (r() - 0.5) * 0.02, b + (r() - 0.5) * 0.02, 0.2);
    const [w, h] = [0.75 + r() * 0.35, 0.45 + r() * 0.18];
    g.beginPath();
    g.ellipse(x, y + 0.25, w, h, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(60, 70, 40, 0.45)';
    g.fill();
    g.beginPath();
    g.ellipse(x, y, w, h, (r() - 0.5) * 0.4, 0, Math.PI * 2);
    inked(g, greys[Math.floor(r() * greys.length)], 0.15);
  }
}

/** A band of glazed tiles round the square's edge, cobalt, turquoise and white, with a cream kerb inside it. */
function tileBand(g, u, v, r, z = 0) {
  const [o, i] = [0.04, 0.15];
  const colours = ['#2f6fae', '#3aa3a8', '#f2ede0'];
  const cells = [];
  for (let k = 0; k < 7; k++) {
    const [a0, a1] = [o + ((1 - 2 * o) * k) / 7, o + ((1 - 2 * o) * (k + 1)) / 7];
    cells.push(box(a0, a1, o, i), box(o, i, a0, a1), box(a0, a1, 1 - i, 1 - o), box(1 - i, 1 - o, a0, a1));
  }
  const up = (pts) => pts.map(([x, y]) => [x, y - z]);
  cells.forEach((c, k) => {
    const pts = up(piece(u, v, c, 0.008, r, 0.004));
    lip(g, pts, '#5b6f86', 0.45);
    gouache(g, pts, { base: colours[k % 3], light: '#ffffff', lightAt: [0.3, 0.25], lightSize: 0.6, lightAlpha: 0.35, rim: '#1f3a58', rimWidth: 0.4, rimSoft: 0.2, rimAlpha: 0.4 });
  });
  const kerb = up([grid(u + i + 0.01, v + i + 0.01), grid(u + 1 - i - 0.01, v + i + 0.01), grid(u + 1 - i - 0.01, v + 1 - i - 0.01), grid(u + i + 0.01, v + 1 - i - 0.01)]);
  shape(g, kerb);
  g.strokeStyle = '#efe7d4';
  g.lineWidth = 0.9;
  g.stroke();
}

/** Poppies and cornflowers scattered thick through the meadow's grass. */
function wildflowers(g, at, r) {
  for (let k = 0; k < 22; k++) {
    const [x, y] = at(0.18 + r() * 0.64, 0.18 + r() * 0.64);
    if (Math.abs(x - at(0.5, 0.5)[0]) < 7 && Math.abs(y - at(0.5, 0.5)[1]) < 3.5) continue;
    soft(g, x, y - 1.8, 0.75, 0.6, k % 3 ? '#d8352a' : '#4f7fd8', 1, 0.03);
    soft(g, x, y - 1.8, 0.22, 0.2, '#2a1a14', 1, 0.02);
  }
}

/**
 * What of a flower's edging stands in front of its planter, painted over the planter in the flower's own picture: a low
 * willow along the planter's two near walls. Where the planter has corner posts it is woven in panels between them, set
 * in their line; without posts it turns the front corner. Behind the planter it would only show as stubs, so it is not
 * woven there.
 */
export const meadowFrontAt = (look, posts) => (ctx) => {
  if (look !== 3) return;
  const [side, near] = [0.5 - PLANTER_HALF + POST_HALF, 0.94];
  const end = posts ? 0.5 + PLANTER_HALF - POST_HALF : near;
  const runs = [[[near, side], [near, end]], [[side, near], [end, near]]];
  wattle(ctx, (a, b, z = 0) => iso(a - 0.5, b - 0.5, z), rng(1503), null, 1 - near, 0, 0.62, runs);
};

/** Long grass for a flower planter at a look from 2: pebbles along its edge, then willow, fieldstones, and a band of tiles. */
export const paintMeadowAt = (look) => (ctx, u, v) => {
  paintMeadow(ctx, u, v);
  const t = TILES[v * N + u];
  const at = pointOf(t);
  const r = rng(1500 + look);
  if (look === 2) pebbles(ctx, at, r);
  if (look === 4) {
    fieldstones(ctx, at, r, t, 0.07, -0.2);
    wildflowers(ctx, at, r);
  }
  if (look === 5) {
    tileBand(ctx, u, v, r, 0.3);
    wildflowers(ctx, at, r);
  }
};

/** Terracotta, brick, limestone and stone, each a raised platform's faces and joints. */
const PLATFORMS = {
  terracotta: {
    left: { base: '#b9653f', light: '#d07e56', lightAt: [0.2, 0.3], rim: '#6e321a', rimWidth: 0.8, rimSoft: 0.4, rimAlpha: 0.6 },
    right: { base: '#954a2b', light: '#a85837', lightAt: [0.2, 0.3], rim: '#58260f', rimWidth: 0.8, rimSoft: 0.4, rimAlpha: 0.6 },
    top: { base: '#e3d3b6', light: '#f5ead2', lightAt: [0.4, 0.3], rim: '#8c7656', rimWidth: 1.2, rimSoft: 0.6, rimAlpha: 0.5 },
  },
  limestone: {
    left: { base: '#cbc3ae', light: '#e2dbc6', lightAt: [0.2, 0.3], rim: '#6a6352', rimWidth: 0.8, rimSoft: 0.4, rimAlpha: 0.6, mottle: ['#d6cfbb', '#b4ac97'], mottleSize: 3, seed: 1611 },
    right: { base: '#a29a86', light: '#b3ab96', lightAt: [0.2, 0.3], rim: '#575142', rimWidth: 0.8, rimSoft: 0.4, rimAlpha: 0.6, mottle: ['#aea691', '#8f8874'], mottleSize: 3, seed: 1612 },
    top: { base: '#d9d0ba', light: '#f1ead8', lightAt: [0.4, 0.3], rim: '#857d68', rimWidth: 1.2, rimSoft: 0.6, rimAlpha: 0.5 },
  },
};

/** A raised platform over a square, as the bench's paving is laid, in one of the platforms' materials. */
function platform(ctx, u, v, material, seed) {
  const top = tileOutline(u, v, 2.4, seed);
  footShadow(ctx, top, 1.8, 0.34);
  raisedBed(ctx, top, 1.8, PLATFORMS[material]);
}

const TERRACOTTA = [
  { base: '#c8693f', light: '#e3946a', rim: '#7a3a20', mottle: ['#d27a4c', '#b55a33'] },
  { base: '#d27a4c', light: '#eba57a', rim: '#7e4024', mottle: ['#dc8a5c', '#bd6640'] },
  { base: '#bb5f38', light: '#d9855c', rim: '#6f321a', mottle: ['#c86c44', '#a8502c'] },
];
const LIMESTONE = [
  { base: '#ece4d0', light: '#fffbef', rim: '#8a826d', mottle: ['#f4eede', '#d2c9b3'] },
  { base: '#e4dcc6', light: '#faf4e4', rim: '#837b66', mottle: ['#eee7d6', '#cbc2ab'] },
];

/** Squares of a box laid as stones, each its own shade from a list, nudged by hand. */
function lay(ctx, u, v, cells, colours, r, depth = 0.6, lipColour = '#7f6a52') {
  cells.forEach((c, k) => {
    const pts = piece(u, v, c, 0.012, r);
    lip(ctx, pts, lipColour, depth);
    gouache(ctx, pts, { ...colours[(k + Math.floor(r() * 2)) % colours.length], lightAt: [0.3, 0.25], lightSize: 0.8, lightAlpha: 0.55, rimWidth: 0.7, rimSoft: 0.35, rimAlpha: 0.5, mottleSize: 2.2, seed: 1620 + k });
  });
}

/** A grid of square cells across a box of the square, n by n. */
function cellsOf(a0, a1, n) {
  const out = [];
  const step = (a1 - a0) / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out.push(box(a0 + i * step, a0 + (i + 1) * step, a0 + j * step, a0 + (j + 1) * step));
  return out;
}

/** Red bricks in a running bond along the square, inside a limestone border. */
function brickFloor(ctx, u, v, r) {
  const [o, i] = [0.1, 0.19];
  lay(ctx, u, v, [box(o, 1 - o, o, i), box(o, i, i, 1 - o), box(i, 1 - o, 1 - i, 1 - o), box(1 - i, 1 - o, i, 1 - i)], LIMESTONE, r, 0.5, '#8c846f');
  const reds = [
    { base: '#b5513a', light: '#d27358', rim: '#5e2416', mottle: ['#c15e45', '#9c4330'] },
    { base: '#a84a33', light: '#c76a50', rim: '#561f12', mottle: ['#b4553c', '#8e3c29'] },
    { base: '#bf5c41', light: '#db7e62', rim: '#62291a', mottle: ['#ca6a4e', '#a44c34'] },
  ];
  const rows = 6;
  const cells = [];
  for (let row = 0; row < rows; row++) {
    const [b0, b1] = [i + ((1 - 2 * i) * row) / rows, i + ((1 - 2 * i) * (row + 1)) / rows];
    const edges = [i];
    for (let a = i + (row % 2 ? 0.105 : 0.21); a < 1 - i - 0.05; a += 0.21) edges.push(a);
    edges.push(1 - i);
    for (let k = 1; k < edges.length; k++) cells.push(box(edges[k - 1], edges[k], b0, b1));
  }
  lay(ctx, u, v, cells, reds, r, 0.4, '#6a2c1c');
}

/** The geraniums' leaves, deep shade to sunlit, the same greens as the ivy on the well. */
const GERANIUM = ramp(['#16382a', '#21502f', '#326c37', '#4d8c42', '#7fb259', '#bcd98e']);

/**
 * A clay pot of red geraniums standing on the paving at a point of the square, painted plainly like the jug by the
 * well: a smooth pot lit from the left with a thin ink line, a fan of leaves, and a few round red flowers.
 */
function geraniums(ctx, u, v, a, b, r) {
  const [x, y] = grid(u + a, v + b);
  const [top, foot, high, band] = [2, 1.45, 3, 0.8];
  soft(ctx, x + 1.1, y + 0.1, 2.4, 0.8, '#3b2f1e', 0.35, 0.3);
  const clay = (x0, x1, lit, mid, dark) => {
    const grad = ctx.createLinearGradient(x0, 0, x1, 0);
    grad.addColorStop(0, lit);
    grad.addColorStop(0.4, mid);
    grad.addColorStop(1, dark);
    return grad;
  };
  ctx.beginPath();
  ctx.moveTo(x - top, y - high);
  ctx.lineTo(x - foot, y - 0.2);
  ctx.quadraticCurveTo(x, y + 0.55, x + foot, y - 0.2);
  ctx.lineTo(x + top, y - high);
  ctx.closePath();
  inked(ctx, clay(x - top, x + top, '#f0a46e', '#c8693c', '#7c3519'), 0.18);
  // the rolled rim
  const R = top + 0.25;
  ctx.beginPath();
  ctx.moveTo(x - R, y - high - band);
  ctx.lineTo(x - R, y - high);
  ctx.quadraticCurveTo(x, y - high + 0.5, x + R, y - high);
  ctx.lineTo(x + R, y - high - band);
  ctx.closePath();
  inked(ctx, clay(x - R, x + R, '#f6b88a', '#d47a4b', '#8a3f20'), 0.18);
  ctx.beginPath();
  ctx.ellipse(x, y - high - band, R, 0.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#5a2410';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.18;
  ctx.stroke();
  // leaves fanning up out of the pot
  const mouth = y - high - band;
  for (const [n, spread, len, lift] of [[7, 0.42, 1.9, 0.2], [6, 0.3, 1.6, -0.5]]) {
    for (let k = 0; k < n; k++) {
      const turn = -Math.PI / 2 + (k - (n - 1) / 2) * spread + (r() - 0.5) * 0.15;
      leaf(ctx, x + (k - (n - 1) / 2) * 0.32, mouth + lift, len + r() * 0.4, turn, 0.75, GERANIUM(0.35), GERANIUM(0.68));
    }
  }
  // and the flowers above them, small round heads
  for (const [hx, hy] of [[-1.1, -2.6], [1.2, -2.3], [0.1, -3.4], [-0.4, -1.9], [0.7, -3]]) {
    ctx.beginPath();
    ctx.arc(x + hx, mouth + hy, 0.62, 0, Math.PI * 2);
    ctx.fillStyle = '#d9473a';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.12;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + hx - 0.18, mouth + hy - 0.18, 0.24, 0, Math.PI * 2);
    ctx.fillStyle = '#f2806c';
    ctx.fill();
  }
}

/** An eight-pointed star of blue and turquoise glass set into the stone at the square's middle. */
function star(ctx, u, v) {
  const at = (a, rad) => grid(u + 0.5 + Math.cos(a) * rad, v + 0.5 + Math.sin(a) * rad);
  const pts = [];
  for (let k = 0; k < 16; k++) pts.push(at((k / 16) * Math.PI * 2, k % 2 ? 0.15 : 0.3));
  lip(ctx, pts, '#5b6f86', 0.4);
  gouache(ctx, pts, { base: '#2f6fae', light: '#5f9ad3', lightAt: [0.35, 0.3], lightSize: 0.7, rim: '#163a63', rimWidth: 0.6, rimSoft: 0.3, rimAlpha: 0.5 });
  const inner = [];
  for (let k = 0; k < 16; k++) inner.push(at((k / 16) * Math.PI * 2 + Math.PI / 16, k % 2 ? 0.07 : 0.15));
  gouache(ctx, inner, { base: '#3aa3a8', light: '#7fd0cf', lightAt: [0.35, 0.3], rim: '#1d5c60', rimWidth: 0.4, rimSoft: 0.2, rimAlpha: 0.5 });
  const [x, y] = at(0, 0);
  soft(ctx, x, y, 1, 0.55, '#f2ede0', 1, 0.05);
}

/**
 * The paving under a bench or a birdhouse at a look from 2: terracotta squares, then red brick in a limestone border,
 * then dressed limestone with pots of geraniums at its sides, and at the top limestone round a star of glazed tiles.
 */
export const paintPavingAt = (look) => (ctx, u, v) => {
  const r = rng(1600 + look + u * 7 + v);
  const seed = 820 + u * 7 + v;
  if (look === 2) {
    platform(ctx, u, v, 'terracotta', seed);
    lay(ctx, u, v, cellsOf(0.1, 0.9, 3), TERRACOTTA, r);
    return;
  }
  platform(ctx, u, v, 'limestone', seed);
  if (look === 3) brickFloor(ctx, u, v, r);
  else {
    lay(ctx, u, v, look === 4 ? cellsOf(0.1, 0.9, 2) : [box(0.1, 0.9, 0.1, 0.9)], LIMESTONE, r, 0.5, '#8c846f');
    if (look === 5) star(ctx, u, v);
    // a chiselled line a hand in from the edge, catching the light on its far lip
    const ring = [grid(u + 0.17, v + 0.17), grid(u + 0.83, v + 0.17), grid(u + 0.83, v + 0.83), grid(u + 0.17, v + 0.83)];
    stroke(ctx, [...ring, ring[0]], '#8a826d', 0.5, 0.45);
  }
  if (look >= 4) {
    geraniums(ctx, u, v, 0.14, 0.82, r);
    geraniums(ctx, u, v, 0.82, 0.14, r);
  }
};
