// The view from the window where letters are written: a valley with a stone village on its slope, seen through a slim
// wooden frame, with a deep sill for the bird. It comes apart in layers, so that clouds drift and a bird is lost behind the hills.
import { rng, noise2, soft } from './painter.js';
import { form, mix, outline, taper } from './visitors.js';
import { cumulus, dab, land, mountains, px, stars, water } from './postcard-kit.js';
import { house } from './postcards.js';

/** The picture in drawing units, the part of it the clouds keep to, and how many pixels a unit becomes. */
export const VIEW = { w: 180, h: 170, sky: 60, scale: 5.5 };
export const VIEW_HOURS = ['day', 'dawn', 'dusk', 'night'];
export const VIEW_PARTS = ['scene', 'clouds'];
const { w: W, h: H } = VIEW;

const WARM = [[-1, [150, 132, 160]], [-0.4, [196, 158, 164]], [0.1, [232, 190, 172]], [0.5, [250, 218, 186]], [1, [255, 240, 214]]];
const EVENING = [[-1, [98, 88, 126]], [-0.4, [148, 110, 134]], [0.1, [206, 140, 128]], [0.5, [240, 178, 134]], [1, [253, 214, 164]]];
const MOONLIT = [[-1, [30, 48, 78]], [-0.3, [48, 70, 104]], [0.3, [78, 102, 138]], [1, [128, 152, 184]]];

/** What each hour changes: the sky and the far mountains are painted in its colours, the rest is painted by day and washed. */
const LIGHT = {
  day: { sky: [[0, '#3f92c9'], [0.34, '#8cc7e2'], [0.62, '#e4f0e6']], ridge: { base: '#7898ab', shade: '#6087a0', light: '#adc7c3', snowShade: '#94b1cd', snowLight: '#ffffff', haze: '#d3e4d8' }, near: { base: '#6f9a86', shade: '#4d7d70', light: '#a3c49a', haze: '#cfe2c4' } },
  dawn: { sky: [[0, '#7fa6cc'], [0.3, '#c4c8dc'], [0.5, '#f4cdb8'], [0.66, '#fbe7c6']], clouds: WARM, ridge: { base: '#8c93b4', shade: '#747ea6', light: '#d9b6b4', snowShade: '#a9a9cc', snowLight: '#ffe9dc', haze: '#f6d9c2' }, near: { base: '#7e9292', shade: '#5f7a82', light: '#c3bb9c', haze: '#f0d8bc' }, wash: ['#f3d3c4', 0.6], inside: ['#f3dccb', 0.5] },
  dusk: { sky: [[0, '#33466f'], [0.26, '#7b6d92'], [0.46, '#dc8f78'], [0.64, '#f7c98c']], clouds: EVENING, ridge: { base: '#5d5f88', shade: '#4b4f7a', light: '#b98a8e', snowShade: '#7f7ba6', snowLight: '#f7cbb0', haze: '#e9a984' }, near: { base: '#4f5f70', shade: '#3c4c63', light: '#9c8478', haze: '#d99a7e' }, wash: ['#b98a92', 0.88], lamps: 0.62, inside: ['#c99a80', 0.8] },
  night: { sky: [[0, '#0d2340'], [0.4, '#1f4265'], [0.68, '#4d7592']], clouds: MOONLIT, ridge: { base: '#36527a', shade: '#2b456c', light: '#5f80a6', snowShade: '#4f6f9c', snowLight: '#b7cbe4', haze: '#4f7490' }, near: { base: '#274a5c', shade: '#1d3b50', light: '#3f677a', haze: '#3f667f' }, wash: ['#47628f', 0.94], lamps: 1, stars: true, inside: ['#8a6a5c', 0.92] },
};

function skyOf(g, light) {
  const grad = g.createLinearGradient(0, 0, 0, H);
  light.sky.forEach(([at, colour]) => grad.addColorStop(at, colour));
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  const r = rng(11);
  g.save();
  g.filter = `blur(${2.4 * px(g)}px)`;
  for (let i = 0; i < 40; i++) dab(g, r() * W, r() * 96, 30 + r() * 40, 2 + r() * 4, (r() - 0.5) * 0.1, r() < 0.55 ? '#ffffff' : '#1c3a5c', 0.06);
  g.restore();
}

