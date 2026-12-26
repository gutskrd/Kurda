// The postcards the pigeon brings to a garden: two for every month, a place, an animal, a plant or a kind of work of
// Kurdistan in its season (shared/src/garden-postcards.ts says which and when). Each is a whole little landscape painted
// the way the garden is, one thing large in front and the far things pale. Nobody is in them.
import { BUILD_PICTURES, oven as clayOven } from './builds.js';
import { rng, soft } from './painter.js';
import { boughs, cumulus, dab, land, mountains, px, sky, snowCap, snowfall, stand, stars, stones, water, H, W } from './postcard-kit.js';
import { narcissus } from './scenery.js';
import { blush, eye, form, hair, line, mix, outline, partridge, stork as storkBird, taper } from './visitors.js';

export { CARD } from './postcard-kit.js';

const P = (d) => new Path2D(d);

/** The point a part `t` of the way along a curve of four points, where a twig leaves its bough or a fruit its twig. */
const along = (c, t) => [0, 1].map((k) => (1 - t) ** 3 * c[0][k] + 3 * (1 - t) ** 2 * t * c[1][k] + 3 * (1 - t) * t * t * c[2][k] + t ** 3 * c[3][k]);

/** Colours of a cloud toward evening, its shade warm grey and its light the colour of cream. */
const DUSK = [[-1, [150, 158, 170]], [-0.3, [182, 186, 190]], [0.15, [221, 212, 200]], [0.5, [245, 232, 210]], [1, [255, 246, 228]]];

/* ------------------------------------------------------------------------------------------------ January */

/** Bread on a winter morning: the clay oven at work in a snowy yard, steam rising from it, loaves on a cloth beside it. */
function oven(g) {
  sky(g, [[0, '#7fa9c9'], [0.45, '#c3d7e3'], [0.7, '#f3e6d3']], 51);
  mountains(g, 121, { y: 56, high: 30, wide: 55, base: '#8fa9c4', shade: '#7f9bbb', light: '#c3d3e2', snow: 36, snowShade: '#9db6d4', snowLight: '#ffffff', haze: '#e6e2db', hazeAlpha: 0.7, to: 78 });
  land(g, 131, [68, 66, 63, 62, 64, 66, 65, 62], { base: '#dfe8f3', light: '#ffffff', shade: '#a2b8d6', flat: true, strokes: 420 });
  for (const [x, h, s] of [[20, 27, 3], [32, 21, 9], [163, 25, 6]]) boughs(g, x, 71, h, s, '#7a6a62', (ex, ey) => soft(g, ex, ey - 0.3, 0.9, 0.5, '#ffffff', 0.9, 0.2));
  // the yard's wall, with a gap where the path comes in
  const wall = (x0, x1, seed) => {
    const p = P(`M ${x0} 88 L ${x0} 72 L ${x1} 71 L ${x1} 88 Z`);
    stones(g, p, [x0, 71, x1, 88], seed, { row: 3.6, colours: ['#a39885', '#7e7464', '#4b443b'], shade: '#3d4a63', shadeAlpha: 0.42 });
    snowCap(g, x0 - 1, 72, x1 + 1, 71, 3.2, seed + 1);
  };
  wall(-4, 52, 5);
  wall(112, 186, 7);
  land(g, 137, [88, 87, 86, 85.5, 86, 87, 88, 88], { base: '#e1e9f4', light: '#ffffff', shade: '#9fb5d4', flat: true, strokes: 620 });
  // trodden snow leads to the oven
  g.save();
  g.filter = `blur(${1.4 * px(g)}px)`;
  taper(g, [[84, 84], [88, 94], [70, 102], [60, 124]], [8, 15, 26], '#b6c6dc', 0.75);
  g.restore();
  soft(g, 104, 107, 34, 7, '#6d83a8', 0.45, 3);
  stand(g, clayOven(8, false), 93, 101, 1.75);
  soft(g, 93, 62, 9, 5, '#ffb765', 0.4, 2.5);
  // steam and a little smoke, leaning with the wind
  for (let i = 0; i < 16; i++) soft(g, 93 + Math.sin(i * 0.7) * 2.2 + i * i * 0.13, 58 - i * 3.7, 2.4 + i * 0.75, 2.2 + i * 0.62, '#ffffff', 0.34 - i * 0.018, 1.6);
  // snow drifted against its stones
  for (const [x, y, w] of [[68, 113, 11], [126, 112, 10], [96, 118, 13], [58, 104, 8]]) for (let k = 0; k < 3; k++) soft(g, x + k * 1.6 - 1.6, y + k * 0.5, w * (0.8 - k * 0.12), 2.6, k ? '#ffffff' : '#c9d7ea', 0.95, 0.7);
  // the loaves on a low board
  soft(g, 149, 112, 25, 3.4, '#6d83a8', 0.5, 1.6);
  form(g, P('M 122 106 L 172 104.5 L 178 110 L 126 112 Z'), [122, 104, 178, 112], { base: '#a5774a', light: '#d9ab74', lightAt: [0.25, 0.2], shade: '#6d4727' });
  form(g, P('M 126 112 L 178 110 L 178 112.4 L 126 114.4 Z'), [126, 110, 178, 114], { base: '#6f4a2a', shade: '#4a2f1a' });
  stand(g, BUILD_PICTURES['good-bread'], 150, 109.5, 0.66);
  snowfall(g, 19, 60);
}

/** Partridges come down from the snowed-in mountains to an old wall near the village. */
function partridges(g) {
  sky(g, [[0, '#9fc0d6'], [0.6, '#dbe6ea'], [1, '#f6eee0']], 61);
  mountains(g, 151, { y: 70, high: 26, wide: 60, base: '#9db4ca', shade: '#8fa8c2', light: '#cbd9e4', snow: 30, snowShade: '#a9bed8', snowLight: '#ffffff', haze: '#eee9df', hazeAlpha: 0.65, to: 96 });
  land(g, 157, [84, 82, 80, 81, 83, 82, 80, 79], { base: '#e3ebf4', light: '#ffffff', shade: '#aabfda', flat: true, strokes: 300 });
  boughs(g, 160, 92, 52, 12, '#83736a', (x, y) => soft(g, x, y - 0.3, 1.2, 0.6, '#ffffff', 0.85, 0.25));
  soft(g, 161, 92.6, 7, 1.7, '#ffffff', 1, 0.5);
  soft(g, 164, 93.4, 9, 1.2, '#a9bddb', 0.5, 0.6);
  const wall = P('M -4 124 L -4 91 L 60 89 L 112 90 L 126 97 L 140 98 L 146 106 L 186 108 L 186 124 Z');
  stones(g, wall, [-4, 88, 186, 124], 13, { row: 8.6, colours: ['#b0a48f', '#877b69', '#4b443b'], shade: '#38455e', shadeAlpha: 0.4 });
  snowCap(g, -6, 91, 114, 90, 4.6, 14);
  snowCap(g, 124, 98, 142, 98, 3.4, 15);
  snowCap(g, 145, 107, 188, 108, 3.6, 16);
  for (const [x, y, k] of [[100, 88.6, 4.5], [43, 90, 6.4]]) {
    soft(g, x, y + 0.2, k * 2.6, k * 0.32, '#7f95b8', 0.55, k * 0.3);
    stand(g, partridge, x, y, k);
  }
}

/* ------------------------------------------------------------------------------------------------ February */

/** Narcissus open while snow still lies on the mountains. */
function narcissusField(g) {
  sky(g, [[0, '#6faed4'], [0.55, '#c6dfe8'], [1, '#f2eedd']], 71);
  cumulus(g, [[128, 26, 9], [140, 24, 11], [153, 28, 8]], 5, 34);
  mountains(g, 163, { y: 62, high: 42, wide: 48, base: '#7e9cba', shade: '#6d8db0', light: '#aec5d8', snow: 44, snowShade: '#8facd0', snowLight: '#ffffff', haze: '#d6e2dc', hazeAlpha: 0.6, to: 84 });
  land(g, 167, [76, 73, 71, 73, 76, 75, 72, 70], { base: '#8fae6a', light: '#bdd08a', shade: '#5f8650', strokes: 900 });
  const r = rng(9);
  for (let i = 0; i < 9; i++) soft(g, r() * W, 77 + r() * 9, 6 + r() * 9, 1 + r() * 1.2, '#f7fbff', 0.9, 0.5);
  land(g, 173, [92, 89, 87, 88, 91, 92, 89, 87], { base: '#6f9a4c', light: '#a5c26c', shade: '#3f6f3a', strokes: 1500 });
  // the field, small and close together far off, large in front
  const far = Array.from({ length: 74 }, () => [r() * W, 90 + r() ** 1.4 * 14]).sort((a, b) => a[1] - b[1]);
  far.forEach(([x, y], i) => narcissus(g, x, y + 1, 0.34 + (y - 90) * 0.03, 200 + i));
  for (const [x, y, s, k] of [[36, 125, 1.4, 1], [150, 126, 1.55, 2], [92, 125, 1.3, 3], [10, 129, 1.75, 4], [121, 130, 1.8, 5], [173, 131, 1.75, 6], [62, 131, 1.95, 7]]) clump(g, x, y, s, 300 + k);
  for (let i = 0; i < 190; i++) {
    const [x, h] = [r() * W, 7 + r() * 9];
    taper(g, [[x, 123], [x, 123 - h * 0.5], [x + 1, 123 - h * 0.8], [x + (r() - 0.5) * 6, 123 - h]], [0.9, 0.8, 0.1], ['#4c8a45', '#6fa654', '#35703c'][i % 3], 0.9);
  }
}

/** A clump of narcissus near enough to see each flower. */
function clump(g, x, y, s, seed) {
  const r = rng(seed);
  for (let i = 0; i < 15; i++) {
    const [bx, tilt, h] = [x + (r() - 0.5) * 9 * s, (r() - 0.5) * 7 * s, (12 + r() * 9) * s];
    taper(g, [[bx, y], [bx + tilt * 0.1, y - h * 0.45], [bx + tilt * 0.5, y - h * 0.8], [bx + tilt, y - h]], [1.2 * s, 1.25 * s, 0.1], ['#3f7d44', '#5c9a50', '#2f6a3e'][i % 3]);
  }
  for (let i = 0; i < 5; i++) {
    const [bx, h] = [x + (i - 2) * 2.1 * s + (r() - 0.5) * s, (15 + r() * 9) * s];
    const [tx, ty] = [bx + (i - 2) * 1.1 * s, y - h];
    taper(g, [[bx, y], [bx, y - h * 0.4], [tx, y - h * 0.7], [tx, ty]], [0.7 * s, 0.62 * s, 0.5 * s], '#5f9a4e');
    for (let k = 0; k < 3; k++) {
      const [fx, fy] = [tx + (k - 1) * 2.5 * s, ty - (k === 1 ? 1.9 : 0.2) * s + (r() - 0.5) * s];
      taper(g, [[tx, ty + 1 * s], [tx, ty], [fx, fy + 0.8 * s], [fx, fy]], [0.36 * s, 0.3 * s, 0.26 * s], '#6fa458');
      const turn = r() * 6;
      for (let p = 0; p < 6; p++) {
        const a = turn + (p / 6) * Math.PI * 2;
        dab(g, fx + Math.cos(a) * 1.18 * s, fy + Math.sin(a) * 1.02 * s, 1.75 * s, 1.05 * s, a, p % 2 ? '#e9ecdf' : '#fffef6');
      }
      dab(g, fx, fy, 1.3 * s, 1.15 * s, 0, '#e58f1c');
      dab(g, fx - 0.08 * s, fy - 0.12 * s, 1.05 * s, 0.82 * s, 0, '#f9c23f');
      dab(g, fx + 0.05 * s, fy + 0.08 * s, 0.5 * s, 0.4 * s, 0, '#c96f12', 0.75);
    }
  }
}

/** Winter's work: a basket of dyed wool and a hand spindle on a kilim, snow outside the window. */
function wool(g) {
  // the clay wall and the window in it
  const plaster = g.createLinearGradient(0, 0, W, H);
  plaster.addColorStop(0, '#e6cfa6');
  plaster.addColorStop(1, '#b98f62');
  g.fillStyle = plaster;
  g.fillRect(0, 0, W, H);
  const r = rng(27);
  for (let i = 0; i < 260; i++) dab(g, r() * W, r() * 90, 5 + r() * 12, 1.4 + r() * 2.4, (r() - 0.5) * 0.7, r() < 0.5 ? '#f3e0bc' : '#a57c50', 0.13);
  g.save();
  g.beginPath();
  g.rect(26, 9, 62, 49);
  g.clip();
  sky(g, [[0, '#6f9fc4'], [0.5, '#d4e3ec']], 5);
  mountains(g, 187, { y: 46, high: 30, wide: 26, base: '#8ba7c4', shade: '#7896ba', light: '#c0d1e1', snow: 34, snowShade: '#94afd0', snowLight: '#ffffff', to: 62 });
  land(g, 191, [51, 50, 49, 50, 52, 53, 52, 51], { base: '#e4ecf6', light: '#ffffff', shade: '#a6bcd8', flat: true, strokes: 120 });
  snowfall(g, 23, 140);
  g.restore();
  // the deep sill, the frame and its bars
  form(g, P('M 21 5 L 93 5 L 88 9 L 26 9 Z M 21 5 L 26 9 L 26 58 L 21 64 Z'), [21, 5, 93, 64], { base: '#9b7448', shade: '#6d4d2e' });
  form(g, P('M 93 5 L 88 9 L 88 58 L 93 64 Z'), [88, 5, 93, 64], { base: '#e9d3a8', light: '#fff0cd' });
  form(g, P('M 21 64 L 26 58 L 88 58 L 93 64 Z'), [21, 58, 93, 64], { base: '#f0deb8', light: '#fffaf0', shade: '#c7a474' });
  for (const d of ['M 26 9 L 88 9 L 88 11.6 L 26 11.6 Z', 'M 26 55.4 L 88 55.4 L 88 58 L 26 58 Z', 'M 26 9 L 28.6 9 L 28.6 58 L 26 58 Z', 'M 85.4 9 L 88 9 L 88 58 L 85.4 58 Z', 'M 55.9 9 L 58.3 9 L 58.3 58 L 55.9 58 Z', 'M 26 31 L 88 31 L 88 33 L 26 33 Z']) form(g, P(d), [26, 9, 88, 58], { base: '#7d5633', light: '#a87a4b', lightAt: [0.2, 0.2], shade: '#4f331d' });
  kilim(g);
  woolBasket(g, 118, 104, 1);
  spindle(g, 44, 104);
}

/** The kilim on the floor: bands of hooked diamonds and combs, running away from us. */
function kilim(g) {
  form(g, P('M -4 82 L 184 82 L 184 124 L -4 124 Z'), [0, 82, W, H], { base: '#8d3226', light: '#b04a34', lightAt: [0.3, 0.2], shade: '#5a1d1b' });
  const bands = [[82, 85.4, '#23405a'], [85.4, 86.6, '#ead7b0'], [98, 99.6, '#ead7b0'], [99.6, 105.5, '#23405a'], [105.5, 107.1, '#ead7b0']];
  for (const [a, b, c] of bands) {
    g.fillStyle = c;
    g.fillRect(-2, a, W + 4, b - a);
  }
  const diamond = (x, y, w, h, c) => {
    g.beginPath();
    g.moveTo(x, y - h);
    g.lineTo(x + w, y);
    g.lineTo(x, y + h);
    g.lineTo(x - w, y);
    g.closePath();
    g.fillStyle = c;
    g.fill();
  };
  for (let x = -2, i = 0; x < W + 14; x += 17, i++) {
    diamond(x, 92.3, 7.4, 4.9, '#ead7b0');
    diamond(x, 92.3, 6.0, 3.9, i % 2 ? '#2f6b62' : '#23405a');
    diamond(x, 92.3, 3.4, 2.2, '#d9973a');
    diamond(x, 92.3, 1.6, 1.0, '#8d3226');
    // the ram's horns between them
    for (const s of [-1, 1]) line(g, [[x + 8.5, 95.6], [x + 8.5 + s * 1.4, 90.4], [x + 8.5 + s * 3.2, 92.8]], 0.8, '#ead7b0');
  }
  for (let x = 2; x < W + 6; x += 8.4) {
    diamond(x, 102.5, 3, 2, '#d9973a');
    diamond(x, 102.5, 1.5, 1, '#8d3226');
  }
  for (let x = 4, i = 0; x < W + 12; x += 21, i++) {
    diamond(x, 116, 10, 7, '#ead7b0');
    diamond(x, 116, 8.2, 5.7, i % 2 ? '#23405a' : '#2f6b62');
    diamond(x, 116, 4.6, 3.2, '#d9973a');
    diamond(x, 116, 2.1, 1.45, '#8d3226');
  }
  // the threads of the weave, and the light falling from the window
  const r = rng(3);
  for (let y = 82; y < H; y += 0.62) line(g, [[-2, y], [W + 2, y + (r() - 0.5) * 0.2]], 0.16, r() < 0.5 ? '#ffffff' : '#1c0b0a', 0.11);
  g.save();
  g.filter = `blur(${1.6 * px(g)}px)`;
  g.globalAlpha = 0.2;
  g.fillStyle = '#fff2d2';
  g.fill(P('M 52 84 L 108 84 L 138 124 L 66 124 Z'));
  g.restore();
}

/** One ball of yarn, its threads wound round it. */
function ball(g, x, y, k, base, light, shade, seed) {
  const p = outline(Array.from({ length: 10 }, (_, i) => [x + Math.cos((i / 10) * 6.283) * k, y + Math.sin((i / 10) * 6.283) * k * 0.96]));
  form(g, p.path, [x - k, y - k, x + k, y + k], { base, light, lightAt: [0.3, 0.25], lightSize: 0.62, shade, shadeFrom: [0.35, 0.3], shadeTo: [0.85, 1] });
  const r = rng(seed);
  g.save();
  g.clip(p.path);
  for (let i = 0; i < 30; i++) {
    const a = (i < 15 ? 0.5 : 2.1) + (r() - 0.5) * 0.3;
    const off = ((i % 15) / 14 - 0.5) * 2.1 * k;
    const [cx, cy] = [x - Math.sin(a) * off, y + Math.cos(a) * off];
    const [dx, dy] = [Math.cos(a) * k * 1.1, Math.sin(a) * k * 1.1];
    line(g, [[cx - dx, cy - dy], [cx + Math.sin(a) * k * 0.4, cy - Math.cos(a) * k * 0.4], [cx + dx, cy + dy]], 0.42, r() < 0.5 ? light : shade, 0.5);
  }
  g.restore();
}

function woolBasket(g, x, y, k) {
  soft(g, x + 5, y + 1, 31 * k, 5, '#2c0f0f', 0.55, 2.2);
  // the inside of the basket, the wool standing in it, then its woven side
  g.fillStyle = '#4c3018';
  g.beginPath();
  g.ellipse(x, y - 25, 26, 6.5, 0, 0, Math.PI * 2);
  g.fill();
  ball(g, x - 15, y - 31, 8.4, '#b63c2c', '#e27a5a', '#6f1d1c', 1);
  ball(g, x + 15.5, y - 31, 8.6, '#2f6480', '#6ea3b6', '#173a52', 2);
  ball(g, x + 0.5, y - 36, 9.2, '#efe4cb', '#ffffff', '#b59f78', 3);
  ball(g, x - 7, y - 27.5, 7.6, '#d79a37', '#f5cb74', '#8f5a18', 4);
  ball(g, x + 8.5, y - 27, 7.8, '#5b7f4a', '#96b375', '#2f4e2c', 5);
  const side = outline([[x - 26.5, y - 24], [x - 25.5, y - 12], [x - 21, y - 2], [x - 10, y + 0.8], [x + 10, y + 0.8], [x + 21, y - 2], [x + 25.5, y - 12], [x + 26.5, y - 24], [x + 13, y - 19.6], [x, y - 18.6], [x - 13, y - 19.6]]);
  form(g, side.path, [x - 26, y - 25, x + 26, y + 1], { base: '#b98546', light: '#e8bd7a', lightAt: [0.25, 0.25], shade: '#6b4220', shadeFrom: [0.35, 0.2], shadeTo: [1, 0.9] });
  g.save();
  g.clip(side.path);
  for (let row = 0; row < 8; row++) {
    for (let i = -10; i <= 10; i++) {
      const cx = x + i * 2.75 + (row % 2) * 1.37;
      const cy = y - 20.4 + row * 2.8 - (Math.abs(i) / 10) ** 2 * 4.4;
      dab(g, cx, cy, 2.9, 1.9, (i / 10) * -0.35, row % 2 ? '#d8a660' : '#c18d4c', 0.85);
      dab(g, cx, cy + 0.9, 2.6, 0.5, (i / 10) * -0.35, '#5c3719', 0.5);
    }
  }
  g.restore();
  for (let i = 0; i < 27; i++) {
    const t = i / 26;
    const [cx, cy] = [x - 27 + t * 54, y - 24.4 + Math.sin(t * Math.PI) * 5.9];
    dab(g, cx, cy, 3.1, 2.1, 0.75, i % 2 ? '#dcae69' : '#a97639');
  }
}

/** The hand spindle lying on the kilim, full of thread, the thread's end running off to a tuft of wool. */
function spindle(g, x, y) {
  soft(g, x + 3, y + 5.5, 27, 2.4, '#2c0f0f', 0.5, 1.2);
  const a = -0.24;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  taper(g, [[-30, 0], [-10, 0], [10, 0], [31, 0]], [1.4, 2.0, 0.8], '#8a5c34');
  line(g, [[-29, -0.35], [29, -0.2]], 0.3, '#c99a63', 0.8);
  // the whorl, then the cone of thread
  form(g, P('M 11 -7 C 14 -7 15.4 -3.6 15.4 0 C 15.4 3.6 14 7 11 7 C 9.6 4 9.6 -4 11 -7 Z'), [9.6, -7, 15.4, 7], { base: '#a26c3c', light: '#d8a468', lightAt: [0.3, 0.2], shade: '#5a3719' });
  const cone = outline([[-15, -0.9], [-9, -4.6], [0, -6.5], [8, -5.6], [10.5, -3], [10.5, 3], [8, 5.6], [0, 6.5], [-9, 4.6], [-15, 0.9]]);
  form(g, cone.path, [-15, -6.5, 10.5, 6.5], { base: '#efe3c8', light: '#ffffff', lightAt: [0.4, 0.15], shade: '#a88f66', shadeFrom: [0.5, 0.2], shadeTo: [0.55, 1.1] });
  g.save();
  g.clip(cone.path);
  for (let i = 0; i < 40; i++) line(g, [[-15 + i * 0.66, -8], [-13.4 + i * 0.66, 0], [-14.6 + i * 0.66, 8]], 0.24, i % 2 ? '#c4ae86' : '#fffdf4', 0.75);
  g.restore();
  g.restore();
  taper(g, [[x - 13, y + 2.4], [x - 22, y + 8], [x - 14, y + 14], [x - 25, y + 11.5]], [0.42, 0.42, 0.5], '#f7efdc');
  const r = rng(12);
  soft(g, x - 28, y + 12.6, 7, 2, '#2c0f0f', 0.5, 1);
  for (let i = 0; i < 80; i++) {
    const [a, k] = [r() * 6.283, Math.sqrt(r())];
    const [tx, ty] = [x - 29 + Math.cos(a) * 6 * k, y + 10.6 + Math.sin(a) * 2.9 * k];
    line(g, [[tx - 1.6, ty], [tx, ty - 1.2 + r() * 2], [tx + 1.6, ty + (r() - 0.5)]], 0.55, ty > y + 11.6 ? '#d5c4a0' : r() < 0.5 ? '#fffaf0' : '#efe4cb', 0.95);
  }
}

/* ------------------------------------------------------------------------------------------------ March */

/**
 * A fire in strokes of the brush, its foot at (x, y) and `high` tall: dark red tongues first, the orange ones over them,
 * and its pale heart last, all leaning the way the wind goes.
 */
