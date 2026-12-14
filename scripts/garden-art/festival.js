// Newroz on the hill: the village fire beside the garden as its wood is gathered, on the night it blazes and in the days
// it glows after; the stone fire bowl kept by everyone who learned through the festival; and the two pieces that came
// with the first Newroz, Kawa's anvil on its stump and a dahol drum. Painted about their foot at (0,0) like the rest.
import { rng, gouache, stroke, soft, wobblyEllipse } from './painter.js';
import { iso, material, block } from './iso.js';
import { HW, HH } from './ground.js';

/** Bark and split wood for the logs, and the fire's colours from its rim to its white heart. */
const BARK = { base: '#5e3c22', light: '#8f6038', end: '#d9a96e', ring: '#a87443' };
const FLAME = ['#d8421c', '#f48a26', '#ffcc45', '#fff3c6'];
const IRON = { top: '#7f8791', left: '#5d646d', right: '#3f444c', glint: '#c7ced6', rim: '#23262b', rimWidth: 0.45 };
const STONE = { top: '#e6dfcd', left: '#c2b9a2', right: '#958c77', glint: '#fff8ea', rim: '#5a5344', mottle: ['#f0eadb', '#ada48e'], mottleSize: 2.4 };
const OAK = { top: '#c98d52', left: '#a8703f', right: '#7a4c28', glint: '#e8b67c', rim: '#4a2c14', rimWidth: 0.5 };

/** A circle of `r` squares round the point (x, y) of a square, as it lies on the ground: an ellipse in the scene. */
const ring = (x, y, z, r) => {
  const [cx, cy] = iso(x, y, z);
  return { cx, cy, rx: r * Math.SQRT2 * HW, ry: r * Math.SQRT2 * HH };
};

/**
 * One tongue of flame rising `h` from a base `w` wide at (x, y), leaning by `lean`, in four layers from the red rim to
 * the white heart. Its base is round and its tip fine, and it sways a little on its way up.
 */
function tongue(ctx, x, y, w, h, lean, seed) {
  const sway = rng(seed)() * Math.PI * 2;
  FLAME.forEach((colour, layer) => {
    const k = 1 - layer * 0.24;
    const hw = (w / 2) * k;
    const hh = h * (0.5 + 0.5 * k);
    const side = (sign) => {
      const pts = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const width = t < 0.24 ? Math.sqrt(t / 0.24) : Math.pow((1 - t) / 0.76, 1.25);
        const mid = x + lean * t * t * hh + Math.sin(t * Math.PI * 2.2 + sway) * hw * 0.16 * t;
        pts.push([mid + sign * hw * width, y - t * hh]);
      }
      return pts;
    };
    const pts = [...side(-1), ...side(1).reverse()];
    gouache(ctx, pts, { base: colour, light: FLAME[Math.min(3, layer + 1)], lightAt: [0.45, 0.7], lightSize: 0.7, lightAlpha: 0.5 });
  });
}

/** A fire's glow: warm light pooled on the grass round its foot and a halo in the air about its flames. */
function glow(ctx, x, y, w, h, strength) {
  soft(ctx, x, y + 0.6, w * 1.9, w * 0.62, '#ffb24a', 0.42 * strength, 3);
  soft(ctx, x, y - h * 0.45, w * 1.5, h * 0.8, '#ffad3d', 0.3 * strength, 6);
}

/** Sparks and embers lifting off a fire, a soft halo and a bright heart each. */
function sparks(ctx, x, y, spread, rise, count, seed) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const sx = x + (r() - 0.5) * spread;
    const sy = y - rise * (0.35 + r() * 0.65);
    soft(ctx, sx, sy, 1.1, 1.1, '#ffb347', 0.35, 0.6);
    soft(ctx, sx, sy, 0.32, 0.32, '#fff1b8', 1, 0.05);
  }
}

