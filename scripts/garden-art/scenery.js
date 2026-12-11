// The scenery a garden's look sets round it on the hill: cracks of lava in the rock, clusters of crystal, snow lying on
// whatever it falls on, groves of the look's own trees, clumps of flowers and heaps of leaves. Each piece is a form lit
// from the upper left, set in the open land beside the garden, never on its squares, its stones or where the hut, the
// stall and the apple tree stand. The hill picture lies under everything in the garden, so what stands in front of it
// stays low, and the tall pieces keep to the back and the sides.
import { rng, wobblyEllipse, gouache, soft, stroke, trace, env } from './painter.js';
import { paintTree, paintBush, layerOf } from './trees.js';

const S = () => env.scale;

/** A straight-sided closed path, for faces cut flat. */
function poly(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** Draws into a layer of its own, then lays it down, with `after` given the layer to work on first. */
function onLayer(ctx, paint, after) {
  const [c, g] = layerOf(ctx);
  paint(g);
  after?.(c);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(c, 0, 0);
  ctx.restore();
}

/**
 * A rock: a top cut in a few flat planes, the lit one toward the upper left, and its body dropping to the ground below
 * the top's outline, lit on the left face and dark on the right. `pal` gives its colours.
 */
export function rock(ctx, x, y, w, d, seed, pal) {
  const r = rng(seed);
  const n = 6 + Math.floor(r() * 2);
  const top = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.55;
    const k = 0.72 + r() * 0.32;
    top.push([x + Math.cos(a) * w * k, y - d + Math.sin(a) * w * 0.5 * k]);
  }
  soft(ctx, x + w * 0.2, y + w * 0.12, w * 1.05, w * 0.42, pal.shadow, 0.45, w * 0.18);
  const body = ctx.createLinearGradient(x - w, 0, x + w, 0);
  body.addColorStop(0, pal.sideLit);
  body.addColorStop(0.42, pal.side);
  body.addColorStop(1, pal.sideDark);
  ctx.save();
  ctx.fillStyle = body;
  for (let s = 0; s <= d; s += 0.3) {
    poly(ctx, top.map(([px, py]) => [px, py + s]));
    ctx.fill();
  }
  // a seam or two down the face
  ctx.strokeStyle = pal.sideDark;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 0.35;
  for (let k = 0; k < 2; k++) {
    const sx = x + (r() - 0.3) * w * 1.2;
    ctx.beginPath();
    ctx.moveTo(sx, y - d + w * 0.3);
    ctx.lineTo(sx + (r() - 0.5) * 1.5, y + w * 0.25);
    ctx.stroke();
  }
  ctx.restore();
  // the top, a lit plane and a turned one meeting along a ridge
  const peak = [x - w * 0.15 + (r() - 0.5) * w * 0.3, y - d - w * 0.08];
  gouache(ctx, top, { base: pal.top, light: pal.lit, lightAt: [0.28, 0.25], lightSize: 0.75, rim: pal.rim, rimWidth: 0.6, rimSoft: 0.3, rimAlpha: 0.75, mottle: pal.mottle, mottleSize: Math.max(2, w * 0.5), seed });
  ctx.save();
  poly(ctx, top);
  ctx.clip();
  ctx.fillStyle = pal.sideDark;
  ctx.globalAlpha = 0.22;
  const right = top.filter(([px]) => px > peak[0]).sort((a, b) => Math.atan2(a[1] - peak[1], a[0] - peak[0]) - Math.atan2(b[1] - peak[1], b[0] - peak[0]));
  if (right.length >= 2) {
    poly(ctx, [peak, ...right]);
    ctx.fill();
  }
  ctx.restore();
  // the lit edge toward the sun
  const lit = top.filter(([px, py]) => px < x && py < y - d + w * 0.1);
  if (lit.length >= 2) stroke(ctx, lit.sort((a, b) => a[0] - b[0]), pal.edge, 0.4, 0.7);
}

