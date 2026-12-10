// Flower beds built the way the trees are: two-tone leaves and petals lit from the front left, each bed inked round as one.
// The kinds grow wild or in courtyards across Kurdistan: roses, poppies, narcissus, irises, daisies and crown imperials.
import { rng, soft } from './painter.js';
import { layerOf, contour, warmth, leaf, crown, ramp, SPECIES } from './trees.js';

const LINE = '#1d3a1e';
const FOLIAGE = ramp(['#1a4234', '#275e38', '#3a823d', '#5ea646', '#9ccd5c', '#e2ee9e']);
const ROSE_LEAF = ramp(['#12322a', '#1c4a31', '#2a6636', '#43843f', '#72a952', '#b2d386']);

/** Places for plants in a bed on a loose grid along the square's own slant, the ones further back first. */
function spots(rows, cols, seed, spread = 0.3) {
  const r = rng(seed);
  const pts = [];
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const u = (rows === 1 ? 0 : (i / (rows - 1) - 0.5) * 2 * spread) + (r() - 0.5) * 0.08;
      const v = (cols === 1 ? 0 : (j / (cols - 1) - 0.5) * 2 * spread) + (r() - 0.5) * 0.08;
      pts.push([21 * (u - v), 11 * (u + v)]);
    }
  }
  return pts.sort((a, b) => a[1] - b[1]);
}

function stem(g, x0, y0, x1, y1, bend, w, colour) {
  g.beginPath();
  g.moveTo(x0, y0);
  g.quadraticCurveTo((x0 + x1) / 2 + bend, (y0 + y1) / 2, x1, y1);
  g.strokeStyle = colour;
  g.lineWidth = w;
  g.lineCap = 'round';
  g.stroke();
}

/** A long blade of a leaf, as narcissus and irises grow them: tapering to a point, its sunlit half a step lighter. */
function blade(g, x, y, len, angle, bend, wid, dark, lit) {
  const tip = [x + Math.cos(angle) * len, y + Math.sin(angle) * len];
  const mid = [x + Math.cos(angle) * len * 0.5 - Math.sin(angle) * bend, y + Math.sin(angle) * len * 0.5 + Math.cos(angle) * bend];
  const at = (t) => {
    const u = 1 - t;
    return [u * u * x + 2 * u * t * mid[0] + t * t * tip[0], u * u * y + 2 * u * t * mid[1] + t * t * tip[1]];
  };
  const left = [];
  const right = [];
  const spine = [];
  for (let k = 0; k <= 12; k++) {
    const t = k / 12;
    const [px, py] = at(t);
    const [qx, qy] = at(Math.min(1, t + 0.02));
    const a = Math.atan2(qy - py, qx - px);
    const w = wid * (1 - t) ** 0.8 * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 2.2)));
    left.push([px + Math.sin(a) * w, py - Math.cos(a) * w]);
    right.push([px - Math.sin(a) * w, py + Math.cos(a) * w]);
    spine.push([px, py]);
  }
  const fill = (pts, colour) => {
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
    g.fillStyle = colour;
    g.fill();
  };
  fill([...left, ...right.slice().reverse()], dark);
  // the half toward the sun, which stands to the left
  fill([...(Math.cos(angle) < 0.15 ? right : left), ...spine.slice().reverse()], lit);
}

function petal(g, x, y, rx, ry, rot, inner, outer, lightAt = [-0.4, -0.5]) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const grad = g.createRadialGradient(rx * lightAt[0], ry * lightAt[1], 0, 0, 0, Math.max(rx, ry) * 1.15);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = grad;
  g.fill();
  g.restore();
}

// --- poppies ---------------------------------------------------------------

