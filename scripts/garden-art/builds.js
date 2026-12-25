// What the learner builds on the meadow with the stones Hevalo's thanks bring: the clay oven, the tenûr of a village
// yard, and the stone water mill of the mountains. Each is painted once for every stone laid, and each of those pictures
// looks finished as it stands: a low ring of stones, a pot of clay growing coil by coil, a wall growing course by course.
// What is still to come shows as a pale chalk line.
import { rng, soft, stroke, curve, wobblyEllipse, gouache, trace, dense } from './painter.js';
import { iso, material, block, face } from './iso.js';
import { FIELD, shape, inked, mix, lantern } from './well.js';
import { flames } from './festival.js';

/** How many stones each takes. */
const OVEN_STONES = 8;
const MILL_STONES = 16;

const CLAY = { base: '#c98d5e', light: '#ecc296', dark: '#8a5634', wet: '#a86c44', wetLight: '#c98d62' };
const CHALK = '#fffaec';

/** The oven's round clay body: its half width and the height of each level, from the foot (0) to the mouth (1). */
const FOOT_Z = 3.2;
const BODY = 17;
const bodyAt = (t) => ({ z: FOOT_Z + BODY * t, rx: 11.4 - 4.9 * t ** 1.35 + Math.sin(t * Math.PI) * 0.9 });
const FLAT = 0.46;

/** The outline of the body between two heights: down its left side, round the front of its foot, up its right side and over the far rim. */
function bodyOutline(t0, t1) {
  const pts = [];
  const steps = 14;
  for (let i = steps; i >= 0; i--) {
    const { z, rx } = bodyAt(t0 + ((t1 - t0) * i) / steps);
    pts.push([-rx, -z]);
  }
  const low = bodyAt(t0);
  for (let i = 1; i < 16; i++) {
    const a = Math.PI - (i / 16) * Math.PI;
    pts.push([Math.cos(a) * low.rx, -low.z + Math.sin(a) * low.rx * FLAT]);
  }
  for (let i = 0; i <= steps; i++) {
    const { z, rx } = bodyAt(t0 + ((t1 - t0) * i) / steps);
    pts.push([rx, -z]);
  }
  const high = bodyAt(t1);
  for (let i = 1; i < 16; i++) {
    const a = -(i / 16) * Math.PI;
    pts.push([Math.cos(a) * high.rx, -high.z + Math.sin(a) * high.rx * FLAT]);
  }
  return pts;
}