/** Rock colours: grey stone under snow, and meringue for the candy hill. */
export const SNOWSTONE = { top: '#f4f8fc', lit: '#ffffff', rim: '#8ea4c0', side: '#7d8a9c', sideLit: '#9aa6b6', sideDark: '#4e5a6c', edge: '#ffffff', shadow: '#5c708e', mottle: ['#ffffff', '#dfe8f2'] };
export const MERINGUE = { top: '#fff0f6', lit: '#ffffff', rim: '#d89ab8', side: '#f0bcd4', sideLit: '#f8d2e2', sideDark: '#c888aa', edge: '#ffffff', shadow: '#b06a92', mottle: ['#ffe2ee', '#f6cade'] };

/** How much shorter a step down the picture is than the same step across the ground, the hill being seen at a slant. */
const FLAT = 0.55;

/** A crack's spine: a jagged line from (x, y), kinking now and then, stopping where `ok` refuses. */
function spine(r, x, y, a, steps, step, ok) {
  const pts = [[x, y]];
  for (let k = 0; k < steps; k++) {
    a += (r() - 0.5) * 0.6 + (r() < 0.2 ? (r() - 0.5) * 1.8 : 0);
    const len = step * (0.7 + r() * 0.6);
    x += Math.cos(a) * len;
    y += Math.sin(a) * len * FLAT;
    if (!ok(x, y)) break;
    pts.push([x, y]);
  }
  return pts;
}

/** A crack with its widths and the ground's normals along it; `near` turns the normals toward the viewer. */
function crack(pts, widths) {
  const n = pts.length;
  const normals = pts.map((_, i) => {
    const [px, py] = pts[Math.max(0, i - 1)];
    const [qx, qy] = pts[Math.min(n - 1, i + 1)];
    const dx = qx - px;
    const dy = (qy - py) / FLAT;
    const len = Math.hypot(dx, dy) || 1;
    return [-dy / len, dx / len];
  });
  const near = normals.reduce((t, [, ny]) => t + ny, 0) >= 0 ? 1 : -1;
  return { pts, widths, normals, near };
}

/** A point across a crack: k = -1 is its far lip, 1 its near lip, with `pad` added beyond the lip. */
function across(c, i, k, pad = 0) {
  const [x, y] = c.pts[i];
  const [nx, ny] = c.normals[i];
  const w = (c.widths[i] * k + Math.sign(k) * pad) * c.near;
  return [x + nx * w, y + ny * w * FLAT];
}

/** The strip of a crack between two places across it. */
function band(c, from, to, pad = 0) {
  const out = c.pts.map((_, i) => across(c, i, from, pad));
  for (let i = c.pts.length - 1; i >= 0; i--) out.push(across(c, i, to, pad));
  return out;
}

const fill = (ctx, pts, colour, alpha = 1) => {
  ctx.save();
  ctx.globalAlpha = alpha;
  poly(ctx, pts);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.restore();
};

/**
 * Cracks split in the basalt with lava down in them: each wide in the middle and closing to a point, forking now and then,
 * with cooled hairlines running off. Seen at a slant, a crack shows its far wall lit
 * red by the lava, the molten floor bright toward the near lip, and the near lip as a hard edge; the glow spills out over
 * the rock round it.
 */