function back(g, light) {
  skyOf(g, light);
  if (light.stars) {
    stars(g, 4, 120, 74);
    // a lit sickle: the dark of the moon is the sky's own colour
    const moon = document.createElement('canvas');
    moon.width = moon.height = 120;
    const m = moon.getContext('2d');
    m.fillStyle = '#f3ecd2';
    m.beginPath();
    m.arc(60, 60, 44, 0, 7);
    m.fill();
    m.globalCompositeOperation = 'destination-out';
    m.beginPath();
    m.arc(80, 50, 40, 0, 7);
    m.fill();
    soft(g, 42, 28, 11, 11, '#cfdcf0', 0.22, 3);
    g.drawImage(moon, 34, 20, 15, 15);
  }
  g.save();
  g.translate(0, 8);
  mountains(g, 303, { y: 68, high: 40, wide: 46, base: light.ridge.base, shade: light.ridge.shade, light: light.ridge.light, snow: 17, snowShade: light.ridge.snowShade, snowLight: light.ridge.snowLight, haze: light.ridge.haze, hazeAlpha: 0.7, to: 92 });
  g.translate(0, 12);
  mountains(g, 77, { y: 72, high: 15, wide: 60, base: light.near.base, shade: light.near.shade, light: light.near.light, haze: light.near.haze, hazeAlpha: 0.6, to: 92, step: 1.2 });
  g.restore();
}

function clouds(g, light) {
  const o = light.clouds ? { ramp: light.clouds } : {};
  cumulus(g, [[118, 34, 9], [133, 27, 13], [150, 33, 10]], 71, 43, o);
  cumulus(g, [[30, 50, 5.4], [39, 46.6, 7.6], [50, 50, 5.6]], 105, 55, o);
}

/** Blades of grass over the foot of whatever stands at (x, y), `wide` across, so that it grows out of the ground. */
function rooted(g, x, y, wide, seed) {
  const r = rng(seed + 900);
  const k = Math.min(1, 0.3 + wide * 0.22);
  for (let i = 0; i < Math.max(7, wide * 2.4); i++) {
    const at = x + (r() - 0.5) * wide;
    const h = (0.9 + r() * 1.1) * k;
    taper(g, [[at, y + 0.5], [at, y + 0.5 - h * 0.4], [at + 0.1, y + 0.5 - h * 0.7], [at + (r() - 0.5) * 0.9 * k, y + 0.5 - h]], [0.42 * k, 0.34 * k, 0.06], ['#5f9444', '#8dba59', '#4c803f'][i % 3], 0.95);
  }
}

/** A poplar in full leaf: a slender crown of upright dabs, lit on its left. */
function poplar(g, x, y, h, seed) {
  const r = rng(seed);
  soft(g, x + h * 0.06, y, h * 0.1, h * 0.018, '#2f5a2c', 0.4, 0.5);
  taper(g, [[x, y], [x + 0.2, y - h * 0.1], [x, y - h * 0.2], [x, y - h * 0.4]], [h * 0.036, h * 0.03, h * 0.016], '#6d5a48');
  for (const [tone, count, wide, shift] of [['#446f38', 7, 1, 0.12], ['#6a9a48', 7, 0.86, -0.08], ['#a2c869', 3.4, 0.6, -0.34]]) {
    for (let i = 0; i < h * count; i++) {
      const t = r();
      const reach = h * 0.098 * Math.sin(Math.min(1, 0.1 + t * 0.94) * Math.PI) ** 0.62 * (1 - t * 0.42) * wide;
      const off = (r() * 2 - 1) * reach + shift * reach;
      dab(g, x + off, y - h * (0.13 + t * 0.87), h * 0.05, h * 0.024, -Math.PI / 2 + (off / (h * 0.1)) * 0.5 + (r() - 0.5) * 0.5, tone, 0.85);
    }
  }
  rooted(g, x, y, h * 0.09, seed);
}

const EARTH = { base: '#a98d64', light: '#dcc394', lightAt: [0.25, 0.3], shade: '#6b5740', shadeFrom: [0.35, 0], shadeTo: [1, 1], shadeAlpha: 0.8 };

