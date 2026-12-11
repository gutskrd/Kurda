// The planters the garden's flowers grow in, in makes that grow finer with the flowers they hold and as a flower is raised:
// a plain slatted crate, a box painted blue with a cream rim, a carved walnut box on corner posts, then dressed limestone,
// whitewash with a band of glazed tiles, hammered copper gone green at the rim, and white marble with gilded posts. The
// planter is painted in two halves, its back walls and soil before the flowers and its front walls after, so the stems
// rise out of the soil.
import { rng, soft } from './painter.js';
import { layerOf, contour } from './trees.js';
import { iso, onFace } from './iso.js';

const INK = '#3b2414';
/** Half the planter's width, in squares, and the thickness of its walls. */
const HALF = 0.39;
const WALL = 0.055;
/** How far a planter's walls reach from its square's middle, for what stands round it. */
export const PLANTER_HALF = HALF;
/** Half the width of a planter's corner post, where its make has posts. */
export const POST_HALF = 0.06;
/** Whether a planter of a make stands on corner posts. */
export const hasPosts = (make) => Boolean(MAKES[make].post);

function mix(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))));
  return `rgb(${ch.join(',')})`;
}

function shape(g, pts) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

function fill(g, pts, colour) {
  shape(g, pts);
  g.fillStyle = colour;
  g.fill();
}

function line(g, a, b, colour, width) {
  g.beginPath();
  g.moveTo(...a);
  g.lineTo(...b);
  g.strokeStyle = colour;
  g.lineWidth = width;
  g.stroke();
}

/**
 * The makes: their height, the wood of their walls (lit and shaded faces), the boards' seams, the rim, and the corner
 * posts. A painted make keeps its bare wood for the chips in its paint.
 */
const MAKES = {
  crate: { high: 4.2, lit: '#d7ae78', shade: '#a47a4a', boards: 3, gap: 0.32, rim: '#e2bf8c', post: null, wood: null },
  painted: { high: 4.6, lit: '#4a9bb3', shade: '#2f6f86', boards: 3, gap: 0, rim: '#f1e5c4', post: '#efe2bf', wood: '#b98c5a' },
  carved: { high: 5.2, lit: '#8a5532', shade: '#5c361d', boards: 2, gap: 0, rim: '#a46a3f', post: '#6e4124', wood: null },
  stone: { high: 5.2, lit: '#e4dac2', shade: '#b5a88b', boards: 1, gap: 0, rim: '#f3ecdb', post: null, wood: null, cut: true },
  tiled: { high: 5.4, lit: '#f4eee2', shade: '#cdc3b0', boards: 1, gap: 0, rim: '#e3d6bc', post: null, wood: null, cut: true },
  copper: { high: 5.4, lit: '#c97b45', shade: '#8c4c26', boards: 1, gap: 0, rim: '#62a897', post: null, wood: null, cut: true },
  marble: { high: 5.8, lit: '#f6f3ec', shade: '#cdc8be', boards: 1, gap: 0, rim: '#fdfbf6', post: '#d9b25a', wood: null, cut: true, knob: ['#fff0b8', '#9c7426'] },
};

/** The makes from plainest to finest: a flower raised to a new look moves a make up from its own. */
export const PLANTER_MAKES = Object.keys(MAKES);

/** Where the planter's soil lies, which is where the flowers stand. */
export const soilOf = (make) => MAKES[make].high - 0.8;