export function lavaCracks(ctx, h, seed) {
  const r = rng(seed);
  const ok = (x, y) => y < 450 && h.onHill(x, y) && h.free(x, y, 6);
  const mains = [];
  const starts = [];
  for (let tries = 0; tries < 900 && mains.length < 22; tries++) {
    const x = 10 + r() * 340;
    const y = h.crestY(x) + 8 + r() * 230;
    if (!ok(x, y) || !h.free(x, y, 10) || starts.some(([sx, sy]) => Math.hypot(x - sx, (y - sy) / FLAT) < 27)) continue;
    const k = h.near(y);
    const pts = spine(r, x, y, (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 1.3, 14 + Math.floor(r() * 14), 2.4 + k * 1.3, ok);
    if (pts.length < 6) continue;
    starts.push([x, y]);
    // a long crack swells and narrows along its length, closing to a point at both ends
    const W = (1 + r() * 0.8) * k;
    const phase = r() * Math.PI * 2;
    mains.push(crack(pts, pts.map((_, i) => {
      const t = i / (pts.length - 1);
      return W * Math.sin(Math.PI * t) ** 0.5 * (0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * Math.PI * 3 + phase))) * (0.85 + r() * 0.3);
    })));
  }
  const forks = [];
  const hairs = [];
  for (const c of mains) {
    const n = c.pts.length;
    for (let f = 1 + Math.floor(r() * 2.5); f > 0; f--) {
      const i = Math.floor(n * (0.2 + r() * 0.6));
      const [px, py] = c.pts[Math.max(0, i - 1)];
      const [qx, qy] = c.pts[Math.min(n - 1, i + 1)];
      const a = Math.atan2((qy - py) / FLAT, qx - px) + (r() < 0.5 ? 1 : -1) * (0.45 + r() * 0.5);
      const pts = spine(r, c.pts[i][0], c.pts[i][1], a, 3 + Math.floor(r() * 6), 2.2 + h.near(c.pts[i][1]) * 0.9, ok);
      if (pts.length < 3) continue;
      const W0 = c.widths[i] * 0.7;
      const fork = crack(pts, pts.map((_, j) => W0 * (1 - j / (pts.length - 1)) ** 0.85 * (0.85 + r() * 0.3)));
      forks.push(fork);
      // now and then the fork splits again
      if (r() < 0.5 && pts.length > 3) {
        const j = 1 + Math.floor(r() * (pts.length - 2));
        const more = spine(r, pts[j][0], pts[j][1], a + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.5), 3 + Math.floor(r() * 3), 2 + h.near(pts[j][1]) * 0.8, ok);
        if (more.length >= 3) forks.push(crack(more, more.map((_, m) => fork.widths[j] * 0.75 * (1 - m / (more.length - 1)) ** 0.85)));
      }
    }
    for (let k = 3 + Math.floor(r() * 3); k > 0; k--) {
      const i = Math.floor(r() * n);
      const pts = spine(r, c.pts[i][0], c.pts[i][1], r() * Math.PI * 2, 3 + Math.floor(r() * 5), 1.6 + h.near(c.pts[i][1]), ok);
      if (pts.length >= 3) hairs.push(crack(pts, pts.map((_, j) => 0.2 * h.near(c.pts[i][1]) * (1 - j / (pts.length - 1)))));
    }
  }
  const all = [...mains, ...forks];
  const shapes = (from, to, pad = 0) => all.map((c) => band(c, from, to, pad));
  // cooled hairlines in the crust round the cracks
  for (const c of hairs) fill(ctx, band(c, -1, 1, 0.03), '#120706', 0.8);
  // the glow thrown out over the rock, wide and faint, then close and warm
  const [wide, wg] = layerOf(ctx);
  for (const p of shapes(-3, 3, 2.4)) fill(wg, p, '#ff5418');
  put(ctx, blurred(wide, 5), 0.7, 'screen');
  const [close, cg] = layerOf(ctx);
  for (const p of shapes(-1.5, 1.5, 0.9)) fill(cg, p, '#ff8a34');
  put(ctx, blurred(close, 1.4), 0.6, 'screen');
  // the lip all round, then down into the crack: the far wall red at its top and orange below, the molten floor
  for (const p of shapes(-1, 1, 0.3)) fill(ctx, p, '#1c0a07', 0.8);
  for (const p of shapes(-1, 1)) fill(ctx, p, '#7a180b');
  for (const p of shapes(-0.55, 1)) fill(ctx, p, '#e2481a');
  for (const p of shapes(-0.1, 0.9)) fill(ctx, p, '#ffa632');
  for (const p of shapes(0.2, 0.7)) fill(ctx, p, '#fff1b4');
  // the near lip a hard dark edge, the far lip catching the glow
  for (const c of all) {
    stroke(ctx, c.pts.map((_, i) => across(c, i, 1)), '#120604', 0.28, 0.85);
    stroke(ctx, c.pts.map((_, i) => across(c, i, -1, 0.35)), '#ff9a4a', 0.22, 0.6);
  }
  // the molten floor blooming
  const [hot, hg] = layerOf(ctx);
  for (const p of shapes(-0.1, 0.9)) fill(hg, p, '#ffcf6a');
  put(ctx, blurred(hot, 1.6), 0.7, 'lighter');
}