function poppy(g, x, y, s, r) {
  const turn = (r() - 0.5) * 0.4;
  petal(g, x - s * 0.52, y - s * 0.34, s * 0.7, s * 0.5, -0.55 + turn, '#ff5a3c', '#a8140e');
  petal(g, x + s * 0.52, y - s * 0.34, s * 0.7, s * 0.5, 0.55 + turn, '#f24a30', '#94110c');
  g.beginPath();
  g.ellipse(x, y - s * 0.2, s * 0.56, s * 0.3, 0, 0, Math.PI * 2);
  g.fillStyle = '#1c0c0a';
  g.fill();
  g.beginPath();
  g.ellipse(x, y - s * 0.24, s * 0.2, s * 0.13, 0, 0, Math.PI * 2);
  g.fillStyle = '#8d9b62';
  g.fill();
  petal(g, x - s * 0.44, y + s * 0.16, s * 0.6, s * 0.42, -0.3 + turn, '#ff7a5a', '#d4180f');
  petal(g, x + s * 0.44, y + s * 0.18, s * 0.6, s * 0.42, 0.3 + turn, '#ff6448', '#bf140d');
  g.beginPath();
  g.moveTo(x - s * 0.15, y - s * 0.02);
  g.quadraticCurveTo(x, y + s * 0.35, x + s * 0.12, y + s * 0.6);
  g.strokeStyle = 'rgba(120, 20, 14, 0.5)';
  g.lineWidth = 0.18;
  g.stroke();
}

/** Red field poppies on thin stems over a few low grey-green leaves, one or two still a nodding bud. */
export function poppies(ctx) {
  soft(ctx, 1, 0.4, 15, 4, '#2b1408', 0.25, 1);
  const [c, g] = layerOf(ctx);
  const r = rng(91);
  const pts = spots(3, 3, 93, 0.3);
  for (const [x, y] of pts) {
    for (let k = 0; k < 4; k++) leaf(g, x, y, 2.6 + r() * 1.2, -Math.PI / 2 + (k - 1.5) * 0.9 + (r() - 0.5) * 0.3, 0.32, '#56804e', '#a9c88f');
  }
  for (const [x, y] of pts) {
    const h = 8 + r() * 7;
    const lean = (r() - 0.5) * 3 + x * 0.08;
    const [tx, ty] = [x + lean, y - h];
    if (r() < 0.22) {
      // a bud on a stem that hooks over
      stem(g, x, y, tx, ty, -lean * 0.4, 0.42, '#6f9a52');
      g.beginPath();
      g.moveTo(tx, ty);
      g.quadraticCurveTo(tx + 1.6, ty - 1.2, tx + 1.8, ty + 0.6);
      g.stroke();
      petal(g, tx + 1.8, ty + 1.6, 0.8, 1.15, 0.2, '#a7b98a', '#5f7d48');
      continue;
    }
    stem(g, x, y, tx, ty, -lean * 0.4, 0.42, '#6f9a52');
    poppy(g, tx, ty, 2.5 + r() * 0.5, r);
  }
  warmth(g, [-16, -24, 16, 8]);
  contour(ctx, c, '#3a1a12', 0.3, 0.6);
}

// --- narcissus ---------------------------------------------------------------

function narcissusFlower(g, x, y, s, turn) {
  const petals = [];
  for (let p = 0; p < 6; p++) {
    const a = turn + (p * Math.PI) / 3;
    petals.push([a, Math.sin(a)]);
  }
  // the petals further back first, the ones facing us last
  petals.sort((a, b) => a[1] - b[1]);
  for (const [a] of petals) {
    const px = x + Math.cos(a) * s * 0.55;
    const py = y + Math.sin(a) * s * 0.55 * 0.72;
    const lit = Math.cos(a) < 0.2 && Math.sin(a) < 0.4;
    petal(g, px, py, s * 0.58, s * 0.3, Math.atan2(Math.sin(a) * 0.72, Math.cos(a)), '#ffffff', lit ? '#e9ecdf' : '#cfd5c3', [-0.2, -0.4]);
  }
  g.beginPath();
  g.ellipse(x, y, s * 0.34, s * 0.27, 0, 0, Math.PI * 2);
  g.fillStyle = '#f6b23c';
  g.fill();
  g.strokeStyle = '#e0682a';
  g.lineWidth = 0.22;
  g.stroke();
  g.beginPath();
  g.ellipse(x - s * 0.05, y - s * 0.03, s * 0.16, s * 0.12, 0, 0, Math.PI * 2);
  g.fillStyle = '#c9561f';
  g.fill();
}

