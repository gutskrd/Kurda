// The three places on the meadow beside the garden, each with one of the app's characters: Xezo's old oak hut, which
// keeps what the learner has not set out yet; Hamo's market stall under a striped awning; and the old apple tree where
// Hevalo stands. They are built of the well's oak and shingles, square to the grid, and the characters are the app's own
// drawings, so they look as they do everywhere else.
import { rng, soft, stroke, curve } from './painter.js';
import { paintTree, leaf } from './trees.js';
import { iso } from './iso.js';
import { INK, STAVES, SHINGLES, FIELD, mix, lantern } from './well.js';

/** The characters, loaded once from the app's own drawings before anything is painted. */
const cast = {};

/** Loads each character's drawing, served beside the painter as an SVG file. */
export async function loadCast(base) {
  for (const id of ['hevalo', 'hamo', 'xezo']) {
    const image = new Image();
    image.src = `${base}/${id}.svg`;
    await image.decode();
    cast[id] = image;
  }
}

/** A character standing on the foot at (x, y), `h` units tall, with a soft shade on the grass under them. */
function figure(g, id, x, y, h) {
  const image = cast[id];
  if (!image) throw new Error(`${id} is not loaded`);
  const w = (h * image.width) / image.height;
  soft(g, x + 0.6, y + 0.2, w * 0.5, 1.3, '#173d27', 0.45, 0.6);
  g.save();
  g.imageSmoothingQuality = 'high';
  g.drawImage(image, x - w / 2, y - h, w, h);
  g.restore();
}

/** Traces a closed path through points. */
function shape(g, pts) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

function inked(g, fill, width = 0.22) {
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.stroke();
}

/** A quad on a wall: from a to b along the wall's run (x or y in squares), from z0 to z1 up it. */
const onWall = (side, at) => (a, b, z0, z1) =>
  side === 'left' ? [iso(a, at, z0), iso(b, at, z0), iso(b, at, z1), iso(a, at, z1)] : [iso(at, a, z0), iso(at, b, z0), iso(at, b, z1), iso(at, a, z1)];

/**
 * A wall of upright oak boards like the well's staves, each its own shade, its grain drawn up it, over a course of
 * fieldstone. `top(a)` is how high the wall stands at each point along it, so a gable end rises to its peak.
 */
function boards(g, side, at, [from, to], top, r, { lit, count, footing = 2.4 }) {
  const quad = onWall(side, at);
  for (let i = 0; i < count; i++) {
    const a = from + ((to - from) * i) / count;
    const b = from + ((to - from) * (i + 1)) / count;
    const pts = [iso(...(side === 'left' ? [a, at] : [at, a]), footing), iso(...(side === 'left' ? [b, at] : [at, b]), footing)];
    const steps = 4;
    for (let k = steps; k >= 0; k--) {
      const s = b + ((a - b) * (steps - k)) / steps;
      pts.push(iso(...(side === 'left' ? [s, at] : [at, s]), top(s)));
    }
    shape(g, pts);
    g.fillStyle = mix(STAVES[(i * 7) % STAVES.length], lit + (r() - 0.5) * 0.08);
    g.fill();
    // old oak goes silver in patches, where the sun and rain have had it longest
    g.fillStyle = `rgba(190, 184, 166, ${(0.06 + r() * 0.18).toFixed(2)})`;
    g.fill();
    g.strokeStyle = 'rgba(58, 32, 14, 0.55)';
    g.lineWidth = 0.16;
    g.stroke();
    g.strokeStyle = 'rgba(70, 40, 18, 0.28)';
    g.lineWidth = 0.1;
    for (const t of [0.35, 0.7]) {
      const s = a + (b - a) * (t + (r() - 0.5) * 0.1);
      const [x0, y0] = iso(...(side === 'left' ? [s, at] : [at, s]), footing + 0.6 + r() * 1.5);
      const [, y1] = iso(...(side === 'left' ? [s, at] : [at, s]), top(s) - 0.8 - r() * 2);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + (r() - 0.5) * 0.15, y1);
      g.stroke();
    }
    // a knot here and there in an old board
    if (r() < 0.3) {
      const [kx, ky] = iso(...(side === 'left' ? [(a + b) / 2, at] : [at, (a + b) / 2]), footing + 3 + r() * 8);
      g.beginPath();
      g.ellipse(kx, ky, 0.35, 0.55, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(70, 40, 18, 0.45)';
      g.fill();
    }
  }
  // the footing: rounded fieldstones mortared along the wall's foot
  const per = 7;
  for (let i = 0; i < per; i++) {
    const a = from + ((to - from) * (i + (r() - 0.5) * 0.1)) / per;
    const b = from + ((to - from) * (i + 1)) / per;
    shape(g, quad(a, b, 0, footing));
    g.fillStyle = mix(FIELD[i % FIELD.length], lit * 0.6 - 0.12 + (r() - 0.5) * 0.08);
    g.fill();
    g.strokeStyle = 'rgba(70, 64, 54, 0.8)';
    g.lineWidth = 0.18;
    g.stroke();
  }
}

