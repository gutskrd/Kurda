// A village well that is rebuilt finer at each level it is raised to: oak staves and a windlass as bought, a shingled
// roof, then walls of fieldstone, dressed sandstone, brick under an iron arch and white stone banded with blue tiles,
// then a cast-iron pump pouring into a trough, and at the top a wind pump turning over it.
import { rng, soft } from './painter.js';
import { layerOf, contour, warmth, leaf, ramp } from './trees.js';
import { iso, block, material, face } from './iso.js';

const INK = '#3b2414';
const STAVES = ['#b07a46', '#a06d3c', '#b9844e', '#9a6538', '#a87444', '#b5804a'];
const SHINGLES = ['#8a5a36', '#7c4f2f', '#97643c', '#6f4529', '#855632'];
const COPPER = ['#c97a43', '#b8693a', '#d48a52', '#a85d33', '#c27040'];
const TERRACOTTA = ['#c8693c', '#b85a32', '#d47a48', '#a94f2c', '#c46238'];
const FIELD = ['#cfc7b2', '#bdb5a0', '#dad3c1', '#b0a894', '#c6bda6'];
const PALE = ['#f1ece0', '#e4ddcc', '#f7f3e9', '#d9d1bd', '#ebe4d3'];

/** What each kind of wall is laid of: courses and blocks across its front, the stones' colours and the mortar's. */
const WALLS = {
  fieldstone: { courses: 4, per: 8, stones: ['#a8a294', '#968f80', '#b7ae9a', '#8b8a86', '#a39785', '#bcb5a6'], mortar: '#5e574c', round: true },
  sandstone: { courses: 4, per: 8, stones: ['#d9b07a', '#cfa26a', '#e2bd88', '#c99a63', '#d6a874'], mortar: '#8c6e4a', joint: 0.014 },
  brick: { courses: 8, per: 15, stones: ['#b4552f', '#a64a2a', '#c06238', '#9c4527', '#b85d36'], mortar: '#d9ccb0', joint: 0.01 },
  plinth: { courses: 1, per: 7, stones: ['#e6e0cf', '#d8d1bf', '#efe9da'], mortar: '#9d9684', joint: 0.012 },
  marble: { courses: 1, per: 7, stones: ['#ece6d8', '#e2dccb', '#f2ede1', '#d9d2c0'], mortar: '#a9a28f', joint: 0.012 },
};

/** The paint of the ring on top of each wall: the front edge, the top lit to shaded, and how many joints cross it. */
const CAPS = {
  oak: { edge: '#7d4f2b', lit: '#d9a56c', mid: '#c08850', shade: '#9a663a', joints: 10, grain: 'rgba(70, 40, 18, 0.55)' },
  fieldstone: { edge: '#7f786a', lit: '#cfc8b8', mid: '#aea696', shade: '#8a8374', joints: 9, grain: 'rgba(50, 46, 40, 0.5)' },
  sandstone: { edge: '#a7845a', lit: '#f0d6aa', mid: '#d8b27e', shade: '#b08654', joints: 8, grain: 'rgba(90, 60, 30, 0.45)' },
  brick: { edge: '#9d9684', lit: '#f2ecdd', mid: '#d8d1bf', shade: '#b4ac97', joints: 12, grain: 'rgba(80, 74, 60, 0.4)' },
  marble: { edge: '#a9a28f', lit: '#ffffff', mid: '#ebe5d7', shade: '#c9c1ad', joints: 12, grain: 'rgba(90, 84, 70, 0.35)' },
};

/**
 * Each level's look: what its wall is built of, what stands over it, and what grows or stands round it. The wall changes
 * on the way up, so every step shows; the pump and the wind pump at the top make it plain the well has come of age.
 */
const LOOKS = [
  null,
  { wall: 'oak', over: 'beam' },
  { wall: 'oak', over: 'roof', roof: SHINGLES },
  { wall: 'fieldstone', over: 'roof', roof: SHINGLES, ivy: true, footing: FIELD },
  { wall: 'sandstone', over: 'roof', roof: TERRACOTTA, painted: true, ivy: true, lantern: true, footing: FIELD },
  { wall: 'brick', over: 'arch', ivy: true, lantern: true, footing: FIELD, flowers: true, copper: true },
  { wall: 'marble', over: 'roof', roof: COPPER, painted: true, vane: true, columns: true, lantern: true, footing: PALE, flowers: true, copper: true },
  { wall: 'marble', over: 'pump', footing: PALE, flowers: true },
  { wall: 'marble', over: 'pump', wind: true, footing: PALE, flowers: true },
];

const pick = (r, list) => list[Math.floor(r() * list.length)];
const IVY = ramp(['#16382a', '#21502f', '#326c37', '#4d8c42', '#7fb259', '#bcd98e']);

function mix(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))));
  return `rgb(${ch.join(',')})`;
}

/** Traces a path through points, closed. */
function shape(g, pts) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

/** Fills a traced shape and inks its edge. */
function inked(g, fill, width = 0.22) {
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.stroke();
}

/** A point on the well's round wall: angle round from the right (front is positive), height above the ground. */
const wall = (R, RY) => (th, h) => [R * Math.cos(th), RY * Math.sin(th) - h];

/** Points along the wall's front at one height, from one angle to another. */
function arc(at, th0, th1, h, steps = 8) {
  const pts = [];
  for (let k = 0; k <= steps; k++) pts.push(at(th0 + ((th1 - th0) * k) / steps, h));
  return pts;
}

/** The staved wall's front half: each stave a slightly different oak, lit toward the left, its grain drawn down it. */
function staves(g, at, H, r) {
  const count = 15;
  const [from, to] = [-0.1, Math.PI + 0.1];
  for (let i = 0; i < count; i++) {
    const th0 = from + ((to - from) * i) / count;
    const th1 = from + ((to - from) * (i + 1)) / count;
    const lit = -Math.cos((th0 + th1) / 2) * 0.22 + (r() - 0.5) * 0.06;
    shape(g, [...arc(at, th0, th1, 0, 3), ...arc(at, th1, th0, H, 3)]);
    g.fillStyle = mix(STAVES[i % STAVES.length], lit);
    g.fill();
    g.strokeStyle = 'rgba(58, 32, 14, 0.6)';
    g.lineWidth = 0.16;
    g.stroke();
    g.strokeStyle = 'rgba(70, 40, 18, 0.3)';
    g.lineWidth = 0.1;
    for (const t of [0.35, 0.7]) {
      const th = th0 + (th1 - th0) * (t + (r() - 0.5) * 0.1);
      const [x0, y0] = at(th, 0.4 + r() * 1.5);
      const [, y1] = at(th, H - 0.5 - r() * 1.5);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + (r() - 0.5) * 0.15, y1);
      g.stroke();
    }
  }
}