/** A copy of a layer, blurred by `by` units. */
function blurred(c, by) {
  const out = document.createElement('canvas');
  out.width = c.width;
  out.height = c.height;
  const g = out.getContext('2d');
  g.filter = `blur(${by * S()}px)`;
  g.drawImage(c, 0, 0);
  return out;
}

function put(ctx, c, alpha = 1, op = 'source-over') {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = op;
  ctx.drawImage(c, 0, 0);
  ctx.restore();
}

/**
 * Snow lying on a painted layer: wherever the paint has open air a little above it, the top of a tier, a branch or a
 * rock, snow settles thick and white, shaded blue where it rounds over.
 */
export function snowOn(c, depth = 2.2) {
  const g = c.getContext('2d');
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const W = c.width;
  const reach = Math.round(depth * S());
  const out = new Uint8ClampedArray(d);
  for (let y = reach; y < c.height; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (d[i + 3] < 160) continue;
      // how far up the open air begins over this pixel
      let up = 0;
      while (up < reach && d[((y - up - 1) * W + x) * 4 + 3] >= 160) up++;
      if (up >= reach) continue;
      const t = 1 - up / reach;
      const v = 0.82 + 0.18 * t;
      const k = Math.min(1, t * 1.6);
      out[i] = d[i] + (255 * v - d[i]) * k;
      out[i + 1] = d[i + 1] + (255 * (v + 0.005) - d[i + 1]) * k;
      out[i + 2] = d[i + 2] + (255 - d[i + 2]) * k;
    }
  }
  img.data.set(out);
  g.putImageData(img, 0, 0);
}

/** Tints a layer's paint toward a colour, keeping its light and shade. */
function tint(c, colour, alpha) {
  const g = c.getContext('2d');
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = alpha;
  g.fillStyle = colour;
  g.fillRect(0, 0, c.width, c.height);
  g.restore();
}

/** A tree of a kind standing at (x, y), at scale s, with `after` working on its layer: snow, or a tint. */
export function treeAt(ctx, kind, x, y, s, after) {
  onLayer(ctx, (g) => {
    g.translate(x, y);
    g.scale(s, s);
    paintTree(g, kind, 4);
  }, after);
}

export function bushAt(ctx, x, y, s, seed, after, blooms = false) {
  onLayer(ctx, (g) => {
    g.translate(x, y + 4 * s);
    g.scale(s * 0.9, s * 0.9);
    paintBush(g, seed, blooms);
  }, after);
}