/** The land before the mountains; answers with where the village's windows are, so they can be lit after dark. */
function valley(g) {
  const windows = [];
  const down = (dy, paint) => {
    g.save();
    g.translate(0, dy);
    paint();
    g.restore();
  };
  // the far side of the valley: low, so that the mountains stand free over it, and rising under the whole village
  down(20, () => land(g, 307, [78, 75, 74, 77, 80, 74, 57, 48, 47], { base: '#8fb765', light: '#cbe092', shade: '#5b8a4c', strokes: 1200 }));
  const tree = (x, y, k, n) => {
    const t = rng(n);
    soft(g, x + 1.2 * k, y, 2.4 * k, 0.5 * k, '#2f5a2c', 0.4, 0.5);
    taper(g, [[x, y], [x, y - 1.2 * k], [x, y - 2.4 * k], [x, y - 3.4 * k]], [0.8 * k, 0.6 * k, 0.4 * k], '#6b5138');
    for (let i = 0; i < 90; i++) {
      const [a, d] = [t() * 7, Math.sqrt(t())];
      const [dx, dy] = [Math.cos(a) * d * 3.1 * k, Math.sin(a) * d * 2.7 * k];
      dab(g, x + dx, y - 5 * k + dy, 1.5 * k, 0.95 * k, t() * 3, dx + dy < -0.8 * k ? '#a3c767' : dx + dy < 1 * k ? '#6f9f49' : '#4b7a3b', 0.9);
    }
    rooted(g, x, y, 1.8 * k, n);
  };
  // the village, each roof the yard of the house above it, with two trees in the yards behind it
  tree(131.4, 86, 1, 5);
  tree(121.8, 94, 0.9, 6);
  const r = rng(61);
  let seed = 200;
  for (const [from, to, y0] of [[146, 174, 78], [136, 176, 85], [127, 178, 92.4], [119, 176, 100]]) {
    for (let x = from; x < to - 5; ) {
      const w = 8 + r() * 6;
      const tall = 6.4 + r() * 1.8;
      g.save();
      const foot = y0 - (x - 120) * 0.06 + (r() - 0.5) * 1.4;
      g.translate(x, foot);
      g.scale(0.72, 0.72);
      house(g, 0, 0, w / 0.72, tall / 0.72, seed++, { door: seed % 4 === 0 ? 0 : undefined, roof: EARTH, dark: (wx, wy) => windows.push([x + wx * 0.72, foot + wy * 0.72]) });
      g.restore();
      if (y0 === 100) rooted(g, x + w / 2 + 0.8, foot, w + 2, seed);
      x += w + 2.2 + (r() < 0.25 ? 3 : 0);
    }
  }
  for (const [x, y, h, s] of [[112, 103, 25, 1], [106.5, 104.5, 19, 2]]) poplar(g, x, y, h, s);
  // round trees below the houses and along the foot of the far slope
  [[141, 106, 1.15, 7], [167, 107, 1.2, 8], [15, 98, 0.85, 10], [23, 98.6, 0.65, 11], [33, 97, 0.7, 12]].forEach((t) => tree(...t));
  // the near side; the river comes in from the left, bends before the meadow under the window and leaves on the right, below the village
  down(30, () => land(g, 311, [77, 75.6, 74, 75, 78, 80, 80, 79], { base: '#84b152', light: '#c2dc82', shade: '#4c803f', strokes: 1500 }));
  const river = outline([
    [-6, 105.4], [10, 105.8], [24, 104.7], [38, 104], [52, 105], [66, 107], [79, 109], [89, 112.6], [94.6, 117.4], [96.6, 122.4], [99.6, 126.8], [105.6, 128.6], [111.6, 126.6],
    [116.6, 121.8], [123, 116.6], [133, 113], [147, 111.6], [164, 111.2], [186, 110.8], [186, 117.4], [164, 118.2], [149, 119.6], [139, 122.6], [132, 127.6], [124.6, 133.4], [113, 137],
    [99, 137.6], [86, 135.6], [76.6, 131.4], [71.6, 125.6], [65, 119.6], [54, 115.6], [40, 111.8], [26, 109.6], [10, 110.4], [-6, 109.8],
  ]);
  water(g, river.path, [0, 103, 180, 139], 77, { base: '#5cabbb', light: '#d3eeeb', lightAt: [0.16, 0.04], shade: '#2b7a94', shadeFrom: [0.5, 0.1], shadeTo: [0.5, 1], ripples: 460 });
  g.save();
  g.clip(river.path);
  soft(g, 182, 113, 46, 5, '#d3eeeb', 0.62, 3);
  g.restore();
  for (const [x, y, h, s] of [[27, 118, 34, 21], [18, 121, 40, 22], [35, 119, 27, 23]]) poplar(g, x, y, h, s);
  down(34, () => land(g, 95, [101, 104, 108, 110, 108, 104, 100, 97], { base: '#6fa146', light: '#b2d274', shade: '#3f7436', strokes: 1300 }));
  const n = rng(111);
  for (let i = 0; i < 260; i++) {
    const [x, h] = [n() * W, 7 + n() * 9];
    taper(g, [[x, 154], [x, 154 - h * 0.5], [x + 0.6, 154 - h * 0.8], [x + (n() - 0.5) * 4, 154 - h]], [0.7, 0.6, 0.08], ['#5f9444', '#93bc5c', '#467a38'][i % 3], 0.9);
  }
  for (let i = 0; i < 34; i++) {
    const [x, y] = [8 + n() * 164, 138 + n() * 9];
    for (let p = 0; p < 5; p++) dab(g, x + Math.cos(p * 1.257) * 0.85, y + Math.sin(p * 1.257) * 0.7, 1.1, 0.85, p * 1.257, '#fffdf2');
    dab(g, x, y, 0.8, 0.7, 0, '#f0b63a');
  }
  for (const [x, y, s] of [[112, 140, 2.6], [120, 143, 2.1], [128, 138.6, 2.6], [16, 139, 2.5], [23, 143, 2.1], [46, 142.4, 2.4]]) {
    taper(g, [[x, y + 14], [x - 0.5, y + 7], [x + 0.4, y + 3], [x, y]], [0.5, 0.42, 0.34], '#6f8a3c');
    for (const [dx, dy, a, c] of [[-0.55, -0.1, -0.7, '#c42f24'], [0.6, -0.1, 0.7, '#d23a2a'], [0, -0.35, 0, '#e5523a']]) dab(g, x + dx * s * 0.8, y + dy * s - s * 0.3, s * 1.1, s * 1.1, a, c, 0.97);
    dab(g, x, y, s * 0.5, s * 0.4, 0, '#2c1518', 0.85);
  }
  return windows;
}