/** An iron hoop round the wall's front at a height, with a rivet on each stave. */
function hoop(g, at, h, colour = '#3f3a36', shine = '#8a847c') {
  shape(g, [...arc(at, -0.12, Math.PI + 0.12, h, 16), ...arc(at, Math.PI + 0.12, -0.12, h + 0.7, 16)]);
  g.fillStyle = colour;
  g.fill();
  g.beginPath();
  arc(at, 0.1, Math.PI - 0.1, h + 0.62, 16).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = shine;
  g.lineWidth = 0.14;
  g.stroke();
  for (let k = 1; k < 15; k++) {
    const [x, y] = at(-0.1 + ((Math.PI + 0.2) * (k + 0.5)) / 15, h + 0.35);
    g.beginPath();
    g.arc(x, y, 0.13, 0, Math.PI * 2);
    g.fillStyle = shine;
    g.fill();
  }
}

/** The ring on top of the wall, planks or stone, its front showing its thickness and the joints scored across it. */
function rim(g, R, RY, top, r, cap = CAPS.oak) {
  const ring = (rr, ry, a) => [rr * Math.cos(a), top + ry * Math.sin(a)];
  // the front edge of the rim, its thickness
  shape(g, [...Array.from({ length: 17 }, (_, k) => ring(R + 0.55, RY + 0.3, (Math.PI * k) / 16)), ...Array.from({ length: 17 }, (_, k) => ring(R + 0.55, RY + 0.3, Math.PI - (Math.PI * k) / 16)).map(([x, y]) => [x, y + 0.9])]);
  inked(g, cap.edge, 0.2);
  // the top of the ring
  g.beginPath();
  g.ellipse(0, top, R + 0.55, RY + 0.3, 0, 0, Math.PI * 2);
  g.ellipse(0, top, R - 1.3, RY - 0.85, 0, 0, Math.PI * 2, true);
  const wood = g.createLinearGradient(-R, 0, R, 0);
  wood.addColorStop(0, cap.lit);
  wood.addColorStop(0.5, cap.mid);
  wood.addColorStop(1, cap.shade);
  g.fillStyle = wood;
  g.fill('evenodd');
  g.strokeStyle = INK;
  g.lineWidth = 0.2;
  g.stroke();
  g.strokeStyle = cap.grain;
  g.lineWidth = 0.14;
  for (let k = 0; k < cap.joints; k++) {
    const a = (k / cap.joints) * Math.PI * 2 + 0.2 + (r() - 0.5) * 0.1;
    g.beginPath();
    g.moveTo(...ring(R + 0.5, RY + 0.28, a));
    g.lineTo(...ring(R - 1.25, RY - 0.82, a));
    g.stroke();
  }
}

/** A squared timber post from its foot up, its face lit on the left, its grain and the end of a peg drawn on it. */
function post(g, x, foot, head, w, lit, r) {
  shape(g, [[x - w / 2, foot], [x - w / 2, head], [x + w / 2, head], [x + w / 2, foot]]);
  const face = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  face.addColorStop(0, lit ? '#c18a55' : '#a06d40');
  face.addColorStop(0.7, lit ? '#a06c3e' : '#80522f');
  face.addColorStop(1, lit ? '#7a4d2a' : '#5e3b21');
  inked(g, face);
  g.strokeStyle = 'rgba(60, 34, 14, 0.4)';
  g.lineWidth = 0.1;
  for (const dx of [-0.25, 0.15]) {
    g.beginPath();
    g.moveTo(x + dx * w, foot - 0.4);
    g.lineTo(x + dx * w + (r() - 0.5) * 0.2, head + 0.6);
    g.stroke();
  }
}

/** The windlass: a roller between the posts with rope wound round its middle, and an iron crank out past the right post. */
function windlass(g, x0, x1, y, crank) {
  shape(g, [[x0, y - 0.85], [x1, y - 0.85], [x1, y + 0.85], [x0, y + 0.85]]);
  const roll = g.createLinearGradient(0, y - 0.85, 0, y + 0.85);
  roll.addColorStop(0, '#d29a62');
  roll.addColorStop(0.45, '#a46d3e');
  roll.addColorStop(1, '#6c4122');
  inked(g, roll, 0.2);
  shape(g, [[-2.6, y - 0.98], [2.6, y - 0.98], [2.6, y + 0.98], [-2.6, y + 0.98]]);
  const hemp = g.createLinearGradient(0, y - 0.98, 0, y + 0.98);
  hemp.addColorStop(0, '#ead7a8');
  hemp.addColorStop(0.5, '#cdb07a');
  hemp.addColorStop(1, '#8f7448');
  inked(g, hemp, 0.14);
  g.strokeStyle = 'rgba(96, 70, 36, 0.75)';
  g.lineWidth = 0.12;
  for (let x = -2.5; x < 2.5; x += 0.42) {
    g.beginPath();
    g.moveTo(x, y + 0.95);
    g.lineTo(x + 0.3, y - 0.95);
    g.stroke();
  }
  if (!crank) return;
  g.lineCap = 'round';
  for (const [w, c] of [[0.6, INK], [0.36, '#5b5650']]) {
    g.beginPath();
    g.moveTo(x1 + 0.2, y);
    g.lineTo(x1 + 1.5, y);
    g.lineTo(x1 + 1.5, y + 2.4);
    g.strokeStyle = c;
    g.lineWidth = w;
    g.stroke();
  }
  shape(g, [[x1 + 1.5, y + 2], [x1 + 3, y + 2], [x1 + 3, y + 2.8], [x1 + 1.5, y + 2.8]]);
  inked(g, '#9a6638', 0.18);
}

/** A bucket hanging over the shaft, staved oak bound in iron or beaten copper banded in brass, its bail up to the rope. */
function bucket(g, bx, by, copper = false) {
  shape(g, [[bx - 1.7, by - 3.1], [bx + 1.7, by - 3.1], [bx + 1.35, by], [bx - 1.35, by]]);
  const wood = g.createLinearGradient(bx - 1.7, 0, bx + 1.7, 0);
  wood.addColorStop(0, copper ? '#eaa56c' : '#c48f5a');
  wood.addColorStop(0.5, copper ? '#b8693a' : '#93603a');
  wood.addColorStop(1, copper ? '#7a3a1c' : '#5e3a20');
  inked(g, wood, 0.2);
  g.strokeStyle = 'rgba(70, 42, 22, 0.6)';
  g.lineWidth = 0.12;
  for (const d of copper ? [] : [-0.8, 0, 0.8]) {
    g.beginPath();
    g.moveTo(bx + d, by - 3);
    g.lineTo(bx + d * 0.82, by - 0.1);
    g.stroke();
  }
  g.strokeStyle = copper ? '#c99a3e' : '#3d3a38';
  g.lineWidth = 0.36;
  for (const t of [0.22, 0.72]) {
    g.beginPath();
    g.moveTo(bx - 1.7 + 0.35 * t, by - 3.1 + 3.1 * t);
    g.lineTo(bx + 1.7 - 0.35 * t, by - 3.1 + 3.1 * t);
    g.stroke();
  }
  g.beginPath();
  g.ellipse(bx, by - 3.1, 1.7, 0.5, 0, 0, Math.PI * 2);
  g.fillStyle = '#2f4a55';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 0.18;
  g.stroke();
  g.beginPath();
  g.moveTo(bx - 1.6, by - 3.1);
  g.quadraticCurveTo(bx, by - 6.2, bx + 1.6, by - 3.1);
  g.strokeStyle = '#4a4744';
  g.lineWidth = 0.22;
  g.stroke();
}