/** A clump of narcissus, the flower of Newroz: white petals round a golden cup over tall blades. */
export function narcissus(ctx, x, y, s, seed) {
  const r = rng(seed);
  for (let i = 0; i < 9; i++) {
    const bx = x + (r() - 0.5) * 7 * s;
    stroke(ctx, [[bx, y], [bx + (r() - 0.5) * 2 * s, y - (4 + r() * 4) * s]], r() < 0.5 ? '#3f7d3a' : '#5a9a44', 0.55 * s, 1);
  }
  for (let i = 0; i < 6; i++) {
    const fx = x + (r() - 0.5) * 7 * s;
    const fy = y - (5 + r() * 4) * s;
    stroke(ctx, [[fx, y], [fx, fy]], '#4c8a3c', 0.35 * s, 1);
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2;
      soft(ctx, fx + Math.cos(a) * 1.05 * s, fy + Math.sin(a) * 0.75 * s, 0.85 * s, 0.6 * s, '#fffdf4', 1, 0.05);
    }
    soft(ctx, fx, fy, 0.62 * s, 0.5 * s, '#f39a1e', 1, 0.05);
    soft(ctx, fx - 0.15 * s, fy - 0.15 * s, 0.3 * s, 0.25 * s, '#ffd86a', 1, 0.03);
  }
}

/** A heap of fallen leaves raked together, red, rust and gold, a few blown loose round its foot. */
export function leafHeap(ctx, x, y, s, seed) {
  const r = rng(seed);
  soft(ctx, x + 1 * s, y + 0.6 * s, 7 * s, 2.4 * s, '#3a2a10', 0.4, 0.8);
  gouache(ctx, wobblyEllipse(x, y - 1.8 * s, 6.5 * s, 3.2 * s, seed, 0.1, 24), { base: '#b8562a', light: '#f0a04a', lightAt: [0.3, 0.25], rim: '#6a2a12', rimWidth: 0.8, rimSoft: 0.4, rimAlpha: 0.6 });
  const colours = ['#d9772b', '#b8432a', '#e8b33c', '#9a5a26', '#cf5a2a', '#f2c14e'];
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2;
    const k = Math.sqrt(r());
    const lx = x + Math.cos(a) * 6.2 * s * k;
    const ly = y - 1.8 * s + Math.sin(a) * 3 * s * k - (1 - k) * 1.4 * s;
    gouache(ctx, wobblyEllipse(lx, ly, 1.1 * s, 0.55 * s, seed * 7 + i, 0.08, 9, r() * 3), { base: colours[i % colours.length], light: '#ffd27a', lightAt: [0.3, 0.3], lightAlpha: 0.5, rimAlpha: 0 });
  }
  for (let i = 0; i < 9; i++) {
    const lx = x + (r() - 0.5) * 20 * s;
    const ly = y + (r() - 0.3) * 5 * s;
    gouache(ctx, wobblyEllipse(lx, ly, 1 * s, 0.5 * s, seed * 11 + i, 0.08, 9, r() * 3), { base: colours[i % colours.length], rimAlpha: 0 });
  }
}

/** A drift of snow: a soft mound, bright on top and blue in its shadow. */
export function drift(ctx, x, y, w, seed) {
  soft(ctx, x + w * 0.15, y + w * 0.1, w * 1.1, w * 0.3, '#7088a8', 0.35, w * 0.2);
  gouache(ctx, wobblyEllipse(x, y - w * 0.15, w, w * 0.32, seed, 0.06, 28), { base: '#e8eff6', light: '#ffffff', lightAt: [0.3, 0.2], lightSize: 0.8, shade: '#9bb0cc', shadeAlpha: 0.55, rimAlpha: 0 });
}

/** Crystal colours, from the lit tip down to the deep shade, and the light they let through onto the grass. */
export const ICE = { top: '#ffffff', light: '#dff4ff', mid: '#9fd2ff', dark: '#5f94e0', deep: '#2e4a9a', glow: '#c6ecff' };
export const AMETHYST = { top: '#fff6ff', light: '#f0dcff', mid: '#c9a2f2', dark: '#8e62d2', deep: '#4a2a8e', glow: '#e8d4ff' };
export const ROSE = { top: '#ffffff', light: '#ffe8f5', mid: '#ffb8de', dark: '#e07ab4', deep: '#86386e', glow: '#ffdcf0' };