/** Shingles laid in courses over a roof slope given as a point at (s along the ridge, t from eave 0 to ridge 1). */
function shingles(g, at, [s0, s1], courses, r, lit) {
  const across = 0.11;
  for (let k = 0; k < courses; k++) {
    const t0 = k / courses;
    const t1 = (k + 1.25) / courses;
    const offset = k % 2 ? across / 2 : 0;
    for (let s = s0 - across + offset; s < s1; s += across) {
      const [a, b] = [Math.max(s0, s + 0.004), Math.min(s1, s + across - 0.004)];
      if (b <= a) continue;
      const pts = [at(a, Math.min(1, t1)), at(b, Math.min(1, t1)), at(b, t0), at(a, t0)];
      shape(g, pts);
      const shade = lit + (-(s - s0) / (s1 - s0)) * 0.08 + (r() - 0.5) * 0.1 + t0 * 0.05;
      g.fillStyle = mix(SHINGLES[Math.floor(r() * SHINGLES.length)], shade);
      g.fill();
      g.strokeStyle = 'rgba(45, 24, 10, 0.7)';
      g.lineWidth = 0.13;
      g.stroke();
      // moss gathers on an old roof's lower courses
      if (k < 2 && r() < 0.22) {
        const [mx, my] = at((a + b) / 2, t0 + 0.02);
        soft(g, mx, my - 0.3, 0.9, 0.35, '#6f8f3e', 0.55, 0.15);
      }
    }
  }
}

/**
 * Xezo's hut: an old oak cabin under a mossy shingled roof, its door open on the dim shelves inside, a lantern by the
 * door and geraniums in a box under the window on its gable end. Xezo stands beside the door.
 */