/** Narcissus, the flower of Newroz: clumps of blue-green blades, each stem carrying a few white stars with orange cups. */
export function narcissus(ctx) {
  soft(ctx, 1, 0.4, 15, 4, '#2b1408', 0.25, 1);
  const [c, g] = layerOf(ctx);
  const r = rng(57);
  const clumps = spots(2, 2, 58, 0.26);
  for (const [x, y] of clumps) {
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI / 2 + (k - 2.5) * 0.22 + (r() - 0.5) * 0.15;
      blade(g, x + (k - 2.5) * 0.5, y, 6 + r() * 3.5, a, (k - 2.5) * 0.9, 0.55, '#3f7a57', '#8fc29a');
    }
    for (let k = 0; k < 2; k++) {
      const h = 9 + r() * 3;
      const tx = x + (k ? 1.6 : -1.2) + (r() - 0.5);
      const ty = y - h;
      stem(g, x + (k ? 0.4 : -0.4), y, tx, ty, (r() - 0.5) * 1.2, 0.5, '#4f8a5e');
      const n = 2 + (r() < 0.5 ? 1 : 0);
      for (let f = 0; f < n; f++) {
        const a = -Math.PI / 2 + (f - (n - 1) / 2) * 1.1;
        const fx = tx + Math.cos(a) * 2.1;
        const fy = ty + Math.sin(a) * 1.3 + 1.2;
        stem(g, tx, ty, fx, fy, 0, 0.3, '#5f9a62');
        narcissusFlower(g, fx, fy, 1.5 + r() * 0.25, r() * Math.PI);
      }
    }
  }
  warmth(g, [-16, -20, 16, 8]);
  contour(ctx, c, LINE, 0.3, 0.6);
}

// --- irises ------------------------------------------------------------------

function irisFlower(g, x, y, s) {
  // three upright standards behind, three falls hanging forward with a gold beard
  for (const k of [-1, 1, 0]) petal(g, x + k * s * 0.32, y - s * 0.62, s * 0.34, s * 0.7, k * 0.38, '#c9b6f6', '#7a5bc9', [-0.3, -0.6]);
  for (const k of [-1, 1, 0]) {
    const fx = x + k * s * 0.55;
    const fy = y + s * (k === 0 ? 0.62 : 0.4);
    petal(g, fx, fy, s * 0.42, s * 0.72, -k * 0.62, '#8a6ad8', '#3a2280', [-0.2, -0.6]);
    g.beginPath();
    g.moveTo(x + k * s * 0.15, y);
    g.lineTo(fx + k * s * 0.05, fy - s * 0.05);
    g.strokeStyle = '#f5c842';
    g.lineWidth = 0.42;
    g.lineCap = 'round';
    g.stroke();
    g.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    g.lineWidth = 0.14;
    for (const d of [-0.18, 0.18]) {
      g.beginPath();
      g.moveTo(fx + d * s, fy - s * 0.15);
      g.lineTo(fx + d * s * 1.6, fy + s * 0.3);
      g.stroke();
    }
  }
}

/** Bearded irises: fans of sword leaves and tall stems, each opening one violet flower, another still in bud. */
export function irises(ctx) {
  soft(ctx, 1, 0.4, 15, 4, '#2b1408', 0.25, 1);
  const [c, g] = layerOf(ctx);
  const r = rng(73);
  const plants = [[-8.5, -2.5], [4, -5], [8, 3], [-2.5, 4]].sort((a, b) => a[1] - b[1]);
  plants.forEach(([x, y], i) => {
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k - 2) * 0.2 + (r() - 0.5) * 0.08;
      blade(g, x + (k - 2) * 0.45, y, 8 + r() * 3 - Math.abs(k - 2), a, (k - 2) * 0.35, 0.8, '#3f7458', '#8ebd9b');
    }
    const h = 15 + r() * 4;
    const tx = x + (r() - 0.5) * 1.5;
    stem(g, x, y, tx, y - h, (r() - 0.5) * 0.8, 0.55, '#4b7f5c');
    if (i === 2) {
      petal(g, tx, y - h - 1.4, 0.55, 1.6, 0.1, '#8d72d8', '#3e2a7a');
      return;
    }
    irisFlower(g, tx, y - h, 2.6 + r() * 0.3);
  });
  warmth(g, [-16, -26, 16, 8]);
  contour(ctx, c, '#24183a', 0.3, 0.6);
}

// --- daisies -----------------------------------------------------------------

