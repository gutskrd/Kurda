// Flowers brimming over their planters, built the way the trees are: a dome of two-tone leaves and petals lit from the
// front left, inked round as one. Most grow wild or in courtyards across Kurdistan, like narcissus and crown imperials.
import { rng } from './painter.js';
import { layerOf, contour, warmth, leaf, crown, ramp, SPECIES } from './trees.js';

const LINE = '#1d3a1e';
const FOLIAGE = ramp(['#1a4234', '#275e38', '#3a823d', '#5ea646', '#9ccd5c', '#e2ee9e']);
const ROSE_LEAF = ramp(['#12322a', '#1c4a31', '#2a6636', '#43843f', '#72a952', '#b2d386']);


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


// --- brimming planters --------------------------------------------------------

const GREY_LEAF = ramp(['#1f3a33', '#2f5446', '#4a7461', '#6f9a80', '#a3c4a8', '#dbe9d6']);
const BLADE_LEAF = ramp(['#183a33', '#24533f', '#3a7458', '#5c9877', '#93c2a0', '#d2e8d2']);
const LAVENDER_LEAF = ramp(['#26382f', '#3a5246', '#5a7564', '#86a08a', '#b9ccb5', '#e6eee0']);

/** The mound of leaves filling a planter, about the middle of its soil: one broad dome with lobes out to its corners. */
const DOME = [[0, -2, 14, 6], [-9.5, 0.5, 6.5, 4.5], [9.5, 0.5, 6.5, 4.5], [0, 3, 10, 4.5], [-4.5, -5.5, 8, 4.5], [5, -6, 8, 4.5]];

function dome(g, leaves, seed, size = 2.1, high = 1) {
  const sp = { ...SPECIES.apple, ramp: leaves, leaf: size, round: 0.5, leaves: 3, spread: 0.5, droop: 0.15, gaps: 0 };
  crown(g, sp, DOME.map(([x, y, rx, ry]) => [x, y * high, rx, ry * high]), size, seed);
}

/** Places over the dome's face for flowers, kept a gap apart so none sits on another, the ones further back first. */
function over(r, n, gap, high = 1) {
  const area = DOME.map(([, , rx, ry]) => rx * ry);
  const total = area.reduce((a, b) => a + b, 0);
  const pts = [];
  for (let tries = 0; pts.length < n && tries < n * 80; tries++) {
    let pick = r() * total;
    let i = 0;
    while (pick > area[i]) pick -= area[i++];
    const [x, y, rx, ry] = DOME[i];
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.8;
    const px = x + Math.cos(a) * d * rx;
    const py = (y + Math.sin(a) * d * ry) * high - 0.8;
    if (pts.every(([qx, qy]) => Math.hypot(qx - px, (qy - py) * 1.5) > gap)) pts.push([px, py]);
  }
  return pts.sort((a, b) => a[1] - b[1]);
}

function tulip(g, x, y, s, [base, light, dark]) {
  petal(g, x - s * 0.34, y, s * 0.4, s * 0.72, -0.2, light, base, [-0.3, -0.5]);
  petal(g, x + s * 0.34, y, s * 0.4, s * 0.72, 0.2, base, dark, [-0.3, -0.5]);
  petal(g, x, y + s * 0.1, s * 0.44, s * 0.78, 0, light, base, [-0.4, -0.55]);
}

function sunflower(g, x, y, s) {
  for (const [ring, inner, outer] of [[0, '#f7c531', '#c98a12'], [1, '#ffe27a', '#e8a514']]) {
    for (let p = 0; p < 15; p++) {
      const a = (p / 15) * Math.PI * 2 + ring * 0.21;
      const d = s * (0.78 - ring * 0.08);
      petal(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.88, s * 0.44, s * 0.15, Math.atan2(Math.sin(a) * 0.88, Math.cos(a)), inner, outer, [-0.5, 0]);
    }
  }
  g.beginPath();
  g.ellipse(x, y, s * 0.5, s * 0.45, 0, 0, Math.PI * 2);
  const disc = g.createRadialGradient(x - s * 0.15, y - s * 0.15, 0, x, y, s * 0.55);
  disc.addColorStop(0, '#8a5a2c');
  disc.addColorStop(1, '#3d2210');
  g.fillStyle = disc;
  g.fill();
  g.fillStyle = 'rgba(30, 14, 4, 0.6)';
  for (let k = 0; k < 14; k++) {
    const a = k * 2.4;
    const d = Math.sqrt((k + 0.5) / 14) * s * 0.38;
    g.beginPath();
    g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.9, s * 0.05, 0, Math.PI * 2);
    g.fill();
  }
}

