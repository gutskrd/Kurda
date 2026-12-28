// The village cart that calls at the garden: a donkey under a red woven headstall and an oak cart on two wheels. It is
// painted in parts, so that what is loaded stands inside the cart, its wheel turns and the donkey steps as it drives off.
// Both face left like every animal of the garden, and the foot is the middle of the whole.
import { rng, soft, stroke, curve } from './painter.js';
import { STAVES, mix } from './well.js';
import { blush, eye, form, fringe, line, outline, taper } from './visitors.js';

const P = (d) => new Path2D(d);
const INK = 'rgba(58, 32, 14, 0.75)';
const RED = '#a8382c';
const CREAM = '#efe2c0';
const COAT = { base: '#a89885', light: '#c9baa6', shade: '#7a6b5c' };
const PALE = '#f1e9dc';
const DARK = '#4a3b31';

function shape(g, pts) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

function inked(g, fill, width = 0.14) {
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.stroke();
}

// ---- the donkey ----

/** A leg from its top through its joints to the hoof on the ground, as a run of [x, y, half width]; the far ones darker. */
function leg(g, joints, far) {
  const left = joints.map(([x, y, w]) => [x - w, y]);
  const right = [...joints].reverse().map(([x, y, w]) => [x + w, y]);
  const xs = joints.map(([x]) => x);
  const o = outline([...left, ...right]);
  const box = [Math.min(...xs) - 0.8, joints[0][1], Math.max(...xs) + 0.8, joints.at(-1)[1]];
  form(g, o.path, box, far ? { base: '#80725f', shade: '#574a3e' } : { ...COAT, lightAt: [0.25, 0.25], lightAlpha: 0.7, shadeFrom: [0.5, 0.2], shadeTo: [1, 0.8], shadeAlpha: 0.75 });
}

/** The small upright hoof under a leg that ends at (x, y), its toe to the left. */
function hoof(g, x, y, far) {
  const o = outline([[x - 0.4, y - 0.98], [x + 0.36, y - 0.98], [x + 0.46, y - 0.5], [x + 0.5, y - 0.02], [x - 0.1, y + 0.04], [x - 0.74, y - 0.02], [x - 0.6, y - 0.5]]);
  form(g, o.path, [x - 0.75, y - 1, x + 0.5, y], { base: far ? '#3a2f28' : '#53443a', light: far ? undefined : '#7a685b', lightAt: [0.3, 0.3], lightAlpha: 0.7, shade: '#2a211b', shadeAlpha: 0.7 });
}

/** Where the feet stand: at rest, and in the two halves of a step, each as [near fore, far fore, near hind, far hind] moved from under the body, and lifted. */
const STEPS = {
  stand: [[0, 0], [0.35, 0], [0, 0], [-0.5, 0]],
  one: [[-1.7, 0], [1.9, 0.5], [1.5, 0], [-1.5, 0.35]],
  two: [[1.6, 0.4], [-1.6, 0], [-1.7, 0.35], [1.4, 0]],
};

/** Short dry strokes along the coat, dark and pale, over the box [x, y, w, h]; `lie` is the way the hair lies at an x. */
function strokes(g, r, n, [x0, y0, w, h], lie) {
  for (let i = 0; i < n; i++) {
    const [x, y] = [x0 + r() * w, y0 + r() * h];
    const a = lie(x) + (r() - 0.5) * 0.4;
    const len = 0.45 + r() * 0.5;
    const end = [x + Math.cos(a) * len, y + Math.sin(a) * len];
    taper(g, [[x, y], [x, y], end, end], [0.02, 0.13, 0.02], r() < 0.55 ? '#85766a' : '#cfc0ac', 0.26);
  }
}

