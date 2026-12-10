// The things a garden holds, painted in gouache about their foot at (0,0), lit from the upper left like the hill and clouds.
import { rng, wobblyEllipse, wobblyRect, gouache, stroke, curve, soft, dense } from './painter.js';
import { paintTree, paintBush, paintCabbages, layerOf, contour, warmth } from './trees.js';
import { roses, poppies, narcissus, irises, daisies, crownImperials } from './flowers.js';
import { well } from './well.js';
import { beehive } from './beehive.js';

const shadow = (ctx, rx, ry = rx * 0.32, x = 0) => soft(ctx, x + rx * 0.12, 0.6, rx, ry, '#1d4a1d', 0.4, 1.4);

function blob(ctx, x, y, rx, ry, seed, o) {
  gouache(ctx, wobblyEllipse(x, y, rx, ry, seed, o.wobble ?? 0.08, 40, o.rot ?? 0), {
    lightAt: [0.32, 0.26],
    lightSize: 0.7,
    rimWidth: 1.8,
    rimSoft: 0.9,
    rimAlpha: 0.55,
    ...o,
  });
}

/** A polygon filled as gouache, for trunks, poles, planks and stone. */
function slab(ctx, pts, o) {
  gouache(ctx, pts.length < 12 ? dense(pts, 4) : pts, { lightAt: [0.3, 0.3], lightSize: 0.8, rimWidth: 1.6, rimSoft: 0.8, rimAlpha: 0.55, ...o });
}

function marks(ctx, cx, cy, rx, ry, seed, colour, count, size = 1.4, alpha = 0.9) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    const x = cx + Math.cos(a) * rx * d;
    const y = cy + Math.sin(a) * ry * d;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.6 + r() * 1.2);
    soft(ctx, 0, 0, size * (0.8 + r() * 0.5), size * 0.5, colour, alpha, 0.15);
    ctx.restore();
  }
}

/** A sleepy little face, for the vegetables that have one. */
function face(ctx, x, y, s = 1) {
  stroke(ctx, curve(x - 3.2 * s, y, x - 2.4 * s, y + 0.9 * s, x - 1.6 * s, y, 4), '#3a2414', 0.65 * s);
  stroke(ctx, curve(x + 1.6 * s, y, x + 2.4 * s, y + 0.9 * s, x + 3.2 * s, y, 4), '#3a2414', 0.65 * s);
  stroke(ctx, curve(x - 0.7 * s, y + 1.6 * s, x, y + 2.3 * s, x + 0.7 * s, y + 1.6 * s, 4), '#3a2414', 0.55 * s);
  soft(ctx, x - 4 * s, y + 1.4 * s, 1.2 * s, 0.7 * s, '#f28a8a', 0.6, 0.3);
  soft(ctx, x + 4 * s, y + 1.4 * s, 1.2 * s, 0.7 * s, '#f28a8a', 0.6, 0.3);
}

function leaf(ctx, x, y, len, angle, colour, light) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const pts = [];
  for (let i = 0; i <= 10; i++) pts.push([(len * i) / 10, -Math.sin((Math.PI * i) / 10) * len * 0.28]);
  for (let i = 10; i >= 0; i--) pts.push([(len * i) / 10, Math.sin((Math.PI * i) / 10) * len * 0.22]);
  gouache(ctx, pts, { base: colour, light, lightAt: [0.3, 0.2], lightSize: 0.8, rim: '#245a22', rimWidth: 0.9, rimSoft: 0.4, rimAlpha: 0.5 });
  stroke(ctx, [[len * 0.12, 0], [len * 0.8, -len * 0.02]], light, 0.45, 0.8);
  ctx.restore();
}

/** A tree of a kind at a stage: 1 a sprout, 2 a sapling, 3 young, 4 grown, 5 grown and bearing. */
export function tree(kind = 'oak', stage = 4) {
  return (ctx) => (stage <= 1 ? sprout(ctx) : paintTree(ctx, kind, stage));
}

export function sprout(ctx) {
  soft(ctx, 0, 0, 5, 1.6, '#5e2c18', 0.5, 0.6);
  stroke(ctx, curve(0, 0, -0.4, -3, 0.2, -6, 6), '#4f9a3a', 1);
  leaf(ctx, 0.2, -5.6, 5, -0.5, '#6cb648', '#c4e68a');
  leaf(ctx, 0, -5, 4.4, Math.PI + 0.45, '#5aa63e', '#b8de7a');
}

export function seeds(ctx) {
  const r = rng(8);
  for (let i = 0; i < 9; i++) soft(ctx, -10 + (i % 3) * 10 + r() * 2, -6 + Math.floor(i / 3) * 5 + r(), 1, 0.7, '#f2d9a6', 0.95, 0.1);
}

