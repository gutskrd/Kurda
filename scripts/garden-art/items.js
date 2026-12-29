// The things a garden holds, painted in gouache about their foot at (0,0), lit from the upper left like the hill and clouds.
import { rng, wobblyEllipse, wobblyRect, gouache, stroke, curve, soft, dense } from './painter.js';
import { paintTree, paintBush, paintCabbages, layerOf, contour, warmth } from './trees.js';
import { blooming } from './flowers.js';
import { wellAt } from './well.js';
import { planted, hasPosts, PLANTER_MAKES } from './planter.js';
import { meadowFrontAt } from './edging.js';
import { beehive } from './beehive.js';
import { steam, teaSet } from './tea.js';
import { MIDDLE_BELOW_FOOT, iso, material, block, face as plane, onFace } from './iso.js';
import { HW, HH, grid } from './ground.js';
import { VISITOR_PICTURES } from './visitors.js';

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

/** Pale limestone, for footings, pillars and the keepsakes' pedestals. */
const LIMESTONE = { top: '#ebe6d8', left: '#c9c1ad', right: '#9c9482', glint: '#fffaf0', rim: '#5f594b', mottle: ['#f4f0e4', '#b7b09c'], mottleSize: 3 };
/** Weathered garden wood, warm in the light. */
const OAK = { top: '#c98d52', left: '#a8703f', right: '#7a4c28', glint: '#e8b67c', rim: '#4a2c14', rimWidth: 0.5 };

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




