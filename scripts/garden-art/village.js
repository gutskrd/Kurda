// What the village sends back with its cart and nobody can buy: a butter churn hung from three poles, a hand mill, and a
// bride's chest. Each stands on a square of the garden, its foot at the square's middle.
import { block, face, iso, material, onFace } from './iso.js';
import { curve, dense, gouache, rng, soft, stroke, wobblyEllipse } from './painter.js';

const INK = 'rgba(58, 32, 14, 0.75)';
const RED = '#a8382c';
const CREAM = '#efe2c0';
const TEAL = '#2f5b56';

function shape(g, pts) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

function inked(g, fill, width = 0.2) {
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.stroke();
}

/** A peeled pole between two points, lit along its left. */
function pole(g, a, b, width = 1.5, tone = '#a87444') {
  stroke(g, [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b], '#4d3019', width + 0.4);
  stroke(g, [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b], tone, width);
  stroke(g, [[a[0] - width * 0.22, a[1]], [b[0] - width * 0.22, b[1]]], '#dcae74', width * 0.28, 0.8);
}

/** A few turns of red wool round a place. */
function binding(g, x, y, w, n = 3) {
  for (let i = 0; i < n; i++) {
    stroke(g, curve(x - w, y + i * 0.8, x, y + 0.5 + i * 0.8, x + w, y + i * 0.8, 6), '#6e1f18', 1);
    stroke(g, curve(x - w, y + i * 0.8, x, y + 0.5 + i * 0.8, x + w, y + i * 0.8, 6), RED, 0.72);
  }
}

/** A round wooden bowl with something heaped in it. */
function bowl(g, x, y, k, heap) {
  soft(g, x + 0.5, y + 0.1, 4.2 * k, 1.1 * k, '#173d17', 0.4, 0.4);
  gouache(g, [...curve(x - 4 * k, y - 2.6 * k, x - 3 * k, y + 0.4 * k, x, y + 0.4 * k, 8), ...curve(x, y + 0.4 * k, x + 3 * k, y + 0.4 * k, x + 4 * k, y - 2.6 * k, 8)], { base: '#a06d3c', light: '#d09a60', lightAt: [0.25, 0.3], shade: '#5e3b21', rim: '#4d3019', rimWidth: 0.5, rimSoft: 0.2 });
  gouache(g, wobblyEllipse(x, y - 2.6 * k, 4 * k, 1.25 * k, 3, 0.01, 30), { base: '#7a5030', rim: '#4d3019', rimWidth: 0.45, rimSoft: 0.15 });
  heap(x, y - 2.6 * k);
}

