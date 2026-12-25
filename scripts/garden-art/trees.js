// The garden's trees, built from leaves: sprays of small two-tone leaves laid over rounded clumps and lit from the front
// left, so each crown reads as one mass with a sunlit shoulder and a deep underside. A dark contour runs round the whole
// tree, branches show through gaps in the leaves, and the trunk flares into roots among tufts and pebbles.
import { rng, noise2, stroke, curve, soft, trace } from './painter.js';

function unit(v) {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
}
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, t) => {
  const k = clamp((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/** The sun stands to the left, above and in front, as it does for the hill and the clouds. */
const LIGHT = unit([-0.58, -0.68, 0.48]);
const LIGHT2 = unit([-0.65, -0.76]);

function rgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A colour ramp from the deepest shade to sunlit leaf, read at any value from 0 to 1. */
function ramp(stops) {
  const cols = stops.map(rgb);
  return (v) => {
    const t = clamp(v) * (cols.length - 1);
    const i = Math.min(cols.length - 2, Math.floor(t));
    const f = t - i;
    return `rgb(${cols[i].map((a, k) => Math.round(a + (cols[i + 1][k] - a) * f)).join(',')})`;
  };
}

/** One leaf from stalk to tip; the half that faces the sun is a step brighter than the other. */
function leaf(g, x, y, len, angle, round, dark, lit) {
  const w = len * round;
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.42, -w, len, 0);
  g.quadraticCurveTo(len * 0.42, w, 0, 0);
  g.fillStyle = dark;
  g.fill();
  const side = LIGHT2[0] * Math.sin(angle) - LIGHT2[1] * Math.cos(angle) > 0 ? -1 : 1;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.42, side * w, len, 0);
  g.closePath();
  g.fillStyle = lit;
  g.fill();
  g.restore();
}

/** A spray of leaves fanning out from one twig. */
function spray(g, x, y, out, len, sp, v, r) {
  const n = sp.leaves;
  for (let i = 0; i < n; i++) {
    const off = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2 * sp.spread;
    const a = out + off + (r() - 0.5) * 0.35;
    const l = len * (Math.abs(off) < 0.01 ? 1 : 0.84) * (0.85 + r() * 0.3);
    const vv = v + (r() - 0.5) * 0.07;
    leaf(g, x, y, l, a, sp.round, sp.ramp(vv - 0.05), sp.ramp(vv + 0.1));
  }
}

/** How lit a point of the crown is, from its own clump's bulge and the bulge of the whole crown. */
function shade(u, v, z, mu, mv) {
  const mz = Math.sqrt(Math.max(0.04, 1 - mu * mu - mv * mv));
  const n = unit([u * 0.55 + mu * 0.45, v * 0.55 + mv * 0.45, z * 0.55 + mz * 0.45]);
  const lam = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
  return 0.08 + 0.94 * clamp((lam + 0.25) / 1.25);
}

const turnDown = (a, k) => a + Math.atan2(Math.sin(Math.PI / 2 - a), Math.cos(Math.PI / 2 - a)) * k;

/** The rounded mass of a crown: its dark inside first, then whatever shows through (branches), then the leaves, back to front. */
function crown(g, sp, clumps, L, seed, inside) {
  const r = rng(seed);
  const gaps = noise2(seed + 3);
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const [x, y, rx, ry] of clumps) {
    x0 = Math.min(x0, x - rx);
    x1 = Math.max(x1, x + rx);
    y0 = Math.min(y0, y - ry);
    y1 = Math.max(y1, y + ry);
  }
  const C = [(x0 + x1) / 2, (y0 + y1) / 2];
  const R = [(x1 - x0) / 2, (y1 - y0) / 2];
  for (const [x, y, rx, ry] of clumps) {
    g.beginPath();
    g.ellipse(x, y + ry * 0.04, rx * 0.9, ry * 0.88, 0, 0, Math.PI * 2);
    g.fillStyle = sp.ramp(0.02);
    g.fill();
  }
  inside?.();
  const order = clumps.map((c, i) => ({ c, i })).sort((a, b) => a.c[1] + a.c[3] * 0.3 - (b.c[1] + b.c[3] * 0.3));
  order.forEach(({ c: [x, y, rx, ry] }, k) => {
    const n = Math.max(6, Math.round((Math.PI * rx * ry) / (L * L * 0.5)));
    const turn = r() * Math.PI * 2;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const d = Math.sqrt((i + 0.5) / n);
      const a = i * 2.39996 + turn;
      const u = Math.cos(a) * d + (r() - 0.5) * 0.12;
      const v = Math.sin(a) * d + (r() - 0.5) * 0.12;
      pts.push([u, v, Math.sqrt(Math.max(0, 1 - u * u - v * v))]);
    }
    pts.sort((a, b) => a[2] - b[2]);
    const back = 1 - k / Math.max(1, order.length - 1);
    for (const [u, v, z] of pts) {
      const X = x + u * rx * 0.92;
      const Y = y + v * ry * 0.92;
      const mu = (X - C[0]) / R[0];
      const mv = (Y - C[1]) / R[1];
      // a few gaps low in the crown, where the branches show
      if (sp.gaps && mv > -0.1 && z > 0.45 && gaps(X / 4.5, Y / 4.5) > 1 - sp.gaps) continue;
      let val = shade(u, v, z, mu, mv);
      val -= 0.2 * smooth(-0.1, 1, mv);
      val -= 0.14 * (1 - z) * (v > -0.3 ? 1 : 0.4);
      val -= 0.1 * back;
      val += (r() - 0.5) * 0.1;
      val = val * 0.75 + (Math.round(val * 5) / 5) * 0.25;
      const out = turnDown(Math.atan2(v * ry, u * rx) + (r() - 0.5) * 0.5, sp.droop);
      spray(g, X, Y, out, L * (0.9 + r() * 0.2), sp, val, r);
    }
  });
}