/** A spike of lavender: a thin stem and small florets crowding its upper half, palest at the tip. */
function spike(g, x0, y0, x1, y1) {
  stem(g, x0, y0, x1, y1, (x0 - x1) * 0.25, 0.28, '#7d9a6e');
  for (let k = 0; k < 8; k++) {
    const t = 0.48 + k * 0.07;
    const px = x0 + (x1 - x0) * t + (k % 2 ? 0.28 : -0.28);
    const py = y0 + (y1 - y0) * t;
    g.beginPath();
    g.ellipse(px, py, 0.62 - k * 0.04, 0.78, 0, 0, Math.PI * 2);
    g.fillStyle = k % 2 ? '#7f5dbd' : '#9f80d6';
    g.fill();
  }
  g.beginPath();
  g.ellipse(x1, y1 - 0.3, 0.32, 0.45, 0, 0, Math.PI * 2);
  g.fillStyle = '#d9cbf5';
  g.fill();
}

const RED = ['#d8352f', '#ff8f78', '#7f1a17'];
const PINK = ['#e7779e', '#ffd0df', '#a23e66'];
const SUN = ['#f3c02f', '#fff0a8', '#a8770c'];

/**
 * How each flower brims over its planter, drawn about the middle of the soil: a dome of its own leaves, then its flowers
 * over the dome, or rising out of it on their stems. Each names the ink its outline is drawn in.
 */
