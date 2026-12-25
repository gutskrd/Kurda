// What Hevalo asks for out of a garden, painted by itself and large, for the bubble over him, for his card and for the moment it
// is handed over: a posy of each flower, tied with red wool, a few of each fruit, and a jar of honey. The flowers are the
// ones in the planters, so what he asks for looks like what stands there.
import { rng, soft, stroke, curve, wobblyEllipse, gouache, trace } from './painter.js';
import { layerOf, contour, warmth, leaf, cabbageHead } from './trees.js';
import { pumpkinBody } from './items.js';
import { shape } from './well.js';
import {
  stem, blade, petal, poppy, narcissusFlower, irisFlower, daisy, bell, rose, tulip, sunflower, spike,
  RED, PINK, LINE, FOLIAGE, ROSE_LEAF, GREY_LEAF, BLADE_LEAF, LAVENDER_LEAF,
} from './flowers.js';

const WOOL = '#a8382c';
/** Where the wool ties the stems, up from their ends. */
const TIE = -22;

/** Paints something about a point, larger than it was made. */
function large(g, x, y, k, paint) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  paint();
  g.restore();
}

/** The wool round the stems, as round the sheaf of wheat. */
function tied(ctx) {
  for (const dy of [-1.8, 0, 1.8]) stroke(ctx, curve(-5, TIE + dy, 0, TIE + dy + 1.6, 5, TIE + dy, 8), WOOL, 1.6);
  stroke(ctx, curve(1, TIE + 1, 6, TIE + 4, 8.4, TIE + 9.4, 8), WOOL, 1.3);
  stroke(ctx, curve(0, TIE + 1, 1.8, TIE + 7, 0.8, TIE + 11.4, 8), WOOL, 1.3);
}

/**
 * A posy: `heads` are the flowers, back to front, each where it stands over the tie; `green` its leaves, and `head` paints one
 * flower at a point.
 */
const posy = ({ heads, line, stalk, width = 1.5, green, head }) => (ctx) => {
  soft(ctx, 1, -1, 13, 4, '#4a3320', 0.28, 1.6);
  const [c, g] = layerOf(ctx);
  const r = rng(700);
  for (const [x] of heads) stem(g, x * 0.14, TIE, -x * 0.42, -1 - Math.abs(x) * 0.05, 0, width, stalk);
  green(g, r);
  for (const [x, y] of heads) stem(g, x * 0.14, TIE, x, y, -x * 0.28, width, stalk);
  heads.forEach(([x, y], i) => head(g, x, y, r, i));
  warmth(g, [-28, -88, 28, 0]);
  contour(ctx, c, line, 0.7, 0.6);
  tied(ctx);
};

/** Leaves standing round a posy: long blades, or broad ones along the stems. */
const blades = (ramp, list) => (g) => {
  for (const [a, len, w] of list) blade(g, a * 6, TIE + 2, len, -Math.PI / 2 + a, a * 7, w, ramp(0.38), ramp(0.7));
};
const leaves = (ramp, list, wide = 0.5) => (g) => {
  for (const [x, y, len, a] of list) leaf(g, x, y, len, a, wide, ramp(0.4), ramp(0.74));
};
const UP = -Math.PI / 2;
const RUFF = [[-4, -30, 19, UP - 1.15], [4, -30, 19, UP + 1.15], [-6, -36, 20, UP - 0.72], [6, -36, 20, UP + 0.72], [0, -34, 19, UP - 0.2], [2, -32, 17, UP + 0.3]];