/** A pine's tier: needles fanning out and down from a cone, its skirt hanging over the tier below. */
function tier(g, sp, [x, y, w, h], L, seed, upper) {
  const r = rng(seed);
  const apex = y - h * 0.6;
  const foot = y + h * 0.42;
  const pts = [];
  const rows = Math.max(3, Math.round((foot - apex) / (L * 0.55)));
  for (let i = 1; i <= rows; i++) {
    const t = i / rows;
    const half = w * t;
    const cols = Math.round((half * 2) / (L * 0.6));
    for (let j = 0; j <= cols; j++) {
      // a row too narrow for two tufts gets one in the middle, so the tip does not fork
      const s = cols < 2 && !upper ? 0 : (j / Math.max(1, cols)) * 2 - 1;
      if (cols < 2 && !upper && j > 0) break;
      const calm = upper ? 1 : smooth(0, 0.5, t);
      pts.push([x + s * half + (r() - 0.5) * L * 0.4 * calm, apex + (foot - apex) * t + (r() - 0.5) * L * 0.3 * calm, s, t]);
    }
  }
  pts.sort((a, b) => a[3] - b[3] || Math.abs(b[2]) - Math.abs(a[2]));
  for (const [px, py, s, t] of pts) {
    const nx = s * 0.85;
    const n = unit([nx, -0.45, Math.sqrt(Math.max(0.05, 1 - nx * nx))]);
    let val = 0.08 + 0.94 * clamp((n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2] + 0.25) / 1.25);
    // the skirt of the tier above shades this one's top
    if (upper) val -= 0.28 * (1 - smooth(0.2, 0.6, t));
    val -= 0.12 * smooth(0.75, 1, t) * (s > 0 ? 1 : 0.4);
    val += (r() - 0.5) * 0.1;
    val = val * 0.75 + (Math.round(val * 5) / 5) * 0.25;
    const out = Math.PI / 2 - s * (1.05 - t * 0.25) + (r() - 0.5) * 0.3;
    spray(g, px, py, out, L * (0.75 + t * 0.4), sp, val, r);
  }
  if (!upper) {
    // the leader: a few short needles pointing up from the very top, so the tree ends in one tip
    for (const [a, len, v] of [[-Math.PI / 2 - 0.22, 0.6, 0.5], [-Math.PI / 2 + 0.22, 0.6, 0.42], [-Math.PI / 2, 1.05, 0.62]]) {
      leaf(g, x, apex + L * 0.9, L * len, a, sp.round, sp.ramp(v - 0.05), sp.ramp(v + 0.1));
    }
  }
}

/** The trunk, flaring into roots at the foot, lit on its left side and furrowed with bark. */
function trunk(g, t, bark, seed) {
  const r = rng(seed);
  const { h, w, lean = 0 } = t;
  const mid = (s) => lean * s * s + Math.sin(s * 5 + seed) * 0.25;
  const half = (s) => w * (0.6 + 0.4 * (1 - s) ** 2);
  const left = [];
  const right = [];
  for (let i = 12; i >= 2; i--) left.push([mid(i / 12) - half(i / 12), (-h * i) / 12]);
  for (let i = 2; i <= 12; i++) right.push([mid(i / 12) + half(i / 12), (-h * i) / 12]);
  const roots = [
    [-w * 1.3, -h * 0.07], [-w * 1.8, -0.2], [-w * 2.3, 0.7], [-w * 1.1, 0.4], [-w * 0.2, 1.4],
    [w * 0.5, 0.4], [w * 1.5, 0.3], [w * 2.1, 0.6], [w * 1.25, -h * 0.07],
  ];
  const pts = [...left, ...roots, ...right];
  trace(g, pts);
  g.fillStyle = bark.base;
  g.fill();
  g.save();
  trace(g, pts);
  g.clip();
  const across = g.createLinearGradient(-w * 1.3, 0, w * 1.3, 0);
  across.addColorStop(0, bark.light);
  across.addColorStop(0.34, bark.base);
  across.addColorStop(0.62, bark.base);
  across.addColorStop(1, bark.dark);
  g.fillStyle = across;
  g.fillRect(-w * 3 - Math.abs(lean), -h - 2, w * 6 + Math.abs(lean) * 2, h + 4);
  if (bark.marks) {
    // a birch's dark lenticels: short ragged dashes across the trunk
    for (let i = 0; i < Math.round(h / 3); i++) {
      const s = 0.1 + r() * 0.85;
      const y = -h * s;
      const x = mid(s) + (r() - 0.5) * half(s) * 1.4;
      stroke(g, [[x - 0.9, y], [x, y + 0.15], [x + 0.9, y - 0.1]], bark.mark, 0.55 + r() * 0.35, 0.85);
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const x = (i / 3 - 0.5) * w * 1.1 + (r() - 0.5) * 0.4;
      const path = [];
      for (let k = 0; k <= 8; k++) {
        const s = 0.05 + (k / 8) * 0.9;
        path.push([mid(s) + x * (half(s) / w) + Math.sin(k * 1.3 + i) * 0.25, -h * s]);
      }
      stroke(g, path, bark.dark, 0.45, 0.55);
    }
  }
  stroke(g, curve(mid(0.08) - half(0.08) * 0.6, -h * 0.08, mid(0.5) - half(0.5) * 0.62, -h * 0.5, mid(0.95) - half(0.95) * 0.55, -h * 0.95, 10), bark.light, 0.5, 0.8);
  // the crown's shadow across the top of the trunk
  soft(g, mid(1), -h, w * 2.2, h * 0.3, bark.dark, 0.65, Math.max(0.6, h * 0.12));
  g.restore();
}

/** Branches reaching from the top of the trunk into the crown, seen through the gaps. */
function branches(g, t, bark) {
  const { h, lean = 0, branches: list = [] } = t;
  const sx = lean * 0.85;
  const sy = -h * 0.88;
  for (const [bx, by, bw] of list) {
    const path = curve(sx, sy, (sx + bx) / 2 + (bx > 0 ? -1.5 : 1.5), (sy + by) / 2 + 1, bx, by, 10);
    stroke(g, path, bark.line, bw * 2 + 0.7);
    stroke(g, path, bark.base, bw * 2);
    stroke(g, path.slice(0, 6).map(([x, y]) => [x - bw * 0.4, y - bw * 0.3]), bark.light, bw * 0.6, 0.7);
  }
}