export function hut(ctx) {
  const r = rng(910);
  const [x0, x1, y0, y1] = [-0.62, 0.62, -0.5, 0.5];
  const [E, R] = [21, 35];
  // the eaves reach past the walls; the gable end only a little, as the back slope shows there edge-on
  const [oh, end] = [0.09, 0.04];
  // each slope is one plane from the ridge down over the wall's top, so the roof rests on the gable all along it
  const eave = R - ((R - E) / y1) * (y1 + oh);
  soft(ctx, 2, 1.5, 30, 9, '#1d4a1d', 0.32, 1.4);
  // the far slope, which shows only past the gable's back edge
  const far = (s, t) => iso(s, (1 - t) * (y0 - oh), eave + t * (R - eave));
  shape(ctx, [far(x0 - oh, 1), far(x1 + end, 1), far(x1 + end, 0), far(x0 - oh, 0)]);
  inked(ctx, mix(SHINGLES[3], -0.25), 0.2);
  ctx.save();
  shape(ctx, [far(x0 - oh, 1), far(x1 + end, 1), far(x1 + end, 0), far(x0 - oh, 0)]);
  ctx.clip();
  shingles(ctx, far, [x0 - oh, x1 + end], 7, r, -0.3);
  ctx.restore();
  // the gable end, in the shade, rising to the ridge, with its window and flower box
  const gable = (y) => E + (R - E) * (1 - Math.abs(y) / y1);
  boards(ctx, 'right', x1, [y1, y0], (y) => Math.max(E, Math.min(R - 0.5, gable(y))), r, { lit: -0.22, count: 8 });
  window(ctx, x1, [0.12, -0.18], [9, 14.5], r);
  // the long wall in the light, with the door
  boards(ctx, 'left', y1, [x0, x1], () => E, r, { lit: 0.08, count: 10 });
  door(ctx, y1, [-0.42, -0.08], 15.5, r);
  // corner posts
  for (const [x, y] of [[x0, y1], [x1, y1], [x1, y0]]) {
    const [px, py] = iso(x, y, 0);
    const [, top] = iso(x, y, E);
    shape(ctx, [[px - 0.7, py], [px - 0.7, top], [px + 0.7, top], [px + 0.7, py]]);
    const wood = ctx.createLinearGradient(px - 0.7, 0, px + 0.7, 0);
    wood.addColorStop(0, '#b98450');
    wood.addColorStop(1, '#6e4626');
    inked(ctx, wood, 0.18);
  }
  ivy(ctx, ...iso(x0, y1, 0), E + 1, r);
  // the near slope of the roof, from the eave over the door up to the ridge
  const near = (s, t) => iso(s, (1 - t) * (y1 + oh), eave + t * (R - eave));
  soft(ctx, ...iso(0, y1, E - 2), 22, 1.5, '#2a1a0e', 0.3, 0.6);
  shape(ctx, [near(x0 - oh, 0), near(x1 + end, 0), near(x1 + end, 1), near(x0 - oh, 1)]);
  inked(ctx, '#5e3b22', 0.24);
  ctx.save();
  shape(ctx, [near(x0 - oh, 0), near(x1 + end, 0), near(x1 + end, 1), near(x0 - oh, 1)]);
  ctx.clip();
  shingles(ctx, near, [x0 - oh, x1 + end], 7, r, 0.05);
  ctx.restore();
  // the barge boards up the gable's two edges, and the ridge log with its cut end
  ctx.lineCap = 'round';
  for (const [w, colour] of [[1.9, INK], [1.45, '#8f6038'], [0.5, '#a97a4c']]) {
    ctx.beginPath();
    ctx.moveTo(...iso(x1 + end, y1 + oh, eave));
    ctx.lineTo(...iso(x1 + end, 0, R));
    ctx.lineTo(...iso(x1 + end, y0 - oh, eave));
    ctx.strokeStyle = colour;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  const [ra, rb] = [iso(x0 - oh - 0.03, 0, R), iso(x1 + end + 0.03, 0, R)];
  shape(ctx, [[ra[0], ra[1] - 0.8], [rb[0], rb[1] - 0.8], [rb[0], rb[1] + 0.7], [ra[0], ra[1] + 0.7]]);
  const log = ctx.createLinearGradient(0, rb[1] - 0.8, 0, rb[1] + 0.7);
  log.addColorStop(0, '#b07a48');
  log.addColorStop(1, '#5e3b21');
  inked(ctx, log, 0.2);
  ctx.beginPath();
  ctx.ellipse(rb[0], rb[1] - 0.05, 0.45, 0.75, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#d6ae78';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.14;
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const [mx, my] = iso(x0 - oh + (x1 - x0 + 2 * oh) * (0.08 + r() * 0.84), 0, R);
    soft(ctx, mx, my - 0.5, 0.9 + r() * 0.8, 0.45, '#6f8f3e', 0.7, 0.2);
  }
  // a stovepipe from the far slope, a thread of smoke
  const [cx, cy] = iso(-0.3, -0.18, R - 3);
  shape(ctx, [[cx - 1, cy], [cx - 1, cy - 6], [cx + 1, cy - 6], [cx + 1, cy]]);
  inked(ctx, '#55504a', 0.18);
  shape(ctx, [[cx - 1.4, cy - 6], [cx - 1.4, cy - 7], [cx + 1.4, cy - 7], [cx + 1.4, cy - 6]]);
  inked(ctx, '#3f3a36', 0.16);
  for (let i = 0; i < 4; i++) soft(ctx, cx + 1 + i * 1.6, cy - 9 - i * 3.2, 1.6 + i * 0.7, 1.2 + i * 0.5, '#f4f1ea', 0.32 - i * 0.06, 0.5);
  // the lantern on its bracket beside the door, the stone step, and a sack and a pot set out by the wall
  lantern(ctx, ...iso(-0.06, y1 + 0.02, 15));
  const [sx, sy] = iso(-0.25, y1 + 0.1, 0);
  shape(ctx, [[sx - 5, sy - 0.4], [sx + 3.6, sy - 2.2], [sx + 5, sy - 1.4], [sx - 3.6, sy + 0.6]]);
  inked(ctx, '#bdb5a0', 0.18);
  sack(ctx, ...iso(-0.62, y1 + 0.22, 0), r);
  pot(ctx, ...iso(-0.55, y1 + 0.45, 0));
  // Xezo, beside her open door
  figure(ctx, 'xezo', ...iso(0.3, y1 + 0.34, 0), 24);
}

/** The door, open inward on the hut's dim inside: shelves of pots and seed jars, a hoe against the wall. */
function door(g, at, [a, b], high, r) {
  const quad = onWall('left', at);
  shape(g, quad(a, b, 2.4, high));
  g.fillStyle = '#2b1b10';
  g.fill();
  g.save();
  shape(g, quad(a, b, 2.4, high));
  g.clip();
  // the shelves inside, lit faintly from the doorway
  for (const z of [6, 10.5]) {
    shape(g, quad(a, b, z, z + 0.5));
    g.fillStyle = '#6e4a2c';
    g.fill();
    for (let k = 0; k < 4; k++) {
      const s = a + (b - a) * (0.15 + k * 0.22);
      const [jx, jy] = iso(s, at, z + 0.5);
      g.beginPath();
      g.ellipse(jx, jy - 1.1, 0.8, 1.2, 0, 0, Math.PI * 2);
      g.fillStyle = ['#a8693c', '#7f9a6a', '#c9a35a', '#8a5a3a'][k];
      g.fill();
    }
  }
  const light = g.createLinearGradient(...iso(a, at, 0), ...iso(b, at, 0));
  light.addColorStop(0, 'rgba(255, 214, 150, 0.22)');
  light.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = light;
  shape(g, quad(a, b, 2.4, high));
  g.fill();
  g.restore();
  // the frame and the lintel
  shape(g, quad(a - 0.03, b + 0.03, high, high + 1.1));
  inked(g, '#7d4f2b', 0.18);
  for (const s of [a - 0.03, b]) {
    shape(g, quad(s, s + 0.03, 2.4, high));
    inked(g, '#8a5a33', 0.14);
  }
  // the door itself, swung half open on its hinges at the left
  const [hx, hy] = iso(a, at, 2.4);
  const [, htop] = iso(a, at, high - 0.2);
  const swing = 5.6;
  shape(g, [[hx, hy], [hx - swing, hy + 2.2], [hx - swing, htop + 2.2], [hx, htop]]);
  inked(g, mix(STAVES[2], 0.12), 0.2);
  g.strokeStyle = 'rgba(58, 32, 14, 0.5)';
  g.lineWidth = 0.13;
  for (let k = 1; k < 3; k++) {
    g.beginPath();
    g.moveTo(hx - (swing * k) / 3, hy + (2.2 * k) / 3);
    g.lineTo(hx - (swing * k) / 3, htop + (2.2 * k) / 3);
    g.stroke();
  }
  for (const t of [0.25, 0.75]) {
    g.beginPath();
    g.moveTo(hx, hy + (htop - hy) * t);
    g.lineTo(hx - swing, hy + 2.2 + (htop - hy) * t);
    g.strokeStyle = '#3f3a36';
    g.lineWidth = 0.45;
    g.stroke();
  }
}

/** A small window on the gable end: four panes, a sill, and a box of red geraniums under it. */
function window(g, at, [a, b], [z0, z1], r) {
  const quad = onWall('right', at);
  shape(g, quad(a, b, z0, z1));
  inked(g, '#6e4a2c', 0.2);
  const inset = 0.025;
  shape(g, quad(a - inset, b + inset, z0 + 0.6, z1 - 0.6));
  const glass = g.createLinearGradient(...iso(at, a, z1), ...iso(at, b, z0));
  glass.addColorStop(0, '#9fc4d2');
  glass.addColorStop(1, '#3d5a6a');
  g.fillStyle = glass;
  g.fill();
  g.strokeStyle = '#6e4a2c';
  g.lineWidth = 0.5;
  g.beginPath();
  g.moveTo(...iso(at, (a + b) / 2, z0 + 0.6));
  g.lineTo(...iso(at, (a + b) / 2, z1 - 0.6));
  g.moveTo(...iso(at, a - inset, (z0 + z1) / 2));
  g.lineTo(...iso(at, b + inset, (z0 + z1) / 2));
  g.stroke();
  // the flower box
  shape(g, [iso(at + 0.04, a + 0.03, z0 - 2.4), iso(at + 0.04, b - 0.03, z0 - 2.4), iso(at + 0.04, b - 0.03, z0), iso(at + 0.04, a + 0.03, z0)]);
  inked(g, '#9a5f34', 0.18);
  for (let k = 0; k < 7; k++) {
    const s = a + (b - a) * (k / 6);
    const [fx, fy] = iso(at + 0.05, s, z0 + 0.4 + r() * 0.8);
    leaf(g, fx + (r() - 0.5), fy + 0.4, 2.2, -Math.PI / 2 + (r() - 0.5) * 1.6, 0.45, '#3f8a34', '#9ccd58');
    soft(g, fx, fy - 0.6, 0.8, 0.7, k % 3 ? '#d8312b' : '#ef6a5a', 1, 0.12);
  }
}

/** Ivy grown up the hut's corner from the grass, one stem wandering up to the eave in leaves of two greens. */
function ivy(g, x, y, high, r) {
  const pts = [];
  for (let k = 0; k <= 10; k++) pts.push([x + Math.sin(k * 1.3) * 0.7 + (r() - 0.5) * 0.3, y - (high * k) / 10]);
  stroke(g, pts, '#4d3a22', 0.3);
  pts.forEach(([px, py], k) => {
    for (const side of [-1, 1]) {
      if (r() < 0.25) continue;
      const len = 2.2 - (k / 10) * 0.8;
      leaf(g, px + side * 0.3, py, len, -Math.PI / 2 + side * (0.9 + r() * 0.5), 0.6, '#2f6a2a', k % 2 ? '#7fb24a' : '#5f9a3c');
    }
  });
}

/** A tied sack of seed, slumped against the wall. */
function sack(g, x, y, r) {
  shape(g, [[x - 2.6, y], [x - 3, y - 3.2], [x - 1.4, y - 5.2], [x + 1.2, y - 5.4], [x + 2.8, y - 3.4], [x + 2.6, y]]);
  const cloth = g.createLinearGradient(x - 3, 0, x + 3, 0);
  cloth.addColorStop(0, '#e3cf9c');
  cloth.addColorStop(1, '#a88d5c');
  inked(g, cloth, 0.18);
  stroke(g, curve(x - 1.2, y - 5.1, x, y - 4.4, x + 1, y - 5.2, 6), '#7a5a32', 0.35);
  soft(g, x + (r() - 0.5), y - 6, 1.4, 0.7, '#d9b46a', 0.9, 0.2);
}

/** A clay pot of herbs. */
function pot(g, x, y) {
  shape(g, [[x - 1.8, y - 3.4], [x + 1.8, y - 3.4], [x + 1.3, y], [x - 1.3, y]]);
  inked(g, '#c46238', 0.18);
  for (let k = 0; k < 5; k++) leaf(g, x - 1.2 + k * 0.6, y - 3.4, 2.4, -Math.PI / 2 + (k - 2) * 0.35, 0.45, '#3f8a34', '#9ccd58');
}

/** The awning's stripes, dyed like a kilim's wool: madder red and cream, with a band of saffron. */
const STRIPES = ['#a8382c', '#efe2c0', '#a8382c', '#efe2c0', '#a8382c', '#d49a35', '#a8382c', '#efe2c0', '#a8382c'];

/**
 * Hamo's market stall: an oak counter on four posts under a striped awning with a scalloped edge, crates of tomatoes,
 * apricots and cabbages on the counter, sacks of seed beside it, and Hamo out in front at its corner.
 */
export function market(ctx) {
  const r = rng(920);
  const [x0, x1, y0, y1] = [-0.6, 0.6, -0.42, 0.36];
  const [counter, front, back] = [8, 25, 28.5];
  soft(ctx, 1.5, 1.4, 28, 8.5, '#1d4a1d', 0.32, 1.4);
  // the back posts and the cloth hung between them
  const posts = (y, top) => {
    for (const x of [x0 + 0.04, x1 - 0.04]) {
      const [px, py] = iso(x, y, 0);
      const [, head] = iso(x, y, top);
      shape(ctx, [[px - 0.65, py], [px - 0.65, head], [px + 0.65, head], [px + 0.65, py]]);
      const wood = ctx.createLinearGradient(px - 0.65, 0, px + 0.65, 0);
      wood.addColorStop(0, '#b98450');
      wood.addColorStop(1, '#6e4626');
      inked(ctx, wood, 0.16);
    }
  };
  posts(y0, back);
  shape(ctx, [iso(x0 + 0.04, y0, back - 1), iso(x1 - 0.04, y0, back - 1), iso(x1 - 0.04, y0, 9), iso(x0 + 0.04, y0, 9)]);
  inked(ctx, '#8a3a2e', 0.16);
  // the counter: an oak box, its front boards in the light, its end in the shade, its top a worn plank
  const run = (side, at, [a, b], lit, count) => {
    for (let i = 0; i < count; i++) {
      const s0 = a + ((b - a) * i) / count;
      const s1 = a + ((b - a) * (i + 1)) / count;
      shape(ctx, onWall(side, at)(s0, s1, 0, counter));
      ctx.fillStyle = mix(STAVES[(i * 5) % STAVES.length], lit + (r() - 0.5) * 0.08);
      ctx.fill();
      ctx.strokeStyle = 'rgba(58, 32, 14, 0.55)';
      ctx.lineWidth = 0.15;
      ctx.stroke();
    }
  };
  run('right', x1, [y1, 0], -0.22, 3);
  run('left', y1, [x0, x1], 0.08, 8);
  shape(ctx, [iso(x0 - 0.03, 0, counter), iso(x1 + 0.03, 0, counter), iso(x1 + 0.03, y1 + 0.04, counter), iso(x0 - 0.03, y1 + 0.04, counter)]);
  inked(ctx, '#c79a62', 0.2);
  shape(ctx, [iso(x0 - 0.03, y1 + 0.04, counter), iso(x1 + 0.03, y1 + 0.04, counter), iso(x1 + 0.03, y1 + 0.04, counter - 0.9), iso(x0 - 0.03, y1 + 0.04, counter - 0.9)]);
  inked(ctx, '#8a5a33', 0.16);
  // what Hamo sells, set out on the counter back to front: crates of tomatoes and apricots, cabbages, potted tulips
  crate(ctx, [-0.54, -0.3], [0.05, 0.32], counter, FRUIT.tomato, r);
  crate(ctx, [-0.25, -0.01], [0.05, 0.32], counter, FRUIT.apricot, r);
  for (const [x, y] of [[0.12, 0.08], [0.25, 0.14], [0.1, 0.26]]) cabbageHead(ctx, ...iso(x, y, counter), r);
  // the tulips stand at the counter's far end, clear of the front post
  tulips(ctx, ...iso(0.39, 0.05, counter), '#d8312b', r);
  tulips(ctx, ...iso(0.52, 0.11, counter), '#f2b928', r);
  // the front posts, the awning over all, and its scalloped edge
  posts(y1, front);
  awning(ctx, [x0 - 0.1, x1 + 0.1], [y0 - 0.06, y1 + 0.14], [back + 0.6, front - 0.6], r);
  // sacks of seed set out on the grass, and Hamo at the stall's corner, where he can be seen
  sack(ctx, ...iso(x1 + 0.2, y1 + 0.05, 0), r);
  sack(ctx, ...iso(x1 + 0.05, y1 + 0.28, 0), r);
  figure(ctx, 'hamo', ...iso(x0 - 0.02, y1 + 0.34, 0), 26);
}

/** Round fruit for the crates: a flat colour, one shade on the side away from the sun and one soft highlight. */
const FRUIT = {
  tomato: { base: '#d8342a', shade: '#8e1d16', light: '#ffb29a', crown: '#3f8a34' },
  apricot: { base: '#ec9036', shade: '#b0561d', light: '#ffd590', crown: '#7a5a32' },
};

/** A slatted crate square to the grid, on x0..x1 by y0..y1 at height z, heaped with fruit over its rim. */
function crate(g, [x0, x1], [y0, y1], z, fruit, r) {
  const high = 2.4;
  // its inside: the two far walls, seen over the near ones
  shape(g, [iso(x0, y0, z + high), iso(x1, y0, z + high), iso(x1, y0, z), iso(x0, y0, z)]);
  inked(g, '#7a5030', 0.12);
  shape(g, [iso(x0, y0, z + high), iso(x0, y1, z + high), iso(x0, y1, z), iso(x0, y0, z)]);
  inked(g, '#5e3c22', 0.12);
  // a layer of fruit, a second in its hollows, back to front so the nearer ones sit over the farther
  const balls = [];
  const n = 3;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      balls.push([x0 + ((x1 - x0) * (i + 0.5)) / n + (r() - 0.5) * 0.012, y0 + ((y1 - y0) * (j + 0.5)) / n + (r() - 0.5) * 0.012, z + high - 0.3]);
    }
  }
  for (let i = 1; i < n; i++) for (let j = 1; j < n; j++) balls.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * j) / n, z + high + 0.9]);
  balls.sort((a, b) => a[0] + a[1] - (b[0] + b[1]) + (a[2] - b[2]) * 0.01);
  for (const [fx, fy, fz] of balls) {
    const [px, py] = iso(fx, fy, fz);
    fruitBall(g, px, py - 1.1, 1.3, fruit, r);
  }
  // the near walls over the fruit's foot, each of two slats with a dark gap between: the front lit, the end in shade
  const wall = (quad, lit) => {
    shape(g, quad(z, z + high));
    g.fillStyle = '#3b2414';
    g.fill();
    for (const [a, b] of [[z, z + 1.05], [z + 1.35, z + high]]) {
      shape(g, quad(a, b));
      inked(g, mix(STAVES[Math.floor(r() * STAVES.length)], lit), 0.12);
    }
  };
  wall((a, b) => [iso(x1, y0, b), iso(x1, y1, b), iso(x1, y1, a), iso(x1, y0, a)], -0.2);
  wall((a, b) => [iso(x0, y1, b), iso(x1, y1, b), iso(x1, y1, a), iso(x0, y1, a)], 0.12);
}