export function sunflowers(ctx) {
  shadow(ctx, 14, 3.5);
  [[-9, 34, -0.12], [1, 44, 0.04], [10, 30, 0.16]].forEach(([x, h, lean], i) => {
    stroke(ctx, curve(x, 0, x + lean * h * 0.3, -h * 0.5, x + lean * h, -h, 8), '#3f7e2e', 1.4);
    leaf(ctx, x + lean * h * 0.3, -h * 0.4, 7, -0.5 + i * 0.3, '#4f9a3a', '#a8d65c');
    leaf(ctx, x + lean * h * 0.4, -h * 0.55, 6, Math.PI + 0.4, '#4a9136', '#9ccd58');
    const hx = x + lean * h;
    const hy = -h;
    const r = rng(i + 30);
    for (let p = 0; p < 14; p++) {
      const a = (p / 14) * Math.PI * 2 + r() * 0.2;
      ctx.save();
      ctx.translate(hx + Math.cos(a) * 3.8, hy + Math.sin(a) * 3.4);
      ctx.rotate(a);
      gouache(ctx, wobblyEllipse(0, 0, 2.8, 1.2, i * 50 + p, 0.08, 16), { base: '#f6c22c', light: '#ffe58a', lightAt: [0.3, 0.3], rim: '#c98a12', rimWidth: 0.7, rimSoft: 0.3, rimAlpha: 0.5 });
      ctx.restore();
    }
    blob(ctx, hx, hy, 3.6, 3.3, i + 40, { base: '#6b3f1d', light: '#94623a', rim: '#3d2210', rimWidth: 1, rimAlpha: 0.6 });
    marks(ctx, hx, hy, 2.4, 2.2, i + 41, '#3d2210', 8, 0.45);
  });
}

export function tulips(ctx) {
  shadow(ctx, 15, 3);
  const cols = [['#e0413e', '#ff9b86'], ['#f5c434', '#fff0a8'], ['#ef7fa6', '#ffd3e2'], ['#e0413e', '#ff9b86'], ['#f5c434', '#fff0a8']];
  cols.forEach(([c, l], i) => {
    const x = -13 + i * 6.5;
    const h = 12 + ((i * 7) % 5);
    leaf(ctx, x, -1, 7, -1.9 + (i % 2) * 0.5, '#4f9a3a', '#a8d65c');
    stroke(ctx, curve(x, 0, x + 0.6, -h * 0.5, x, -h, 6), '#3f7e2e', 0.9);
    const cup = [[x - 2.4, -h - 4.6], [x - 1.2, -h - 3.2], [x, -h - 5], [x + 1.2, -h - 3.2], [x + 2.4, -h - 4.6], [x + 2.2, -h - 1], [x, -h + 0.6], [x - 2.2, -h - 1]];
    gouache(ctx, cup, { base: c, light: l, lightAt: [0.3, 0.3], lightSize: 0.8, rim: '#7d1f1d', rimWidth: 0.8, rimSoft: 0.4, rimAlpha: 0.4 });
  });
}

export function lavender(ctx) {
  shadow(ctx, 15, 3.4);
  const r = rng(61);
  for (let i = 0; i < 9; i++) {
    const x = -13 + i * 3.3 + (r() - 0.5) * 1.5;
    const h = 11 + r() * 6;
    const lean = (x / 14) * 3;
    stroke(ctx, curve(x, 0, x + lean * 0.3, -h * 0.5, x + lean, -h, 6), '#6f9a5a', 0.7);
    for (let k = 0; k < 6; k++) {
      const t = 0.55 + k * 0.09;
      const px = x + lean * t * t;
      const py = -h * t;
      soft(ctx, px - 0.5, py, 1.1, 1.3, k % 2 ? '#8c6bc7' : '#a888dc', 1, 0.12);
    }
    soft(ctx, x + lean - 0.3, -h - 0.4, 0.5, 0.5, '#e6dcfa', 0.9, 0.1);
  }
  for (let i = 0; i < 6; i++) leaf(ctx, -12 + i * 5, -0.5, 5, -2.2 + (i % 2) * 1.2, '#7fa86a', '#c4dcb0');
}

export function tomatoes(ctx) {
  shadow(ctx, 15, 3.5);
  [-8, 8].forEach((x, i) => {
    slab(ctx, [[x - 0.8, 0], [x + 0.8, 0], [x + 0.6, -30], [x - 0.6, -30]], { base: '#b98b55', light: '#dcb47e', rim: '#6d4a26' });
    const r = rng(70 + i);
    for (let k = 0; k < 7; k++) leaf(ctx, x + (r() - 0.5) * 4, -4 - k * 3.6, 5 + r() * 2, (k % 2 ? -0.3 : Math.PI + 0.3) + (r() - 0.5) * 0.4, '#3f8a34', '#9ccd58');
    for (let k = 0; k < 4; k++) {
      const fx = x + (k % 2 ? 2.6 : -2.6) + (r() - 0.5);
      const fy = -8 - k * 5.6;
      blob(ctx, fx, fy, 2.6, 2.4, i * 9 + k, { base: k === 3 ? '#e98a2e' : '#dd3b30', light: '#ffb29a', lightAlpha: 0.6, rim: '#7a1a14', rimWidth: 0.8, rimAlpha: 0.5, wobble: 0.05 });
      soft(ctx, fx - 0.9, fy - 1, 0.6, 0.45, '#fff4e6', 0.9, 0.08);
      soft(ctx, fx, fy - 2.4, 1.2, 0.5, '#3f8a34', 1, 0.1);
    }
  });
}