/** Planed wood along x or y, its grain running the long way. */
export function wood(g, path, [x0, y0, x1, y1], seed, o) {
  form(g, path, [x0, y0, x1, y1], { base: o.base, light: o.light, lightAt: o.lightAt ?? [0.3, 0.1], lightSize: 0.9, shade: o.shade, shadeFrom: o.from ?? [0.3, 0.2], shadeTo: o.to ?? [1, 1] });
  const r = rng(seed);
  const n = noise2(seed);
  g.save();
  g.clip(path);
  const [long, across] = o.upright ? [y1 - y0, x1 - x0] : [x1 - x0, y1 - y0];
  for (let i = 0; i < across * 5; i++) {
    const at = r() * across;
    const from = r() * long;
    const len = 12 + r() * 40;
    const pts = Array.from({ length: 4 }, (_, k) => {
      const l = from + (k / 3) * len;
      const c = at + (n(l / 26, at / 2.4) - 0.5) * 1.6;
      return o.upright ? [x0 + c, y0 + l] : [x0 + l, y0 + c];
    });
    taper(g, pts, [0.06, 0.26, 0.05], r() < 0.6 ? o.shade : o.light, 0.34);
  }
  g.restore();
}

export function geranium(g, x, y) {
  soft(g, x + 2, y - 0.2, 12, 1.8, '#2b1a10', 0.42, 1.2);
  const r = rng(8);
  const pot = outline([[x - 8.4, y - 14.6], [x + 8.4, y - 14.6], [x + 7.4, y - 7], [x + 5.8, y - 0.4], [x, y + 0.5], [x - 5.8, y - 0.4], [x - 7.4, y - 7]]);
  form(g, pot.path, [x - 8.4, y - 15, x + 8.4, y + 0.5], { base: '#bf6b43', light: '#eaa274', lightAt: [0.26, 0.3], lightSize: 0.5, shade: '#743721', shadeFrom: [0.4, 0.3], shadeTo: [1, 0.7] });
  const leaves = [];
  for (let i = 0; i < 46; i++) leaves.push([x + (r() - 0.5) * 24, y - 16.4 - r() * 12, 2 + r() * 1.2, r()]);
  leaves.sort((a, b) => a[1] - b[1]);
  const heads = [[x - 8.6, y - 31, 3.7], [x + 1.4, y - 35.4, 4.3], [x + 10.4, y - 30, 3.6], [x - 1.6, y - 27.4, 3.1]];
  for (const [hx, hy] of heads) taper(g, [[x + (hx - x) * 0.3, y - 15], [x + (hx - x) * 0.45, y - 20], [x + (hx - x) * 0.75, y - 24], [hx, hy]], [0.7, 0.55, 0.4], '#5d8740');
  for (const [lx, ly, s, t] of leaves) {
    const turn = r() * 6;
    const leaf = new Path2D();
    for (let k = 0; k <= 56; k++) {
      const a = (k / 56) * Math.PI * 2;
      const d = s * (0.9 + 0.1 * Math.abs(Math.sin(a * 3.5))) * (Math.abs(a - Math.PI) < 0.24 ? 0.45 + Math.abs(a - Math.PI) * 2 : 1);
      const [px0, py0] = [lx + Math.cos(a + turn) * d, ly + Math.sin(a + turn) * d * 0.78];
      if (k) leaf.lineTo(px0, py0);
      else leaf.moveTo(px0, py0);
    }
    const low = (ly - (y - 28)) / 12;
    g.fillStyle = mix(['#8cb956', '#6fa346', '#7db050'][Math.floor(t * 3)], '#33632f', Math.max(0, Math.min(0.85, low * 0.6 + (lx - x) * 0.026 + (t - 0.5) * 0.24)));
    g.fill(leaf);
    g.save();
    g.clip(leaf);
    for (let k = -2; k <= 2; k++) dab(g, lx + Math.cos(turn + k * 0.55) * s * 0.42, ly + Math.sin(turn + k * 0.55) * s * 0.33, s * 0.8, 0.14, turn + k * 0.5, '#d2e59a', 0.5);
    dab(g, lx + s * 0.3, ly + s * 0.72, s * 2.2, s * 0.5, 0, '#234a25', 0.3);
    g.restore();
  }
  const rim = outline([[x - 9.6, y - 17.4], [x, y - 17.9], [x + 9.6, y - 17.4], [x + 9.3, y - 13.6], [x, y - 13], [x - 9.3, y - 13.6]]);
  form(g, rim.path, [x - 9.6, y - 18, x + 9.6, y - 13], { base: '#c97750', light: '#f3b388', lightAt: [0.26, 0.2], lightSize: 0.5, shade: '#83402a', shadeFrom: [0.4, 0.3], shadeTo: [1, 0.8] });
  for (const [hx, hy, s] of heads) {
    const blossoms = Array.from({ length: 26 }, (_, i) => {
      const [a, d] = [i * 2.4, Math.sqrt((i + 0.5) / 26) * s];
      return [Math.cos(a) * d, Math.sin(a) * d * 0.84];
    }).sort((a, b) => a[1] - b[1]);
    dab(g, hx, hy + 0.2, s * 1.9, s * 1.6, 0, '#a32228');
    for (const [dx, dy] of blossoms) {
      const lit = (dx * 0.8 + dy) / s;
      const colour = lit < -0.35 ? '#f0644f' : lit < 0.35 ? '#dc4036' : '#bd2c2c';
      for (let p = 0; p < 5; p++) dab(g, hx + dx + Math.cos(p * 1.257 + dx) * 0.62, hy + dy + Math.sin(p * 1.257 + dx) * 0.54, 1.05, 0.8, p * 1.257 + dx, colour, 0.97);
      dab(g, hx + dx, hy + dy, 0.42, 0.36, 0, '#8f1d22', 0.8);
    }
  }
}