/**
 * The roof over the windlass, its near slope facing us: courses of shingles, clay tiles or copper laid from the eaves up,
 * a log along the ridge, and a board along the eaves, plain oak or painted blue with a white scallop.
 */
function roof(g, top, R, look, r) {
  const copper = look.roof === COPPER;
  const clay = look.roof === TERRACOTTA;
  const eave = top - 13.2;
  const ridge = top - 19;
  const [we, wr] = [R + 3.4, R + 2.5];
  const slope = [[-we, eave], [we, eave], [wr, ridge], [-wr, ridge]];
  // the shade it throws on the posts and the windlass below
  soft(g, 0.8, eave + 1.6, R + 1, 1.2, '#2a1a0e', 0.35, 0.6);
  shape(g, slope);
  inked(g, copper ? '#9a5530' : clay ? '#7a3018' : '#5e3b22', 0.24);
  g.save();
  shape(g, slope);
  g.clip();
  const tiles = look.roof;
  const courses = 5;
  for (let k = 0; k < courses; k++) {
    const y = eave - (k * (eave - ridge)) / courses + 0.3;
    const offset = k % 2 ? 0.95 : 0;
    for (let x = -we - 1 + offset; x < we + 1; x += 1.9) {
      const [x0, x1, y0] = [x + 0.06, x + 1.84, y - 1.9];
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y0);
      g.lineTo(x1, y - 0.5);
      g.quadraticCurveTo(x1, y, x1 - 0.5, y);
      g.lineTo(x0 + 0.5, y);
      g.quadraticCurveTo(x0, y, x0, y - 0.5);
      g.closePath();
      const lit = (-x / we) * 0.12 + (r() - 0.5) * 0.08 + (k / courses) * 0.06;
      g.fillStyle = mix(tiles[Math.floor(r() * tiles.length)], lit);
      g.fill();
      g.strokeStyle = 'rgba(45, 24, 10, 0.7)';
      g.lineWidth = 0.13;
      g.stroke();
      if (copper && r() < 0.35) soft(g, x + 0.9, y - 0.5, 0.5, 0.25, '#5fae94', 0.55, 0.1);
      // a clay tile is a half pipe: the light runs down its crown
      if (clay) {
        g.fillStyle = 'rgba(255, 214, 170, 0.32)';
        g.fillRect(x0 + 0.55, y0 + 0.1, 0.4, 1.6);
      }
    }
  }
  // the sun on the slope's left
  const sun = g.createLinearGradient(-we, 0, we, 0);
  sun.addColorStop(0, 'rgba(255, 230, 170, 0.28)');
  sun.addColorStop(0.5, 'rgba(255, 230, 170, 0)');
  sun.addColorStop(1, 'rgba(30, 20, 40, 0.18)');
  g.fillStyle = sun;
  g.fillRect(-we - 1, ridge - 1, we * 2 + 2, eave - ridge + 2);
  g.restore();
  // the board along the eaves: plain oak, then painted blue with a white scallop
  shape(g, [[-we - 0.2, eave], [we + 0.2, eave], [we, eave + 0.95], [-we, eave + 0.95]]);
  inked(g, look.painted ? '#2f6f8f' : '#7d4f2b', 0.2);
  if (look.painted) {
    g.strokeStyle = '#f4efe2';
    g.lineWidth = 0.16;
    g.beginPath();
    for (let x = -we + 0.4; x < we - 0.4; x += 1.1) {
      g.moveTo(x, eave + 0.3);
      g.quadraticCurveTo(x + 0.55, eave + 0.85, x + 1.1, eave + 0.3);
    }
    g.stroke();
  }
  // the boards up the roof's two ends
  g.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (const [w, colour] of [[1.05, INK], [0.75, look.painted ? '#2f6f8f' : '#8a5a33']]) {
      g.beginPath();
      g.moveTo(side * (we + 0.1), eave + 0.2);
      g.lineTo(side * (wr + 0.2), ridge);
      g.strokeStyle = colour;
      g.lineWidth = w;
      g.stroke();
    }
  }
  // the ridge log, its cut ends showing their rings
  shape(g, [[-wr - 0.6, ridge - 0.7], [wr + 0.6, ridge - 0.7], [wr + 0.6, ridge + 0.6], [-wr - 0.6, ridge + 0.6]]);
  const log = g.createLinearGradient(0, ridge - 0.7, 0, ridge + 0.6);
  log.addColorStop(0, copper ? '#e0a06a' : clay ? '#d47a48' : '#b07a48');
  log.addColorStop(1, copper ? '#8f4a26' : clay ? '#8a3a1c' : '#5e3b21');
  inked(g, log, 0.2);
  for (const x of [-wr - 0.6, wr + 0.6]) {
    g.beginPath();
    g.ellipse(x, ridge - 0.05, 0.35, 0.65, 0, 0, Math.PI * 2);
    g.fillStyle = copper ? '#e8b07a' : clay ? '#e89a68' : '#d6ae78';
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 0.14;
    g.stroke();
  }
  if (look.vane) weathervane(g, 0, ridge - 0.7);
}

/** A little copper bird turning on a rod over the ridge. */
function weathervane(g, x, y) {
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - 2.6);
  g.strokeStyle = INK;
  g.lineWidth = 0.4;
  g.stroke();
  g.beginPath();
  g.moveTo(x - 1.8, y - 1.3);
  g.lineTo(x + 1.8, y - 1.3);
  g.moveTo(x + 1.3, y - 1.75);
  g.lineTo(x + 1.9, y - 1.3);
  g.lineTo(x + 1.3, y - 0.85);
  g.strokeStyle = INK;
  g.lineWidth = 0.24;
  g.stroke();
  // a small bird perched on the arrow, facing the wind
  const by = y - 2.4;
  shape(g, [[x - 1.1, by - 1.3], [x - 2.9, by - 2.4], [x - 2.6, by - 1.5], [x - 1.1, by - 0.6]]);
  inked(g, '#b8693a', 0.16);
  g.beginPath();
  g.ellipse(x, by - 1.05, 1.55, 1, -0.18, 0, Math.PI * 2);
  inked(g, '#d4894c', 0.18);
  g.beginPath();
  g.arc(x + 1.35, by - 2.05, 0.78, 0, Math.PI * 2);
  inked(g, '#d4894c', 0.18);
  shape(g, [[x + 2.05, by - 2.3], [x + 2.85, by - 2.05], [x + 2.05, by - 1.8]]);
  inked(g, '#e8b070', 0.12);
  g.beginPath();
  g.moveTo(x + 0.6, by - 1.35);
  g.quadraticCurveTo(x - 0.4, by - 0.4, x - 1.3, by - 1);
  g.strokeStyle = INK;
  g.lineWidth = 0.14;
  g.stroke();
  g.beginPath();
  g.arc(x + 1.55, by - 2.2, 0.13, 0, Math.PI * 2);
  g.fillStyle = INK;
  g.fill();
}

