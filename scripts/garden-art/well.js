// A village well, built by hand: fieldstones of every size laid in rough courses, uneven capstones, two crooked log posts
// carrying a wooden pulley, a banded bucket resting on the rim, ivy up one post and a clay jug left beside it.
import { rng, trace, soft } from './painter.js';
import { layerOf, contour, warmth, leaf, ramp } from './trees.js';

const STONES = ['#b9ad9a', '#a59c8e', '#c8b99d', '#9d958a', '#b6a68b', '#8f8a82', '#cabea7', '#a9937b', '#bfb3a2'];
const IVY = ramp(['#16382a', '#21502f', '#326c37', '#4d8c42', '#7fb259', '#bcd98e']);

function mix(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))));
  return `rgb(${ch.join(',')})`;
}

/** A point on the well's round wall: angle round from the right (front is positive), height above the ground. */
const wall = (R, RY) => (th, h) => [R * Math.cos(th), RY * Math.sin(th) - h];

/** One stone of the wall, a rough rounded block following the curve, lit on its left. */
function stone(g, at, th0, th1, h0, h1, colour, r) {
  const pts = [];
  const edge = (a0, b0, a1, b1) => {
    for (let k = 0; k < 4; k++) {
      const t = k / 4;
      const j = (r() - 0.5) * 0.18;
      pts.push(at(a0 + (a1 - a0) * t + j * 0.04, b0 + (b1 - b0) * t + j));
    }
  };
  edge(th0, h0, th1, h0);
  edge(th1, h0, th1, h1);
  edge(th1, h1, th0, h1);
  edge(th0, h1, th0, h0);
  const lit = -Math.cos((th0 + th1) / 2) * 0.22 + (r() - 0.5) * 0.08;
  g.save();
  trace(g, pts);
  g.fillStyle = mix(colour, lit);
  g.fill();
  g.clip();
  const [ax, ay] = at(th0, h1);
  const [bx, by] = at(th1, h0);
  const shade = g.createLinearGradient(ax, ay, bx, by);
  shade.addColorStop(0, 'rgba(255, 250, 235, 0.35)');
  shade.addColorStop(0.45, 'rgba(255, 250, 235, 0)');
  shade.addColorStop(1, 'rgba(40, 30, 24, 0.35)');
  g.fillStyle = shade;
  g.fillRect(Math.min(ax, bx) - 2, Math.min(ay, by) - 2, Math.abs(bx - ax) + 4, Math.abs(by - ay) + 4);
  // a pit or two in the stone
  for (let k = 0; k < 2; k++) {
    const [px, py] = at(th0 + (th1 - th0) * (0.25 + r() * 0.5), h0 + (h1 - h0) * (0.3 + r() * 0.4));
    soft(g, px, py, 0.35, 0.22, '#5a5148', 0.5, 0.08);
  }
  g.restore();
}

/** A rough log standing between two points, its bark furrowed and lit on the left. */
function log(g, x0, y0, x1, y1, w, r) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  const side = (s) => {
    const pts = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const ww = w * (1 + (r() - 0.5) * 0.12);
      pts.push([x0 + (x1 - x0) * t + nx * ww * s, y0 + (y1 - y0) * t + ny * ww * s]);
    }
    return pts;
  };
  const left = side(1);
  const right = side(-1);
  g.beginPath();
  [...left, ...right.reverse()].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  const grad = g.createLinearGradient(x0 + nx * w, y0 + ny * w, x0 - nx * w, y0 - ny * w);
  grad.addColorStop(0, '#5e3c22');
  grad.addColorStop(0.35, '#9a6a3f');
  grad.addColorStop(0.7, '#7a5030');
  grad.addColorStop(1, '#4a2e19');
  g.fillStyle = grad;
  g.fill();
  g.strokeStyle = 'rgba(52, 32, 18, 0.55)';
  g.lineWidth = 0.2;
  for (let k = 0; k < 4; k++) {
    const s = (k / 3 - 0.5) * 1.3;
    const t0 = r() * 0.3;
    const t1 = 0.5 + r() * 0.5;
    g.beginPath();
    g.moveTo(x0 + (x1 - x0) * t0 + nx * w * s, y0 + (y1 - y0) * t0 + ny * w * s);
    g.lineTo(x0 + (x1 - x0) * t1 + nx * w * s * 1.05, y0 + (y1 - y0) * t1 + ny * w * s * 1.05);
    g.stroke();
  }
}