function pebbles(g, seed) {
  const r = rng(seed);
  for (let i = 0; i < 2; i++) {
    const x = (i ? 1 : -1) * (5 + r() * 3);
    const y = 0.8 + r() * 1.2;
    const w = 1.4 + r() * 0.8;
    g.beginPath();
    g.ellipse(x, y, w, w * 0.62, 0, 0, Math.PI * 2);
    g.fillStyle = '#b7ad9c';
    g.fill();
    g.beginPath();
    g.ellipse(x - w * 0.2, y - w * 0.18, w * 0.62, w * 0.34, 0, 0, Math.PI * 2);
    g.fillStyle = '#ece4d4';
    g.fill();
  }
}

function tufts(g, w, seed) {
  const r = rng(seed);
  for (const x0 of [-w * 2.2 - 1, w * 2.1 + 0.5, -w * 0.6, w * 3.4]) {
    for (let k = 0; k < 4; k++) {
      const x = x0 + (k - 1.5) * 0.45;
      const len = 1.6 + r() * 1.4;
      stroke(g, curve(x, 0.9, x + (k - 1.5) * 0.2, 0.9 - len * 0.6, x + (k - 1.5) * 0.55, 0.9 - len, 4), k % 2 ? '#86c24e' : '#4f9139', 0.5);
    }
  }
}

function fruitOn(g, f, sp, seed, L) {
  const r = rng(seed);
  for (const [x, y] of f.spots) {
    const s = f.size * (0.85 + r() * 0.3);
    if (f.cluster) {
      // a mulberry: a little cluster of drupelets
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        g.beginPath();
        g.arc(x + Math.cos(a) * s * 0.45, y + Math.sin(a) * s * 0.55, s * 0.55, 0, Math.PI * 2);
        g.fillStyle = i < 2 ? f.light : f.colour;
        g.fill();
      }
      continue;
    }
    const body = g.createRadialGradient(x - s * 0.35, y - s * 0.4, s * 0.1, x, y, s);
    body.addColorStop(0, f.light);
    body.addColorStop(0.55, f.colour);
    body.addColorStop(1, f.dark);
    g.beginPath();
    g.arc(x, y, s, 0, Math.PI * 2);
    g.fillStyle = body;
    g.fill();
    g.lineWidth = 0.35;
    g.strokeStyle = f.dark;
    g.stroke();
    soft(g, x - s * 0.38, y - s * 0.42, s * 0.22, s * 0.17, '#fffaf0', 0.95, 0.04);
    if (f.crown) stroke(g, [[x - 0.6, y - s - 0.1], [x - 0.2, y - s - 0.9], [x + 0.2, y - s - 0.4], [x + 0.6, y - s - 1]], f.dark, 0.5);
    else stroke(g, [[x + 0.1, y - s], [x + 0.4, y - s - 0.9]], '#5b3a1d', 0.35);
    // now and then a leaf hangs in front of the fruit
    if (r() < 0.45) spray(g, x + (r() - 0.5) * s, y - s * 0.8, Math.PI * (0.25 + r() * 0.5), L * 0.9, { ...sp, leaves: 1 }, 0.55 + r() * 0.2, r);
  }
}

function flowers(g, clumps, seed) {
  const r = rng(seed);
  for (const [x, y, rx, ry] of clumps) {
    for (let i = 0; i < Math.round(rx * 0.8); i++) {
      const a = Math.PI * (0.9 + r() * 0.9);
      const d = Math.sqrt(r()) * 0.85;
      const bx = x + Math.cos(a) * rx * d;
      const by = y + Math.sin(a) * ry * d;
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2 + i;
        g.beginPath();
        g.ellipse(bx + Math.cos(pa) * 0.55, by + Math.sin(pa) * 0.45, 0.5, 0.42, pa, 0, Math.PI * 2);
        g.fillStyle = '#fffafc';
        g.fill();
      }
      g.beginPath();
      g.arc(bx, by, 0.28, 0, Math.PI * 2);
      g.fillStyle = '#d9497a';
      g.fill();
    }
  }
}

/** Fireflies about the night tree, each a warm point in its own glow, more of them as the tree grows. */
function fireflies(g, sp, count, seed) {
  const r = rng(seed + 5);
  const [x0, y0, x1] = extent(sp);
  for (let i = 0; i < count; i++) {
    const x = x0 - 3 + r() * (x1 - x0 + 6);
    const y = y0 - 2 + r() * (-y0 - 4);
    soft(g, x, y, 2.6, 2.6, '#ffe28a', 0.32, 1.1);
    soft(g, x, y, 0.75, 0.75, '#fff8d6', 1, 0.15);
  }
}

function quad(x0, y0, cx, cy, x1, y1, t) {
  const u = 1 - t;
  return [u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1];
}

/**
 * A weeping willow's crown, made of nothing but strands: each arches up and over from the crown and falls in a curtain to
 * near the ground, so the rounded top and the curtain are one soft shape. The back layer, darker, hangs behind the trunk.
 */