export function pumpkin(ctx) {
  shadow(ctx, 15, 4);
  leaf(ctx, -6, -2, 10, Math.PI + 0.35, '#3f8a34', '#9ccd58');
  leaf(ctx, 6, -2, 9, -0.25, '#4a9638', '#a8d65c');
  const lobes = [[-8, -8, 6.5, 7.5], [8, -8, 6.5, 7.5], [-4, -8.6, 6.5, 8.2], [4, -8.6, 6.5, 8.2], [0, -9, 6.5, 8.6]];
  lobes.forEach(([x, y, rx, ry], i) => blob(ctx, x, y, rx, ry, 80 + i, { base: '#e8862c', light: '#ffc177', shade: '#a6461a', shadeAlpha: 0.5, rim: '#8a3a14', rimWidth: 1.2, rimAlpha: 0.55, wobble: 0.04 }));
  slab(ctx, [[-1, -16.5], [1.2, -16.8], [2.4, -21], [0.6, -21.4]], { base: '#6d7a2c', light: '#a9b552', rim: '#3d4618' });
  stroke(ctx, curve(2, -20, 6, -24, 5, -18, 8), '#4f9a3a', 0.6);
  face(ctx, 0, -9, 1);
}

/** Four cabbage heads, built from veined leaves like the trees. */
export function cabbage(ctx) {
  paintCabbages(ctx, 41);
}

export function flag(ctx) {
  shadow(ctx, 6, 2);
  slab(ctx, [[-0.9, 0], [0.9, 0], [0.7, -46], [-0.7, -46]], { base: '#a8794b', light: '#d6aa76', rim: '#5d3d1e' });
  blob(ctx, 0, -46.6, 1.5, 1.4, 130, { base: '#e9bd3a', light: '#fff0a0', rim: '#8a6414', rimWidth: 0.6 });
  const fw = 26;
  const fh = 17;
  const wave = (t) => Math.sin(t * Math.PI * 1.6) * 1.6 * t;
  const band = (y0, y1, base, light) => {
    const pts = [];
    for (let i = 0; i <= 12; i++) pts.push([0.7 + (fw * i) / 12, -44 + y0 + wave(i / 12)]);
    for (let i = 12; i >= 0; i--) pts.push([0.7 + (fw * i) / 12, -44 + y1 + wave(i / 12)]);
    gouache(ctx, pts, { base, light, lightAt: [0.2, 0.3], lightSize: 0.9, lightAlpha: 0.6, rimAlpha: 0 });
  };
  band(0, fh / 3 + 0.3, '#d8282f', '#ff7b70');
  band(fh / 3, (fh * 2) / 3 + 0.3, '#fbf8ef', '#ffffff');
  band((fh * 2) / 3, fh, '#2a8a3e', '#7bcf6e');
  // a soft shade in each fold of the cloth
  for (let i = 0; i < 2; i++) soft(ctx, 9 + i * 10, -44 + fh / 2 + wave((9 + i * 10) / fw), 2.4, fh * 0.55, '#3a2a40', 0.12, 1.2);
  const sx = 0.7 + fw / 2;
  const sy = -44 + fh / 2 + wave(0.5);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillStyle = '#f2b51d';
  for (let i = 0; i < 21; i++) {
    const a = (i / 21) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a - 0.09) * 2.4, Math.sin(a - 0.09) * 2.4);
    ctx.lineTo(Math.cos(a) * 4.6, Math.sin(a) * 4.6);
    ctx.lineTo(Math.cos(a + 0.09) * 2.4, Math.sin(a + 0.09) * 2.4);
    ctx.fill();
  }
  ctx.restore();
  blob(ctx, sx, sy, 2.6, 2.6, 131, { base: '#f2b51d', light: '#ffe27a', rim: '#c48a10', rimWidth: 0.5, rimAlpha: 0.4, wobble: 0.02 });
}

export function bench(ctx) {
  shadow(ctx, 16, 3.4);
  const wood = { base: '#a8703f', light: '#d39c63', rim: '#5d3a1c' };
  [[-12, 0], [10, 0]].forEach(([x]) => slab(ctx, [[x - 1, 0], [x + 1.2, 0], [x + 1.2, -8], [x - 1, -8]], wood));
  slab(ctx, wobblyRect(-15, -10.5, 30, 3.4, 1.2, 140, 0.25), wood);
  slab(ctx, wobblyRect(-15, -19, 30, 3, 1.2, 141, 0.25), wood);
  slab(ctx, wobblyRect(-15, -14.6, 30, 3, 1.2, 142, 0.25), wood);
  [[-12], [10]].forEach(([x]) => slab(ctx, [[x - 0.8, -10], [x + 1, -10], [x + 1, -20], [x - 0.8, -20]], wood));
}

/** The league cup's gold, lit from the left, and the green of the Kanî crest for its enamel. */
const CUP_GOLD = [[0, '#a8691a'], [0.12, '#e8af3b'], [0.27, '#fff0b0'], [0.4, '#f8cf57'], [0.64, '#e0a12d'], [0.84, '#b5761b'], [1, '#8a5212']];
const CUP_ENAMEL = [[0, '#0c5f44'], [0.28, '#2fae80'], [0.5, '#17895f'], [1, '#0a4a36']];
const CUP_LINE = '#5a3410';

/** A gradient across a part from x0 to x1, in the given stops. */
function across(ctx, x0, x1, stops) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  for (const [at, colour] of stops) g.addColorStop(at, colour);
  return g;
}