const TIMBER = { base: '#9a6a43', light: '#d3a273', shade: '#5a3822' };

function frame(g) {
  const flat = (pts) => {
    const p = new Path2D();
    pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
    return p;
  };
  // light falls in from the left, so the right post shows its lit inner side and the left one its shaded one
  wood(g, flat([[0, 0], [5.6, 0], [5.6, 164], [0, 164]]), [0, 0, 5.6, 150], 3, { ...TIMBER, upright: true });
  wood(g, flat([[5.6, 0], [8.2, 0], [8.2, 146], [5.6, 150]]), [5.6, 0, 8.2, 150], 4, { base: '#6b452b', light: '#8d6040', shade: '#40271a', upright: true });
  wood(g, flat([[174.4, 0], [180, 0], [180, 164], [174.4, 164]]), [174.4, 0, 180, 150], 5, { ...TIMBER, upright: true });
  wood(g, flat([[171.8, 0], [174.4, 0], [174.4, 150], [171.8, 146]]), [171.8, 0, 174.4, 150], 6, { base: '#b98455', light: '#e6ba86', shade: '#8a5c3a', upright: true });
  // the sill: its face runs from the opening toward the reader, its front edge catches the light
  const face = flat([[8.2, 146], [171.8, 146], [180, 158], [180, 163], [0, 163], [0, 158]]);
  wood(g, face, [0, 146, 180, 163], 12, { base: '#b5824f', light: '#e6bd88', shade: '#7c5232', lightAt: [0.35, 0.4], from: [0.5, 0], to: [0.9, 1] });
  const far = g.createLinearGradient(0, 146, 0, 151);
  far.addColorStop(0, 'rgba(58, 34, 20, 0.45)');
  far.addColorStop(1, 'rgba(58, 34, 20, 0)');
  g.fillStyle = far;
  g.fill(face);
  wood(g, flat([[-2, 163], [182, 163], [182, 170], [-2, 170]]), [0, 163, 180, 170], 13, { base: '#8a5b37', light: '#b98455', shade: '#51321e', lightAt: [0.35, 0], from: [0.4, 0.1], to: [0.5, 1] });
  dab(g, 90, 163, 184, 0.7, 0, '#f3d2a2', 0.8);
  geranium(g, 153, 158);
}