function flames(g, r, x, y, high, wide, count) {
  const tones = [
    { colours: count > 6 ? ['#c4481f', '#d9581f', '#e2661f'] : ['#e5671f', '#ee7426'], up: 1, out: 1 },
    { colours: ['#ee7f2c', '#f59338', '#f8a545'], up: 0.78, out: 0.76 },
    { colours: ['#ffc366', '#ffdc97', '#fff0c8'], up: 0.5, out: 0.46 },
  ];
  for (const { colours, up, out } of tones) {
    for (let i = 0; i < count; i++) {
      const t = (i + r()) / count;
      const side = (r() - 0.5) * 2;
      const at = t * up;
      const half = wide * out * Math.sqrt(1 - t) * (0.62 + 0.38 * Math.sin(Math.min(1, t * 2.4 + 0.15) * Math.PI * 0.5));
      const len = high * up * (0.46 - 0.2 * t) * (0.8 + r() * 0.4);
      dab(g, x + side * half * 0.8 + high * 0.07 * at * at, y - high * at * 0.86 - len * 0.36, len, wide * out * (0.62 - 0.36 * t), -Math.PI / 2 + 0.1 * at - side * 0.34 * (1 - t), colours[Math.floor(r() * colours.length)], 0.92);
    }
  }
}

/** The evening before Newroz: fires climbing the mountain above Akrê, the town's lamps at its foot. */
function newroz(g) {
  sky(g, [[0, '#122a47'], [0.4, '#28527a'], [0.62, '#5f8aa6'], [0.8, '#d8a877']], 21);
  stars(g, 14, 110, 52);
  mountains(g, 41, { y: 66, high: 34, wide: 52, base: '#46658a', shade: '#3b587d', light: '#6f8fae', snow: 14, snowShade: '#6585ae', snowLight: '#d5e3f2', haze: '#a08f8d', hazeAlpha: 0.5, to: 92 });
  // the mountain the fires climb
  const edge = mountains(g, 57, { y: 92, high: 20, wide: 70, peak: [104, 96, 46, 1.15], base: '#2c4a4a', shade: '#1f393f', light: '#4d7264', haze: '#223c3f', hazeAlpha: 0.4 });
  let peak = 90;
  for (let x = 90; x < 120; x += 0.25) if (edge(x) < edge(peak)) peak = x;
  torches(g, edge, [[54, 98], [80, 95.4], [108, 93], [133, 87.6], [124, 81.4], [104, 77], [86.5, 71.6], [94, 65.4], [109, 60.4], [115.5, 55.6], [109, 51], [100, 47], [101, 42.4], [peak, edge(peak)]]);
  // the town, dark against the slope but for its windows
  land(g, 71, [104, 102, 100, 100, 101, 102, 101, 99], { base: '#1f3a35', light: '#355a47', shade: '#142a2b', strokes: 300 });
  const r = rng(77);
  for (let row = 0; row < 4; row++) {
    for (let x = -4 + r() * 5; x < W + 4; ) {
      const [w, h] = [8 + r() * 8, 5 + r() * 3.4 + row * 0.8];
      const y = 105 + row * 5.6 + Math.sin(x / 26) * 1.6;
      g.fillStyle = mix(['#33464f', '#2b3d47', '#24343d', '#1c2a33'][row], '#4d4a4a', r() * 0.35);
      g.fillRect(x, y - h, w, h + 4);
      g.fillStyle = '#ffffff';
      g.globalAlpha = 0.08;
      g.fillRect(x, y - h, w, 0.5);
      g.globalAlpha = 1;
      for (let i = 0; i < Math.floor(w / 3.4); i++) if (r() < 0.62) {
        const [wx, wy] = [x + 1.4 + i * 3.2, y - h * 0.62];
        soft(g, wx + 0.5, wy + 0.7, 1.7, 1.5, '#ffb24a', 0.35, 0.6);
        g.fillStyle = r() < 0.5 ? '#ffd488' : '#f7b356';
        g.fillRect(wx, wy, 1.05, 1.5);
      }
      x += w + (r() < 0.4 ? r() * 2 : 0);
    }
  }
  // almond twigs in flower, close by: spring has come
  const twig = (pts, w) => taper(g, pts, [w, w * 0.8, 0.25], '#3f2d28');
  twig([[-3, 74], [12, 62], [24, 66], [43, 50]], 2);
  twig([[12, 64], [16, 52], [24, 46], [27, 36]], 1.1);
  twig([[23, 63.5], [34, 70], [42, 68], [50, 72]], 0.9);
  for (const [x, y] of [[6, 67], [15, 58], [18, 50], [24, 44.5], [27, 36], [22, 62], [31, 60], [37, 55], [43, 50], [34, 68.5], [42, 69], [50, 72], [28.5, 65.5], [12.5, 62.5], [20, 47]]) blossom(g, x + (r() - 0.5) * 1.4, y + (r() - 0.5) * 1.4, 1.5 + r() * 0.7, r() * 6);
}

/** People with torches all the way up a mountain by the given turns, their light on the grass beside them, and the great fire on its top. */
function torches(g, edge, way) {
  const r = rng(63);
  const [px1, py1] = way[way.length - 1];
  const legs = way.slice(1).map((b, i) => ({ a: way[i], b, long: Math.hypot(b[0] - way[i][0], b[1] - way[i][1]) }));
  /** How far a place is from the nearest torch, and how near to us that torch is: 1 at the foot, 0 on the top. */
  const reach = (x, y) => legs.reduce((best, { a, b, long }) => {
    const t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (long * long)));
    const cy = a[1] + (b[1] - a[1]) * t;
    const far = Math.hypot(x - a[0] - (b[0] - a[0]) * t, (y - cy) * 1.25);
    return far < best[0] ? [far, (cy - py1) / (way[0][1] - py1)] : best;
  }, [99, 0]);
  const night = g.createRadialGradient(px1, py1 - 4, 0, px1, py1 - 4, 34);
  night.addColorStop(0, 'rgba(240, 150, 84, 0.5)');
  night.addColorStop(0.4, 'rgba(206, 122, 88, 0.2)');
  night.addColorStop(1, 'rgba(160, 100, 90, 0)');
  g.fillStyle = night;
  g.fillRect(0, 0, W, H);
  // the sky takes the great fire's light in soft strokes, as it takes its cloud
  g.save();
  g.filter = `blur(${1.4 * px(g)}px)`;
  for (let i = 0; i < 90; i++) {
    const [a, d] = [r() * 6.283, 4 + r() * 20];
    dab(g, px1 + Math.cos(a) * d * 1.3, py1 - 4 + Math.sin(a) * d * 0.8, 5 + r() * 7, 1 + r() * 1.4, (r() - 0.5) * 0.3, r() < 0.5 ? '#f0a068' : '#c97a5c', 0.2 * (1 - d / 26));
  }
  g.restore();
  g.save();
  g.beginPath();
  g.moveTo(-2, H);
  for (let x = -2; x <= W + 2; x += 0.6) g.lineTo(x, edge(x));
  g.lineTo(W + 2, H);
  g.closePath();
  g.clip();
  // the slope's own strokes, lit: warm at the torches' feet and green again a few steps off
  for (let i = 0; i < 9000; i++) {
    const [x, y] = [30 + r() * 125, py1 + r() * (106 - py1)];
    const [far, near] = reach(x, y);
    const lit = Math.max(Math.exp(-far / (1.7 + near * 2.4)), 0.95 * Math.exp(-Math.hypot(x - px1, (y - py1) * 0.9) / 8));
    if (lit < 0.05 || r() > 0.25 + lit) continue;
    g.globalCompositeOperation = r() < 0.72 ? 'overlay' : 'source-over';
    const deep = g.globalCompositeOperation === 'overlay';
    dab(g, x, y, 2.4 + near * 1.8, 0.95 + near * 0.7, 1.05 + (r() - 0.5) * 1.1, deep ? mix('#ff7a34', '#ffab66', r()) : mix('#8a5a34', '#c98247', lit), deep ? 0.1 + lit * 0.2 : lit * 0.26);
  }
  g.restore();
  // from the top down, so that the nearer torches stand before those behind them
  for (const { a, b, long } of legs.reverse()) {
    for (let d = long; d > 0; ) {
      const t = d / long;
      const [x, y] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const near = (y - py1) / (way[0][1] - py1);
      const k = 0.62 + near * 1.05;
      const [tx, ty] = [x + (r() - 0.5) * k, y + (r() - 0.5) * k * 1.1];
      if (Math.hypot(x - px1, y - py1) > 3) {
        soft(g, tx, ty - k * 0.8, k * 1.4, k * 1.3, '#ff9440', 0.45, k * 0.6);
        flames(g, r, tx, ty, k * (1.9 + r() * 1.1), k * (0.72 + r() * 0.2), 4);
      }
      d -= k * (1.7 + r() * 1.3);
    }
  }
  // the great fire, on logs laid across the very top
  const log = (x, y, a, long, w, colour) => dab(g, px1 + x, py1 + y, long, w, a, colour);
  for (const [x, a] of [[-1.7, -0.5], [1.7, 0.5], [0, 0.04]]) log(x, 0.5, a, 4.4, 1, '#2a1a16');
  flames(g, r, px1 - 1.9, py1 + 0.7, 6.4, 1.5, 9);
  flames(g, r, px1 + 2, py1 + 0.7, 5.6, 1.4, 9);
  flames(g, r, px1, py1 + 0.7, 10.6, 2.5, 26);
  for (const [x, a] of [[-1.9, -0.42], [2, 0.44], [0.2, -0.06]]) log(x, 1, a, 3.8, 0.75, '#5a3322');
}

/** An almond flower: five pale petals round a rosy heart. */
function blossom(g, x, y, s, turn) {
  for (let i = 0; i < 5; i++) {
    const a = turn + (i / 5) * Math.PI * 2;
    dab(g, x + Math.cos(a) * s * 0.72, y + Math.sin(a) * s * 0.72, s * 1.35, s * 1.05, a, i % 2 ? '#f6dfe3' : '#fdeef0', 0.98);
  }
  dab(g, x, y, s * 0.75, s * 0.75, 0, '#d98296', 0.8);
  for (let i = 0; i < 5; i++) dab(g, x + Math.cos(turn + i * 1.3) * s * 0.42, y + Math.sin(turn + i * 1.3) * s * 0.42, 0.24, 0.24, 0, '#f2c14e');
}

/** The storks are back on last year's nest, high on an old stone tower. */
function storks(g) {
  sky(g, [[0, '#5aa6d3'], [0.6, '#bfe0ea'], [1, '#f3efdc']], 81);
  cumulus(g, [[34, 36, 12], [50, 31, 15], [68, 37, 12], [20, 40, 8]], 11, 47);
  cumulus(g, [[158, 62, 8], [170, 58, 10], [182, 62, 9]], 15, 69);
  mountains(g, 203, { y: 88, high: 24, wide: 54, base: '#7fa3b4', shade: '#6891a8', light: '#b4cdc8', snow: 9, snowShade: '#9cb8cf', snowLight: '#ffffff', haze: '#d9e4c8', hazeAlpha: 0.7, to: 104 });
  land(g, 207, [101, 98, 97, 99, 102, 101, 98, 96], { base: '#93b45f', light: '#c4d886', shade: '#5f8a48', strokes: 1000 });
  const r = rng(31);
  // orchards in blossom below
  for (let i = 0; i < 26; i++) {
    const [x, y, k] = [r() * W, 101 + r() * 13, 2.2 + r() * 2];
    soft(g, x + k * 0.6, y + k * 0.5, k * 1.3, k * 0.4, '#4a6e3a', 0.5, 0.5);
    line(g, [[x, y + k * 0.5], [x, y - k * 0.6]], 0.6, '#7a6456');
    for (let j = 0; j < 30; j++) dab(g, x + (r() - 0.5) * k * 2.1, y - k * 0.9 + (r() - 0.5) * k * 1.5, k * 0.5, k * 0.36, r() * 3, j < 10 ? '#d9b3bb' : j < 22 ? '#f6e0e4' : '#fff8f7', 0.95);
  }
  land(g, 211, [118, 116, 114, 114, 116, 118, 117, 115], { base: '#789f4c', light: '#a9c66c', shade: '#476f38', strokes: 500 });
  // the tower
  const tower = P('M 78 124 L 81 74 L 121 74 L 124 124 Z');
  stones(g, tower, [77, 73, 125, 124], 17, { row: 6, colours: ['#d3bf98', '#a99170', '#6b573f'], shade: '#5a3f2c', shadeAlpha: 0.55 });
  form(g, P('M 77.5 68 L 124.5 68 L 122.5 75 L 79.5 75 Z'), [77, 68, 125, 75], { base: '#cdb68c', light: '#f3e2bd', lightAt: [0.2, 0.2], shade: '#80664a' });
  // the nest: years of sticks laid across each other
  soft(g, 101, 67, 27, 3.6, '#3a2a1c', 0.5, 1.2);
  form(g, outline([[74, 60], [78, 67.5], [90, 70], [112, 70], [124, 67.5], [128.5, 60], [115, 57], [88, 57]]).path, [74, 57, 128, 70], { base: '#6f543a', light: '#a08258', lightAt: [0.3, 0.2], shade: '#3b2a1c' });
  const stick = (n, y0, y1) => {
    for (let i = 0; i < n; i++) {
      const [x, y, a, l] = [76 + r() * 50, y0 + r() * (y1 - y0), (r() - 0.5) * 0.9, 9 + r() * 13];
      const [dx, dy] = [Math.cos(a) * l * 0.5, Math.sin(a) * l * 0.5];
      taper(g, [[x - dx, y - dy], [x - dx * 0.3, y - dy * 0.3 - 0.6], [x + dx * 0.4, y + dy * 0.4 + 0.5], [x + dx, y + dy]], [0.5, 0.95, 0.3], ['#8f7148', '#6a4f33', '#b8996a', '#4d3825'][i % 4]);
    }
  };
  stick(90, 59, 69);
  stand(g, storkBird, 117, 60.5, 2.6, true);
  stand(g, storkBird, 84, 61, 2.95);
  stick(46, 60.5, 66);
}

/* ------------------------------------------------------------------------------------------------ April */

/** Wild rhubarb pushing up through a stony slope. */
function rhubarb(g) {
  sky(g, [[0, '#66b0d8'], [0.6, '#c8e3ea'], [1, '#f4f0de']], 91);
  cumulus(g, [[146, 23, 9], [158, 20, 11], [171, 25, 8]], 21, 31);
  mountains(g, 223, { y: 66, high: 40, wide: 50, base: '#82a0b8', shade: '#6d90ac', light: '#b3c9d2', snow: 25, snowShade: '#93b0cf', snowLight: '#ffffff', haze: '#dbe5d2', hazeAlpha: 0.65, to: 88 });
  land(g, 227, [58, 66, 74, 80, 84, 86, 84, 80], { base: '#9fb66d', light: '#cbd996', shade: '#6c8c4f', strokes: 1100 });
  land(g, 229, [78, 84, 91, 97, 101, 104, 105, 104], { base: '#a5ad72', light: '#d2d4a0', shade: '#6f7f4c', strokes: 1300 });
  const r = rng(41);
  const rockAt = (x, y, w, h, seed) => {
    const q = rng(seed);
    const o = outline(Array.from({ length: 8 }, (_, i) => [x + Math.cos((i / 8) * 6.283) * w * (0.86 + q() * 0.25), y + Math.sin((i / 8) * 6.283) * h * (0.82 + q() * 0.25)]));
    soft(g, x + w * 0.35, y + h * 0.75, w * 1.1, h * 0.4, '#4c5638', 0.5, 0.8);
    form(g, o.path, [x - w, y - h, x + w, y + h], { base: '#b3aa98', light: '#efe8d8', lightAt: [0.3, 0.15], lightSize: 0.6, shade: '#6f675a', shadeFrom: [0.35, 0.3], shadeTo: [0.7, 1.05] });
    g.save();
    g.clip(o.path);
    for (let i = 0; i < 10; i++) dab(g, x + (q() - 0.5) * w * 1.7, y + (q() - 0.5) * h * 1.6, w * 0.4, h * 0.13, 0.3, q() < 0.5 ? '#ffffff' : '#7d7465', 0.22);
    dab(g, x + w * 0.4, y - h * 0.3, w * 0.34, h * 0.26, 0.2, '#93a35c', 0.5);
    g.restore();
  };
  for (let i = 0; i < 26; i++) rockAt(r() * W, 84 + r() * 22, 1.6 + r() * 2.6, 1 + r() * 1.4, 400 + i);
  for (const [x, y, w, h, s] of [[21, 107, 13, 8, 1], [161, 112, 17, 9, 2], [140, 116, 8, 5, 3], [44, 117, 9, 5.5, 4]]) rockAt(x, y, w, h, 430 + s);
  rhubarbPlant(g, 142, 100, 0.42, 5);
  rhubarbPlant(g, 94, 117, 1.16, 6);
  for (let i = 0; i < 150; i++) {
    const [x, h] = [r() * W, 3 + r() * 6];
    taper(g, [[x, 122], [x, 122 - h * 0.5], [x + 0.6, 122 - h * 0.8], [x + (r() - 0.5) * 4, 122 - h]], [0.7, 0.6, 0.08], ['#7f9a4c', '#a9ba68', '#5f7d40'][i % 3], 0.9);
  }
}

/** A wild rhubarb plant about its foot: broad crinkled leaves on thick rosy stalks, the youngest still folded. */
export function rhubarbPlant(g, x, y, s, seed) {
  const r = rng(seed);
  soft(g, x + 6 * s, y, 34 * s, 5 * s, '#4c5638', 0.5, 2 * s);
  const leaf = (ang, reach, size, back) => {
    const [tx, ty] = [x + Math.cos(ang) * reach * s, y + Math.sin(ang) * reach * s * 0.86];
    const mid = [x + Math.cos(ang) * reach * 0.42 * s + (Math.cos(ang) > 0 ? -2 : 2) * s, y + Math.sin(ang) * reach * 0.62 * s];
    taper(g, [[x + Math.cos(ang) * 2.4 * s, y], mid, mid, [tx, ty]], [5.6 * s, 4.8 * s, 3 * s], back ? '#a5545a' : '#c9636a');
    taper(g, [[x + Math.cos(ang) * 2.4 * s - 1.1 * s, y - 0.5 * s], [mid[0] - 1.1 * s, mid[1]], [mid[0] - 1.1 * s, mid[1]], [tx - 0.6 * s, ty]], [1.6 * s, 1.5 * s, 0.8 * s], '#f0b3a6', 0.8);
    // the leaf, a round crinkled shield hung from the stalk's end
    const turn = Math.cos(ang) * 0.55;
    const n = 26;
    const pts = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const k = size * s * (0.92 + Math.sin(a * 6 + seed) * 0.06 + (r() - 0.5) * 0.12) * (a > 1.1 && a < 2.04 ? 0.78 : 1);
      const [lx, ly] = [Math.cos(a) * k * 1.12, Math.sin(a) * k * 0.72 - size * s * 0.42];
      return [tx + lx * Math.cos(turn) - ly * Math.sin(turn), ty + lx * Math.sin(turn) + ly * Math.cos(turn)];
    });
    const o = outline(pts);
    const [x0, y0, x1, y1] = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    form(g, o.path, [x0, y0, x1, y1], { base: back ? '#5d8a44' : '#74a34c', light: back ? '#93b866' : '#bcd983', lightAt: [0.28, 0.2], shade: '#2f5a33', shadeFrom: [0.35, 0.3], shadeTo: [0.85, 1.05], edge: '#3b6936', edgeWidth: 0.7 * s, edgeSoft: 0.4 * s });
    g.save();
    g.clip(o.path);
    // crinkles between the veins, then the veins fanning from the stalk
    for (let i = 0; i < 90; i++) {
      const [cx, cy] = [x0 + r() * (x1 - x0), y0 + r() * (y1 - y0)];
      dab(g, cx, cy, size * s * 0.26, size * s * 0.12, r() * 3, r() < 0.5 ? '#d2e79c' : '#2f5c34', 0.2);
    }
    for (let i = 0; i < 7; i++) {
      const a = turn - Math.PI / 2 + (i - 3) * 0.42;
      const l = size * s * (1.35 - Math.abs(i - 3) * 0.1);
      taper(g, [[tx, ty], [tx + Math.cos(a) * l * 0.4, ty + Math.sin(a) * l * 0.34], [tx + Math.cos(a) * l * 0.7, ty + Math.sin(a) * l * 0.6], [tx + Math.cos(a) * l, ty + Math.sin(a) * l * 0.86]], [1.1 * s, 0.7 * s, 0.15 * s], '#e3c2a0', 0.75);
    }
    g.restore();
  };
  leaf(-2.45, 32, 15, true);
  leaf(-0.72, 33, 15, true);
  leaf(-1.62, 38, 16, true);
  leaf(-2.95, 31, 14.5, false);
  leaf(-0.2, 31, 15, false);
  leaf(-2.02, 27, 15.5, false);
  leaf(-1.1, 26, 14.5, false);
}

/** The Delal bridge at Zaxo, its great arch over the Xabûr in spring. */
function bridge(g) {
  sky(g, [[0, '#5fabd6'], [0.6, '#c5e2ea'], [1, '#f4efdc']], 101);
  cumulus(g, [[24, 24, 10], [38, 19, 13], [54, 25, 10]], 31, 33);
  mountains(g, 241, { y: 58, high: 28, wide: 56, base: '#86a6b6', shade: '#7094aa', light: '#b8cfcb', snow: 9, snowShade: '#9fbad2', snowLight: '#ffffff', haze: '#dde6cd', hazeAlpha: 0.7, to: 78 });
  land(g, 243, [68, 65, 64, 66, 68, 67, 64, 62], { base: '#96b566', light: '#c8db92', shade: '#64904c', strokes: 700 });
  const r = rng(51);
  for (let i = 0; i < 34; i++) {
    const [x, y, k] = [i < 17 ? r() * 60 : 120 + r() * 62, 70 + r() * 5, 2.6 + r() * 2.4];
    for (let j = 0; j < 16; j++) soft(g, x + (r() - 0.5) * k * 1.9, y - k * 0.8 + (r() - 0.5) * k * 1.9, k * 0.5, k * 0.42, j < 6 ? '#3f6f3c' : j < 12 ? '#6c9a4c' : '#a5c76c', 0.95, 0.3);
  }
  // the river, with the arch lying in it upside down
  const river = P('M -4 78 L 184 78 L 184 124 L -4 124 Z');
  water(g, river, [-4, 78, 184, 124], 61, { base: '#5aa7ae', light: '#c4e6de', shade: '#22677c', deep: '#1f6277' });
  g.save();
  g.globalAlpha = 0.3;
  g.filter = `blur(${1 * px(g)}px)`;
  g.fillStyle = '#7d6b4c';
  g.fill(P('M -4 80 L 40 80 C 56 80 60 108 92 116 C 126 108 130 80 142 80 L 184 80 L 184 88 C 150 90 136 122 92 128 C 52 122 40 92 -4 88 Z'));
  g.restore();
  // the bridge: a high arch, a lower one each side, and the road rising to the middle and falling
  const road = 'M -6 65 C 20 60 40 54 60 42 C 74 32.5 83 26.6 92 26 C 101 26.6 111 32.5 126 42 C 146 54 164 60 188 62';
  const arches = 'L 188 90 L 168 90 L 168 84 C 168 74 161 70 155 70 C 149 70 144 74 144 84 L 144 91 L 126 92 C 126 64 112 44.5 92 41 C 72 44.5 58 64 58 92 L 40 91 L 40 82 C 40 73 35 69 29 69 C 23 69 18 73 18 82 L 18 90 L -6 90 Z';
  const body = P(`${road} ${arches}`);
  // the under side of the great arch, seen from a little to the left
  form(g, P('M 58 92 C 58 64 72 44.5 92 41 C 112 44.5 126 64 126 92 L 120 90 C 119 66 108 50 91 46.5 C 76 50 65 66 64 90 Z'), [58, 41, 126, 92], { base: '#6d5a42', shade: '#3d3023', light: '#9a8260', lightAt: [0.8, 0.4] });
  for (const cx of [29, 156]) form(g, P(`M ${cx - 12} 91 L ${cx - 12} 82 C ${cx - 12} 73 ${cx - 6} 69 ${cx} 69 C ${cx + 6} 69 ${cx + 12} 73 ${cx + 12} 82 L ${cx + 12} 91 L ${cx + 8} 90 L ${cx + 8} 82 C ${cx + 8} 76 ${cx + 4} 73 ${cx - 1} 73 C ${cx - 6} 73 ${cx - 8} 76 ${cx - 8} 82 L ${cx - 8} 90 Z`), [cx - 12, 69, cx + 12, 91], { base: '#6d5a42', shade: '#3d3023' });
  stones(g, body, [-6, 26, 188, 92], 23, { row: 4.2, colours: ['#e2cb9d', '#b59a6e', '#7a6243'], shade: '#6b4c30', shadeAlpha: 0.5 });
  // the ring of cut stones round the great arch, and the low wall along the road
  const half = (t) => {
    const u = 1 - t;
    const at = (k) => u * u * u * [58, 92][k] + 3 * u * u * t * [58, 64][k] + 3 * u * t * t * [72, 44.5][k] + t * t * t * [92, 41][k];
    return [at(0), at(1)];
  };
  const curve = Array.from({ length: 200 }, (_, i) => (i < 100 ? half(i / 100) : [184 - half((199 - i) / 99)[0], half((199 - i) / 99)[1]]));
  const run = [0];
  for (let i = 1; i < 200; i++) run.push(run[i - 1] + Math.hypot(curve[i][0] - curve[i - 1][0], curve[i][1] - curve[i - 1][1]));
  const along = (d) => curve[Math.max(0, run.findIndex((x) => x >= d))];
  const count = 33;
  for (let i = 0; i < count; i++) {
    const [p, q] = [along((run[199] * i) / count), along(Math.min(run[199] - 0.01, (run[199] * (i + 0.94)) / count))];
    const n = Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.PI / 2;
    const [ox, oy] = [Math.cos(n) * 4.6, Math.sin(n) * 4.6];
    form(g, P(`M ${p[0]} ${p[1]} L ${q[0]} ${q[1]} L ${q[0] + ox} ${q[1] + oy} L ${p[0] + ox} ${p[1] + oy} Z`), [Math.min(p[0], p[0] + ox) - 1, Math.min(p[1], p[1] + oy) - 1, Math.max(q[0], q[0] + ox) + 1, Math.max(q[1], q[1] + oy) + 1], { base: i % 2 ? '#ecd9ae' : '#dcc598', light: '#fff4d6', lightAt: [0.3, 0.2], shade: '#a5895c', shadeAlpha: 0.7 });
  }
  g.save();
  g.lineWidth = 3.4;
  g.strokeStyle = '#b89c70';
  g.stroke(P(road));
  g.translate(0, -0.7);
  g.lineWidth = 2;
  g.strokeStyle = '#f3e2ba';
  g.stroke(P(road));
  g.restore();
  // banks and rocks close by, poppies on them
  land(g, 251, [104, 109, 118, 126, 130, 130, 126, 116], { base: '#7ea450', light: '#b6cf78', shade: '#456f38', strokes: 700 });
  for (const [x, y, s] of [[8, 106, 2.6], [18, 112, 3], [4, 115, 2.8], [30, 118, 3.1], [176, 118, 2.7]]) poppy(g, x, y, s, r);
}