const POSIES = {
  daisies: posy({
    line: LINE, stalk: '#5b9441', green: leaves(FOLIAGE, RUFF),
    heads: [[-9, -78], [9, -79], [-20, -66], [1, -66], [20, -67], [-11, -55], [11, -54], [-23, -50], [23, -50], [0, -45]],
    head: (g, x, y) => large(g, x, y, 7.6, () => daisy(g, 0, 0, 1.2, 0.9)),
  }),
  poppies: posy({
    line: '#3a1a12', stalk: '#6f9a52', green: leaves(GREY_LEAF, RUFF, 0.36),
    heads: [[-2, -80], [19, -72], [-19, -67], [6, -60], [-12, -47], [18, -50]],
    head: (g, x, y, r, i) => (i === 0 ? large(g, x, y, 4.4, () => petal(g, 0, 0, 0.95, 1.4, 0.15, '#a7b98a', '#5f7d48')) : large(g, x, y, 4.3, () => poppy(g, 0, 0, 2.5, r))),
  }),
  tulips: posy({
    line: '#3a1a12', stalk: '#4f8a3a', width: 2, green: blades(FOLIAGE, [[-0.62, 42, 4.6], [0.62, 42, 4.6], [-0.3, 50, 4.4], [0.34, 48, 4.4], [0.02, 40, 4.4]]),
    heads: [[-8, -74], [10, -76], [-21, -62], [2, -61], [22, -63], [-11, -48], [12, -48]],
    head: (g, x, y, r, i) => large(g, x, y, 5, () => tulip(g, 0, 0, 2.05, i % 3 === 1 ? PINK : RED)),
  }),
  narcissus: posy({
    line: LINE, stalk: '#4f8a5e', width: 1.8, green: blades(BLADE_LEAF, [[-0.55, 48, 3], [0.55, 48, 3], [-0.28, 56, 3], [0.3, 55, 3], [0, 50, 3]]),
    heads: [[-9, -76], [10, -75], [-20, -61], [2, -61], [21, -60], [-10, -46], [11, -46]],
    head: (g, x, y, r) => large(g, x, y, 6.2, () => narcissusFlower(g, 0, 0, 1.75, r() * Math.PI)),
  }),
  lavender: posy({
    line: '#2a2238', stalk: '#7d9a6e', width: 0.9, green: leaves(LAVENDER_LEAF, [[-3, -26, 15, UP - 0.8], [3, -26, 15, UP + 0.8], [-1, -28, 16, UP - 0.3], [2, -28, 16, UP + 0.35]], 0.24),
    heads: [[-6, -70], [6, -71], [-16, -66], [16, -66], [0, -66], [-24, -57], [24, -57], [-11, -57], [11, -57], [-18, -48], [18, -48], [-5, -50], [6, -50]],
    head: (g, x, y) => large(g, x * 0.14, TIE, 3.6, () => spike(g, 0, 0, (x * 0.86) / 3.6, (y - TIE - 6) / 3.6)),
  }),
  irises: posy({
    line: '#24183a', stalk: '#4b7f5c', width: 2, green: blades(BLADE_LEAF, [[-0.5, 50, 4.2], [0.5, 50, 4.2], [-0.24, 58, 4], [0.24, 56, 4]]),
    heads: [[0, -72], [-17, -57], [17, -56], [1, -45]],
    head: (g, x, y) => large(g, x, y, 4.6, () => irisFlower(g, 0, 0, 2.5)),
  }),
  sunflowers: posy({
    line: '#3a2410', stalk: '#4f7f2e', width: 2.8, green: leaves(FOLIAGE, [[-3, -32, 22, UP - 1.2], [3, -32, 22, UP + 1.2], [-4, -40, 22, UP - 0.75], [4, -40, 22, UP + 0.75], [0, -34, 18, UP]], 0.62),
    heads: [[1, -73], [-16, -53], [17, -52]],
    head: (g, x, y) => large(g, x, y, 3.6, () => sunflower(g, 0, 0, 3.8)),
  }),
  roses: posy({
    line: '#1a3420', stalk: '#3f7a3c', width: 1.9, green: leaves(ROSE_LEAF, RUFF, 0.58),
    heads: [[-9, -74], [11, -73], [-20, -58], [1, -58], [21, -57], [-9, -44], [12, -43]],
    head: (g, x, y, r, i) => {
      const [base, light, dark] = i % 3 === 1 ? ['#e2668a', '#ffb3c6', '#9c2d4e'] : ['#c21f35', '#ff6b78', '#6e0a1a'];
      large(g, x, y, 5, () => rose(g, 0, 0, 2.05, base, light, dark, r() * Math.PI));
    },
  }),
  crownImperials: posy({
    line: '#3a2410', stalk: '#4d7a3a', width: 2.6, green: leaves(FOLIAGE, [[-3, -30, 20, UP - 1], [3, -30, 20, UP + 1], [-2, -36, 18, UP - 0.55], [3, -36, 18, UP + 0.6]], 0.26),
    heads: [[0, -76], [-17, -60], [17, -59]],
    head: (g, x, y, r, i) => large(g, x, y, 3.5, () => {
      const [base, light, dark] = [['#e06a22', '#ffb262', '#8f3110'], ['#f1b02a', '#ffe48a', '#a8660e'], ['#d6421f', '#ff8a5a', '#80200e']][i];
      for (const a of [-2.2, -0.9, 3.4, 0.35, 2.3, 1.1]) {
        const [bx, by] = [Math.cos(a) * 2.3, Math.sin(a) * 0.9 + 2.1];
        stem(g, 0, 0, bx, by - 1, 0, 0.32, '#5a7f3a');
        bell(g, bx, by, 1.95, base, light, dark);
      }
      for (let k = 0; k < 9; k++) leaf(g, 0, -0.2, 2.8 + r() * 1.2, UP + (k / 8 - 0.5) * 2.2 + (r() - 0.5) * 0.2, 0.3, FOLIAGE(0.45), FOLIAGE(0.8));
    }),
  }),
};