/** One round fruit: a tomato with its green crown, or an apricot with its stalk. */
function fruitBall(g, x, y, rad, f, r) {
  g.save();
  g.beginPath();
  g.arc(x, y, rad, 0, Math.PI * 2);
  g.fillStyle = f.base;
  g.fill();
  g.clip();
  g.beginPath();
  g.arc(x - rad * 0.45, y - rad * 0.4, rad * 1.05, 0, Math.PI * 2);
  g.rect(x + rad * 2, y - rad * 2, -rad * 4, rad * 4);
  g.fillStyle = f.shade;
  g.globalAlpha = 0.55;
  g.fill('evenodd');
  g.restore();
  g.beginPath();
  g.arc(x, y, rad, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(70, 22, 12, 0.55)';
  g.lineWidth = 0.12;
  g.stroke();
  soft(g, x - rad * 0.38, y - rad * 0.42, rad * 0.32, rad * 0.24, f.light, 0.95, 0.12);
  if (f === FRUIT.tomato) {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + r() * 0.3;
      stroke(g, [[x + 0.1, y - rad * 0.78], [x + 0.1 + Math.cos(a) * 0.6, y - rad * 0.78 + Math.sin(a) * 0.3]], f.crown, 0.22);
    }
  } else {
    stroke(g, [[x + 0.1, y - rad * 0.8], [x + 0.3, y - rad * 1.1]], f.crown, 0.2);
  }
}