/** The donkey in its harness, at rest or in the middle of a step. Drawn ten units high at the withers. */
function donkey(g, pose = 'stand') {
  const r = rng(411);
  const [nf, ff, nh, fh] = STEPS[pose];
  const fore = (x, [dx, up], far) => {
    const y = (far ? -0.55 : 0) - up;
    hoof(g, x + dx - 0.2, y, far);
    leg(g, [[x + 0.3, -6.1, 1.0], [x + 0.16 + dx * 0.2, -4.6, 0.8], [x + 0.02 + dx * 0.42, -3.45 + y * 0.4, 0.56], [x - 0.08 + dx * 0.55, -2.8 + y * 0.6, 0.58], [x + 0.02 + dx * 0.72, -2.05 + y * 0.85, 0.38], [x + 0.06 + dx * 0.9, -1.4 + y, 0.46], [x - 0.08 + dx, -0.82 + y, 0.37]], far);
  };
  const hind = (x, [dx, up], far) => {
    const y = (far ? -0.55 : 0) - up;
    hoof(g, x + dx - 0.1, y, far);
    leg(g, [[x - 0.6, -7.0, 1.75], [x - 0.5 + dx * 0.1, -5.5, 1.35], [x + 0.2 + dx * 0.3, -4.2 + y * 0.3, 0.78], [x + 0.62 + dx * 0.5, -3.35 + y * 0.5, 0.56], [x + 0.42 + dx * 0.68, -2.5 + y * 0.8, 0.42], [x + 0.26 + dx * 0.9, -1.4 + y, 0.46], [x + 0.04 + dx, -0.82 + y, 0.37]], far);
  };
  fore(-2.35, ff, true);
  hind(4.0, fh, true);
  // the tail, thin, with a dark tuft at its end
  taper(g, [[6.0, -9.2], [7.0, -8.6], [6.9, -6.8], [6.6, -5.2]], [0.5, 0.42, 0.26], '#96877a');
  taper(g, [[6.72, -6.0], [7.1, -5.0], [6.9, -4.0], [6.45, -3.1]], [0.3, 0.95, 0.08], DARK);
  // body, neck and chest in one coat
  const body = outline([
    [-5.9, -13.5], [-4.75, -12.6], [-3.6, -11.2], [-2.4, -10.5], [-0.6, -10.05], [1.4, -9.95], [3.4, -10.35], [4.9, -10.2], [6.05, -9.2], [6.35, -7.7], [5.6, -5.9],
    [4.0, -5.1], [2.0, -4.6], [0.0, -4.45], [-1.9, -4.75], [-3.5, -5.3], [-4.75, -6.4], [-5.3, -7.7], [-5.85, -9.2], [-6.9, -10.8], [-7.3, -12.2],
  ]);
  form(g, body.path, [-7.3, -13.6, 6.4, -4.4], { ...COAT, lightAt: [0.42, 0.28], lightSize: 0.5, shadeFrom: [0.42, 0.5], shadeTo: [0.6, 1.05], shadeAlpha: 0.7 });
  g.save();
  g.clip(body.path);
  blush(g, 0.4, -4.5, 3.4, 0.62, '#e2d6c5', 0.8, 0.3);
  strokes(g, r, 260, [-7.2, -13.4, 13.4, 9], (x) => (x < -3.4 ? 1.05 : 0.3));
  // the dark line along the back and the cross over the shoulder that every village donkey wears
  for (let i = 0; i < 70; i++) {
    const t = i / 69;
    const [x, y] = [-3.3 + t * 9.3, -10.9 + Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) * 0.95 - Math.sin(t * Math.PI) * 0.35 + Math.max(0, t - 0.85) * 6];
    taper(g, [[x, y], [x + 0.2, y + 0.04], [x + 0.4, y + 0.1], [x + 0.62, y + 0.18]], [0.1, 0.3 * (1 - t * 0.55), 0.04], DARK, 0.4 * (1 - t * 0.35));
  }
  for (let i = 0; i < 34; i++) {
    const t = i / 33;
    const [x, y, w] = [-2.75 - t * 0.5 + (r() - 0.5) * 0.3 * (1 - t), -10.5 + t * 2.9, 0.26 * (1 - t * 0.7)];
    taper(g, [[x, y], [x, y + 0.15], [x - 0.04, y + 0.3], [x - 0.08, y + 0.5]], [0.08, w, 0.04], DARK, 0.4);
  }
  g.restore();
  fore(-3.45, nf, false);
  hind(5.15, nh, false);
  fringe(g, body, 105, 170, { len: 0.24, width: 0.22, colour: 'under', fallback: COAT.base, soft: 0.03, fall: 0.9, jitter: 0.35 }, r);
  // where the legs grow out of the body the coat runs on over them
  g.save();
  g.clip(body.path);
  blush(g, -3.3, -6.3, 1.25, 1.15, COAT.base, 0.95, 0.3);
  blush(g, 4.6, -7.3, 1.75, 1.4, '#a39380', 0.95, 0.35);
  strokes(g, r, 30, [-4.4, -7.4, 2.4, 2.4], () => 1.5);
  strokes(g, r, 45, [2.8, -8.6, 3.4, 3.2], () => 1.2);
  g.restore();
  // the short upright mane
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const [x, y] = [-6.15 + t * 3.0, -13.75 + t * 2.85 + Math.sin(t * Math.PI) * 0.12];
    taper(g, [[x + 0.1, y + 0.25], [x + 0.25, y - 0.3], [x + 0.42, y - 0.6], [x + 0.5 + r() * 0.15, y - 0.95 - r() * 0.2]], [0.34, 0.3, 0.05], i % 3 ? DARK : '#6a574a');
  }
  head(g, r);
  harness(g);
}