function daisy(g, x, y, s, tilt) {
  for (let p = 0; p < 12; p++) {
    const a = (p / 12) * Math.PI * 2;
    const px = x + Math.cos(a) * s * 0.62;
    const py = y + Math.sin(a) * s * 0.62 * tilt;
    const shade = Math.cos(a) * 0.5 + Math.sin(a) * 0.6 > 0.35;
    g.save();
    g.translate(px, py);
    g.rotate(Math.atan2(Math.sin(a) * tilt, Math.cos(a)));
    g.beginPath();
    g.ellipse(0, 0, s * 0.46, s * 0.16, 0, 0, Math.PI * 2);
    g.fillStyle = shade ? '#e4e6da' : '#fffef8';
    g.fill();
    g.restore();
  }
  g.beginPath();
  g.ellipse(x, y, s * 0.3, s * 0.3 * tilt + 0.05, 0, 0, Math.PI * 2);
  const centre = g.createRadialGradient(x - s * 0.1, y - s * 0.1, 0, x, y, s * 0.32);
  centre.addColorStop(0, '#ffe066');
  centre.addColorStop(1, '#d99a1c');
  g.fillStyle = centre;
  g.fill();
}

/** Low mounds of fine leaves sprinkled with small white daisies. */
export function daisies(ctx) {
  soft(ctx, 1, 0.4, 15, 4, '#2b1408', 0.25, 1);
  const [c, g] = layerOf(ctx);
  const r = rng(29);
  const mounds = spots(3, 3, 31, 0.3);
  for (const [x, y] of mounds) {
    for (let k = 0; k < 9; k++) {
      const a = -Math.PI / 2 + (k / 8 - 0.5) * 3 + (r() - 0.5) * 0.3;
      leaf(g, x + (r() - 0.5) * 2, y + (r() - 0.5), 2.4 + r() * 1.2, a, 0.36, FOLIAGE(0.32 + r() * 0.15), FOLIAGE(0.62 + r() * 0.12));
    }
  }
  const blooms = [];
  for (const [x, y] of mounds) {
    const n = 3 + Math.floor(r() * 2);
    for (let k = 0; k < n; k++) blooms.push([x + (r() - 0.5) * 5, y - 2.5 - r() * 3, y]);
  }
  blooms.sort((a, b) => a[1] - b[1]);
  for (const [x, y, foot] of blooms) {
    stem(g, x + (r() - 0.5), foot - 0.5, x, y, (r() - 0.5) * 0.8, 0.3, '#5c9448');
    daisy(g, x, y, 1.05 + r() * 0.25, 0.72);
  }
  warmth(g, [-16, -12, 16, 8]);
  contour(ctx, c, LINE, 0.3, 0.6);
}

// --- crown imperials ---------------------------------------------------------

function bell(g, x, y, s, base, light, dark) {
  g.beginPath();
  g.moveTo(x - s * 0.18, y - s * 0.7);
  g.bezierCurveTo(x - s * 0.5, y - s * 0.4, x - s * 0.62, y + s * 0.3, x - s * 0.5, y + s * 0.62);
  g.quadraticCurveTo(x, y + s * 0.82, x + s * 0.5, y + s * 0.62);
  g.bezierCurveTo(x + s * 0.62, y + s * 0.3, x + s * 0.5, y - s * 0.4, x + s * 0.18, y - s * 0.7);
  g.closePath();
  const grad = g.createLinearGradient(x - s * 0.5, y - s * 0.6, x + s * 0.5, y + s * 0.7);
  grad.addColorStop(0, light);
  grad.addColorStop(0.5, base);
  grad.addColorStop(1, dark);
  g.fillStyle = grad;
  g.fill();
  g.beginPath();
  g.ellipse(x, y + s * 0.66, s * 0.42, s * 0.14, 0, 0, Math.PI * 2);
  g.fillStyle = dark;
  g.fill();
}