/** Paints a layer on a sheet of its own and lays it down in the light of the hour, `veil` being its colour and strength. */
export function washed(g, veil, paint) {
  const own = document.createElement('canvas');
  own.width = g.canvas.width;
  own.height = g.canvas.height;
  const o = own.getContext('2d');
  o.setTransform(g.getTransform());
  const told = paint(o);
  if (veil) {
    // pixel by pixel: laid on as a second sheet, the veil would leave a pale line along every soft edge
    const [hue, strength] = veil;
    const n = parseInt(hue.slice(1), 16);
    const kept = [n >> 16, (n >> 8) & 255, n & 255].map((c) => 1 - strength + (strength * c) / 255);
    const all = o.getImageData(0, 0, own.width, own.height);
    for (let i = 0; i < all.data.length; i++) if (i % 4 < 3) all.data[i] *= kept[i % 4];
    o.putImageData(all, 0, 0);
  }
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(own, 0, 0);
  g.restore();
  return told;
}

/** Everything that stands still, in one picture: the sky, the mountains, the valley and the window round them. */
function scene(g, light, lit = {}) {
  back(g, light);
  const windows = washed(g, light.wash, valley);
  if (light.lamps) {
    windows.forEach(([x, y], i) => {
      const glow = lit[i] ?? (i % 4 === 3 ? 0 : light.lamps);
      if (!glow) return;
      soft(g, x, y, 3.6, 3.2, '#ffb84d', 0.4 * glow, 1.2);
      g.fillStyle = '#ffd27a';
      g.globalAlpha = glow;
      g.fillRect(x - 0.8, y - 1.05, 1.6, 2.1);
      g.globalAlpha = 1;
    });
  }
  washed(g, light.inside, frame);
}

const PAINT = { scene, clouds };

/** Paints one layer of the view at one hour onto `g`, whose units are the picture's; `lit` sets single house windows' lamps, 0 to 1, by number. */
export function paintView(g, part, hour, lit) {
  PAINT[part](g, LIGHT[hour], lit);
}

/** The valley by day without the window: what the book's cover is painted on (book-cover.js). */
export function paintValley(g) {
  back(g, LIGHT.day);
  valley(g);
}