/** Fills the path just traced with a paint and outlines it in the cup's line. */
function inked(ctx, paint, width = 0.5) {
  ctx.fillStyle = paint;
  ctx.fill();
  ctx.strokeStyle = CUP_LINE;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** A round tier seen a little from above: its front between a top and a bottom ellipse. */
function tier(ctx, top, bottom, topHalf, bottomHalf) {
  ctx.beginPath();
  ctx.moveTo(-topHalf, top);
  ctx.lineTo(-bottomHalf, bottom);
  ctx.ellipse(0, bottom, bottomHalf, bottomHalf * 0.2, 0, Math.PI, 0, true);
  ctx.lineTo(topHalf, top);
  ctx.ellipse(0, top, topHalf, topHalf * 0.2, 0, 0, Math.PI, false);
  ctx.closePath();
}

/**
 * The keepsake for a league promotion: a tall gold cup with ear handles, the shield of Kanî (the league a first
 * promotion reaches) set into its bowl, standing on a base of the same green enamel banded in gold.
 */
export function trophy(ctx) {
  shadow(ctx, 12, 3.4);
  // the ear handles, behind the bowl where they meet it
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 7.6, -31);
    ctx.bezierCurveTo(side * 11.6, -33.6, side * 14.4, -30.4, side * 13.1, -26.5);
    ctx.bezierCurveTo(side * 12.3, -23.8, side * 9.2, -22, side * 6, -21.3);
    ctx.lineCap = 'round';
    ctx.strokeStyle = CUP_LINE;
    ctx.lineWidth = 2.7;
    ctx.stroke();
    ctx.strokeStyle = side < 0 ? '#f3c454' : '#c98a22';
    ctx.lineWidth = 1.7;
    ctx.stroke();
    ctx.strokeStyle = side < 0 ? '#fff3c2' : '#e8b444';
    ctx.lineWidth = 0.45;
    ctx.stroke();
  }
  // the base: green enamel between gold bands
  tier(ctx, -6.4, -0.2, 7.2, 8.4);
  inked(ctx, across(ctx, -8.4, 8.4, CUP_ENAMEL));
  tier(ctx, -1.7, -0.2, 8.1, 8.4);
  inked(ctx, across(ctx, -8.4, 8.4, CUP_GOLD), 0.4);
  tier(ctx, -6.4, -5.3, 7.2, 7.4);
  inked(ctx, across(ctx, -7.4, 7.4, CUP_GOLD), 0.4);
  ctx.beginPath();
  ctx.ellipse(0, -6.4, 7.2, 1.44, 0, 0, Math.PI * 2);
  inked(ctx, across(ctx, -7.2, 7.2, CUP_GOLD), 0.4);
  // the foot and the stem with its knot, flaring into the bowl
  ctx.beginPath();
  ctx.moveTo(-4.6, -6.9);
  ctx.bezierCurveTo(-3.5, -8.4, -1.6, -9.2, -1.2, -10.9);
  ctx.lineTo(-1, -13.8);
  ctx.bezierCurveTo(-1.6, -14.6, -2.7, -15.3, -3.2, -16.4);
  ctx.lineTo(3.2, -16.4);
  ctx.bezierCurveTo(2.7, -15.3, 1.6, -14.6, 1, -13.8);
  ctx.lineTo(1.2, -10.9);
  ctx.bezierCurveTo(1.6, -9.2, 3.5, -8.4, 4.6, -6.9);
  ctx.ellipse(0, -6.9, 4.6, 0.9, 0, 0, Math.PI, false);
  ctx.closePath();
  inked(ctx, across(ctx, -4.6, 4.6, CUP_GOLD));
  ctx.beginPath();
  ctx.ellipse(0, -11.8, 2, 0.95, 0, 0, Math.PI * 2);
  inked(ctx, across(ctx, -2, 2, CUP_GOLD), 0.4);
  // the bowl, its light down the left and a glint of it thrown back on the right
  ctx.beginPath();
  ctx.moveTo(-8.6, -33.6);
  ctx.bezierCurveTo(-8.8, -27.5, -7.2, -20.6, -2.6, -16.7);
  ctx.quadraticCurveTo(0, -15.4, 2.6, -16.7);
  ctx.bezierCurveTo(7.2, -20.6, 8.8, -27.5, 8.6, -33.6);
  ctx.closePath();
  inked(ctx, across(ctx, -8.8, 8.8, CUP_GOLD));
  soft(ctx, -5.6, -26.5, 0.8, 4.6, '#fffbe0', 0.75, 0.35);
  soft(ctx, 6.9, -27.5, 0.45, 3, '#fbe08a', 0.5, 0.3);
  // the rim, and the inside of the cup in its own shade
  ctx.beginPath();
  ctx.ellipse(0, -33.6, 8.6, 1.9, 0, 0, Math.PI * 2);
  inked(ctx, across(ctx, -8.6, 8.6, CUP_GOLD));
  ctx.beginPath();
  ctx.ellipse(0, -33.5, 7.5, 1.3, 0, 0, Math.PI * 2);
  const inside = ctx.createLinearGradient(0, -34.8, 0, -32.2);
  inside.addColorStop(0, '#8e5412');
  inside.addColorStop(1, '#d8992c');
  inked(ctx, inside, 0.35);
  // the league's own shield set into the bowl, so the cup reads as the league's at a glance
  stand(ctx, art.leagueCrest, 0, -19, 10.4);
  // a spark of light where the sun catches the rim
  ctx.save();
  ctx.translate(-6, -34);
  ctx.fillStyle = '#fffbe8';
  ctx.beginPath();
  ctx.moveTo(0, -2.4);
  ctx.quadraticCurveTo(0.25, -0.25, 2.4, 0);
  ctx.quadraticCurveTo(0.25, 0.25, 0, 2.4);
  ctx.quadraticCurveTo(-0.25, 0.25, -2.4, 0);
  ctx.quadraticCurveTo(-0.25, -0.25, 0, -2.4);
  ctx.fill();
  ctx.restore();
}