/** A lantern hanging from a bracket, its glass warm with the light inside. */
function lantern(g, x, y) {
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + 1.6, y);
  g.lineTo(x + 1.6, y + 0.8);
  g.strokeStyle = INK;
  g.lineWidth = 0.3;
  g.stroke();
  const [lx, ly] = [x + 1.6, y + 0.8];
  soft(g, lx, ly + 2, 2.6, 2.6, '#ffd27a', 0.35, 0.8);
  shape(g, [[lx - 0.9, ly + 0.9], [lx + 0.9, ly + 0.9], [lx + 0.75, ly + 3.1], [lx - 0.75, ly + 3.1]]);
  const glow = g.createLinearGradient(0, ly + 0.9, 0, ly + 3.1);
  glow.addColorStop(0, '#fff3c2');
  glow.addColorStop(1, '#f2b04a');
  inked(g, glow, 0.2);
  shape(g, [[lx - 1.1, ly + 0.9], [lx, ly], [lx + 1.1, ly + 0.9]]);
  inked(g, '#3f3a36', 0.16);
  shape(g, [[lx - 0.95, ly + 3.1], [lx + 0.95, ly + 3.1], [lx + 0.95, ly + 3.5], [lx - 0.95, ly + 3.5]]);
  inked(g, '#3f3a36', 0.14);
  g.strokeStyle = '#3f3a36';
  g.lineWidth = 0.12;
  g.beginPath();
  g.moveTo(lx, ly + 0.95);
  g.lineTo(lx, ly + 3.05);
  g.stroke();
}

/** A ring of flat stones laid round the well's foot, each a little different, their near edges showing their thickness. */
function footing(g, R, RY, r, stones) {
  const at = (rr, ry, a) => [rr * Math.cos(a), ry * Math.sin(a)];
  let th = -0.25;
  while (th < Math.PI + 0.25) {
    const w = 0.3 + r() * 0.14;
    const [a0, a1] = [th + 0.03, th + w - 0.03];
    const out = 2.1 + (r() - 0.5) * 0.4;
    const rim = [];
    for (let k = 0; k <= 3; k++) rim.push(at(R + out, RY + out * 0.5, a0 + ((a1 - a0) * k) / 3));
    const inner = [];
    for (let k = 3; k >= 0; k--) inner.push(at(R - 0.2, RY - 0.1, a0 + ((a1 - a0) * k) / 3));
    const colour = stones[Math.floor(r() * stones.length)];
    // the stone's near edge, then its top
    shape(g, [...rim, ...rim.slice().reverse().map(([x, y]) => [x, y + 0.6])]);
    inked(g, mix(colour, -0.28), 0.14);
    shape(g, [...rim, ...inner]);
    inked(g, mix(colour, -Math.cos((a0 + a1) / 2) * 0.12), 0.14);
    th += w;
  }
}

/** Flowers in the grass at the well's foot: red and white heads over a few leaves. */
function footFlowers(g, at, r) {
  for (const th of [0.35, 0.75, 2.3, 2.75]) {
    const [x, y] = at(th, -1.2);
    const fx = x * 1.12;
    for (let k = 0; k < 4; k++) leaf(g, fx + (r() - 0.5) * 1.2, y + 0.3, 1.2 + r() * 0.5, -Math.PI / 2 + (k - 1.5) * 0.7, 0.55, IVY(0.4), IVY(0.65));
    for (let k = 0; k < 3; k++) {
      const [hx, hy] = [fx + (r() - 0.5) * 1.8, y - 0.8 - r() * 1];
      g.beginPath();
      g.arc(hx, hy, 0.42, 0, Math.PI * 2);
      g.fillStyle = k % 2 ? '#fdf6ea' : '#d9473a';
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 0.1;
      g.stroke();
      g.beginPath();
      g.arc(hx, hy, 0.14, 0, Math.PI * 2);
      g.fillStyle = '#f2c14e';
      g.fill();
    }
  }
}

/** A rounded fieldstone set in the wall, lit from the upper left, its edge wandering. */
function stoneBlob(g, cx, cy, rx, ry, colour, r) {
  g.beginPath();
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    const j = 0.88 + r() * 0.2;
    const [x, y] = [cx + Math.cos(a) * rx * j, cy + Math.sin(a) * ry * j];
    if (k) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.closePath();
  const fill = g.createRadialGradient(cx - rx * 0.35, cy - ry * 0.45, 0, cx, cy, Math.max(rx, ry) * 1.25);
  fill.addColorStop(0, mix(colour, 0.25));
  fill.addColorStop(0.55, colour);
  fill.addColorStop(1, mix(colour, -0.25));
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = 'rgba(40, 34, 28, 0.55)';
  g.lineWidth = 0.13;
  g.stroke();
}

/**
 * The front of a round wall of masonry between two heights: the mortar, then the courses of blocks over it, each block
 * lit by the way it faces, dressed stone squared along the curve and fieldstones rounded.
 */
function masonry(g, at, h0, h1, m, r) {
  const [a, b] = [-0.1, Math.PI + 0.1];
  const band = [...arc(at, a, b, h0, 16), ...arc(at, b, a, h1, 16)];
  shape(g, band);
  inked(g, m.mortar, 0.2);
  g.save();
  shape(g, band);
  g.clip();
  const span = (b - a) / m.per;
  const joint = m.joint ?? 0.012;
  for (let k = 0; k < m.courses; k++) {
    const lo = h0 + ((h1 - h0) * k) / m.courses;
    const hi = h0 + ((h1 - h0) * (k + 1)) / m.courses;
    const shift = (k % 2 ? 0.5 : 0) + (m.round ? (r() - 0.5) * 0.4 : 0);
    for (let i = -1; i <= m.per; i++) {
      const t0 = a + span * (i + shift);
      const t1 = t0 + span * (m.round ? 0.9 + r() * 0.25 : 1);
      const mid = (t0 + t1) / 2;
      const colour = mix(pick(r, m.stones), -Math.cos(mid) * 0.22 + (r() - 0.5) * 0.08);
      if (m.round) {
        const [xa] = at(t0, 0);
        const [xb] = at(t1, 0);
        const [cx, cy] = at(mid, (lo + hi) / 2);
        stoneBlob(g, cx, cy + (r() - 0.5) * 0.3, Math.abs(xb - xa) / 2 + 0.25, ((hi - lo) / 2) * 0.98, colour, r);
        continue;
      }
      const block = [...arc(at, t0 + joint, t1 - joint, lo + 0.09, 3), ...arc(at, t1 - joint, t0 + joint, hi - 0.09, 3)];
      shape(g, block);
      g.fillStyle = colour;
      g.fill();
      // the sun catches each block's upper edge, and its lower one sits in shade
      g.lineWidth = 0.14;
      g.strokeStyle = mix(colour, 0.3);
      g.beginPath();
      arc(at, t0 + joint, t1 - joint, hi - 0.14, 3).forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
      g.strokeStyle = mix(colour, -0.25);
      g.beginPath();
      arc(at, t0 + joint, t1 - joint, lo + 0.14, 3).forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    }
  }
  g.restore();
}