/** The back of the planter: its inside walls, the rim along them and the soil. */
function back(g, make, r) {
  const m = MAKES[make];
  const [h, t, Z, zs] = [HALF, WALL, m.high, soilOf(make)];
  const i = h - t;
  // the inside of the two back walls, in shade
  fill(g, [iso(-i, -i, zs), iso(-i, i, zs), iso(-i, i, Z), iso(-i, -i, Z)], mix(m.shade, -0.35));
  fill(g, [iso(-i, -i, zs), iso(i, -i, zs), iso(i, -i, Z), iso(-i, -i, Z)], mix(m.lit, -0.3));
  // the soil, dark and crumbly
  fill(g, [iso(-i, -i, zs), iso(i, -i, zs), iso(i, i, zs), iso(-i, i, zs)], '#4a2c1a');
  for (let k = 0; k < 40; k++) {
    const [x, y] = iso((r() - 0.5) * 2 * i, (r() - 0.5) * 2 * i, zs);
    g.beginPath();
    g.ellipse(x, y, 0.35 + r() * 0.4, 0.2 + r() * 0.2, 0, 0, Math.PI * 2);
    g.fillStyle = r() < 0.5 ? '#6b4329' : '#33200f';
    g.fill();
  }
  // the rim along the back walls
  fill(g, [iso(-h, -h, Z), iso(h, -h, Z), iso(h, -i, Z), iso(-i, -i, Z), iso(-i, h, Z), iso(-h, h, Z)], m.rim);
  line(g, iso(-i, -i, Z), iso(h, -i, Z), 'rgba(59, 36, 20, 0.5)', 0.14);
  line(g, iso(-i, -i, Z), iso(-i, h, Z), 'rgba(59, 36, 20, 0.5)', 0.14);
  if (m.post) post(g, m, -h, -h, make === 'carved' || make === 'marble');
}

/** Seams and grain across one face, from its left foot along to its right foot. */
function boards(g, m, a, b, r) {
  const Z = m.high;
  const at = (t, z) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - z];
  for (let k = 1; k < m.boards; k++) {
    const z = (Z * k) / m.boards;
    if (m.gap) fill(g, [at(0, z + m.gap / 2), at(1, z + m.gap / 2), at(1, z - m.gap / 2), at(0, z - m.gap / 2)], 'rgba(40, 22, 10, 0.85)');
    else line(g, at(0, z), at(1, z), 'rgba(40, 22, 10, 0.55)', 0.16);
  }
  for (let k = 0; k < (m.cut ? 0 : m.boards * 2); k++) {
    const z = (Z * (k + 0.5 + (r() - 0.5) * 0.5)) / (m.boards * 2);
    const t0 = r() * 0.4;
    line(g, at(t0, z), at(t0 + 0.25 + r() * 0.35, z + (r() - 0.5) * 0.15), 'rgba(60, 34, 14, 0.25)', 0.1);
  }
}

/** A small corner post standing past the walls, with a knob on top for the carved make. */
function post(g, m, x, y, knob) {
  const s = POST_HALF;
  const top = m.high + (knob ? 0.9 : 0.35);
  const right = [iso(x + s, y - s, 0), iso(x + s, y + s, 0), iso(x + s, y + s, top), iso(x + s, y - s, top)];
  const left = [iso(x - s, y + s, 0), iso(x + s, y + s, 0), iso(x + s, y + s, top), iso(x - s, y + s, top)];
  fill(g, right, mix(m.post, -0.3));
  fill(g, left, m.post);
  fill(g, [iso(x - s, y - s, top), iso(x + s, y - s, top), iso(x + s, y + s, top), iso(x - s, y + s, top)], mix(m.post, 0.25));
  line(g, iso(x + s, y + s, 0), iso(x + s, y + s, top), 'rgba(40, 22, 10, 0.5)', 0.12);
  if (!knob) return;
  const [kx, ky] = iso(x, y, top + 0.8);
  g.beginPath();
  g.arc(kx, ky, 1.15, 0, Math.PI * 2);
  const ball = g.createRadialGradient(kx - 0.4, ky - 0.4, 0, kx, ky, 1.2);
  const [light, dark] = m.knob ?? ['#c08455', '#5a331b'];
  ball.addColorStop(0, light);
  ball.addColorStop(1, dark);
  g.fillStyle = ball;
  g.fill();
}