/** Butter is made in a goatskin swung between three poles: the poles tied at the top, the skin on its two ropes, a bowl of butter beside it. */
function churn(g) {
  const top = [0.4, -33];
  const feet = [[-11, 1.2], [12.2, 2.4], [2.6, -5.4]];
  soft(g, 0.5, 0.4, 14, 5, '#173d17', 0.3, 1.2);
  for (const [x, y] of feet) soft(g, x + 0.4, y, 1.7, 0.7, '#173d17', 0.5, 0.3);
  pole(g, feet[2], [top[0] - 0.8, top[1] - 1.2], 1.35, '#8f6039');
  // the skin: plump in the middle, tied off at the neck and at the legs, the hair rubbed smooth
  const [hangL, hangR] = [[-6.6, -19.6], [7.6, -18.8]];
  for (const [x, y] of [hangL, hangR]) {
    stroke(g, curve(top[0], top[1] + 1.5, (x + top[0]) / 2 + (x < 0 ? -0.6 : 0.6), y - 7, x, y, 10), '#6b5130', 0.75);
    stroke(g, curve(top[0], top[1] + 1.5, (x + top[0]) / 2 + (x < 0 ? -0.6 : 0.6), y - 7, x, y, 10), '#cdb07a', 0.42);
  }
  const skin = dense([[-9.2, -20.6], [-6.4, -19.6], [-3.6, -18.4], [0, -17.6], [3.8, -17.8], [6.8, -18.6], [8.8, -18.2], [10.8, -16.8], [9.6, -16], [8.6, -13.6], [5.4, -10], [0.8, -8.6], [-3.8, -10], [-6.8, -14], [-8, -17.2], [-10, -19.2]], 8);
  gouache(g, skin, { base: '#b98a58', light: '#e0b884', lightAt: [0.34, 0.3], lightSize: 0.55, shade: '#6e4626', shadeAlpha: 0.75, rim: '#5e3b21', rimWidth: 0.9, rimSoft: 0.35, rimAlpha: 0.8, mottle: ['#cda272', '#94683c'], mottleSize: 3, seed: 5 });
  const r = rng(71);
  for (let i = 0; i < 16; i++) {
    const [x, y] = [-4.6 + r() * 11, -16.6 + r() * 5.6];
    stroke(g, curve(x, y, x + 0.7, y + 0.25, x + 1.5, y + 0.15, 4), r() < 0.5 ? '#8a5e36' : '#d9ae78', 0.22, 0.5);
  }
  binding(g, -7.6, -20.3, 1.1, 2);
  binding(g, 8.2, -18.2, 1.3, 2);
  // a woven band round its middle, with tassels
  g.save();
  shape(g, skin);
  g.clip();
  stroke(g, curve(0, -18.4, 2, -13, 0.4, -7.6, 12), '#6e1f18', 2.5);
  stroke(g, curve(0, -18.4, 2, -13, 0.4, -7.6, 12), RED, 2.1);
  for (let i = 0; i < 5; i++) {
    const [x, y] = [0.6 + Math.sin((i / 4) * Math.PI) * 0.6, -16.6 + i * 1.9];
    shape(g, [[x - 0.6, y], [x, y - 0.65], [x + 0.6, y], [x, y + 0.65]]);
    g.fillStyle = CREAM;
    g.fill();
  }
  g.restore();
  pole(g, feet[0], [top[0] + 1, top[1] - 1.4], 1.5);
  pole(g, feet[1], [top[0] - 0.7, top[1] - 1.8], 1.5);
  binding(g, top[0], top[1] + 0.4, 1.9, 3);
  bowl(g, -3.6, 4.2, 1.02, (x, y) => {
    gouache(g, [...curve(x - 3.1, y + 0.2, x - 2.6, y - 2.8, x, y - 3, 8), ...curve(x, y - 3, x + 2.6, y - 2.8, x + 3.1, y + 0.2, 8), ...curve(x + 3.1, y + 0.2, x, y + 1.1, x - 3.1, y + 0.2, 8)], { base: '#f3d98a', light: '#fff3c6', lightAt: [0.35, 0.25], shade: '#cfa04a', shadeAlpha: 0.5 });
    stroke(g, curve(x - 1.6, y - 1.7, x, y - 2.3, x + 1.5, y - 1.6, 6), '#d9b45c', 0.3, 0.8);
  });
}