/** A band of glazed tiles let into a stone wall: cobalt and turquoise in turn, each with a white flower at its heart. */
function tileBand(g, at, h0, h1) {
  const [a, b] = [-0.1, Math.PI + 0.1];
  const n = 16;
  shape(g, [...arc(at, a, b, h0, 16), ...arc(at, b, a, h1, 16)]);
  inked(g, '#f2ede0', 0.18);
  for (let i = 0; i < n; i++) {
    const t0 = a + ((b - a) * i) / n + 0.008;
    const t1 = a + ((b - a) * (i + 1)) / n - 0.008;
    const mid = (t0 + t1) / 2;
    shape(g, [...arc(at, t0, t1, h0 + 0.12, 3), ...arc(at, t1, t0, h1 - 0.12, 3)]);
    g.fillStyle = mix(i % 2 ? '#3aa3a8' : '#2f62ad', -Math.cos(mid) * 0.18);
    g.fill();
    const [x, y] = at(mid, (h0 + h1) / 2);
    const w = Math.abs(at(t1, 0)[0] - at(t0, 0)[0]);
    for (const [dx, dy] of [[0, -0.32], [0, 0.32], [-0.3, 0], [0.3, 0]]) {
      g.beginPath();
      g.ellipse(x + dx * Math.min(1, w), y + dy, 0.2 * Math.min(1, w), 0.2, 0, 0, Math.PI * 2);
      g.fillStyle = '#fbf7ec';
      g.fill();
    }
    g.beginPath();
    g.ellipse(x, y, 0.14 * Math.min(1, w), 0.14, 0, 0, Math.PI * 2);
    g.fillStyle = '#f2c14e';
    g.fill();
  }
  // the gloss of the glaze along the band
  g.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  g.lineWidth = 0.16;
  g.beginPath();
  arc(at, 0.4, 2.2, h1 - 0.3, 12).forEach(([x, y], n2) => (n2 ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}

/** A pale stone column from its foot up: a plinth, a shaft with its flutes, and a capital under the roof. */
function column(g, x, foot, head, w, lit) {
  shape(g, [[x - w / 2, foot - 0.9], [x - w / 2, head + 1], [x + w / 2, head + 1], [x + w / 2, foot - 0.9]]);
  const stone = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  stone.addColorStop(0, lit ? '#fbf8ef' : '#e6e0d1');
  stone.addColorStop(0.6, lit ? '#e3dccb' : '#cbc3b0');
  stone.addColorStop(1, lit ? '#bdb5a1' : '#a39b87');
  inked(g, stone);
  g.strokeStyle = 'rgba(120, 110, 90, 0.45)';
  g.lineWidth = 0.1;
  for (const dx of [-0.2, 0.12]) {
    g.beginPath();
    g.moveTo(x + dx * w, foot - 1.2);
    g.lineTo(x + dx * w, head + 1.3);
    g.stroke();
  }
  for (const [y, wide, tall] of [[foot, 0.45, 0.9], [head, 0.55, 1]]) {
    shape(g, [[x - w / 2 - wide, y - (y === foot ? tall : 0)], [x + w / 2 + wide, y - (y === foot ? tall : 0)], [x + w / 2 + wide, y + (y === foot ? 0 : tall)], [x - w / 2 - wide, y + (y === foot ? 0 : tall)]]);
    inked(g, lit ? '#efe9da' : '#d6cfbd', 0.18);
  }
}

/** A wrought-iron arch over the wall in place of posts, scrolled at its shoulders, a pulley hung from its crown. */
function arch(g, R, top) {
  const x = R - 0.7;
  const [foot, shoulder, rise] = [top + 0.2, top - 13, 5.6];
  const path = () => {
    g.beginPath();
    g.moveTo(-x, foot);
    g.lineTo(-x, shoulder);
    g.ellipse(0, shoulder, x, rise, 0, Math.PI, Math.PI * 2);
    g.lineTo(x, foot);
  };
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [w, colour] of [[1, INK], [0.62, '#3a3a3e']]) {
    path();
    g.strokeStyle = colour;
    g.lineWidth = w;
    g.stroke();
  }
  // the light on the iron's left edges
  g.beginPath();
  g.moveTo(-x - 0.15, foot - 0.4);
  g.lineTo(-x - 0.15, shoulder);
  g.ellipse(0, shoulder, x + 0.15, rise + 0.15, 0, Math.PI, Math.PI * 1.45);
  g.strokeStyle = '#8d8a86';
  g.lineWidth = 0.18;
  g.stroke();
  // scrolls curling in from each upright under the shoulders
  for (const side of [-1, 1]) {
    for (const [cy, size] of [[shoulder + 1.4, 1.3], [shoulder - 2.2, 1]]) {
      const cx = side * (x - size);
      g.beginPath();
      for (let k = 0; k <= 30; k++) {
        const a = (k / 30) * Math.PI * 2.5;
        const rr = size * (1 - (k / 30) * 0.8);
        const [px, py] = [cx + side * Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.9];
        if (k) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
      g.strokeStyle = '#2f2f33';
      g.lineWidth = 0.32;
      g.stroke();
    }
  }
  // a finial at the crown, and the pulley hanging under it
  const crown = shoulder - rise;
  g.beginPath();
  g.moveTo(0, crown);
  g.lineTo(0, crown - 1.6);
  g.strokeStyle = INK;
  g.lineWidth = 0.4;
  g.stroke();
  g.beginPath();
  g.arc(0, crown - 1.9, 0.5, 0, Math.PI * 2);
  inked(g, '#c99a3e', 0.16);
  g.beginPath();
  g.moveTo(0, crown);
  g.lineTo(0, crown + 1.6);
  g.strokeStyle = INK;
  g.lineWidth = 0.35;
  g.stroke();
  g.beginPath();
  g.arc(0, crown + 2.9, 1.35, 0, Math.PI * 2);
  inked(g, '#5b5650', 0.22);
  g.beginPath();
  g.arc(0, crown + 2.9, 0.85, 0, Math.PI * 2);
  g.strokeStyle = '#2f2f33';
  g.lineWidth = 0.2;
  g.stroke();
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI;
    g.beginPath();
    g.moveTo(Math.cos(a) * 0.85, crown + 2.9 + Math.sin(a) * 0.85);
    g.lineTo(-Math.cos(a) * 0.85, crown + 2.9 - Math.sin(a) * 0.85);
    g.stroke();
  }
  return { pulley: [1.35, crown + 2.9], upright: x };
}

/** A chain down from a pulley: small links, one side on and the next edge on. */
function chain(g, x, y0, y1) {
  g.strokeStyle = '#4a4744';
  g.lineWidth = 0.16;
  for (let y = y0, k = 0; y < y1; y += 0.62, k++) {
    g.beginPath();
    if (k % 2) {
      g.moveTo(x, y);
      g.lineTo(x, y + 0.7);
    } else g.ellipse(x, y + 0.35, 0.26, 0.38, 0, 0, Math.PI * 2);
    g.stroke();
  }
}

/** A granite slab over the shaft, laid in two halves and speckled, its chamfered front edge showing its thickness. */
function lid(g, R, RY, y, r) {
  const [rx, ry] = [R + 0.45, RY + 0.25];
  const ring = (a, k = 1) => [rx * k * Math.cos(a), y + ry * k * Math.sin(a)];
  const front = Array.from({ length: 17 }, (_, k) => ring((Math.PI * k) / 16));
  shape(g, [...front, ...front.slice().reverse().map(([x, yy]) => [x, yy + 1.5])]);
  inked(g, '#5d646b', 0.2);
  g.beginPath();
  g.ellipse(0, y, rx, ry, 0, 0, Math.PI * 2);
  const top = g.createLinearGradient(-rx, 0, rx, 0);
  top.addColorStop(0, '#b9c0c6');
  top.addColorStop(0.55, '#8e969e');
  top.addColorStop(1, '#6a727a');
  inked(g, top, 0.2);
  // the chamfer round the top, catching the light, and the joint between the halves
  g.beginPath();
  g.ellipse(0, y, rx - 0.7, ry - 0.35, 0, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(230, 236, 240, 0.45)';
  g.lineWidth = 0.18;
  g.stroke();
  g.beginPath();
  g.moveTo(...ring(-2.2));
  g.lineTo(...ring(1.0));
  g.strokeStyle = 'rgba(40, 44, 48, 0.55)';
  g.lineWidth = 0.16;
  g.stroke();
  for (let k = 0; k < 60; k++) {
    const a = r() * Math.PI * 2;
    const [x, yy] = ring(a, Math.sqrt(r()) * 0.92);
    g.fillStyle = r() < 0.5 ? 'rgba(240, 244, 246, 0.55)' : 'rgba(40, 44, 48, 0.4)';
    g.fillRect(x, yy, 0.18, 0.12);
  }
}

/** A cast-iron hand pump, painted green and banded in brass, its handle up and its spout out to the right. Returns the spout's lip. */
function pump(g, x, base, reach = 3.6) {
  const [w, h] = [1.45, 8.6];
  g.beginPath();
  g.ellipse(x, base, 2.4, 0.85, 0, 0, Math.PI * 2);
  inked(g, '#2b2d2c', 0.18);
  const green = g.createLinearGradient(x - w, 0, x + w, 0);
  green.addColorStop(0, '#62a07a');
  green.addColorStop(0.45, '#2f6a4c');
  green.addColorStop(1, '#173828');
  const brass = g.createLinearGradient(x - w, 0, x + w, 0);
  brass.addColorStop(0, '#f6d98a');
  brass.addColorStop(0.5, '#c99a3e');
  brass.addColorStop(1, '#7a5a22');
  // the handle behind the body, pivoted at its head, its wooden grip up and to the left
  g.lineCap = 'round';
  for (const [lw, colour] of [[0.8, INK], [0.5, '#2b2d2c']]) {
    g.beginPath();
    g.moveTo(x - 0.2, base - h + 0.8);
    g.quadraticCurveTo(x - 3.5, base - h - 1.4, x - 6.4, base - h - 3.8);
    g.strokeStyle = colour;
    g.lineWidth = lw;
    g.stroke();
  }
  for (const [lw, colour] of [[1.25, INK], [0.95, '#9a6638']]) {
    g.beginPath();
    g.moveTo(x - 5.9, base - h - 3.3);
    g.lineTo(x - 7.4, base - h - 4.7);
    g.strokeStyle = colour;
    g.lineWidth = lw;
    g.stroke();
  }
  // the spout, out from the body and turned down at its end
  const lip = [x + w + reach, base - 5.2];
  for (const [lw, colour] of [[1.3, INK], [0.9, '#2f6a4c'], [0.25, '#7fb894']]) {
    g.beginPath();
    g.moveTo(x + w - 0.2, base - 6.4 - (lw === 0.25 ? 0.25 : 0));
    g.lineTo(x + w + reach - 0.8, base - 6.4 - (lw === 0.25 ? 0.25 : 0));
    g.quadraticCurveTo(lip[0], base - 6.4, lip[0], lip[1] - 0.3);
    g.strokeStyle = colour;
    g.lineWidth = lw;
    g.stroke();
  }
  shape(g, [[lip[0] - 0.7, lip[1] - 0.4], [lip[0] + 0.7, lip[1] - 0.4], [lip[0] + 0.7, lip[1] + 0.25], [lip[0] - 0.7, lip[1] + 0.25]]);
  inked(g, brass, 0.14);
  // the body, its brass bands, and its cap with a finial
  shape(g, [[x - w, base - 0.3], [x - w, base - h], [x + w, base - h], [x + w, base - 0.3]]);
  inked(g, green, 0.22);
  for (const y of [base - 1.4, base - h + 1.3]) {
    shape(g, [[x - w - 0.15, y - 0.45], [x + w + 0.15, y - 0.45], [x + w + 0.15, y + 0.45], [x - w - 0.15, y + 0.45]]);
    inked(g, brass, 0.14);
  }
  g.beginPath();
  g.moveTo(x - w - 0.35, base - h);
  g.quadraticCurveTo(x, base - h - 3.2, x + w + 0.35, base - h);
  g.closePath();
  inked(g, green, 0.2);
  g.beginPath();
  g.arc(x, base - h - 2.4, 0.55, 0, Math.PI * 2);
  inked(g, brass, 0.14);
  g.beginPath();
  g.arc(x - 0.2, base - h + 0.8, 0.35, 0, Math.PI * 2);
  inked(g, brass, 0.12);
  return lip;
}

/** A stone trough beside the well, square to the garden's grid, with water standing in it. Returns where the water is. */
function trough(g) {
  const paint = material({ top: '#e6e0d1', left: '#cdc5b1', right: '#a9a18c', rim: '#6d6553', mottle: ['#efe9da', '#b9b19c'], seed: 431 });
  block(g, [0.2, 0.64], [0.0, 0.24], [0, 3.8], paint);
  face(g, [iso(0.25, 0.04, 3.8), iso(0.59, 0.04, 3.8), iso(0.59, 0.2, 3.8), iso(0.25, 0.2, 3.8)], { base: '#3f7fa6', light: '#a9d8ee', lightAt: [0.3, 0.3], lightSize: 0.8, rim: '#2c5878', rimWidth: 0.6, rimSoft: 0.3, rimAlpha: 0.7 });
  return iso(0.4, 0.1, 3.8);
}

/** Water falling from a spout into the trough, with rings where it lands. */
function stream(g, [x0, y0], [x1, y1]) {
  g.lineCap = 'round';
  for (const [w, colour] of [[1.1, 'rgba(150, 205, 235, 0.6)'], [0.5, 'rgba(240, 250, 255, 0.9)']]) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(x0 + 0.1, (y0 + y1) / 2, x1, y1);
    g.strokeStyle = colour;
    g.lineWidth = w;
    g.stroke();
  }
  for (const [rx, a] of [[1.1, 0.8], [2, 0.45]]) {
    g.beginPath();
    g.ellipse(x1, y1 + 0.1, rx, rx * 0.32, 0, 0, Math.PI * 2);
    g.strokeStyle = `rgba(255, 255, 255, ${a})`;
    g.lineWidth = 0.16;
    g.stroke();
  }
}

/** A wind pump's lattice tower rising behind the well, its pump rod running down the middle to the pump. */
function tower(g, x, foot, head) {
  const leg = (side, t) => [x + side * (8.5 + (1.4 - 8.5) * t), foot + (head - foot) * t];
  const steel = (pts, w) => {
    for (const [lw, colour] of [[w + 0.3, INK], [w, '#9aa1a8']]) {
      g.beginPath();
      pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
      g.strokeStyle = colour;
      g.lineWidth = lw;
      g.stroke();
    }
  };
  g.lineCap = 'round';
  const steps = [0, 0.22, 0.42, 0.58, 0.72, 0.84, 0.93, 1];
  for (let i = 0; i < steps.length - 1; i++) {
    const [t0, t1] = [steps[i], steps[i + 1]];
    steel([leg(-1, t0), leg(1, t1)], 0.18);
    steel([leg(1, t0), leg(-1, t1)], 0.18);
    steel([leg(-1, t1), leg(1, t1)], 0.22);
  }
  steel([leg(-1, 0), leg(-1, 1)], 0.5);
  steel([leg(1, 0), leg(1, 1)], 0.5);
  // the platform at the top
  shape(g, [[x - 3, head - 0.2], [x + 3, head - 0.2], [x + 3, head + 0.8], [x - 3, head + 0.8]]);
  inked(g, '#7d848b', 0.2);
}

/**
 * The wind pump's wheel, turned a little from us: a ring of sails, cream with red tips in turn, round a hub, and the vane
 * behind it that keeps it to the wind.
 */
function wheel(g, x, y) {
  // the vane, its arm back to the right, its fin painted
  for (const [lw, colour] of [[0.7, INK], [0.45, '#7d848b']]) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 13, y - 1.6);
    g.strokeStyle = colour;
    g.lineWidth = lw;
    g.stroke();
  }
  shape(g, [[x + 10.5, y - 5.6], [x + 17, y - 6.2], [x + 17, y + 1.6], [x + 10.5, y + 1.6]]);
  inked(g, '#f3eee2', 0.22);
  shape(g, [[x + 10.5, y - 2.4], [x + 17, y - 2.7], [x + 17, y - 1.1], [x + 10.5, y - 0.9]]);
  inked(g, '#c8503a', 0.14);
  const [rx, ry, n] = [7.4, 10, 18];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const p = (rr, da) => [x + Math.cos(a + da) * rx * rr, y + Math.sin(a + da) * ry * rr];
    shape(g, [p(0.3, -0.07), p(1, -0.12), p(1, 0.12), p(0.3, 0.07)]);
    inked(g, mix(k % 2 ? '#efe9da' : '#f8f4ea', Math.cos(a + 0.6) * 0.12), 0.14);
    if (k % 2 === 0) {
      shape(g, [p(0.78, -0.105), p(1, -0.12), p(1, 0.12), p(0.78, 0.105)]);
      inked(g, '#c8503a', 0.12);
    }
  }
  for (const rr of [0.55, 0.95]) {
    g.beginPath();
    g.ellipse(x, y, rx * rr, ry * rr, 0, 0, Math.PI * 2);
    g.strokeStyle = '#5b6168';
    g.lineWidth = 0.2;
    g.stroke();
  }
  g.beginPath();
  g.ellipse(x, y, 1.3, 1.5, 0, 0, Math.PI * 2);
  inked(g, '#4a4f55', 0.2);
  g.beginPath();
  g.arc(x - 0.3, y - 0.4, 0.4, 0, Math.PI * 2);
  g.fillStyle = '#c99a3e';
  g.fill();
}