const BLOOMS = {
  daisies: { line: LINE, paint(g, r) {
    dome(g, FOLIAGE, 301, 1.8);
    for (const [x, y] of over(r, 36, 2.2)) daisy(g, x, y, 1.05 + r() * 0.3, 0.72);
  } },
  poppies: { line: '#3a1a12', paint(g, r) {
    dome(g, GREY_LEAF, 302, 2, 0.85);
    for (const [x, y] of over(r, 14, 3.8, 0.85)) {
      const h = 3 + r() * 6;
      const lean = (r() - 0.5) * 2 + x * 0.08;
      const [tx, ty] = [x + lean, y - h];
      stem(g, x, y + 1, tx, ty, -lean * 0.4, 0.4, '#6f9a52');
      if (r() < 0.14) petal(g, tx, ty - 0.6, 0.8, 1.15, 0.2, '#a7b98a', '#5f7d48');
      else poppy(g, tx, ty, 2.2 + r() * 0.5, r);
    }
  } },
  tulips: { line: '#3a1a12', paint(g, r) {
    dome(g, FOLIAGE, 303, 2, 0.7);
    const heads = over(r, 15, 3.4, 0.7);
    for (const [x, y] of heads) blade(g, x, y + 1.5, 6 + r() * 2, -Math.PI / 2 + (r() - 0.5) * 0.9, (r() - 0.5) * 2, 0.9, FOLIAGE(0.35), FOLIAGE(0.68));
    for (const [x, y] of heads) {
      const h = 5 + r() * 4;
      const lean = (r() - 0.5) * 1.2 + x * 0.05;
      stem(g, x, y + 1, x + lean, y - h, -lean * 0.3, 0.5, '#4f8a3a');
      tulip(g, x + lean, y - h - 1.2, 1.9 + r() * 0.3, x + (r() - 0.5) * 8 < 0 ? RED : PINK);
    }
  } },
  narcissus: { line: LINE, paint(g, r) {
    dome(g, BLADE_LEAF, 304, 1.9, 0.75);
    const clumps = over(r, 9, 4.5, 0.75);
    for (const [x, y] of clumps) {
      for (let k = 0; k < 4; k++) blade(g, x + (k - 1.5) * 0.5, y + 1, 5 + r() * 3, -Math.PI / 2 + (k - 1.5) * 0.28, (k - 1.5) * 0.8, 0.55, '#3f7a57', '#8fc29a');
    }
    for (const [x, y] of clumps) {
      const h = 6 + r() * 3;
      const [tx, ty] = [x + (r() - 0.5) * 2, y - h];
      stem(g, x, y + 0.5, tx, ty, (r() - 0.5) * 1.2, 0.45, '#4f8a5e');
      const n = 2 + (r() < 0.5 ? 1 : 0);
      for (let f = 0; f < n; f++) {
        const a = -Math.PI / 2 + (f - (n - 1) / 2) * 1.1;
        const [fx, fy] = [tx + Math.cos(a) * 2, ty + Math.sin(a) * 1.2 + 1.2];
        stem(g, tx, ty, fx, fy, 0, 0.28, '#5f9a62');
        narcissusFlower(g, fx, fy, 1.45 + r() * 0.25, r() * Math.PI);
      }
    }
  } },
  lavender: { line: '#2a2238', paint(g, r) {
    dome(g, LAVENDER_LEAF, 305, 1.6, 0.8);
    for (const [x, y] of over(r, 30, 2.1, 0.8)) {
      const h = 7 + r() * 5 - Math.abs(x) * 0.15;
      const lean = x * 0.22 + (r() - 0.5) * 1.2;
      spike(g, x, y + 0.5, x + lean, y - h);
    }
  } },
  irises: { line: '#24183a', paint(g, r) {
    dome(g, BLADE_LEAF, 306, 1.9, 0.7);
    const fans = over(r, 6, 6, 0.7);
    fans.forEach(([x, y], i) => {
      for (let k = 0; k < 5; k++) blade(g, x + (k - 2) * 0.45, y + 1, 8 + r() * 3 - Math.abs(k - 2), -Math.PI / 2 + (k - 2) * 0.2, (k - 2) * 0.35, 0.8, '#3f7458', '#8ebd9b');
      const h = 12 + r() * 4;
      const tx = x + (r() - 0.5) * 1.5;
      stem(g, x, y, tx, y - h, (r() - 0.5) * 0.8, 0.5, '#4b7f5c');
      if (i % 3 === 2) petal(g, tx, y - h - 1.4, 0.55, 1.6, 0.1, '#8d72d8', '#3e2a7a');
      else irisFlower(g, tx, y - h, 2.4 + r() * 0.3);
    });
  } },
  sunflowers: { line: '#3a2410', paint(g, r) {
    dome(g, FOLIAGE, 307, 2.6, 0.8);
    const stalks = [[-7, -3, 26], [3.5, -5, 31], [9, 0, 21], [-1.5, 1.5, 18]].sort((a, b) => a[1] - b[1]);
    for (const [x, y, h] of stalks) {
      const lean = x * 0.12;
      const [tx, ty] = [x + lean, y - h];
      stem(g, x, y, tx, ty, -lean * 0.5, 0.95, '#4f7f2e');
      for (const t of [0.35, 0.6]) leaf(g, x + lean * t, y - h * t, 5 + r() * 1.5, -Math.PI / 2 + (t < 0.5 ? -1.2 : 1.1), 0.55, FOLIAGE(0.36), FOLIAGE(0.7));
      sunflower(g, tx, ty, 3.4 + r() * 0.5);
    }
  } },
  roses: { line: '#1a3420', paint(g, r) {
    dome(g, ROSE_LEAF, 308, 2.1, 1.15);
    over(r, 15, 3.6, 1.15).forEach(([x, y], i) => {
      const [base, light, dark] = i % 5 === 2 ? ['#e2668a', '#ffb3c6', '#9c2d4e'] : ['#c21f35', '#ff6b78', '#6e0a1a'];
      if (i % 6 === 5) petal(g, x, y, 0.6, 0.95, 0.2, '#ff6b78', '#8e1426');
      else rose(g, x, y, 1.8 + r() * 0.4, base, light, dark, r() * Math.PI);
    });
  } },
  crownImperials: { line: '#3a2410', paint(g, r) {
    dome(g, FOLIAGE, 309, 2, 0.75);
    const kinds = [['#e06a22', '#ffb262', '#8f3110'], ['#f1b02a', '#ffe48a', '#a8660e'], ['#d6421f', '#ff8a5a', '#80200e']];
    const plants = [[-7.5, -3, 0], [3, -5.5, 1], [8, 0.5, 2], [-2, 1.5, 0]].sort((a, b) => a[1] - b[1]);
    for (const [x, y, kind] of plants) {
      const h = 16 + r() * 4;
      const tx = x + (r() - 0.5) * 1.2;
      const ty = y - h;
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
        const [bx, by] = [tx + Math.cos(a) * 2.2, ty + Math.sin(a) * 0.9 + 1.9];
        stem(g, tx, ty, bx, by - 1, 0, 0.32, '#5a7f3a');
        bell(g, bx, by, 1.9, base, light, dark);
      }
      for (let k = 0; k < 9; k++) leaf(g, tx, ty - 0.2, 2.4 + r() * 1.2, -Math.PI / 2 + (k / 8 - 0.5) * 2.2 + (r() - 0.5) * 0.2, 0.3, FOLIAGE(0.45), FOLIAGE(0.8));
    }
  } },
};

/** A flower kind brimming over its planter, painted about the middle of the planter's soil and inked round as one. */
export function blooming(kind) {
  const { paint, line } = BLOOMS[kind];
  const seed = 400 + Object.keys(BLOOMS).indexOf(kind) * 7;
  return (ctx) => {
    const [c, g] = layerOf(ctx);
    paint(g, rng(seed));
    warmth(g, [-16, -40, 16, 8]);
    contour(ctx, c, line, 0.3, 0.6);
  };
}

export { stem, blade, petal, poppy, narcissusFlower, irisFlower, daisy, bell, rose, tulip, sunflower, spike, RED, PINK, LINE, FOLIAGE, ROSE_LEAF, GREY_LEAF, BLADE_LEAF, LAVENDER_LEAF };