/** A cabbage on the counter: its outer leaves spread flat around it, and its pale round heart veined from the top. */
function cabbageHead(g, x, y, r) {
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + r() * 0.4;
    g.save();
    g.translate(x, y - 0.8);
    g.scale(1, 0.55);
    leaf(g, 0, 0, 2.7, a, 0.75, '#3e7a36', k % 2 ? '#8cc063' : '#7ab456');
    g.restore();
  }
  const [cx, cy, rad] = [x, y - 2, 1.75];
  g.save();
  g.beginPath();
  g.arc(cx, cy, rad, 0, Math.PI * 2);
  g.fillStyle = '#b8da86';
  g.fill();
  g.clip();
  g.beginPath();
  g.arc(cx - rad * 0.45, cy - rad * 0.45, rad * 1.05, 0, Math.PI * 2);
  g.rect(cx + rad * 2, cy - rad * 2, -rad * 4, rad * 4);
  g.fillStyle = '#5f9442';
  g.globalAlpha = 0.5;
  g.fill('evenodd');
  g.restore();
  for (const a of [-0.9, -0.2, 0.5, 1.2]) stroke(g, curve(cx, cy - rad * 0.7, cx + Math.cos(a) * rad * 0.5, cy - rad * 0.3, cx + Math.cos(a) * rad * 0.9, cy + rad * 0.3, 5), '#7fae5a', 0.16);
  g.beginPath();
  g.arc(cx, cy, rad, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(40, 80, 30, 0.6)';
  g.lineWidth = 0.12;
  g.stroke();
  soft(g, cx - 0.6, cy - 0.7, 0.6, 0.4, '#eef7d6', 0.9, 0.15);
}