/** The long head with its pale muzzle and the ring of pale hair round the eye, and two tall ears. */
function head(g, r) {
  const ear = (x, y, a, k, far) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(k, k);
    const e = P('M -0.46 0.15 C -0.95 -1.2 -0.95 -3.0 0.02 -4.5 C 0.98 -3.0 0.92 -1.2 0.5 0.15 Z');
    form(g, e, [-0.95, -4.5, 0.95, 0.1], far ? { base: '#83756a', shade: '#5c4f45' } : { ...COAT, lightAt: [0.7, 0.5], lightAlpha: 0.6 });
    g.save();
    g.clip(e);
    if (!far) form(g, P('M -0.4 0 C -0.72 -1.2 -0.66 -2.6 -0.12 -3.7 C 0.34 -2.6 0.32 -1.2 0.12 0 Z'), [-0.7, -3.7, 0.35, 0], { base: '#e6cdb9', light: '#f6e6d6', lightAt: [0.4, 0.4], shade: '#a5887a', shadeFrom: [0.5, 0.5], shadeTo: [0.6, 1.1] });
    blush(g, 0.02, -4.3, 0.62, 0.62, DARK, 0.95, 0.14);
    g.restore();
    g.restore();
  };
  ear(-5.95, -14.1, 0.42, 0.92, true);
  const skull = outline([
    [-6.0, -14.35], [-6.9, -14.75], [-7.85, -14.45], [-8.75, -13.5], [-9.8, -12.2], [-10.8, -11.0], [-11.4, -10.15], [-11.45, -9.35], [-10.85, -8.8], [-10.0, -8.95],
    [-9.2, -9.7], [-8.2, -10.35], [-7.1, -10.75], [-6.05, -11.6], [-5.6, -12.9],
  ]);
  form(g, skull.path, [-11.5, -14.8, -5.6, -8.8], { ...COAT, lightAt: [0.45, 0.2], lightSize: 0.55, shadeFrom: [0.5, 0.45], shadeTo: [0.75, 1.0], shadeAlpha: 0.75 });
  g.save();
  g.clip(skull.path);
  blush(g, -10.9, -9.6, 1.45, 1.15, PALE, 1, 0.28);
  blush(g, -8.0, -13.05, 0.88, 0.72, PALE, 0.95, 0.14);
  strokes(g, r, 40, [-10, -14.6, 4.4, 4], () => 2.3);
  g.restore();
  ear(-6.55, -14.3, 0.1, 1.0, false);
  eye(g, -8.02, -13.02, 0.43, { iris: '#5a3a24' });
  taper(g, [[-8.6, -13.2], [-8.35, -13.62], [-7.8, -13.62], [-7.5, -13.2]], [0.06, 0.2, 0.06], DARK, 0.9);
  // the nostril and the mouth
  form(g, P('M -11.05 -10.0 C -11.0 -10.3 -10.65 -10.4 -10.5 -10.15 C -10.5 -9.9 -10.85 -9.75 -11.05 -10.0 Z'), [-11.1, -10.4, -10.5, -9.75], { base: '#5b4a42', shade: '#33272a' });
  line(g, [[-11.2, -9.42], [-10.5, -9.2], [-9.85, -9.72]], 0.12, '#7a6558', 0.9);
}