/** A poppy seen from the side, its red cup dark at the heart. */
function poppy(g, x, y, s, r) {
  taper(g, [[x, y + 20], [x - 0.6, y + 12], [x + 0.8, y + 6], [x, y]], [0.5, 0.42, 0.34], '#6f8a3c');
  for (const [dx, dy, a, c] of [[-0.55, -0.1, -0.7, '#c42f24'], [0.6, -0.1, 0.7, '#d23a2a'], [0, -0.35, 0, '#e5523a']]) dab(g, x + dx * s, y + dy * s - s * 0.35, s * 1.25, s * 1.3, a + (r() - 0.5) * 0.2, c, 0.97);
  dab(g, x, y - s * 0.02, s * 0.6, s * 0.5, 0, '#2c1518', 0.85);
  dab(g, x - s * 0.35, y - s * 0.8, s * 0.5, s * 0.22, -0.5, '#f38a6c', 0.7);
}

/* ------------------------------------------------------------------------------------------------ May */

/** A swallow at its nest of mud under the beams of a roof, the young calling. */
function swallow(g) {
  // the wall, the shade under the roof falling over it
  const wall = P('M -4 -4 L 184 -4 L 184 124 L -4 124 Z');
  stones(g, wall, [-4, 0, 184, 124], 33, { row: 9.6, colours: ['#e0c99f', '#bfa67c', '#8a7252'], shade: '#8a6540', shadeAlpha: 0.35 });
  // the open country beside the house
  g.save();
  g.clip(P('M 122 -4 L 184 -4 L 184 124 L 126 124 Z'));
  sky(g, [[0, '#5fb0da'], [0.7, '#cfe7ea'], [1, '#f4f0dc']], 111);
  mountains(g, 261, { y: 82, high: 26, wide: 30, base: '#86a8b8', shade: '#7096ac', light: '#b9d0ca', snow: 8, snowShade: '#a0bbd2', snowLight: '#ffffff', haze: '#dfe8cd', hazeAlpha: 0.7, to: 98 });
  land(g, 263, [94, 92, 92, 93, 95, 93, 90, 88], { base: '#8db45a', light: '#c3d987', shade: '#578446', strokes: 900 });
  const r0 = rng(3);
  for (const [x, y, s] of [[136, 106, 2.4], [148, 101, 2], [158, 110, 2.7], [170, 104, 2.3], [178, 113, 2.6], [144, 115, 2.7]]) poppy(g, x, y, s, r0);
  g.restore();
  form(g, P('M 118 -4 L 126 -4 L 128 124 L 121 124 Z'), [118, 0, 128, 124], { base: '#a98f66', shade: '#5f4a30', light: '#e8d3a8', lightAt: [0, 0.3] });
  // the roof: its boards and the beam ends under them
  form(g, P('M -4 -4 L 150 -4 L 148 12 L -4 14 Z'), [-4, -4, 150, 14], { base: '#7f5a37', light: '#b0854f', lightAt: [0.8, 0.5], shade: '#4a3220' });
  for (let i = 0; i < 38; i++) line(g, [[-4 + i * 4, -2], [-3 + i * 4, 12]], 0.4, i % 2 ? '#5b3e25' : '#9a7147', 0.5);
  for (const x of [2, 37, 72, 107]) {
    form(g, P(`M ${x} 9 L ${x + 15} 9 L ${x + 15} 24 L ${x} 25 Z`), [x, 9, x + 15, 25], { base: '#97693d', light: '#cf9d63', lightAt: [0.25, 0.25], shade: '#543820' });
    for (const k of [6.2, 4.4, 2.6, 1]) {
      g.beginPath();
      g.ellipse(x + 7.5, 17, k, k * 0.98, 0, 0, Math.PI * 2);
      g.strokeStyle = '#5f4025';
      g.lineWidth = 0.4;
      g.globalAlpha = 0.65;
      g.stroke();
      g.globalAlpha = 1;
    }
  }
  const shade = g.createLinearGradient(0, 12, 0, 56);
  shade.addColorStop(0, 'rgba(52, 33, 26, 0.55)');
  shade.addColorStop(1, 'rgba(52, 33, 26, 0)');
  g.fillStyle = shade;
  g.fillRect(-4, 12, 125, 44);
  swallowNest(g, 62, 25);
  flyingSwallow(g, 112, 56, 2.55);
}

function swallowNest(g, x, y) {
  const r = rng(61);
  soft(g, x + 5, y + 16, 21, 15, '#2c1c14', 0.4, 2.6);
  // the young first, their heads over the rim, then the cup of mud pellets
  for (const [dx, dy, turn] of [[-9, -1, -0.25], [0.4, -3.2, 0.05], [9.4, -1.2, 0.3]]) {
    g.save();
    g.translate(x + dx, y + 6 + dy);
    g.rotate(turn);
    dab(g, 0, 1.6, 8.4, 8.6, 0, '#3f4a5c');
    dab(g, -0.6, 0.6, 6.4, 6, 0, '#5b6a80');
    dab(g, 0, 4.4, 6.4, 3.4, 0, '#a9553a');
    // the wide yellow-edged gape
    form(g, P('M -3.7 -0.6 C -2.6 -5.4 2.6 -5.4 3.7 -0.6 C 2.4 2.5 -2.4 2.5 -3.7 -0.6 Z'), [-3.7, -5, 3.7, 2.4], { base: '#f3c14b', light: '#ffe695', lightAt: [0.3, 0.2] });
    form(g, P('M -2.7 -0.8 C -1.9 -4.1 1.9 -4.1 2.7 -0.8 C 1.6 1.2 -1.6 1.2 -2.7 -0.8 Z'), [-2.7, -4, 2.7, 1.2], { base: '#e2603f', shade: '#a52f22', light: '#f79a74' });
    g.restore();
  }
  const cup = outline([[x - 17, y + 8], [x - 16, y + 17], [x - 10, y + 25], [x, y + 28.5], [x + 10, y + 25], [x + 16.5, y + 17], [x + 17.5, y + 8], [x + 8, y + 10.6], [x - 8, y + 10.6]]);
  form(g, cup.path, [x - 17, y + 7, x + 17.5, y + 28.5], { base: '#a37b54', light: '#d9b388', lightAt: [0.28, 0.2], shade: '#5a3d27', shadeFrom: [0.35, 0.2], shadeTo: [0.9, 1.05] });
  g.save();
  g.clip(cup.path);
  for (let row = 0; row < 9; row++) for (let i = 0; i < 13; i++) {
    const [px0, py0] = [x - 18 + i * 3 + (row % 2) * 1.5 + (r() - 0.5), y + 9 + row * 2.4 + (r() - 0.5) * 0.8];
    dab(g, px0 + 0.3, py0 + 0.5, 3, 2.2, 0, '#5a3d27', 0.5);
    dab(g, px0, py0, 2.7, 1.9, (r() - 0.5) * 0.6, mix('#b98f64', '#8d6845', r()), 0.9);
    dab(g, px0 - 0.4, py0 - 0.4, 1.3, 0.7, 0, '#e8c9a0', 0.45);
  }
  g.restore();
  for (let i = 0; i < 16; i++) line(g, [[x - 15 + r() * 30, y + 9 + r() * 3], [x - 17 + r() * 34, y + 6 + r() * 6]], 0.35, '#e6cf9c', 0.9);
}

/** A barn swallow on the wing, coming in to the nest: long bent wings, streamers behind, a rust throat. */
function flyingSwallow(g, x, y, k) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.rotate(0.36);
  const BLUE = { base: '#2c4468', light: '#6f93bf', lightAt: [0.3, 0.2], shade: '#121f38' };
  // the far wing, up behind
  form(g, P('M 0.6 -1.4 C 1.8 -5.2 5.6 -9.4 11.4 -11.6 C 9.6 -7.6 6.6 -3.4 3.6 -0.8 Z'), [0.6, -11.6, 11.4, -0.8], { ...BLUE, base: '#3b557b' });
  // tail streamers, body, belly
  taper(g, [[5.2, 0.4], [8, 0.2], [11.4, 0.6], [15.6, 2.4]], [1.5, 0.8, 0.12], '#1c2d4a');
  taper(g, [[5.2, 0.8], [8, 1.4], [11, 2.8], [14, 5.2]], [1.4, 0.8, 0.12], '#24395c');
  dab(g, 7.6, 0.95, 1.1, 0.44, 0.2, '#f4ead8', 0.95);
  const body = outline([[-5.6, -0.5], [-4.2, -1.9], [-1.8, -2.2], [1.6, -1.6], [5.4, -0.2], [6.6, 0.7], [4.4, 1.5], [0.8, 2.1], [-2.6, 1.9], [-4.8, 0.9]]);
  form(g, body.path, [-5.6, -2.2, 6.6, 2.1], BLUE);
  g.save();
  g.clip(body.path);
  blush(g, 0.6, 2.1, 4.6, 1.2, '#f7e7cf', 1, 0.24);
  blush(g, -4.3, 0.95, 1.5, 0.95, '#b4502f', 1, 0.16);
  blush(g, -5.1, -0.5, 0.7, 0.5, '#b4502f', 1, 0.12);
  taper(g, [[-3.4, 1.9], [-2.7, 1.3], [-2.2, 0.6], [-2.1, -0.1]], [0.7, 0.9, 0.2], '#1c2d4a');
  g.restore();
  form(g, P('M -5.4 -0.6 L -6.9 0.0 L -5.3 0.34 Z'), [-6.9, -0.6, -5.3, 0.4], { base: '#23262e' });
  eye(g, -4.5, -0.75, 0.32);
  // the near wing, down and forward over the body
  const wing = P('M -2.2 -1.2 C -1.8 2.8 1.6 8.6 7.6 12.8 C 7.2 8.4 5.4 3.6 2.6 -0.4 C 1.2 -1.8 -1.2 -2.2 -2.2 -1.2 Z');
  form(g, wing, [-2.2, -2, 7.6, 12.8], { ...BLUE, lightAt: [0.15, 0.1], lightSize: 0.7 });
  g.save();
  g.clip(wing);
  for (let i = 0; i < 7; i++) taper(g, [[-0.6 + i * 0.4, -0.4 + i * 0.5], [0.8 + i * 0.5, 3 + i * 0.7], [2.6 + i * 0.6, 6.4 + i * 0.6], [4.6 + i * 0.5, 9.6 + i * 0.5]], [0.08, 0.16, 0.05], '#0f1a2e', 0.65);
  taper(g, [[-1.8, -0.8], [-1.0, 2.8], [2, 7.6], [6.4, 11.6]], [0.3, 0.42, 0.1], '#8db0d6', 0.5);
  g.restore();
  g.restore();
}

/** The fish of Lake Wan leaping up a little fall on their way to lay their eggs. */
function fish(g) {
  sky(g, [[0, '#5aa8d4'], [0.55, '#c3e2ea'], [1, '#f3efdc']], 121);
  cumulus(g, [[38, 21, 9], [51, 17, 12], [66, 22, 9]], 41, 30);
  // the river comes down a green valley from the snow
  mountains(g, 273, { y: 58, high: 16, wide: 44, peak: [104, 66, 26, 1.3], base: '#87a6bd', shade: '#7395b1', light: '#b9cfd9', snow: 20, snowShade: '#97b3d1', snowLight: '#ffffff', haze: '#d9e6d3', hazeAlpha: 0.7, to: 74 });
  land(g, 275, [64, 62, 63, 65, 64, 61, 60, 62], { base: '#a5c06d', light: '#d3e09c', shade: '#6f9853', strokes: 500 });
  land(g, 277, [74, 72, 69, 68, 68, 70, 73, 75], { base: '#92b45b', light: '#c6da88', shade: '#5c8947', strokes: 900 });
  const far = outline([[92, 61.5], [98, 61.5], [103, 64], [96, 66], [94, 68], [104, 70], [116, 73], [78, 73], [84, 69], [86, 66], [95, 64]]);
  form(g, far.path, [78, 61, 116, 73], { base: '#6fb6c6', light: '#e8f6f3', lightAt: [0.5, 0.1], shade: '#3f8ca6' });
  // the stream coming down between stones, a fall, and white water under it
  const upper = P('M 74 66 C 92 68 96 70 112 71 C 124 76 128 78 132 84 L 48 84 C 52 78 58 72 74 66 Z');
  water(g, upper, [48, 66, 132, 84], 73, { base: '#4ea2b8', light: '#d4eeec', shade: '#2b7a97', ripples: 90 });
  const fall = P('M 46 83 C 74 81 106 81 134 83 C 137 90 139 96 141 103 L 38 103 C 40 96 43 90 46 83 Z');
  form(g, fall, [38, 82, 141, 103], { base: '#86c3cf', light: '#f2fbfa', lightAt: [0.35, 0.1], shade: '#3d8ca6', shadeFrom: [0.4, 0.2], shadeTo: [0.6, 1.1] });
  const r = rng(81);
  g.save();
  g.clip(fall);
  for (let i = 0; i < 230; i++) {
    const x = 40 + r() * 100;
    const y = 81 + r() * 18;
    taper(g, [[x, y], [x, y + 3], [x + (x - 90) * 0.02, y + 6], [x + (x - 90) * 0.05, y + 7 + r() * 8]], [0.3, 0.7, 0.1], r() < 0.68 ? '#ffffff' : '#3a89a6', 0.42);
  }
  g.restore();
  const pool = P('M -4 104 C 30 100 60 102 90 101 C 124 101 150 101 184 105 L 184 124 L -4 124 Z');
  water(g, pool, [-4, 100, 184, 124], 75, { base: '#3f98b0', light: '#c4e8e8', shade: '#1b6484', ripples: 200 });
  for (let i = 0; i < 120; i++) {
    const [x, y] = [34 + r() * 112, 99 + r() ** 1.6 * 11];
    soft(g, x, y, 1.6 + r() * 3.4, 0.9 + r() * 1.5, '#ffffff', 0.5 + r() * 0.4, 0.4);
  }
  const boulder = (x, y, w, h, seed) => {
    const q = rng(seed);
    const o = outline(Array.from({ length: 9 }, (_, i) => [x + Math.cos((i / 9) * 6.283) * w * (0.88 + q() * 0.22), y + Math.sin((i / 9) * 6.283) * h * (0.85 + q() * 0.2)]));
    form(g, o.path, [x - w, y - h, x + w, y + h], { base: '#8d9187', light: '#e2e2d3', lightAt: [0.3, 0.12], lightSize: 0.55, shade: '#474d4c', shadeFrom: [0.35, 0.25], shadeTo: [0.7, 1.05] });
    g.save();
    g.clip(o.path);
    for (let i = 0; i < 12; i++) dab(g, x + (q() - 0.5) * w * 1.8, y + (q() - 0.5) * h * 1.6, w * 0.4, h * 0.12, 0.25, q() < 0.5 ? '#ffffff' : '#596059', 0.2);
    dab(g, x - w * 0.1, y - h * 0.72, w * 0.8, h * 0.3, 0, '#8fa65a', 0.55);
    g.restore();
  };
  for (const [x, y, w, h, s] of [[30, 91, 17, 14, 1], [150, 92, 18, 14, 2], [12, 103, 15, 11, 3], [171, 104, 16, 12, 4], [64, 82, 7, 4.5, 5], [118, 82, 6.5, 4, 6]]) boulder(x, y, w, h, 500 + s);
  // the fish, two in the air and one leaving the white water
  silverFish(g, 72, 77, 1.5, -0.95);
  silverFish(g, 101, 66, 1.75, -0.62);
  silverFish(g, 120, 88, 1.35, -1.15);
  for (let i = 0; i < 44; i++) {
    const [x, y] = [58 + r() * 72, 60 + r() * 36];
    dab(g, x, y, 0.7 + r() * 0.7, 0.6 + r() * 0.4, r() * 3, '#ffffff', 0.85);
  }
}

/** A slim silver fish, dark along the back, curved as it leaps. */
function silverFish(g, x, y, k, a) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.rotate(a);
  const tail = P('M -8 0.8 C -10 -0.6 -12.4 -2.2 -13.6 -1.6 C -12.6 0 -12.4 1.8 -12.9 4 C -11.2 3.6 -9.4 2.4 -8 1.8 Z');
  form(g, tail, [-13.6, -2, -8, 4], { base: '#7f98a5', light: '#cddbe0', shade: '#4a6070' });
  const body = outline([[10.4, 1.9], [8.2, -0.6], [4, -2.3], [-1.6, -2.4], [-6, -1], [-8.8, 0.6], [-8.6, 1.9], [-4.6, 3], [0.6, 3.5], [5.6, 3.6], [9, 3]]);
  form(g, body.path, [-8.8, -2.4, 10.4, 3.6], { base: '#c3d3da', light: '#ffffff', lightAt: [0.5, 0.62], lightSize: 0.42, shade: '#7e95a1', shadeFrom: [0.5, 0.8], shadeTo: [0.5, 1.1] });
  g.save();
  g.clip(body.path);
  blush(g, 0.6, -2.2, 9.4, 1.7, '#49677b', 1, 0.5);
  const r = rng(7);
  for (let i = 0; i < 120; i++) {
    const [sx, sy] = [-7 + r() * 13, -1 + r() * 4.2];
    line(g, [[sx, sy - 0.36], [sx - 0.34, sy], [sx, sy + 0.36]], 0.12, r() < 0.5 ? '#ffffff' : '#7b919d', 0.6);
  }
  taper(g, [[6.8, -1], [6, 0.6], [6.1, 2], [7, 3.4]], [0.1, 0.34, 0.1], '#6b818e', 0.9);
  g.restore();
  form(g, P('M -0.6 -2.3 C -1 -4 -2.4 -5 -4 -5 C -3.8 -3.8 -3.9 -2.8 -4 -1.8 Z'), [-4, -5, -0.6, -1.8], { base: '#6f8794', light: '#b9cad1', shade: '#42586a' });
  form(g, P('M 3.6 2.2 C 2.4 3.6 0.8 4.6 -1 4.8 C -0.2 3.6 0.8 2.6 1.8 2 Z'), [-1, 2, 3.6, 4.8], { base: '#a7bac2', light: '#e4ecef', shade: '#6d838f' });
  dab(g, 8, 0.75, 1.3, 1.3, 0, '#f4f0dc');
  dab(g, 8.05, 0.78, 0.78, 0.8, 0, '#16202a');
  dab(g, 7.9, 0.6, 0.28, 0.28, 0, '#ffffff');
  g.restore();
}

/* ------------------------------------------------------------------------------------------------ June */