/** A clay pot of tulips in bloom, three to a pot, their cups closed the way tulips stand in the morning. */
function tulips(g, x, y, colour, r) {
  shape(g, [[x - 1.5, y - 3], [x + 1.5, y - 3], [x + 1.1, y], [x - 1.1, y]]);
  inked(g, '#c46238', 0.15);
  shape(g, [[x - 1.75, y - 3.55], [x + 1.75, y - 3.55], [x + 1.75, y - 2.9], [x - 1.75, y - 2.9]]);
  inked(g, '#d47a48', 0.13);
  leaf(g, x - 0.5, y - 3.5, 2.6, -Math.PI / 2 - 0.5, 0.45, '#3f8a34', '#9ccd58');
  leaf(g, x + 0.5, y - 3.5, 2.4, -Math.PI / 2 + 0.55, 0.45, '#3f8a34', '#9ccd58');
  for (const dx of [-0.6, 0.1, 0.75]) {
    const [tx, ty] = [x + dx * 1.5, y - 7.2 - r() * 1.1];
    stroke(g, curve(x + dx, y - 3.5, x + dx * 1.3, (y - 3.5 + ty) / 2, tx, ty + 1, 4), '#4f8a34', 0.26);
    g.beginPath();
    g.moveTo(tx - 0.8, ty - 0.9);
    g.lineTo(tx - 0.4, ty - 0.2);
    g.lineTo(tx, ty - 1.1);
    g.lineTo(tx + 0.4, ty - 0.2);
    g.lineTo(tx + 0.8, ty - 0.9);
    g.quadraticCurveTo(tx + 0.9, ty + 1.1, tx, ty + 1.1);
    g.quadraticCurveTo(tx - 0.9, ty + 1.1, tx - 0.8, ty - 0.9);
    g.closePath();
    inked(g, colour, 0.12);
    soft(g, tx - 0.3, ty, 0.25, 0.45, '#ffffff', 0.35, 0.1);
  }
}