// ---- fruit ----

const ground = (ctx, x, y, rx, ry) => soft(ctx, x, y, rx, ry, '#4a3320', 0.3, 2);

/** One round fruit, its light from the upper left. */
function round(ctx, x, y, rx, ry, seed, { base, light, shade, rim }) {
  gouache(ctx, wobblyEllipse(x, y, rx, ry, seed, 0.025, 48), { base, light, lightAt: [0.3, 0.28], lightSize: 0.6, shade, shadeAlpha: 0.7, rim, rimWidth: 1.2, rimSoft: 0.5, rimAlpha: 0.75 });
  soft(ctx, x - rx * 0.4, y - ry * 0.46, rx * 0.2, ry * 0.13, '#fffaf0', 0.85, 0.7);
}

function goodTomatoes(ctx) {
  const red = { base: '#d8342a', light: '#ff927a', shade: '#8e1d16', rim: '#7a1a14' };
  ground(ctx, 1, 0, 30, 8);
  [[1, -30, 15.5, 14.4], [-15.5, -14, 16, 14.8], [16, -13, 16.4, 15]].forEach(([x, y, rx, ry], i) => {
    round(ctx, x, y, rx, ry, 710 + i, red);
    const top = y - ry * 0.72;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.3 + i * 0.5;
      stroke(ctx, curve(x, top, x + Math.cos(a) * 4.4, top + Math.sin(a) * 1.8 - 1.4, x + Math.cos(a) * 8.6, top + Math.sin(a) * 4.4 + 1, 8), k % 2 ? '#3f8a34' : '#5da646', 2);
    }
    stroke(ctx, curve(x, top, x + 0.6, top - 4, x + 2.8, top - 6.4, 6), '#3f7a2e', 1.9);
  });
}

function goodCabbage(ctx) {
  ground(ctx, 1, 0, 28, 8);
  const [c, g] = layerOf(ctx);
  large(g, 0, -14, 4.5, () => cabbageHead(g, 0, 0, 5.6, 43));
  warmth(g, [-30, -50, 30, 4]);
  contour(ctx, c, '#1d3a1e', 0.7, 0.6);
}

function goodPumpkin(ctx) {
  ground(ctx, 1, 0, 30, 8);
  ctx.scale(2.3, 2.3);
  pumpkinBody(ctx);
}

/** Three mulberries on their stalks, each a long heap of small round drupes, under two leaves. */
function goodMulberries(ctx) {
  ground(ctx, 0, 0, 24, 6);
  const berry = (x, y, tilt, size) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(size, size);
    const [RX, RY] = [8.6, 14.6];
    gouache(ctx, wobblyEllipse(0, 0, RX, RY, 731, 0.02, 40), { base: '#3a0a22' });
    const drupes = [];
    for (let row = 0; row < 9; row++) {
      const v = -RY + 1.2 + row * 3.3;
      const half = RX * Math.sqrt(Math.max(0.06, 1 - (v / (RY + 1)) ** 2));
      const n = Math.max(1, Math.round(half / 1.75));
      for (let k = 0; k < n; k++) drupes.push([n === 1 ? 0 : -half + (k * 2 * half) / (n - 1) + (row % 2 ? 0.5 : -0.5), v]);
    }
    // the ones at the edges lie further back than those facing us
    drupes.sort((p, q) => Math.abs(q[0]) - Math.abs(p[0]));
    drupes.forEach(([u, v], i) => round(ctx, u, v, 2.7, 2.6, 740 + (i % 9), u - v * 0.3 < 1.5
      ? { base: '#93285a', light: '#f08cab', shade: '#5a1238', rim: '#33091f' }
      : { base: '#6a1a41', light: '#b84f78', shade: '#3d0b26', rim: '#290618' }));
    ctx.restore();
  };
  const top = [1, -60];
  stroke(ctx, curve(0, -44, 0, -52, ...top, 8), '#5d7f35', 1.8);
  berry(1, -34, 0.03, 0.88);
  stroke(ctx, curve(-15, -30, -13, -52, ...top, 10), '#5d7f35', 1.8);
  stroke(ctx, curve(15, -30, 14, -50, ...top, 10), '#5d7f35', 1.8);
  berry(-13.6, -16, 0.13, 1.08);
  berry(13.6, -15.4, -0.12, 1.08);
  const [c, g] = layerOf(ctx);
  leaf(g, ...top, 29, -0.3, 0.62, FOLIAGE(0.42), FOLIAGE(0.76));
  leaf(g, ...top, 25, Math.PI + 0.42, 0.62, FOLIAGE(0.36), FOLIAGE(0.7));
  contour(ctx, c, LINE, 0.6, 0.6);
}