function weepCanopy(g, sp, L, seed, back) {
  const r = rng(seed + (back ? 0 : 7));
  if (back) {
    // the dark inside of the crown, seen through gaps between strands
    g.beginPath();
    g.ellipse(0, -43, 15, 10, 0, Math.PI, Math.PI * 2);
    g.lineTo(18, -10);
    g.lineTo(6, -12);
    g.lineTo(3, -20);
    g.lineTo(-3, -20);
    g.lineTo(-6, -12);
    g.lineTo(-18, -10);
    g.closePath();
    g.fillStyle = sp.ramp(0.04);
    g.fill();
  }
  const count = back ? 26 : 66;
  const strands = [];
  for (let i = 0; i < count; i++) strands.push({ u: ((i + r()) / count) * 2 - 1, v: back ? r() * 0.25 : i % 3 ? r() : r() * 0.08 });
  strands.sort((p, q) => p.v - q.v);
  for (const { u, v } of strands) {
    const x0 = u * 17;
    const y0 = -44 - 12 * Math.sqrt(Math.max(0, 1 - u * u)) + 1 + v * 9;
    const dir = Math.abs(u) > 0.12 ? Math.sign(u) : r() < 0.5 ? -1 : 1;
    // strands near the middle fall nearly straight, so the curtain closes in front of the trunk
    const reach = (0.6 + Math.abs(u) * 0.8) * (0.25 + 0.75 * smooth(0, 0.35, Math.abs(u)));
    const bx = x0 + dir * 3.6 * reach;
    const by = y0 + 0.8;
    const pts = [];
    for (let j = 0; j <= 4; j++) pts.push(quad(x0, y0, x0 + dir * 1.4 * reach, y0 - 3.2, bx, by, j / 4));
    // the hem waves, and lifts in front of the trunk so its foot shows
    const lift = back ? 0 : 6 * Math.max(0, 1 - Math.abs(u) / 0.2) * smooth(0.5, 1, v);
    const hem = -5 - r() * 6 - Math.sin(u * 9 + seed) * 1.5 - lift;
    const ex = bx + dir * (0.5 + Math.abs(u) * 2.5) * smooth(0, 0.35, Math.abs(u)) + (r() - 0.5) * 1.2;
    const steps = Math.max(4, Math.round((hem - by) / 1.25));
    for (let j = 1; j <= steps; j++) {
      const t = j / steps;
      pts.push([bx + (ex - bx) * Math.sin((t * Math.PI) / 2) + Math.sin(t * 3.4 + u * 20) * 0.8 * t, by + (hem - by) * t]);
    }
    const tone = (r() - 0.5) * 0.16;
    stroke(g, pts, sp.ramp(back ? 0.06 : 0.2), 0.28, 0.5);
    pts.forEach(([px, py], j) => {
      if (j === 0) return;
      const [qx, qy] = pts[j - 1];
      const hang = turnDown(Math.atan2(py - qy, px - qx), 0.45);
      const nx = Math.max(-1, Math.min(1, px / 24));
      let val = 0.08 + 0.94 * clamp((-nx * 0.62 + 0.5 * Math.sqrt(1 - nx * nx * 0.7) + 0.2) / 1.2);
      val += 0.12 * smooth(-36, -54, py) - 0.16 * smooth(-36, -6, py) - (back ? 0.28 : 0);
      val += tone + (r() - 0.5) * 0.12;
      const len = L * (0.95 - 0.25 * smooth(-40, -6, py)) * (0.85 + r() * 0.3);
      leaf(g, px - 0.2, py, len, hang + 0.28 + r() * 0.2, sp.round, sp.ramp(val - 0.05), sp.ramp(val + 0.1));
      leaf(g, px + 0.2, py, len, hang - 0.28 - r() * 0.2, sp.round, sp.ramp(val - 0.07), sp.ramp(val + 0.08));
    });
  }
}

function ribbons(g, seed) {
  const r = rng(seed);
  const colours = ['#d8282f', '#f2c232', '#2a8a3e', '#fbf8ef', '#3e7fbf', '#d8282f', '#f2c232'];
  const spots = [[-16, -32], [-10, -33], [-4, -31], [6, -31], [11, -33], [17, -33], [1, -30]];
  spots.forEach(([x, y], i) => {
    const len = 5 + r() * 4;
    const path = [];
    for (let k = 0; k <= 8; k++) path.push([x + Math.sin(k * 0.9 + i) * 0.8 + k * 0.12, y + (k / 8) * len]);
    stroke(g, path, colours[i % colours.length], 1.1);
    stroke(g, path.slice(0, 5).map(([px, py]) => [px - 0.3, py]), '#ffffff', 0.35, 0.35);
    g.beginPath();
    g.arc(x, y, 0.65, 0, Math.PI * 2);
    g.fillStyle = colours[i % colours.length];
    g.fill();
  });
}

const BARK = { base: '#86562f', light: '#c48f5a', dark: '#4a2d17', line: '#2f1c0f' };
const GREY_BARK = { base: '#7c6a58', light: '#ad9a84', dark: '#463a2f', line: '#2a221b' };
const BIRCH = { base: '#dcd6c8', light: '#fbf8ef', dark: '#9c9484', line: '#3a3630', marks: true, mark: '#2f2b27' };

const GREEN = ramp(['#1e4a34', '#2d6838', '#4a913b', '#78b844', '#b4d95a', '#f4f0a2']);
const SPRING = ramp(['#245440', '#387a3e', '#5aa343', '#8fc84e', '#c6e46a', '#f9f4b4']);
const GLOSSY = ramp(['#1a4234', '#275e38', '#3a823d', '#5ea646', '#9ccd5c', '#e2ee9e']);
const PINK = ramp(['#7d3a5c', '#b25a83', '#dc8bad', '#f2b4ca', '#fdd9e4', '#fff6f0']);
const GOLD = ramp(['#743016', '#ad4c1b', '#dc7425', '#f3a536', '#fccf5a', '#fff3b6']);
const PINE = ramp(['#173f35', '#1f553f', '#2e7349', '#479456', '#79b868', '#bfe09e']);
const NIGHT = ramp(['#17183f', '#262c66', '#3b4790', '#5d6cb9', '#97a4df', '#e2e7ff']);
const NIGHT_BARK = { base: '#4d4459', light: '#82779a', dark: '#2a2336', line: '#1a1522' };
const CANDY_PINK = ramp(['#a8447a', '#d26a9e', '#ef98c0', '#fabfd8', '#ffe0ee', '#fff8fb']);
const CANDY_BLUE = ramp(['#41649f', '#6a8fd0', '#99b9ee', '#c0d6fa', '#e0edff', '#f8fbff']);