export function tomatoes(ctx) {
  shadow(ctx, 15, 3.5);
  // Both plants stand in one low bed of earth, so neither hovers over the shadow.
  blob(ctx, 0, 1.4, 15.5, 3.6, 60, { base: '#7d5230', light: '#a97a4a', lightAlpha: 0.6, rim: '#4f3219', rimWidth: 0.9, rimAlpha: 0.55, wobble: 0.03 });
  [-10, -4, 3, 10.5].forEach((x, i) => soft(ctx, x, 2 + (i % 2) * 0.9, 1.5, 0.5, '#5f3c21', 0.5, 0.2));
  [-8, 8].forEach((x, i) => {
    soft(ctx, x, 1.3, 2.4, 0.8, '#4f3219', 0.6, 0.3);
    slab(ctx, [[x - 0.9, 1], [x + 0.9, 1], [x + 0.7, -30], [x - 0.7, -30]], { base: '#b98b55', light: '#dcb47e', rim: '#6d4a26' });
    const r = rng(70 + i);
    for (let k = 0; k < 9; k++) leaf(ctx, x + (r() - 0.5) * 3, -2.4 - k * 3, 6.4 + r() * 2, (k % 2 ? -0.3 : Math.PI + 0.3) + (r() - 0.5) * 0.4, '#3f8a34', '#9ccd58');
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
  pumpkinBody(ctx);
}

export function pumpkinBody(ctx) {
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

/** The flag of a seven-day streak, on a pole set in a stepped stone. */
export function flag(ctx) {
  const stone = material({ ...LIMESTONE, seed: 120 });
  block(ctx, [-0.12, 0.12], [-0.12, 0.12], [0, 3], stone);
  block(ctx, [-0.075, 0.075], [-0.075, 0.075], [3, 5], material({ ...LIMESTONE, seed: 121 }));
  block(ctx, [-0.017, 0.017], [-0.017, 0.017], [5, 50], material({ ...OAK, rimWidth: 0.35 }));
  blob(ctx, 0, iso(0, 0, 51)[1], 1.5, 1.4, 130, { base: '#e9bd3a', light: '#fff0a0', rim: '#8a6414', rimWidth: 0.6 });
  // the cloth flies from just under the finial
  ctx.save();
  ctx.translate(0, iso(0, 0, 50)[1] + 46);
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
  ctx.restore();
}

/** A garden bench along its square: three seat planks on four legs, two rails across its back, all square to the grid. */
export function bench(ctx) {
  const wood = (seed) => material({ ...OAK, mottle: ['#d9a06a', '#8f5a30'], mottleSize: 2.4, seed });
  // the back posts run down to the ground as the back legs, and carry two rails
  for (const x of [-0.39, 0.35]) block(ctx, [x, x + 0.04], [-0.1, -0.06], [0, 17.5], wood(140));
  block(ctx, [-0.43, 0.43], [-0.1, -0.068], [10.6, 12.6], wood(141));
  block(ctx, [-0.43, 0.43], [-0.1, -0.068], [14.4, 16.4], wood(142));
  for (const x of [-0.39, 0.35]) block(ctx, [x, x + 0.04], [0.08, 0.12], [0, 7], wood(143));
  // the seat: three planks with a hair of light between them
  [[-0.06, -0.006], [0.004, 0.058], [0.068, 0.124]].forEach(([y0, y1], i) => block(ctx, [-0.44, 0.44], [y0, y1], [7, 8.5], wood(144 + i)));
}

/** The kilim's colours: madder, indigo, saffron and cream on a dark edge. */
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

/**
 * The kilim itself, square, drawn in its own flat coordinates from -38 to 38 each way (its fringed ends along x) so it
 * can be laid corner to corner on a square: a border of small diamonds round a madder field, a gold stepped
 * medallion in the middle and four indigo ones about it.
 */
function kilim(g) {
  const fill = (colour) => {
    g.fillStyle = colour;
    g.fill();
  };
  const rect = (x0, y0, x1, y1) => {
    g.beginPath();
    g.rect(x0, y0, x1 - x0, y1 - y0);
  };
  rect(-38, -38, 38, 38);
  fill(KILIM.edge);
  rect(-37, -37, 37, 37);
  fill(KILIM.indigo);
  // the border: a running row of small diamonds round the indigo band
  const r = rng(77);
  let k = 0;
  for (let at = -32.4; at <= 32.5; at += 5.4) {
    for (const side of [-33.6, 33.6]) {
      stepped(g, at, side, 2, 2, 1);
      fill(k % 2 ? KILIM.ochre : KILIM.cream);
      stepped(g, side, at, 2, 2, 1);
      fill(k++ % 2 ? KILIM.cream : KILIM.ochre);
    }
  }
  rect(-30.6, -30.6, 30.6, 30.6);
  fill(KILIM.cream);
  rect(-29.8, -29.8, 29.8, 29.8);
  fill(KILIM.red);
  // the slight bands of a hand-dyed field, where one batch of wool came out a touch lighter or darker
  for (const [x, w, c] of [[-24, 5, 'rgba(255, 190, 150, 0.08)'], [-6, 3, 'rgba(60, 10, 10, 0.08)'], [11, 6, 'rgba(255, 190, 150, 0.06)']]) {
    rect(x, -29.8, x + w, 29.8);
    fill(c);
  }
  // the gold medallion in the middle, each stepped diamond holding a smaller one
  for (const [h, steps, colour] of [[16, 6, KILIM.ochre], [11.6, 5, KILIM.cream], [7.6, 4, KILIM.red], [4, 2, KILIM.indigo], [1.6, 1, KILIM.ochre]]) {
    stepped(g, 0, 0, h, h, steps);
    fill(colour);
  }
  // four indigo medallions about it, toward the field's corners
  for (const [x, y] of [[-19.4, -19.4], [19.4, -19.4], [-19.4, 19.4], [19.4, 19.4]]) {
    for (const [h, steps, colour] of [[7.4, 3, KILIM.indigo], [4.8, 2, KILIM.cream], [2.6, 2, KILIM.red], [1, 1, KILIM.ochre]]) {
      stepped(g, x, y, h, h, steps);
      fill(colour);
    }
  }
  // small eyes between them
  for (const [x, y] of [[0, -22.6], [0, 22.6], [-22.6, 0], [22.6, 0]]) {
    stepped(g, x, y, 2, 2, 1);
    fill(KILIM.cream);
    stepped(g, x, y, 0.8, 0.8, 1);
    fill(KILIM.indigo);
  }
  // the weave: fine weft ridges across the whole rug
  g.strokeStyle = 'rgba(40, 8, 8, 0.07)';
  g.lineWidth = 0.35;
  for (let y = -37.5; y <= 37.5; y += 1.1) {
    g.beginPath();
    g.moveTo(-37, y + (r() - 0.5) * 0.2);
    g.lineTo(37, y + (r() - 0.5) * 0.2);
    g.stroke();
  }
}

/** The knotted fringe at one end of the kilim (-1 the far one, 1 the near one), in its own coordinates: cream threads, each on a line of shade. */
function fringe(g, end) {
  const r = rng(78 + end);
  g.lineCap = 'round';
  for (let y = -36.5; y <= 36.6; y += 2.5) {
    const [x1, y1] = [end * (41 + r() * 1.2), y + (r() - 0.5) * 1.2];
    for (const [colour, width, drop] of [['rgba(58, 28, 20, 0.55)', 1.3, 0.5], [KILIM.fringe, 0.9, 0]]) {
      g.beginPath();
      g.moveTo(end * 37.8, y + drop);
      g.lineTo(x1 + drop, y1 + drop);
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.stroke();
    }
  }
}

/** How far the kilim reaches on its square, as a share of the way from the middle to a corner, fringe left out. */
const RUG_REACH = 0.86;

/**
 * The kilim laid on square (u, v) of the hill, its corners on the square's own corners, a hair of thickness showing
 * at its two near edges. It lies flat with the ground, under everything that casts a shadow on it.
 */
export function paintRug(ctx, u, v) {
  const [cx, cy] = grid(u + 0.5, v + 0.5);
  const a = RUG_REACH / 2 / 38;
  const flat = [HW * a, HH * a, -HW * a, HH * a, cx, cy];
  // the far fringe lies behind the kilim, the near one hangs from the foot of its edge
  const ends = (end, below) => {
    ctx.save();
    ctx.translate(0, below);
    ctx.transform(...flat);
    fringe(ctx, end);
    ctx.restore();
  };
  ends(-1, 0);
  const [c, g] = layerOf(ctx);
  const at = (x, y) => [cx + (x - y) * HW * a, cy + (x + y) * HH * a];
  g.beginPath();
  [[-38, 38], [38, 38], [38, -38]].map(([x, y]) => at(x, y)).forEach(([x, y], i) => (i ? g.lineTo(x, y + 0.8) : g.moveTo(x, y + 0.8)));
  [[38, -38], [38, 38], [-38, 38]].map(([x, y]) => at(x, y)).forEach(([x, y]) => g.lineTo(x, y));
  g.closePath();
  g.fillStyle = '#4a1511';
  g.fill();
  g.save();
  g.transform(...flat);
  kilim(g);
  g.restore();
  warmth(g, [cx - HW, cy - HH, cx + HW, cy + HH]);
  contour(ctx, c, '#3a1c14', 0.4, 0.72);
  ends(1, 0.8);
}

/** The kilim's tea set, painted in tea.js; the rug itself is laid with the ground (paintRug). */
export function teaRug(ctx) {
  const [c, g] = layerOf(ctx);
  teaSet(g);
  warmth(g, [-20, -16, 20, 10]);
  contour(ctx, c, '#3a1c14', 0.4, 0.72);
  steam(ctx);
}
// It sits low, so it casts no long shadow; the tray shades the rug itself.
teaRug.flat = true;

/** The kilim and its tea set in one picture about the square's middle, for the shop's card and wherever it is shown away from the garden. */
export function kilimWhole(ctx) {
  const [cx, cy] = grid(0.5, 0.5);
  ctx.save();
  ctx.translate(-cx, -cy);
  paintRug(ctx, 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(0, -MIDDLE_BELOW_FOOT);
  teaRug(ctx);
  ctx.restore();
}

/** A flowering bush, built from leaves like the trees. */
export function flowerBush(ctx) {
  ctx.save();
  ctx.scale(1.25, 1.25);
  paintBush(ctx, 83, true);
  ctx.restore();
}

/**
 * Pictures from the app's own art, loaded by the export before anything is painted: the road certificate's trophy
 * (shared/src/art/trophy.ts), heaped with apples, and the same cup empty for the league.
 */
const art = { roadTrophy: null, leagueCup: null };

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
  art.leagueCup = await framed(`${base}/cup.svg`);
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

/** A keepsake's pedestal: a block of the same pale stone as its plinth, a soft shade on its top where the cup stands. */
function pedestal(ctx, half, high, seed) {
  block(ctx, [-half, half], [-half, half], [0, high], material({ ...LIMESTONE, seed }));
  const [x, y] = iso(0, 0, high);
  soft(ctx, x + 1, y + 0.4, half * HW * 1.1, half * HH * 1.1, '#5f594b', 0.28, 0.9);
}

/** The keepsake for finishing the lesson road: the very trophy at the head of the road certificate, heaped with apples. */
export function appleCup(ctx) {
  pedestal(ctx, 0.25, 5, 150);
  stand(ctx, art.roadTrophy, 0, iso(0, 0, 5)[1] + 0.6, 38);
}

/**
 * The keepsake for a league promotion: the road's own trophy without its apples, the league's shield struck into its
 * bowl, drawn to the very same scale so the two cups stand alike on their pedestals.
 */
export function awardCup(ctx) {
  pedestal(ctx, 0.25, 5, 151);
  stand(ctx, art.leagueCup, 0, iso(0, 0, 5)[1] + 0.6, (38 * art.leagueCup.height) / art.roadTrophy.height);
}

/** A stone pillar carved with the sun, for the oldest friends of the garden, square to the grid like its plinth. */
export function pillar(ctx) {
  const stone = (seed) => material({ ...LIMESTONE, top: '#e3e2d6', left: '#b9b8ac', right: '#8b8c81', rim: '#5d5e55', mottle: ['#c9c8bc', '#9d9c90'], seed });
  block(ctx, [-0.21, 0.21], [-0.21, 0.21], [0, 3.4], stone(200));
  block(ctx, [-0.145, 0.145], [-0.145, 0.145], [3.4, 27.4], stone(201));
  block(ctx, [-0.2, 0.2], [-0.2, 0.2], [27.4, 31], stone(202));
  // the sun, carved into the face toward the light: a ring and twelve rays, a dark cut under a light edge
  const carve = (lift, colour, alpha) =>
    onFace(ctx, iso(0, 0.145, 17 + lift), iso(0.145, 0.145, 17 + lift), iso(0, 0.145, 17 + lift + 3.4), (g) => {
      g.strokeStyle = colour;
      g.globalAlpha = alpha;
      g.lineWidth = 0.16;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(0, 0, 0.5, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.beginPath();
        g.moveTo(Math.cos(a) * 0.68, Math.sin(a) * 0.68);
        g.lineTo(Math.cos(a) * 0.95, Math.sin(a) * 0.95);
        g.stroke();
      }
    });
  carve(-0.35, '#f4f3ea', 0.55);
  carve(0, '#5e5f55', 0.7);
  // moss on the shaded foot
  marks(ctx, ...iso(0.2, -0.05, 1.6), 2.6, 1.2, 203, '#6f9a3a', 6, 0.9);
}

/** A birdhouse on a post, the house square to the grid with its gable along the square and its door toward the light. */
export function birdhouse(ctx) {
  block(ctx, [-0.08, 0.08], [-0.08, 0.08], [0, 2.4], material({ ...LIMESTONE, seed: 210 }));
  block(ctx, [-0.022, 0.022], [-0.022, 0.022], [2.4, 25.5], material({ ...OAK, top: '#b8834f', left: '#8d5c34', right: '#6a4123', rimWidth: 0.35 }));
  const walls = material({ top: '#fff2d2', left: '#ecd6a8', right: '#c6a878', rim: '#8a6a3a', rimWidth: 0.55 });
  const [x0, x1, y0, y1, z0, z1, ridge] = [-0.12, 0.12, -0.1, 0.1, 25, 32.6, 37.4];
  block(ctx, [-0.035, 0.035], [-0.035, 0.035], [23.6, 25], material({ ...OAK, rimWidth: 0.3 }));
  // the far slope of the roof first, then the gable end on the right with its peak under the ridge
  const roof = material({ top: '#8cc0ec', left: '#4a8ccc', right: '#2c5f94', rim: '#1f4a78', rimWidth: 0.6 });
  const [ex0, ex1] = [x0 - 0.035, x1 + 0.035];
  plane(ctx, [iso(ex0, 0, ridge + 0.6), iso(ex1, 0, ridge + 0.6), iso(ex1, y0 - 0.05, z1 - 0.8), iso(ex0, y0 - 0.05, z1 - 0.8)], roof.right);
  plane(ctx, [iso(x1, y0, z0), iso(x1, y1, z0), iso(x1, y1, z1), iso(x1, 0, ridge), iso(x1, y0, z1)], walls.right);
  plane(ctx, [iso(x0, y1, z1), iso(x1, y1, z1), iso(x1, y1, z0), iso(x0, y1, z0)], walls.left);
  // the door: a round hole in the lit wall, and a perch peg under it
  onFace(ctx, iso(0, y1, 29.4), iso(x1, y1, 29.4), iso(0, y1, z1), (g) => {
    g.beginPath();
    g.ellipse(0, 0, 0.36, 0.5, 0, 0, Math.PI * 2);
    g.fillStyle = '#3a2414';
    g.fill();
  });
  block(ctx, [-0.012, 0.012], [y1, y1 + 0.05], [26.6, 27.4], material({ ...OAK, rimWidth: 0.25 }));
  // the near slope of the roof, in the light, reaching a little past the walls
  plane(ctx, [iso(ex0, 0, ridge + 0.6), iso(ex1, 0, ridge + 0.6), iso(ex1, y1 + 0.05, z1 - 0.8), iso(ex0, y1 + 0.05, z1 - 0.8)], roof.left);
  stroke(ctx, [iso(ex0, 0, ridge + 0.6), iso(ex1, 0, ridge + 0.6)], '#cfe6fa', 0.5, 0.8);
}

/** The visitors are painted larger than they stand (shared `VISITOR_SIZE`), so they stay sharp close by. */
const VISITOR_SCALE = { butterflies: 2.4, hedgehog: 2.0, hoopoe: 2.2, tortoise: 2.2, cat: 2.0, partridge: 2.3, stork: 1.8, nightingale: 2.5 };
/** The album's close-up of each visitor, about 256 pixels on its longer side so it stays sharp on an album card. */
const ALBUM_SCALE = { butterflies: 8.9, hedgehog: 8.4, hoopoe: 6.2, tortoise: 6.0, cat: 7.3, partridge: 8.6, stork: 5.8, nightingale: 8.6 };

/** Draws a thing larger or smaller about its foot. */
const scaled = (draw, k) => Object.assign((ctx) => {
  ctx.save();
  ctx.scale(k, k);
  draw(ctx);
  ctx.restore();
}, { flat: draw.flat });

/** The painter's tree for each of the garden's tree kinds. */
const TREE_OF = { beru: 'oak', spindar: 'poplar', kaj: 'pine', bi: 'willow', behiv: 'almond', tu: 'mulberry', apple: 'apple', hinar: 'pomegranate', payiz: 'autumn', miraz: 'wish', sev: 'night' };
/** The planter each flower grows in: a plain crate for the cheapest, a painted box, then carved walnut for the dearest. */
const PLANTER_OF = {
  daisies: 'crate', tulips: 'crate', poppies: 'crate', narcissus: 'painted', lavender: 'painted', irises: 'painted',
  sunflowers: 'carved', roses: 'carved', crownImperials: 'carved',
};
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
    seeds, seedlings, tomatoes, cabbage, pumpkin,
    flowerBush, bench, birdhouse, beehive: scaled(beehive, 1.15), well: scaled(wellAt(1), 1.25),
    flag, sunStone: pillar, awardCup, kilim: teaRug, appleCup,
  };
  for (const [name, make] of Object.entries(PLANTER_OF)) {
    out[name] = planted(make, blooming(name));
    // raised to a new look, a flower moves into the next finer make, a step up from its own each look
    const own = PLANTER_MAKES.indexOf(make);
    for (let look = 2; look <= 5; look++) {
      const make = PLANTER_MAKES[own + look - 1];
      const [plant, front] = [planted(make, blooming(name)), meadowFrontAt(look, hasPosts(make))];
      out[`${name}-look${look}`] = (ctx) => {
        plant(ctx);
        front(ctx);
      };
    }
  }
  for (const make of new Set(Object.values(PLANTER_OF))) {
    out[`planter-${make}-0`] = planted(make, seeds);
    out[`planter-${make}-1`] = planted(make, seedlings);
  }
  for (let look = 2; look <= 8; look++) out[`well-look${look}`] = scaled(wellAt(look), 1.25);
  for (const [key, species] of Object.entries(TREE_OF)) {
    for (let stage = 0; stage < 3; stage++) out[`${key}-${stage}`] = tree(species, stage + 2);
    if (FRUITING.has(key)) out[`${key}-fruit`] = tree(species, 5);
  }
  for (const [kind, draw] of Object.entries(VISITOR_PICTURES)) out[`visitor-${kind}`] = scaled(draw, VISITOR_SCALE[kind]);
  // The album's portraits come last, so every picture before them keeps its grain; a portrait stands on no ground and casts no shadow.
  for (const [kind, draw] of Object.entries(VISITOR_PICTURES)) out[`album-${kind}`] = Object.assign(scaled(draw, ALBUM_SCALE[kind]), { flat: true });
  return out;
})();