/** A black goat-hair tent on the summer pastures, its long side open to the view. */
function tent(g) {
  sky(g, [[0, '#549fd1'], [0.55, '#bfe0ea'], [1, '#f4f0dc']], 131);
  cumulus(g, [[132, 27, 10], [147, 22, 14], [164, 27, 11]], 51, 38);
  cumulus(g, [[18, 38, 7], [28, 35, 8], [38, 39, 6]], 55, 45);
  mountains(g, 283, { y: 66, high: 40, wide: 58, base: '#7f9fae', shade: '#698fa3', light: '#b2cbc4', snow: 11, snowShade: '#98b5cf', snowLight: '#ffffff', haze: '#dbe7cb', hazeAlpha: 0.6, to: 88 });
  land(g, 287, [80, 76, 73, 74, 78, 80, 77, 73], { base: '#8bb458', light: '#c4dc88', shade: '#568545', strokes: 1000 });
  const r = rng(91);
  for (const [x, y, k, flip, seed] of [[166.2, 79.6, 0.4, true, 61], [171.6, 89.6, 0.48, false, 62]]) sheep(g, x, y, k, flip, seed, true);
  land(g, 289, [96, 94, 93, 94, 96, 95, 93, 92], { base: '#7eab4e', light: '#bdd87f', shade: '#487a3b', strokes: 1500 });
  soft(g, 90, 110, 82, 6, '#2c4a28', 0.5, 2.6);
  // inside: the dark back cloth, a woven screen and bedding piled along it
  const inside = P('M 34 60 L 146 58 L 155 103 L 25 104 Z');
  form(g, inside, [25, 58, 155, 104], { base: '#2f2620', light: '#5a4838', lightAt: [0.3, 0.9], shade: '#15100d' });
  g.save();
  g.clip(inside);
  for (let i = 0; i < 62; i++) line(g, [[26 + i * 2.1, 78], [25 + i * 2.13, 104]], 0.7, ['#a37a45', '#c09a5e', '#7e5a33'][i % 3], 0.75);
  for (const y of [83, 91, 99]) for (let x = 24, i = 0; x < 156; x += 5, i++) form(g, P(`M ${x} ${y - 2.2} L ${x + 2.5} ${y} L ${x} ${y + 2.2} L ${x - 2.5} ${y} Z`), [x - 2.5, y - 2.2, x + 2.5, y + 2.2], { base: i % 2 ? '#a33a2c' : '#2c4a62' });
  g.restore();
  // the grass under the cloth lies in its shade
  soft(g, 90, 104.6, 68, 3.4, '#1d2719', 0.8, 2.4);
  // the floor's rug, out into the sun
  form(g, P('M 44 103 L 134 102 L 142 113 L 38 114.5 Z'), [38, 102, 142, 114], { base: '#9c382b', light: '#d1664e', lightAt: [0.35, 0.7], shade: '#5a1d1b' });
  g.save();
  g.clip(P('M 44 103 L 134 102 L 142 113 L 38 114.5 Z'));
  for (const [t, c] of [[0.16, '#ead7b0'], [0.84, '#ead7b0'], [0.26, '#23405a'], [0.74, '#23405a']]) line(g, [[40 - 6 * t, 103 + 11.5 * t], [138 + 8 * t, 102 + 11 * t]], 0.9, c);
  for (let i = 0; i < 11; i++) form(g, P(`M ${45.5 + i * 8.2} 108.4 l 3.6 -2.8 l 3.6 2.8 l -3.6 2.8 Z`), [45.5 + i * 8.2, 105.6, 52.7 + i * 8.2, 111.2], { base: i % 2 ? '#e0a84a' : '#ead7b0' });
  soft(g, 68, 106.4, 23, 1.7, '#2a0f0d', 0.6, 1);
  for (const x of [44.4, 90, 133.6]) soft(g, x + 1, 107.2, 2.6, 0.7, '#2a0f0d', 0.55, 0.5);
  g.restore();
  // the bedding, folded and piled on the rug: the widest at the bottom, each lying on the one below
  [['#c98a35', '#f0c070'], ['#2f6b62', '#6fa79a'], ['#e0c791', '#fff2cf'], ['#a33a2c', '#d9705a']].forEach(([base, light], i) => {
    const [x0, x1, y] = [49 + i * 0.9, 87 - i * 0.7, 106.2 - i * 4.9];
    form(g, P(`M ${x0 + 2} ${y} C ${x0 - 1} ${y} ${x0 - 1} ${y - 5.3} ${x0 + 2} ${y - 5.3} L ${x1 - 2} ${y - 5.3} C ${x1 + 1} ${y - 5.3} ${x1 + 1} ${y} ${x1 - 2} ${y} Z`), [x0 - 1, y - 5.3, x1 + 1, y], { base, light, lightAt: [0.3, 0.1], shade: '#2a1712', shadeAlpha: 0.5 });
    line(g, [[x0 + 1.2, y - 2.6], [(x0 + x1) / 2, y - 2.4], [x1 - 1.2, y - 2.6]], 0.35, '#2a1712', 0.35);
  });
  // three poles, and over them one great cloth of black hair: a roof sagging between them, its two sides down to the ground
  for (const [x, y] of [[44, 46], [90, 41], [134, 45]]) taper(g, [[x + 0.4, y - 6], [x, y + 12], [x, y + 30], [x, 107]], [1.5, 1.7, 1.7], '#8b6840');
  const HAIR = { base: '#372f2c', light: '#7d6f66', shade: '#171210' };
  const weave = (path, folds, [x0, y0, x1, y1]) => {
    g.save();
    g.clip(path);
    for (let i = 0; i < 300; i++) dab(g, x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), 4.6, 0.36, (r() - 0.5) * 0.3 + 0.1, r() < 0.5 ? '#93847a' : '#0f0b0a', 0.3);
    for (const fold of folds) line(g, fold, 0.5, '#0f0b0a', 0.6);
    g.restore();
  };
  const left = P('M 44 45 C 34 54 21 78 6 107 C 13 109 21 111 29 112.4 C 35 100 41 87 44.6 73 Z');
  form(g, left, [6, 45, 45, 113], { ...HAIR, lightAt: [0.55, 0.25], lightSize: 0.7, shadeFrom: [0.5, 0.35], shadeTo: [0.9, 1] });
  weave(left, [0.24, 0.5, 0.76].map((t) => [[44, 45], [31 + t * 11, 78], [6 + t * 23, 107 + t * 5.4]]), [4, 44, 46, 114]);
  const right = P('M 134 44 C 145 53 158 77 174 106 C 167 108 159 110 151 111.4 C 145 99 138.6 86 133.6 71 Z');
  form(g, right, [133, 44, 174, 112], { ...HAIR, base: '#2c2522', light: '#5d514a', lightAt: [0.3, 0.2], lightSize: 0.6, shadeFrom: [0.2, 0.2], shadeTo: [0.8, 1] });
  weave(right, [0.24, 0.5, 0.76].map((t) => [[134, 44], [147 - t * 11, 77], [174 - t * 23, 106 + t * 5.4]]), [132, 42, 176, 113]);
  const roof = P('M 44 45 C 60 51 76 49 90 40 C 104 49 120 51 134 44 L 133.8 72 C 120 77 104 77 90 73 C 74 78 58 77 44.4 74 Z');
  form(g, roof, [44, 40, 134, 78], { ...HAIR, lightAt: [0.25, 0.15], lightSize: 0.6, shadeFrom: [0.4, 0.2], shadeTo: [0.7, 1.1] });
  weave(roof, Array.from({ length: 8 }, (_, i) => [[45 + i * 12.6, 38], [46.6 + i * 12.6, 58], [45 + i * 12.6, 80]]), [42, 38, 136, 80]);
  g.save();
  g.lineWidth = 0.8;
  g.strokeStyle = '#a89684';
  g.globalAlpha = 0.55;
  g.stroke(P('M 6 107 C 21 78 34 54 44 45 C 60 51 76 49 90 40 C 104 49 120 51 134 44 C 145 53 158 77 174 106'));
  g.restore();
  // pegs along the cloth's foot, and the two ropes that hold its eave open
  const peg = (x, y, lean) => line(g, [[x - lean, y - 2.6], [x + lean * 0.4, y + 1.8]], 1.2, '#8a6540');
  for (const [x, y, lean] of [[6.4, 107.4, 1], [17.6, 110.4, 1], [28.6, 112.6, 1], [173.6, 106.4, -1], [162.4, 109.4, -1], [151.4, 111.6, -1]]) peg(x, y, lean);
  for (const [x, y, x1, y1] of [[44.4, 74, 37, 117], [133.8, 72, 143, 116]]) {
    line(g, [[x, y], [(x + x1) / 2, (y + y1) / 2 + 1.4], [x1, y1]], 0.55, '#d8c39a');
    peg(x1, y1 + 0.6, x < 90 ? 1 : -1);
  }
  // the grass close by, in flower
  for (let i = 0; i < 170; i++) {
    const [x, h] = [r() * W, 3 + r() * 6];
    taper(g, [[x, 123], [x, 123 - h * 0.5], [x + 0.6, 123 - h * 0.8], [x + (r() - 0.5) * 4, 123 - h]], [0.7, 0.6, 0.08], ['#5f9444', '#93bc5c', '#467a38'][i % 3], 0.9);
  }
  for (let i = 0; i < 44; i++) {
    const [x, y] = [r() * W, 112 + r() * 9];
    for (let p = 0; p < 5; p++) dab(g, x + Math.cos(p * 1.257) * 0.85, y + Math.sin(p * 1.257) * 0.7, 1.1, 0.85, p * 1.257, i % 3 ? '#fffdf2' : '#e5523a');
    dab(g, x, y, 0.8, 0.7, 0, i % 3 ? '#f0b63a' : '#2c1518');
  }
}

/**
 * The fleece of a sheep, body and neck in one shape so the wool runs on up to the head without a seam: the neck rises
 * from the chest when it looks up, and reaches down to the grass when it grazes.
 */
const FLEECE = {
  up: outline([[-7.7, -14.1], [-5.6, -12.7], [-2, -12.1], [2.4, -12.2], [6, -11.1], [8.2, -8.6], [7.9, -5.4], [4.8, -3.3], [-0.6, -2.9], [-4.9, -3.6], [-7.4, -5.9], [-8.7, -9], [-10, -12]]),
  down: outline([[-6.6, -9.6], [-3.8, -11.7], [0, -12.2], [4.6, -11.7], [7.8, -9.2], [7.9, -5.6], [4.8, -3.3], [-0.6, -2.9], [-3.9, -3.6], [-6, -3.5], [-8.2, -2.3], [-10.3, -4.1], [-8.9, -6.9]]),
};

/** A sheep grazing or looking up, seen from the side. `far` leaves out what cannot be seen from there. */
function sheep(g, x, y, k, flip, seed, far = false) {
  const r = rng(seed);
  const down = seed % 2 === 0;
  const fleece = down ? FLEECE.down : FLEECE.up;
  g.save();
  g.translate(x, y);
  g.scale(flip ? -k : k, k);
  soft(g, 0.5, 0.3, 9, 1.3, '#2c4a28', 0.45, 0.8);
  for (const [lx, dark] of [[-4.2, true], [4, true], [-3, false], [5, false]]) taper(g, [[lx, -4], [lx, -2.4], [lx + 0.1, -1], [lx, 0]], [1.3, 0.9, 0.95], dark ? '#4b3a31' : '#6b5448');
  if (!far) for (const lx of [-4.2, 4, -3, 5]) dab(g, lx - 0.05, 0, 1.12, 0.7, 0, '#2b1f19');
  // the locks along its edge belong to the same shape, so light and shade run over them without a rim
  const wool = new Path2D(fleece.path);
  if (!far) for (let i = 0; i < fleece.run.length; i += 3) {
    const [cx, cy] = fleece.run[i];
    const size = 0.62 + r() * 0.26;
    wool.moveTo(cx + size, cy);
    wool.arc(cx, cy, size, 0, Math.PI * 2);
  }
  form(g, wool, [-9, -13, 8, -2.9], { base: '#efe5d1', light: '#ffffff', lightAt: [0.36, 0.2], shade: '#a8977c', shadeFrom: [0.42, 0.3], shadeTo: [0.68, 1.05] });
  const [hx, hy, turn] = down ? [-9.9, -3.2, -0.8] : [-10.1, -13.5, -0.16];
  if (!far) {
    g.save();
    g.clip(wool);
    // the head's shade on the wool under it
    soft(g, hx + (down ? 1.6 : 1.5), hy + (down ? -0.6 : 2.4), 1.9, 1.5, '#97866c', 0.6, 0.7);
    for (let i = 0; i < 150; i++) {
      const [cx, cy, w] = [-10.5 + r() * 19, -14 + r() * 12, 0.5 + r() * 0.3];
      line(g, [[cx - w, cy + 0.2], [cx, cy - w], [cx + w, cy + 0.2]], 0.28, r() < 0.55 ? '#ffffff' : '#b9a88c', 0.6);
    }
    g.restore();
  }
  sheepHead(g, hx, hy, turn, down, far, r);
  g.restore();
}

/** The dark head: a long face with an arched nose, an ear hanging behind the cheek, and wool down over the brow. */
function sheepHead(g, x, y, turn, down, far, r) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  const face = outline([[1.9, -1.3], [0.7, -2], [-0.9, -1.7], [-2.6, -0.5], [-3.7, 0.8], [-3.6, 1.7], [-2.7, 2.1], [-1.2, 1.8], [0.6, 1.7], [1.9, 0.6]]);
  form(g, face.path, [-3.7, -2, 1.9, 2.1], { base: '#5a463b', light: '#8d7465', lightAt: [0.42, 0.12], lightSize: 0.5, shade: '#30231d', shadeFrom: [0.45, 0.35], shadeTo: [0.7, 1.1] });
  if (!far) {
    // the soft muzzle, its nostril and mouth
    g.save();
    g.clip(face.path);
    soft(g, -3.3, 1.2, 0.9, 0.8, '#a08878', 0.55, 0.35);
    g.restore();
    dab(g, -3.25, 0.85, 0.42, 0.22, 0.8, '#1f1511');
    line(g, [[-3.5, 1.42], [-3, 1.5], [-2.5, 1.45]], 0.12, '#1f1511', 0.7);
    eye(g, -0.7, -0.45, 0.32);
  }
  g.save();
  g.translate(1.1, -0.9);
  g.rotate(down ? 1 : 0.25);
  form(g, outline([[-0.2, -0.5], [1.1, -0.8], [2.5, -0.35], [3.3, 0.5], [2.4, 0.75], [0.9, 0.5], [-0.1, 0.35]]).path, [-0.2, -0.8, 3.3, 0.75], { base: '#4d3b32', light: '#846c5e', lightAt: [0.35, 0.2], shade: '#2b1f19' });
  g.restore();
  for (const [wx, wy] of [[2, -1.5], [1.5, -2], [0.8, -2.1], [0.2, -1.9], [1.2, -1.5]]) dab(g, wx, wy, 1.1 + r() * 0.3, 0.9, r() * 3, r() < 0.7 ? '#f8f1e2' : '#ddd1ba');
  g.restore();
}

/** Fireflies over a meadow by a stream on a warm night. */
function fireflies(g) {
  sky(g, [[0, '#0f2743'], [0.5, '#28507a'], [0.75, '#6d93a0'], [1, '#a5b8a6']], 141);
  stars(g, 24, 130, 62);
  // a thin moon
  g.save();
  soft(g, 146, 22, 11, 11, '#dfe9ea', 0.22, 4);
  form(g, P('M 148.6 16.4 A 6.2 6.2 0 1 0 151.8 24.2 A 4.9 4.9 0 1 1 148.6 16.4 Z'), [139, 15, 152, 29], { base: '#f3eed8', light: '#ffffff', lightAt: [0.2, 0.5] });
  g.restore();
  g.fillStyle = '#18365a';
  mountains(g, 293, { y: 74, high: 30, wide: 54, base: '#3c5f7d', shade: '#325472', light: '#597e95', haze: '#7d9c9d', hazeAlpha: 0.6, to: 92 });
  land(g, 297, [84, 81, 80, 82, 85, 84, 81, 79], { base: '#2f5a50', light: '#4d7d66', shade: '#1c4043', strokes: 700 });
  const r = rng(101);
  const crown = (x, y, k, seed) => {
    const q = rng(seed);
    taper(g, [[x, y + 7], [x + 0.6, y - k * 0.6], [x - 0.4, y - k * 1.1], [x, y - k * 1.6]], [k * 0.32, k * 0.18, k * 0.08], '#1b2c2c');
    for (let i = 0; i < 260; i++) {
      const [a, l] = [q() * 6.283, Math.sqrt(q())];
      const [dx, dy] = [Math.cos(a) * l * k * 1.05, Math.sin(a) * l * k * 0.86];
      dab(g, x + dx, y - k * 1.75 + dy, k * 0.24, k * 0.13, q() * 3, dx + dy < -k * 0.35 ? '#4a7a63' : dx + dy < k * 0.3 ? '#2b5349' : '#17363a', 0.9);
    }
  };
  crown(20, 92, 19, 1);
  crown(43, 90, 12, 2);
  crown(168, 91, 15, 3);
  land(g, 299, [96, 93, 92, 95, 98, 97, 94, 92], { base: '#264d42', light: '#477a58', shade: '#153236', strokes: 1000 });
  const stream = outline([[104, 95.5], [112, 95], [114, 99], [104, 104], [100, 109], [110, 116], [116, 126], [66, 126], [74, 116], [84, 107], [100, 100]]);
  form(g, stream.path, [66, 95, 116, 126], { base: '#4b7a92', light: '#b9d3d3', lightAt: [0.6, 0.1], shade: '#1f4660', shadeFrom: [0.4, 0.2], shadeTo: [0.5, 1.1] });
  g.save();
  g.clip(stream.path);
  for (let i = 0; i < 40; i++) dab(g, 66 + r() * 50, 97 + r() * 27, 3 + r() * 6, 0.4, 0, r() < 0.6 ? '#dbe8e4' : '#1f4660', 0.4);
  g.restore();
  for (let i = 0; i < 260; i++) {
    const x = r() * W;
    if (x > 70 && x < 114) continue;
    const h = 7 + r() * 17;
    taper(g, [[x, 124], [x, 124 - h * 0.5], [x + 1, 124 - h * 0.8], [x + (r() - 0.5) * 8, 124 - h]], [0.9, 0.8, 0.1], ['#1d4039', '#2f5f4b', '#4d8460'][i % 3], 0.95);
  }
  // each glow: a soft green-gold light and the small bright point in it
  for (let i = 0; i < 46; i++) {
    const near = r();
    const [x, y, k] = [6 + r() * 168, 58 + r() ** 0.8 * 58, 0.5 + near * near * 1.1];
    soft(g, x, y, 4.2 * k, 4.2 * k, '#d8e86a', 0.34, 1.6 * k);
    soft(g, x, y, 1.5 * k, 1.5 * k, '#f0f7a6', 0.8, 0.5 * k);
    dab(g, x, y, 0.95 * k, 0.95 * k, 0, '#fffde2');
  }
}

/* ------------------------------------------------------------------------------------------------ July */

/** One ear of wheat on its stalk, bent by the wind. */
function wheatEar(g, x, y, h, bend, seed) {
  const r = rng(seed);
  const [tx, ty] = [x + bend, y - h];
  taper(g, [[x, y], [x + bend * 0.1, y - h * 0.45], [x + bend * 0.45, y - h * 0.8], [tx, ty]], [1.1, 0.9, 0.62], '#c08c34');
  const a = Math.atan2(-h * 0.2, bend * 0.55);
  for (let i = 0; i < 9; i++) {
    const [cx, cy] = [tx + Math.cos(a) * i * 1.5, ty + Math.sin(a) * i * 1.5];
    for (const side of [-1, 1]) {
      const [gx, gy] = [cx + Math.cos(a + 1.57 * side) * 0.86, cy + Math.sin(a + 1.57 * side) * 0.86];
      taper(g, [[gx, gy], [gx + Math.cos(a + side * 0.3) * 2.6, gy + Math.sin(a + side * 0.3) * 2.6], [gx + Math.cos(a + side * 0.24) * 5, gy + Math.sin(a + side * 0.24) * 5], [gx + Math.cos(a + side * 0.2 + (r() - 0.5) * 0.2) * 8, gy + Math.sin(a + side * 0.2) * 8]], [0.2, 0.17, 0.04], '#f2d587', 0.95);
      dab(g, gx, gy, 2.6, 1.3, a + side * 0.42, i % 2 ? '#e0a83e' : '#efc25c', 1);
      dab(g, gx - 0.2, gy - 0.22, 1.5, 0.5, a + side * 0.42, '#fbe3a0', 0.85);
      dab(g, gx + 0.1, gy + 0.36, 2, 0.34, a + side * 0.42, '#97631f', 0.7);
    }
  }
  dab(g, tx + Math.cos(a) * 14, ty + Math.sin(a) * 14, 2.4, 1.2, a, '#f2c75e');
}

/** Ripe wheat under Qerejdax, the sheaves standing on the reaped strip. */
function wheat(g) {
  sky(g, [[0, '#4f9ccd'], [0.5, '#a5d0e4'], [0.72, '#f3ead0']], 41);
  cumulus(g, [[126, 27, 12], [143, 20, 16], [163, 27, 13]], 61, 39);
  mountains(g, 101, { y: 70, high: 20, wide: 80, peak: [62, 70, 24, 1.3], base: '#6f96a8', shade: '#55809a', light: '#a5c0be', haze: '#dfd9b4', hazeAlpha: 0.7, to: 86 });
  land(g, 111, [77, 74, 72, 73, 76, 75, 72, 70], { base: '#dcb04c', light: '#f7da84', shade: '#b08030', strokes: 1100 });
  land(g, 113, [88, 85, 82, 81, 82, 84, 86, 89], { base: '#e3bf66', light: '#fae6a4', shade: '#bb913f', flat: true, strokes: 700 });
  const r = rng(8);
  for (const [x, y, s] of [[70, 88, 0.86], [94, 86.5, 0.8], [118, 88.5, 0.9], [44, 92, 1.1], [84, 97, 1.45], [130, 97.5, 1.35]]) {
    soft(g, x + 4 * s, y, 7.5 * s, 1.6 * s, '#7d5a22', 0.5, 0.8);
    for (let i = 0; i < 54; i++) {
      const t = (i / 53 - 0.5) * 2;
      taper(g, [[x + t * 3.2 * s, y], [x + t * 1.3 * s, y - 4.5 * s], [x + t * 1.6 * s, y - 6.5 * s], [x + t * 4.6 * s, y - (12 - Math.abs(t) * 2.2) * s]], [0.7 * s, 0.6 * s, 0.75 * s], ['#d59f3c', '#efc764', '#b37c2a', '#f7dc8a'][i % 4]);
      dab(g, x + t * 4.7 * s, y - (12.6 - Math.abs(t) * 2.2) * s, 2.4 * s, 0.9 * s, -1.57 + t * 0.5, i % 2 ? '#f2c75e' : '#d9a33d');
    }
    line(g, [[x - 1.7 * s, y - 5 * s], [x, y - 4.2 * s], [x + 1.7 * s, y - 5 * s]], 1 * s, '#8c5f22');
  }
  // standing wheat close by, with poppies in it
  land(g, 117, [109, 111, 114, 116, 116, 114, 110, 107], { base: '#c08a36', light: '#e6b556', shade: '#8a5e22', strokes: 700 });
  for (let i = 0; i < 230; i++) {
    const x = r() * W * 1.04 - 3;
    const h = 7 + r() * 9 + (Math.abs(x - 96) / 96) ** 2 * 14;
    taper(g, [[x, 124], [x, 124 - h * 0.5], [x + 1, 124 - h * 0.8], [x + 2.4, 124 - h]], [0.9, 0.75, 0.3], ['#a87427', '#d8a141', '#e9bd5d'][i % 3], 0.95);
  }
  for (const [x, y, s] of [[26, 98, 2.8], [150, 102, 2.9], [70, 112, 2.6], [112, 113, 2.7], [171, 97, 2.5]]) poppy(g, x, y, s, r);
  const ears = [[-2, 46, 9], [7, 34, 7], [16, 40, 9], [27, 27, 6], [38, 21, 6], [134, 20, 6], [146, 28, 7], [157, 38, 8], [168, 31, 6], [176, 44, 5], [52, 14, 5], [122, 13, 5], [88, 11, 5]];
  ears.forEach(([x, h, bend], i) => wheatEar(g, x, 126, h, bend, 40 + i));
}

/** The flock on the high summer pastures. */
function pastures(g) {
  sky(g, [[0, '#4d9acd'], [0.55, '#b9dde9'], [1, '#f2f0de']], 151);
  cumulus(g, [[22, 30, 11], [38, 24, 15], [57, 30, 12]], 71, 41);
  mountains(g, 303, { y: 62, high: 38, wide: 42, base: '#7898ab', shade: '#6087a0', light: '#adc7c3', snow: 13, snowShade: '#94b1cd', snowLight: '#ffffff', haze: '#d3e4c6', hazeAlpha: 0.55, to: 82 });
  land(g, 307, [82, 74, 68, 67, 70, 72, 68, 60], { base: '#86b254', light: '#c0da84', shade: '#4f8042', strokes: 1100 });
  const r = rng(111);
  // the flock, each with grass of its own round it
  const flock = [[114.5, 77.4], [100, 75.8], [129, 76], [145, 77], [119.5, 83.8], [136.5, 83.4], [154, 82.8], [128, 90.6], [146, 90]];
  flock.forEach(([x, y], i) => sheep(g, x + (r() - 0.5) * 2, y + (r() - 0.5), 0.4 + (y - 76) * 0.012, i % 3 !== 0, 70 + i, true));
  land(g, 311, [92, 91, 92, 95, 97, 95, 90, 86], { base: '#7aa94c', light: '#b9d67c', shade: '#447839', strokes: 1500 });
  // the spring the flock drinks from
  const spring = outline([[184, 101], [170, 100], [152, 103.5], [138, 107], [120, 109], [104, 113], [92, 119], [88, 126], [150, 126], [160, 117], [172, 110], [186, 108]]);
  water(g, spring.path, [88, 100, 186, 126], 77, { base: '#5cabbb', light: '#d5efec', shade: '#24708c', ripples: 120 });
  for (let i = 0; i < 46; i++) {
    const [x, y] = spring.run[Math.floor(r() * 68)];
    form(g, outline(Array.from({ length: 7 }, (_, k) => [x + Math.cos(k * 0.898) * (1.6 + r() * 1.3), y + Math.sin(k * 0.898) * (0.9 + r() * 0.7)])).path, [x - 2.6, y - 1.5, x + 2.6, y + 1.5], { base: '#a5a698', light: '#ecebdc', lightAt: [0.3, 0.15], shade: '#5c6159' });
  }
  // high enough that a wide cut of the picture keeps them whole
  sheep(g, 36, 89.5, 1.3, false, 83);
  sheep(g, 103, 97, 1.05, true, 88);
  sheep(g, 71, 96.5, 1.5, true, 85);
  sheep(g, 12.5, 96.5, 0.8, true, 91);
  for (let i = 0; i < 230; i++) {
    const [x, h] = [r() * 100, 3 + r() * 9];
    taper(g, [[x, 123], [x, 123 - h * 0.5], [x + 0.6, 123 - h * 0.8], [x + (r() - 0.5) * 4, 123 - h]], [0.7, 0.6, 0.08], ['#5f9444', '#93bc5c', '#467a38'][i % 3], 0.9);
  }
  for (let i = 0; i < 58; i++) {
    const [x, y] = [r() * 92, 105 + r() * 15];
    for (let p = 0; p < 5; p++) dab(g, x + Math.cos(p * 1.257) * 0.85, y + Math.sin(p * 1.257) * 0.7, 1.1, 0.85, p * 1.257, '#fffdf2');
    dab(g, x, y, 0.8, 0.7, 0, '#f0b63a');
  }
}

/* ------------------------------------------------------------------------------------------------ August */