/** One woven strap through points, red with a line of cream stitches along it. */
function strap(g, pts, width) {
  line(g, pts, width + 0.14, '#6e1f18');
  line(g, pts, width, RED);
  g.save();
  g.setLineDash([width * 0.55, width * 0.75]);
  line(g, pts, width * 0.3, CREAM, 0.95);
  g.restore();
}

/** A wool tassel hung from a point. */
function tassel(g, x, y, k = 1) {
  for (const [dx, c] of [[-0.24, '#7d2219'], [0, RED], [0.22, '#c4523f']]) taper(g, [[x, y], [x + dx * 0.6 * k, y + 0.4 * k], [x + dx * k, y + 0.8 * k], [x + dx * 1.2 * k, y + 1.25 * k]], [0.12 * k, 0.3 * k, 0.12 * k], c);
  g.beginPath();
  g.arc(x, y + 0.12 * k, 0.2 * k, 0, Math.PI * 2);
  g.fillStyle = CREAM;
  g.fill();
}

/** Headstall, breast band, and the kilim over the back that the shafts hang from. */
function harness(g) {
  strap(g, [[-10.55, -11.3], [-9.75, -10.75], [-9.05, -9.85]], 0.42);
  strap(g, [[-9.3, -10.4], [-7.0, -11.35], [-6.0, -13.75]], 0.36);
  strap(g, [[-7.95, -14.42], [-7.0, -14.25], [-6.0, -13.75]], 0.34);
  tassel(g, -6.05, -13.6, 0.95);
  strap(g, [[-5.15, -8.55], [-3.8, -7.55], [-0.7, -7.35]], 0.78);
  tassel(g, -4.35, -7.85, 1.05);
  // the cloth over the back
  const cloth = P('M -0.95 -10.25 C 0.2 -10.05 1.4 -10.0 2.45 -10.22 L 2.7 -6.75 C 1.6 -6.5 0.2 -6.5 -0.95 -6.8 Z');
  form(g, cloth, [-1, -10.3, 2.7, -6.5], { base: RED, light: '#cf6148', lightAt: [0.35, 0.25], lightSize: 0.6, shade: '#6e1f18', shadeFrom: [0.4, 0.4], shadeTo: [0.8, 1.1], shadeAlpha: 0.8 });
  g.save();
  g.clip(cloth);
  for (const [y, w, c] of [[-9.35, 0.24, CREAM], [-7.35, 0.24, CREAM], [-9.0, 0.16, '#2f5b56'], [-7.7, 0.16, '#2f5b56']]) line(g, curve(-1.1, y, 0.85, y + 0.26, 2.9, y - 0.02, 8), w, c, 0.95);
  for (const x of [-0.35, 0.85, 2.05]) {
    shape(g, [[x - 0.46, -8.3], [x, -8.85], [x + 0.46, -8.3], [x, -7.75]]);
    g.fillStyle = CREAM;
    g.fill();
    shape(g, [[x - 0.2, -8.3], [x, -8.54], [x + 0.2, -8.3], [x, -8.06]]);
    g.fillStyle = '#2f5b56';
    g.fill();
  }
  g.restore();
  for (let i = 0; i < 9; i++) taper(g, [[-0.8 + i * 0.41, -6.72], [-0.8 + i * 0.41, -6.5], [-0.82 + i * 0.41, -6.3], [-0.84 + i * 0.41, -6.05]], [0.16, 0.16, 0.06], i % 2 ? CREAM : '#c4523f');
}