/** The hand mill: two round stones on a woven cloth, a peg to turn the upper by, and the flour that fell round it. */
function quern(g) {
  // the cloth, laid square to the garden
  shape(g, [[-17, -0.4], [0.4, -9.6], [17.4, -0.6], [-0.2, 8.6]]);
  inked(g, RED, 0.3);
  shape(g, [[-14.6, -0.4], [0.4, -8.3], [15, -0.6], [-0.2, 7.3]]);
  g.strokeStyle = CREAM;
  g.lineWidth = 0.8;
  g.stroke();
  shape(g, [[-12.9, -0.4], [0.4, -7.4], [13.3, -0.6], [-0.2, 6.4]]);
  g.strokeStyle = TEAL;
  g.lineWidth = 0.6;
  g.stroke();
  for (const [ax, ay, bx, by] of [[-17, -0.4, -0.2, 8.6], [17.4, -0.6, -0.2, 8.6]]) {
    for (let i = 1; i < 12; i++) {
      const [x, y] = [ax + ((bx - ax) * i) / 12, ay + ((by - ay) * i) / 12];
      stroke(g, [[x, y], [x, y + 1.3]], i % 2 ? CREAM : RED, 0.42);
    }
  }
  soft(g, 1.6, 1.4, 11.4, 5, '#3a130d', 0.45, 0.9);
  gouache(g, wobblyEllipse(0, 0.2, 10.7, 5.2, 9, 0.05, 60), { base: '#f3ecda', light: '#ffffff', lightAt: [0.3, 0.6], shade: '#cfc09c', shadeAlpha: 0.5 });
  const stone = (y, rx, ry, thick, tones) => {
    const side = [...curve(-rx, y, -rx, y + thick * 0.6, -rx * 0.96, y + thick, 4), ...Array.from({ length: 17 }, (_, i) => [-Math.cos((i / 16) * Math.PI) * rx * 0.98, y + thick + Math.sin((i / 16) * Math.PI) * ry]), ...curve(rx * 0.96, y + thick, rx, y + thick * 0.6, rx, y, 4)];
    gouache(g, side, { base: tones[0], light: tones[1], lightAt: [0.2, 0.4], lightSize: 0.6, shade: tones[2], shadeAlpha: 0.8, rim: '#4e483e', rimWidth: 0.7, rimSoft: 0.25, mottle: [tones[1], tones[2]], mottleSize: 2.4, seed: 8 });
    gouache(g, wobblyEllipse(0, y, rx, ry, 4, 0.012, 50), { base: tones[1], light: '#e6dfcf', lightAt: [0.3, 0.3], lightSize: 0.6, shade: tones[0], shadeAlpha: 0.7, rim: '#5e574c', rimWidth: 0.6, rimSoft: 0.2, mottle: ['#d4ccba', '#a59d8c'], mottleSize: 2.4, seed: 12 });
  };
  stone(-4.4, 9.4, 4.7, 3.6, ['#a19987', '#bdb5a3', '#6f6858']);
  // a line of flour runs out between the stones
  stroke(g, Array.from({ length: 15 }, (_, i) => [-Math.cos((i / 14) * Math.PI) * 8.6, -4.2 + Math.sin((i / 14) * Math.PI) * 4.3]), '#f8f3e6', 0.8);
  stone(-8, 8.6, 4.3, 3.2, ['#aea593', '#cbc3b1', '#776f5f']);
  gouache(g, wobblyEllipse(0, -8.1, 2.3, 1.15, 3, 0.02, 24), { base: '#4b443a', rim: '#2f2a24', rimWidth: 0.4, rimSoft: 0.15 });
  const r = rng(33);
  for (let i = 0; i < 9; i++) gouache(g, wobblyEllipse(-1.2 + r() * 2.4, -8.5 + r() * 0.8, 0.34, 0.2, i, 0.05, 8, r() * 3), { base: '#e3b34a' });
  // the peg
  pole(g, [5.6, -8.6], [5.9, -14.6], 1.35, '#b07a46');
  gouache(g, wobblyEllipse(5.9, -14.9, 1.25, 0.9, 3, 0.03, 16), { base: '#c79a62', light: '#e8c490', shade: '#7a5030', rim: '#4d3019', rimWidth: 0.35, rimSoft: 0.15 });
}