/** Watermelons ripe by the Tigris, below the old black bridge of Amed. */
function melons(g) {
  sky(g, [[0, '#4796cb'], [0.55, '#b5dae6'], [1, '#f6eed6']], 161);
  cumulus(g, [[138, 22, 9], [151, 18, 12], [166, 23, 9]], 81, 31);
  land(g, 313, [52, 50, 49, 50, 52, 51, 49, 47], { base: '#cdbb80', light: '#eadba6', shade: '#998652', strokes: 500 });
  const r = rng(121);
  for (let i = 0; i < 40; i++) {
    const [x, y, k] = [r() * W, 55 + r() * 4, 2 + r() * 2.2];
    for (let j = 0; j < 12; j++) soft(g, x + (r() - 0.5) * k * 2, y - k * 0.6 + (r() - 0.5) * k * 1.4, k * 0.5, k * 0.4, j < 5 ? '#4d7340' : j < 9 ? '#769a4e' : '#a9c16c', 0.95, 0.3);
  }
  water(g, P('M -4 60 L 184 60 L 184 92 L -4 92 Z'), [-4, 60, 184, 92], 91, { base: '#5a9fae', light: '#c9e3dc', shade: '#2c6c84', deep: '#275f77' });
  // the bridge of black basalt, ten arches, its middle a little higher than its ends
  const deck = (x) => 45 - Math.sin(((x + 4) / 188) * Math.PI) * 5;
  const xs = Array.from({ length: 11 }, (_, i) => -8 + i * 19.6);
  let d = `M -8 ${deck(-8)} `;
  for (let x = -8; x <= 190; x += 6) d += `L ${x} ${deck(x)} `;
  d += 'L 190 66 ';
  for (let i = 9; i >= 0; i--) {
    const [a, b] = [xs[i] + 3.6, xs[i + 1] - 3.6];
    const top = deck((a + b) / 2) + 6.4;
    d += `L ${b} 66 L ${b} ${top + 7} C ${b} ${top + 1.6} ${b - 3} ${top} ${(a + b) / 2} ${top} C ${a + 3} ${top} ${a} ${top + 1.6} ${a} ${top + 7} L ${a} 66 `;
  }
  d += 'L -8 66 Z';
  g.save();
  g.translate(1.5, 0.4);
  g.fillStyle = '#20242a';
  g.fill(P(d));
  g.restore();
  stones(g, P(d), [-8, 38, 190, 67], 43, { row: 2.7, colours: ['#747a80', '#4b5157', '#25292e'], shade: '#1c2026', shadeAlpha: 0.4 });
  for (let i = 1; i < 10; i++) form(g, P(`M ${xs[i] - 4} 67 L ${xs[i] - 2.4} 53 L ${xs[i] + 2.4} 53 L ${xs[i] + 4} 67 Z`), [xs[i] - 4, 53, xs[i] + 4, 67], { base: '#5d6369', light: '#9aa1a6', lightAt: [0.2, 0.2], shade: '#2a2e33' });
  for (let x = -8; x < 186; x += 6) form(g, P(`M ${x} ${deck(x) - 1.6} L ${x + 6} ${deck(x + 6) - 1.6} L ${x + 6} ${deck(x + 6) + 0.6} L ${x} ${deck(x) + 0.6} Z`), [x, 38, x + 6, 48], { base: '#8d9398', light: '#c3c8ca', shade: '#565c62' });
  g.save();
  g.filter = `blur(${0.8 * px(g)}px)`;
  for (let i = 0; i <= 10; i++) taper(g, [[xs[i], 66], [xs[i] + 0.4, 74], [xs[i] - 0.4, 82], [xs[i], 90]], [8.4, 7, 3], '#26343d', 0.42);
  g.restore();
  // the field, its vines and the fruit
  land(g, 317, [92, 90, 88, 87, 87, 88, 90, 91], { base: '#b99a63', light: '#dfc48c', shade: '#7f6238', flat: true, strokes: 500 });
  const vine = (x, y, k, seed) => {
    const q = rng(seed);
    taper(g, [[x - 15 * k, y + 1.4 * k], [x - 5 * k, y - 2 * k], [x + 5 * k, y + 2.4 * k], [x + 15 * k, y - 0.6 * k]], [0.5 * k, 0.8 * k, 0.3 * k], '#6f8f4a');
    for (let j = 0; j < 9; j++) {
      const [lx, ly] = [x + (q() - 0.5) * 22 * k, y + (q() - 0.5) * 7 * k];
      melonLeaf(g, lx, ly, (2.6 + q() * 1.3) * k, q() * 6);
    }
  };
  for (const [x, y, k, s] of [[20, 94, 0.8, 1], [58, 93, 0.75, 2], [104, 92, 0.75, 3], [146, 93, 0.8, 4], [172, 95, 0.85, 5]]) vine(x, y, k, s);
  for (const [x, y, k] of [[66, 96, 4.4], [80, 92.6, 3.6], [126, 94, 4.3], [160, 98, 5.4]]) melon(g, x, y, k);
  for (const [x, y, k, s] of [[6, 108, 1.25, 6], [150, 113, 1.4, 7], [178, 108, 1.2, 8]]) vine(x, y, k, s);
  melon(g, 42, 104.4, 12);
  cutMelon(g, 100, 102.6, 14);
  vine(24, 121, 1.3, 9);
  vine(66, 122, 1.2, 10);
  vine(134, 121, 1.3, 11);
}

/** A watermelon leaf, deeply lobed, pale along its veins. */
function melonLeaf(g, x, y, k, a) {
  g.save();
  g.translate(x, y);
  g.scale(1, 0.72);
  g.rotate(a);
  g.scale(k, k);
  const p = P('M 0 1.2 C -0.5 0.8 -1.5 1.1 -1.6 0.5 C -1.3 0.4 -1.1 0.1 -1.3 -0.3 C -1.8 -0.5 -1.6 -1.1 -1 -0.9 C -0.7 -0.9 -0.6 -1.2 -0.6 -1.6 C -0.3 -2.1 0.3 -2.1 0.6 -1.6 C 0.6 -1.2 0.7 -0.9 1 -0.9 C 1.6 -1.1 1.8 -0.5 1.3 -0.3 C 1.1 0.1 1.3 0.4 1.6 0.5 C 1.5 1.1 0.5 0.8 0 1.2 Z');
  form(g, p, [-1.8, -2.1, 1.8, 1.2], { base: '#5d8f4a', light: '#a3c873', lightAt: [0.3, 0.2], shade: '#2f5f36' });
  for (const [x1, y1] of [[0, -1.6], [-1.3, 0.4], [1.3, 0.4], [-1.1, -0.6], [1.1, -0.6]]) line(g, [[0, 0.9], [x1 * 0.5, y1 * 0.4 + 0.3], [x1, y1]], 0.12, '#cfe2a4', 0.8);
  g.restore();
}

function melon(g, x, y, k) {
  soft(g, x + k * 0.35, y + k * 0.78, k * 1.25, k * 0.26, '#4c3a1c', 0.55, k * 0.12);
  const o = outline(Array.from({ length: 14 }, (_, i) => [x + Math.cos((i / 14) * 6.283) * k * 1.16, y + Math.sin((i / 14) * 6.283) * k * 0.92]));
  form(g, o.path, [x - k * 1.16, y - k * 0.92, x + k * 1.16, y + k * 0.92], { base: '#5f9a46', light: '#bfe08a', lightAt: [0.3, 0.2], lightSize: 0.5, shade: '#1f4d2a', shadeFrom: [0.35, 0.3], shadeTo: [0.8, 1] });
  g.save();
  g.clip(o.path);
  const r = rng(Math.round(x * 7 + k));
  for (let i = -3; i <= 3; i++) {
    const at = (t) => [x + (i / 3.2) * k * 1.2 * Math.sin(t * Math.PI), y + (t - 0.5) * k * 1.9];
    for (let j = 0; j < 14; j++) {
      const [ax, ay] = at(j / 14);
      const [bx, by] = at((j + 1.2) / 14);
      line(g, [[ax, ay], [(ax + bx) / 2 + (r() - 0.5) * k * 0.13, (ay + by) / 2], [bx, by]], k * (0.1 + r() * 0.1), '#1f5230', 0.85);
    }
  }
  blush(g, x - k * 0.4, y - k * 0.5, k * 0.42, k * 0.2, '#ffffff', 0.34, k * 0.09);
  g.restore();
}

/** Half a watermelon facing us, red to the pale rind, its seeds in rings. */
function cutMelon(g, x, y, k) {
  soft(g, x + k * 0.3, y + k * 0.8, k * 1.3, k * 0.24, '#4c3a1c', 0.6, k * 0.12);
  const back = outline(Array.from({ length: 14 }, (_, i) => [x + k * 0.26 + Math.cos((i / 14) * 6.283) * k * 1.06, y - k * 0.02 + Math.sin((i / 14) * 6.283) * k * 0.92]));
  form(g, back.path, [x - k, y - k, x + k * 1.35, y + k], { base: '#3f7a3a', light: '#8fc065', shade: '#183f24' });
  const ring = (f) => {
    const o = outline(Array.from({ length: 18 }, (_, i) => [x + Math.cos((i / 18) * 6.283) * k * f, y + Math.sin((i / 18) * 6.283) * k * f * 0.96]));
    return o.path;
  };
  form(g, ring(0.98), [x - k, y - k, x + k, y + k], { base: '#2f6a35' });
  form(g, ring(0.93), [x - k, y - k, x + k, y + k], { base: '#e9f0c6' });
  form(g, ring(0.84), [x - k, y - k, x + k, y + k], { base: '#e2483c', light: '#f98a6c', lightAt: [0.35, 0.28], lightSize: 0.6, shade: '#b32a2a', shadeFrom: [0.4, 0.4], shadeTo: [0.9, 1], edge: '#f6b69a', edgeWidth: k * 0.08, edgeSoft: k * 0.04 });
  const r = rng(4);
  g.save();
  g.clip(ring(0.84));
  for (let i = 0; i < 260; i++) dab(g, x + (r() - 0.5) * k * 1.7, y + (r() - 0.5) * k * 1.7, k * 0.07, k * 0.03, r() * 3, r() < 0.55 ? '#ffb59c' : '#b92f2c', 0.35);
  g.restore();
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * 6.283 + 0.1;
    const f = k * (0.53 + (i % 2) * 0.1);
    const [sx, sy] = [x + Math.cos(a) * f, y + Math.sin(a) * f * 0.96];
    dab(g, sx + k * 0.01, sy + k * 0.02, k * 0.13, k * 0.075, a, '#8f2222', 0.6);
    dab(g, sx, sy, k * 0.115, k * 0.062, a, '#23160f');
    dab(g, sx - k * 0.014, sy - k * 0.012, k * 0.04, k * 0.018, a, '#a58b76', 0.9);
  }
}

/** A bee-eater on a dry twig with a dragonfly in its bill, its colony's holes in the sandy bank behind. */
function beeEater(g) {
  sky(g, [[0, '#6bb0d6'], [0.6, '#cbe4e6'], [1, '#f7efd8']], 171);
  // the bank, soft with distance
  g.save();
  g.filter = `blur(${0.7 * px(g)}px)`;
  const bank = outline([[-10, 60], [22, 56], [52, 60], [86, 55], [122, 58], [158, 52], [194, 56], [194, 134], [-10, 134]]);
  form(g, bank.path, [-10, 52, 194, 134], { base: '#dcb67e', light: '#f9e2b6', lightAt: [0.25, 0.1], shade: '#a87a48', shadeFrom: [0.4, 0.2], shadeTo: [0.8, 1.05] });
  g.clip(bank.path);
  const r = rng(131);
  for (let i = 0; i < 160; i++) dab(g, r() * W, 58 + r() * 66, 10 + r() * 24, 0.9 + r() * 1.3, (r() - 0.5) * 0.1, r() < 0.5 ? '#fbeac6' : '#b5874f', 0.32);
  for (const [x, y, k] of [[8, 73, 2.6], [32, 82, 2.3], [150, 70, 2.8], [166, 64, 2.4], [146, 104, 2.5], [172, 94, 2.8], [62, 104, 2.2], [24, 108, 2.7]]) {
    dab(g, x + 0.4, y + 0.6, k * 2.5, k * 2.1, 0, '#f6dfb2', 0.7);
    dab(g, x, y, k * 2.1, k * 1.7, 0, '#4a3220');
    dab(g, x + 0.5, y + 0.6, k * 1.4, k, 0, '#2c1c12');
  }
  g.restore();
  land(g, 331, [118, 116, 113, 114, 117, 116, 113, 112], { base: '#a9b06a', light: '#d5d79a', shade: '#75804a', strokes: 500 });
  // the branch, with two dry twigs growing out of it
  const branch = [[-6, 104], [40, 92], [96, 97], [186, 76]];
  const [ax, ay] = along(branch, 0.27);
  const [bx, by] = along(branch, 0.68);
  taper(g, [[ax, ay + 0.6], [ax - 7, ay - 7], [ax - 15, ay - 13], [ax - 18, ay - 25]], [2.2, 1.3, 0.3], '#8a705c');
  taper(g, [[bx, by + 0.6], [bx + 11, by - 5], [bx + 18, by - 14], [bx + 29, by - 21]], [2.2, 1.3, 0.3], '#8a705c');
  taper(g, branch, [4.4, 3.4, 1.4], '#7d6552');
  taper(g, branch.map(([x, y]) => [x, y - 1.1]), [1.2, 1, 0.4], '#c1a88f', 0.75);
  colourBird(g, 92, 95, 4.6);
}

function colourBird(g, x, y, k) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  // the long tail behind the twig, two feathers longer than the rest
  taper(g, [[3.4, -1.2], [5.2, 1.6], [6.6, 4], [7.7, 6.4]], [2.1, 1.5, 0.5], '#2f8a86');
  taper(g, [[3.9, -0.6], [6, 2.6], [7.8, 5.6], [9.2, 8.6]], [0.6, 0.4, 0.08], '#1f5f62');
  for (const fx of [-0.6, 0.7]) for (const d of [-0.3, 0.05, 0.4]) taper(g, [[fx + d, -0.35], [fx + d, 0], [fx + d, 0.4], [fx + d - 0.1, 0.7]], [0.34, 0.3, 0.14], '#5b4a44');
  const body = outline([[-3.0, -8.4], [-3.3, -6.2], [-3.0, -3.6], [-1.6, -1.1], [0.6, -0.2], [2.6, -0.6], [4.1, -1.6], [3.6, -3.8], [2.3, -6.2], [0.6, -8.6]]);
  form(g, body.path, [-3.3, -8.6, 4.1, -0.2], { base: '#2fa3a8', light: '#8fe0d6', lightAt: [0.22, 0.35], lightSize: 0.55, shade: '#15616e', shadeFrom: [0.4, 0.3], shadeTo: [0.9, 1] });
  // wing: chestnut and gold shoulders, green to its tip
  const wing = P('M 0.2 -7.6 C 1.9 -7.2 3.2 -5.4 4.0 -3.2 C 4.7 -1.4 5.3 0.2 5.6 1.6 C 4.0 0.6 2.0 -0.8 0.9 -2.6 C -0.1 -4.2 -0.4 -6.2 0.2 -7.6 Z');
  form(g, wing, [-0.4, -7.6, 5.6, 1.6], { base: '#a4562a', light: '#e5a052', lightAt: [0.35, 0.12], lightSize: 0.45, shade: '#2c6f66', shadeFrom: [0.4, 0.4], shadeTo: [0.75, 0.85] });
  g.save();
  g.clip(wing);
  for (let i = 0; i < 9; i++) taper(g, [[0.6 + i * 0.3, -5 + i * 0.4], [1.7 + i * 0.3, -3.2 + i * 0.4], [3 + i * 0.26, -1.5 + i * 0.34], [4.4 + i * 0.18, 0.6 + i * 0.16]], [0.06, 0.16, 0.05], i < 4 ? '#7d3a1c' : '#154c4a', 0.65);
  blush(g, 1.0, -6.3, 0.9, 0.7, '#f3c35e', 0.9, 0.24);
  g.restore();
  const head = outline([[-4.4, -11.2], [-3.4, -12.7], [-1.6, -13.2], [0.1, -12.4], [0.9, -10.6], [0.8, -8.6], [-0.4, -7.4], [-2.4, -7.3], [-3.8, -8.4]]);
  form(g, head.path, [-4.4, -13.2, 0.9, -7.3], { base: '#b0592b', light: '#e59a57', lightAt: [0.35, 0.12], shade: '#7a3518', shadeFrom: [0.4, 0.3], shadeTo: [1, 0.9] });
  g.save();
  g.clip(head.path);
  blush(g, -4.0, -11.6, 0.8, 0.75, '#cfeee6', 1, 0.2);
  // the gold throat under the black line
  form(g, P('M -4.6 -10.2 C -3.0 -9.7 -1.2 -9.7 0.4 -9.9 L 0.6 -7 L -4.6 -7 Z'), [-4.6, -10.2, 0.6, -7], { base: '#f0bd3c', light: '#ffe48a', lightAt: [0.25, 0.4], shade: '#c98a22' });
  g.restore();
  taper(g, [[-2.8, -7.75], [-1.7, -7.35], [-0.6, -7.4], [0.4, -8.1]], [0.06, 0.38, 0.06], '#1d1a1c');
  taper(g, [[-4.3, -10.65], [-3.2, -10.75], [-1.4, -10.5], [0.5, -9.8]], [0.7, 1, 0.08], '#1d1a1c');
  eye(g, -2.55, -10.72, 0.36, { iris: '#a8332a', ring: '#0f0d0e', ringSize: 1.25 });
  // the long curved bill, closed on a dragonfly held across it near the tip
  form(g, P('M -4.1 -10.8 C -6.3 -10.8 -8.4 -10.2 -10.3 -9.05 C -8.4 -9.72 -6.2 -10.02 -4.2 -10.06 C -3.9 -10.1 -3.6 -10.3 -3.4 -10.6 Z'), [-10.3, -10.8, -3.4, -9], { base: '#1c191b', light: '#575053', lightAt: [0.4, 0.05], shade: '#0f0d0e' });
  g.save();
  g.translate(-8.7, -9.75);
  g.rotate(0.2);
  g.scale(1.16, 1.16);
  dragonfly(g);
  g.restore();
  form(g, P('M -4.2 -11.2 C -6.3 -11.42 -8.6 -10.75 -10.7 -8.95 C -8.6 -9.98 -6.3 -10.46 -3.2 -10.5 C -3.4 -10.9 -3.8 -11.15 -4.2 -11.2 Z'), [-10.7, -11.4, -3.2, -9], { base: '#2b2729', light: '#7a7276', lightAt: [0.4, 0.05], shade: '#0f0d0e' });
  g.restore();
}

/** A red dragonfly seen from the side, its head up, its long body hanging down and its four wings out to the left. */
function dragonfly(g) {
  for (const [y, a, l] of [[-0.85, -2.42, 3.3], [-0.35, 2.52, 3.1], [-0.75, -2.86, 3.7], [-0.45, 2.98, 3.5]]) {
    g.save();
    g.translate(-0.2, y);
    g.rotate(a);
    const wing = P(`M 0 0 C ${l * 0.3} -0.34 ${l * 0.8} -0.52 ${l} -0.12 C ${l * 1.02} 0.3 ${l * 0.7} 0.44 ${l * 0.4} 0.34 C ${l * 0.2} 0.28 ${l * 0.08} 0.12 0 0 Z`);
    g.globalAlpha = 0.72;
    form(g, wing, [0, -0.5, l, 0.44], { base: '#e6f1f3', light: '#ffffff', lightAt: [0.7, 0.3], shade: '#a9c4cc', shadeFrom: [0.6, 0.5], shadeTo: [0, 0.5] });
    g.globalAlpha = 1;
    line(g, [[0, 0], [l * 0.5, -0.36], [l * 0.97, -0.12]], 0.07, '#7c5a4c', 0.85);
    line(g, [[l * 0.08, 0.04], [l * 0.5, 0], [l * 0.92, 0.1]], 0.04, '#8b8f92', 0.7);
    dab(g, l * 0.82, -0.27, 0.36, 0.13, 0.1, '#7a2c20');
    g.restore();
  }
  // the slender body in its rings, then the thorax and the great eyes
  taper(g, [[-0.05, -0.1], [0.12, 1.2], [0.1, 2.6], [-0.14, 4]], [0.56, 0.5, 0.2], '#b9301f');
  taper(g, [[-0.2, 0.1], [-0.02, 1.2], [-0.04, 2.6], [-0.24, 3.8]], [0.14, 0.12, 0.08], '#f08a68', 0.9);
  for (let i = 0; i < 6; i++) {
    const [x, y] = along([[-0.05, -0.1], [0.12, 1.2], [0.1, 2.6], [-0.14, 4]], 0.16 + i * 0.14);
    line(g, [[x - 0.22, y], [x, y + 0.05], [x + 0.22, y]], 0.07, '#6d1710', 0.8);
  }
  for (const y of [-0.8, -0.5, -0.25]) line(g, [[0.2, y], [0.55, y + 0.2], [0.5, y + 0.55]], 0.08, '#3a1a14');
  form(g, outline([[0, -1.3], [0.4, -1.05], [0.46, -0.5], [0.26, 0], [-0.18, 0.02], [-0.44, -0.45], [-0.36, -1.05]]).path, [-0.45, -1.3, 0.46, 0.02], { base: '#a83323', light: '#ea8463', lightAt: [0.3, 0.3], shade: '#5a1a12' });
  form(g, outline([[0.02, -2.02], [0.42, -1.86], [0.48, -1.5], [0.2, -1.22], [-0.2, -1.22], [-0.44, -1.5], [-0.36, -1.88]]).path, [-0.45, -2.02, 0.48, -1.2], { base: '#7d2018', light: '#e07a5c', lightAt: [0.35, 0.25], shade: '#3a0f0b' });
  dab(g, -0.12, -1.76, 0.24, 0.16, -0.4, '#ffd9c8', 0.9);
}

/* ------------------------------------------------------------------------------------------------ September */

/** A vine leaf, five-lobed and toothed, turned by `a`. */
function vineLeaf(g, x, y, k, a, tone = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(k, k);
  const p = P('M 0 1.1 C -0.3 0.7 -0.7 0.9 -1.0 1.2 C -1.1 0.8 -1.5 0.7 -1.9 0.6 C -1.6 0.3 -1.6 -0.1 -1.9 -0.5 C -1.4 -0.5 -1.2 -0.8 -1.2 -1.3 C -0.8 -1.0 -0.5 -1.2 0 -2.0 C 0.5 -1.2 0.8 -1.0 1.2 -1.3 C 1.2 -0.8 1.4 -0.5 1.9 -0.5 C 1.6 -0.1 1.6 0.3 1.9 0.6 C 1.5 0.7 1.1 0.8 1.0 1.2 C 0.7 0.9 0.3 0.7 0 1.1 Z');
  const [base, light, shade] = [['#6f9c45', '#bcd97c', '#38632f'], ['#8aa845', '#dbe48c', '#4d6d30'], ['#c49a3c', '#f2d77e', '#85602a']][tone];
  form(g, p, [-1.9, -2, 1.9, 1.2], { base, light, lightAt: [0.3, 0.25], shade, shadeFrom: [0.35, 0.3], shadeTo: [0.85, 1] });
  for (const [x1, y1] of [[0, -1.6], [-1.5, -0.4], [1.5, -0.4], [-1.4, 0.6], [1.4, 0.6]]) line(g, [[0, 0.8], [x1 * 0.5, y1 * 0.5 + 0.3], [x1, y1]], 0.09, '#eef0b8', 0.8);
  g.restore();
}