// ---- the cart ----

/** The cart's near side: from its front to its back along the floor and along the rail, which leans outward at both ends. */
const SIDE = { floor: [10.4, 22.9], rail: [9.6, 24.0], low: -5.7, high: -9.6 };
/** The far side stands this far over from the near one. */
const DEEP = [1.5, -1.7];
const WHEEL = { x: 16.7, y: -4.75, r: 4.75 };
const at = (t, h) => {
  const [a, b] = SIDE.floor;
  const [c, d] = SIDE.rail;
  return [(a + (b - a) * t) * (1 - h) + (c + (d - c) * t) * h, SIDE.low + (SIDE.high - SIDE.low) * h];
};
const deep = ([x, y]) => [x + DEEP[0], y + DEEP[1]];

/** Boards along a side between two heights, each its own oak. */
function planks(g, put, lit, r) {
  const rows = 3;
  for (let i = 0; i < rows; i++) {
    const [h0, h1] = [i / rows, (i + 1) / rows - 0.02];
    shape(g, [put(at(0, h0)), put(at(1, h0)), put(at(1, h1)), put(at(0, h1))]);
    inked(g, mix(STAVES[(i * 2 + 1) % STAVES.length], lit), 0.13);
    for (let k = 0; k < 3; k++) {
      const [t0, h] = [r() * 0.55, h0 + (h1 - h0) * (0.25 + r() * 0.5)];
      line(g, [put(at(t0, h)), put(at(t0 + 0.2 + r() * 0.2, h + 0.02))], 0.07, '#5a3a20', 0.35);
    }
  }
}

/** What stands behind the load: the far wheel, the floor, the far side and the two ends, and the shafts to the donkey. */
function cartBehind(g) {
  const r = rng(52);
  wheel(g, WHEEL.x + DEEP[0] * 1.15, WHEEL.y - 0.62, WHEEL.r * 0.94, true);
  // inside: the far side, the floor in shade, the tail and the front board
  shape(g, [at(0, 0), at(1, 0), deep(at(1, 0)), deep(at(0, 0))]);
  inked(g, '#5a3a22', 0.13);
  planks(g, deep, -0.24, r);
  shape(g, [at(1, 0), deep(at(1, 0)), deep(at(1, 1)), at(1, 1)]);
  inked(g, '#7a5030', 0.13);
  shape(g, [at(0, 0), deep(at(0, 0)), deep(at(0, 1)), at(0, 1)]);
  inked(g, '#8f6039', 0.13);
  const rail = [deep(at(0, 1)), deep(at(1, 1))];
  line(g, rail, 0.72, '#5e3c22');
  line(g, rail.map(([x, y]) => [x, y - 0.08]), 0.46, '#a87444');
  for (const t of [0, 1]) {
    const end = [at(t, 1), deep(at(t, 1))];
    line(g, end, 0.68, '#5e3c22');
    line(g, end.map(([x, y]) => [x, y - 0.08]), 0.42, '#a06d3c');
  }
}