/** The cut end of a log, its growth rings showing. */
function logEnd(g, x, y, rx, ry) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = '#d6ae78';
  g.fill();
  g.strokeStyle = 'rgba(120, 78, 40, 0.6)';
  g.lineWidth = 0.16;
  for (const k of [0.35, 0.65]) {
    g.beginPath();
    g.ellipse(x + 0.08, y, rx * k, ry * k, 0, 0, Math.PI * 2);
    g.stroke();
  }
}

export function well(ctx) {
  soft(ctx, 1.4, 0.8, 14, 4.4, '#1d4a1d', 0.35, 1.2);
  const [c, g] = layerOf(ctx);
  const r = rng(404);
  const R = 10.2;
  const RY = 4.1;
  const H = 8.2;
  const at = wall(R, RY);
  // the wall: dark mortar behind, then courses of stones of every size, the front half only
  g.beginPath();
  for (let i = 0; i <= 24; i++) g.lineTo(...at(Math.PI - (i / 24) * Math.PI, 0));
  for (let i = 0; i <= 24; i++) g.lineTo(...at((i / 24) * Math.PI, H));
  g.closePath();
  g.fillStyle = '#5d554c';
  g.fill();
  let h = 0;
  while (h < H - 0.4) {
    const ch = Math.min(H - h, 2.2 + r() * 1.2);
    let th = -0.08 - r() * 0.1;
    while (th < Math.PI) {
      const w = 0.32 + r() * 0.42;
      stone(g, at, th + 0.035, Math.min(Math.PI + 0.1, th + w) - 0.035, h + 0.18, h + ch - 0.12, STONES[Math.floor(r() * STONES.length)], r);
      th += w;
    }
    h += ch;
  }
  // moss gathered low on the shaded side and in the joints near the ground
  for (let k = 0; k < 10; k++) {
    const th = 0.15 + r() * 1.4;
    const [mx, my] = at(th, r() * 1.6);
    soft(g, mx, my, 0.6 + r() * 0.5, 0.3 + r() * 0.2, r() < 0.5 ? '#4e6a2c' : '#62803a', 0.42, 0.15);
  }
  // the shaft and its dark water
  const top = -H;
  g.beginPath();
  g.ellipse(0, top, R - 1.7, RY - 1.15, 0, 0, Math.PI * 2);
  g.fillStyle = '#2a2520';
  g.fill();
  g.save();
  g.beginPath();
  g.ellipse(0, top, R - 1.7, RY - 1.15, 0, 0, Math.PI * 2);
  g.clip();
  g.beginPath();
  g.ellipse(0.3, top + 1.5, R - 2.1, RY - 1.3, 0, 0, Math.PI * 2);
  g.fillStyle = '#16232b';
  g.fill();
  g.beginPath();
  g.ellipse(2.2, top + 2, 3.6, 0.7, -0.05, 0, Math.PI * 2);
  g.fillStyle = 'rgba(110, 160, 190, 0.45)';
  g.fill();
  g.restore();
  // capstones: flat slabs of different lengths laid round the rim, the front ones showing their thickness
  let th = -Math.PI + r() * 0.3;
  const slabs = [];
  while (th < Math.PI + 0.2) {
    const w = 0.5 + r() * 0.5;
    slabs.push([th, th + w - 0.06, STONES[Math.floor(r() * STONES.length)], (r() - 0.5) * 0.35]);
    th += w;
  }
  const rim = (a, rr, lift) => [rr * Math.cos(a), top + (RY * rr) / R * Math.sin(a) - lift];
  for (const [a0, a1, col, lift] of slabs) {
    const outer = [];
    const inner = [];
    for (let k = 0; k <= 6; k++) {
      const a = a0 + ((a1 - a0) * k) / 6;
      outer.push(rim(a, R + 0.9 + (r() - 0.5) * 0.25, 0.6 + lift));
      inner.push(rim(a, R - 1.6, 0.6 + lift));
    }
    const front = Math.sin((a0 + a1) / 2) > 0;
    if (front) {
      g.beginPath();
      [...outer, ...outer.slice().reverse().map(([x, y]) => [x, y + 1.3])].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fillStyle = mix(col, -0.25 - Math.cos((a0 + a1) / 2) * -0.12);
      g.fill();
    }
    g.beginPath();
    [...outer, ...inner.reverse()].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fillStyle = mix(col, 0.16 - Math.cos((a0 + a1) / 2) * 0.12);
    g.fill();
    g.strokeStyle = 'rgba(60, 50, 40, 0.45)';
    g.lineWidth = 0.18;
    g.stroke();
  }
  for (let k = 0; k < 5; k++) {
    const a = r() * Math.PI * 2;
    const [mx, my] = rim(a, R + 0.2, 0.7);
    soft(g, mx, my, 0.8, 0.3, '#6f8f3e', 0.6, 0.15);
  }
  // two crooked log posts set into the stonework, a beam across them and the pulley hanging from it
  const pl = [-R + 0.4, top - 0.2];
  const pr = [R - 0.6, top - 0.1];
  const ptl = [-R + 1.2, top - 17];
  const ptr = [R - 1, top - 16.4];
  log(g, ...pl, ...ptl, 0.95, r);
  log(g, ...pr, ...ptr, 0.95, r);
  log(g, ptl[0] - 2.2, ptl[1] - 0.2, ptr[0] + 2.4, ptr[1] - 0.6, 0.8, r);
  logEnd(g, ptl[0] - 2.2, ptl[1] - 0.2, 0.35, 0.8);
  const [wx, wy] = [0.6, ptl[1] + 2.6];
  g.strokeStyle = '#4a2e19';
  g.lineWidth = 0.35;
  for (const d of [-0.9, 0.9]) {
    g.beginPath();
    g.moveTo(wx + d, ptl[1] - 0.1);
    g.lineTo(wx + d * 0.5, wy);
    g.stroke();
  }
  // the rope: down from the wheel into the shaft on one side, to the bucket on the rim on the other
  const bucket = rim(1.08, R - 0.45, 0.4);
  g.strokeStyle = '#d9c296';
  g.lineWidth = 0.32;
  g.beginPath();
  g.moveTo(wx - 1.6, wy);
  g.lineTo(wx - 1.6, top + 0.8);
  g.stroke();
  g.beginPath();
  g.moveTo(wx + 1.6, wy);
  g.quadraticCurveTo(wx + 2.8, top - 3, bucket[0], bucket[1] - 4.6);
  g.stroke();
  g.beginPath();
  g.arc(wx, wy, 1.75, 0, Math.PI * 2);
  g.fillStyle = '#8a5a33';
  g.fill();
  g.lineWidth = 0.4;
  g.strokeStyle = '#5a3a1f';
  g.stroke();
  g.strokeStyle = '#c99a63';
  g.lineWidth = 0.22;
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI + 0.3;
    g.beginPath();
    g.moveTo(wx + Math.cos(a) * 1.4, wy + Math.sin(a) * 1.4);
    g.lineTo(wx - Math.cos(a) * 1.4, wy - Math.sin(a) * 1.4);
    g.stroke();
  }
  g.beginPath();
  g.arc(wx, wy, 0.42, 0, Math.PI * 2);
  g.fillStyle = '#3c2614';
  g.fill();
  // the bucket, staved and bound with two iron bands, resting on the capstones
  const [bx, by] = bucket;
  g.beginPath();
  g.moveTo(bx - 1.7, by - 3.1);
  g.lineTo(bx + 1.7, by - 3.1);
  g.lineTo(bx + 1.35, by);
  g.quadraticCurveTo(bx, by + 0.5, bx - 1.35, by);
  g.closePath();
  const staves = g.createLinearGradient(bx - 1.7, 0, bx + 1.7, 0);
  staves.addColorStop(0, '#c48f5a');
  staves.addColorStop(0.5, '#93603a');
  staves.addColorStop(1, '#5e3a20');
  g.fillStyle = staves;
  g.fill();
  g.strokeStyle = 'rgba(70, 42, 22, 0.6)';
  g.lineWidth = 0.14;
  for (const d of [-0.8, 0, 0.8]) {
    g.beginPath();
    g.moveTo(bx + d, by - 3.0);
    g.lineTo(bx + d * 0.82, by + 0.25);
    g.stroke();
  }
  g.strokeStyle = '#3d3a38';
  g.lineWidth = 0.38;
  for (const t of [0.25, 0.72]) {
    g.beginPath();
    g.moveTo(bx - 1.7 + 0.35 * t, by - 3.1 + 3.1 * t);
    g.quadraticCurveTo(bx, by - 2.9 + 3.1 * t, bx + 1.7 - 0.35 * t, by - 3.1 + 3.1 * t);
    g.stroke();
  }
  g.beginPath();
  g.ellipse(bx, by - 3.1, 1.7, 0.5, 0, 0, Math.PI * 2);
  g.fillStyle = '#3a2618';
  g.fill();
  g.strokeStyle = '#5a5552';
  g.lineWidth = 0.22;
  g.beginPath();
  g.moveTo(bx - 1.6, by - 3.1);
  g.quadraticCurveTo(bx, by - 6.2, bx + 1.6, by - 3.1);
  g.stroke();
  // ivy climbing the left post and spilling over the stones
  const vine = [];
  for (let k = 0; k <= 14; k++) {
    const t = k / 14;
    vine.push([pl[0] + 0.2 + (ptl[0] - pl[0]) * t + Math.sin(t * 9) * 0.45, 2.2 + (top - 11 - 2.2) * t]);
  }
  g.beginPath();
  vine.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = '#3d5a2a';
  g.lineWidth = 0.3;
  g.stroke();
  vine.forEach(([x, y], k) => {
    const sgn = k % 2 ? 1 : -1;
    const v = 0.45 + (r() - 0.5) * 0.2 - k * 0.006;
    leaf(g, x, y, 1.6 + r() * 0.7, (sgn > 0 ? -0.4 : Math.PI + 0.4) + (r() - 0.5) * 0.5, 0.62, IVY(v - 0.08), IVY(v + 0.2));
  });
  for (let k = 0; k < 8; k++) {
    const th = Math.PI - 0.15 - r() * 0.7;
    const [x, y] = at(th, 0.8 + r() * 4.5);
    leaf(g, x, y, 1.5 + r() * 0.6, Math.PI / 2 + (r() - 0.5) * 2, 0.62, IVY(0.38), IVY(0.6));
  }
  // grass tufts at the foot
  g.lineCap = 'round';
  for (let k = 0; k < 18; k++) {
    const th = [0.3, 1.2, 1.9, 2.6][k % 4] + (r() - 0.5) * 0.12;
    const [x, y] = at(th, -0.3);
    g.beginPath();
    g.moveTo(x, y + 0.3);
    g.lineTo(x + (r() - 0.5) * 1, y - 0.5 - r() * 0.9);
    g.strokeStyle = r() < 0.5 ? '#5f9a3e' : '#8cc25a';
    g.lineWidth = 0.3;
    g.stroke();
  }
  // a clay jug left by the well
  const [jx, jy] = [-12.6, 3.4];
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
  g.fillStyle = clay;
  g.fill();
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
  warmth(g, [-16, -28, 14, 4]);
  contour(ctx, c, '#3b302a', 0.4, 0.75);
}