/** A woven kilim laid on the grass with a pot of tea and two tulip glasses. */
const KILIM = { edge: '#6e1d19', red: '#a8312b', indigo: '#22346a', ochre: '#dca443', cream: '#f2e4c0', fringe: '#efe3c6' };

/** A diamond woven the way a kilim weaves its diagonals, in short steps rather than one smooth slope. */
function stepped(g, cx, cy, hx, hy, steps) {
  const q = [[0, -hy]];
  for (let i = 0; i < steps; i++) {
    const x = (hx * (i + 1)) / steps;
    q.push([x, q[q.length - 1][1]], [x, -hy + (hy * (i + 1)) / steps]);
  }
  const ring = [q, q.map(([x, y]) => [x, -y]).reverse(), q.map(([x, y]) => [-x, -y]), q.map(([x, y]) => [-x, y]).reverse()].flat();
  g.beginPath();
  ring.forEach(([x, y], i) => (i ? g.lineTo(cx + x, cy + y) : g.moveTo(cx + x, cy + y)));
  g.closePath();
}

/** The kilim itself, drawn in its own flat coordinates (length along x, width along y) and laid on the square. */
function kilim(g) {
  const fill = (colour) => {
    g.fillStyle = colour;
    g.fill();
  };
  const rect = (x0, y0, x1, y1) => {
    g.beginPath();
    g.rect(x0, y0, x1 - x0, y1 - y0);
  };
  rect(-38, -24, 38, 24);
  fill(KILIM.edge);
  rect(-37, -23, 37, 23);
  fill(KILIM.indigo);
  // the border: a running row of small diamonds round the indigo band
  const r = rng(77);
  let k = 0;
  for (let x = -33; x <= 33; x += 5.5) {
    for (const y of [-20, 20]) {
      stepped(g, x, y, 2.1, 2.1, 1);
      fill(k++ % 2 ? KILIM.ochre : KILIM.cream);
    }
  }
  for (let y = -13.5; y <= 13.5; y += 5.4) {
    for (const x of [-34, 34]) {
      stepped(g, x, y, 1.9, 2.1, 1);
      fill(k++ % 2 ? KILIM.ochre : KILIM.cream);
    }
  }
  rect(-31, -17.2, 31, 17.2);
  fill(KILIM.cream);
  rect(-30.2, -16.4, 30.2, 16.4);
  fill(KILIM.red);
  // the slight bands of a hand-dyed field, where one batch of wool came out a touch lighter or darker
  for (const [x, w, c] of [[-24, 5, 'rgba(255, 190, 150, 0.08)'], [-6, 3, 'rgba(60, 10, 10, 0.08)'], [9, 6, 'rgba(255, 190, 150, 0.06)']]) {
    rect(x, -16.4, x + w, 16.4);
    fill(c);
  }
  // three medallions, the middle one in gold, each stepped diamond holding a smaller one
  [-19.5, 0, 19.5].forEach((cx, i) => {
    stepped(g, cx, 0, 8.6, 13.4, 4);
    fill(i === 1 ? KILIM.ochre : KILIM.indigo);
    stepped(g, cx, 0, 5.8, 9, 3);
    fill(KILIM.cream);
    stepped(g, cx, 0, 3.4, 5.3, 2);
    fill(KILIM.red);
    stepped(g, cx, 0, 1.5, 2.3, 1);
    fill(i === 1 ? KILIM.indigo : KILIM.ochre);
  });
  // small eyes between the medallions
  for (const x of [-9.75, 9.75]) {
    for (const y of [-10.5, 10.5]) {
      stepped(g, x, y, 1.6, 2.2, 1);
      fill(KILIM.cream);
      stepped(g, x, y, 0.6, 0.85, 1);
      fill(KILIM.indigo);
    }
  }
  // the weave: fine weft ridges across the whole rug
  g.strokeStyle = 'rgba(40, 8, 8, 0.07)';
  g.lineWidth = 0.35;
  for (let y = -23.5; y <= 23.5; y += 1.1) {
    g.beginPath();
    g.moveTo(-37, y + (r() - 0.5) * 0.2);
    g.lineTo(37, y + (r() - 0.5) * 0.2);
    g.stroke();
  }
  // knotted fringe at the two ends
  g.strokeStyle = KILIM.fringe;
  g.lineWidth = 0.7;
  g.lineCap = 'round';
  for (const sgn of [-1, 1]) {
    for (let y = -22.5; y <= 22.6; y += 2.5) {
      g.beginPath();
      g.moveTo(sgn * 38, y);
      g.lineTo(sgn * (41 + r() * 1.4), y + (r() - 0.5) * 1.2);
      g.stroke();
    }
  }
}