/** The near side over the load: boards, two uprights, and a painted rail. */
function cartSide(g) {
  const r = rng(53);
  planks(g, (p) => p, 0.1, r);
  for (const t of [0.09, 0.5, 0.91]) {
    const [a, b] = [at(t, -0.1), at(t, 1.02)];
    line(g, [a, b], 0.9, '#4d3019');
    line(g, [[a[0] - 0.06, a[1]], [b[0] - 0.06, b[1]]], 0.66, '#b98450');
  }
  // the rail, painted red with cream diamonds like the stall's cloth
  const [a, b] = [at(-0.03, 1), at(1.03, 1)];
  line(g, [a, b], 1.14, '#5a1c15');
  line(g, [a, b], 0.94, RED);
  for (let i = 0; i < 11; i++) {
    const t = (i + 0.5) / 11;
    const [x, y] = [a[0] + (b[0] - a[0]) * t, a[1]];
    shape(g, [[x - 0.4, y], [x, y - 0.3], [x + 0.4, y], [x, y + 0.3]]);
    g.fillStyle = CREAM;
    g.fill();
  }
  line(g, [[a[0], a[1] - 0.36], [b[0], b[1] - 0.36]], 0.1, '#e08a72', 0.7);
}

/** The near shaft, from under the cart along the donkey's side to the breast band. */
function shaft(g) {
  const run = curve(12.4, -5.5, 5.5, -5.9, -2.9, -7.25, 14);
  stroke(g, run, '#4d3019', 0.86);
  stroke(g, run.map(([x, y]) => [x, y - 0.1]), '#b07a46', 0.56);
  stroke(g, run.map(([x, y]) => [x, y - 0.24]), '#dcae74', 0.16, 0.8);
  strap(g, [[-0.35, -6.6], [-0.4, -7.2], [-0.35, -7.7]], 0.4);
}

/** A spoked wheel: an iron tyre, an oak rim, ten spokes and a hub. */
export function wheel(g, x, y, r, far = false) {
  const ring = (rad, width, colour) => {
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.stroke();
  };
  const spokes = 10;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2 + 0.16;
    const out = [x + Math.cos(a) * (r - 0.9), y + Math.sin(a) * (r - 0.9)];
    line(g, [[x, y], out], 0.62, '#3b2414');
    line(g, [[x, y], out], 0.42, far ? '#7a5030' : '#b98450');
  }
  ring(r - 0.72, 1.12, '#3b2414');
  ring(r - 0.74, 0.88, far ? '#7a5030' : '#b07a46');
  if (!far) ring(r - 0.96, 0.22, '#dcae74');
  ring(r - 0.17, 0.34, far ? '#39332e' : '#4b443f');
  const hub = (rad, colour) => {
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fillStyle = colour;
    g.fill();
  };
  hub(1.12, '#3b2414');
  hub(0.94, far ? '#7a5030' : '#a06d3c');
  if (far) return;
  hub(0.52, '#4b443f');
  hub(0.26, '#8a847c');
}

/** Everything in its own units, set in the garden: how large it stands there, and what brings its middle to the foot. */
const K = 1.32;
const MIDDLE = 6.2;
const set = (draw) => (g) => {
  g.save();
  g.scale(K, K);
  g.translate(-MIDDLE, 0);
  draw(g);
  g.restore();
};
/** The soft shade on the grass right under hooves and wheels. */
const footing = (g) => {
  soft(g, 0.6, 0.05, 6.6, 0.9, '#173d17', 0.4, 0.7);
  soft(g, WHEEL.x + 0.6, 0.05, 4.2, 0.8, '#173d17', 0.45, 0.6);
};
/** The donkey before the cart, without the near side and its wheel. */
const behind = (pose) => (g) => {
  footing(g);
  cartBehind(g);
  donkey(g, pose);
  shaft(g);
};
const nearWheel = (g) => wheel(g, WHEEL.x, WHEEL.y, WHEEL.r);
const whole = (g) => {
  behind('stand')(g);
  cartSide(g);
  nearWheel(g);
};
const front = (g) => {
  cartSide(g);
  nearWheel(g);
};