/** A bunch of grapes hanging from (x, y): rows set close, each grape in the gap between two of the row above, so the bunch is whole. */
function bunch(g, x, y, k, seed, [base, light, shade]) {
  const r = rng(seed);
  taper(g, [[x, y - 5 * k], [x + 0.6 * k, y - 3 * k], [x - 0.3 * k, y - 1.4 * k], [x, y + k]], [0.9 * k, 0.8 * k, 0.7 * k], '#7d6a3c');
  const q = 1.42 * k;
  const lean = r() * 6;
  const beads = [4, 5, 4, 5, 4, 3, 2, 1].flatMap((n, row) => Array.from({ length: n }, (_, i) => [
    x + ((i - (n - 1) / 2) * 2.06 + Math.sin(row * 0.8 + lean) * 0.3 + (r() - 0.5) * 0.36) * k,
    y + (row * 1.78 + 0.6 - Math.abs(i - (n - 1) / 2) * 0.22 + (r() - 0.5) * 0.3) * k,
  ]));
  // the shade between the grapes, then the grapes, the lowest first so each hangs from the ones above
  for (const [bx, by] of beads) dab(g, bx, by, q * 2.16, q * 2.16, 0, shade);
  for (const [bx, by] of beads.reverse()) {
    g.beginPath();
    g.arc(bx, by, q, 0, Math.PI * 2);
    const grad = g.createRadialGradient(bx - q * 0.35, by - q * 0.4, q * 0.1, bx, by, q * 1.05);
    grad.addColorStop(0, light);
    grad.addColorStop(0.55, base);
    grad.addColorStop(1, shade);
    g.fillStyle = grad;
    g.fill();
    dab(g, bx - q * 0.36, by - q * 0.42, q * 0.42, q * 0.26, -0.6, '#ffffff', 0.7);
  }
}

const RED_GRAPE = ['#7d2338', '#d8788a', '#3f0f20'];
const GREEN_GRAPE = ['#a9bf4c', '#eff2ae', '#66802c'];

/** Grapes hanging ripe from the shelter before a village house. */
function grapes(g) {
  sky(g, [[0, '#559fce'], [0.6, '#c4e0e6'], [1, '#f6ecd2']], 181);
  mountains(g, 341, { y: 66, high: 26, wide: 48, base: '#87a3a8', shade: '#6d8e99', light: '#c3cbb4', haze: '#e6ddb6', hazeAlpha: 0.7, to: 84 });
  land(g, 343, [80, 76, 74, 75, 78, 80, 78, 75], { base: '#bdb365', light: '#e6dc9a', shade: '#85803f', strokes: 800 });
  const r = rng(141);
  // rows of vines running up the hill behind
  for (let row = 0; row < 6; row++) for (let i = 0; i < 24; i++) {
    const [x, y] = [70 + i * 5 + row * 2, 82 + row * 3.1 - i * 0.18];
    for (let j = 0; j < 4; j++) dab(g, x + r() * 3, y - r() * 1.8, 2, 1.3, r() * 3, ['#5f8a3e', '#86a84c', '#b9a441', '#476f36'][j], 0.95);
  }
  // the house, its door open on the shade
  const wall = P('M -4 24 L 66 30 L 66 104 L -4 110 Z');
  stones(g, wall, [-4, 24, 66, 110], 53, { row: 6.4, colours: ['#e0c899', '#b89d70', '#7e6543'], shade: '#6b4a2c', shadeAlpha: 0.45 });
  form(g, P('M -6 18 L 70 25 L 70 31 L -6 25 Z'), [-6, 18, 70, 31], { base: '#c8a874', light: '#f0dcb0', shade: '#8a6a40' });
  for (let i = 0; i < 9; i++) dab(g, 2 + i * 8, 26.6 + i * 0.72, 3, 3, 0, '#7a5632');
  form(g, P('M 16 52 L 42 53 L 42 106 L 16 108 Z'), [16, 52, 42, 108], { base: '#4b3322', shade: '#24170f', light: '#7a5638', lightAt: [0.8, 0.9] });
  form(g, P('M 13 48 L 45 49.4 L 45 54 L 13 53 Z'), [13, 48, 45, 54], { base: '#8d653c', light: '#c4935c', shade: '#5b3e24' });
  form(g, P('M 42 53 L 57 57 L 57 103 L 42 106 Z'), [42, 53, 57, 106], { base: '#3f7d74', light: '#83b9a8', lightAt: [0.3, 0.2], shade: '#1f4b4a' });
  for (const y of [63, 84]) line(g, [[43.5, y], [55.6, y + 1.6]], 1, '#274f4c');
  land(g, 347, [106, 105, 104, 104, 105, 107, 108, 108], { base: '#d8bd88', light: '#f6e3b6', shade: '#a28454', flat: true, strokes: 500 });
  // the shade of the vine lies in patches on the yard
  g.save();
  g.filter = `blur(${0.7 * px(g)}px)`;
  for (let i = 0; i < 70; i++) dab(g, r() * W, 109 + r() * 13, 6 + r() * 9, 2 + r() * 2, r() * 0.6, '#7d6540', 0.24);
  g.restore();
  // the low table with a bowl of grapes on it
  soft(g, 128, 117, 27, 3, '#6b5230', 0.5, 1.4);
  for (const x of [116, 153]) taper(g, [[x, 103], [x, 106], [x, 110], [x, 114]], [2, 1.8, 2], '#553820');
  for (const x of [108.6, 148]) taper(g, [[x, 103], [x, 108], [x, 112], [x, 118]], [2.4, 2.2, 2.4], '#74502e');
  form(g, P('M 102 100 L 150 99 L 157 103 L 106 104.4 Z'), [102, 99, 157, 104], { base: '#b88952', light: '#eac48c', lightAt: [0.3, 0.2], shade: '#7d5630' });
  form(g, P('M 106 104.4 L 157 103 L 157 105.4 L 106 107 Z'), [106, 103, 157, 107], { base: '#7d5630' });
  for (let i = 0; i < 34; i++) {
    const [a, l] = [r() * 6.283, Math.sqrt(r())];
    const [bx, by] = [129 + Math.cos(a) * 9.4 * l, 92.4 + Math.sin(a) * 2.6 * l - (1 - l) * 3.4];
    g.beginPath();
    g.arc(bx, by, 1.75, 0, 6.283);
    const [b, li, sh] = i % 3 ? GREEN_GRAPE : RED_GRAPE;
    const grad = g.createRadialGradient(bx - 0.6, by - 0.7, 0.1, bx, by, 1.8);
    grad.addColorStop(0, li);
    grad.addColorStop(0.55, b);
    grad.addColorStop(1, sh);
    g.fillStyle = grad;
    g.fill();
  }
  form(g, P('M 116 92.6 C 118 100 123 102.4 129 102.4 C 135 102.4 140 100 142 92.6 C 138 95 120 95 116 92.6 Z'), [116, 92, 142, 102], { base: '#c06a3c', light: '#f0a878', lightAt: [0.25, 0.2], shade: '#74351c' });
  // the shelter: two posts, poles across, the vine climbing over it
  for (const [x, y] of [[78, 108], [170, 112]]) {
    taper(g, [[x, 6], [x + 0.4, 40], [x - 0.4, 76], [x, y]], [3.6, 3.8, 4.2], '#8a6540');
    line(g, [[x - 0.9, 8], [x - 0.9, y - 2]], 0.7, '#c79a68', 0.7);
  }
  for (const y of [8, 17]) taper(g, [[-6, y], [50, y - 1.5], [120, y + 1], [188, y]], [3.4, 3.2, 3.2], y === 8 ? '#6f4f30' : '#94704a');
  taper(g, [[78, 108], [86, 76], [72, 48], [82, 14]], [3.2, 2.6, 1.8], '#6a5238');
  taper(g, [[170, 111], [162, 82], [178, 54], [168, 14]], [3, 2.4, 1.6], '#6a5238');
  for (let i = 0; i < 74; i++) vineLeaf(g, -4 + (i / 73) * 188 + (r() - 0.5) * 5, 3 + r() * 19, 3.4 + r() * 1.5, (r() - 0.5) * 2.4, r() < 0.16 ? 2 : r() < 0.5 ? 1 : 0);
  for (const [x, y, k, s, c] of [[20, 20, 1.15, 1, GREEN_GRAPE], [58, 22, 1.3, 2, RED_GRAPE], [96, 21, 1.5, 3, GREEN_GRAPE], [116, 20, 1.2, 4, RED_GRAPE], [142, 22, 1.55, 5, RED_GRAPE], [160, 20, 1.2, 6, GREEN_GRAPE]]) bunch(g, x, y, k, 700 + s, c);
  for (let i = 0; i < 46; i++) vineLeaf(g, r() * W, 6 + r() * 14, 3.8 + r() * 1.6, (r() - 0.5) * 2.4, r() < 0.16 ? 2 : r() < 0.5 ? 1 : 0);
  for (const [x, y] of [[84, 46], [73, 62], [86, 80], [176, 52], [164, 74], [172, 90]]) vineLeaf(g, x, y, 3.2, r() * 2 - 1, 0);
}

/** Hewlêr's citadel on its hill at the end of the day. */
function citadel(g) {
  sky(g, [[0, '#3f7ca8'], [0.42, '#9dc0cb'], [0.66, '#f3d3a0'], [0.8, '#f3b27c']], 191);
  cumulus(g, [[30, 26, 9], [44, 21, 12], [60, 26, 10]], 91, 34, { ramp: DUSK });
  cumulus(g, [[150, 36, 7], [161, 32, 9], [173, 36, 7]], 95, 42, { ramp: DUSK });
  mountains(g, 351, { y: 84, high: 10, wide: 60, base: '#a9a9a8', shade: '#98a0a6', light: '#d9c4a4', haze: '#f0c390', hazeAlpha: 0.7, to: 94 });
  const r = rng(151);
  // the town round the hill's foot
  const town = (y, tone, h0, h1, lamps) => {
    for (let x = -4 - r() * 4; x < W + 4; ) {
      const [w, h] = [6 + r() * 9, h0 + r() * (h1 - h0)];
      const base = mix(tone[0], tone[1], r());
      g.fillStyle = base;
      g.fillRect(x, y - h, w, h + 14);
      g.fillStyle = 'rgba(255, 236, 200, 0.35)';
      g.fillRect(x, y - h, w, 0.6);
      g.fillStyle = 'rgba(74, 44, 34, 0.28)';
      g.fillRect(x + w * 0.72, y - h, w * 0.28, h + 14);
      for (let i = 0; i < Math.floor(w / 2.8); i++) for (let j = 0; j < Math.floor(h / 4); j++) {
        g.fillStyle = r() < lamps ? '#ffd78a' : 'rgba(84, 60, 52, 0.6)';
        g.fillRect(x + 1.1 + i * 2.6, y - h + 1.8 + j * 3.6, 1, 1.6);
      }
      x += w;
    }
  };
  town(90, ['#c9a985', '#b3906f'], 3, 6, 0.05);
  // the hill, steep and bare, with the ramp to the gate
  const hill = outline([[-12, 100], [15, 81], [28, 66.5], [54, 61.4], [92, 60], [130, 61.4], [156, 66.5], [169, 81], [196, 100], [92, 112]]);
  form(g, hill.path, [0, 60, 184, 104], { base: '#c79c66', light: '#f4d29a', lightAt: [0.18, 0.2], lightSize: 0.55, shade: '#7d5539', shadeFrom: [0.35, 0.2], shadeTo: [0.9, 0.9] });
  g.save();
  g.clip(hill.path);
  for (let i = 0; i < 420; i++) {
    const [x, y] = [r() * W, 60 + r() * 42];
    dab(g, x, y, 1.4 + r() * 3.4, 0.5 + r() * 0.5, 1.2 + (x - 92) * -0.006 + (r() - 0.5) * 0.4, r() < 0.5 ? '#f2d6a4' : '#8b6243', 0.32);
  }
  for (let i = 0; i < 70; i++) dab(g, r() * W, 88 + r() * 14, 2.4, 1.1, r() * 3, r() < 0.5 ? '#8f9a52' : '#6d7f45', 0.7);
  g.restore();
  // the ring of house fronts standing shoulder to shoulder on its edge, from either end right up behind the gate
  const rim = (x) => 63.4 - Math.cos(((x - 92) / 62) * 1.35) * 3.6 + Math.abs((x - 92) / 62) ** 5 * 3;
  const row = (from, to) => {
    const wide = [];
    for (let left = to - from; left > 0; left -= wide.at(-1)) wide.push(5.4 + r() * 4.6);
    const fit = (to - from) / wide.reduce((a, b) => a + b, 0);
    let x = from;
    return wide.map((w) => [(x += w * fit) - w * fit, w * fit]);
  };
  soft(g, 60, 66.4, 30, 2, '#6b4630', 0.4, 0.9);
  soft(g, 126, 66.4, 28, 2, '#4f3223', 0.5, 0.9);
  for (const [x, w] of [...row(32.5, 80.4), ...row(103.6, 151.5)]) {
    const far = Math.abs(x + w / 2 - 92) / 62;
    const h = 15.5 + r() * 4.6 - far * 3.4;
    const y = rim(x + w / 2);
    const base = x < 92 ? mix('#efc890', '#dba974', r()) : mix('#d9a873', '#a97550', Math.min(1, (x - 100) / 60 + r() * 0.2));
    const p = P(`M ${x} ${y + 2.4} L ${x} ${y - h} L ${x + w} ${y - h} L ${x + w} ${y + 2.4} Z`);
    form(g, p, [x, y - h, x + w, y + 2], { base, light: '#ffeac2', lightAt: [0.2, 0.2], lightAlpha: x < 90 ? 0.8 : 0.35, shade: '#7a5039', shadeFrom: [0.4, 0.3], shadeTo: [1, 1], shadeAlpha: 0.4 });
    // courses of brick, a parapet and arched windows, some lit
    g.save();
    g.clip(p);
    for (let k = y - h; k < y + 2; k += 0.85) line(g, [[x, k], [x + w, k]], 0.1, '#7d5238', 0.22);
    g.restore();
    for (let k = x + 0.4; k < x + w - 0.6; k += 1.6) form(g, P(`M ${k} ${y - h + 0.2} L ${k} ${y - h - 1} L ${k + 0.9} ${y - h - 1} L ${k + 0.9} ${y - h + 0.2} Z`), [k, y - h - 1, k + 1, y - h], { base, light: '#ffe6b8' });
    const n = Math.max(1, Math.floor(w / 3));
    for (let j = 0; j < n; j++) for (const wy of [y - h * 0.68, y - h * 0.3]) {
      const wx = x + ((j + 0.5) / n) * w;
      const lit = r() < 0.4;
      if (lit) soft(g, wx, wy, 1.7, 1.9, '#ffb84d', 0.4, 0.6);
      g.fillStyle = lit ? '#ffd98f' : '#5b3d30';
      g.fill(P(`M ${wx - 0.75} ${wy + 1.7} L ${wx - 0.75} ${wy - 0.6} C ${wx - 0.75} ${wy - 1.7} ${wx + 0.75} ${wy - 1.7} ${wx + 0.75} ${wy - 0.6} L ${wx + 0.75} ${wy + 1.7} Z`));
    }
  }
  // the great gate and the way up to it
  const way = P('M 87 66 L 97 66 L 104 78 L 122 98 L 98 106 L 90 84 Z');
  form(g, way, [87, 66, 122, 106], { base: '#e2c08a', light: '#fff0cc', lightAt: [0.3, 0.5], shade: '#a37c50' });
  for (let i = 0; i < 16; i++) line(g, [[87.4 + i * 0.7, 68 + i * 2.2], [97.6 + i * 1.5, 67.6 + i * 2]], 0.26, '#a37c50', 0.6);
  form(g, P('M 80 64 L 80 37 L 104 37 L 104 64 Z'), [80, 37, 104, 64], { base: '#dca871', light: '#ffe8bd', lightAt: [0.2, 0.25], shade: '#8a5c3f', shadeAlpha: 0.75 });
  for (let k = 80; k < 103; k += 2.5) form(g, P(`M ${k} 37.4 L ${k} 35.2 L ${k + 1.5} 35.2 L ${k + 1.5} 37.4 Z`), [k, 35, k + 1.5, 37.4], { base: '#dca871', light: '#ffe8bd' });
  form(g, P('M 84.6 65 L 84.6 50 C 84.6 44.4 88 41.4 92 39.8 C 96 41.4 99.4 44.4 99.4 50 L 99.4 65 Z'), [84, 40, 100, 65], { base: '#b9804e', shade: '#7d4f33' });
  form(g, P('M 87 66 L 87 52 C 87 47.4 89.6 45 92 43.8 C 94.4 45 97 47.4 97 52 L 97 66 Z'), [87, 44, 97, 66], { base: '#4a3027', light: '#ffc46a', lightAt: [0.5, 0.9], lightSize: 0.5 });
  // the town close by, its trees and its lamps
  town(104, ['#a5805f', '#8b6a50'], 4, 8, 0.3);
  town(113, ['#7d6050', '#684e44'], 5, 9, 0.42);
  for (let i = 0; i < 30; i++) {
    const [x, y, k] = [r() * W, 112 + r() * 9, 3 + r() * 2.6];
    for (let j = 0; j < 22; j++) dab(g, x + (r() - 0.5) * k * 2.2, y - k * 0.5 + (r() - 0.5) * k * 1.6, k * 0.6, k * 0.36, r() * 3, j < 8 ? '#33502f' : j < 17 ? '#55703a' : '#a3a653', 0.95);
  }
  for (let i = 0; i < 12; i++) {
    const [x, y] = [8 + i * 15 + r() * 6, 108 + r() * 6];
    soft(g, x, y, 4, 4, '#ffbf5e', 0.45, 1.5);
    dab(g, x, y, 1.2, 1.2, 0, '#fff0c0');
  }
}

/* ------------------------------------------------------------------------------------------------ October */

/** Helebce's pomegranates, ripe on the branch, one split open. */
function pomegranates(g) {
  sky(g, [[0, '#5ba2cc'], [0.6, '#cfe2e2'], [1, '#f8ecce']], 201);
  mountains(g, 361, { y: 72, high: 34, wide: 44, base: '#8a9fa6', shade: '#6f8a97', light: '#c9c7ac', haze: '#ecdcae', hazeAlpha: 0.65, to: 92 });
  land(g, 363, [92, 89, 88, 90, 92, 91, 88, 86], { base: '#b0ab5c', light: '#dcd58d', shade: '#7a7a3d', strokes: 800 });
  const r = rng(161);
  // the orchard, soft with distance, red dots of fruit in it
  g.save();
  g.filter = `blur(${0.35 * px(g)}px)`;
  for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
    const [x, y, k] = [i * 22 - 4 + row * 9, 97 + row * 9, 5.6 + row * 1.6];
    dab(g, x + 2, y + k * 0.6, k * 2.6, k * 0.6, 0, '#5d5f2f', 0.45);
    taper(g, [[x, y + k * 0.5], [x, y], [x, y - k * 0.4], [x, y - k]], [1.4, 1.2, 0.8], '#6b5038');
    for (let j = 0; j < 60; j++) dab(g, x + (r() - 0.5) * k * 2, y - k * 0.9 + (r() - 0.5) * k * 1.7, k * 0.36, k * 0.18, r() * 3, ['#5f7d38', '#86a048', '#b8b453', '#46662f'][j % 4], 0.95);
    for (let j = 0; j < 6; j++) dab(g, x + (r() - 0.5) * k * 1.6, y - k * 0.8 + (r() - 0.5) * k * 1.3, k * 0.24, k * 0.24, 0, '#c4392e');
  }
  g.restore();
  // the branch close by
  taper(g, [[-6, 16], [40, 22], [84, 10], [132, 22]], [5, 4, 1.4], '#7d6048');
  taper(g, [[-6, 14.6], [40, 20.6], [84, 8.8], [132, 21]], [1.2, 1, 0.3], '#c2a184', 0.75);
  taper(g, [[60, 17], [74, 28], [88, 28], [104, 42]], [2.8, 2, 0.6], '#7d6048');
  taper(g, [[112, 15], [132, 14], [150, 22], [176, 18]], [2.4, 1.8, 0.4], '#7d6048');
  taper(g, [[20, 18.6], [30, 30], [34, 34], [38, 40]], [2.4, 1.8, 1], '#7d6048');
  const leaf = (x, y, l, a, t) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    form(g, P(`M 0 0 C ${l * 0.25} ${-l * 0.2} ${l * 0.7} ${-l * 0.2} ${l} 0 C ${l * 0.7} ${l * 0.17} ${l * 0.25} ${l * 0.17} 0 0 Z`), [0, -l * 0.2, l, l * 0.2], { base: ['#6f8f3e', '#8fa648', '#c2a03e'][t], light: ['#c0d67c', '#dde28e', '#f2dc8a'][t], lightAt: [0.4, 0.2], shade: ['#3c5c2b', '#56702e', '#86682a'][t] });
    line(g, [[0, 0], [l * 0.5, -l * 0.02], [l * 0.95, 0]], 0.26, '#eef0ba', 0.7);
    g.restore();
  };
  const leaves = (n, x0, x1, at) => {
    for (let i = 0; i < n; i++) {
      const x = x0 + r() * (x1 - x0);
      leaf(x, at(x) + (r() - 0.5) * 3, 8 + r() * 5, (r() < 0.5 ? 0.6 : 2.2) + (r() - 0.5) * 1.5 - (r() < 0.4 ? 2.2 : 0), r() < 0.16 ? 2 : r() < 0.5 ? 1 : 0);
    }
  };
  leaves(34, -4, 128, (x) => 17 - Math.sin((x / 132) * 6.283) * -3.4 - (x / 132) * 1);
  leaves(16, 112, 176, () => 17);
  leaves(10, 72, 104, (x) => 26 + (x - 72) * 0.4);
  pomegranate(g, 40, 58, 17.5, false);
  pomegranate(g, 104, 63, 20.5, true);
  taper(g, [[150, 18.6], [152, 21], [153.4, 24], [153, 30]], [2, 1.6, 1.4], '#7d6048');
  pomegranate(g, 153, 42, 13.5, false);
  taper(g, [[40, 40], [40, 41], [40, 42], [40, 44]], [1.6, 1.8, 2], '#7d6048');
  for (const [x, y, l, a, t] of [[38, 40, 13, 0.5, 0], [41, 41, 12, 2.7, 1], [103, 41, 14, 0.35, 1], [104, 42, 14, 2.6, 0], [152, 27, 11, 0.7, 0], [153, 28, 11, 2.3, 2]]) leaf(x, y, l, a, t);
}