/** A tulip-shaped tea glass on its saucer, amber tea inside, the glass catching the light on its left. */
function teaGlass(g, x, y) {
  g.beginPath();
  g.ellipse(x, y, 1.75, 0.62, 0, 0, Math.PI * 2);
  g.fillStyle = '#f8f5ef';
  g.fill();
  g.strokeStyle = '#c99a3e';
  g.lineWidth = 0.2;
  g.stroke();
  g.beginPath();
  g.ellipse(x, y, 1.05, 0.36, 0, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(178, 48, 42, 0.7)';
  g.lineWidth = 0.18;
  g.stroke();
  const h = 3.9;
  const side = (s) => [[x + s * 0.95, y - 0.15], [x + s * 0.72, y - h * 0.45], [x + s * 1.18, y - h]];
  const outline = () => {
    const [a, b, c] = side(-1);
    const [d, e, f] = side(1);
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.quadraticCurveTo(b[0] - 0.25, b[1] + 0.6, b[0], b[1]);
    g.quadraticCurveTo(b[0] + 0.05, b[1] - 1, c[0], c[1]);
    g.lineTo(f[0], f[1]);
    g.quadraticCurveTo(e[0] - 0.05, e[1] - 1, e[0], e[1]);
    g.quadraticCurveTo(e[0] + 0.25, e[1] + 0.6, d[0], d[1]);
    g.closePath();
  };
  g.save();
  outline();
  g.clip();
  const tea = g.createLinearGradient(x - 1.2, 0, x + 1.2, 0);
  tea.addColorStop(0, '#e8833f');
  tea.addColorStop(0.45, '#b8401b');
  tea.addColorStop(1, '#6e1b0c');
  g.fillStyle = tea;
  g.fillRect(x - 2, y - h * 0.84, 4, h);
  g.fillStyle = 'rgba(255, 255, 255, 0.28)';
  g.fillRect(x - 2, y - h - 0.2, 4, h * 0.16 + 0.2);
  g.restore();
  g.beginPath();
  g.ellipse(x, y - h * 0.84, 0.92, 0.26, 0, 0, Math.PI * 2);
  g.fillStyle = '#f0a05a';
  g.fill();
  outline();
  g.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  g.lineWidth = 0.16;
  g.stroke();
  g.beginPath();
  g.ellipse(x, y - h, 1.18, 0.34, 0, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  g.lineWidth = 0.18;
  g.stroke();
  g.beginPath();
  g.moveTo(x - 0.62, y - h * 0.3);
  g.quadraticCurveTo(x - 0.5, y - h * 0.55, x - 0.85, y - h * 0.9);
  g.strokeStyle = 'rgba(255, 252, 240, 0.9)';
  g.lineWidth = 0.22;
  g.stroke();
}

/** A copper body for the teapots: wide at the foot, narrowing to a lidded neck, lit on its left. */
function copperPot(g, x, y, w, h, neck) {
  g.beginPath();
  g.moveTo(x - w / 2, y - h * 0.18);
  g.bezierCurveTo(x - w / 2, y - h * 0.8, x - neck, y - h * 0.88, x - neck, y - h);
  g.lineTo(x + neck, y - h);
  g.bezierCurveTo(x + neck, y - h * 0.88, x + w / 2, y - h * 0.8, x + w / 2, y - h * 0.18);
  g.quadraticCurveTo(x + w / 2, y + 0.15, x, y + 0.15);
  g.quadraticCurveTo(x - w / 2, y + 0.15, x - w / 2, y - h * 0.18);
  g.closePath();
  const cu = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  cu.addColorStop(0, '#f6c08a');
  cu.addColorStop(0.3, '#d47c3e');
  cu.addColorStop(0.75, '#9c4a1e');
  cu.addColorStop(1, '#5c2710');
  g.fillStyle = cu;
  g.fill();
  g.beginPath();
  g.moveTo(x - w * 0.3, y - h * 0.25);
  g.quadraticCurveTo(x - w * 0.36, y - h * 0.55, x - neck * 0.7, y - h * 0.85);
  g.strokeStyle = 'rgba(255, 244, 220, 0.75)';
  g.lineWidth = 0.3;
  g.stroke();
  g.beginPath();
  g.ellipse(x, y - h, neck, neck * 0.32, 0, 0, Math.PI * 2);
  g.fillStyle = '#7a3a17';
  g.fill();
}

/**
 * A kilim laid flat along the square, its border of small diamonds and three stepped medallions in madder red, indigo and
 * gold, with a brass tray of tea on it: the double copper teapot and two glasses on their saucers.
 */
export function teaRug(ctx) {
  soft(ctx, 0.4, 0.6, 14.5, 6, '#1d4a1d', 0.22, 0.9);
  // the rug's size on its square
  const k = 1.16;
  const [c, g] = layerOf(ctx);
  // the rug's thin edge, then the rug laid in the square's own slant
  const at = (x, y) => [0.21 * k * (x - y), 0.11 * k * (x + y)];
  g.beginPath();
  [[-38, 24], [38, 24], [38, -24]].map(([x, y]) => at(x, y)).forEach(([x, y], i) => (i ? g.lineTo(x, y + 0.7) : g.moveTo(x, y + 0.7)));
  [[38, -24], [38, 24], [-38, 24]].map(([x, y]) => at(x, y)).forEach(([x, y]) => g.lineTo(x, y));
  g.closePath();
  g.fillStyle = '#4a1511';
  g.fill();
  g.save();
  g.transform(0.21 * k, 0.11 * k, -0.21 * k, 0.11 * k, 0, 0);
  kilim(g);
  g.restore();
  // the tray, off to the near end, its shadow falling up and to the right on the rug
  const [tx, ty] = at(17, 2);
  soft(g, tx + 1.4, ty - 0.4, 5.4, 2.2, '#2a0c08', 0.4, 0.6);
  g.save();
  g.translate(tx, ty);
  g.scale(1.3, 1.3);
  g.translate(-tx, -ty);
  g.beginPath();
  g.ellipse(tx, ty + 0.45, 6, 3.1, 0, 0, Math.PI * 2);
  g.fillStyle = '#6f4c16';
  g.fill();
  g.beginPath();
  g.ellipse(tx, ty, 6, 3.1, 0, 0, Math.PI * 2);
  g.fillStyle = '#b8892f';
  g.fill();
  const brass = g.createRadialGradient(tx - 2.6, ty - 1.4, 0.3, tx, ty, 6);
  brass.addColorStop(0, '#fff0bd');
  brass.addColorStop(0.45, '#e2bb62');
  brass.addColorStop(1, '#a87b26');
  g.beginPath();
  g.ellipse(tx, ty + 0.1, 5.3, 2.7, 0, 0, Math.PI * 2);
  g.fillStyle = brass;
  g.fill();
  g.beginPath();
  g.ellipse(tx, ty + 0.1, 3.4, 1.72, 0, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(120, 84, 24, 0.45)';
  g.lineWidth = 0.22;
  g.stroke();
  g.beginPath();
  g.ellipse(tx, ty, 6, 3.1, 0, Math.PI * 1.05, Math.PI * 1.55);
  g.strokeStyle = 'rgba(255, 246, 210, 0.85)';
  g.lineWidth = 0.3;
  g.stroke();
  // the double teapot: a kettle below, the small pot of strong tea sitting in its neck
  const [px, py] = [tx - 1.8, ty - 0.2];
  soft(g, px + 2.6, py - 0.5, 3.4, 1, '#5a3a10', 0.4, 0.5);
  g.beginPath();
  g.moveTo(px + 2.1, py - 1.9);
  g.quadraticCurveTo(px + 3.6, py - 2.2, px + 4.1, py - 4.1);
  g.strokeStyle = '#8f4119';
  g.lineWidth = 0.75;
  g.lineCap = 'round';
  g.stroke();
  g.beginPath();
  g.moveTo(px - 2.5, py - 1.4);
  g.bezierCurveTo(px - 4, py - 1.8, px - 3.6, py - 4.2, px - 1.7, py - 3.9);
  g.strokeStyle = '#6e3013';
  g.lineWidth = 0.5;
  g.stroke();
  copperPot(g, px, py, 5.4, 4.2, 1.7);
  const top = py - 4.2;
  g.beginPath();
  g.moveTo(px + 1.4, top - 1.5);
  g.quadraticCurveTo(px + 2.7, top - 1.6, px + 3.1, top - 3);
  g.strokeStyle = '#a24c1f';
  g.lineWidth = 0.5;
  g.stroke();
  g.beginPath();
  g.moveTo(px - 1.6, top - 1.1);
  g.bezierCurveTo(px - 3, top - 1.3, px - 2.7, top - 3.2, px - 1.1, top - 2.9);
  g.strokeStyle = '#6e3013';
  g.lineWidth = 0.42;
  g.stroke();
  copperPot(g, px, top, 3.4, 2.9, 1.05);
  g.beginPath();
  g.ellipse(px, top - 3.3, 0.5, 0.42, 0, 0, Math.PI * 2);
  g.fillStyle = '#e8b44c';
  g.fill();
  // two glasses of tea, one with a little steam rising
  soft(g, tx + 3.6, ty - 0.1, 1.6, 0.55, '#5a3a10', 0.35, 0.3);
  soft(g, tx + 1.7, ty + 0.9, 1.6, 0.55, '#5a3a10', 0.35, 0.3);
  teaGlass(g, tx + 2.8, ty + 0.2);
  teaGlass(g, tx + 0.8, ty + 1.3);
  g.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  g.lineWidth = 0.32;
  g.beginPath();
  g.moveTo(tx + 0.9, ty - 2.9);
  g.bezierCurveTo(tx + 0.2, ty - 3.9, tx + 1.6, ty - 4.6, tx + 0.8, ty - 6);
  g.stroke();
  g.restore();
  warmth(g, [-16, -14, 16, 9]);
  contour(ctx, c, '#3a1c14', 0.4, 0.72);
}
// It lies flat, so it casts no long shadow; the things on it shade the rug themselves.
teaRug.flat = true;

/** A flowering bush, built from leaves like the trees. */
export function flowerBush(ctx) {
  ctx.save();
  ctx.scale(1.25, 1.25);
  paintBush(ctx, 83, true);
  ctx.restore();
}

/**
 * Pictures from the app's own art, loaded by the export before anything is painted: the road certificate's trophy
 * (shared/src/art/trophy.ts) and the shield of the league a first promotion reaches (shared/src/art/leagues.ts).
 */
const art = { roadTrophy: null, leagueCrest: null };

/**
 * Loads a picture from its SVG, framed to what is drawn in it and large, so it stays sharp when drawn small. A shadow
 * the art casts on its own page is left out, since the garden casts its own.
 */
async function framed(url) {
  const holder = document.createElement('div');
  holder.innerHTML = await (await fetch(url)).text();
  document.body.append(holder);
  const svg = holder.querySelector('svg');
  for (const el of svg.querySelectorAll('[fill^="url(#"]')) {
    const stops = [...svg.querySelectorAll(`[id="${el.getAttribute('fill').slice(5, -1)}"] stop`)];
    if (stops.length && stops.every((s) => s.getAttribute('stop-color') === '#000000')) el.remove();
  }
  const body = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  body.append(...[...svg.childNodes].filter((n) => n.nodeName !== 'defs' && n.nodeName !== 'title'));
  svg.append(body);
  const b = body.getBBox();
  svg.setAttribute('viewBox', `${b.x} ${b.y} ${b.width} ${b.height}`);
  svg.setAttribute('width', String(Math.round(b.width * 2)));
  svg.setAttribute('height', String(Math.round(b.height * 2)));
  const markup = new XMLSerializer().serializeToString(svg);
  holder.remove();
  const image = new Image();
  image.src = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
  await image.decode();
  return image;
}

/** Loads the pictures the keepsakes borrow from the app's art, served beside the painter. */
export async function loadArt(base) {
  art.roadTrophy = await framed(`${base}/trophy.svg`);
  art.leagueCrest = await framed(`${base}/league.svg`);
}

/** Draws a loaded picture standing on the foot at (x, y), at a height of h. */
function stand(ctx, image, x, y, h) {
  if (!image) throw new Error('the keepsake art is not loaded');
  const w = (h * image.width) / image.height;
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, x - w / 2, y - h, w, h);
  ctx.restore();
}

/** The keepsake for finishing the lesson road: the very trophy at the head of the road certificate, heaped with apples. */
export function appleCup(ctx) {
  shadow(ctx, 14, 3.8);
  stand(ctx, art.roadTrophy, 0, 1, 38);
}

/** A stone pillar carved with the sun, for the oldest friends of the garden. */
export function pillar(ctx) {
  shadow(ctx, 9, 3);
  const stone = { base: '#b3b2a6', light: '#e3e2d6', shade: '#76776c', shadeAlpha: 0.45, rim: '#5d5e55', mottle: ['#c9c8bc', '#9d9c90'], mottleSize: 5, seed: 4 };
  slab(ctx, wobblyRect(-8, -4, 16, 4.4, 1.2, 200, 0.3), stone);
  slab(ctx, wobblyRect(-6, -30, 12, 27, 2, 201, 0.4), stone);
  slab(ctx, wobblyRect(-8.4, -33, 16.8, 4.4, 1.2, 202, 0.3), stone);
  ctx.save();
  ctx.translate(0, -18);
  ctx.strokeStyle = '#6d6e64';
  ctx.lineWidth = 0.6;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 3.4, Math.sin(a) * 3.4);
    ctx.lineTo(Math.cos(a) * 4.8, Math.sin(a) * 4.8);
    ctx.stroke();
  }
  ctx.restore();
  // moss on the shaded foot
  marks(ctx, 3, -5, 3, 1.4, 203, '#6f9a3a', 6, 0.9);
}