/** Every kind of tree a learner can grow, as clumps of leaves on a trunk: [x, y, half-width, half-height]. */
export const SPECIES = {
  oak: {
    ramp: GREEN, line: '#1d3a1e', leaf: 3.2, round: 0.42, leaves: 3, spread: 0.62, droop: 0.12, gaps: 0.1,
    bark: BARK,
    trunk: { h: 24, w: 3.2, lean: -1, branches: [[-14, -36, 1.2], [12, -39, 1.1], [1, -46, 0.9], [-6, -31, 0.8]] },
    clumps: [[0, -40, 17, 13.5], [-13, -47, 9, 8], [8, -51, 11, 8.5], [18, -38, 8.5, 8], [-19, -34, 8, 7], [-8, -29, 10, 6.5], [9, -30, 10, 6.5]],
  },
  apple: {
    ramp: SPRING, line: '#22401f', leaf: 2.9, round: 0.46, leaves: 3, spread: 0.6, droop: 0.15, gaps: 0.1,
    bark: BARK,
    trunk: { h: 22, w: 2.8, lean: 1, branches: [[-12, -33, 1], [11, -34, 1], [0, -42, 0.8]] },
    clumps: [[0, -38, 15, 12.5], [-11, -45, 8.5, 7.5], [9, -47, 9, 7.5], [15, -35, 8, 7], [-15, -33, 8, 7], [0, -29, 11, 6]],
    fruit: { colour: '#d8312b', light: '#ff9b7e', dark: '#6e1410', size: 1.7, spots: [[-12, -33], [-4, -43], [7, -46], [13, -34], [3, -32], [-8, -27], [9, -28], [-15, -40], [16, -40]] },
  },
  pomegranate: {
    ramp: GLOSSY, line: '#183622', leaf: 2.4, round: 0.28, leaves: 3, spread: 0.55, droop: 0.1, gaps: 0.12,
    bark: GREY_BARK,
    trunk: { h: 17, w: 1.6, lean: 0, branches: [[-10, -27, 0.8], [9, -28, 0.8], [-2, -34, 0.7], [5, -22, 0.6], [-6, -21, 0.6]] },
    clumps: [[0, -31, 12, 10], [-9, -37, 7, 6.5], [8, -39, 7.5, 6.5], [-12, -27, 6.5, 6], [12, -27, 6.5, 6], [0, -23, 8, 5]],
    fruit: { colour: '#c4232e', light: '#ff8a78', dark: '#5a0d14', size: 2.1, crown: true, spots: [[-11, -28], [-2, -37], [8, -38], [12, -27], [3, -25], [-6, -22]] },
  },
  almond: {
    ramp: PINK, line: '#6a2f4a', leaf: 2.3, round: 0.62, leaves: 3, spread: 0.7, droop: 0.05, gaps: 0.2,
    bark: GREY_BARK,
    trunk: { h: 22, w: 2.4, lean: 2, branches: [[-13, -34, 0.9], [12, -36, 0.9], [2, -45, 0.7], [-5, -41, 0.6], [7, -30, 0.6]] },
    clumps: [[0, -38, 15, 12], [-12, -45, 9, 7.5], [9, -48, 9.5, 7.5], [16, -36, 8, 7], [-16, -33, 8, 6.5], [2, -29, 10, 5.5]],
    flowers: true,
  },
  mulberry: {
    ramp: GLOSSY, line: '#183622', leaf: 3.4, round: 0.52, leaves: 3, spread: 0.6, droop: 0.15, gaps: 0.1,
    bark: BARK,
    trunk: { h: 19, w: 3.4, lean: -0.5, branches: [[-17, -29, 1.2], [16, -30, 1.2], [0, -38, 1]] },
    clumps: [[0, -34, 19, 11.5], [-14, -40, 10, 7.5], [10, -43, 11, 7.5], [21, -31, 8, 6.5], [-21, -29, 8, 6.5], [0, -26, 13, 5.5]],
    fruit: { colour: '#4a1446', light: '#c0508a', dark: '#1c0a1a', size: 1.6, cluster: true, spots: [[-17, -29], [-9, -37], [4, -39], [15, -33], [20, -29], [-3, -26], [8, -25], [-12, -24], [12, -38], [-1, -31], [-19, -34]] },
  },
  willow: {
    ramp: SPRING, line: '#22401f', leaf: 2.4, round: 0.34, leaves: 3, spread: 0.36, droop: 0.7, gaps: 0,
    bark: GREY_BARK,
    trunk: { h: 30, w: 3, lean: -1.5, branches: [] },
    clumps: [[0, -46, 18, 10], [0, -52, 12, 6.5], [-11, -47, 8, 6], [11, -48, 8, 6]],
    weep: true,
  },
  poplar: {
    ramp: SPRING, line: '#22401f', leaf: 2.1, round: 0.56, leaves: 3, spread: 0.6, droop: 0.1, gaps: 0,
    bark: BIRCH,
    trunk: { h: 27, w: 1.9, lean: 0, branches: [] },
    clumps: [[0, -50, 8.5, 25], [-3, -67, 5, 8], [3, -59, 6, 9], [-3.6, -47, 6, 9], [3.6, -38, 6, 9], [0, -29, 7, 6]],
  },
  pine: {
    ramp: PINE, line: '#123026', leaf: 2.7, round: 0.13, leaves: 4, spread: 0.34, droop: 0, gaps: 0,
    bark: GREY_BARK,
    trunk: { h: 25, w: 2.2, lean: 0, branches: [] },
    tiers: [[0, -61, 6, 10], [0, -51, 10, 12], [0, -40, 14, 13], [0, -28, 17.5, 13.5]],
  },
  autumn: {
    ramp: GOLD, line: '#5a2410', leaf: 3, round: 0.5, leaves: 3, spread: 0.62, droop: 0.15, gaps: 0.14,
    bark: BIRCH,
    trunk: { h: 26, w: 2.6, lean: 1, branches: [[-12, -36, 0.9], [11, -38, 0.9], [2, -46, 0.7], [-4, -31, 0.6]] },
    clumps: [[0, -42, 16, 13], [-12, -49, 9, 8], [8, -53, 10, 8], [17, -40, 8.5, 7.5], [-18, -36, 8.5, 7], [-7, -32, 10, 6.5], [9, -32, 10, 6.5]],
    falling: true,
  },
  wish: {
    ramp: GREEN, line: '#1d3a1e', leaf: 3, round: 0.42, leaves: 3, spread: 0.62, droop: 0.14, gaps: 0.08,
    bark: { base: '#7a5640', light: '#b08a6a', dark: '#3e2a1d', line: '#2e1d12' },
    trunk: { h: 25, w: 3.4, lean: -2, branches: [[-19, -35, 1.3], [18, -36, 1.2], [1, -46, 1], [-9, -33, 0.8], [9, -33, 0.8]] },
    clumps: [[0, -45, 16, 10], [-14, -47, 9, 7], [13, -49, 9, 7], [-20, -39, 7.5, 5.5], [20, -40, 7.5, 5.5], [0, -38, 12, 5.5]],
    ribbons: true,
  },
  // candy floss on a white stick, for the cotton candy look
  candyPink: {
    ramp: CANDY_PINK, line: '#94386a', leaf: 3.8, round: 0.95, leaves: 3, spread: 0.7, droop: 0, gaps: 0,
    bark: BIRCH,
    trunk: { h: 22, w: 1.5, lean: 0, branches: [] },
    clumps: [[0, -38, 14, 12.5], [-9, -46, 8.5, 7.5], [8, -48, 9, 7.5], [-13, -34, 7.5, 6.5], [13, -35, 7.5, 6.5]],
  },
  candyBlue: {
    ramp: CANDY_BLUE, line: '#36558e', leaf: 3.8, round: 0.95, leaves: 3, spread: 0.7, droop: 0, gaps: 0,
    bark: BIRCH,
    trunk: { h: 20, w: 1.5, lean: 0, branches: [] },
    clumps: [[0, -36, 13, 12], [-9, -43, 8, 7.5], [8, -45, 8.5, 7.5], [-12, -32, 7, 6], [12, -33, 7, 6]],
  },
  night: {
    ramp: NIGHT, line: '#13143a', leaf: 3, round: 0.5, leaves: 3, spread: 0.62, droop: 0.12, gaps: 0.1,
    bark: NIGHT_BARK,
    trunk: { h: 24, w: 3, lean: 1, branches: [[-13, -35, 1.1], [12, -37, 1.1], [1, -45, 0.9], [-6, -30, 0.7]] },
    clumps: [[0, -41, 16.5, 13], [-12, -48, 9, 8], [9, -51, 10, 8], [17, -39, 8.5, 7.5], [-18, -35, 8, 7], [-7, -30, 10, 6.5], [9, -31, 10, 6.5]],
    fireflies: true,
  },
};

