// The garden hill, painted: one flat-topped hill rising out of the clouds, a towering cumulus behind, the open squares
// mown on top. Beds and everything standing on the hill are painted on their own, so the apps can set them anywhere.
import { env, rng, noise2, wobblyEllipse, trace, gouache, raisedBed, stroke, soft, dense } from './painter.js';
import { paintBush, paintTree } from './trees.js';
import { cloud, grow } from './clouds.js';
import { THEMES } from './themes.js';

export const W = 360;
export const H = 460;
/** Pixels per drawing unit in what is exported. */
export const S = 3;
/** The scene a cloud is painted into. */
const at = { scale: S, width: W, height: H };

// The flat top of the hill, seen at a slant.
export const TOP = { cx: 180, cy: 252, rx: 165, ry: 92 };

// The garden: a 7 by 7 diamond of squares on the flat top, opened from the middle outward in rings.
export const N = 7;
export const HW = 21;
export const HH = 11;
const DIA = { cx: TOP.cx, cy: TOP.cy, a: (N * HW), b: (N * HH) };
/** The rings open now: 1 the middle 3 by 3, 2 the middle 5 by 5, 3 all of it. */
let OPEN = 1;
/** The look being painted: its grass, sky, clouds and touches (themes.js). */
let T = THEMES.default;
export function useTheme(name) {
  if (!THEMES[name]) throw new Error(`no theme ${name}`);
  T = THEMES[name];
}

/** A point on the diamond's grid: u runs down to the right, v down to the left, [0, 0] the far corner. */
export const grid = (u, v) => [DIA.cx + (u - v) * HW, DIA.cy - DIA.b + (u + v) * HH];

export const TILES = (() => {
  const out = [];
  for (let v = 0; v < N; v++) {
    for (let u = 0; u < N; u++) {
      const ring = Math.max(Math.abs(u - 3), Math.abs(v - 3));
      const [x, y] = grid(u + 0.5, v + 0.5);
      out.push({ u, v, x, y, ring });
    }
  }
  return out;
})();

/** Whether a point lies inside the open part of the garden. */
const inOpen = (x, y, pad = 0) => {
  const half = OPEN + 0.5;
  return Math.abs(x - DIA.cx) / (half * 2 * HW + pad) + Math.abs(y - DIA.cy) / (half * 2 * HH + pad * 0.5) <= 1;
};

function layer() {
  const c = document.createElement('canvas');
  c.width = W * S;
  c.height = H * S;
  const g = c.getContext('2d');
  g.scale(S, S);
  return [c, g];
}

function put(ctx, c, blur = 0, alpha = 1) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  if (blur) ctx.filter = `blur(${blur * S}px)`;
  ctx.drawImage(c, 0, 0);
  ctx.restore();
}

// The hill: a squashed superellipse, broad on top and rounding down both shoulders into the clouds just inside the picture.
const HILL = { cx: 180, a: 180, top: 158, b: 206, p: 3 };

/** The hill's outline, with a hand's wander. */
function hillOutline(seed) {
  const n = noise2(seed);
  const { cx, a, top, b, p } = HILL;
  const cy = top + b;
  const pts = [];
  for (let i = 0; i <= 140; i++) {
    const t = Math.PI + (i / 140) * Math.PI;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const x = cx + a * Math.sign(c) * Math.abs(c) ** (2 / p);
    const y = cy + b * Math.sign(s) * Math.abs(s) ** (2 / p);
    pts.push([x + (n(i / 9, 2) - 0.5) * 2.4, y + (n(i / 7, 5) - 0.5) * 2.6]);
  }
  pts.push([cx + a + 6, H + 30], [cx - a - 6, H + 30]);
  return pts;
}