/** What the village sends: a bundle knotted into a woven cloth, standing in the cart. */
function bundle(g) {
  const r = rng(77);
  const [x, y] = [17, -7.2];
  const sack = outline([[x - 5.2, y], [x - 5.7, y - 2.6], [x - 4.4, y - 5.0], [x - 1.4, y - 6.7], [x + 1.2, y - 6.8], [x + 4.3, y - 5.2], [x + 5.8, y - 2.6], [x + 5.2, y], [x, y + 0.5]]);
  form(g, sack.path, [x - 5.8, y - 7, x + 5.8, y + 0.5], { base: RED, light: '#d9694d', lightAt: [0.32, 0.25], lightSize: 0.6, shade: '#6e1f18', shadeFrom: [0.4, 0.3], shadeTo: [0.95, 1], shadeAlpha: 0.8, edge: '#5a1c15', edgeWidth: 0.5 });
  g.save();
  g.clip(sack.path);
  // the weave runs up to the knot from both sides
  for (const [k, c, w] of [[0.86, CREAM, 0.34], [0.72, '#2f5b56', 0.62], [0.58, CREAM, 0.34]]) line(g, curve(x - 6.4 * k, y + 1, x - 5.6 * k, y - 6.6 * k, x, y - 7.2 * k, 12).concat(curve(x, y - 7.2 * k, x + 5.6 * k, y - 6.6 * k, x + 6.4 * k, y + 1, 12)), w, c, 0.95);
  for (const dx of [-2.1, 0, 2.1]) {
    shape(g, [[x + dx - 0.8, y - 1.7], [x + dx, y - 2.8], [x + dx + 0.8, y - 1.7], [x + dx, y - 0.6]]);
    g.fillStyle = dx ? CREAM : '#e0a93f';
    g.fill();
  }
  for (let i = 0; i < 5; i++) line(g, curve(x + (i - 2) * 0.35, y - 6.6, x + (i - 2) * 1.1, y - 5.2, x + (i - 2) * 1.9 + r() * 0.3, y - 3.7, 6), 0.13, '#5a1c15', 0.45);
  g.restore();
  // the knot and its two ears
  for (const s of [-1, 1]) {
    const ear = outline([[x + s * 0.3, y - 6.8], [x + s * 1.7, y - 8.7], [x + s * 3.4, y - 9.3], [x + s * 3.7, y - 8.2], [x + s * 2.4, y - 7.0], [x + s * 1.0, y - 6.3]]);
    form(g, ear.path, [x + (s < 0 ? -3.8 : 0.2), y - 9.4, x + (s < 0 ? -0.2 : 3.8), y - 6.2], { base: '#b9432f', light: '#d9694d', lightAt: [0.4, 0.2], shade: '#7d2219', edge: '#5a1c15', edgeWidth: 0.4 });
    line(g, curve(x + s * 0.7, y - 6.9, x + s * 1.9, y - 7.9, x + s * 3.1, y - 8.6, 6), 0.26, CREAM, 0.9);
  }
  const knot = outline([[x - 0.9, y - 6.4], [x - 0.7, y - 7.5], [x + 0.7, y - 7.5], [x + 0.9, y - 6.4], [x, y - 5.9]]);
  form(g, knot.path, [x - 0.9, y - 7.6, x + 0.9, y - 5.9], { base: '#c4523f', light: '#e58a72', lightAt: [0.35, 0.25], shade: '#7d2219', edge: '#5a1c15', edgeWidth: 0.4 });
}
const flat = (draw) => Object.assign(draw, { flat: true });

/** It standing there empty, and what is laid over the load; and as it drives: two steps of the donkey, the side and the wheel that turns. */
export const CART_PICTURES = {
  cart: set(whole),
  'cart-walk-1': flat(set(behind('one'))),
  'cart-walk-2': flat(set(behind('two'))),
  'cart-side': flat(set(cartSide)),
  'cart-wheel': flat(set(nearWheel)),
  'cart-bundle': flat(set(bundle)),
};

/** The same by itself for its own page, painted larger: the cart, and its near side to lay over the load. */
export const CART_CARDS = { 'cart-card': set(whole), 'cart-front-card': set(front), 'cart-bundle-card': set(bundle) };