export function birdhouse(ctx) {
  shadow(ctx, 7, 2.4);
  slab(ctx, [[-0.9, 0], [0.9, 0], [0.8, -24], [-0.8, -24]], { base: '#8d5c34', light: '#b8834f', rim: '#4f3019' });
  slab(ctx, [[-6, -24], [6, -24], [6, -34], [0, -39], [-6, -34]], { base: '#e9d2a3', light: '#fff2d2', rim: '#8a6a3a' });
  slab(ctx, [[-8, -33], [0, -41], [8, -33], [6.6, -32], [0, -38.4], [-6.6, -32]], { base: '#3e7fbf', light: '#8cc0ec', rim: '#1f4a78' });
  blob(ctx, 0, -30.4, 1.9, 1.9, 210, { base: '#3a2414', rim: '#1e120a', rimWidth: 0.5 });
  stroke(ctx, [[0, -27], [0, -25.6]], '#8d5c34', 0.6);
}

/** Draws a thing larger or smaller about its foot. */
const scaled = (draw, k) => Object.assign((ctx) => {
  ctx.save();
  ctx.scale(k, k);
  draw(ctx);
  ctx.restore();
}, { flat: draw.flat });

/** The painter's tree for each of the garden's tree kinds. */
const TREE_OF = { beru: 'oak', spindar: 'poplar', kaj: 'pine', bi: 'willow', behiv: 'almond', tu: 'mulberry', apple: 'apple', hinar: 'pomegranate', payiz: 'autumn', miraz: 'wish', sev: 'night' };
/** The tree kinds that show their crop while it waits to be picked. */
const FRUITING = new Set(['tu', 'apple', 'hinar']);