/** The awning: a woven cloth from the back posts down to the front ones, striped front to back, its edge scalloped. */
function awning(g, [s0, s1], [ya, yb], [za, zb], r) {
  const at = (s, t) => iso(s, ya + (yb - ya) * t, za + (zb - za) * t);
  const stripes = 9;
  for (let i = 0; i < stripes; i++) {
    const a = s0 + ((s1 - s0) * i) / stripes;
    const b = s0 + ((s1 - s0) * (i + 1)) / stripes;
    shape(g, [at(a, 0), at(b, 0), at(b, 1), at(a, 1)]);
    g.fillStyle = mix(STRIPES[i % STRIPES.length], 0.04 - (i / stripes) * 0.14 + (r() - 0.5) * 0.04);
    g.fill();
  }
  // the cloth sags a little between the posts, and the sun lies on its left
  const sun = g.createLinearGradient(...at(s0, 0.5), ...at(s1, 0.5));
  sun.addColorStop(0, 'rgba(255, 236, 190, 0.25)');
  sun.addColorStop(1, 'rgba(40, 20, 30, 0.18)');
  shape(g, [at(s0, 0), at(s1, 0), at(s1, 1), at(s0, 1)]);
  g.fillStyle = sun;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 0.22;
  g.stroke();
  // the scalloped valance along the front edge, its stripes carried down
  const scallops = 9;
  for (let i = 0; i < scallops; i++) {
    const a = s0 + ((s1 - s0) * i) / scallops;
    const b = s0 + ((s1 - s0) * (i + 1)) / scallops;
    const [ax, ay] = at(a, 1);
    const [bx, by] = at(b, 1);
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.lineTo(bx, by + 1.6);
    g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + 4.2, ax, ay + 1.6);
    g.closePath();
    inked(g, mix(STRIPES[i % STRIPES.length], -0.06), 0.16);
    const [mx, my] = [(ax + bx) / 2, (ay + by) / 2 + 1.5];
    shape(g, [[mx, my - 0.8], [mx + 0.7, my], [mx, my + 0.8], [mx - 0.7, my]]);
    g.fillStyle = i % 2 ? '#a8382c' : '#2b2a3a';
    g.fill();
  }
  // the fringe of tassels on the cloth's open end
  for (let i = 0; i <= 6; i++) {
    const [tx, ty] = at(s1, i / 6);
    stroke(g, [[tx, ty], [tx + 0.2, ty + 1.6]], '#efe2c0', 0.35);
  }
}