/** Draws into a copy of the canvas, so the finished tree can be outlined as one shape. */
export function layerOf(ctx) {
  const c = document.createElement('canvas');
  c.width = ctx.canvas.width;
  c.height = ctx.canvas.height;
  const g = c.getContext('2d');
  g.setTransform(ctx.getTransform());
  return [c, g];
}

/** Puts a layer down with a dark contour round its whole silhouette, the way a hand would ink it. */
export function contour(ctx, c, colour, width, alpha) {
  const tint = document.createElement('canvas');
  tint.width = c.width;
  tint.height = c.height;
  const t = tint.getContext('2d');
  t.drawImage(c, 0, 0);
  t.globalCompositeOperation = 'source-in';
  t.fillStyle = colour;
  t.fillRect(0, 0, c.width, c.height);
  const grow = document.createElement('canvas');
  grow.width = c.width;
  grow.height = c.height;
  const gg = grow.getContext('2d');
  const m = ctx.getTransform();
  const px = width * Math.hypot(m.a, m.b);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    gg.drawImage(tint, Math.cos(a) * px, Math.sin(a) * px);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.drawImage(grow, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(c, 0, 0);
  ctx.restore();
}

/** The box a tree's crown fills, down to the ground. */
function extent(sp) {
  const boxes = sp.tiers
    ? sp.tiers.map(([x, y, w, h]) => [x - w, y - h * 0.6, x + w, y + h * 0.42])
    : sp.clumps.map(([x, y, rx, ry]) => [x - rx, y - ry, x + rx, y + ry]);
  return [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), 0];
}

/** Warm sun over the lit shoulder and a soft, cool shade toward the far side, laid over the whole painted tree. */
export function warmth(g, [x0, y0, x1, y1]) {
  const w = x1 - x0;
  const h = y1 - y0;
  g.save();
  g.globalCompositeOperation = 'source-atop';
  const sun = g.createRadialGradient(x0 + w * 0.25, y0 + h * 0.15, 0, x0 + w * 0.25, y0 + h * 0.15, Math.max(w, h) * 0.85);
  sun.addColorStop(0, 'rgba(255, 226, 140, 0.32)');
  sun.addColorStop(1, 'rgba(255, 226, 140, 0)');
  g.fillStyle = sun;
  g.fillRect(x0 - 20, y0 - 20, w + 40, h + 40);
  const cool = g.createLinearGradient(x0, y0, x1, y1 + h * 0.2);
  cool.addColorStop(0.5, 'rgba(40, 92, 120, 0)');
  cool.addColorStop(1, 'rgba(40, 92, 120, 0.16)');
  g.fillStyle = cool;
  g.fillRect(x0 - 20, y0 - 20, w + 40, h + 40);
  g.restore();
}

const CABBAGE = ramp(['#1d4638', '#2c634d', '#4a8866', '#7cb286', '#b9daac', '#edf6da']);
const HEART = ramp(['#3f7d47', '#6aa75a', '#98c873', '#c4e293', '#e6f3bb', '#f8fce2']);

/**
 * One outer cabbage leaf: a broad, round-lobed fan from the stalk, curling up as it reaches out, so the leaves behind the heart
 * stand up to frame it and the ones in front cup round its foot.
 */