/** A bed's seedlings, before what was sown shows what it is. */
export function seedlings(ctx) {
  for (const [x, y, k] of [[-9, -4, 0.8], [1, -6, 0.85], [10, -3, 0.8], [-4, 2, 0.95], [6, 3, 0.9]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    sprout(ctx);
    ctx.restore();
  }
}
// Seeds lie flat in the soil.
seeds.flat = true;

/**
 * Every picture the garden shows, by name: a bed's seeds and seedlings, each flower and crop grown, each thing and
 * keepsake, and every tree at each stage (its name ends 0 a sapling, 1 young, 2 grown) and, for a fruit tree, bearing.
 */
export const PICTURES = (() => {
  const out = {
    seeds, seedlings, daisies, tulips, poppies, narcissus, lavender, irises, sunflowers, roses, crownImperials, tomatoes, cabbage, pumpkin,
    flowerBush, bench, birdhouse, beehive: scaled(beehive, 1.15), well: scaled(well, 1.25),
    flag, sunStone: pillar, awardCup: trophy, kilim: teaRug, appleCup,
  };
  for (const [key, species] of Object.entries(TREE_OF)) {
    for (let stage = 0; stage < 3; stage++) out[`${key}-${stage}`] = tree(species, stage + 2);
    if (FRUITING.has(key)) out[`${key}-fruit`] = tree(species, 5);
  }
  return out;
})();