function goodApples(ctx) {
  const red = { base: '#cf2f2a', light: '#ff9a72', shade: '#83151b', rim: '#6d1216' };
  ground(ctx, 1, 0, 31, 8);
  [[-14.5, -19, 17, 16.6], [15.5, -15.6, 17, 16.2]].forEach(([x, y, rx, ry], i) => {
    round(ctx, x, y, rx, ry, 750 + i, red);
    // the hollow at the stalk
    soft(ctx, x + 0.6, y - ry * 0.74, rx * 0.36, ry * 0.15, '#5f1014', 0.75, 1);
    stroke(ctx, curve(x + 0.6, y - ry * 0.72, x + 0.2, y - ry * 1.05, x + 3.6, y - ry * 1.36, 8), '#5b3a1d', 2.1);
  });
  const [c, g] = layerOf(ctx);
  leaf(g, -12, -40, 19, -0.42, 0.6, FOLIAGE(0.42), FOLIAGE(0.78));
  contour(ctx, c, LINE, 0.6, 0.6);
}

/** A pomegranate whole, and a half broken open on its seeds. */
function goodPomegranates(ctx) {
  const skin = { base: '#c5303a', light: '#ff9a84', shade: '#7c1424', rim: '#64101e' };
  ground(ctx, 1, 0, 32, 8);
  const [wx, wy] = [-11, -25];
  shape(ctx, [[wx - 5.6, wy - 16], [wx - 7.4, wy - 26], [wx - 2.8, wy - 21.4], [wx, wy - 27.6], [wx + 2.8, wy - 21.4], [wx + 7.4, wy - 26], [wx + 5.6, wy - 16]]);
  ctx.fillStyle = '#a32433';
  ctx.fill();
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = '#64101e';
  ctx.stroke();
  round(ctx, wx, wy, 20, 19, 760, skin);
  const [hx, hy] = [15, -15];
  round(ctx, hx, hy, 17.4, 16.2, 761, skin);
  const open = wobblyEllipse(hx - 1, hy - 0.6, 14, 12.8, 762, 0.035, 40);
  gouache(ctx, open, { base: '#f7e2b4', light: '#fff5d8', rim: '#c79a5a', rimWidth: 1.2, rimSoft: 0.5 });
  ctx.save();
  trace(ctx, open);
  ctx.clip();
  // the seeds lie in chambers, with pale skin between them
  const r = rng(763);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i <= row; i++) {
        const d = 4.4 + row * 3.3;
        const b = a + (i - row / 2) * 0.36;
        const [x, y] = [hx - 1 + Math.cos(b) * d, hy - 0.6 + Math.sin(b) * d * 0.92];
        gouache(ctx, wobblyEllipse(x, y, 2 + r() * 0.3, 1.7, 5 + i, 0.05, 14, b), { base: '#c0182f', light: '#ff8a92', lightAt: [0.3, 0.3], lightSize: 0.6, rim: '#7c0c1e', rimWidth: 0.5, rimSoft: 0.2 });
      }
    }
  }
  ctx.restore();
}