/** A bride's chest, painted, its lid thrown back, with folded blankets and a rolled kilim laid in it. */
function chest(g) {
  const [X, Y] = [[-0.33, 0.33], [-0.21, 0.21]];
  const [low, high] = [1.6, 10.4];
  const wood = { left: '#a8382c', right: '#7d2a20', rim: '#4d1710' };
  const paint = (base, light, shade) => ({ base, light, lightAt: [0.25, 0.2], lightSize: 0.9, lightAlpha: 0.5, shade, shadeAlpha: 0.35, rim: wood.rim, rimWidth: 0.7, rimSoft: 0.3, rimAlpha: 0.7 });
  soft(g, 1.4, 1.2, 15.5, 6, '#173d17', 0.4, 0.9);
  for (const [x, y] of [[X[1] - 0.04, Y[0] + 0.05], [X[0] + 0.04, Y[1] - 0.05], [X[1] - 0.04, Y[1] - 0.05]]) block(g, [x - 0.04, x + 0.04], [y - 0.05, y + 0.05], [0, low + 0.6], material({ top: '#7a5030', left: '#8f6039', right: '#5e3b21', rim: '#3b2414' }));
  // the lid, standing open behind the chest: its lining toward the viewer
  const lean = -0.1;
  const lid = [iso(X[0], Y[0], high), iso(X[1], Y[0], high), iso(X[1], Y[0] + lean, high + 10.6), iso(X[0], Y[0] + lean, high + 10.6)];
  // its thickness, seen along the whole top and down the right side, the two meeting in one corner
  const back = lid.map(([x, y]) => [x + 2.1, y - 1.1]);
  shape(g, [lid[0], lid[1], back[1], back[2], back[3], lid[3]]);
  inked(g, '#7d2a20', 0.5);
  shape(g, [lid[3], back[3], back[2], lid[2]]);
  inked(g, '#c4523f', 0.2);
  shape(g, [lid[1], back[1], back[2], lid[2]]);
  inked(g, '#7d2a20', 0.2);
  shape(g, lid);
  inked(g, '#23493f', 0.2);
  face(g, lid, paint('#3c7466', '#5a9585', '#23493f'));
  const mid = (a, b, k = 0.5) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  onFace(g, mid(lid[0], lid[2]), mid(lid[1], lid[2]), mid(lid[2], lid[3]), (c) => {
    c.strokeStyle = '#e0b84f';
    c.lineWidth = 0.07;
    c.strokeRect(-0.84, -0.76, 1.68, 1.52);
    for (const x of [-0.42, 0.42]) rosette(c, x, 0, 0.32, ['#efe2c0', '#e0a93f'], RED);
  });
  // the hollow of the chest and what lies in it
  face(g, [iso(X[0], Y[0], high), iso(X[1], Y[0], high), iso(X[1], Y[1], high), iso(X[0], Y[1], high)], { base: '#4d1710', rim: '#2f0d08', rimWidth: 0.6, rimSoft: 0.2 });
  const band = (x, [ya, za], [yb, zb], colour) => {
    shape(g, [iso(x - 0.018, ya, za), iso(x + 0.018, ya, za), iso(x + 0.018, yb, zb), iso(x - 0.018, yb, zb)]);
    g.fillStyle = colour;
    g.fill();
  };
  const fold = (x0, x1, z, tones, stripes) => {
    for (let i = 0; i < z.length - 1; i++) {
      const [a, b] = [z[i], z[i + 1]];
      block(g, [x0, x1], [Y[0] + 0.05, Y[1] - 0.05], [a, b], material({ top: tones[i][0], left: tones[i][1], right: tones[i][2], rim: '#4a3320', rimWidth: 0.45 }));
      for (const s of stripes) band(x0 + (x1 - x0) * s, [Y[1] - 0.05, b - 0.2], [Y[1] - 0.05, a], i % 2 ? RED : CREAM);
    }
    const top = z.at(-1);
    for (const s of stripes) band(x0 + (x1 - x0) * s, [Y[0] + 0.07, top], [Y[1] - 0.05, top], RED);
  };
  fold(-0.05, 0.29, [high - 1.4, high + 1.4, high + 4], [['#3f86ab', '#33718f', '#24536a'], ['#f1e6cb', '#dccba2', '#b39f74']], [0.24, 0.5, 0.76]);
  // the rolled kilim, its end toward the viewer
  const [rx, rz, rr] = [-0.19, high + 1.4, 3.3];
  const [near, far] = [iso(rx, Y[1] - 0.03, rz), iso(rx, Y[0] + 0.05, rz)];
  const along = [far[0] - near[0], far[1] - near[1]];
  const len = Math.hypot(...along);
  const side = [(-along[1] / len) * rr, (along[0] / len) * rr];
  const roll = [[near[0] + side[0], near[1] + side[1]], [far[0] + side[0], far[1] + side[1]], [far[0] - side[0], far[1] - side[1]], [near[0] - side[0], near[1] - side[1]]];
  gouache(g, dense(roll, 8), { base: '#c4523f', light: '#e58a72', lightAt: [0.3, 0.2], shade: '#6e1f18', shadeAlpha: 0.6, rim: '#5a1c15', rimWidth: 0.6, rimSoft: 0.25 });
  g.save();
  shape(g, roll);
  g.clip();
  for (const [k, c] of [[0.36, CREAM], [0.52, TEAL], [0.68, CREAM], [0.84, '#e0a93f']]) {
    const [x, y] = [near[0] + along[0] * k, near[1] + along[1] * k];
    stroke(g, curve(x + side[0], y + side[1], x + side[0] * 0.1 - along[0] * 0.05, y + side[1] * 0.1 - along[1] * 0.05, x - side[0], y - side[1], 8), c, 0.95);
  }
  g.restore();
  gouache(g, wobblyEllipse(near[0], near[1], rr * 0.97, rr * 1.02, 4, 0.01, 30), { base: '#a8382c', light: '#cf6148', lightAt: [0.35, 0.3], rim: '#5a1c15', rimWidth: 0.55, rimSoft: 0.2 });
  const spiral = Array.from({ length: 44 }, (_, i) => [near[0] + Math.cos(2.6 + i * 0.3) * rr * 0.72 * (1 - i / 47), near[1] + Math.sin(2.6 + i * 0.3) * rr * 0.75 * (1 - i / 47)]);
  stroke(g, spiral, CREAM, 0.42);
  // the two sides toward the viewer, which hide the foot of what lies inside
  const left = [iso(X[0], Y[1], high), iso(X[1], Y[1], high), iso(X[1], Y[1], low), iso(X[0], Y[1], low)];
  const right = [iso(X[1], Y[0], high), iso(X[1], Y[1], high), iso(X[1], Y[1], low), iso(X[1], Y[0], low)];
  face(g, right, paint(wood.right, '#a8382c', '#4d1710'));
  face(g, left, paint(wood.left, '#cf6148', '#6e1f18'));
  onFace(g, mid(left[0], left[2]), mid(left[1], left[2]), mid(left[0], left[1]), (c) => {
    for (const x of [-0.66, 0, 0.66]) {
      c.fillStyle = '#2f5b56';
      c.beginPath();
      c.roundRect(x - 0.27, -0.74, 0.54, 1.48, 0.1);
      c.fill();
      c.strokeStyle = '#e0b84f';
      c.lineWidth = 0.045;
      c.stroke();
      rosette(c, x, 0, 0.22, [CREAM, '#e0a93f'], RED, 2.3);
    }
  });
  onFace(g, mid(right[0], right[2]), mid(right[0], right[3]), mid(right[0], right[1]), (c) => {
    c.fillStyle = '#24463f';
    c.beginPath();
    c.roundRect(-0.7, -0.74, 1.4, 1.48, 0.12);
    c.fill();
    c.strokeStyle = '#c9a13f';
    c.lineWidth = 0.06;
    c.stroke();
    rosette(c, 0, 0, 0.42, ['#dccba2', '#c9922f'], '#8f2c22', 1.5);
  });
  // the edge of the two sides, and the brass clasp
  for (const [a, b] of [[left[0], left[1]], [right[0], right[1]]]) {
    stroke(g, [a, b], '#5e3b21', 1.5);
    stroke(g, [a, b], '#b98450', 1.05);
  }
  const clasp = mid(left[0], left[1]);
  gouache(g, wobblyEllipse(clasp[0], clasp[1] + 0.9, 1.15, 1.35, 3, 0.01, 18), { base: '#d3a53c', light: '#f5dd8f', lightAt: [0.35, 0.25], shade: '#8a6420', rim: '#5e430f', rimWidth: 0.35, rimSoft: 0.12 });
  gouache(g, wobblyEllipse(clasp[0], clasp[1] + 1.1, 0.32, 0.5, 3, 0.01, 12), { base: '#3b2414' });
}

/** Eight painted petals about a middle, in a face's own space; `tall` sets right a face that is wider than it is high. */
function rosette(c, x, y, r, petals, heart, tall = 1) {
  c.save();
  c.translate(x, y);
  c.scale(1, tall);
  for (let i = 0; i < 8; i++) {
    c.save();
    c.rotate((i / 8) * Math.PI * 2);
    c.beginPath();
    c.ellipse(r * 0.62, 0, r * 0.4, r * 0.2, 0, 0, Math.PI * 2);
    c.fillStyle = petals[i % 2];
    c.fill();
    c.restore();
  }
  c.beginPath();
  c.arc(0, 0, r * 0.26, 0, Math.PI * 2);
  c.fillStyle = heart;
  c.fill();
  c.restore();
}

export const VILLAGE_PICTURES = { mesk: churn, destar: quern, sindoq: chest };