/**
 * One crystal: a six-sided prism standing from (x, y), leaning by `lean`, its left, front and right faces seen and each
 * ending in a facet of the point. The light comes from the upper left, so the left faces are pale and the right deep.
 */
function prism(ctx, x, y, lean, tall, wide, pal) {
  const ux = Math.cos(lean);
  const uy = Math.sin(lean);
  const vx = Math.sin(lean);
  const vy = -Math.cos(lean);
  const at = (u, v) => [x + ux * u + vx * v, y + uy * u + vy * v];
  const W = wide;
  const S = tall * 0.74;
  const lift = W * 0.28;
  const [b0, b1, b2, b3] = [at(-W, lift), at(-W / 2, 0), at(W / 2, 0), at(W, lift)];
  const [s0, s1, s2, s3] = [at(-W, S + lift), at(-W / 2, S), at(W / 2, S), at(W, S + lift)];
  const tip = at(-W * 0.08, tall);
  const face = (pts, low, high) => {
    const g = ctx.createLinearGradient(...at(0, 0), ...at(0, S));
    g.addColorStop(0, low);
    g.addColorStop(1, high);
    ctx.save();
    poly(ctx, pts);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  };
  face([b0, b1, s1, s0], pal.mid, pal.light);
  face([b1, b2, s2, s1], pal.dark, pal.mid);
  face([b2, b3, s3, s2], pal.deep, pal.dark);
  // light caught inside the front face, a pale streak and a darker one beside it
  fill(ctx, [at(-W * 0.32, S * 0.12), at(-W * 0.12, S * 0.1), at(-W * 0.04, S * 0.92), at(-W * 0.26, S * 0.95)], pal.light, 0.5);
  fill(ctx, [at(W * 0.12, S * 0.2), at(W * 0.3, S * 0.18), at(W * 0.34, S * 0.86), at(W * 0.18, S * 0.9)], pal.deep, 0.22);
  fill(ctx, [s0, s1, tip], pal.top);
  fill(ctx, [s1, s2, tip], pal.light);
  fill(ctx, [s2, s3, tip], pal.mid);
  // edges: bright where the lit faces meet, deep on the shaded side, and one line round the whole crystal
  stroke(ctx, [b1, s1, tip], '#ffffff', Math.max(0.15, W * 0.1), 0.8);
  stroke(ctx, [s0, s1, s2], '#ffffff', Math.max(0.12, W * 0.07), 0.55);
  stroke(ctx, [b2, s2, s3], pal.deep, Math.max(0.12, W * 0.07), 0.4);
  stroke(ctx, [b1, b0, s0, tip, s3, b3, b2], pal.deep, Math.max(0.18, W * 0.12), 0.75);
  return tip;
}

/** Pale stones packed round the foot of a crystal, hiding where it grows from. */
function rubble(ctx, x, y, s, seed, count) {
  const r = rng(seed);
  const stones = [];
  for (let i = 0; i < count; i++) stones.push([x + (r() - 0.5) * 2 * s * 5.6, y + (r() - 0.3) * s * 1.4, (1.3 + r() * 1.3) * s, (0.75 + r() * 0.5) * s]);
  stones.sort((a, b) => a[1] - b[1]);
  stones.forEach(([sx, sy, rx, ry], i) => gouache(ctx, wobblyEllipse(sx, sy, rx, ry, seed * 3 + i, 0.12, 14), { base: '#c3cae4', light: '#f2f4fc', lightAt: [0.3, 0.25], lightSize: 0.7, rim: '#5c6698', rimWidth: 0.3, rimSoft: 0.15, rimAlpha: 0.8 }));
}

/**
 * A cluster of crystal grown out of the ground: one tall crystal, two leaning out behind it and small ones round its foot,
 * a stony collar hiding their roots, a shadow to the lower right and the light they let through lying pale on the grass.
 */
