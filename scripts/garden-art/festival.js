// Newroz on the hill: the village fire beside the garden as its wood is gathered, on the night it blazes and in the days
// it glows after; the stone fire bowl kept by everyone who learned through the festival; and the two pieces that came
// with the first Newroz, Kawa's anvil on its stump and a dahol drum. Painted about their foot at (0,0) like the rest.
import { env, rng, gouache, stroke, soft, wobblyEllipse } from './painter.js';
import { iso, material, block, face } from './iso.js';
import { HW, HH } from './ground.js';

/** Bark and split wood for the logs, and the fire's colours from its rim to its white heart. */
const BARK = { base: '#5e3c22', light: '#8f6038', end: '#d9a96e', ring: '#a87443' };
const FLAME = ['#e0501c', '#f68a22', '#ffc43c', '#fff1b4'];
/** How much narrower and shorter each colour of a flame is than the one round it, from the rim in. */
const LAYERS = [[1, 1], [0.78, 0.8], [0.56, 0.6], [0.32, 0.36]];
const IRON = { top: '#7f8791', left: '#5d646d', right: '#3f444c', glint: '#c7ced6', rim: '#23262b', rimWidth: 0.45 };
const STONE = { top: '#e6dfcd', left: '#c2b9a2', right: '#958c77', glint: '#fff8ea', rim: '#5a5344', mottle: ['#f0eadb', '#ada48e'], mottleSize: 2.4 };
const OAK = { top: '#c98d52', left: '#a8703f', right: '#7a4c28', glint: '#e8b67c', rim: '#4a2c14', rimWidth: 0.5 };

/** A circle of `r` squares round the point (x, y) of a square, as it lies on the ground: an ellipse in the scene. */
const ring = (x, y, z, r) => {
  const [cx, cy] = iso(x, y, z);
  return { cx, cy, rx: r * Math.SQRT2 * HW, ry: r * Math.SQRT2 * HH };
};

/**
 * The outline of one tongue of flame: a round foot `w` across at (x, y) rising `h` to a fine tip that leans by `lean`.
 * `seed` sets how it sways, which every colour of it shares; `ripple` waves its edges as a flame's do.
 */
function tongueShape(x, y, w, h, lean, seed, ripple, rippleSeed) {
  const r = rng(seed);
  const sway = r() * Math.PI * 2;
  const r2 = rng(rippleSeed);
  const [left, right] = [r2() * Math.PI * 2, r2() * Math.PI * 2];
  const foot = Math.min(0.34, (w * 0.55) / h);
  const side = (sign, phase) => {
    const pts = [];
    for (let i = 0; i <= 30; i++) {
      const t = i / 30;
      const u = (t - foot) / (1 - foot);
      // a round foot, then sides that swell a little before they draw in to the tip
      let half = t < foot ? Math.sqrt(1 - ((foot - t) / foot) ** 2) : (1 - u) ** 0.9 * (1 + 0.2 * Math.sin(Math.PI * u));
      half *= 1 + ripple * Math.sin(t * Math.PI * 4.6 + phase) * Math.min(1, t * 2.5);
      const mid = x + lean * h * t * t + Math.sin(t * Math.PI * 1.6 + sway) * w * 0.12 * t;
      pts.push([mid + sign * half * w * 0.5, y - t * h]);
    }
    return pts;
  };
  return [...side(-1, left), ...side(1, right).reverse()];
}

/**
 * A fire's flames as one body: each colour is laid over every tongue before the next colour goes on, so the tongues
 * merge into one flame with its colours nested inside it, from the red rim to the pale heart low in its middle.
 */
export function flames(ctx, tongues) {
  LAYERS.forEach(([kw, kh], layer) => {
    for (const t of tongues) {
      const w = t.w * kw;
      const h = t.h * kh;
      const lift = (1 - kw) * t.w * 0.2;
      const pts = tongueShape(t.x, t.y - lift, w, h, t.lean, t.seed, 0.05 + layer * 0.05, t.seed * 7 + layer);
      gouache(ctx, pts, { base: FLAME[layer], light: FLAME[Math.min(3, layer + 1)], lightAt: [0.5, 0.78], lightSize: 0.55, lightAlpha: layer === 3 ? 0.9 : 0.45 });
    }
  });
  // the white heat at the heart of the biggest tongue
  const big = tongues.reduce((a, b) => (b.h > a.h ? b : a));
  soft(ctx, big.x, big.y - big.h * 0.16, big.w * 0.16, big.h * 0.09, '#fffbea', 0.9, 1.2);
}