/** One pomegranate, its crown below as it hangs or above as it stands on a table; `open` splits it to the seeds. */
function pomegranate(g, x, y, k, open, standing = false) {
  // the crown first, behind the fruit's edge
  const up = standing ? -1 : 1;
  for (const [dx, a] of [[-0.24, 0.4], [-0.1, 0.16], [0.06, -0.08], [0.2, -0.34]]) taper(g, [[x + dx * 0.8 * k, y + up * 0.86 * k], [x + dx * 0.8 * k, y + up * 1.02 * k], [x + dx * k - a * 0.16 * k, y + up * 1.12 * k], [x + dx * k - a * 0.5 * k, y + up * 1.26 * k]], [0.2 * k, 0.17 * k, 0.03 * k], '#a83626');
  const o = outline([[x - 0.16 * k, y - 0.97 * k], [x - 0.62 * k, y - 0.82 * k], [x - 0.99 * k, y - 0.34 * k], [x - 1.0 * k, y + 0.24 * k], [x - 0.68 * k, y + 0.76 * k], [x - 0.2 * k, y + 0.98 * k], [x + 0.26 * k, y + 0.97 * k], [x + 0.74 * k, y + 0.72 * k], [x + 1.02 * k, y + 0.2 * k], [x + 0.97 * k, y - 0.36 * k], [x + 0.6 * k, y - 0.82 * k], [x + 0.14 * k, y - 0.96 * k]]);
  form(g, o.path, [x - k, y - k, x + k, y + k], { base: '#c93a2c', light: '#f8a878', lightAt: [0.28, 0.24], lightSize: 0.55, shade: '#7b1b22', shadeFrom: [0.35, 0.3], shadeTo: [0.85, 1] });
  const r = rng(Math.round(x + k * 3));
  g.save();
  g.clip(o.path);
  for (let i = 0; i < 130; i++) dab(g, x + (r() - 0.5) * 2 * k, y + (r() - 0.5) * 2 * k, 0.05 * k, 0.04 * k, 0, r() < 0.5 ? '#f3c08c' : '#8a2322', 0.45);
  for (const t of [-0.5, 0.45]) blush(g, x + t * k, y, 0.05 * k, 0.8 * k, '#8a2322', 0.24, 0.06 * k);
  g.restore();
  if (!open) return;
  // split as a ripe one splits: the torn rind, the pale pith under it, and seeds packed tight between its thin walls
  const reach = (a) => 0.6 + 0.04 * Math.sin(2 * a + 0.6) + 0.035 * Math.sin(3 * a + 1) + 0.02 * Math.sin(7 * a);
  const tear = (f) => outline(Array.from({ length: 22 }, (_, i) => (i / 22) * 6.283).map((a) => [x + Math.cos(a) * reach(a) * f * k, y + Math.sin(a) * reach(a) * f * k])).path;
  const box = [x - 0.66 * k, y - 0.66 * k, x + 0.66 * k, y + 0.66 * k];
  form(g, tear(1.09), box, { base: '#8a2018', light: '#d9583f', lightAt: [0.7, 0.9], shade: '#5a1210', shadeFrom: [0.6, 0.6], shadeTo: [0.1, 0.1] });
  form(g, tear(1), box, { base: '#f6e3b8', light: '#fffbe9', lightAt: [0.6, 0.7], shade: '#d9b27a', shadeFrom: [0.5, 0.5], shadeTo: [0.05, 0.05] });
  // each chamber lies between two thin walls that bend on their way out from the core, no two alike
  const walls = [[-2.72, 0.2], [-1.32, -0.22], [-0.3, 0.16], [0.98, 0.24], [2.2, -0.2]];
  const [cx, cy] = [x - 0.09 * k, y + 0.06 * k];
  walls.forEach(([from, bend], i) => {
    const [next, bent] = i + 1 < walls.length ? walls[i + 1] : [walls[0][0] + 6.283, walls[0][1]];
    const mid = (from + next) / 2;
    const tip = 0.024 / Math.sin(Math.min(1.5, (next - from) / 2));
    const out = (a, l) => [cx + (Math.cos(mid) * tip + Math.cos(a) * l) * k, cy + (Math.sin(mid) * tip + Math.sin(a) * l) * k];
    const chamber = new Path2D();
    chamber.moveTo(...out(mid, 0));
    chamber.quadraticCurveTo(...out(from + bend, 0.36), ...out(from, 0.86));
    chamber.lineTo(...out(mid, 1.5));
    chamber.lineTo(...out(next, 0.86));
    chamber.quadraticCurveTo(...out(next + bent, 0.36), ...out(mid, 0));
    chamber.closePath();
    g.save();
    g.clip(tear(0.92));
    g.clip(chamber);
    g.fillStyle = '#6a0b1b';
    g.fillRect(x - k, y - k, 2 * k, 2 * k);
    const step = 0.158;
    for (let row = -5; row <= 5; row++) for (let col = -5; col <= 5; col++) {
      const [sx, sy] = [x + ((col + (row % 2 ? 0.5 : 0)) * step + (r() - 0.5) * 0.03) * k, y + (row * step * 0.86 + (r() - 0.5) * 0.03) * k];
      const a = Math.atan2(sy - cy, sx - cx);
      const q = 0.088 * k;
      g.save();
      g.translate(sx, sy);
      g.rotate(a);
      const grain = outline([[-1.1, 0], [-0.5, -0.78], [0.5, -0.88], [1, -0.32], [1, 0.36], [0.44, 0.88], [-0.5, 0.76]].map(([u, v]) => [u * q, v * q])).path;
      form(g, grain, [-q, -q, q, q], { base: '#c8172f', light: '#ff7166', lightAt: [0.55, 0.45], lightSize: 0.55, shade: '#840d22', shadeFrom: [0.45, 0.5], shadeTo: [0, 0.5], edge: '#6a0b1b', edgeWidth: 0.3 * q, edgeSoft: 0.16 * q });
      g.rotate(-a);
      dab(g, -q * 0.26, -q * 0.3, q * 0.5, q * 0.28, -0.6, '#ffe3dc', 0.95);
      g.restore();
    }
    g.restore();
  });
}

/** A squirrel storing walnuts in an old oak. */
function squirrel(g) {
  sky(g, [[0, '#79afc9'], [0.6, '#d6e3d6'], [1, '#f7e8c2']], 211);
  const r = rng(171);
  // the autumn wood behind, softly
  g.save();
  g.filter = `blur(${1.1 * px(g)}px)`;
  land(g, 371, [86, 82, 80, 81, 83, 82, 80, 78], { base: '#c3a24f', light: '#ecd48a', shade: '#8a6e34', strokes: 200 });
  for (let i = 0; i < 20; i++) {
    const [x, k] = [i * 10 - 4 + r() * 6, 11 + r() * 8];
    taper(g, [[x, 92], [x, 84], [x, 76], [x, 66]], [2.2, 1.8, 1], '#7a5b40', 0.8);
    for (let j = 0; j < 42; j++) dab(g, x + (r() - 0.5) * k * 1.7, 66 + (r() - 0.5) * k * 1.9, 4, 3, r() * 3, ['#d98f3a', '#c4692f', '#e6bb55', '#8d9a48', '#a5532b'][j % 5], 0.8);
  }
  g.restore();
  land(g, 373, [104, 102, 101, 102, 104, 103, 101, 100], { base: '#a88f45', light: '#dcc47a', shade: '#6d5d2e', strokes: 700 });
  // the oak: its trunk with a hollow, and a bough reaching across
  for (const [x0, y0, x1, y1] of [[22, 80, 12, 54], [31, 86, 24, 106], [132, 36, 104, 22], [132, 22, 92, 8]]) taper(g, [[x0, y0], [(x0 * 2 + x1) / 3 + 3, (y0 * 2 + y1) / 3], [(x0 + 2 * x1) / 3 - 2, (y0 + 2 * y1) / 3], [x1, y1]], [3, 2, 0.6], '#74583f');
  const trunk = P('M 124 126 C 129 113 128 102 115 96.4 C 100 93 70 92.6 42 90 C 26 88 10 83 -6 78 L -6 70 C 8 74 24 78 40 80 C 66 84 96 80.4 111 76.6 C 121 73 123.6 64 122.6 50 C 121.4 36 118 14 122 -6 L 186 -6 L 186 126 Z');
  form(g, trunk, [-20, -6, 186, 126], { base: '#8a6a4c', light: '#c6a27a', lightAt: [0.71, 0.35], lightSize: 0.24, shade: '#4a3525', shadeFrom: [0.72, 0.4], shadeTo: [1.02, 0.7] });
  g.save();
  g.clip(trunk);
  // light along the top of the bough and shade beneath it, both running on into the trunk
  g.save();
  g.filter = `blur(${1.6 * px(g)}px)`;
  taper(g, [[-10, 72], [30, 82], [84, 84], [126, 72]], [5, 5, 1], '#cfac84', 0.75);
  taper(g, [[-10, 81], [30, 92], [84, 94], [128, 104]], [7, 8, 2], '#46311f', 0.8);
  g.restore();
  for (let i = 0; i < 44; i++) {
    const t = r();
    const y = 73 + Math.sin(Math.min(1, t * 1.6) * 1.57) * 7.5 + r() * 10;
    const x = t * 122 - 4;
    taper(g, [[x - 7, y - 0.8], [x - 2, y + 0.2], [x + 3, y], [x + 8, y + 0.5]], [0.2, 0.9, 0.2], r() < 0.6 ? '#4f3928' : '#d6b892', 0.5);
  }
  for (let i = 0; i < 74; i++) {
    const [x, y] = [124 + r() * 62, r() * 120];
    taper(g, [[x, y - 8], [x + (r() - 0.5) * 3, y - 2], [x + (r() - 0.5) * 3, y + 5], [x + (r() - 0.5) * 2, y + 12]], [0.3, 1.5, 0.3], r() < 0.62 ? '#4f3928' : '#c8a882', 0.55);
  }
  for (let i = 0; i < 30; i++) soft(g, 126 + r() * 16, 96 + r() * 28, 2 + r() * 2, 1.4 + r(), '#8e9a54', 0.2, 0.9);
  g.restore();
  form(g, outline([[146, 50], [154, 41], [164, 43], [169, 54], [165, 67], [155, 70], [147, 62]]).path, [146, 41, 169, 70], { base: '#b08a62', light: '#e2c096', lightAt: [0.2, 0.2], shade: '#5d4530' });
  form(g, outline([[149.5, 51.5], [155, 45], [162.4, 47], [165.8, 55], [162.6, 64.4], [155.4, 66], [150, 60.4]]).path, [149, 45, 166, 66], { base: '#3a271b', shade: '#160d08' });
  for (const [x, y, k, a] of [[156.9, 58.8, 2.8, 0.2], [154, 62, 2.9, -0.3], [159.8, 62.2, 3, 0.4]]) walnut(g, x, y, k, a);
  const tones = [['#c97a30', '#f2bd6a', '#803f1a'], ['#d8a03e', '#f8dc8e', '#8d6222'], ['#9aa04a', '#d6da86', '#5c6a2c'], ['#b5552a', '#ea9a62', '#6d2a16']];
  const oak = (x, y, k, a, t) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(k, k);
    form(g, P('M 0 0 C -0.5 -0.4 -0.9 -0.5 -0.8 -1 C -1.5 -1.0 -1.5 -1.7 -1.0 -1.9 C -1.7 -2.1 -1.6 -2.9 -1.0 -2.9 C -1.4 -3.5 -0.7 -4 0 -4.2 C 0.7 -4 1.4 -3.5 1.0 -2.9 C 1.6 -2.9 1.7 -2.1 1.0 -1.9 C 1.5 -1.7 1.5 -1.0 0.8 -1 C 0.9 -0.5 0.5 -0.4 0 0 Z'), [-1.7, -4.2, 1.7, 0], { base: tones[t][0], light: tones[t][1], lightAt: [0.3, 0.3], shade: tones[t][2] });
    line(g, [[0, 1], [0.08, 0.5], [0, -0.1]], 0.2, '#8a5f38');
    line(g, [[0, -0.1], [0.05, -1.8], [0, -3.5]], 0.14, '#f9e6b4', 0.65);
    g.restore();
  };
  for (const [cx, cy, n, sp] of [[12, 52, 12, 10], [24, 106, 7, 8], [102, 21, 11, 11], [90, 8, 12, 13], [120, 4, 9, 11]]) for (let i = 0; i < n; i++) oak(cx + (r() - 0.5) * sp * 2, cy + (r() - 0.5) * sp, 2.1 + r() * 0.8, (r() - 0.5) * 4.4, Math.floor(r() * 4));
  for (const [x, y, a, t] of [[54, 108, 1, 0], [88, 113, 2.2, 1], [104, 107, 0.4, 3], [40, 115, 4, 1], [72, 118, 5.4, 0]]) oak(x, y, 1.9, a, t);
  squirrelBody(g, 74, 82, 4.3);
}

/** A walnut: its two halves meeting in a raised seam, the shell furrowed on either side; `a` tips it over. */
function walnut(g, x, y, k, a = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(k, k);
  const o = outline([[0, -1.1], [0.46, -0.94], [0.9, -0.44], [1, 0.12], [0.78, 0.62], [0.36, 0.9], [0, 0.96], [-0.36, 0.9], [-0.78, 0.62], [-1, 0.12], [-0.9, -0.44], [-0.46, -0.94]]);
  form(g, o.path, [-1, -1.1, 1, 0.96], { base: '#bd8d55', light: '#f0cf9e', lightAt: [0.3, 0.22], lightSize: 0.6, shade: '#6b4726', edge: '#5a3a1e', edgeWidth: 0.16, edgeSoft: 0.1 });
  g.save();
  g.clip(o.path);
  for (const s of [-1, 1]) for (const [u0, v0, u1, v1, u2, v2] of [[0.24, -0.62, 0.5, -0.5, 0.56, -0.2], [0.22, -0.18, 0.44, 0.06, 0.82, -0.12], [0.24, 0.3, 0.52, 0.22, 0.66, 0.5], [0.66, -0.5, 0.74, -0.3, 0.96, -0.24], [0.2, 0.62, 0.36, 0.58, 0.46, 0.8]]) line(g, [[s * u0, v0], [s * u1, v1], [s * u2, v2]], 0.08, '#7a5230', 0.5);
  line(g, [[0.04, -1.1], [0.13, 0], [0.04, 1]], 0.13, '#6b4726', 0.6);
  line(g, [[-0.04, -1.1], [0.04, 0], [-0.04, 1]], 0.1, '#eccb98', 0.75);
  g.restore();
  g.restore();
}

function squirrelBody(g, x, y, k) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  const r = rng(191);
  const GREY = { base: '#97836a', light: '#d2bf9f', lightAt: [0.3, 0.15], shade: '#5a4a39', shadeFrom: [0.4, 0.3], shadeTo: [0.9, 1] };
  soft(g, 0.6, 0.25, 4.4, 0.5, '#2f2014', 0.5, 0.35);
  // the great tail, rust red, curled up the back
  const tail = outline([[3.0, -0.4], [5.0, -1.2], [6.3, -3.4], [6.5, -6.2], [5.8, -8.8], [4.2, -10.6], [2.4, -10.8], [1.4, -9.8], [2.2, -9.0], [3.2, -7.6], [3.4, -5.4], [2.8, -3.2], [2.0, -1.2]]);
  form(g, tail.path, [1.4, -10.8, 6.5, -0.4], { base: '#b8622c', light: '#f0aa66', lightAt: [0.35, 0.15], shade: '#6e3315', shadeFrom: [0.4, 0.3], shadeTo: [1, 0.9] });
  g.save();
  g.clip(tail.path);
  for (let i = 0; i < 150; i++) {
    const t = r();
    const [bx, by] = [3 + Math.sin(t * 2.6) * 2.2, -0.8 - t * 9.4];
    hair(g, bx + (r() - 0.5) * 2.4, by, -1.2 - t * 1.4 + (r() - 0.5) * 0.7, 1.1, 0.1, r() < 0.5 ? '#f3bb7e' : '#7d3c18', 0.12);
  }
  g.restore();
  for (let i = 0; i < tail.run.length; i++) {
    const [px0, py0] = tail.run[i];
    const out = Math.atan2(py0 + 5.6, px0 - 3.6);
    if (i < 96) hair(g, px0, py0, out - 0.5 + (r() - 0.5) * 0.5, 0.8 + r() * 0.4, 0.24, r() < 0.6 ? '#c97538' : '#e8a463');
  }
  // haunch, back and chest
  const body = outline([[-1.9, -6.6], [-0.3, -6.9], [1.4, -5.8], [2.8, -3.8], [3.2, -1.8], [2.4, -0.2], [0, 0.1], [-1.7, -0.1], [-2.2, -1.8], [-2.6, -3.8], [-2.6, -5.4]]);
  form(g, body.path, [-2.6, -6.9, 3.2, 0.1], GREY);
  g.save();
  g.clip(body.path);
  blush(g, -2.1, -3.6, 1.15, 2.5, '#cf7f42', 1, 0.42);
  for (let i = 0; i < 170; i++) hair(g, -2 + r() * 5, -6.6 + r() * 6.4, 0.9 + r() * 0.5, 0.4, 0.06, r() < 0.5 ? '#e0cfb0' : '#54432f');
  g.restore();
  const leg = outline([[0.2, -0.2], [0.0, -1.6], [0.8, -2.9], [2.0, -3.0], [3.0, -1.9], [2.9, -0.5], [1.8, 0.1]]);
  form(g, leg.path, [0, -3, 3, 0.1], { ...GREY, edge: '#5a4a39', edgeWidth: 0.24, edgeSoft: 0.2 });
  form(g, outline([[1.6, -0.35], [-0.4, -0.5], [-1.6, -0.3], [-1.8, 0.1], [-0.6, 0.28], [1.5, 0.25]]).path, [-1.8, -0.5, 1.6, 0.3], { ...GREY, base: '#b8794a' });
  // the head, tufted ears, a bright eye
  form(g, P('M -1.5 -9.6 C -1.6 -10.7 -1.1 -11.5 -0.6 -11.9 C -0.1 -11.2 -0.1 -10.2 -0.4 -9.4 Z'), [-1.6, -11.9, -0.1, -9.4], { ...GREY, base: '#83705a' });
  const head = outline([[-4.6, -7.5], [-4.1, -8.6], [-3.0, -9.6], [-1.5, -10.0], [-0.2, -9.3], [0.3, -7.9], [-0.3, -6.6], [-1.7, -6.0], [-3.4, -6.4], [-4.4, -6.9]]);
  form(g, head.path, [-4.6, -10, 0.3, -6], GREY);
  g.save();
  g.clip(head.path);
  blush(g, -3.0, -6.5, 1.6, 0.6, '#e8b283', 1, 0.24);
  blush(g, -0.8, -7.0, 0.9, 0.6, '#c98a55', 0.7, 0.3);
  for (let i = 0; i < 60; i++) hair(g, -3.6 + r() * 3.6, -9.6 + r() * 3, 0.4 + r() * 0.4, 0.3, 0.05, r() < 0.5 ? '#e0cfb0' : '#54432f');
  g.restore();
  form(g, P('M -1.0 -9.2 C -1.4 -10.6 -1.0 -11.7 -0.3 -12.2 C 0.4 -11.4 0.5 -10.1 0.1 -9.0 Z'), [-1.3, -12.2, 0.5, -9], { ...GREY, base: '#a18b6e' });
  form(g, P('M -0.75 -9.5 C -0.95 -10.5 -0.7 -11.3 -0.3 -11.6 C 0.05 -11.1 0.1 -10.2 -0.1 -9.4 Z'), [-0.9, -11.6, 0.1, -9.4], { base: '#d99a72', shade: '#9a5f40' });
  blush(g, -2.45, -8.25, 0.7, 0.6, '#ecdcbe', 0.95, 0.1);
  eye(g, -2.5, -8.2, 0.42);
  dab(g, -4.55, -7.5, 0.5, 0.42, 0, '#4a2f26');
  for (const a of [2.9, 3.15, 3.4]) hair(g, -4.1, -7.1, a, 1.5, 0.05, '#5a4a39');
  // the forepaws round a walnut
  walnut(g, -4.05, -4.55, 1.15);
  for (const [y0, y1] of [[-5.3, -4.9], [-4.4, -4.0]]) taper(g, [[-1.8, y0 + 0.2], [-2.7, y0 + 0.4], [-3.3, y1], [-3.85, y1 - 0.05]], [0.95, 0.8, 0.5], '#b8794a');
  g.restore();
}

/* ------------------------------------------------------------------------------------------------ November */

/** A crane on the wing, flying left: neck and legs stretched, grey wings with black ends. `up` raises the wings. */
function crane(g, x, y, s, up) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  const wing = (dx, lift, dark) => {
    const tip = [dx + 3.4, -lift];
    const w = outline([[dx - 1.2, -0.3], [dx + 0.2, -lift * 0.55], [tip[0] - 0.6, tip[1] - 0.5], [tip[0] + 2.4, tip[1] + 0.4], [dx + 3.6, -lift * 0.4], [dx + 2.2, 0.35]]);
    form(g, w.path, [dx - 1.2, Math.min(tip[1], 0) - 0.5, dx + 6, 0.4], { base: dark ? '#77818c' : '#a5afb8', light: dark ? '#98a2ac' : '#e6ebee', lightAt: [0.2, 0.7], shade: '#4d5762', shadeFrom: [0.3, 0.5], shadeTo: [0.9, 0] });
    for (const k of [0, 0.7, 1.4, 2.1]) taper(g, [[tip[0] - 0.8 + k * 0.6, tip[1] + 0.8 + k * 0.7], [tip[0] + 0.2 + k * 0.6, tip[1] + 0.2 + k * 0.6], [tip[0] + 1.2 + k * 0.4, tip[1] + k * 0.5], [tip[0] + 2.6 + k * 0.3, tip[1] + 0.2 + k * 0.7]], [0.5, 0.55, 0.1], '#262c33', 0.95);
  };
  wing(-0.6, up * 0.82 + 0.6, true);
  for (const k of [0, 0.35]) taper(g, [[2.6, 0.25 + k], [4.4, 0.4 + k], [6.4, 0.5 + k], [8, 0.3 + k]], [0.42, 0.3, 0.14], '#3b3d40');
  const body = outline([[-3.4, 0.1], [-2.2, -0.75], [0, -0.95], [2.4, -0.5], [4, 0.35], [2.4, 0.85], [0, 1.1], [-2.2, 0.75]]);
  form(g, body.path, [-3.4, -1, 4, 1.1], { base: '#a3adb7', light: '#eef2f4', lightAt: [0.3, 0.1], shade: '#5d6873', shadeFrom: [0.4, 0.3], shadeTo: [0.6, 1.1] });
  taper(g, [[-2.8, 0], [-4.6, 0.2], [-6.2, -0.4], [-8, -0.2]], [1.3, 0.72, 0.8], '#4b545e');
  taper(g, [[-5.8, -0.55], [-6.6, -0.75], [-7.4, -0.6], [-8.1, -0.42]], [0.2, 0.42, 0.3], '#edf1f3');
  dab(g, -8.1, -0.28, 1.2, 0.86, 0, '#39414a');
  dab(g, -8.05, -0.62, 0.62, 0.28, 0, '#c8453c');
  taper(g, [[-8.5, -0.25], [-9.2, -0.2], [-9.9, -0.12], [-10.7, 0]], [0.42, 0.3, 0.06], '#8b7f6a');
  wing(-1, up, false);
  g.restore();
}

/** A tall thin poplar at the end of autumn, most of its leaves gone. */
function poplar(g, x, y, h, seed) {
  const r = rng(seed);
  const colours = ['#d9a441', '#b97d2c', '#eec36a'];
  taper(g, [[x, y], [x + 0.3, y - h * 0.3], [x - 0.2, y - h * 0.65], [x, y - h]], [1.3 * (h / 34), 0.9 * (h / 34), 0.15], '#6d5a48');
  for (let i = 0; i < 26; i++) {
    const t = 0.16 + (i / 26) * 0.8;
    const side = i % 2 ? 1 : -1;
    const len = h * 0.17 * (1 - t * 0.72);
    taper(g, [[x, y - h * t], [x + side * len * 0.35, y - h * t - len * 0.5], [x + side * len * 0.55, y - h * t - len], [x + side * len * 0.62, y - h * t - len * 1.6]], [0.34, 0.24, 0.05], '#6d5a48', 0.9);
  }
  for (let i = 0; i < h * 5; i++) {
    const t = 0.14 + r() * 0.86;
    const reach = h * 0.105 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.92 + 0.12);
    dab(g, x + (r() - 0.5) * 2 * reach, y - h * t, 1.0, 0.62, r() * 3, colours[Math.floor(r() * 3)], 0.85);
  }
}

/** The cranes going over in their long line at the end of autumn. */
function cranes(g) {
  sky(g, [[0, '#6f9bb8'], [0.4, '#b4cbd2'], [0.68, '#f0dcb8']], 31);
  cumulus(g, [[18, 52, 9], [32, 47, 12], [48, 52, 9]], 101, 60, { ramp: DUSK });
  cumulus(g, [[142, 47, 8], [154, 42, 11], [168, 47, 9]], 105, 54, { ramp: DUSK });
  mountains(g, 83, { y: 84, high: 26, wide: 50, base: '#8fa7b4', shade: '#7692a5', light: '#c2cdca', snow: 8, snowShade: '#a3b9cb', snowLight: '#f9fbfb', haze: '#e3d3b6', hazeAlpha: 0.75, to: 100 });
  land(g, 91, [92, 88, 87, 90, 93, 91, 87, 84], { base: '#c9a55c', light: '#eed08a', shade: '#8f7440', strokes: 800 });
  for (const [x, y, h, s] of [[16, 101, 40, 1], [25, 103, 33, 2], [8, 104, 30, 3], [160, 97, 30, 4], [168, 99, 37, 5], [152, 98, 22, 6]]) poplar(g, x, y, h, s);
  land(g, 95, [104, 103, 101, 102, 105, 106, 103, 100], { base: '#b48f4a', light: '#e2bf74', shade: '#6f5a34', strokes: 1300 });
  const stream = outline([[70, 122], [78, 112], [95, 106.6], [92, 104], [100, 102.6], [103, 105], [98, 109], [92, 114], [98, 122]]);
  form(g, stream.path, [70, 101, 103, 122], { base: '#a9c6cf', light: '#f3efdc', lightAt: [0.5, 0.2], shade: '#6b95a8', shadeFrom: [0.3, 0.3], shadeTo: [0.6, 1.1] });
  for (const [x, y, w] of [[88, 113, 9], [92, 108.5, 7], [84, 118, 10]]) dab(g, x, y, w, 0.5, -0.25, '#ffffff', 0.55);
  for (const [x, y, s, up] of [[38, 38, 1.55, 6.4], [60, 25.5, 1.42, 3.2], [82, 17.5, 1.28, 5.8], [103, 15, 1.12, 2.4], [122, 18.5, 0.98, 5.4], [138, 25, 0.86, 3.4], [151, 33, 0.74, 5], [58, 53, 1.3, 3], [80, 62, 1.08, 5.6]]) crane(g, x, y, s, up);
}