export function crystals(ctx, x, y, s, seed, pal = ICE) {
  const r = rng(seed);
  soft(ctx, x + 3.6 * s, y + 1.6 * s, 10 * s, 2.6 * s, pal.deep, 0.45, 1.1 * s);
  soft(ctx, x - 1.5 * s, y + 0.8 * s, 10 * s, 3 * s, pal.glow, 0.65, 1.8 * s);
  const side = r() < 0.5 ? 1 : -1;
  const list = [
    [-3.3 * side, -0.3, -(0.4 + r() * 0.15) * side, 10 + r() * 2.5, 1.9],
    [3.5 * side, -0.2, (0.36 + r() * 0.15) * side, 8.5 + r() * 2.5, 1.7],
    [0, 0, (r() - 0.5) * 0.2, 15 + r() * 3.5, 2.5],
    [-5 * side, 0.8, -(0.8 + r() * 0.2) * side, 5 + r() * 2, 1.3],
    [4.8 * side, 1, (0.75 + r() * 0.25) * side, 4.5 + r() * 2, 1.2],
    [1.8 * side, 1.3, (0.22 + r() * 0.2) * side, 6 + r() * 2, 1.4],
  ];
  if (r() < 0.6) list.push([-1.7 * side, 1.5, -(0.3 + r() * 0.2) * side, 3.5 + r() * 1.5, 1.1]);
  for (const [dx, dy, lean, tall, wide] of list) prism(ctx, x + dx * s, y + dy * s, lean, tall * s, wide * s, pal);
  rubble(ctx, x, y + 1.6 * s, s, seed, 9);
}

/** A shard of crystal on its own, poking out of the grass at a slant. */
export function shard(ctx, x, y, s, seed, pal = ICE) {
  const r = rng(seed);
  soft(ctx, x + 1.6 * s, y + 0.7 * s, 4.4 * s, 1.2 * s, pal.deep, 0.42, 0.5 * s);
  soft(ctx, x - 0.6 * s, y + 0.4 * s, 4.4 * s, 1.4 * s, pal.glow, 0.6, 0.8 * s);
  const lean = (r() - 0.5) * 1.1;
  prism(ctx, x, y, lean, (6 + r() * 3) * s, 1.4 * s, pal);
  if (r() < 0.7) prism(ctx, x + Math.sign(lean || 1) * -2 * s, y + 0.5 * s, -lean * 1.4, (3 + r() * 2) * s, 1 * s, pal);
  rubble(ctx, x, y + 0.7 * s, s * 0.45, seed, 4);
}

/** A four-pointed glint of light. */
export function glint(ctx, x, y, s) {
  soft(ctx, x, y, s * 0.9, s * 0.9, '#ffffff', 0.4, s * 0.6);
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.6);
  ctx.quadraticCurveTo(x + s * 0.16, y - s * 0.16, x + s * 1.6, y);
  ctx.quadraticCurveTo(x + s * 0.16, y + s * 0.16, x, y + s * 1.6);
  ctx.quadraticCurveTo(x - s * 0.16, y + s * 0.16, x - s * 1.6, y);
  ctx.quadraticCurveTo(x - s * 0.16, y - s * 0.16, x, y - s * 1.6);
  ctx.fill();
  ctx.restore();
}