/** Crown imperials, native to the Zagros: a tall stem, a ring of hanging bells and a green tuft standing above them. */
export function crownImperials(ctx) {
  soft(ctx, 1, 0.4, 15, 4, '#2b1408', 0.25, 1);
  const [c, g] = layerOf(ctx);
  const r = rng(117);
  const kinds = [['#e06a22', '#ffb262', '#8f3110'], ['#f1b02a', '#ffe48a', '#a8660e'], ['#d6421f', '#ff8a5a', '#80200e']];
  const plants = [[-8, -2.5, 0], [3, -6, 1], [7.5, 3, 2], [-2.5, 4.5, 0]].sort((a, b) => a[1] - b[1]);
  for (const [x, y, kind] of plants) {
    const h = 17 + r() * 5;
    const tx = x + (r() - 0.5) * 1.2;
    const ty = y - h;
    // glossy leaves whorled round the lower stem
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI / 2 + (k % 2 ? 1 : -1) * (0.7 + r() * 0.5);
      leaf(g, x + (tx - x) * (k / 14), y - 1 - k * 1.1, 4 + r() * 1.5, a, 0.24, FOLIAGE(0.34 + r() * 0.1), FOLIAGE(0.68 + r() * 0.1));
    }
    stem(g, x, y, tx, ty + 1, (r() - 0.5) * 0.8, 0.85, '#4d7a3a');
    const [base, light, dark] = kinds[kind];
    const bells = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + r() * 0.3;
      bells.push([a, Math.sin(a)]);
    }
    bells.sort((a, b) => a[1] - b[1]);
    for (const [a] of bells) {
      const bx = tx + Math.cos(a) * 2.2;
      const by = ty + Math.sin(a) * 0.9 + 1.9;
      stem(g, tx, ty, bx, by - 1, 0, 0.32, '#5a7f3a');
      bell(g, bx, by, 1.9, base, light, dark);
    }
    for (let k = 0; k < 9; k++) {
      const a = -Math.PI / 2 + (k / 8 - 0.5) * 2.2 + (r() - 0.5) * 0.2;
      leaf(g, tx, ty - 0.2, 2.4 + r() * 1.2, a, 0.3, FOLIAGE(0.45), FOLIAGE(0.8));
    }
  }
  warmth(g, [-16, -28, 16, 8]);
  contour(ctx, c, '#3a2410', 0.3, 0.6);
}

// --- roses -------------------------------------------------------------------

function rose(g, x, y, s, base, light, dark, turn) {
  for (let p = 0; p < 5; p++) {
    const a = turn + (p / 5) * Math.PI * 2;
    petal(g, x + Math.cos(a) * s * 0.42, y + Math.sin(a) * s * 0.3, s * 0.52, s * 0.4, a, light, base, [-0.3, -0.4]);
  }
  petal(g, x, y - s * 0.06, s * 0.5, s * 0.4, 0, base, dark, [0.2, 0.2]);
  g.strokeStyle = light;
  g.lineWidth = 0.22;
  g.globalAlpha = 0.85;
  g.beginPath();
  g.ellipse(x - s * 0.04, y - s * 0.1, s * 0.3, s * 0.22, 0, Math.PI * 0.9, Math.PI * 2.1);
  g.stroke();
  g.beginPath();
  g.ellipse(x + s * 0.02, y - s * 0.08, s * 0.14, s * 0.1, 0, Math.PI * 1.6, Math.PI * 2.8);
  g.stroke();
  g.globalAlpha = 1;
}

/** A rose bush in glossy dark leaves, carrying deep red roses and a few buds. */
export function roses(ctx) {
  soft(ctx, 1.5, 0.4, 15, 4, '#2b1408', 0.3, 1);
  const [c, g] = layerOf(ctx);
  const sp = { ...SPECIES.apple, ramp: ROSE_LEAF, leaf: 2.2, round: 0.5, leaves: 3, spread: 0.5, droop: 0.15, gaps: 0 };
  crown(g, sp, [[0, -7, 13, 7], [-9, -6, 7, 5.5], [9, -6.5, 7, 5.5], [-3, -12, 8, 5], [5, -12.5, 7, 4.5]], sp.leaf, 211);
  const r = rng(212);
  const blooms = [[-8, -10], [-2.5, -15], [4.5, -15.5], [9.5, -10], [-4, -6], [3, -8], [10, -4.5], [-11, -4]].sort((a, b) => a[1] - b[1]);
  blooms.forEach(([x, y], i) => {
    const pink = i === 2 || i === 6;
    const [base, light, dark] = pink ? ['#e2668a', '#ffb3c6', '#9c2d4e'] : ['#c21f35', '#ff6b78', '#6e0a1a'];
    rose(g, x + (r() - 0.5), y + (r() - 0.5), 1.9 + r() * 0.4, base, light, dark, r() * Math.PI);
  });
  for (const [x, y] of [[-6, -13], [7, -12], [0, -4.5]]) {
    petal(g, x, y, 0.6, 0.95, 0.2, '#ff6b78', '#8e1426');
    leaf(g, x, y + 0.7, 1.2, Math.PI / 2 + 0.5, 0.4, FOLIAGE(0.35), FOLIAGE(0.6));
  }
  warmth(g, [-16, -20, 16, 2]);
  contour(ctx, c, '#1a3420', 0.36, 0.7);
}