/** Olives ripe in Efrîn, the groves running over the red hills behind. */
function olives(g) {
  sky(g, [[0, '#63a5cb'], [0.55, '#cbe0e2'], [0.85, '#f7e9c8']], 221);
  cumulus(g, [[30, 26, 8], [43, 21, 11], [57, 27, 8]], 111, 34);
  land(g, 381, [58, 52, 50, 53, 57, 55, 50, 47], { base: '#a9b089', light: '#d9d8b2', shade: '#7f8f72', strokes: 400 });
  const r = rng(201);
  const olive = (x, y, k) => {
    dab(g, x + k * 0.5, y + k * 0.12, k * 2.4, k * 0.5, 0, '#74412a', 0.5);
    taper(g, [[x - k * 0.1, y], [x + k * 0.2, y - k * 0.4], [x - k * 0.2, y - k * 0.7], [x + k * 0.1, y - k * 1.1]], [k * 0.42, k * 0.3, k * 0.14], '#7b6a58');
    for (let j = 0; j < 54; j++) {
      const [a, l] = [r() * 6.283, Math.sqrt(r())];
      const [dx, dy] = [Math.cos(a) * l * k * 1.05, Math.sin(a) * l * k * 0.72];
      dab(g, x + dx, y - k * 1.35 + dy, k * 0.42, k * 0.2, r() * 3, dx + dy < -k * 0.3 ? '#c9d2ae' : dx + dy < k * 0.32 ? '#8fa27a' : '#566b4c', 0.95);
    }
  };
  for (let i = 0; i < 60; i++) {
    const [x, y] = [r() * W, 56 + r() * 6];
    // One right behind the lowest olive would leave it a shadow to stand on.
    olive(Math.abs(x - 111.8) < 2.6 ? x + 6 : x, y, 1.6);
  }
  land(g, 383, [70, 68, 66, 67, 70, 69, 66, 64], { base: '#c98a5c', light: '#ecc093', shade: '#935a3a', flat: true, strokes: 500 });
  // rows of trees running away over the red earth
  for (let row = 0; row < 6; row++) {
    const y = 73 + row ** 1.45 * 4.2;
    const k = 2.6 + row * 1.25;
    for (let i = -1; i < 200 / (k * 3.4); i++) olive(i * k * 3.4 + (row % 2) * k * 1.7 + (r() - 0.5) * k * 0.4, y + (r() - 0.5) * k * 0.2, k);
  }
  // the bough close by, silver under its leaves
  taper(g, [[186, 6], [150, 16], [112, 14], [72, 34]], [5, 3.8, 1], '#7d6b57');
  taper(g, [[186, 4.6], [150, 14.6], [112, 12.8], [72, 33.2]], [1.2, 0.9, 0.3], '#c0ab90', 0.7);
  taper(g, [[140, 15], [128, 28], [122, 40], [104, 54]], [2.8, 1.9, 0.5], '#7d6b57');
  taper(g, [[162, 12], [160, 30], [166, 44], [158, 62]], [2.8, 1.9, 0.5], '#7d6b57');
  const leaf = (x, y, l, a, back) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    form(g, P(`M 0 0 C ${l * 0.3} ${-l * 0.13} ${l * 0.7} ${-l * 0.12} ${l} 0 C ${l * 0.7} ${l * 0.12} ${l * 0.3} ${l * 0.13} 0 0 Z`), [0, -l * 0.13, l, l * 0.13], back ? { base: '#c3ceb4', light: '#eef2de', shade: '#8a9b80' } : { base: '#6b8456', light: '#b5c890', lightAt: [0.4, 0.2], shade: '#3b5338' });
    line(g, [[0, 0], [l * 0.5, 0], [l * 0.95, 0]], 0.24, back ? '#8a9b80' : '#d9e3b8', 0.7);
    g.restore();
  };
  const fruit = (x, y, k, ripe) => {
    const o = outline(Array.from({ length: 12 }, (_, i) => [x + Math.cos(i * 0.5236) * k * 0.82, y + Math.sin(i * 0.5236) * k * 1.08]));
    const [base, light, shade] = ripe === 2 ? ['#33282f', '#8a7d8a', '#140d12'] : ripe === 1 ? ['#74404a', '#c99a92', '#3c1c28'] : ['#8d9c45', '#dbe08e', '#55652a'];
    form(g, o.path, [x - k, y - k * 1.1, x + k, y + k * 1.1], { base, light, lightAt: [0.3, 0.22], lightSize: 0.45, shade });
    dab(g, x - k * 0.3, y - k * 0.45, k * 0.3, k * 0.18, -0.7, '#ffffff', 0.75);
  };
  const twigs = [[[186, 6], [150, 16], [112, 14], [72, 34]], [[140, 15], [128, 28], [122, 40], [104, 54]], [[162, 12], [160, 30], [166, 44], [158, 62]]];
  const turn = (c, t) => {
    const [[x, y], [nx, ny]] = [along(c, t), along(c, Math.min(1, t + 0.02))];
    return Math.atan2(ny - y, nx - x) || 2.4;
  };
  // Laid in coats over the whole bough, so that no stalk crosses an olive beside it and no leaf grows out of one.
  const [under, stalks, fruits, over] = [[], [], [], []];
  const onFruit = ([x, y]) => fruits.some((f) => Math.hypot((x - f.x) / (f.k * 0.82 + 0.3), (y - f.y) / (f.k * 1.08 + 0.3)) < 1);
  const leaves = (coat, c, n, from, to) => {
    for (let i = 0; i < n; i++) {
      const t = from + (i / (n - 1)) * (to - from);
      const [l, a, back] = [12 + r() * 4, turn(c, t) + (i % 2 ? 0.75 : -0.75) + (r() - 0.5) * 0.3, r() < 0.32];
      coat.push([...along(c, t), l, a, back]);
    }
  };
  // leaves, the fruit on short stalks to one side and the other, a few leaves over it
  twigs.forEach((c, n) => {
    leaves(under, c, 20, 0.1, 1);
    for (let i = 0; i < 6; i++) {
      const t = (n ? 0.3 : 0.2) + i * (n ? 0.125 : 0.14);
      const [x, y] = along(c, t);
      const side = (i % 2 ? 1 : -1) * Math.abs(Math.sin(turn(c, t)));
      const [fx, fy, k] = [x + side * 6.4, y + 7.4 - Math.abs(side) * 2.4, 3.3 + r() * 0.6];
      stalks.push(() => taper(g, [[x, y], [x + side * 3.4, y + 0.6], [fx, fy - k * 1.7], [fx, fy - k * 0.9]], [0.6, 0.5, 0.4], '#7d8a55'));
      fruits.push({ x: fx, y: fy, k, ripe: (i * 2 + n) % 3 });
    }
    leaves(over, c, 5, 0.24, 0.9);
  });
  for (const l of [...under, ...over.filter(onFruit)]) leaf(...l);
  for (const lay of stalks) lay();
  for (const f of fruits) fruit(f.x, f.y, f.k, f.ripe);
  for (const l of over) if (!onFruit(l)) leaf(...l);
}

/* ------------------------------------------------------------------------------------------------ December */

/** One flat-roofed stone house of a stepped village: its front, its shaded side, snow on the roof and lamps within. */
export function house(g, x, y, w, h, seed, o = {}) {
  const r = rng(seed);
  const side = 2.6;
  const front = P(`M ${x} ${y} L ${x} ${y - h} L ${x + w} ${y - h} L ${x + w} ${y} Z`);
  form(g, P(`M ${x + w} ${y} L ${x + w} ${y - h} L ${x + w + side} ${y - h - 1.4} L ${x + w + side} ${y - 1.6} Z`), [x + w, y - h - 2, x + w + side, y], { base: '#4c4746', shade: '#2f2f38' });
  const base = r() < 0.32 ? '#a48c69' : '#8b7a60';
  g.fillStyle = base;
  g.fill(front);
  g.save();
  g.clip(front);
  for (let row = 0, cy = y - h; cy < y; cy += 1.3, row++) for (let cx = x - 1 + (row % 2) * 1.1; cx < x + w; cx += 1.7 + r() * 1.3) dab(g, cx, cy + 0.6, 1.7, 0.95, (r() - 0.5) * 0.15, r() < 0.5 ? '#b7a27c' : '#4c4540', 0.34);
  const shade = g.createLinearGradient(x, y - h, x + w, y);
  shade.addColorStop(0, 'rgba(38, 44, 66, 0)');
  shade.addColorStop(1, 'rgba(38, 44, 66, 0.5)');
  g.fillStyle = shade;
  g.fillRect(x, y - h, w, h);
  g.restore();
  const n = Math.max(1, Math.round(w / 8.4));
  for (let i = 0; i < n; i++) {
    const [wx, wy] = [x + ((i + 0.5) / n) * w + (r() - 0.5) * 1.4, y - h * 0.54 + (r() - 0.5) * 0.8];
    if (o.door === i) {
      form(g, P(`M ${wx - 1.6} ${y} L ${wx - 1.6} ${y - 5.6} L ${wx + 1.6} ${y - 5.6} L ${wx + 1.6} ${y} Z`), [wx - 1.6, y - 5.6, wx + 1.6, y], { base: '#3f6a62', light: '#7fa99a', shade: '#22423f' });
      continue;
    }
    if (r() < 0.2) {
      g.fillStyle = '#2f2c33';
      g.fillRect(wx - 1.2, wy - 1.5, 2.4, 3);
      continue;
    }
    if (o.dark) {
      o.dark(wx, wy);
      g.fillStyle = '#4a3628';
      g.fillRect(wx - 1.5, wy - 1.85, 3, 3.7);
      g.fillStyle = '#2c3a42';
      g.fillRect(wx - 1.1, wy - 1.45, 2.2, 2.9);
      continue;
    }
    soft(g, wx, wy, 4.4, 4, '#ffb84d', 0.36, 1.5);
    g.fillStyle = '#4a3628';
    g.fillRect(wx - 1.6, wy - 1.95, 3.2, 3.9);
    const lamp = g.createRadialGradient(wx, wy + 0.5, 0.2, wx, wy, 2.4);
    lamp.addColorStop(0, '#fff0b8');
    lamp.addColorStop(1, '#f3a53c');
    g.fillStyle = lamp;
    g.fillRect(wx - 1.25, wy - 1.6, 2.5, 3.2);
    g.fillStyle = '#5b4230';
    g.fillRect(wx - 0.13, wy - 1.6, 0.26, 3.2);
    g.fillRect(wx - 1.25, wy - 0.13, 2.5, 0.26);
  }
  for (let bx = x + 1; bx < x + w; bx += 2.1) dab(g, bx, y - h + 0.35, 0.8, 0.8, 0, '#4a382a', 0.95);
  const top = y - h;
  const roof = outline([[x - 0.8, top + 0.3], [x - 0.7, top - 1.0], [x + 1.4, top - 2.6], [x + w * 0.5, top - 3.0], [x + w + 1.2, top - 3.0], [x + w + side + 0.5, top - 2.2], [x + w + side + 0.5, top - 1.0], [x + w + 0.8, top + 0.2], [x + w * 0.5, top + 0.5]]);
  form(g, roof.path, [x - 1, top - 3, x + w + side, top + 0.5], { base: '#dbe6f4', light: '#ffffff', lightAt: [0.25, 0.3], shade: '#8ba3c6', shadeFrom: [0.35, 0], shadeTo: [1, 1], shadeAlpha: 0.9, ...o.roof });
}

/** A stepped village of Hewraman in the snow, each roof the yard of the house above it. */
function village(g) {
  sky(g, [[0, '#14304f'], [0.45, '#2f5a80'], [0.8, '#7da2bd']], 11);
  stars(g, 4, 90, 60);
  mountains(g, 23, { y: 58, high: 40, wide: 60, base: '#5a7596', shade: '#49668c', light: '#86a3c0', snow: 40, snowShade: '#6f8fb8', snowLight: '#e4eefa', haze: '#7f9fbb', hazeAlpha: 0.55, to: 90 });
  // the slope the village stands on, falling from the right
  land(g, 31, [92, 82, 70, 58, 47, 38, 31, 27], { base: '#a9bfdb', light: '#dfeaf8', shade: '#6d89b3', flat: true, strokes: 600 });
  for (const [x, y, h, s] of [[34, 84, 15, 5], [172, 32, 16, 8]]) boughs(g, x, y, h, s, '#4b4a55', (ex, ey) => soft(g, ex, ey - 0.3, 0.6, 0.35, '#ffffff', 0.85, 0.15));
  // rows from the top down, each following the slope and stepping where the ground does
  const r = rng(61);
  let seed = 60;
  const rows = [[104, 164, 45], [88, 172, 55.5], [72, 178, 66.5], [54, 182, 78], [36, 184, 90], [18, 186, 103]];
  for (const [from, to, y0] of rows) {
    const row = [];
    for (let x = from; x < to - 8; ) {
      const w = 13 + r() * 12;
      row.push([x, y0 - (x - 100) * 0.055 + (r() - 0.5) * 2.6, Math.min(w, to - x), 9.4 + r() * 3.6 + (y0 > 85 ? 1.2 : 0)]);
      x += w + 2.7 + (r() < 0.2 ? 5 : 0);
    }
    for (const [x, y, w, h] of row) house(g, x, y, w, h, seed++, { door: seed % 3 === 0 ? 0 : seed % 7 === 0 ? 1 : undefined });
  }
  land(g, 77, [104, 106, 108, 108, 107, 107, 106, 104], { base: '#c3d3e8', light: '#f4f9ff', shade: '#8199c0', flat: true, strokes: 260 });
  boughs(g, 14, 114, 40, 14, '#3f3d48', (ex, ey) => soft(g, ex, ey - 0.3, 0.9, 0.5, '#ffffff', 0.9, 0.2));
  for (const [x, y, k] of [[118, 34, 1], [96, 54, 0.8], [140, 55, 0.7]]) for (let i = 0; i < 9; i++) soft(g, x + Math.sin(i * 0.8) * 1.6 + i * 1.1, y - i * 3.2 * k, 1.1 + i * 0.42, 1.4 + i * 0.4, '#dfe8f1', 0.36 - i * 0.032, 0.7);
  snowfall(g, 9, 170);
}

/** The longest night: pomegranate, watermelon and walnuts by lamplight, snow at the window. */
function longestNight(g) {
  const wall = g.createLinearGradient(0, 0, 0, 90);
  wall.addColorStop(0, '#5c3d2c');
  wall.addColorStop(1, '#8d5f3c');
  g.fillStyle = wall;
  g.fillRect(0, 0, W, H);
  const r = rng(211);
  for (let i = 0; i < 260; i++) dab(g, r() * W, r() * 84, 5 + r() * 12, 1.4 + r() * 2.4, (r() - 0.5) * 0.7, r() < 0.5 ? '#c08a58' : '#3a2419', 0.13);
  soft(g, 138, 52, 56, 46, '#ffb455', 0.5, 16);
  // the window on the night
  g.save();
  g.beginPath();
  g.rect(18, 10, 66, 48);
  g.clip();
  sky(g, [[0, '#0f2743'], [0.5, '#2c5580']], 5);
  stars(g, 31, 120, 40);
  form(g, P('M 41.6 16.4 A 6.2 6.2 0 1 0 44.8 24.2 A 4.9 4.9 0 1 1 41.6 16.4 Z'), [32, 15, 45, 29], { base: '#f3eed8', light: '#ffffff', lightAt: [0.2, 0.5] });
  mountains(g, 391, { y: 50, high: 22, wide: 26, base: '#54749a', shade: '#456690', light: '#88a6c6', snow: 30, snowShade: '#6d8db8', snowLight: '#dfeafa', to: 62 });
  land(g, 393, [54, 53, 52, 53, 54, 54, 53, 53], { base: '#b7cae4', light: '#eaf2fd', shade: '#7f9ac3', flat: true, strokes: 100 });
  snowfall(g, 37, 110);
  g.restore();
  form(g, P('M 13 6 L 89 6 L 84 10 L 18 10 Z M 13 6 L 18 10 L 18 58 L 13 63 Z'), [13, 6, 89, 63], { base: '#4d321f', shade: '#2a190f' });
  form(g, P('M 89 6 L 84 10 L 84 58 L 89 63 Z'), [84, 6, 89, 63], { base: '#c08a55', light: '#f3c284' });
  form(g, P('M 13 63 L 18 58 L 84 58 L 89 63 Z'), [13, 58, 89, 63], { base: '#c9935a', light: '#ffd596', lightAt: [0.9, 0.5], shade: '#7a5330' });
  for (const d of ['M 18 10 L 84 10 L 84 12.6 L 18 12.6 Z', 'M 18 55.4 L 84 55.4 L 84 58 L 18 58 Z', 'M 18 10 L 20.6 10 L 20.6 58 L 18 58 Z', 'M 81.4 10 L 84 10 L 84 58 L 81.4 58 Z', 'M 49.7 10 L 52.3 10 L 52.3 58 L 49.7 58 Z', 'M 18 32 L 84 32 L 84 34.2 L 18 34.2 Z']) form(g, P(d), [18, 10, 84, 58], { base: '#6b472a', light: '#b27d4c', lightAt: [1, 0.6], shade: '#3b2515' });
  // the cloth on the low table
  form(g, P('M -4 82 L 184 80 L 184 124 L -4 124 Z'), [0, 80, W, H], { base: '#a33a2c', light: '#ef8d5e', lightAt: [0.76, 0.12], lightSize: 0.5, shade: '#571d1c', shadeFrom: [0.5, 0.2], shadeTo: [0.2, 1] });
  for (const [y, c, w] of [[88, '#ead7b0', 0.9], [90.4, '#23405a', 1.8], [92.8, '#ead7b0', 0.9]]) line(g, [[-2, y], [W + 2, y - 2]], w, c, 0.95);
  for (let x = 0, i = 0; x < W + 10; x += 15, i++) form(g, P(`M ${x} 121 l 7.5 -6 l 7.5 6 l -7.5 6 Z`), [x, 115, x + 15, 127], { base: i % 2 ? '#d9973a' : '#ead7b0' });
  // the oil lamp
  soft(g, 141, 91, 16, 3, '#3a1510', 0.55, 1.4);
  form(g, P('M 130 90 C 130 84 134 82.4 141 82.4 C 148 82.4 152 84 152 90 C 148 92.4 134 92.4 130 90 Z'), [130, 82, 152, 92], { base: '#b98a3c', light: '#ffe09a', lightAt: [0.35, 0.2], shade: '#6b4a1c' });
  form(g, P('M 133 83 C 131 76 135 73 141 73 C 147 73 151 76 149 83 Z'), [132, 73, 150, 83], { base: '#cfa04a', light: '#fff0ba', lightAt: [0.35, 0.3], shade: '#7a5420' });
  form(g, P('M 135.4 73.4 L 146.6 73.4 L 145.4 69.6 L 136.6 69.6 Z'), [135, 69, 147, 74], { base: '#a0732e', light: '#e9c375', shade: '#5f4018' });
  soft(g, 141, 57, 17, 20, '#ffd27a', 0.5, 7);
  const chimney = P('M 136.8 69.6 C 133.4 63 133.2 57 137 51 L 137.6 38 L 144.4 38 L 145 51 C 148.8 57 148.6 63 145.2 69.6 Z');
  g.save();
  g.globalAlpha = 0.4;
  g.fillStyle = '#fff1cd';
  g.fill(chimney);
  g.globalAlpha = 0.85;
  g.strokeStyle = '#ffeebd';
  g.lineWidth = 0.5;
  g.stroke(chimney);
  g.restore();
  taper(g, [[141, 69], [137.6, 64], [142.6, 58.6], [141, 51.6]], [2.4, 5, 0.1], '#f8a437');
  taper(g, [[141, 69], [139.2, 65], [142, 61], [141, 56.4]], [1.8, 3, 0.1], '#fff3c4');
  line(g, [[138.2, 48], [137.8, 44], [138.2, 40]], 0.5, '#ffffff', 0.8);
  // what the night is known for
  soft(g, 40, 112, 27, 3.6, '#3a1510', 0.55, 1.8);
  melonSlice(g, 40, 110, 24);
  soft(g, 96, 113, 17, 3.2, '#3a1510', 0.55, 1.6);
  pomegranate(g, 88, 100, 12.5, true, true);
  pomegranate(g, 109, 103, 10, false, true);
  soft(g, 158, 114, 19, 3, '#3a1510', 0.55, 1.6);
  form(g, outline([[140, 101.6], [147, 98.8], [157, 98], [167, 98.8], [174, 101.6], [167, 104.6], [157, 105.6], [147, 104.6]]).path, [140, 98, 174, 106], { base: '#1c4442', light: '#3f7d74', lightAt: [0.8, 0.2], shade: '#0f2a2a' });
  // the nuts heaped in it row on row, each lying in the hollow between two beneath
  for (const [y, xs] of [[94, [157.4]], [96.6, [153.4, 161.2]], [99.6, [149.4, 157, 164.8]], [102.6, [145.8, 153, 160.6, 168]]]) xs.forEach((x, i) => walnut(g, x, y, 4.3, [0.3, -0.5, 0.9, -0.2][(i + Math.round(y)) % 4]));
  form(g, P('M 140 101.6 C 142.6 111 149 114.6 157 114.6 C 165 114.6 171.4 111 174 101.6 C 168 105.6 146 105.6 140 101.6 Z'), [140, 101, 174, 115], { base: '#3f7d74', light: '#a5d6c2', lightAt: [0.3, 0.15], shade: '#1c4442' });
  line(g, [[142.6, 106], [157, 110.4], [171.4, 106]], 0.9, '#ead7b0', 0.9);
  soft(g, 132, 115, 5, 1.2, '#3a1510', 0.55, 0.8);
  walnut(g, 131, 111.6, 3.9, 0.9);
  // warm light over everything near the lamp, the corners going dark
  g.save();
  const glow = g.createRadialGradient(141, 60, 8, 118, 72, 128);
  glow.addColorStop(0, 'rgba(255, 196, 104, 0.2)');
  glow.addColorStop(0.5, 'rgba(255, 176, 88, 0)');
  glow.addColorStop(1, 'rgba(24, 12, 20, 0.5)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  g.restore();
}

/** A slice of watermelon standing on its rind. */
function melonSlice(g, x, y, k) {
  const arc = (f) => `M ${x - k * f} ${y - k * 0.62} C ${x - k * f * 0.92} ${y - k * 0.62 + k * f * 0.88} ${x + k * f * 0.92} ${y - k * 0.62 + k * f * 0.88} ${x + k * f} ${y - k * 0.62} Z`;
  form(g, P(arc(1)), [x - k, y - k * 0.62, x + k, y + k * 0.1], { base: '#3f7a3a', light: '#8fc065', shade: '#183f24' });
  form(g, P(arc(0.93)), [x - k, y - k * 0.62, x + k, y], { base: '#e9f0c6' });
  const flesh = P(arc(0.85));
  form(g, flesh, [x - k, y - k * 0.62, x + k, y], { base: '#e2483c', light: '#ff9a78', lightAt: [0.65, 0.05], lightSize: 0.6, shade: '#a82a2a' });
  g.save();
  g.clip(flesh);
  const r = rng(6);
  for (let i = 0; i < 160; i++) dab(g, x + (r() - 0.5) * k * 1.8, y - r() * k * 0.62, k * 0.06, k * 0.026, r() * 3, r() < 0.55 ? '#ffb59c' : '#b92f2c', 0.35);
  g.restore();
  for (const [a, b] of [[-0.56, -0.5], [-0.3, -0.5], [0, -0.5], [0.3, -0.5], [0.56, -0.5], [-0.42, -0.36], [-0.15, -0.34], [0.15, -0.34], [0.42, -0.36], [-0.24, -0.2], [0, -0.18], [0.24, -0.2]]) {
    dab(g, x + a * k, y + b * k, k * 0.075, k * 0.045, 1.57 - a, '#23160f');
    dab(g, x + a * k - 0.2, y + b * k - 0.2, k * 0.026, k * 0.014, 1.57, '#a58b76', 0.9);
  }
}

/** Every card, by the name it goes by in shared/src/garden-postcards.ts. */
export const POSTCARDS = {
  oven,
  partridge: partridges,
  narcissus: narcissusField,
  wool,
  newroz,
  storks,
  rhubarb,
  bridge,
  swallow,
  fish,
  tent,
  fireflies,
  wheat,
  pastures,
  melons,
  beeEater,
  grapes,
  citadel,
  pomegranates,
  squirrel,
  cranes,
  olives,
  village,
  longestNight,
};