/** The paint on the painted make, worn through to the wood here and there along its edges. */
function chips(g, m, a, b, r) {
  const at = (t, z) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - z];
  for (let k = 0; k < 5; k++) {
    const t = 0.08 + r() * 0.84;
    const z = r() < 0.5 ? m.high - 0.25 : 0.3 + r() * 0.4;
    const [x, y] = at(t, z);
    g.beginPath();
    g.ellipse(x, y, 0.5 + r() * 0.6, 0.22 + r() * 0.15, (b[1] - a[1]) / (b[0] - a[0]), 0, Math.PI * 2);
    g.fillStyle = m.wood;
    g.fill();
  }
}

/** A cream rosette stencilled on the painted make's face, in the face's own space. */
function rosette(g) {
  g.fillStyle = '#f3e7c6';
  for (let p = 0; p < 8; p++) {
    const a = (p / 8) * Math.PI * 2;
    g.beginPath();
    g.ellipse(Math.cos(a) * 0.17, Math.sin(a) * 0.4, 0.1, 0.22, a + Math.PI / 2, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.ellipse(0, 0, 0.1, 0.22, 0, 0, Math.PI * 2);
  g.fillStyle = '#e0a03c';
  g.fill();
  g.fillStyle = '#f3e7c6';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(s * 0.55, 0, 0.12, 0.16, 0, 0, Math.PI * 2);
    g.fill();
  }
}

/** A carved band along the walnut make's face: a running chain of diamonds cut in, light catching their lower edges. */
function frieze(g) {
  for (let k = -3; k <= 3; k++) {
    const x = k * 0.27;
    shape(g, [[x - 0.12, 0], [x, 0.42], [x + 0.12, 0], [x, -0.42]]);
    g.fillStyle = 'rgba(40, 20, 8, 0.55)';
    g.fill();
    shape(g, [[x - 0.06, 0], [x, 0.2], [x + 0.06, 0], [x, -0.2]]);
    g.fillStyle = 'rgba(230, 180, 120, 0.55)';
    g.fill();
  }
  for (const y of [-0.62, 0.62]) {
    g.beginPath();
    g.moveTo(-0.95, y);
    g.lineTo(0.95, y);
    g.strokeStyle = 'rgba(40, 20, 8, 0.5)';
    g.lineWidth = 0.06;
    g.stroke();
  }
}

/** Dressed stone in courses across a face, the upright joints staggered course by course. */
function coursed(g, m, a, b, r) {
  const at = (t, z) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - z];
  const rows = 3;
  for (let k = 0; k < rows; k++) {
    const [z0, z1] = [(m.high * k) / rows, (m.high * (k + 1)) / rows];
    if (k) line(g, at(0, z0), at(1, z0), 'rgba(110, 96, 70, 0.55)', 0.14);
    for (let t = k % 2 ? 0.22 : 0.42; t < 0.95; t += 0.4) line(g, at(t, z0), at(t, z1), 'rgba(110, 96, 70, 0.5)', 0.12);
    const [x, y] = at(0.1 + r() * 0.8, (z0 + z1) / 2);
    g.beginPath();
    g.ellipse(x, y, 0.5, 0.2, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(150, 132, 100, 0.25)';
    g.fill();
  }
}

/** A band of glazed tiles across a face, cobalt and turquoise by turns, each with a white flower at its heart. */
function tileRow(g, m, a, b) {
  const at = (t, z) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - z];
  const [z0, z1] = [m.high * 0.28, m.high * 0.72];
  const n = 4;
  for (let k = 0; k < n; k++) {
    const [t0, t1] = [0.04 + (0.92 * k) / n + 0.012, 0.04 + (0.92 * (k + 1)) / n - 0.012];
    fill(g, [at(t0, z0), at(t1, z0), at(t1, z1), at(t0, z1)], k % 2 ? '#3aa3a8' : '#2f6fae');
    const [cx, cy] = at((t0 + t1) / 2, (z0 + z1) / 2);
    g.fillStyle = '#f4efe2';
    for (let p = 0; p < 4; p++) {
      const ang = (p / 4) * Math.PI * 2 + Math.PI / 4;
      g.beginPath();
      g.ellipse(cx + Math.cos(ang) * 0.42, cy + Math.sin(ang) * 0.42, 0.28, 0.28, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath();
    g.arc(cx, cy, 0.22, 0, Math.PI * 2);
    g.fillStyle = '#e0a03c';
    g.fill();
  }
  for (const z of [z0 - 0.18, z1 + 0.18]) line(g, at(0.03, z), at(0.97, z), '#2f6fae', 0.16);
}

/** Hammered copper: small dents catching the light, a row of rivets top and foot, and green weathering under the rim. */
function hammered(g, m, a, b, r) {
  const at = (t, z) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - z];
  for (let k = 0; k < 26; k++) {
    const [x, y] = at(0.05 + r() * 0.9, 0.5 + r() * (m.high - 1.2));
    g.beginPath();
    g.ellipse(x, y, 0.4, 0.28, 0, 0, Math.PI * 2);
    g.fillStyle = r() < 0.5 ? 'rgba(255, 214, 160, 0.35)' : 'rgba(90, 40, 15, 0.2)';
    g.fill();
  }
  for (const z of [0.45, m.high - 0.75]) {
    for (let t = 0.08; t < 0.95; t += 0.14) {
      const [x, y] = at(t, z);
      g.beginPath();
      g.arc(x, y, 0.2, 0, Math.PI * 2);
      g.fillStyle = '#e9b27a';
      g.fill();
    }
  }
  for (let k = 0; k < 5; k++) {
    const t = 0.1 + r() * 0.8;
    const [x0, y0] = at(t, m.high - 0.3);
    const [, y1] = at(t, m.high - 1.4 - r() * 1.2);
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x0, y1);
    g.strokeStyle = 'rgba(98, 168, 151, 0.55)';
    g.lineWidth = 0.35;
    g.lineCap = 'round';
    g.stroke();
  }
}