// The grass's light: bright on the flat top, falling off over the rim, darker low and to the right, in brushy swaths.
const nA = noise2(301);
const nB = noise2(302);
const nC = noise2(303);
const smooth = (a, b, t) => {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** The crest's height over a point, without the hand's wander. */
function crestY(x) {
  return HILL.top + HILL.b - HILL.b * Math.max(0, 1 - (Math.abs(x - HILL.cx) / HILL.a) ** 3) ** (1 / 3);
}
function light(x, y) {
  const d = Math.hypot((x - TOP.cx) / TOP.rx, (y - TOP.cy) / TOP.ry);
  let v = 0.8 - smooth(0.82, 1.22, d) * 0.3;
  if (y > TOP.cy) v -= smooth(TOP.cy + TOP.ry * 0.7, H, y) * 0.32;
  v -= Math.max(0, (x - 190) / 190) * 0.13 * smooth(0.7, 1.1, d);
  v += Math.max(0, (170 - x) / 170) * 0.05;
  // the top rounds away at its shoulders: the left one turns toward the sun, the right one away into shade
  const e = (Math.abs(x - 180) / HILL.a) ** 3 + (Math.max(0, HILL.top + HILL.b - y) / HILL.b) ** 3;
  const shoulder = smooth(0.35, 1, e) * smooth(0.25, 0.8, Math.abs(x - 180) / HILL.a);
  v += shoulder * (x < 180 ? 0.07 : -0.36);
  v -= smooth(0.85, 1.02, e) * 0.12;
  // just under the crest the grass rolls over out of sight, so it darkens before the far side drops away
  v -= (1 - smooth(0, 16, y - crestY(x))) * 0.22 * (1 - smooth(0.62, 0.92, Math.abs(x - 180) / HILL.a));
  v += (nA(x / 46, y / 11) - 0.5) * 0.26 + (nB(x / 15, y / 4.2) - 0.5) * 0.12 + (nC(x / 5, y / 1.8) - 0.5) * 0.05;
  return v;
}
function ramp(stops, v) {
  v = Math.max(0, Math.min(1, v));
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [a, ca] = stops[i - 1];
      const [b, cb] = stops[i];
      const t = (v - a) / (b - a);
      return ca.map((c, k) => Math.round(c + (cb[k] - c) * t));
    }
  }
  return stops[stops.length - 1][1];
}
// a theme with a second grass colour swirls the two together in broad, soft drifts
const nMix = noise2(311);
function grassRgb(v, x = 0, y = 0) {
  const a = ramp(T.grass, v);
  if (!T.alt) return a;
  const [lo, hi] = T.altAt ?? [0.25, 0.75];
  const m = smooth(lo, hi, nMix(x / 96, y / 46));
  const b = ramp(T.alt, v);
  return a.map((c, k) => Math.round(c + (b[k] - c) * m));
}
const grassCss = (v, x, y) => `rgb(${grassRgb(v, x, y).join(',')})`;

/** The underpainting of the hill, pixel by pixel from the light field, the values stepped a little like brushed planes. */
function underpaint() {
  const c = document.createElement('canvas');
  c.width = W * S;
  c.height = H * S;
  const g = c.getContext('2d');
  const img = g.createImageData(W * S, H * S);
  const d = img.data;
  for (let Y = Math.floor(150 * S); Y < H * S; Y++) {
    for (let X = 0; X < W * S; X++) {
      let v = light(X / S, Y / S);
      v = v * 0.7 + (Math.round(v * 8) / 8) * 0.3;
      const [r, gg, b] = grassRgb(v, X / S, Y / S);
      const i = (Y * W * S + X) * 4;
      d[i] = r;
      d[i + 1] = gg;
      d[i + 2] = b;
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** A blade of grass: a tapered, slightly bent stroke. */
function blade(ctx, x, y, len, lean, w, colour) {
  const tx = x + lean;
  const ty = y - len;
  const cx = x + lean * 0.25;
  const cy = y - len * 0.6;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.quadraticCurveTo(cx - w * 0.25, cy, tx, ty);
  ctx.quadraticCurveTo(cx + w * 0.25, cy, x + w / 2, y);
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
}

/** How big things look at a height on the picture: small far up the hill, larger toward the viewer. */
const near = (y) => 0.55 + Math.max(0, (y - 170) / 290) * 1.2;

export function daisy(ctx, x, y, s = 1, colour = '#fffdf3', heart = '#f2b928') {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    soft(ctx, x + Math.cos(a) * 1.8 * s, y + Math.sin(a) * 1.25 * s, 1.45 * s, 1.1 * s, colour, 1, 0.1);
  }
  soft(ctx, x, y, 1 * s, 0.8 * s, heart, 1, 0.1);
}

/** A bush on the hill, built from leaves like the trees. */
export function bush(ctx, x, y, s, seed) {
  ctx.save();
  ctx.translate(x, y + 5 * s);
  ctx.scale(s * 0.9, s * 0.9);
  paintBush(ctx, seed, seed % 2 === 1);
  ctx.restore();
}

/** A flat stepping stone, lit on top, darker at its lip. */
function stone(ctx, x, y, w, h, seed) {
  const pts = wobblyEllipse(x, y, w, h, seed, 0.12, 30, (seed % 7) * 0.05 - 0.15);
  ctx.save();
  ctx.translate(0, h * 0.35);
  gouache(ctx, pts, { base: '#5d6673', rimAlpha: 0 });
  ctx.restore();
  gouache(ctx, pts, { base: '#9aa3b0', light: '#c9cfd8', lightAt: [0.38, 0.3], lightSize: 0.7, rim: '#717a88', rimWidth: 2, rimSoft: 1, rimAlpha: 0.6, mottle: ['#b2bac5', '#86909e'], mottleSize: 5, seed });
}

/** A diamond square, its corners and edges wandering a little as if drawn by hand. */
export function tileOutline(u, v, inset, seed) {
  const n = noise2(seed);
  const corners = [grid(u, v), grid(u + 1, v), grid(u + 1, v + 1), grid(u, v + 1)];
  const [cx, cy] = grid(u + 0.5, v + 0.5);
  const pts = [];
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % 4];
    for (let k = 0; k < 6; k++) {
      const t = k / 6;
      let x = p[0] + (q[0] - p[0]) * t;
      let y = p[1] + (q[1] - p[1]) * t;
      // pull toward the centre by the inset, rounding the corners a touch
      const dx = cx - x;
      const dy = cy - y;
      const l = Math.hypot(dx, dy / 0.52) || 1;
      const pull = inset + (k === 0 ? 1.2 : 0) + (n(i * 6 + k, 2) - 0.5) * 0.9;
      x += (dx / l) * pull;
      y += (dy / l) * pull * 0.52;
      pts.push([x, y]);
    }
  });
  return pts;
}