/** A chalk line, a little broken, as someone would draw where the oven is to stand. */
function chalk(ctx, paths) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [width, alpha, dash] of [[1.3, 0.25, []], [0.6, 0.95, [2.1, 1.3]]]) {
    ctx.strokeStyle = CHALK;
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.setLineDash(dash);
    for (const pts of paths) {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** One see-through line laid down whole, so it does not darken where its pieces meet. */
function line(ctx, pts, colour, width, alpha = 1) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.restore();
}

const ellipse = (cx, cy, rx, ry, a0 = 0, a1 = Math.PI * 2, steps = 40) => Array.from({ length: steps + 1 }, (_, i) => [cx + Math.cos(a0 + ((a1 - a0) * i) / steps) * rx, cy + Math.sin(a0 + ((a1 - a0) * i) / steps) * ry]);

/** The eight field stones round the oven's foot, in the order they are laid: from the front, where each new one shows at once. */
const RING = [2, 3, 1, 4, 0, 5, 7, 6].map((i) => (i / 8) * Math.PI * 2 + 0.2);
const RING_RX = 15.6;
const RING_RY = 7.6;

/** Where a stone of the ring lies and how large it is. */
function ringSpot(i) {
  const a = RING[i];
  const near = 0.9 + Math.sin(a) * 0.12;
  return { x: Math.cos(a) * RING_RX, y: Math.sin(a) * RING_RY, rx: 5.5 * near, ry: 2.9 * near };
}

/** A rounded field stone: its side in shade, then its worn top in the light. */
function fieldStone(ctx, x, y, rx, ry, colour, seed, thick = 1.7) {
  soft(ctx, x + 0.5, y + 0.5, rx * 1.02, ry * 0.75, '#173d17', 0.42, 0.5);
  gouache(ctx, wobblyEllipse(x, y - thick * 0.45, rx, ry, seed, 0.09, 26), { base: '#8f8772', light: '#b3aa93', lightAt: [0.2, 0.4], lightSize: 0.6, shade: '#5c5544', shadeAlpha: 0.7, rim: '#4a4436', rimWidth: 0.7, rimSoft: 0.25, rimAlpha: 0.7 });
  gouache(ctx, wobblyEllipse(x - 0.1, y - thick, rx * 0.94, ry * 0.84, seed + 3, 0.09, 26), { base: colour, light: '#fbf6e8', lightAt: [0.3, 0.25], lightSize: 0.7, lightAlpha: 0.75, shade: '#8f8772', shadeAlpha: 0.5, rim: '#857c66', rimWidth: 0.5, rimSoft: 0.25, rimAlpha: 0.7, mottle: ['#e9e2d0', '#a79e88'], mottleSize: 1.8, seed });
}

function ringStone(ctx, i) {
  const { x, y, rx, ry } = ringSpot(i);
  fieldStone(ctx, x, y, rx, ry, FIELD[(i * 2 + 1) % FIELD.length], 300 + i * 13);
  if (i % 3 !== 1) soft(ctx, x + rx * 0.5, y - 0.3, 1.2, 0.5, '#6f8f3e', 0.7, 0.2);
}

/** The body up to a height: clay pressed on in coils, still wet at the top, and the dark inside seen over the rim. */
function clay(ctx, t, done) {
  const body = bodyOutline(0, t);
  gouache(ctx, body, {
    base: CLAY.base,
    light: CLAY.light,
    lightAt: [0.26, 0.35],
    lightSize: 0.62,
    shade: CLAY.dark,
    shadeAlpha: 0.75,
    rim: '#6b3f24',
    rimWidth: 1.3,
    rimSoft: 0.45,
    rimAlpha: 0.6,
    mottle: ['#dba878', '#a96f46'],
    mottleSize: 3.4,
    seed: 31,
  });
  ctx.save();
  trace(ctx, body);
  ctx.clip();
  // the coils' seams, smoothed away once the oven is finished
  const r = rng(77);
  const seams = 8;
  for (let i = 1; i < seams; i++) {
    const at = i / seams;
    if (at >= t - 0.02) break;
    const { z, rx } = bodyAt(at);
    stroke(ctx, ellipse(0, -z, rx, rx * FLAT, 0.12, Math.PI - 0.12, 18).map(([x, y]) => [x, y + (r() - 0.5) * 0.22]), CLAY.dark, 0.34, done ? 0.16 : 0.5);
    stroke(ctx, ellipse(0, -z + 0.5, rx, rx * FLAT, 0.5, Math.PI - 0.1, 18), '#f3cfa6', 0.26, done ? 0.12 : 0.4);
  }
  if (!done) {
    // the newest coil, still wet
    const from = Math.max(0, t - 1 / seams);
    trace(ctx, bodyOutline(from, t));
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = CLAY.wet;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // the rim, a rounded lip of clay round the dark inside
  const { z, rx } = bodyAt(t);
  const lip = done ? 1.5 : 1.1;
  gouache(ctx, wobblyEllipse(0, -z, rx + 0.35, (rx + 0.35) * FLAT, 12, 0.02, 40), { base: done ? '#dba474' : CLAY.wetLight, light: '#f6d6ae', lightAt: [0.25, 0.3], lightSize: 0.6, shade: '#9a633c', shadeAlpha: 0.6, rim: '#6b3f24', rimWidth: 0.6, rimSoft: 0.2, rimAlpha: 0.75 });
  gouache(ctx, wobblyEllipse(0.1, -z + 0.25, rx - lip, (rx - lip) * FLAT, 13, 0.02, 40), { base: '#3a2115', light: '#7a4b2e', lightAt: [0.75, 0.75], lightSize: 0.6, lightAlpha: 0.7 });
}

/** A band of small triangles pressed into the finished clay under the lip, as a kilim's border runs. */
function band(ctx) {
  const teeth = 9;
  const at = (a, t) => {
    const { z, rx } = bodyAt(t);
    return [Math.cos(a) * rx, -z + Math.sin(a) * rx * FLAT];
  };
  for (let i = 0; i < teeth; i++) {
    const a0 = Math.PI - 0.22 - (i / teeth) * (Math.PI - 0.44);
    const a1 = Math.PI - 0.22 - ((i + 1) / teeth) * (Math.PI - 0.44);
    shape(ctx, [at(a0, 0.72), at((a0 + a1) / 2, 0.84), at(a1, 0.72)]);
    ctx.fillStyle = i % 2 ? 'rgba(122, 62, 34, 0.62)' : 'rgba(168, 56, 44, 0.66)';
    ctx.fill();
  }
  for (const t of [0.69, 0.87]) line(ctx, ellipse(0, -bodyAt(t).z, bodyAt(t).rx, bodyAt(t).rx * FLAT, 0.14, Math.PI - 0.14, 24), '#7a3e22', 0.36, 0.6);
}

/** Brushwood tied in a bundle, to heat the oven with. */
function brushwood(ctx, x, y) {
  const r = rng(401);
  soft(ctx, x + 0.4, y + 0.6, 6.4, 1.5, '#173d17', 0.4, 0.5);
  for (let i = 0; i < 15; i++) {
    const h = -0.4 - (i % 5) * 0.72 - r() * 0.3;
    const lean = (r() - 0.5) * 1.6;
    const [a, b] = [x - 5.6 - r() * 1.2, x + 5.2 + r() * 1.4];
    line(ctx, curve(a, y + h + lean * 0.4, x, y + h - 0.25, b, y + h - lean * 0.4, 8), ['#6b4526', '#8a5c34', '#a5733f', '#54351d'][i % 4], 0.78);
    if (i % 3 === 0) stroke(ctx, [[b - 1.4, y + h], [b + 0.6, y + h - 1.3 - r()]], '#6b4526', 0.42);
  }
  for (const k of [-2.1, 2]) stroke(ctx, curve(x + k, y + 0.2, x + k - 0.6, y - 1.9, x + k + 0.2, y - 4, 8), '#e2c88c', 0.6);
}

/** Grass come up again round the foot, so a finished oven belongs to the meadow. */
function tufts(ctx, spots, seed) {
  const r = rng(seed);
  for (const [x, y] of spots) for (let k = 0; k < 5; k++) stroke(ctx, curve(x + (k - 2) * 0.5, y, x + (k - 2) * 0.62, y - 1.2, x + (k - 2) * 0.95 + (r() - 0.5) * 0.6, y - 2.3 - r() * 1.1, 5), k % 2 ? '#4f8f33' : '#8cc653', 0.5);
}

/** The oven with this many of its stones laid, grass round the foot of a finished one unless it stands in snow. */
export const oven = (stones, grass = true) => (ctx) => {
  const done = stones >= OVEN_STONES;
  soft(ctx, 1.5, 1, 20, 8.4, '#1d4a1d', 0.3, 1.2);
  // the trodden earth it stands on
  gouache(ctx, wobblyEllipse(0, 0, 19, 9, 61, 0.05, 40), { base: '#b69362', light: '#d8bd8c', lightAlpha: 0.7, rim: '#7c8f3f', rimWidth: 1.6, rimSoft: 0.8, rimAlpha: 0.75, mottle: ['#c9a876', '#977446'], mottleSize: 4, seed: 7 });
  const laid = RING.map((a, i) => [a, i]).slice(0, stones);
  const back = laid.filter(([a]) => Math.sin(a) < 0).sort(([a], [b]) => Math.sin(a) - Math.sin(b));
  const front = laid.filter(([a]) => Math.sin(a) >= 0).sort(([a], [b]) => Math.sin(a) - Math.sin(b));
  for (const [, i] of back) ringStone(ctx, i);
  if (!done) {
    // where the rest of it will be: the clay above what stands, and every stone still to come
    const { z, rx } = bodyAt(1);
    const sides = [-1, 1].map((side) => Array.from({ length: 13 }, (_, k) => bodyAt(stones / OVEN_STONES + ((1 - stones / OVEN_STONES) * k) / 12)).map((b) => [side * b.rx, -b.z]));
    const foot = stones === 0 ? [ellipse(0, -bodyAt(0).z, bodyAt(0).rx, bodyAt(0).rx * FLAT, 0, Math.PI)] : [];
    const missing = RING.map((_, i) => i).slice(stones).map(ringSpot).map((s) => ellipse(s.x, s.y - 1.2, s.rx * 0.94, s.ry * 0.94));
    chalk(ctx, [...sides, ...foot, ellipse(0, -z, rx, rx * FLAT), ...missing]);
  }
  if (stones > 0) clay(ctx, stones / OVEN_STONES, done);
  if (done) band(ctx);
  for (const [, i] of front) ringStone(ctx, i);
  if (done) {
    brushwood(ctx, -24.5, 6.6);
    if (grass) tufts(ctx, [[-10.5, 9.4], [15.8, 7.6], [21, 1.8]], 91);
  }
};

/** The finished oven's fire: flames out of its mouth behind the near lip, their light on the clay, and a thread of smoke. */
function ovenFire(ctx) {
  const { z, rx } = bodyAt(1);
  soft(ctx, 0, -z, rx * 1.5, rx * 0.95, '#ffb04a', 0.5, 2.2);
  for (let i = 0; i < 4; i++) soft(ctx, 1 + i * 1.9, -z - 15 - i * 3.6, 1.9 + i * 0.8, 1.3 + i * 0.5, '#f4f1ea', 0.3 - i * 0.06, 0.6);
  ctx.save();
  // only what rises over the mouth shows: the near lip hides the foot of the fire
  ctx.beginPath();
  ctx.rect(-30, -90, 60, 90 - z);
  ctx.ellipse(0, -z + 0.1, rx - 1.6, (rx - 1.6) * FLAT, 0, 0, Math.PI);
  ctx.clip();
  soft(ctx, 0, -z, rx - 1.4, (rx - 1.4) * FLAT, '#ff8a2e', 0.95, 0.5);
  flames(ctx, [
    { x: -2, y: -z + 1.4, w: 4.2, h: 8.6, lean: -0.08, seed: 41 },
    { x: 2.1, y: -z + 1.4, w: 4, h: 7.6, lean: 0.1, seed: 43 },
    { x: 0.1, y: -z + 1.8, w: 5, h: 11, lean: 0.02, seed: 47 },
  ]);
  ctx.restore();
}

/** A woven cloth on the grass by the oven, madder red with a pale border, for what comes out of it. */
function cloth(ctx, x, y) {
  const at = (u, v) => [x + (u - v) * 9.4, y + (u + v) * 4.6];
  soft(ctx, x + 0.5, y + 0.7, 10, 4.4, '#173d17', 0.36, 0.5);
  face(ctx, [at(-0.62, -0.5), at(0.62, -0.5), at(0.62, 0.5), at(-0.62, 0.5)], { base: '#a8382c', light: '#cf6150', lightAlpha: 0.6, rim: '#5e1f18', rimWidth: 0.5, rimSoft: 0.2 });
  for (const v of [-0.4, 0.4]) {
    line(ctx, [at(-0.6, v), at(0.6, v)], '#f1e2bd', 0.75, 0.95);
    for (let i = 0; i < 7; i++) {
      const [px, py] = at(-0.52 + i * 0.173, v);
      ctx.beginPath();
      ctx.arc(px, py, 0.3, 0, Math.PI * 2);
      ctx.fillStyle = '#2f5d7c';
      ctx.fill();
    }
  }
  // the fringe at its two ends
  for (const u of [-0.62, 0.62]) for (let i = 0; i <= 8; i++) stroke(ctx, [at(u, -0.48 + i * 0.12), at(u * 1.09, -0.48 + i * 0.12)], '#f1e2bd', 0.3);
}

/** One flat round loaf of the clay oven: golden, dimpled in rows by the fingers, its blisters browned by the fire. */
function loaf(ctx, x, y, rx, seed) {
  const r = rng(seed);
  const s = rx / 4.6;
  const ry = rx * 0.5;
  soft(ctx, x + 0.3 * s, y + 0.6 * s, rx, ry, '#4a1f12', 0.45, 0.35 * s);
  gouache(ctx, wobblyEllipse(x, y + 0.5 * s, rx, ry, seed, 0.05, 36), { base: '#a8672c', rim: '#6d3d16', rimWidth: 0.35 * s, rimSoft: 0.15 * s });
  const top = wobblyEllipse(x, y, rx, ry, seed, 0.05, 36);
  gouache(ctx, top, { base: '#e6b064', light: '#fbe5b4', lightAt: [0.36, 0.3], lightSize: 0.62, rim: '#b06a28', rimWidth: 0.9 * s, rimSoft: 0.4 * s, rimAlpha: 0.85, mottle: ['#f3cd8d', '#cf9145'], mottleSize: 1.3 * s, seed });
  ctx.save();
  trace(ctx, top);
  ctx.clip();
  // the rows the fingers pressed, a shade in each and a light on its far lip
  for (let row = -1; row <= 1; row++) {
    for (let i = -2; i <= 2; i++) {
      const [dx, dy] = [x + (i * 0.33 + row * 0.1) * rx, y + (row * 0.4 - i * 0.07) * ry];
      soft(ctx, dx, dy, 0.52 * s, 0.25 * s, '#a5601f', 0.6, 0.12 * s);
      soft(ctx, dx - 0.05 * s, dy + 0.27 * s, 0.46 * s, 0.12 * s, '#fff0c8', 0.7, 0.1 * s);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = r() * Math.PI * 2;
    const d = 0.35 + r() * 0.55;
    const [bx, by] = [x + Math.cos(a) * rx * d, y + Math.sin(a) * ry * d];
    gouache(ctx, wobblyEllipse(bx, by, (0.42 + r() * 0.4) * s, (0.24 + r() * 0.18) * s, seed + i, 0.14, 14), { base: '#9a5320', light: '#6b3212', lightAt: [0.5, 0.5], lightSize: 0.5, lightAlpha: 0.7, rim: '#c98440', rimWidth: 0.16 * s, rimSoft: 0.08 * s });
  }
  ctx.restore();
}

/** Fresh bread on the cloth beside the oven. */
function ovenBread(ctx) {
  cloth(ctx, 15, 12.4);
  loaf(ctx, 12.2, 12.6, 4.6, 511);
  loaf(ctx, 17.8, 11.9, 4.5, 512);
  loaf(ctx, 15, 10.6, 4.6, 513);
}

/** A festival biscuit: a small swirl of pastry round dates, brushed with egg and strewn with sesame. */
function biscuit(ctx, x, y, s, seed) {
  const r = rng(seed);
  soft(ctx, x + 0.2 * s, y + 0.5 * s, 2.1 * s, 0.95 * s, '#4a1f12', 0.45, 0.3);
  gouache(ctx, wobblyEllipse(x, y, 2.1 * s, 1.25 * s, seed, 0.05, 24), { base: '#e6ad5e', light: '#fbe0a6', lightAt: [0.32, 0.25], lightSize: 0.7, shade: '#8f5320', shadeAlpha: 0.6, rim: '#8a4f1e', rimWidth: 0.45 * s, rimSoft: 0.15 * s, rimAlpha: 0.8 });
  const swirl = [];
  for (let i = 0; i <= 26; i++) {
    const a = i * 0.46;
    const d = 0.16 + i * 0.026;
    swirl.push([x + Math.cos(a) * 2.1 * s * d, y + Math.sin(a) * 1.25 * s * d]);
  }
  line(ctx, swirl, '#8f5122', 0.34 * s, 0.85);
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * 1.4 * s, y + Math.sin(a) * 0.75 * s, 0.17 * s, 0.1 * s, a, 0, Math.PI * 2);
    ctx.fillStyle = '#fff6da';
    ctx.fill();
  }
}

/** Festival biscuits on the cloth beside the oven. */
function ovenBiscuits(ctx) {
  cloth(ctx, 15, 12.4);
  [[15, 9.8], [11.2, 11.9], [18.8, 11.9], [15, 14]].forEach(([x, y], i) => biscuit(ctx, x, y, 1.45, 540 + i));
}

// ---- the water mill ----

/** The mill's floor in squares, its walls' thickness and height, and the doorway in the long wall that faces the light. */
const MILL = { x0: -0.6, x1: 0.6, y0: -0.44, y1: 0.44, thick: 0.13, course: 2.25, courses: 8, door: [-0.22, 0.16], lintel: 5 };
const WALL_TOP = MILL.course * MILL.courses;
const MUD = '#9c8763';

/** A point on one of the mill's walls: `s` along it, `z` up it. */
const onLeft = (y) => (s, z) => iso(s, y, z);
const onRight = (x) => (s, z) => iso(x, s, z);

/** One wall face of field stones between two heights, mud between them, each course broken over the one below. */
function rubble(ctx, at, [from, to], [c0, c1], lit, seed) {
  if (c1 <= c0) return;
  const { course } = MILL;
  shape(ctx, [at(from, c0 * course), at(to, c0 * course), at(to, c1 * course), at(from, c1 * course)]);
  ctx.fillStyle = mix(MUD, lit - 0.08);
  ctx.fill();
  const along = Math.sign(to - from);
  const length = Math.abs(to - from);
  for (let c = c0; c < c1; c++) {
    const r = rng(seed + c * 31);
    let s = -(c % 2 ? 0.07 : 0) - r() * 0.03;
    while (s < length - 0.012) {
      let w = 0.13 + r() * 0.13;
      if (length - s - w < 0.07) w = length - s;
      const [a, b] = [Math.max(0, s) + 0.005, Math.min(length, s + w) - 0.005];
      s += w;
      if (b - a < 0.03) continue;
      const colour = mix(FIELD[Math.floor(r() * FIELD.length)], lit + (r() - 0.5) * 0.13);
      const [lo, hi] = [c * course + 0.1, (c + 1) * course - 0.1];
      const p = (u, z) => at(from + along * u, z);
      // a stone rounded by a river: a square whose corners have worn away, no two alike
      const pts = [];
      for (let i = 0; i < 16; i++) {
        const th = (i / 16) * Math.PI * 2 + 0.2;
        const round = (v) => Math.sign(v) * Math.abs(v) ** 0.55;
        const k = 0.96 + (r() - 0.5) * 0.09;
        pts.push(p((a + b) / 2 + ((b - a) / 2) * round(Math.cos(th)) * k, (lo + hi) / 2 + ((hi - lo) / 2) * round(Math.sin(th)) * k));
      }
      shape(ctx, pts);
      ctx.fillStyle = colour;
      ctx.fill();
      ctx.strokeStyle = 'rgba(66, 52, 36, 0.62)';
      ctx.lineWidth = 0.15;
      ctx.stroke();
      const inset = (b - a) * 0.2;
      line(ctx, [p(a + inset, hi - 0.42), p(b - inset, hi - 0.42)], mix(colour, 0.4), 0.42, 0.75);
      line(ctx, [p(a + inset, lo + 0.34), p(b - inset, lo + 0.34)], mix(colour, -0.24), 0.32, 0.5);
    }
  }
}

/** The top of a wall that is still being built: a row of flat stones seen from above. */
function coping(ctx, [ax, ay], [bx, by], z, seed) {
  const r = rng(seed);
  const long = Math.abs(bx - ax) > Math.abs(by - ay);
  shape(ctx, [iso(ax, ay, z), iso(bx, ay, z), iso(bx, by, z), iso(ax, by, z)]);
  ctx.fillStyle = MUD;
  ctx.fill();
  const [from, to] = long ? [ax, bx] : [ay, by];
  let s = from;
  while (s < to - 0.01) {
    const e = Math.min(to, s + 0.15 + r() * 0.09);
    const [a, b] = [s + 0.006, (to - e < 0.08 ? to : e) - 0.006];
    const quad = long ? [iso(a, ay + 0.008, z), iso(b, ay + 0.008, z), iso(b, by - 0.008, z), iso(a, by - 0.008, z)] : [iso(ax + 0.008, a, z), iso(bx - 0.008, a, z), iso(bx - 0.008, b, z), iso(ax + 0.008, b, z)];
    shape(ctx, quad);
    ctx.fillStyle = mix(FIELD[Math.floor(r() * FIELD.length)], 0.12 + (r() - 0.5) * 0.12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(48, 38, 28, 0.55)';
    ctx.lineWidth = 0.13;
    ctx.stroke();
    s = b + 0.006;
  }
}

/** Water lying or running: a blue body with a pale edge and a few light strokes along it. */
function water(ctx, pts, lights) {
  gouache(ctx, pts, { base: '#5aa9cf', light: '#a8dcec', lightAt: [0.35, 0.3], lightSize: 0.7, rim: '#e8f6f6', rimWidth: 0.9, rimSoft: 0.3, rimAlpha: 0.7 });
  for (const light of lights) line(ctx, light, '#f2fbfd', 0.4, 0.75);
}

/** The pool beside the mill, its reeds and stones: the frogs' water, long before there is a mill. */
function pool(ctx) {
  const [cx, cy] = [39, 8.6];
  gouache(ctx, wobblyEllipse(cx, cy + 0.3, 11.8, 5.5, 72, 0.07, 36), { base: '#8a7a52', light: '#b7a272', rim: '#6f8f3e', rimWidth: 1.2, rimSoft: 0.6, rimAlpha: 0.7 });
  // reeds at its far side, before the water so that they stand behind it
  const r = rng(88);
  for (let i = 0; i < 9; i++) {
    const x = cx + 0.4 + i * 1.05 + r() * 0.5;
    const y = cy - 3.2;
    const high = 7 + r() * 4;
    stroke(ctx, curve(x, y, x + 0.3, y - high * 0.6, x + (r() - 0.4) * 2.6, y - high, 7), i % 2 ? '#5f9a3a' : '#8fc552', 0.6);
    if (i % 3 === 1) stroke(ctx, [[x + 0.4, y - 0.8 - high], [x + 0.5, y - 3.6 - high]], '#7a4c28', 1.1);
  }
  water(ctx, wobblyEllipse(cx, cy, 10.5, 4.6, 71, 0.07, 36), [curve(cx - 6, cy - 1.2, cx - 2, cy - 2, cx + 2, cy - 1.4, 6), curve(cx - 2, cy + 1.8, cx + 2, cy + 2.4, cx + 6, cy + 1.3, 6)]);
  for (const [x, y, s, seed] of [[31.4, 12.2, 2, 81], [47.4, 11.8, 2.3, 82], [49, 7, 1.7, 83], [35.6, 4.2, 1.6, 84]]) fieldStone(ctx, x, y, s, s * 0.6, FIELD[seed % 5], seed, 1.1);
}

/** The channel from the arch under the mill to the pool: dry earth until the water runs. */
function channel(ctx, running) {
  const [ax, ay] = iso(MILL.x1, 0.04);
  const side = (dy, w) => curve(ax + 0.3, ay + dy, ax + 8, ay + 4.4 + dy * w, 30, 9 + dy, 12);
  const band = (k) => [...side(-1.5 * k, 1), ...side(1.6 * k, 1).reverse()];
  gouache(ctx, band(1.45), { base: '#94794c', light: '#bfa06c', rim: '#6f8f3e', rimWidth: 0.7, rimSoft: 0.4, rimAlpha: 0.6 });
  if (running) {
    water(ctx, band(0.85), [side(-0.3, 1), side(0.7, 1).slice(2, 9)]);
    // it comes out from under the stones white, and white again where it meets the pool
    soft(ctx, ax + 1.6, ay + 0.8, 2, 1, '#ffffff', 0.9, 0.3);
    soft(ctx, 30.4, 9.2, 1.8, 1.1, '#ffffff', 0.75, 0.35);
  } else gouache(ctx, band(0.7), { base: '#7d6440', light: '#94794c' });
}

/** The rocks the spring rises in, to the left of the mill. */
function rocks(ctx) {
  soft(ctx, -34, -5.4, 13, 3.4, '#173d17', 0.4, 0.8);
  const rock = (pts, seed, k, moss) => {
    const at = pts.map(([x, y]) => [x - 10.5, y + 1.6]);
    gouache(ctx, dense(at, 3), { base: mix('#aba390', k), light: '#e6e0ce', lightAt: [0.3, 0.2], lightSize: 0.75, shade: '#665e4c', shadeAlpha: 0.6, rim: '#4a4436', rimWidth: 0.6, rimSoft: 0.25, rimAlpha: 0.65, mottle: ['#c3bba6', '#948b75'], mottleSize: 3, seed });
    ctx.save();
    trace(ctx, dense(at, 3));
    ctx.clip();
    soft(ctx, moss[0] - 10.5, moss[1] + 1.6, moss[2], moss[2] * 0.4, '#6f8f3e', 0.85, 0.35);
    ctx.restore();
  };
  rock([[-35, -7], [-34, -14], [-29.5, -18.5], [-24.5, -17], [-22, -11], [-22.5, -6.4], [-29, -5]], 91, 0, [-30.5, -17.6, 3.6]);
  rock([[-28, -5.4], [-27.4, -11], [-23, -14.4], [-17.5, -12.6], [-15.4, -7], [-17, -4.6], [-23, -3.6]], 92, 0.1, [-22, -13.6, 3]);
  rock([[-37, -4.6], [-36.4, -8.4], [-32.6, -10], [-29, -7.6], [-28.4, -4.2], [-33, -3]], 93, 0.05, [-34.6, -9.4, 2]);
  tufts(ctx, [[-47, -1.4], [-40.6, -0.8], [-26, -1.6]], 95);
}

/** The wooden trough on its forked posts, which carries the spring to the mill's wall. */
const TROUGH = [[-37.6, -16.6], [-18.6, -13.4]];

function trough(ctx, running) {
  const [[ax, ay], [bx, by]] = TROUGH;
  const at = (t, dy = 0) => [ax + (bx - ax) * t, ay + (by - ay) * t + dy];
  for (const t of [0.5, 0.82]) {
    const [x, y] = at(t, 1.4);
    stroke(ctx, [[x, y], [x + 0.2, t < 0.6 ? -1.6 : -2.6]], '#5e3b21', 1.5);
    stroke(ctx, [[x - 0.3, y], [x - 0.1, t < 0.6 ? -1.8 : -2.8]], '#a97a4c', 0.6);
  }
  shape(ctx, [at(0, -1.2), at(1, -1.2), at(1, 1.6), at(0, 1.6)]);
  inked(ctx, '#9a6a3f', 0.2);
  shape(ctx, [at(0.01, -1.2), at(0.99, -1.2), at(0.99, -0.1), at(0.01, -0.1)]);
  ctx.fillStyle = running ? '#6fbbdb' : '#4e301b';
  ctx.fill();
  if (running) line(ctx, [at(0.05, -0.75), at(0.95, -0.75)], '#eefafd', 0.4, 0.9);
  line(ctx, [at(0, 0.6), at(1, 0.6)], '#c08d58', 0.5, 0.8);
  if (running) {
    soft(ctx, ...at(0.05, -0.9), 1.5, 0.9, '#ffffff', 0.9, 0.25);
  }
}

/** The walls up to a number of courses, open to the sky: the two at the back seen from inside, then the two in front. */
function walls(ctx, courses, open) {
  const { x0, x1, y0, y1, thick, course, door, lintel } = MILL;
  const top = courses * course;
  if (open) {
    shape(ctx, [iso(x0, y0), iso(x1, y0), iso(x1, y1), iso(x0, y1)]);
    ctx.fillStyle = '#9b8259';
    ctx.fill();
    rubble(ctx, onLeft(y0 + thick), [x0 + thick, x1 - thick], [0, courses], -0.2, 610);
    rubble(ctx, onRight(x0 + thick), [y1 - thick, y0 + thick], [0, courses], -0.34, 620);
    coping(ctx, [x0, y0], [x1, y0 + thick], top, 630);
    coping(ctx, [x0, y0 + thick], [x0 + thick, y1 - thick], top, 640);
  }
  // the gable side in the shade, with the low arch the water leaves by
  rubble(ctx, onRight(x1), [y1, y0], [0, courses], -0.17, 650);
  // the long wall in the light, either side of the doorway and over it
  const low = Math.min(courses, lintel);
  rubble(ctx, onLeft(y1), [x0, door[0]], [0, low], 0.04, 660);
  rubble(ctx, onLeft(y1), [door[1], x1], [0, low], 0.02, 670);
  rubble(ctx, onLeft(y1), [x0, x1], [lintel, courses], 0.03, 680);
  // the depth of the doorway
  const deep = low * course;
  shape(ctx, [iso(door[0], y1, 0), iso(door[0], y1 - thick, 0), iso(door[0], y1 - thick, deep), iso(door[0], y1, deep)]);
  ctx.fillStyle = mix(MUD, -0.3);
  ctx.fill();
  if (open) {
    coping(ctx, [x1 - thick, y0 + thick], [x1, y1 - thick], top, 690);
    if (courses <= lintel) {
      coping(ctx, [x0, y1 - thick], [door[0], y1], top, 700);
      coping(ctx, [door[1], y1 - thick], [x1, y1], top, 710);
    } else coping(ctx, [x0, y1 - thick], [x1, y1], top, 720);
  }
  // the oak lintel, once there is a wall for it to carry
  if (courses > lintel) {
    const z = lintel * course;
    shape(ctx, [iso(door[0] - 0.07, y1 + 0.015, z - 0.1), iso(door[1] + 0.07, y1 + 0.015, z - 0.1), iso(door[1] + 0.07, y1 + 0.015, z + 1.5), iso(door[0] - 0.07, y1 + 0.015, z + 1.5)]);
    inked(ctx, '#8a5c34', 0.2);
    line(ctx, [iso(door[0] - 0.05, y1 + 0.015, z + 1), iso(door[1] + 0.05, y1 + 0.015, z + 1)], '#c08d58', 0.35, 0.8);
  }
  const arch = [];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI - (i / 12) * Math.PI;
    arch.push(iso(x1 + 0.004, 0.04 - Math.cos(a) * -0.15, Math.sin(a) * 4.6 + 0.6));
  }
  if (courses >= 3) {
    shape(ctx, [iso(x1 + 0.004, 0.19, 0), ...arch.reverse(), iso(x1 + 0.004, -0.11, 0)]);
    inked(ctx, '#2b2118', 0.24);
  }
}

/** The dark inside the door, and the millstone turning flour out in it. */
function inside(ctx, stoneIn) {
  const { y1, door, course, lintel } = MILL;
  const z = lintel * course;
  const quad = [iso(door[0], y1 - 0.02, 0), iso(door[1], y1 - 0.02, 0), iso(door[1], y1 - 0.02, z), iso(door[0], y1 - 0.02, z)];
  ctx.save();
  shape(ctx, quad);
  ctx.clip();
  shape(ctx, quad);
  ctx.fillStyle = '#2e2117';
  ctx.fill();
  if (stoneIn) {
    const [cx, cy] = iso(-0.125, y1 - 0.1, 2.6);
    soft(ctx, cx, cy - 1, 5, 4, '#e8b765', 0.32, 1);
    gouache(ctx, wobblyEllipse(cx, cy + 1.1, 3.9, 1.9, 5, 0.03, 26), { base: '#8f8772', shade: '#4d4637', shadeAlpha: 0.6 });
    gouache(ctx, wobblyEllipse(cx, cy, 3.9, 1.9, 5, 0.03, 26), { base: '#d3cbb6', light: '#f7f1e2', lightAt: [0.35, 0.3], rim: '#6e6654', rimWidth: 0.4, rimSoft: 0.15 });
    ctx.beginPath();
    ctx.ellipse(cx, cy, 0.8, 0.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#4a3a28';
    ctx.fill();
    stroke(ctx, [[cx, cy], [cx, cy - 6]], '#a97a4c', 0.6);
    soft(ctx, cx + 1.6, cy + 2.8, 2.6, 0.8, '#fffaf0', 0.95, 0.3);
  }
  ctx.restore();
}

/** The roof, laid in its three layers: poplar beams, then brushwood across them, then beaten earth that grass grows on. */
function roof(ctx, layers) {
  const { x0, x1, y0, y1 } = MILL;
  const o = 0.09;
  const z = WALL_TOP;
  const beams = 9;
  for (let i = 0; i < beams; i++) {
    const x = x0 + 0.05 + ((x1 - x0 - 0.1) * i) / (beams - 1);
    const [a, b] = [iso(x, y0 - o, z + 0.9), iso(x, y1 + o + 0.04, z + 0.9)];
    stroke(ctx, [a, b], '#6b4526', 1.9);
    stroke(ctx, [[a[0], a[1] - 0.35], [b[0], b[1] - 0.35]], '#b98a58', 0.8);
    ctx.beginPath();
    ctx.ellipse(b[0], b[1], 0.95, 0.95, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#dcb887';
    ctx.fill();
    ctx.strokeStyle = '#5e3b21';
    ctx.lineWidth = 0.22;
    ctx.stroke();
  }
  if (layers < 2) return;
  const r = rng(741);
  const slab = (zz, high, over, paint) => block(ctx, [x0 - over, x1 + over], [y0 - over, y1 + over], [zz, zz + high], paint);
  slab(z + 1.7, 1, o, material({ top: '#b08a55', glint: '#cfae78', left: '#94713f', right: '#6f5330', rim: '#4c3820', rimWidth: 0.4 }));
  for (let i = 0; i < 46; i++) {
    const y = y0 - o + r() * (y1 - y0 + 2 * o);
    const x = x0 - o + r() * 0.75;
    line(ctx, [iso(x, y, z + 2.8), iso(x + 0.3 + r() * 0.2, y + (r() - 0.5) * 0.05, z + 2.8)], ['#8a6a3c', '#d2b27a', '#6f5330', '#a98650'][i % 4], 0.42);
  }
  if (layers < 3) return;
  slab(z + 2.5, 2.2, o - 0.02, material({ top: '#8fae4c', glint: '#bcd67a', left: '#a3845a', right: '#7d6443', rim: '#5d4a2e', rimWidth: 0.5, mottle: ['#7d9c40', '#a9c464', '#a08a55'], mottleSize: 3.6, seed: 9 }));
  // grass along the edge of the roof, and a few flowers up there
  for (let i = 0; i < 30; i++) {
    const t = r();
    const [x, y] = i % 3 ? iso(x0 - 0.05 + t * (x1 - x0 + 0.1), y1 + o - 0.03, z + 4.6) : iso(x1 + o - 0.03, y0 + t * (y1 - y0), z + 4.6);
    for (let k = 0; k < 3; k++) stroke(ctx, curve(x + k * 0.35, y + 0.4, x + k * 0.4, y - 0.8, x + (k - 1) * 0.8 + r() * 0.4, y - 1.5 - r() * 1.1, 5), k % 2 ? '#5f9a3a' : '#a5cf62', 0.42);
  }
  for (let i = 0; i < 7; i++) {
    const [x, y] = iso(x0 + 0.1 + r() * 1, y0 + 0.08 + r() * 0.7, z + 4.9);
    soft(ctx, x, y, 0.62, 0.55, i % 2 ? '#e5533f' : '#fff6e0', 1, 0.08);
  }
}

/** A strip of ripe wheat by the wall, and two sacks of flour by the door. */
function wheat(ctx) {
  const r = rng(812);
  const [cx, cy] = [-29, 9.5];
  gouache(ctx, wobblyEllipse(cx, cy, 13.4, 5.4, 63, 0.05, 36), { base: '#9a7748', light: '#c19c66', lightAlpha: 0.6, rim: '#7c8f3f', rimWidth: 1.2, rimSoft: 0.6, rimAlpha: 0.7 });
  const stalks = [];
  for (let i = 0; i < 58; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.86;
    stalks.push([cx + Math.cos(a) * 12.4 * d, cy + Math.sin(a) * 4.4 * d]);
  }
  stalks.sort((p, q) => p[1] - q[1]);
  for (const [x, y] of stalks) {
    const high = 8 + r() * 2.4;
    const lean = 0.9 + (r() - 0.5) * 1.6;
    stroke(ctx, curve(x, y, x + lean * 0.2, y - high * 0.6, x + lean, y - high, 6), r() < 0.5 ? '#c79a3a' : '#e0bb58', 0.5);
    const [ex, ey] = [x + lean, y - high];
    gouache(ctx, wobblyEllipse(ex + 0.2, ey - 1.1, 0.72, 1.7, 5, 0.06, 12, 0.22), { base: '#e3b34a', light: '#fbe39a', lightAt: [0.35, 0.25], shade: '#a8772a', shadeAlpha: 0.6 });
    for (const k of [-0.7, 0, 0.8]) stroke(ctx, [[ex + 0.4, ey - 2.4], [ex + 0.6 + k, ey - 4.2]], '#f0d486', 0.18);
  }
}

/** A sack of flour, tied, or open with the flour heaped white in it. */
function flourSack(ctx, x, y, s, open) {
  soft(ctx, x + 0.4 * s, y + 0.3 * s, 3.6 * s, 1.1 * s, '#173d17', 0.42, 0.4);
  const pts = open ? [[-2.8, 0.2], [-3.2, -2.6], [-2.7, -5.6], [2.7, -5.8], [3.2, -2.6], [2.8, 0.2]] : [[-2.7, 0.2], [-3.2, -2.8], [-1.6, -5.4], [-0.9, -6], [0.9, -6], [1.7, -5.4], [3.2, -2.8], [2.7, 0.2]];
  gouache(ctx, dense(pts.map(([px, py]) => [x + px * s, y + py * s]), 3), { base: '#e6d3a8', light: '#fbf0d2', lightAt: [0.28, 0.3], lightSize: 0.7, shade: '#a4875a', shadeAlpha: 0.7, rim: '#6e5430', rimWidth: 0.5 * s, rimSoft: 0.2, rimAlpha: 0.75 });
  for (const k of [-1.1, 0.4, 1.6]) line(ctx, curve(x + k * s, y - 0.4 * s, x + (k + 0.3) * s, y - 2.4 * s, x + k * 0.8 * s, y - 4.6 * s, 6), '#b0935f', 0.3 * s, 0.5);
  if (open) {
    gouache(ctx, wobblyEllipse(x, y - 5.7 * s, 2.75 * s, 1.15 * s, 7, 0.03, 24), { base: '#cbb282', rim: '#6e5430', rimWidth: 0.4 * s, rimSoft: 0.15 });
    gouache(ctx, wobblyEllipse(x, y - 6.2 * s, 2.35 * s, 1.35 * s, 8, 0.05, 24), { base: '#fbf6ea', light: '#ffffff', shade: '#d8ccb0', shadeAlpha: 0.6 });
  } else {
    stroke(ctx, curve(x - 1.3 * s, y - 5.4 * s, x, y - 4.9 * s, x + 1.4 * s, y - 5.4 * s, 6), '#a8382c', 0.55 * s);
    stroke(ctx, curve(x - 1.2 * s, y - 6.1 * s, x, y - 6.9 * s, x + 1.2 * s, y - 6.1 * s, 6), '#e6d3a8', 1.1 * s);
  }
}

/** Where the rest of the mill is to stand, from the height its walls have reached. */
function millChalk(ctx, courses) {
  const { x0, x1, y0, y1, door, lintel, course } = MILL;
  const low = courses * course;
  const high = WALL_TOP;
  const lines = [];
  if (courses === 0) lines.push([iso(x0, y0), iso(x1, y0), iso(x1, y1), iso(x0, y1), iso(x0, y0)]);
  if (courses < MILL.courses) for (const [x, y] of [[x0, y1], [x1, y1], [x1, y0]]) lines.push([iso(x, y, low), iso(x, y, high + 3.4)]);
  if (low < lintel * course) lines.push([iso(door[0], y1, low), iso(door[0], y1, lintel * course), iso(door[1], y1, lintel * course), iso(door[1], y1, low)]);
  const z = high + 4.8;
  const o = 0.08;
  lines.push([iso(x0 - o, y1 + o, z), iso(x1 + o, y1 + o, z), iso(x1 + o, y0 - o, z), iso(x0 - o, y0 - o, z), iso(x0 - o, y1 + o, z)]);
  chalk(ctx, lines);
}

/**
 * The mill with this many of its stones laid: eight courses of wall, then the roof's beams, brushwood and earth, the
 * millstone in the doorway, the strip of wheat, the trough from the spring, the step and the lamp by the door, and with
 * the last stone the water runs.
 */
const mill = (stones) => (ctx) => {
  const { x0, x1, y0, y1 } = MILL;
  const courses = Math.min(MILL.courses, stones);
  const layers = Math.max(0, Math.min(3, stones - MILL.courses));
  const running = stones >= MILL_STONES;
  soft(ctx, 1.5, 1.4, 30, 11, '#1d4a1d', 0.3, 1.4);
  gouache(ctx, dense([iso(x0 - 0.16, y0 - 0.16), iso(x1 + 0.16, y0 - 0.16), iso(x1 + 0.16, y1 + 0.2), iso(x0 - 0.16, y1 + 0.2)], 5), { base: '#b69362', light: '#d8bd8c', lightAlpha: 0.7, rim: '#7c8f3f', rimWidth: 1.6, rimSoft: 0.8, rimAlpha: 0.75, mottle: ['#c9a876', '#977446'], mottleSize: 4, seed: 7 });
  rocks(ctx);
  if (stones >= 14) trough(ctx, running);
  if (stones > 0) {
    walls(ctx, courses, layers < 2);
    if (courses > MILL.lintel) inside(ctx, stones >= 12);
  }
  if (layers > 0) roof(ctx, layers);
  channel(ctx, running);
  pool(ctx);
  if (stones >= 13) wheat(ctx);
  if (stones >= 15) {
    const [sx, sy] = iso(-0.03, y1 + 0.1);
    shape(ctx, [[sx - 5.4, sy - 1.6], [sx - 1.6, sy - 3], [sx + 5.2, sy + 0.9], [sx + 1.4, sy + 2.3]]);
    inked(ctx, '#cdc5b0', 0.2);
    lantern(ctx, ...iso(0.27, y1 + 0.02, 12));
  }
  if (layers < 3) millChalk(ctx, courses);
};

/** What a building's shadow is cast by: what stands up from the grass, without the pool, the channel and the stones that lie on it. */
const ovenBody = (stones) => (ctx) => clay(ctx, stones / OVEN_STONES, true);
const millBody = (stones) => (ctx) => {
  walls(ctx, Math.min(MILL.courses, stones), false);
  if (stones > MILL.courses) roof(ctx, Math.min(3, stones - MILL.courses));
};

/** Flour ground and waiting by the mill's door: one sack tied, one open. */
function millFlour(ctx) {
  flourSack(ctx, ...iso(0.32, MILL.y1 + 0.12), 1, false);
  flourSack(ctx, ...iso(0.64, MILL.y1 + 0.15), 1.02, true);
}

/** The mill at work: a haze of flour in the doorway, and a basket of wheat waiting its turn. */
function millDust(ctx) {
  const [x, y] = iso(-0.03, MILL.y1 + 0.02);
  for (const [dx, dy, r, a] of [[-0.6, -3.4, 3, 0.5], [1.8, -5.6, 2.4, 0.42], [3.6, -8.6, 2, 0.3], [-2.4, -6.6, 2, 0.3]]) soft(ctx, x + dx, y + dy, r, r * 0.8, '#fffaf0', a, 0.8);
  const [bx, by] = iso(0.42, MILL.y1 + 0.14);
  basket(ctx, bx, by, 1);
}

/** A willow basket heaped with wheat ears. */
function basket(ctx, x, y, s) {
  soft(ctx, x + 0.4 * s, y + 0.2 * s, 3.8 * s, 1.2 * s, '#173d17', 0.42, 0.4);
  gouache(ctx, dense([[-2.7, 0], [-3.5, -3.6], [3.5, -3.6], [2.7, 0]].map(([px, py]) => [x + px * s, y + py * s]), 3), { base: '#b98450', light: '#dcae74', lightAt: [0.25, 0.3], shade: '#6e4626', shadeAlpha: 0.6, rim: '#5e3b21', rimWidth: 0.4 * s, rimSoft: 0.15 });
  for (const k of [-0.8, -1.8, -2.8]) line(ctx, curve(x - 3 * s, y + k * s, x, y + (k + 0.5) * s, x + 3 * s, y + k * s, 8), '#7a4e2b', 0.28 * s, 0.7);
  const r = rng(77);
  for (let i = 0; i < 9; i++) {
    const [ex, ey] = [x + (i - 4) * 0.72 * s, y - (4.2 + Math.sin((i / 8) * Math.PI) * 1.6 + r() * 0.5) * s];
    gouache(ctx, wobblyEllipse(ex, ey, 0.62 * s, 1.5 * s, 5, 0.06, 12, (i - 4) * 0.16), { base: '#e3b34a', light: '#fbe39a', lightAt: [0.35, 0.25], shade: '#a8772a', shadeAlpha: 0.6 });
  }
}

// ---- what is baked and ground, painted large for the bubble over Hevalo and the cards ----

/** Three loaves on a cloth. */
function goodBread(ctx) {
  ctx.translate(0, -12);
  soft(ctx, 1.5, 8, 30, 10, '#4a3320', 0.28, 2);
  loaf(ctx, -9, 4, 20, 601);
  loaf(ctx, 12, 2, 19, 602);
  loaf(ctx, 1, -5, 21, 603);
}

/** An open sack of flour, its mouth rolled down over the cloth, a wooden scoop standing in the heap. */
function goodFlour(ctx) {
  soft(ctx, 2, 0, 24, 7, '#4a3320', 0.3, 2);
  const body = [...curve(-15, -40, -24, -22, -20.5, -3, 12), ...curve(-20.5, -3, -10, 4.6, 0, 4.4, 8), ...curve(0, 4.4, 11, 4.4, 20.5, -3, 8), ...curve(20.5, -3, 24.5, -22, 15, -40, 12)];
  gouache(ctx, body, { base: '#e8d5aa', light: '#fdf3d8', lightAt: [0.28, 0.32], lightSize: 0.7, shade: '#a98a5a', shadeAlpha: 0.75, rim: '#7a5c34', rimWidth: 1, rimSoft: 0.4, rimAlpha: 0.75, mottle: ['#f1e2bd', '#cfb581'], mottleSize: 5, seed: 12 });
  ctx.save();
  trace(ctx, body);
  ctx.clip();
  // folds falling from the rolled mouth, and a woven red band low on the cloth
  for (const [x, lean, w, a] of [[-11, -5, 3, 0.3], [-3, -2, 2.2, 0.22], [6, 2.5, 3, 0.3], [12.5, 6, 3.4, 0.4]]) line(ctx, curve(x, -34, x + lean * 0.4, -24, x + lean, -1, 12), '#8f7040', w, a);
  for (const [y, w, colour] of [[-11, 3.4, '#a8382c'], [-14.2, 0.8, '#a8382c'], [-7.8, 0.8, '#a8382c']]) line(ctx, curve(-24, y - 2.6, 0, y + 5.6, 24, y - 2.6, 20), colour, w, 0.9);
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    const [x, y] = [-20 + u * 40, -13.3 + Math.sin(u * Math.PI) * 4];
    shape(ctx, [[x - 1.5, y + 2], [x, y + 0.7], [x + 1.5, y + 2], [x, y + 3.3]]);
    ctx.fillStyle = '#f6e7c3';
    ctx.fill();
  }
  ctx.restore();
  gouache(ctx, wobblyEllipse(0, -40, 17.6, 7.2, 7, 0.02, 40), { base: '#dcc695', light: '#fdf3d8', lightAt: [0.25, 0.6], shade: '#a98a5a', shadeAlpha: 0.6, rim: '#7a5c34', rimWidth: 1, rimSoft: 0.4, rimAlpha: 0.75 });
  const heap = [...curve(-14.4, -40.6, -9, -54, 0.6, -54.4, 12), ...curve(0.6, -54.4, 10, -54, 14.4, -40.6, 12), ...curve(14.4, -40.6, 0, -33.4, -14.4, -40.6, 14)];
  gouache(ctx, heap, { base: '#f8f3e6', light: '#ffffff', lightAt: [0.3, 0.3], lightSize: 0.7, shade: '#d3c5a4', shadeAlpha: 0.6, rim: '#d3c5a4', rimWidth: 0.8, rimSoft: 0.4 });
  stroke(ctx, [[5.4, -51], [17.6, -66]], '#6e4626', 3.6);
  stroke(ctx, [[5, -51.4], [17.1, -66.3]], '#c08d58', 1.6);
  gouache(ctx, wobblyEllipse(3.6, -49.2, 5, 3.2, 9, 0.03, 26, -0.75), { base: '#b98450', light: '#dcae74', rim: '#5e3b21', rimWidth: 0.7, rimSoft: 0.25 });
  gouache(ctx, wobblyEllipse(2.6, -48.6, 5, 3, 9, 0.05, 26, -0.3), { base: '#f8f3e6', light: '#ffffff' });
}

/** Festival biscuits on a blue-rimmed plate. */
function goodKulice(ctx) {
  ctx.translate(0, -10);
  soft(ctx, 1, 6, 32, 12, '#4a3320', 0.28, 2);
  gouache(ctx, wobblyEllipse(0, 1.8, 31, 14.5, 3, 0.008, 60), { base: '#b9c6cc', rim: '#7f929b', rimWidth: 0.8, rimSoft: 0.3 });
  gouache(ctx, wobblyEllipse(0, 0, 31, 14.5, 3, 0.008, 60), { base: '#f6f3ea', light: '#ffffff', shade: '#cfd6d6', shadeAlpha: 0.6, rim: '#2f6d8c', rimWidth: 2.6, rimSoft: 0.3, rimAlpha: 0.95 });
  [[-14, 0], [0, 5.4], [14, 0.4], [0, -5], [-6.6, -7.6], [7.4, -7.4], [0, -11.4]].sort((a, b) => a[1] - b[1]).forEach(([x, y], i) => biscuit(ctx, x, y - 2.4, 4.1, 620 + i));
}

/** A sheaf of wheat tied with red wool. */
function goodWheat(ctx) {
  const r = rng(640);
  soft(ctx, 1, -1, 17, 5, '#4a3320', 0.28, 1.6);
  const stalks = Array.from({ length: 22 }, (_, i) => ({ t: (i / 21) * 2 - 1, k: r() })).sort((a, b) => a.k - b.k);
  for (const { t, k } of stalks) {
    const [fx, tx, ty] = [-t * 11, t * 23, -62 - k * 9 + Math.abs(t) * 13];
    stroke(ctx, curve(fx, -1 + k * 2, t * 2.4, -25, tx, ty, 14), k < 0.5 ? '#c79a3a' : '#e6c263', 1.5);
    const a = t * 0.42;
    for (let g = 0; g < 5; g++) for (const side of [-1, 1]) gouache(ctx, wobblyEllipse(tx + Math.sin(a) * g * 3 + side * 1.5, ty - g * 3 + Math.sin(a) * side, 1.5, 2.6, 5, 0.05, 12, a + side * 0.42), { base: '#e3b34a', light: '#fbe39a', lightAt: [0.35, 0.25], shade: '#a8772a', shadeAlpha: 0.6 });
    for (const d of [-0.16, 0.02, 0.2]) stroke(ctx, [[tx + Math.sin(a) * 14, ty - 14], [tx + Math.sin(a + d) * 24, ty - 14 - Math.cos(a + d) * 11]], '#f0d486', 0.5);
  }
  for (const [dy, w] of [[-26.6, 1.5], [-24.8, 1.5], [-23, 1.5]]) stroke(ctx, curve(-5.4, dy, 0, dy + 1.6, 5.4, dy, 8), '#a8382c', w);
  stroke(ctx, curve(1, -24, 6, -21, 8.4, -15.6, 8), '#a8382c', 1.2);
  stroke(ctx, curve(0, -24, 1.6, -18, 0.6, -13.6, 8), '#a8382c', 1.2);
}

/** One field stone, as it is brought to a building. */
function laidStone(ctx) {
  fieldStone(ctx, 0, 0, 5.6, 3, FIELD[2], 300);
}

const steps = (name, last, paint, body) => Object.fromEntries(Array.from({ length: last + 1 }, (_, k) => [`${name}-${k}`, Object.assign(paint(k), k === 0 ? { flat: true } : { casts: body(k) })]));

/** What stands on the meadow at every stone, what is laid over it while it works, and the goods by themselves. */
export const BUILD_PICTURES = {
  ...steps('oven', OVEN_STONES, oven, ovenBody),
  ...steps('mill', MILL_STONES, mill, millBody),
  'build-fire': Object.assign(ovenFire, { flat: true }),
  'build-bread': Object.assign(ovenBread, { flat: true }),
  'build-kulice': Object.assign(ovenBiscuits, { flat: true }),
  'build-flour': Object.assign(millFlour, { flat: true }),
  'build-dust': Object.assign(millDust, { flat: true }),
  'build-stone': Object.assign(laidStone, { flat: true }),
  'good-bread': Object.assign(goodBread, { flat: true }),
  'good-flour': Object.assign(goodFlour, { flat: true }),
  'good-kulice': Object.assign(goodKulice, { flat: true }),
  'good-wheat': Object.assign(goodWheat, { flat: true }),
};