/** Faint grey veins through white marble, and a gilded band a little under the rim. */
function veined(g, m, a, b, r) {
  const at = (t, z) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - z];
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    let [t, z] = [r() * 0.3, 0.3 + r() * 2];
    g.moveTo(...at(t, z));
    for (let s = 0; s < 6; s++) {
      t += 0.12 + r() * 0.06;
      z += (r() - 0.35) * 0.9;
      g.lineTo(...at(Math.min(t, 1), Math.max(0.2, Math.min(m.high - 0.6, z))));
    }
    g.strokeStyle = 'rgba(140, 136, 128, 0.35)';
    g.lineWidth = 0.12;
    g.stroke();
  }
  const z = m.high - 1.1;
  fill(g, [at(0, z), at(1, z), at(1, z - 0.4), at(0, z - 0.4)], '#d9b25a');
  line(g, at(0, z), at(1, z), '#fff0b8', 0.1);
}

/** The front of the planter: its two near walls with their boards and make, the rim along them, and its posts. */
function front(g, make, r) {
  const m = MAKES[make];
  const [h, t, Z] = [HALF, WALL, m.high];
  const i = h - t;
  const left = [iso(-h, h, 0), iso(h, h, 0), iso(h, h, Z), iso(-h, h, Z)];
  const right = [iso(h, h, 0), iso(h, -h, 0), iso(h, -h, Z), iso(h, h, Z)];
  const litFace = g.createLinearGradient(...iso(-h, h, Z / 2), ...iso(h, h, Z / 2));
  litFace.addColorStop(0, mix(m.lit, 0.12));
  litFace.addColorStop(1, m.lit);
  fill(g, left, litFace);
  fill(g, right, m.shade);
  boards(g, m, iso(-h, h, 0), iso(h, h, 0), r);
  boards(g, m, iso(h, h, 0), iso(h, -h, 0), r);
  if (make === 'painted') {
    chips(g, m, iso(-h, h, 0), iso(h, h, 0), r);
    chips(g, m, iso(h, h, 0), iso(h, -h, 0), r);
    onFace(g, iso(0, h, Z * 0.48), iso(h * 0.35, h, Z * 0.48), iso(0, h, Z * 0.48 + 1.6), rosette);
    onFace(g, iso(h, 0, Z * 0.48), iso(h, -h * 0.35, Z * 0.48), iso(h, 0, Z * 0.48 + 1.6), rosette);
  }
  const faces = [[iso(-h, h, 0), iso(h, h, 0)], [iso(h, h, 0), iso(h, -h, 0)]];
  const dress = { stone: coursed, tiled: tileRow, copper: hammered, marble: veined }[make];
  if (dress) for (const [a, b] of faces) dress(g, m, a, b, r);
  if (make === 'carved' || make === 'marble') {
    onFace(g, iso(0, h, Z * 0.55), iso(h * 0.95, h, Z * 0.55), iso(0, h, Z * 0.55 + 1.5), frieze);
    onFace(g, iso(h, 0, Z * 0.55), iso(h, -h * 0.95, Z * 0.55), iso(h, 0, Z * 0.55 + 1.5), frieze);
    // a plinth board along the foot
    fill(g, [iso(-h - 0.02, h + 0.02, 0), iso(h + 0.02, h + 0.02, 0), iso(h + 0.02, h + 0.02, 0.8), iso(-h - 0.02, h + 0.02, 0.8)], mix(m.lit, -0.25));
    fill(g, [iso(h + 0.02, h + 0.02, 0), iso(h + 0.02, -h - 0.02, 0), iso(h + 0.02, -h - 0.02, 0.8), iso(h + 0.02, h + 0.02, 0.8)], mix(m.shade, -0.25));
  }
  // the near corner where the two faces meet catches a line of light
  line(g, iso(h, h, 0.1), iso(h, h, Z - 0.1), mix(m.lit, 0.3), 0.18);
  // nails at the crate's board ends
  if (make === 'crate') {
    for (let k = 0; k < m.boards; k++) {
      const z = (Z * (k + 0.5)) / m.boards;
      for (const p of [iso(-h + 0.04, h, z), iso(h - 0.04, h, z), iso(h, h - 0.04, z), iso(h, -h + 0.04, z)]) {
        g.beginPath();
        g.arc(p[0], p[1], 0.16, 0, Math.PI * 2);
        g.fillStyle = '#4a4440';
        g.fill();
      }
    }
  }
  // the rim along the front walls
  fill(g, [iso(h, -h, Z), iso(h, h, Z), iso(-h, h, Z), iso(-i, i, Z), iso(i, i, Z), iso(i, -i, Z)], m.rim);
  line(g, iso(i, i, Z), iso(-i, i, Z), 'rgba(59, 36, 20, 0.45)', 0.12);
  line(g, iso(i, i, Z), iso(i, -i, Z), 'rgba(59, 36, 20, 0.45)', 0.12);
  fill(g, [iso(-h, h, Z), iso(h, h, Z), iso(h, h, Z - 0.35), iso(-h, h, Z - 0.35)], mix(m.rim, -0.1));
  fill(g, [iso(h, h, Z), iso(h, -h, Z), iso(h, -h, Z - 0.35), iso(h, h, Z - 0.35)], mix(m.rim, -0.3));
  if (m.post) for (const [x, y] of [[h, -h], [-h, h], [h, h]]) post(g, m, x, y, make === 'carved' || make === 'marble');
}

/** Paints one half of a planter in its own layer and inks it round. */
function half(ctx, make, paint, seed) {
  const [c, g] = layerOf(ctx);
  paint(g, make, rng(seed));
  contour(ctx, c, INK, 0.35, 0.7);
}

/** A planter of a make with something growing in it: the flowers, seeds or seedlings are drawn standing on its soil. */
export function planted(make, grow, k = 0.86) {
  return (ctx) => {
    soft(ctx, 1.5, 1.2, 21 * HALF * 2.1, 11 * HALF * 1.6, '#1d4a1d', 0.22, 1.2);
    half(ctx, make, back, 31);
    ctx.save();
    ctx.translate(0, iso(0, 0, soilOf(make))[1]);
    ctx.scale(k, k);
    grow(ctx);
    ctx.restore();
    half(ctx, make, front, 32);
  };
}