/** A lollipop planted like a little tree: a striped stick and a swirled sweet, glossy at its top. */
export function lollipop(ctx, x, y, s, colours) {
  soft(ctx, x + 1.5 * s, y + 0.5 * s, 3.5 * s, 1.1 * s, '#b06a92', 0.4, 0.5);
  stroke(ctx, [[x, y], [x, y - 12 * s]], '#fff8f2', 1 * s, 1);
  for (let k = 0; k < 5; k++) stroke(ctx, [[x - 0.5 * s, y - (1.5 + k * 2.2) * s], [x + 0.5 * s, y - (2.4 + k * 2.2) * s]], colours[0], 0.45 * s, 0.9);
  const cy = y - 16 * s;
  gouache(ctx, wobblyEllipse(x, cy, 5.2 * s, 5.2 * s, 9, 0.01, 40), { base: colours[1], light: '#ffffff', lightAt: [0.3, 0.25], lightSize: 0.6, lightAlpha: 0.5, rim: colours[0], rimWidth: 0.6, rimSoft: 0.3, rimAlpha: 0.8 });
  const sw = [];
  for (let t = 0; t < 1; t += 0.02) sw.push([x + Math.cos(t * 14) * 4.6 * s * t, cy + Math.sin(t * 14) * 4.6 * s * t]);
  stroke(ctx, sw, colours[2], 1.2 * s, 0.9);
  soft(ctx, x - 1.8 * s, cy - 2 * s, 1.2 * s, 0.8 * s, '#ffffff', 0.85, 0.2);
}

/** A gumdrop: a sugared dome, translucent and bright where the light comes through. */
export function gumdrop(ctx, x, y, s, colour, lit) {
  soft(ctx, x + 1 * s, y + 0.4 * s, 4 * s, 1.2 * s, '#b06a92', 0.35, 0.5);
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI + (i / 24) * Math.PI;
    pts.push([x + Math.cos(a) * 3.6 * s, y + Math.sin(a) * 4.2 * s]);
  }
  pts.push([x + 3.6 * s, y + 0.6 * s], [x - 3.6 * s, y + 0.6 * s]);
  gouache(ctx, pts, { base: colour, light: lit, lightAt: [0.32, 0.3], lightSize: 0.6, rim: '#ffffff', rimWidth: 0.5, rimSoft: 0.4, rimAlpha: 0.5 });
  const r = rng(Math.round(x * 7 + y));
  for (let i = 0; i < 14; i++) soft(ctx, x + (r() - 0.5) * 6 * s, y - r() * 3.8 * s, 0.22 * s, 0.22 * s, '#ffffff', 0.9, 0.02);
}

/** A lantern on a post, its warm light pooling on the grass round its foot. */
export function lantern(ctx, x, y, s) {
  soft(ctx, x, y, 9 * s, 3.4 * s, '#ffcf6a', 0.32, 2.4 * s);
  stroke(ctx, [[x, y], [x, y - 11 * s]], '#3a2c22', 0.9 * s, 1);
  stroke(ctx, [[x - 0.3 * s, y], [x - 0.3 * s, y - 11 * s]], '#6a5440', 0.3 * s, 1);
  soft(ctx, x, y - 13 * s, 6 * s, 6 * s, '#ffc860', 0.4, 3 * s);
  ctx.save();
  poly(ctx, [[x - 1.8 * s, y - 11 * s], [x + 1.8 * s, y - 11 * s], [x + 1.4 * s, y - 15 * s], [x - 1.4 * s, y - 15 * s]]);
  ctx.fillStyle = '#ffe9a6';
  ctx.fill();
  ctx.strokeStyle = '#2a2018';
  ctx.lineWidth = 0.45 * s;
  ctx.stroke();
  poly(ctx, [[x - 2.2 * s, y - 15 * s], [x + 2.2 * s, y - 15 * s], [x, y - 17 * s]]);
  ctx.fillStyle = '#2a2018';
  ctx.fill();
  ctx.restore();
  soft(ctx, x, y - 13 * s, 1.2 * s, 1.6 * s, '#fffbe0', 1, 0.3);
}

/** Fireflies drifting round a point: a soft halo and a bright heart each. */
export function fireflies(ctx, x, y, s, seed, count = 7) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const fx = x + (r() - 0.5) * 22 * s;
    const fy = y - r() * 14 * s;
    soft(ctx, fx, fy, 2.4 * s, 2.4 * s, '#d8ff7a', 0.3, 1.2 * s);
    soft(ctx, fx, fy, 0.45 * s, 0.45 * s, '#fbffd8', 1, 0.1);
  }
}

export { trace, tint, onLayer };