/** The garden's squares: open ones mown in a soft checker, locked ones dotted on the wild grass. */
function paintTiles(ctx, r) {
  // the open lawn, a checker of two close greens, with faint seams
  for (const t of TILES) {
    if (t.ring > OPEN) continue;
    const pts = tileOutline(t.u, t.v, 0.2, 500 + t.u * 7 + t.v);
    const v = light(t.x, t.y) + ((t.u + t.v) % 2 ? 0.07 : -0.02);
    gouache(ctx, pts, { base: grassCss(v, t.x, t.y), light: grassCss(v + 0.08, t.x, t.y), lightAt: [0.4, 0.3], lightSize: 0.8, lightAlpha: 0.6, rim: grassCss(v - 0.16, t.x, t.y), rimWidth: 1.6, rimSoft: 0.8, rimAlpha: 0.35 });
    ctx.save();
    trace(ctx, pts);
    ctx.clip();
    for (let k = 0; k < 26; k++) {
      const bx = t.x + (r() - 0.5) * HW * 2;
      const by = t.y + (r() - 0.5) * HH * 2;
      blade(ctx, bx, by, 1.2 + r() * 1.4, (r() - 0.5) * 0.8, 0.6, grassCss(light(bx, by) + (r() - 0.5) * 0.14 + ((t.u + t.v) % 2 ? 0.07 : -0.02), bx, by));
    }
    ctx.restore();
  }
  // a border of small stones round the open garden
  const half = OPEN + 0.5;
  const ring = [grid(3.5 - half, 3.5 - half), grid(3.5 + half, 3.5 - half), grid(3.5 + half, 3.5 + half), grid(3.5 - half, 3.5 + half)];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % 4];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const count = Math.round(len / 4.2);
    for (let k = 0; k < count; k++) {
      const t = (k + r() * 0.3) / count;
      const x = p[0] + (q[0] - p[0]) * t + (r() - 0.5) * 0.8;
      const y = p[1] + (q[1] - p[1]) * t + (r() - 0.5) * 0.5 + 0.6;
      const s = 0.8 + near(y) * 0.6;
      soft(ctx, x + 0.4, y + 0.9 * s, 1.9 * s, 0.9 * s, T.shade, 0.35, 0.4);
      gouache(ctx, wobblyEllipse(x, y, 1.9 * s, 1.25 * s, 600 + i * 40 + k, 0.12, 14), { base: r() < 0.5 ? T.ring.base[0] : T.ring.base[1], light: T.ring.light, lightAt: [0.35, 0.3], rim: T.ring.rim, rimWidth: 0.6, rimSoft: 0.3, rimAlpha: 0.6 });
    }
  });
  // the squares still to open: a faint dashed grid on the wild grass, wherever no stone edging already runs
  const tile = (u, v) => (u < 0 || v < 0 || u >= N || v >= N ? null : TILES[v * N + u]);
  const locked = (t) => t && t.ring > OPEN;
  ctx.save();
  ctx.setLineDash([1.5, 1.9]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = T.grid;
  ctx.lineWidth = 0.7;
  for (let k = 0; k <= N; k++) {
    for (let j = 0; j < N; j++) {
      // the line u = k between v = j and j + 1, then the line v = k between u = j and j + 1
      const sides = [
        [tile(k - 1, j), tile(k, j), grid(k, j), grid(k, j + 1)],
        [tile(j, k - 1), tile(j, k), grid(j, k), grid(j + 1, k)],
      ];
      for (const [a, b, p, q] of sides) {
        const edge = (locked(a) && (locked(b) || !b)) || (locked(b) && !a);
        if (!edge) continue;
        ctx.globalAlpha = Math.min(a?.ring ?? 9, b?.ring ?? 9) === OPEN + 1 ? 0.75 : 0.5;
        ctx.beginPath();
        ctx.moveTo(p[0], p[1] + 0.3);
        ctx.lineTo(q[0], q[1] + 0.3);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/**
 * The shadow a raised ground casts where it meets the grass: its own footprint at the foot of its faces, a touch toward
 * the shaded side and soft at the edge, so it sits on the lawn instead of hovering over a shadow of its own.
 */
export function footShadow(ctx, top, lift, alpha = 0.4) {
  ctx.save();
  ctx.filter = `blur(${1.1 * env.scale}px)`;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#1f4a1d';
  trace(ctx, top.map(([x, y]) => [x + 1, y + lift + 0.5]));
  ctx.fill();
  ctx.restore();
}

/** A soil bed raised a little on a square, so its two near faces show, with furrows and crumbs on top. */
export function paintBed(ctx, u, v) {
  const t = TILES[v * N + u];
  const r = rng(900 + u * 7 + v);
  const top = tileOutline(t.u, t.v, 2.4, 800 + t.u * 7 + t.v);
  const lift = 3;
  footShadow(ctx, top, lift);
  raisedBed(ctx, top, lift, {
    left: { base: '#76391f', light: '#8e4a2a', lightAt: [0.2, 0.3], rim: '#45200e', rimWidth: 1, rimSoft: 0.5, rimAlpha: 0.6 },
    right: { base: '#5c2c17', light: '#6e371d', lightAt: [0.2, 0.3], rim: '#3a1a0b', rimWidth: 1, rimSoft: 0.5, rimAlpha: 0.6 },
    top: { base: '#9a542f', light: '#bd7443', lightAt: [0.4, 0.3], lightSize: 0.7, rim: '#5e2c18', rimWidth: 2.6, rimSoft: 1.2, rimAlpha: 0.7, mottle: ['#a96039', '#7d4024'], mottleSize: 6, seed: t.u * 7 + t.v },
  });
  // furrows along one side of the square, and crumbs
  for (let k = 1; k < 4; k++) {
    const p = grid(t.u + k / 4, t.v + 0.2);
    const q = grid(t.u + k / 4, t.v + 0.8);
    stroke(ctx, [p, q], '#6e3520', 0.9, 0.45);
  }
  for (let k = 0; k < 8; k++) soft(ctx, t.x + (r() - 0.5) * HW * 1.1, t.y + (r() - 0.5) * HH * 1.1, 0.6, 0.4, r() < 0.6 ? '#5e2c18' : '#d08a55', 0.9, 0.1);
}

/**
 * Long meadow grass over a square, for a planter of flowers: a deeper, fuller green than the mown lawn, tufted, with clover
 * and a few small wild flowers in it, so the planter stands in a patch let grow.
 */
export function paintMeadow(ctx, u, v) {
  const t = TILES[v * N + u];
  const r = rng(760 + u * 7 + v);
  const top = tileOutline(t.u, t.v, 1.2, 740 + t.u * 7 + t.v);
  gouache(ctx, dense(top, 4), { base: '#5f9e3a', light: '#8cc456', lightAt: [0.3, 0.25], lightSize: 0.8, rim: '#3c7a2a', rimWidth: 1.6, rimSoft: 1.2, rimAlpha: 0.4, mottle: ['#6cab44', '#4f8e33'], mottleSize: 4, seed: 770 + u * 7 + v });
  // a point on the square's edge ring, a share of the way round, a little in from its rim
  const ring = (a, d) => {
    const side = Math.floor(a * 4) % 4;
    const f = a * 4 - Math.floor(a * 4);
    const [cu, cv] = [[0, 0], [1, 0], [1, 1], [0, 1]][side];
    const [nu, nv] = [[1, 0], [1, 1], [0, 1], [0, 0]][side];
    const pu = cu + (nu - cu) * f;
    const pv = cv + (nv - cv) * f;
    return grid(t.u + 0.5 + (pu - 0.5) * d, t.v + 0.5 + (pv - 0.5) * d);
  };
  // tufts of long grass round the edge, the near ones taller
  const tufts = [];
  for (let k = 0; k < 64; k++) tufts.push(ring(r(), 0.8 + r() * 0.16));
  tufts.sort((a, b) => a[1] - b[1]);
  for (const [x, y] of tufts) {
    const tall = 1.8 + r() * 1.4 + Math.max(0, y - t.y) * 0.12;
    for (let b = 0; b < 3; b++) blade(ctx, x + (b - 1) * 0.5, y, tall * (0.8 + r() * 0.3), (b - 1) * 0.8 + (r() - 0.5) * 0.6, 0.6, ['#4a8a30', '#7fbf4a', '#9ad063'][(b + k3(r)) % 3]);
  }
  // small wild flowers among them, white, yellow and blue
  for (let k = 0; k < 14; k++) {
    const [a, d] = [r(), 0.78 + r() * 0.16];
    // none at the side corners, where one would stand alone beside a planter
    if (Math.abs(a - 0.25) < 0.06 || Math.abs(a - 0.75) < 0.06) continue;
    const [x, y] = ring(a, d);
    soft(ctx, x, y - 1.6, 0.6, 0.5, ['#fffaf0', '#ffd84a', '#a9c1f5'][k % 3], 1, 0.04);
    soft(ctx, x, y - 1.6, 0.2, 0.18, k % 3 === 1 ? '#c98a12' : '#f2c14e', 1, 0.02);
  }
}
const k3 = (r) => Math.floor(r() * 3);

/** Where a stone of the paving lies on its square, as u and v from the square's far corner, its edges set in from the square's own. */
const PAVERS = [
  [0, 0.52, 0, 0.47],
  [0.52, 1, 0, 0.47],
  [0, 0.41, 0.47, 1],
  [0.41, 1, 0.47, 1],
];

/**
 * Flagstones over a square, for a bench or a birdhouse: four stones of slightly different greys set a little proud of
 * moss and sand, their corners worn, the whole laid square to the grid like a soil bed.
 */
export function paintPaving(ctx, u, v) {
  const t = TILES[v * N + u];
  const r = rng(840 + u * 7 + v);
  const top = tileOutline(t.u, t.v, 2.4, 820 + t.u * 7 + t.v);
  const lift = 1.8;
  footShadow(ctx, top, lift, 0.34);
  raisedBed(ctx, top, lift, {
    left: { base: '#a39a83', light: '#bdb39a', lightAt: [0.2, 0.3], rim: '#5f5847', rimWidth: 0.8, rimSoft: 0.4, rimAlpha: 0.6 },
    right: { base: '#827a66', light: '#958c77', lightAt: [0.2, 0.3], rim: '#4a4436', rimWidth: 0.8, rimSoft: 0.4, rimAlpha: 0.6 },
    // the joints: sand gone green with moss
    top: { base: '#7c8657', light: '#98a36a', lightAt: [0.4, 0.3], rim: '#4c5434', rimWidth: 1.4, rimSoft: 0.7, rimAlpha: 0.55 },
  });
  const greys = [
    { base: '#d9d1bc', light: '#f3eddc', rim: '#7d7562', mottle: ['#e6dfcc', '#bdb49e'] },
    { base: '#cfc8b6', light: '#ece7d7', rim: '#757060', mottle: ['#ddd7c6', '#b3ad9a'] },
    { base: '#d4cab2', light: '#f0e6cf', rim: '#7a6f5a', mottle: ['#e1d8c2', '#b9ae96'] },
  ];
  const edge = 0.11;
  const joint = 0.022;
  PAVERS.forEach(([a0, a1, b0, b1], i) => {
    const lo = (n) => n + (n === 0 ? edge : joint) + (r() - 0.5) * 0.012;
    const hi = (n) => n - (n === 1 ? edge : joint) + (r() - 0.5) * 0.012;
    const corners = [grid(u + lo(a0), v + lo(b0)), grid(u + hi(a1), v + lo(b0)), grid(u + hi(a1), v + hi(b1)), grid(u + lo(a0), v + hi(b1))];
    const stone = greys[(i + u + v) % greys.length];
    // the stone's own near edge, a hair thick, then its face
    gouache(ctx, dense(corners.map(([x, y]) => [x, y + 0.7]), 5), { base: '#8c846f', rim: '#5a5444', rimWidth: 0.6, rimSoft: 0.3, rimAlpha: 0.5 });
    gouache(ctx, dense(corners, 5), { ...stone, lightAt: [0.3, 0.25], lightSize: 0.8, lightAlpha: 0.6, rimWidth: 0.9, rimSoft: 0.45, rimAlpha: 0.55, mottleSize: 2.6, seed: 850 + i });
  });
  // a few tufts in the joints, and grit
  for (let k = 0; k < 5; k++) {
    const [x, y] = grid(u + 0.15 + r() * 0.7, v + (r() < 0.5 ? 0.47 : 0.15 + r() * 0.7));
    soft(ctx, x, y, 0.9, 0.45, '#5f8a35', 0.75, 0.2);
  }
  for (let k = 0; k < 10; k++) soft(ctx, t.x + (r() - 0.5) * HW * 1.1, t.y + (r() - 0.5) * HH * 1.1, 0.35, 0.22, r() < 0.5 ? '#8e8672' : '#fffaf0', 0.6, 0.05);
}

/**
 * A dressed stone plinth over a square, for a keepsake: pale limestone a little raised, a chiselled line round its top a
 * hand's breadth in from the edge, so what stands on it reads as kept and shown.
 */
export function paintPlinth(ctx, u, v) {
  const t = TILES[v * N + u];
  const r = rng(870 + u * 7 + v);
  const top = tileOutline(t.u, t.v, 2.4, 860 + t.u * 7 + t.v);
  const lift = 3.4;
  footShadow(ctx, top, lift);
  raisedBed(ctx, top, lift, {
    left: { base: '#cbc3ae', light: '#e2dbc6', lightAt: [0.2, 0.3], rim: '#6a6352', rimWidth: 0.9, rimSoft: 0.45, rimAlpha: 0.6, mottle: ['#d6cfbb', '#b4ac97'], mottleSize: 3, seed: 871 },
    right: { base: '#a29a86', light: '#b3ab96', lightAt: [0.2, 0.3], rim: '#575142', rimWidth: 0.9, rimSoft: 0.45, rimAlpha: 0.6, mottle: ['#aea691', '#8f8874'], mottleSize: 3, seed: 872 },
    top: { base: '#e6e0cf', light: '#fffbef', lightAt: [0.35, 0.3], lightSize: 0.75, rim: '#8a826d', rimWidth: 1.6, rimSoft: 0.7, rimAlpha: 0.55, mottle: ['#f2edde', '#cfc7b2'], mottleSize: 4, seed: 873 },
  });
  // a light edge where the top meets the near faces, worn by hands
  stroke(ctx, [grid(u + 0.14, v + 0.9), grid(u + 0.9, v + 0.9), grid(u + 0.9, v + 0.14)].map(([x, y]) => [x, y - 0.4]), '#fffdf4', 0.55, 0.5);
  // the chiselled line: a dark cut with the light catching its far lip
  const ring = [grid(u + 0.2, v + 0.2), grid(u + 0.8, v + 0.2), grid(u + 0.8, v + 0.8), grid(u + 0.2, v + 0.8)];
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ring.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.strokeStyle = '#7a725e';
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.translate(0, 0.55);
  ctx.strokeStyle = '#fffaf0';
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 0.4;
  ctx.stroke();
  ctx.restore();
  // a little moss creeping in at the shaded corner, and grit
  const [mx, my] = grid(u + 0.97, v + 0.5);
  soft(ctx, mx - 1.4, my + 0.8, 2.2, 0.9, '#6f9a3a', 0.45, 0.6);
  for (let k = 0; k < 10; k++) soft(ctx, t.x + (r() - 0.5) * HW * 1.1, t.y + (r() - 0.5) * HH * 1.1, 0.3, 0.2, r() < 0.5 ? '#a39b86' : '#fffdf5', 0.55, 0.05);
}

/** The far slope's trees and bushes, set low behind the crest and a little hazed, painted before the hill covers their feet. */
function beyond(ctx) {
  const [c, g] = layer();
  const stand = (x, sink, s, paint) => {
    g.save();
    g.translate(x, crestY(x) + sink);
    g.scale(s, s);
    paint(g);
    g.restore();
  };
  stand(112, 15, 0.42, (g) => paintTree(g, 'pine', 4));
  stand(86, 5, 0.6, (g) => paintBush(g, 77, false));
  stand(262, 13, 0.4, (g) => paintTree(g, 'oak', 4));
  stand(288, 4, 0.56, (g) => paintBush(g, 78, true));
  T.far?.(c);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = T.beyond[0];
  g.globalAlpha = T.beyond[1];
  g.fillRect(0, 0, c.width, c.height);
  g.restore();
  put(ctx, c);
}

/** The hill with a level's rings open. */
export function paintGround(ctx, level) {
  OPEN = level;
  const r = rng(5);
  // sky: one clear cyan overhead, hazing pale toward the horizon
  const sky = ctx.createLinearGradient(0, 0, 0, 270);
  [0, 0.45, 0.78, 1].forEach((at, i) => sky.addColorStop(at, T.sky[i]));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  T.sky2?.(ctx);

  skyClouds(ctx);

  // trees and bushes on the far slope, their feet hidden by the crest, so the hill reads as going on down beyond it
  beyond(ctx);

  // the hill: one body, painted from the light field, then brushed with blades of grass
  const hill = hillOutline(31);
  const base = underpaint();
  ctx.save();
  trace(ctx, hill);
  ctx.clip();
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(base, 0, 0);
  ctx.restore();
  for (let i = 0; i < 9000; i++) {
    const x = r() * W;
    const y = 160 + r() * (H - 160);
    const k = near(y) * (inOpen(x, y) ? 0.5 : 1);
    const v = light(x, y) + (r() - 0.5) * 0.22 + (r() < 0.5 ? 0.06 : -0.06);
    blade(ctx, x, y, (2 + r() * 3) * k, (r() - 0.45) * 2 * k, (0.7 + r() * 0.5) * k, grassCss(v, x, y));
  }
  ctx.restore();
  // blades standing up out of the hill's skyline
  for (let i = 0; i < hill.length - 2; i++) {
    const [x, y] = hill[i];
    if (y > 330) continue;
    for (let k = 0; k < 3; k++) {
      const bx = x + (r() - 0.5) * 3;
      const v = light(bx, y + 3) + (r() - 0.5) * 0.15;
      const out = (x - 180) / 176;
      blade(ctx, bx, y + 2.2, (2.2 + r() * 2.4) * near(y), out * 1.6 + (r() - 0.5) * 1.4, 0.8 * near(y), grassCss(v, bx, y));
    }
  }
  // taller tufts here and there along the crest, dark against the sky
  const sr = rng(17);
  for (let i = 0; i < hill.length - 2; i++) {
    const [x, y] = hill[i];
    if (y > 300 || sr() > 0.4) continue;
    for (let k = 0; k < 5; k++) {
      const bx = x + (sr() - 0.5) * 3.6;
      const out = (x - 180) / 176;
      blade(ctx, bx, y + 2.6, (3 + sr() * 3.4) * near(y), out * 1.4 + (sr() - 0.5) * 2.4, 0.75 * near(y), grassCss(light(bx, y + 3) - 0.06 + (sr() - 0.5) * 0.14, bx, y));
    }
  }

  // the stepping stones climbing the front of the hill
  const path = [
    [176, 336, 7, 3.2], [190, 344, 6.5, 3], [180, 354, 8.5, 3.8], [166, 366, 9, 4], [184, 376, 10, 4.4],
    [172, 392, 12, 5], [194, 404, 11, 5], [178, 420, 14, 6], [200, 436, 15, 6.4], [170, 448, 16, 6.5],
  ];
  tinted(ctx, T.stones, (g) => path.forEach(([x, y, w, h], i) => stone(g, x, y, w, h, 700 + i * 11)));
  // tufts lapping the stones' edges
  for (const [x, y, w, h] of path) {
    for (let k = 0; k < 5; k++) {
      const a = r() * Math.PI * 2;
      const bx = x + Math.cos(a) * w * 1.02;
      const by = y + Math.sin(a) * h * 1.02 + h * 0.35;
      blade(ctx, bx, by + 1, (1.6 + r() * 2) * near(by), (r() - 0.5) * 1.6, 0.8 * near(by), grassCss(light(bx, by) + 0.04, bx, by));
    }
  }

  // bushes on the shoulders, behind the beds
  tinted(ctx, T.bushes, (g) => {
    bush(g, 40, crestY(40) + 14, 0.8, 71);
    bush(g, 322, crestY(322) + 11, 0.75, 72);
  });

  paintTiles(ctx, r);

  // flowers scattered in drifts over the hill, white, pink and yellow, bigger toward the viewer
  const drift = noise2(401);
  ctx.save();
  trace(ctx, hill);
  ctx.clip();
  for (let i = 0; i < 2600; i++) {
    const x = r() * W;
    const y = 168 + r() * (H - 168);
    if (drift(x / 26, y / 16) < (T.drift ?? 0.56) && r() < 0.85) continue;
    if (Math.abs(x - DIA.cx) / (DIA.a + 6) + Math.abs(y - DIA.cy) / (DIA.b + 3) <= 1 || path.some(([px, py, w, h]) => Math.hypot((x - px) / (w + 3), (y - py) / (h + 3)) < 1)) continue;
    const k = near(y);
    const roll = r();
    const [colour, heart] = T.flower(roll);
    if (k > 1.35 && r() < 0.18) daisy(ctx, x, y, k * 0.55, colour, heart);
    else soft(ctx, x, y, 0.55 * k + r() * 0.3, 0.42 * k + r() * 0.2, colour, 0.95, 0.12);
  }
  // where the theme's own scenery may stand: off the garden, the stones and the three places
  const free = (x, y, pad = 0) => Math.abs(x - DIA.cx) / (DIA.a + 6 + pad) + Math.abs(y - DIA.cy) / (DIA.b + 3 + pad / 2) > 1 && !path.some(([px, py, w, h]) => Math.hypot((x - px) / (w + 3 + pad), (y - py) / (h + 3 + pad)) < 1);
  const corners = [grid(0, 0), grid(N, 0), grid(N, N), grid(0, N)];
  const placed = (x, y, pad = 0) => PLACES.some(([px, py, rr]) => Math.hypot((x - px) / (rr + pad), (y - py) / ((rr + pad) * 0.62)) < 1);
  ctx.restore();
  // its scenery stands over the hill's skyline, so only the ground it lays is kept inside the hill
  const clipped = (paint) => {
    ctx.save();
    trace(ctx, hill);
    ctx.clip();
    paint();
    ctx.restore();
  };
  T.hill?.(ctx, { free: (x, y, pad = 0) => free(x, y, pad) && !placed(x, y, pad), onHill: (x, y) => y > crestY(x) + 2, near, crestY, corners, DIA, path, places: PLACES, clipped });
}

/** Where the hut, the stall and the apple tree stand on the meadow (shared garden-scene.ts), kept clear of a look's scenery. */
const PLACES = [[90, 332, 26], [134, 376, 24], [264, 364, 30]];

/** Paints into a layer of its own and washes it with a theme's tint, or straight onto the hill when there is none. */
function tinted(ctx, tint, paint) {
  if (!tint) return paint(ctx);
  const [c, g] = layer();
  paint(g);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = tint[0];
  g.globalAlpha = tint[1];
  g.fillRect(0, 0, c.width, c.height);
  g.restore();
  put(ctx, c);
}

/** Low banks along the horizon beside the hill's shoulders, hazed by distance and melting downward. */
function horizon(ctx) {
  const side = [[-10, 236, 20], [20, 246, 18], [46, 258, 16], [-4, 268, 22], [26, 280, 18], [8, 298, 20]];
  const masses = [...side, ...side.map(([x, y, q]) => [W - x, y, q])].map(([x, y, q]) => [x, y, q, 0, x < W / 2 ? 0 : 1]);
  cloud(ctx, grow(masses, 42, { depth: 2 }), 52, { ...at, ramp: T.cloud, base: 306, melt: 54, haze: T.horizonHaze, hazeAlpha: 0.35 });
}

/**
 * The great cumulus behind the hill: a dome on top, a middle tier in front of its shaded underside, and a wide base
 * running out to both edges of the sky, each tier nearer than the one above it, the base melting into the haze.
 */
function skyClouds(ctx) {
  horizon(ctx);
  const dome = [
    [159, 80, 20, 0], [185, 76, 18, -1], [209, 86, 16, -3], [135, 102, 20, 1], [167, 103, 22, 3], [198, 104, 21, 0],
    [218, 112, 15, -1], [124, 119, 15, 3], [152, 123, 18, 4], [192, 125, 20, 0], [136, 131, 15, 3], [172, 125, 17, 3],
  ];
  const middle = [[119, 150, 16, 9], [134, 135, 17, 9], [161, 135, 20, 11], [192, 144, 17, 5], [218, 140, 18, 4], [234, 152, 15, 4], [146, 152, 16, 9], [173, 154, 16, 8]];
  const base = [
    [98, 174, 21, 16], [126, 168, 20, 17], [156, 171, 22, 18], [189, 175, 20, 17], [222, 165, 21, 16], [249, 152, 20, 15], [262, 168, 20, 15],
    [113, 208, 29, 18], [165, 214, 32, 20], [218, 211, 30, 18], [258, 203, 26, 17], [76, 168, 20, 16],
    [-10, 142, 20, 12], [14, 150, 26, 14], [48, 160, 20, 16], [4, 192, 28, 16], [52, 186, 30, 18], [290, 160, 24, 16],
    [298, 134, 22, 15], [330, 128, 30, 14], [358, 150, 28, 13], [312, 182, 30, 16], [362, 190, 28, 14],
  ];
  const masses = [dome, middle, base].flatMap((tier, k) => tier.map((m) => [...m, k]));
  // its crown stays a little below the top of the view a half-grown garden is seen through, so sky shows above it
  cloud(ctx, grow(masses, 74, { ceiling: 58 }), 74, { ...at, ramp: T.cloud, base: 228, melt: 50, mist: T.mist, mistFrom: 150, melds: 18 });
}

/** The sea is nearer, so its shade is paler than that of the sky's clouds. */
const SEA = [
  [-1, [150, 186, 212]],
  [-0.5, [165, 197, 218]],
  [-0.15, [184, 209, 226]],
  [0.15, [205, 222, 233]],
  [0.4, [225, 233, 239]],
  [0.65, [240, 242, 243]],
  [1, [252, 252, 250]],
];

/** The sea of cloud the hill stands in: hazy far billows at its foot, banks rising along both sides, two near rows. */
export function paintClouds(ctx) {
  const r = rng(9);
  const sea = { ...at, ramp: T.sea ?? SEA, melds: 14 };
  const far = [];
  for (let x = 36; x < 336; x += 16 + r() * 10) far.push([x, 428 + r() * 10 - Math.sin(((x - 36) / 300) * Math.PI) * 6, 9 + r() * 10]);
  cloud(ctx, grow(far, 60, { depth: 2 }), 61, { ...sea, haze: T.seaHaze, hazeAlpha: 0.25 });
  // billow over billow up each side, climbing the hill's flanks so they sink into cloud, mirrored about the middle, the lower ones nearer
  const side = (dir, x0) => {
    const m = [[30, 214, 9], [-8, 212, 13], [22, 230, 11], [-6, 232, 15], [14, 246, 14], [10, 264, 16], [-2, 266, 20], [14, 290, 18], [-4, 300, 22], [0, 318, 24], [26, 338, 18], [6, 368, 32], [44, 382, 22], [18, 414, 38], [62, 424, 26], [94, 446, 20], [-12, 448, 36]];
    return m.map(([x, y, q]) => [x0 + dir * x + (r() - 0.5) * 4, y + (r() - 0.5) * 4, q * (0.9 + r() * 0.2), (y - 318) * 0.35]);
  };
  cloud(ctx, grow(side(1, -8), 62), 62, sea);
  cloud(ctx, grow(side(-1, 368), 65), 65, sea);
  const near = [];
  for (let x = 40; x < 330; x += 24 + r() * 12) near.push([x, 452 + r() * 8, 16 + r() * 10]);
  cloud(ctx, grow(near, 64, { depth: 2 }), 63, sea);
  const front = [];
  for (let x = -30; x < W + 40; x += 44 + r() * 20) front.push([x, 486 + r() * 8, 30 + r() * 14]);
  cloud(ctx, grow(front, 66), 66, sea);
}