/** A log from (x0, y0) to (x1, y1), `r` thick: dark bark, a lit ridge along its top and, where it is cut, its pale end. */
function log(ctx, x0, y0, x1, y1, r, seed, charred = 0) {
  const bark = charred ? '#2f2219' : BARK.base;
  stroke(ctx, [[x0, y0], [x1, y1]], bark, r * 2, 1);
  stroke(ctx, [[x0, y0 - r * 0.45], [x1, y1 - r * 0.45]], charred ? '#4a3426' : BARK.light, r * 0.7, 0.85);
  const rr = rng(seed);
  for (let i = 0; i < 3; i++) {
    const t = 0.2 + rr() * 0.6;
    soft(ctx, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r * 0.5, r * 0.25, '#2a1a10', 0.35, 0.2);
  }
  if (charred) soft(ctx, x0, y0, r * 1.1, r * 0.8, '#ff7a2a', 0.55 * charred, 0.5);
  gouache(ctx, wobblyEllipse(x0, y0, r * 0.95, r * 0.8, seed, 0.06, 24), { base: charred ? '#3a2a1e' : BARK.end, light: '#f2c991', lightAlpha: charred ? 0 : 0.6, rim: bark, rimWidth: 0.5, rimSoft: 0.2, rimAlpha: 0.8 });
  if (!charred) {
    ctx.save();
    ctx.strokeStyle = BARK.ring;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 0.22;
    ctx.beginPath();
    ctx.ellipse(x0, y0, r * 0.5, r * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/** A field stone of the ring round the fire, grey and rounded, lit from the upper left. */
function stone(ctx, x, y, size, seed) {
  gouache(ctx, wobblyEllipse(x, y, size, size * 0.62, seed, 0.12, 20), { base: '#a39d90', light: '#e4dfd2', lightAt: [0.3, 0.25], lightSize: 0.8, lightAlpha: 0.7, shade: '#5b564c', shadeAlpha: 0.5, rim: '#4a463e', rimWidth: 0.4, rimSoft: 0.2, rimAlpha: 0.6 });
}

/**
 * The fire's logs leant together into a cone `height` tall inside a ring of field stones, the back ones first, brush
 * packed round their feet. `burnt` chars them from 0 to 1.
 */
function pile(ctx, height, burnt) {
  const r = rng(77);
  const ringOf = (front) => {
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const y = Math.sin(a) * 12.5 + 1.5;
      if (y > 1.5 === front) stone(ctx, Math.cos(a) * 25, y, 2.6 + ((i * 7) % 5) * 0.25, 800 + i);
    }
  };
  ringOf(false);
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
    stroke(ctx, [[x, y], [x * 0.7 + (r() - 0.5) * 4, y - 4 - r() * 7]], burnt ? '#3b2a1d' : r() < 0.5 ? '#7a5a36' : '#94703f', 0.55, 0.95);
  }
  for (const f of [...feet].sort((p, q) => p.y - q.y)) {
    const reach = f.short ? 0.62 : 0.94 + r() * 0.06;
    const tx = f.x + (top[0] - f.x) * reach;
    const ty = f.y + (top[1] - f.y) * reach;
    log(ctx, f.x, f.y, tx, ty, 2.3 + r() * 0.6, 300 + Math.round(f.a * 10), burnt * (f.y < 1.5 ? 0.5 : 1));
  }
  ringOf(true);
}

/** The fire's wood gathered beside the garden before Newroz: a tall cone of logs in its ring of stones, not yet lit, split logs stacked by it. */
export function fireWood(ctx) {
  pile(ctx, 48, 0);
  for (let i = 0; i < 3; i++) log(ctx, 30 + i * 1.6, 9 - i * 3.4, 44 + i * 1.6, 14.6 - i * 3.4, 2.1, 400 + i);
  log(ctx, 32, 5.6, 45, 10.8, 2.1, 404);
}

/** The fire on Newroz night: the cone ablaze, flames rising well over it, sparks flying and the grass lit all round. */
export function fireBlaze(ctx) {
  glow(ctx, 0, 0, 27, 72, 1);
  pile(ctx, 40, 0.7);
  tongue(ctx, -9, -4, 20, 52, -0.14, 1);
  tongue(ctx, 9, -3, 18, 48, 0.16, 2);
  tongue(ctx, -2, -2, 26, 80, 0.03, 3);
  tongue(ctx, 4, -1, 14, 60, 0.1, 7);
  tongue(ctx, -16, 2, 10, 22, -0.32, 4);
  tongue(ctx, 16, 3, 10, 20, 0.32, 5);
  tongue(ctx, 0, 4, 12, 16, 0, 8);
  sparks(ctx, 0, -66, 40, 44, 30, 6);
}

/** The fire in the days after Newroz: the cone burnt low in its ring, small flames and embers glowing under it. */
export function fireGlow(ctx) {
  glow(ctx, 0, 0, 22, 26, 0.75);
  pile(ctx, 22, 1);
  soft(ctx, 0, 2, 15, 6, '#ff7a2a', 0.5, 1.4);
  tongue(ctx, -5, 0, 11, 17, -0.1, 11);
  tongue(ctx, 5, 1, 10, 14, 0.12, 12);
  tongue(ctx, 0, 2, 8, 10, 0, 13);
  sparks(ctx, 0, -16, 18, 16, 9, 14);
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
  glow(ctx, rim.cx, rim.cy, 9, 20, 0.7);
  tongue(ctx, rim.cx - 2.2, rim.cy + 0.6, 6, 14, -0.12, 21);
  tongue(ctx, rim.cx + 2.4, rim.cy + 0.8, 5.4, 12, 0.14, 22);
  tongue(ctx, rim.cx, rim.cy + 1, 7.4, 19, 0.03, 23);
  sparks(ctx, rim.cx, rim.cy - 16, 10, 8, 5, 24);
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

/** Kawa's anvil on an oak stump, the blacksmith's hammer leant against it: the iron of the old story, kept by the garden. */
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
  // the hammer stood head down on the grass on the stump's shaded side, its handle leant against the stump's edge
  const hx = hi.rx + 4.6;
  stroke(ctx, [[hx - 0.4, 1], [hi.rx - 1.2, hi.cy + 2.2]], '#7a4e28', 1.25, 1);
  stroke(ctx, [[hx - 0.8, 0.8], [hi.rx - 1.6, hi.cy + 2]], '#c99058', 0.42, 0.85);
  gouache(ctx, [[hx - 3.2, 0.4], [hx + 2.4, -0.4], [hx + 2.8, 2.6], [hx - 2.8, 3.4]], { base: IRON.left, light: IRON.glint, lightAt: [0.25, 0.2], lightAlpha: 0.6, shade: IRON.right, shadeAlpha: 0.5, rim: IRON.rim, rimWidth: 0.45, rimSoft: 0.2, rimAlpha: 0.7 });
  // the anvil: its foot, its waist, its face and the horn running out to a point toward the light
  const iron = (seed) => material({ ...IRON, seed });
  block(ctx, [-0.17, 0.14], [-0.1, 0.1], [8, 10], iron(610));
  block(ctx, [-0.09, 0.07], [-0.055, 0.055], [10, 13], iron(611));
  const [z0, z1] = [13, 16.5];
  gouache(ctx, [iso(0.14, 0.085, z1), iso(0.4, 0, z1 - 1.2), iso(0.4, 0, z1 - 1.7), iso(0.14, 0.085, z0 + 0.6)], { base: IRON.left, light: IRON.top, lightAlpha: 0.4, rim: IRON.rim, rimWidth: 0.4, rimSoft: 0.2, rimAlpha: 0.6 });
  block(ctx, [-0.24, 0.14], [-0.085, 0.085], [z0, z1], iron(612));
  gouache(ctx, [iso(0.14, -0.085, z1), iso(0.14, 0.085, z1), iso(0.4, 0, z1 - 1.2)], { base: IRON.top, light: IRON.glint, lightAlpha: 0.7, rim: IRON.rim, rimWidth: 0.4, rimSoft: 0.2, rimAlpha: 0.6 });
  // the face worn bright where the hammer has rung on it
  soft(ctx, ...iso(-0.05, 0, z1), 4.4, 1.5, '#e3e8ee', 0.5, 0.5);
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