/**
 * The old apple tree Hevalo stands under: an apple grown wide and bearing, bigger than any in the garden, with a few
 * windfalls in the grass and a basket of picked apples by its foot.
 */
export function orchardTree(ctx) {
  const r = rng(930);
  ctx.save();
  ctx.scale(1.3, 1.3);
  paintTree(ctx, 'apple', 5);
  ctx.restore();
  for (const [x, y] of [[9, 3.2], [13, 1.2], [-16, 4.4], [18, 4]]) {
    ctx.beginPath();
    ctx.ellipse(x, y - 0.9, 1.2, 1.1, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#c92a24';
    ctx.fill();
    soft(ctx, x - 0.4, y - 1.3, 0.4, 0.3, '#ffb29a', 0.9, 0.05);
  }
  basket(ctx, 8, 3, r);
  figure(ctx, 'hevalo', -9, 5, 24);
}

/** A woven basket heaped with apples. */
function basket(g, x, y, r) {
  shape(g, [[x - 4.4, y - 4.2], [x + 4.4, y - 4.2], [x + 3.4, y], [x - 3.4, y]]);
  inked(g, '#b8864a', 0.2);
  g.strokeStyle = 'rgba(90, 58, 26, 0.6)';
  g.lineWidth = 0.18;
  for (let k = 1; k < 4; k++) {
    g.beginPath();
    g.moveTo(x - 4.4 + k * 0.25, y - 4.2 + k * 1.05);
    g.lineTo(x + 4.4 - k * 0.25, y - 4.2 + k * 1.05);
    g.stroke();
  }
  for (let k = 0; k < 6; k++) {
    const ax = x - 3 + (k % 3) * 3 + (k >= 3 ? 1.5 : 0) + (r() - 0.5) * 0.4;
    const ay = y - 4.6 - (k >= 3 ? 1.8 : 0);
    g.beginPath();
    g.ellipse(ax, ay, 1.6, 1.5, 0, 0, Math.PI * 2);
    g.fillStyle = k % 4 === 1 ? '#e0a23a' : '#d0312b';
    g.fill();
    g.strokeStyle = 'rgba(90, 20, 12, 0.55)';
    g.lineWidth = 0.18;
    g.stroke();
    soft(g, ax - 0.5, ay - 0.6, 0.5, 0.35, '#ffd0b8', 0.9, 0.06);
  }
  stroke(g, curve(x - 3.8, y - 4.2, x, y - 10.5, x + 3.8, y - 4.2, 10), '#8a5a2a', 0.6);
}

/** The three places, by the name their picture is known by, and where each stands on the hill. */
export const LANDMARKS = { hut, market, orchard: orchardTree };