function cabbageLeaf(g, x, y, a, R, v, curl, r) {
  const len = R * (1.18 + r() * 0.24);
  const wid = R * (0.58 + r() * 0.12);
  const phase = r() * 6;
  const [ca, sa] = [Math.cos(a), Math.sin(a)];
  // a point on the leaf, from its own frame (along, across) to the page, lifted as the leaf curls up
  const at = (along, across) => {
    const gx = along * ca - across * sa;
    const gy = along * sa + across * ca;
    const tt = clamp(along / (R * 0.15 + len));
    return [x + gx, y + gy * 0.62 - R * curl * Math.sin(Math.PI * 0.55 * tt) * 1.1];
  };
  const prof = (tt) => wid * Math.sin(Math.PI * Math.min(1, tt) ** 0.62) ** 0.7 * (1 + 0.11 * Math.cos(tt * Math.PI * 6 + phase)) * (1 + 0.015 * Math.sin(tt * 60));
  const K = 30;
  const upper = [];
  const lower = [];
  const mid = [];
  for (let k = 0; k <= K; k++) {
    const tt = k / K;
    const along = R * 0.12 + len * tt;
    upper.push(at(along, -prof(tt)));
    lower.push(at(along, prof(tt)));
    mid.push(at(along, 0));
  }
  const shape = (pts) => {
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
  };
  const whole = [...upper, ...lower.slice().reverse()];
  const base = mid[0];
  const tip = mid[K];
  const grad = g.createLinearGradient(base[0], base[1], tip[0], tip[1]);
  grad.addColorStop(0, CABBAGE(v - 0.28));
  grad.addColorStop(0.5, CABBAGE(v));
  grad.addColorStop(1, CABBAGE(v + 0.1));
  shape(whole);
  g.fillStyle = grad;
  g.fill();
  // the half turned toward the sun a step lighter
  const litUpper = LIGHT2[0] * -sa + LIGHT2[1] * ca * 0.62 < 0;
  shape([...(litUpper ? upper : lower), ...mid.slice().reverse()]);
  g.globalAlpha = 0.45;
  g.fillStyle = CABBAGE(v + 0.2);
  g.fill();
  g.globalAlpha = 0.6;
  g.strokeStyle = CABBAGE(v - 0.42);
  g.lineWidth = 0.28;
  shape(whole);
  g.stroke();
  // the pale midrib and veins running out to the lobes
  g.globalAlpha = 0.8;
  g.strokeStyle = '#e8f4d2';
  g.lineWidth = 0.42;
  g.beginPath();
  mid.slice(0, Math.round(K * 0.88)).forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
  g.stroke();
  g.globalAlpha = 0.42;
  g.lineWidth = 0.22;
  for (const k of [7, 13, 19]) {
    for (const side of [upper, lower]) {
      const [m0, m1] = mid[k];
      const [e0, e1] = side[Math.min(K, k + 6)];
      const [c0, c1] = mid[Math.min(K, k + 3)];
      g.beginPath();
      g.moveTo(m0, m1);
      g.quadraticCurveTo(c0 + (e0 - c0) * 0.3, c1 + (e1 - c1) * 0.3, m0 + (e0 - m0) * 0.88, m1 + (e1 - m1) * 0.88);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
}

/** A cabbage head: lobed outer leaves round a pale heart wrapped in a leaf or two of its own. */
function cabbageHead(g, x, y, R, seed) {
  const r = rng(seed);
  const turn = r() * Math.PI * 2;
  const outer = [];
  for (let i = 0; i < 7; i++) outer.push(turn + ((i + (r() - 0.5) * 0.5) / 7) * Math.PI * 2);
  const lit = (a) => 0.52 + 0.2 * (-Math.cos(a) * 0.62 - Math.sin(a) * 0.5) + (r() - 0.5) * 0.06;
  const behind = outer.filter((a) => Math.sin(a) < 0.2);
  const before = outer.filter((a) => Math.sin(a) >= 0.2);
  for (const a of behind) cabbageLeaf(g, x, y, a, R * 1.05, lit(a), 0.42, r);
  const hx = x;
  const hy = y - R * 0.58;
  const hr = R * 0.76;
  const ball = () => {
    g.beginPath();
    g.ellipse(hx, hy, hr, hr * 0.9, 0, 0, Math.PI * 2);
  };
  const heart = g.createRadialGradient(hx - hr * 0.45, hy - hr * 0.5, hr * 0.08, hx, hy, hr * 1.1);
  heart.addColorStop(0, HEART(0.96));
  heart.addColorStop(0.5, HEART(0.66));
  heart.addColorStop(1, HEART(0.28));
  ball();
  g.fillStyle = heart;
  g.fill();
  g.save();
  ball();
  g.clip();
  // the big wrapping leaf from the right, its edge sweeping across the top of the heart and down its left side
  const edge = [[hx + hr * 1.1, hy - hr * 0.95], [hx - hr * 0.2, hy - hr * 0.95], [hx - hr * 0.55, hy + hr * 0.1], [hx - hr * 0.3, hy + hr * 1.1]];
  g.beginPath();
  g.moveTo(...edge[0]);
  g.bezierCurveTo(...edge[1], ...edge[2], ...edge[3]);
  g.lineTo(hx + hr * 1.2, hy + hr * 1.2);
  g.closePath();
  const wrap = g.createRadialGradient(hx - hr * 0.1, hy - hr * 0.55, hr * 0.1, hx + hr * 0.2, hy + hr * 0.1, hr * 1.2);
  wrap.addColorStop(0, HEART(0.86));
  wrap.addColorStop(0.6, HEART(0.55));
  wrap.addColorStop(1, HEART(0.2));
  g.fillStyle = wrap;
  g.fill();
  const sweep = (dy, colour, w, alpha) => {
    g.beginPath();
    g.moveTo(edge[0][0], edge[0][1] + dy);
    g.bezierCurveTo(edge[1][0], edge[1][1] + dy, edge[2][0], edge[2][1] + dy, edge[3][0], edge[3][1] + dy);
    g.strokeStyle = colour;
    g.lineWidth = w;
    g.globalAlpha = alpha;
    g.stroke();
  };
  sweep(-0.35, HEART(0.2), 0.45, 0.22);
  sweep(0, '#fbfee8', 0.26, 0.55);
  // a smaller leaf tucked round the left of the foot
  g.globalAlpha = 1;
  g.beginPath();
  g.moveTo(hx - hr * 1.1, hy - hr * 0.1);
  g.quadraticCurveTo(hx - hr * 0.55, hy + hr * 0.2, hx - hr * 0.05, hy + hr * 1.05);
  g.lineTo(hx - hr * 1.2, hy + hr * 1.1);
  g.closePath();
  g.fillStyle = HEART(0.5);
  g.fill();
  g.beginPath();
  g.moveTo(hx - hr * 1.1, hy - hr * 0.1);
  g.quadraticCurveTo(hx - hr * 0.55, hy + hr * 0.2, hx - hr * 0.05, hy + hr * 1.05);
  g.strokeStyle = '#f4fadc';
  g.lineWidth = 0.26;
  g.globalAlpha = 0.75;
  g.stroke();
  // faint veins fanning up the big leaf
  g.globalAlpha = 0.3;
  g.strokeStyle = '#f4fadc';
  g.lineWidth = 0.2;
  for (let j = 0; j < 3; j++) {
    g.beginPath();
    g.moveTo(hx + hr * 0.25, hy + hr * 0.95);
    g.quadraticCurveTo(hx + hr * (0.15 + j * 0.25), hy + hr * 0.1, hx + hr * (j * 0.3 - 0.05), hy - hr * (0.6 - j * 0.12));
    g.stroke();
  }
  g.globalAlpha = 1;
  g.restore();
  for (const a of before) cabbageLeaf(g, x, y + R * 0.1, a, R * 0.82, lit(a) - 0.02, 0.32, r);
}

/** A bed of four cabbages on the square's two axes, inked as one patch like the trees. */
export function paintCabbages(ctx, seed) {
  const [c, g] = layerOf(ctx);
  const heads = [[0, -5.6, 5], [-10, -0.2, 5.3], [10, -0.4, 5.1], [0, 5, 5.5]];
  heads.forEach(([x, y, R], i) => {
    soft(ctx, x + 1.2, y + 0.4, R * 1.1, R * 0.42, '#2b1408', 0.3, 0.8);
    cabbageHead(g, x, y, R, seed + i * 17);
  });
  warmth(g, [-18, -14, 18, 9]);
  contour(ctx, c, '#1d3a1e', 0.36, 0.7);
}

/** A round bush built like the trees, from sprays of leaves, now and then with a few small flowers. */
export function paintBush(ctx, seed, blooms = false) {
  const sp = { ...SPECIES.oak, leaf: 2.4, droop: 0.1, gaps: 0 };
  const clumps = [[0, -6.5, 10, 6.5], [-7.5, -5, 6, 5], [7, -5.5, 6.5, 5.2], [-1, -10, 7, 4.5]];
  soft(ctx, 1.5, 0.4, 12, 2.8, '#173d27', 0.4, 1);
  const [c, g] = layerOf(ctx);
  crown(g, sp, clumps, sp.leaf, seed);
  if (blooms) {
    const r = rng(seed + 1);
    for (let i = 0; i < 9; i++) {
      const x = -9 + r() * 16;
      const y = -12 + r() * 8;
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2 + i;
        g.beginPath();
        g.arc(x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.42, 0.45, 0, Math.PI * 2);
        g.fillStyle = i % 3 ? '#fffaf2' : '#f7a8c4';
        g.fill();
      }
      g.beginPath();
      g.arc(x, y, 0.26, 0, Math.PI * 2);
      g.fillStyle = '#f2b928';
      g.fill();
    }
  }
  warmth(g, [-14, -15, 14, 0]);
  contour(ctx, c, sp.line, 0.44, 0.78);
}

/** How big a tree is at each stage: a sapling, a young tree, then grown; the fifth stage is grown and bearing. */
const STAGE_SCALE = [0, 0, 0.42, 0.72, 1, 1];

export function paintTree(ctx, kind, stage) {
  const sp = SPECIES[kind];
  const k = STAGE_SCALE[Math.min(5, stage)];
  const seed = kind.length * 31 + stage;
  // leaves stay nearer their own size as a tree grows, so a sapling carries fewer, larger leaves
  const L = sp.leaf / k ** 0.55;
  soft(ctx, 0.6 * k, 0.7, sp.trunk.w * 2.6 * k + 1.5, sp.trunk.w * 0.8 * k + 0.6, '#173d27', 0.5, 0.8);
  const [c, g] = layerOf(ctx);
  g.scale(k, k);
  const t = stage === 2 ? { ...sp.trunk, branches: sp.trunk.branches.slice(0, 1) } : sp.trunk;
  if (kind === 'autumn' || kind === 'oak' || kind === 'wish') pebbles(g, seed);
  if (sp.weep) weepCanopy(g, sp, L, seed, true);
  trunk(g, t, sp.bark, seed);
  if (sp.tiers) {
    const tiers = stage === 2 ? sp.tiers.slice(0, 3) : sp.tiers;
    for (let i = tiers.length - 1; i >= 0; i--) tier(g, sp, tiers[i], L, seed + i * 13, i > 0);
  } else if (sp.weep) {
    weepCanopy(g, sp, L, seed, false);
  } else {
    // a sapling carries only its main clump and two beside it
    const clumps = stage === 2 ? sp.clumps.slice(0, 3) : sp.clumps;
    crown(g, sp, clumps, L, seed, () => branches(g, t, sp.bark));
    if (sp.flowers && stage >= 3) flowers(g, clumps, seed);
  }
  if (sp.ribbons && stage >= 3) ribbons(g, seed);
  if (sp.fruit && stage >= 5) fruitOn(g, sp.fruit, sp, seed, L);
  warmth(g, extent(sp));
  contour(ctx, c, sp.line, 0.44 / Math.max(0.6, k), 0.78);
  ctx.save();
  ctx.scale(k, k);
  tufts(ctx, sp.trunk.w, seed);
  ctx.restore();
  if (sp.fireflies && stage >= 3) {
    ctx.save();
    ctx.scale(k, k);
    fireflies(ctx, sp, stage >= 4 ? 11 : 5, seed);
    ctx.restore();
  }
  if (sp.falling && stage >= 4) {
    const r = rng(seed);
    for (let i = 0; i < 8; i++) {
      const x = -16 + r() * 34;
      const y = i < 6 ? -1 + r() * 4 : -12 - r() * 10;
      leaf(ctx, x, y, 2.2, r() * Math.PI * 2, 0.5, sp.ramp(0.45), sp.ramp(0.75));
    }
  }
}

// The leaf, the crown and the colour ramps, shared with the flower beds and the well's ivy.
export { leaf, crown, ramp, cabbageHead };