/** A jar of honey under a cloth, a piece of comb before it. */
function goodHoney(ctx) {
  ground(ctx, 2, 0, 28, 7);
  const jar = [...curve(-15, -46, -20.5, -43, -20.5, -36, 8), ...curve(-20.5, -36, -21, -16, -19.4, -4, 8), ...curve(-19.4, -4, 0, 5.4, 19.4, -4, 12), ...curve(19.4, -4, 21, -16, 20.5, -36, 8), ...curve(20.5, -36, 20.5, -43, 15, -46, 8)];
  gouache(ctx, jar, { base: '#e59a1f', light: '#ffd978', lightAt: [0.28, 0.42], lightSize: 0.62, shade: '#a4560e', shadeAlpha: 0.75, rim: '#7c4310', rimWidth: 1.4, rimSoft: 0.5, rimAlpha: 0.8 });
  ctx.save();
  trace(ctx, jar);
  ctx.clip();
  // the glass over the honey: a clear band at the neck and one long light down its left
  soft(ctx, 0, -43, 20, 3.4, '#fff3cf', 0.7, 0.8);
  stroke(ctx, curve(-15, -36, -16.4, -20, -14.6, -8, 12), '#fff6da', 3);
  ctx.restore();
  // the cloth over its mouth, tied with wool, with the same woven diamonds as the flour's sack
  const cloth = [...curve(-17, -47, -14, -62, 0, -62.4, 12), ...curve(0, -62.4, 14, -62, 17, -47, 12), ...curve(17, -47, 22, -43, 23, -39.6, 6), ...curve(23, -39.6, 0, -33.6, -23, -39.6, 14), ...curve(-23, -39.6, -22, -43, -17, -47, 6)];
  gouache(ctx, cloth, { base: '#ecdcb6', light: '#fff8e2', lightAt: [0.32, 0.25], shade: '#ab8f60', shadeAlpha: 0.6, rim: '#7a5c34', rimWidth: 1, rimSoft: 0.4, rimAlpha: 0.75 });
  for (const [x, lean] of [[-9, -5], [0, 0], [9, 5]]) stroke(ctx, curve(x * 0.7, -45, x, -42, x + lean * 0.6, -38, 6), '#a98d5c', 0.9);
  for (const dy of [-0.9, 0.9]) stroke(ctx, curve(-17, -47 + dy, 0, -42.6 + dy, 17, -47 + dy, 12), WOOL, 1.7);
  for (let i = 0; i < 5; i++) {
    const [x, y] = [-10 + i * 5, -53 - Math.sin((i / 4) * Math.PI) * 2.6];
    shape(ctx, [[x - 1.7, y], [x, y - 1.7], [x + 1.7, y], [x, y + 1.7]]);
    ctx.fillStyle = WOOL;
    ctx.fill();
  }
  // the comb
  const comb = [[-1, -5], [5, -19], [24, -20.4], [30, -8], [24, 1.6], [6, 2.4]];
  gouache(ctx, comb, { base: '#e8a42c', light: '#ffe08a', lightAt: [0.3, 0.3], shade: '#a8600f', shadeAlpha: 0.55, rim: '#7c4310', rimWidth: 1.2, rimSoft: 0.4, rimAlpha: 0.85 });
  ctx.save();
  trace(ctx, comb);
  ctx.clip();
  for (let row = 0; row < 5; row++) {
    for (let k = 0; k < 7; k++) {
      const [x, y] = [-2 + k * 5.4 + (row % 2) * 2.7, -18.6 + row * 4.7];
      ctx.beginPath();
      for (let s = 0; s < 6; s++) ctx.lineTo(x + Math.sin((s / 6) * Math.PI * 2) * 2.7, y - Math.cos((s / 6) * Math.PI * 2) * 2.7);
      ctx.closePath();
      ctx.fillStyle = (row + k) % 3 ? '#c9780f' : '#f6bf45';
      ctx.fill();
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = '#ffe6a0';
      ctx.stroke();
    }
  }
  ctx.restore();
}

const FRUIT = { tomatoes: goodTomatoes, cabbage: goodCabbage, pumpkin: goodPumpkin, tu: goodMulberries, apple: goodApples, hinar: goodPomegranates, beehive: goodHoney };

/** By the kind that gives it. They stand on no square, so they cast no shadow. */
export const GIVE_PICTURES = Object.fromEntries(Object.entries({ ...POSIES, ...FRUIT }).map(([kind, paint]) => [`good-${kind}`, Object.assign(paint, { flat: true })]));