/** Ivy climbing a post or an upright from the ground, a leaf at every bend. */
function ivy(g, x, top, r) {
  const vine = [];
  for (let k = 0; k <= 12; k++) {
    const t = k / 12;
    vine.push([x + Math.sin(t * 9) * 0.6, 0.6 + (top - 10.5 - 0.6) * t]);
  }
  g.beginPath();
  vine.forEach(([vx, vy], i) => (i ? g.lineTo(vx, vy) : g.moveTo(vx, vy)));
  g.strokeStyle = '#3d5a2a';
  g.lineWidth = 0.3;
  g.stroke();
  vine.forEach(([vx, vy], k) => {
    const v = 0.45 + (r() - 0.5) * 0.2 - k * 0.006;
    leaf(g, vx, vy, 1.5 + r() * 0.6, (k % 2 ? -0.4 : Math.PI + 0.4) + (r() - 0.5) * 0.5, 0.62, IVY(v - 0.08), IVY(v + 0.2));
  });
}

/** The well at one of its looks, 1 as bought to 8 at the top. */
function paintWell(ctx, level) {
  const look = LOOKS[level];
  soft(ctx, 1.4, 0.8, 14, 4.4, '#1d4a1d', 0.35, 1.2);
  const [c, g] = layerOf(ctx);
  const r = rng(404);
  const R = 10.2;
  const RY = 4.1;
  const H = 7;
  const at = wall(R, RY);
  const top = -H;
  const pumped = look.over === 'pump';
  if (look.wind) tower(g, 0.6, -3.5, top - 34);
  if (look.footing) footing(g, R, RY, rng(405), look.footing);
  if (!pumped) {
    // the inside: the back of the shaft and its dark water
    g.beginPath();
    g.ellipse(0, top, R - 1.2, RY - 0.8, 0, 0, Math.PI * 2);
    g.fillStyle = look.wall === 'oak' ? '#3a2818' : '#33302b';
    g.fill();
    g.save();
    g.clip();
    g.beginPath();
    g.ellipse(0.3, top + 1.6, R - 1.8, RY - 1.1, 0, 0, Math.PI * 2);
    g.fillStyle = '#16232b';
    g.fill();
    g.beginPath();
    g.ellipse(2.2, top + 2.1, 3.6, 0.7, -0.05, 0, Math.PI * 2);
    g.fillStyle = 'rgba(110, 160, 190, 0.45)';
    g.fill();
    g.restore();
  }
  // the wall, and the ring or the slab on top of it
  if (look.wall === 'oak') {
    staves(g, at, H, r);
    hoop(g, at, 1.2);
    hoop(g, at, H - 2.1);
  } else if (look.wall === 'brick') {
    masonry(g, at, 0, 1.3, WALLS.plinth, r);
    masonry(g, at, 1.3, H, WALLS.brick, r);
  } else if (look.wall === 'marble') {
    masonry(g, at, 0, 3.1, WALLS.marble, r);
    tileBand(g, at, 3.1, 4.7);
    masonry(g, at, 4.7, H, WALLS.marble, r);
  } else masonry(g, at, 0, H, WALLS[look.wall], r);
  if (pumped) lid(g, R, RY, top - 0.5, rng(408));
  else rim(g, R, RY, top - 0.1, r, CAPS[look.wall]);
  // what stands over it: posts or columns with a windlass, an iron arch with a pulley, or the pump
  const head = top - (level >= 2 ? 16.5 : 14.5);
  const wy = top - 8.6;
  const [bx, by] = [0.5, wy + 6.9];
  if (look.over === 'beam' || look.over === 'roof') {
    if (look.columns) {
      column(g, -R + 0.1, 0.6, head, 1.7, true);
      column(g, R - 0.1, 0.6, head, 1.7, false);
    } else {
      post(g, -R + 0.1, 0.6, head, 1.6, true, r);
      post(g, R - 0.1, 0.6, head, 1.6, false, r);
    }
    windlass(g, -R + 0.9, R - 0.9, wy, true);
    g.strokeStyle = '#cdb07a';
    g.lineWidth = 0.34;
    g.beginPath();
    g.moveTo(bx, wy + 0.9);
    g.lineTo(bx, by - 4.6);
    g.stroke();
    bucket(g, bx, by, look.copper);
    if (look.over === 'roof') roof(g, top, R, look, rng(406 + level));
    else {
      // a plain beam across the posts' heads
      shape(g, [[-R - 1.2, head - 1.1], [R + 1.2, head - 1.1], [R + 1.2, head + 0.3], [-R - 1.2, head + 0.3]]);
      inked(g, '#8f5d34', 0.2);
    }
    if (look.lantern) lantern(g, R + 0.7, top - 11.8);
  } else if (look.over === 'arch') {
    const { pulley, upright } = arch(g, R, top);
    chain(g, pulley[0], pulley[1], by - 4.7);
    bucket(g, pulley[0], by, true);
    if (look.lantern) lantern(g, upright + 0.2, top - 11.8);
  }
  let water = null;
  let lip = null;
  if (pumped) {
    if (look.wind) {
      // the pump rod down from the tower's head
      g.beginPath();
      g.moveTo(0.6, top - 34);
      g.lineTo(0.6, top - 16);
      g.strokeStyle = '#5b5650';
      g.lineWidth = 0.3;
      g.stroke();
    }
    // the pump a size up from its drawing, so it holds its own on the slab
    const k = 1.35;
    g.save();
    g.translate(0.6, top - 1);
    g.scale(k, k);
    const [lx, ly] = pump(g, 0, 0, 2.9);
    g.restore();
    lip = [0.6 + lx * k, top - 1 + ly * k];
  }
  if (look.ivy) ivy(g, look.over === 'arch' ? -R + 0.7 : -R + 0.1, top, r);
  if (look.flowers) footFlowers(g, at, rng(407));
  // grass tufts at the foot
  g.lineCap = 'round';
  for (const th of [0.15, 1.25, 2.05, 2.95]) {
    const [x0, y0] = at(th, look.footing ? -1.4 : -0.2);
    const [x, y] = [x0 * (look.footing ? 1.2 : 1.03), y0];
    for (let k = 0; k < 5; k++) {
      g.beginPath();
      g.moveTo(x + (k - 2) * 0.25, y + 0.3);
      g.quadraticCurveTo(x + (k - 2) * 0.4, y - 0.6, x + (k - 2) * 0.6 + (r() - 0.5) * 0.3, y - 1 - r() * 0.7);
      g.strokeStyle = k % 2 ? '#5f9a3e' : '#8cc25a';
      g.lineWidth = 0.28;
      g.stroke();
    }
  }
  if (pumped) {
    water = trough(g);
    stream(g, lip, [water[0] - 0.4, water[1] - 0.3]);
  }
  if (look.wind) wheel(g, 0.6, top - 37);
  // a clay jug left by the well
  const [jx, jy] = [-12.8, 3.6];
  soft(g, jx + 1.8, jy - 0.3, 2.6, 0.8, '#1d3a1e', 0.35, 0.3);
  g.beginPath();
  g.moveTo(jx - 0.7, jy - 5.4);
  g.quadraticCurveTo(jx - 0.6, jy - 4.2, jx - 1.9, jy - 3);
  g.bezierCurveTo(jx - 2.9, jy - 1.6, jx - 2.2, jy + 0.1, jx, jy + 0.2);
  g.bezierCurveTo(jx + 2.2, jy + 0.1, jx + 2.9, jy - 1.6, jx + 1.9, jy - 3);
  g.quadraticCurveTo(jx + 0.6, jy - 4.2, jx + 0.7, jy - 5.4);
  g.closePath();
  const clay = g.createLinearGradient(jx - 2.6, 0, jx + 2.6, 0);
  clay.addColorStop(0, '#f0a46e');
  clay.addColorStop(0.4, '#c8693c');
  clay.addColorStop(1, '#7c3519');
  inked(g, clay, 0.18);
  g.beginPath();
  g.ellipse(jx, jy - 5.4, 0.95, 0.32, 0, 0, Math.PI * 2);
  g.fillStyle = '#5a2410';
  g.fill();
  g.strokeStyle = '#f6dcc0';
  g.lineWidth = 0.18;
  g.beginPath();
  for (let k = 0; k <= 8; k++) g.lineTo(jx - 2.1 + k * 0.52, jy - 2.4 + (k % 2 ? -0.35 : 0.1));
  g.stroke();
  g.beginPath();
  g.moveTo(jx + 0.8, jy - 4.8);
  g.bezierCurveTo(jx + 2.9, jy - 5.4, jx + 3.2, jy - 2.8, jx + 2.2, jy - 2.4);
  g.strokeStyle = '#9a4a24';
  g.lineWidth = 0.45;
  g.stroke();
  warmth(g, [-16, look.wind ? -62 : -34, 16, 4]);
  contour(ctx, c, '#3b2a1e', 0.4, 0.75);
}

/** The well's painter at one of its looks, 1 as bought to 8 at the top. */
export const wellAt = (level) => (ctx) => paintWell(ctx, level);

// The well's oak, shingles and lantern, which the hut beside the garden is built of too.
export { INK, STAVES, SHINGLES, FIELD, mix, lantern, shape, inked, stoneBlob };