/** Warm light pooled on the grass round a fire's foot, fading to nothing well inside the picture. */
function pool(ctx, x, y, rx, strength) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.42);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(255, 186, 84, ${0.55 * strength})`);
  g.addColorStop(0.45, `rgba(255, 170, 70, ${0.28 * strength})`);
  g.addColorStop(1, 'rgba(255, 160, 60, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Embers lifting off a fire: small drops of orange drawn out upward, each with a hot heart. */
function sparks(ctx, x, y, spread, rise, count, seed) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const sx = x + (r() - 0.5) * spread;
    const sy = y - rise * (0.2 + r() * 0.8);
    const size = 0.55 + r() * 0.6;
    gouache(ctx, tongueShape(sx, sy, size * 1.3, size * 3.2, (r() - 0.5) * 0.4, 900 + i, 0, 950 + i), { base: '#f47a22', light: '#ffd35a', lightAt: [0.5, 0.75], lightAlpha: 0.8 });
    soft(ctx, sx, sy - size * 0.8, size * 0.35, size * 0.45, '#fff2b0', 1, 0.05);
  }
}

/**
 * A log from (x0, y0) to (x1, y1), `r` thick: bark, a lit ridge along its top and, where it is cut, its pale end. A
 * `charred` log is burnt brown, black toward (x1, y1) where it lay in the coals, with embers glowing in its cracks.
 */
function log(ctx, x0, y0, x1, y1, r, seed, charred = 0) {
  const bark = charred ? '#4a3123' : BARK.base;
  const at = (t, dy = 0) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + dy];
  stroke(ctx, [[x0, y0], [x1, y1]], bark, r * 2, 1);
  stroke(ctx, [[x0, y0 - r * 0.45], [x1, y1 - r * 0.45]], charred ? '#6e4c35' : BARK.light, r * 0.7, 0.85);
  const rr = rng(seed);
  for (let i = 0; i < 3; i++) {
    const t = 0.2 + rr() * 0.6;
    soft(ctx, ...at(t), r * 0.5, r * 0.25, '#2a1a10', 0.35, 0.2);
  }
  if (charred) {
    stroke(ctx, [at(0.5), at(1)], '#241913', r * 2, 0.9 * charred);
    for (let i = 0; i < 3; i++) {
      const t = 0.56 + i * 0.13 + rr() * 0.05;
      stroke(ctx, [at(t, -r * 0.35), at(t + 0.06, -r * 0.2)], '#ff8a2e', r * 0.32, 0.85 * charred);
    }
  }
  gouache(ctx, wobblyEllipse(x0, y0, r * 0.95, r * 0.8, seed, 0.06, 24), { base: charred ? '#6b5444' : BARK.end, light: charred ? '#9a8878' : '#f2c991', lightAlpha: charred ? 0.5 : 0.6, rim: bark, rimWidth: 0.5, rimSoft: 0.2, rimAlpha: 0.8 });
  ctx.save();
  ctx.strokeStyle = charred ? '#3a2a20' : BARK.ring;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 0.22;
  ctx.beginPath();
  ctx.ellipse(x0, y0, r * 0.5, r * 0.4, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** A field stone of the ring round the fire, grey and rounded, lit from the upper left. */
function stone(ctx, x, y, size, seed, lit = 0) {
  gouache(ctx, wobblyEllipse(x, y, size, size * 0.62, seed, 0.12, 20), { base: '#a39d90', light: '#e4dfd2', lightAt: [0.3, 0.25], lightSize: 0.8, lightAlpha: 0.7, shade: '#5b564c', shadeAlpha: 0.5, rim: '#4a463e', rimWidth: 0.4, rimSoft: 0.2, rimAlpha: 0.6 });
  // the side toward the fire warmed by it
  if (lit) soft(ctx, x - Math.sign(x) * size * 0.3, y - size * 0.25, size * 0.6, size * 0.32, '#ffb35c', 0.55 * lit, 0.3);
}

/** The ring of field stones round a fire, its back half or its front, warmed on their inner sides when it burns. */
function stones(ctx, front, lit) {
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const y = Math.sin(a) * 12.5 + 1.5;
    if (y > 1.5 === front) stone(ctx, Math.cos(a) * 25, y, 2.6 + ((i * 7) % 5) * 0.25, 800 + i, lit);
  }
}

/**
 * The logs of a fire burnt down into a star round its heart, cut ends out and their inner ends charred in the coals,
 * the ones at the back laid first. `length` is how far they reach, `burnt` how far the fire has eaten them.
 */
function star(ctx, length, burnt) {
  const r = rng(91);
  const logs = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4 + (r() - 0.5) * 0.25;
    const reach = length * (0.85 + r() * 0.25);
    logs.push({ x: Math.cos(a) * reach, y: Math.sin(a) * reach * 0.5 + 1.5, a, seed: 320 + i });
  }
  for (const l of logs.sort((p, q) => p.y - q.y)) log(ctx, l.x, l.y, l.x * 0.12, -2.4 + l.y * 0.1, 2.5, l.seed, burnt);
  // the coals glowing in the heart of the star
  soft(ctx, 0, 0.5, length * 0.42, length * 0.17, '#ff6a1e', 0.75, 1);
  soft(ctx, 0, 0.2, length * 0.24, length * 0.09, '#ffc24a', 0.8, 0.6);
}

/** The fire's logs leant together into a cone `height` tall inside its ring of field stones, the back ones first, brush packed round their feet. */
function pile(ctx, height) {
  const r = rng(77);
  stones(ctx, false, 0);
  const top = [(r() - 0.5) * 2, -height];
  const feet = [];
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + 0.25;
    feet.push({ x: Math.cos(a) * (18 + r() * 3), y: Math.sin(a) * 9 + 1.5, a, short: i % 4 === 1 });
  }
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2;
    const x = Math.cos(a) * (13 + r() * 6);
    const y = Math.sin(a) * (6.5 + r() * 2.6) + 1.5;
    stroke(ctx, [[x, y], [x * 0.7 + (r() - 0.5) * 4, y - 4 - r() * 7]], r() < 0.5 ? '#7a5a36' : '#94703f', 0.55, 0.95);
  }
  for (const f of [...feet].sort((p, q) => p.y - q.y)) {
    const reach = f.short ? 0.62 : 0.94 + r() * 0.06;
    const tx = f.x + (top[0] - f.x) * reach;
    const ty = f.y + (top[1] - f.y) * reach;
    log(ctx, f.x, f.y, tx, ty, 2.3 + r() * 0.6, 300 + Math.round(f.a * 10));
  }
  stones(ctx, true, 0);
}

/** The fire's wood gathered beside the garden before Newroz: a tall cone of logs in its ring of stones, not yet lit, split logs stacked by it. */
export function fireWood(ctx) {
  pile(ctx, 48);
  for (let i = 0; i < 3; i++) log(ctx, 30 + i * 1.6, 9 - i * 3.4, 44 + i * 1.6, 14.6 - i * 3.4, 2.1, 400 + i);
  log(ctx, 32, 5.6, 45, 10.8, 2.1, 404);
}

/** The fire on Newroz night: one tall flame of many tongues over its logs in their ring of stones, embers lifting off it. */
export function fireBlaze(ctx) {
  pool(ctx, 0, 1.5, 44, 1);
  stones(ctx, false, 1);
  star(ctx, 19, 0);
  flames(ctx, [
    { x: -9, y: 0.5, w: 19, h: 42, lean: -0.24, seed: 4 },
    { x: 9.5, y: 1, w: 18, h: 38, lean: 0.24, seed: 5 },
    { x: -3.5, y: 1.5, w: 24, h: 58, lean: -0.08, seed: 2 },
    { x: 1, y: 2.5, w: 34, h: 74, lean: 0.06, seed: 3 },
  ]);
  stones(ctx, true, 1);
  sparks(ctx, 1, -64, 30, 30, 9, 6);
}

/** The fire in the days after Newroz: its logs burnt short in their ring, glowing at their ends, small flames over the coals. */
export function fireGlow(ctx) {
  pool(ctx, 0, 1.5, 34, 0.7);
  stones(ctx, false, 0.6);
  star(ctx, 15, 1);
  flames(ctx, [
    { x: -4.5, y: 0.5, w: 10, h: 14, lean: -0.18, seed: 11 },
    { x: 4.5, y: 1, w: 9, h: 12, lean: 0.2, seed: 12 },
    { x: 0, y: 1.5, w: 15, h: 22, lean: 0.04, seed: 13 },
  ]);
  stones(ctx, true, 0.6);
  sparks(ctx, 0, -22, 14, 12, 4, 14);
}

/**
 * The keepsake for learning through Newroz: a carved stone bowl on a short stem, a living fire in it, stood on its
 * plinth like the other keepsakes.
 */
export function fireBowl(ctx) {
  block(ctx, [-0.1, 0.1], [-0.1, 0.1], [0, 4], material({ ...STONE, seed: 500 }));
  block(ctx, [-0.06, 0.06], [-0.06, 0.06], [4, 9], material({ ...STONE, seed: 501 }));
  const rim = ring(0, 0, 16, 0.24);
  const lip = (dy) => wobblyEllipse(rim.cx, rim.cy + dy, rim.rx, rim.ry, 502, 0.015, 48);
  // the bowl's body, curving in from its lip to the stem
  const body = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI;
    body.push([rim.cx + Math.cos(a) * rim.rx, rim.cy + Math.sin(a) * rim.ry]);
  }
  const [, sy] = iso(0, 0, 9);
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    body.push([rim.cx - rim.rx * 0.45 * Math.cos(t * Math.PI) * (1 - t * 0.2), sy - (1 - Math.sin(t * Math.PI)) * 1.2]);
  }
  gouache(ctx, body, { base: STONE.left, light: STONE.top, lightAt: [0.25, 0.3], lightSize: 0.8, lightAlpha: 0.6, shade: STONE.right, shadeAlpha: 0.7, rim: STONE.rim, rimWidth: 0.6, rimSoft: 0.3, rimAlpha: 0.6 });
  // a band of small diamonds carved round it, a dark cut under a light edge
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (0.26 + (i / 4) * 0.48);
    const x = rim.cx + Math.cos(a) * rim.rx * 0.82;
    const y = rim.cy + Math.sin(a) * rim.ry * 0.9 + 1.9;
    const d = 0.85 * Math.sin(a);
    gouache(ctx, [[x, y - d], [x + d * 0.8, y], [x, y + d], [x - d * 0.8, y]], { base: '#7c735f', rimAlpha: 0 });
  }
  gouache(ctx, lip(0), { base: STONE.top, light: STONE.glint, lightAt: [0.3, 0.3], rim: STONE.rim, rimWidth: 0.5, rimSoft: 0.3, rimAlpha: 0.6 });
  gouache(ctx, wobblyEllipse(rim.cx, rim.cy + 0.3, rim.rx * 0.8, rim.ry * 0.72, 503, 0.02, 40), { base: '#3a2a1e', rimAlpha: 0 });
  soft(ctx, rim.cx, rim.cy + 0.2, rim.rx * 0.7, rim.ry * 0.6, '#ff8a2a', 0.8, 0.6);
  flames(ctx, [
    { x: rim.cx - 2.4, y: rim.cy + 0.8, w: 7, h: 12, lean: -0.2, seed: 21 },
    { x: rim.cx + 2.6, y: rim.cy + 1, w: 6.6, h: 10, lean: 0.22, seed: 22 },
    { x: rim.cx, y: rim.cy + 1.2, w: 10.5, h: 20, lean: 0.05, seed: 23 },
  ]);
  sparks(ctx, rim.cx, rim.cy - 19, 8, 6, 3, 24);
}

/** An upright drum's round side from z0 to z1, `r` squares across, painted as gouache with its own light and shade. */
function barrel(ctx, r, z0, z1, paint) {
  const lo = ring(0, 0, z0, r);
  const hi = ring(0, 0, z1, r);
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI;
    pts.push([lo.cx + Math.cos(a) * lo.rx, lo.cy + Math.sin(a) * lo.ry]);
  }
  // back along the top's far side, so the outline closes without crossing itself
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI + (i / 24) * Math.PI;
    pts.push([hi.cx + Math.cos(a) * hi.rx, hi.cy + Math.sin(a) * hi.ry]);
  }
  gouache(ctx, pts, paint);
  return { lo, hi };
}

/** Kawa's anvil on an oak stump with his hammer put down beside it: the iron of the old story, kept by the garden. */
export function anvil(ctx) {
  const { hi } = barrel(ctx, 0.25, 0, 8, { base: '#7a5232', light: '#b98552', lightAt: [0.2, 0.4], lightSize: 0.6, lightAlpha: 0.6, shade: '#3a2414', shadeAlpha: 0.55, rim: '#3a2414', rimWidth: 0.5, rimSoft: 0.3, rimAlpha: 0.6 });
  // furrows in the bark down the stump's side, and its roots running into the grass
  const r = rng(600);
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * (0.06 + (i / 9) * 0.88);
    const x = Math.cos(a) * hi.rx * 0.96;
    const y = hi.cy + Math.sin(a) * hi.ry;
    stroke(ctx, [[x, y + 1.2], [x + (r() - 0.5) * 0.8, y + 7.6]], '#4a2e18', 0.35, 0.7);
  }
  for (const a of [0.15, 0.55, 0.9]) {
    const x = Math.cos(a * Math.PI) * hi.rx;
    const y = hi.cy + Math.sin(a * Math.PI) * hi.ry + 8;
    stroke(ctx, [[x, y - 1.6], [x * 1.25, y + 0.6]], '#6a4528', 1.1, 1);
  }
  gouache(ctx, wobblyEllipse(hi.cx, hi.cy, hi.rx, hi.ry, 601, 0.03, 40), { base: '#d9ac72', light: '#f6d6a0', lightAt: [0.3, 0.3], rim: '#6a4426', rimWidth: 0.55, rimSoft: 0.2, rimAlpha: 0.8 });
  ctx.save();
  ctx.strokeStyle = '#a87644';
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 0.22;
  for (const k of [0.28, 0.52, 0.76]) {
    ctx.beginPath();
    ctx.ellipse(hi.cx + 0.5, hi.cy, hi.rx * k, hi.ry * k, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  // the anvil: its foot, its waist, its face and the horn running out to a point toward the light
  const iron = (seed) => material({ ...IRON, seed });
  block(ctx, [-0.17, 0.14], [-0.1, 0.1], [8, 10], iron(610));
  block(ctx, [-0.09, 0.07], [-0.055, 0.055], [10, 13], iron(611));
  const [z0, z1] = [13, 16.5];
  block(ctx, [-0.24, 0.14], [-0.085, 0.085], [z0, z1], iron(612));
  horn(ctx, z1, iron(613));
  // the face worn bright where the hammer has rung on it
  soft(ctx, ...iso(-0.05, 0, z1), 4.4, 1.5, '#e3e8ee', 0.5, 0.5);
  kawaHammer(ctx);
}

/** The smallest convex outline round a set of points, so a cone's base and its tip make one shape. */
function hull(pts) {
  const sorted = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

/**
 * The anvil's horn: a cone out of the face's end, its top flush with the face, tapering to a point. Its whole outline is
 * painted as the anvil's side so it reads as one piece of iron, then its upper half as the anvil's top.
 */
function horn(ctx, z1, paint) {
  const [x, zc, rz, ry] = [0.14, z1 - 1.3, 1.3, 0.075];
  const tip = iso(0.43, 0, z1 - 0.9);
  const ring = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ring.push(iso(x, ry * Math.cos(a), zc + rz * Math.sin(a)));
  }
  face(ctx, hull([...ring, tip]), paint.left);
  face(ctx, [...ring.slice(0, 13), tip], { ...paint.top, rim: undefined });
}

/** Points in the garden's space measured in units on every axis; a square's side is HW√2 units. */
const Q = HW * Math.SQRT2;
const at3 = ([x, y, z]) => iso(x / Q, y / Q, z);
const add = (p, ...terms) => terms.reduce((q, [a, k]) => [q[0] + a[0] * k, q[1] + a[1] * k, q[2] + a[2] * k], p);
/** The direction toward the viewer: a face turned this way is seen. */
const VIEW = [1, 1, (2 * HH) / Q];

/**
 * A box turned any way in the garden's space, about its middle along three square-on axes with their half-lengths: the
 * faces the viewer sees, each painted as the anvil's faces are by which way it mostly looks, up, left or right.
 */
function turnedBox(ctx, middle, axes, paint) {
  const faces = [];
  axes.forEach(([a, half], i) => {
    for (const sign of [1, -1]) {
      const n = a.map((c) => c * sign);
      if (n[0] * VIEW[0] + n[1] * VIEW[1] + n[2] * VIEW[2] <= 0) continue;
      const [[b, hb], [c, hc]] = axes.filter((_, j) => j !== i);
      const centre = add(middle, [a, sign * half]);
      const pts = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([p, q]) => at3(add(centre, [b, p * hb], [c, q * hc])));
      const side = n[2] >= n[0] && n[2] >= n[1] ? 'top' : n[1] >= n[0] ? 'left' : 'right';
      faces.push({ pts, side });
    }
  });
  for (const side of ['right', 'left', 'top']) for (const f of faces) if (f.side === side) face(ctx, f.pts, paint[side]);
}

/** Where a point's shadow falls on the ground: from the ground under it, 0.45 of its height right and 0.27 back, as the garden casts. */
const cast = ([x, y, z]) => {
  const [gx, gy] = at3([x, y, 0]);
  return [gx + 0.45 * z, gy - 0.27 * z];
};

/**
 * Kawa's hammer, shaped as his gift draws it and painted in the anvil's own iron, leant on the stump as a smith leaves
 * it: its head lying on the grass out from the stump with its long side along it, and its handle rising from the head at
 * a slant to rest on the stump's rim. It is built in the garden's own space, so it lies where it stands and takes the
 * light and casts its shadow as the anvil does.
 */
function kawaHammer(ctx) {
  const lean = (40 * Math.PI) / 180;
  // out from the stump's middle to the hammer, a little round to the right of the anvil's foot
  const round = (-18 * Math.PI) / 180;
  const [ox, oy] = [Math.cos(round), Math.sin(round)];
  // up the handle toward the stump, across the head away from it, and along the head beside it
  const up = [-ox * Math.cos(lean), -oy * Math.cos(lean), Math.sin(lean)];
  const across = [ox * Math.sin(lean), oy * Math.sin(lean), Math.cos(lean)];
  const along = [-oy, ox, 0];
  const [HL, HT, HD] = [3.3, 1.55, 1.4];
  // the handle lies on the rim where the stump faces the head; the head rests on its lowest edge in the grass
  const rim = [0.26 * Q * ox, 0.26 * Q * oy, 8.3];
  const lift = HT * Math.sin(lean) + HD * Math.cos(lean);
  const middle = add(rim, [up, -(rim[2] - lift) / Math.sin(lean)]);
  const eye = add(middle, [up, HT]);
  const end = add(rim, [up, 0.7]);
  const edge = add(middle, [up, -HT], [across, -HD]);
  const grass = '#1a4430';

  // the head's shadow thrown back across the grass, and the grass pressed dark along the edge it rests on
  const corners = [];
  for (const a of [1, -1]) for (const b of [1, -1]) for (const c of [1, -1]) corners.push(cast(add(middle, [along, a * HL], [up, b * HT], [across, c * HD])));
  ctx.save();
  ctx.filter = `blur(${0.7 * env.scale}px)`;
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = grass;
  ctx.beginPath();
  for (const [x, y] of hull(corners)) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.filter = `blur(${0.6 * env.scale}px)`;
  stroke(ctx, [cast(eye), cast(add(eye, [up, (rim[2] - eye[2]) / Math.sin(lean) / 2])), cast(rim)], grass, 1.1, 0.3);
  ctx.filter = `blur(${0.4 * env.scale}px)`;
  stroke(ctx, [at3(add(edge, [along, -HL])), at3(edge), at3(add(edge, [along, HL]))], grass, 1.3, 0.6);
  ctx.restore();

  // the handle, behind the head it comes out of: a round iron rod lit along its upper side, its pommel over the rim
  const [s0, s1] = [at3(eye), at3(end)];
  const len = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]);
  const [nx, ny] = [-(s1[1] - s0[1]) / len, (s1[0] - s0[0]) / len];
  const side = ny < 0 ? 1 : -1;
  const rod = (k) => [[s0[0] + nx * k, s0[1] + ny * k], [s1[0] + nx * k, s1[1] + ny * k]];
  soft(ctx, ...at3(rim), 1.2, 0.6, '#2a170b', 0.5, 0.3);
  stroke(ctx, rod(0), IRON.rim, 1.6, 0.8);
  stroke(ctx, rod(0), IRON.left, 1.15, 1);
  stroke(ctx, rod(0.24 * side), IRON.top, 0.5, 1);
  const paint = material({ ...IRON, seed: 620 });
  gouache(ctx, wobblyEllipse(s1[0], s1[1], 1.15, 1, 625, 0.04, 20), paint.left);
  gouache(ctx, wobblyEllipse(s1[0] - 0.15, s1[1] - 0.3, 0.75, 0.55, 626, 0.04, 16), { ...paint.top, rim: undefined });

  // the head over the handle's foot
  turnedBox(ctx, middle, [[along, HL], [up, HT], [across, HD]], paint);
}

/**
 * A dahol stood on its end on a low wooden ring: a drum skin on top, its shell in madder red laced in a white zigzag of
 * rope from hoop to hoop, and its two sticks, the heavy one and the thin switch, laid across the skin.
 */
export function dahol(ctx) {
  const r = 0.27;
  barrel(ctx, r * 0.86, 0, 2.2, { base: OAK.left, light: OAK.top, lightAt: [0.2, 0.4], shade: OAK.right, shadeAlpha: 0.6, rim: OAK.rim, rimWidth: 0.45, rimSoft: 0.2, rimAlpha: 0.6 });
  const { lo, hi } = barrel(ctx, r, 2.2, 15, { base: '#a8312b', light: '#e0634f', lightAt: [0.18, 0.4], lightSize: 0.6, lightAlpha: 0.55, shade: '#4e1210', shadeAlpha: 0.65, rim: '#3e0f0c', rimWidth: 0.5, rimSoft: 0.25, rimAlpha: 0.6 });
  // the two hoops, and the rope laced between them in a zigzag round the front
  const hoop = (e, dy) => {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI;
      pts.push([e.cx + Math.cos(a) * e.rx, e.cy + Math.sin(a) * e.ry + dy]);
    }
    stroke(ctx, pts, '#6a4a2a', 1.3, 1);
    stroke(ctx, pts.map(([x, y]) => [x, y - 0.4]), '#b88a56', 0.45, 0.9);
  };
  const lace = [];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * (0.04 + (i / 12) * 0.92);
    const e = i % 2 ? lo : hi;
    lace.push([e.cx + Math.cos(a) * e.rx * 0.99, e.cy + Math.sin(a) * e.ry + (i % 2 ? -1.1 : 1.1)]);
  }
  stroke(ctx, lace, '#f4ead2', 0.55, 0.95);
  hoop(lo, -0.9);
  hoop(hi, 0.9);
  gouache(ctx, wobblyEllipse(hi.cx, hi.cy, hi.rx, hi.ry, 700, 0.01, 48), { base: '#ead8b0', light: '#fff4dc', lightAt: [0.32, 0.3], lightSize: 0.8, rim: '#7a5a34', rimWidth: 0.7, rimSoft: 0.25, rimAlpha: 0.8 });
  soft(ctx, hi.cx + 2, hi.cy + 0.6, hi.rx * 0.5, hi.ry * 0.45, '#b99a6a', 0.35, 0.8);
  // the heavy stick with its curved head, and the thin switch, laid across the skin
  stroke(ctx, [[hi.cx - 7, hi.cy + 1.2], [hi.cx + 5, hi.cy - 2], [hi.cx + 7.2, hi.cy - 3.6]], '#6e4422', 1.15, 1);
  stroke(ctx, [[hi.cx - 7, hi.cy + 0.9], [hi.cx + 5, hi.cy - 2.3]], '#b07a44', 0.4, 0.8);
  stroke(ctx, [[hi.cx - 5, hi.cy - 2.2], [hi.cx + 8.6, hi.cy + 1.6]], '#8a6a3c', 0.5, 1);
}

// Flames cast no shadow on the grass they light.
fireBlaze.flat = true;
fireGlow.flat = true;

/** The festival's pictures, by the names the apps know them by. */
export const FESTIVAL_PICTURES = { fireBowl, anvil, dahol };
export const FESTIVAL_FIRES = { 'newroz-0': fireWood, 'newroz-1': fireBlaze, 'newroz-2': fireGlow };
