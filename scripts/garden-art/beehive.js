// A straw skep on a log stump: coils of straw rope bound with stitches, a small arched door, bees coming and going, and
// clover round the foot of the stump.
import { rng, soft } from './painter.js';
import { layerOf, contour, warmth, leaf, ramp } from './trees.js';

const CLOVER = ramp(['#1a4234', '#275e38', '#3a823d', '#5ea646', '#9ccd5c', '#e2ee9e']);

function poly(g, pts) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

/** Points along an ellipse from one angle to another; positive angles run round the front. */
function arc(cx, cy, rx, ry, a0, a1, n = 16) {
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const a = a0 + ((a1 - a0) * k) / n;
    pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return pts;
}

/** The log the hive stands on, bark furrowed and lit from the left, a slice of wood laid on top as a floor. */
function stump(g, r) {
  const k = 0.37;
  const [top, foot] = [-6, 0];
  const side = [...arc(0, foot, 6.6, 6.6 * k, 0, Math.PI), ...arc(0, top, 6, 6 * k, Math.PI, 0)];
  poly(g, side);
  const bark = g.createLinearGradient(-6.6, 0, 6.6, 0);
  bark.addColorStop(0, '#a77a4c');
  bark.addColorStop(0.35, '#7a5232');
  bark.addColorStop(1, '#3f2716');
  g.fillStyle = bark;
  g.fill();
  g.strokeStyle = 'rgba(40, 24, 12, 0.5)';
  g.lineWidth = 0.25;
  for (let i = 0; i < 9; i++) {
    const a = 0.2 + (i / 8) * (Math.PI - 0.4);
    const x0 = 6 * Math.cos(a);
    g.beginPath();
    g.moveTo(x0, top + 6 * k * Math.sin(a) + 0.4);
    g.bezierCurveTo(x0 + (r() - 0.5), top + 2.5, x0 + (r() - 0.5), foot - 2.5, 6.6 * Math.cos(a), foot + 6.6 * k * Math.sin(a) - 0.2);
    g.stroke();
  }
  // roots spreading into the grass
  for (const [x, d] of [[-5.6, -1], [-1.5, -0.3], [4.8, 1]]) {
    poly(g, [[x - 1, foot + 1.2], [x + d * 2.4, foot + 2.8], [x + 1.2, foot + 1.8]]);
    g.fillStyle = '#5e3c22';
    g.fill();
  }
  // the floor: a round slice of wood, its rim of bark showing at the front
  const fy = top - 0.8;
  poly(g, [...arc(0, fy + 1.2, 10.6, 10.6 * k, 0, Math.PI), ...arc(0, fy, 10.6, 10.6 * k, Math.PI, 0)]);
  g.fillStyle = '#5b3a20';
  g.fill();
  g.beginPath();
  g.ellipse(0, fy, 10.6, 10.6 * k, 0, 0, Math.PI * 2);
  const wood = g.createRadialGradient(-4, fy - 1.5, 0.5, 0, fy, 10.6);
  wood.addColorStop(0, '#ecc993');
  wood.addColorStop(1, '#b8874f');
  g.fillStyle = wood;
  g.fill();
  g.strokeStyle = 'rgba(120, 80, 40, 0.45)';
  g.lineWidth = 0.18;
  for (const s of [0.86, 0.94]) {
    g.beginPath();
    g.ellipse(0.2, fy + 0.05, 10.6 * s, 10.6 * k * s, 0, 0, Math.PI * 2);
    g.stroke();
  }
  return fy;
}

/** The skep: coils of straw rope from the floor up, each bulging and lit along its top, bound with stitches of split cane. */
function skep(g, base, r) {
  const H = 17;
  const n = 10;
  const k = 0.37;
  const w = (h) => 8.9 * Math.sqrt(Math.max(0, 1 - (h / H) ** 2.3)) + 0.4;
  const coils = [];
  for (let i = 0; i < n; i++) {
    const h0 = (i / n) * (H - 1);
    const h1 = ((i + 1) / n) * (H - 1);
    coils.push({ h0, h1, w0: w(h0), w1: w(h1), y0: base - h0, y1: base - h1 });
  }
  const outline = [...arc(0, base, w(0), w(0) * k, 0, Math.PI)];
  for (const c of coils) outline.push([-c.w1, c.y1]);
  const last = coils[n - 1];
  outline.push(...arc(0, last.y1, last.w1, last.w1 * k, Math.PI, Math.PI * 2));
  for (let i = n - 1; i >= 0; i--) outline.push([coils[i].w0, coils[i].y0]);
  // each coil covers the top of the one below it, so they go down first
  coils.forEach((c, i) => {
    const shape = [...arc(0, c.y0, c.w0, c.w0 * k, 0, Math.PI), ...arc(0, c.y1, c.w1, c.w1 * k, Math.PI, Math.PI * 2, 20)];
    poly(g, shape);
    const grad = g.createLinearGradient(0, c.y1 + c.w1 * k, 0, c.y0 + c.w0 * k);
    grad.addColorStop(0, '#f4d78f');
    grad.addColorStop(0.55, '#d9a24c');
    grad.addColorStop(1, '#93621f');
    g.fillStyle = grad;
    g.fill();
    g.save();
    poly(g, shape);
    g.clip();
    // straw fibres running along the coil
    for (let j = 0; j < 46; j++) {
      const a = (j / 45) * Math.PI + (r() - 0.5) * 0.04;
      const t = 0.2 + r() * 0.6;
      const rad = c.w0 + (c.w1 - c.w0) * t;
      const x = rad * Math.cos(a);
      const y = c.y0 + (c.y1 - c.y0) * t + rad * k * Math.sin(a);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - Math.sin(a) * 0.7, y + Math.cos(a) * 0.25 - 0.18);
      g.strokeStyle = r() < 0.5 ? 'rgba(255, 240, 190, 0.55)' : 'rgba(140, 92, 30, 0.45)';
      g.lineWidth = 0.14;
      g.stroke();
    }
    g.restore();
    // the bulge: a highlight just under the coil's top, a dark crease where it meets the one below
    const mid = (t) => arc(0, c.y0 + (c.y1 - c.y0) * t, c.w0 + (c.w1 - c.w0) * t, (c.w0 + (c.w1 - c.w0) * t) * k, 0.12, Math.PI - 0.12, 20);
    g.beginPath();
    mid(0.72).forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = 'rgba(255, 236, 170, 0.6)';
    g.lineWidth = 0.4;
    g.stroke();
    g.beginPath();
    arc(0, c.y0, c.w0, c.w0 * k, 0.05, Math.PI - 0.05, 20).forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = 'rgba(96, 60, 18, 0.65)';
    g.lineWidth = 0.32;
    g.stroke();
    // stitches of cane binding this coil to the next, staggered like brickwork
    for (let s = 0; s < 6; s++) {
      const a = ((s + (i % 2) * 0.5 + 0.35) / 6) * Math.PI;
      if (a > Math.PI - 0.15) continue;
      const p = [c.w0 * Math.cos(a), c.y0 + c.w0 * k * Math.sin(a) - 0.15];
      const q = [c.w1 * Math.cos(a + 0.12), c.y1 + c.w1 * k * Math.sin(a + 0.12) + 0.1];
      g.beginPath();
      g.moveTo(...p);
      g.lineTo(...q);
      g.strokeStyle = '#8a5a22';
      g.lineWidth = 0.5;
      g.stroke();
      g.beginPath();
      g.moveTo(p[0] - 0.12, p[1] - 0.05);
      g.lineTo(q[0] - 0.12, q[1] - 0.05);
      g.strokeStyle = 'rgba(255, 228, 160, 0.7)';
      g.lineWidth = 0.16;
      g.stroke();
    }
  });
  // the twist of straw tied off at the crown
  const ty = last.y1 - 0.2;
  for (let j = 0; j < 9; j++) {
    const a = -Math.PI / 2 + (j / 8 - 0.5) * 2.2;
    g.beginPath();
    g.moveTo(0, ty + 0.4);
    g.quadraticCurveTo(Math.cos(a) * 0.8, ty - 0.8, Math.cos(a) * 1.6, ty - 1.2 - Math.sin(-a) * 0.6);
    g.strokeStyle = j % 2 ? '#f2d38a' : '#c8913c';
    g.lineWidth = 0.4;
    g.stroke();
  }
  g.beginPath();
  g.ellipse(0, ty + 0.2, 1.1, 0.45, 0, 0, Math.PI * 2);
  g.fillStyle = '#8a5a22';
  g.fill();
  // the light falls from the left: the right of the dome in shade
  g.save();
  poly(g, outline);
  g.clip();
  const shade = g.createLinearGradient(-9, base - 12, 10, base);
  shade.addColorStop(0, 'rgba(255, 244, 205, 0.22)');
  shade.addColorStop(0.5, 'rgba(255, 244, 205, 0)');
  shade.addColorStop(1, 'rgba(70, 40, 10, 0.42)');
  g.fillStyle = shade;
  g.fillRect(-11, base - 18, 22, 20);
  g.restore();
  // a small arched door at the foot, with a worn sill
  const dy = base + 8.9 * k - 0.3;
  g.beginPath();
  g.moveTo(-1.5, dy);
  g.lineTo(-1.5, dy - 1.2);
  g.quadraticCurveTo(-1.5, dy - 2.6, 0, dy - 2.6);
  g.quadraticCurveTo(1.5, dy - 2.6, 1.5, dy - 1.2);
  g.lineTo(1.5, dy);
  g.closePath();
  g.fillStyle = '#24160a';
  g.fill();
  g.strokeStyle = '#7a4f1c';
  g.lineWidth = 0.3;
  g.stroke();
  return dy;
}

/** A honeybee, fuzzy and striped, with clear wings; the angle is where it is heading. */
function bee(g, x, y, s, angle) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  for (const [wx, wr] of [[-0.2, -0.5], [0.3, -0.25]]) {
    g.beginPath();
    g.ellipse(wx * s, -0.85 * s, 0.95 * s, 0.5 * s, wr, 0, Math.PI * 2);
    g.fillStyle = 'rgba(235, 246, 255, 0.85)';
    g.fill();
    g.strokeStyle = 'rgba(90, 110, 130, 0.6)';
    g.lineWidth = 0.1 * s;
    g.stroke();
  }
  g.beginPath();
  g.ellipse(0, 0, 1.2 * s, 0.78 * s, 0, 0, Math.PI * 2);
  const body = g.createRadialGradient(-0.3 * s, -0.3 * s, 0, 0, 0, 1.2 * s);
  body.addColorStop(0, '#ffe07a');
  body.addColorStop(1, '#d9930f');
  g.fillStyle = body;
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = '#2c1a0c';
  for (const bx of [-0.55, 0.15]) g.fillRect(bx * s, -s, 0.34 * s, 2 * s);
  g.restore();
  g.beginPath();
  g.ellipse(1.15 * s, 0, 0.45 * s, 0.45 * s, 0, 0, Math.PI * 2);
  g.fillStyle = '#2c1a0c';
  g.fill();
  g.restore();
}

export function beehive(ctx) {
  soft(ctx, 1.4, 0.8, 12, 3.8, '#1d4a1d', 0.35, 1.2);
  const [c, g] = layerOf(ctx);
  const r = rng(808);
  const floor = stump(g, r);
  const door = skep(g, floor, r);
  // clover and grass round the foot of the stump
  for (const [x, y] of [[-7.2, 1.2], [-4.5, 2.6], [5.8, 2.2], [7.6, 0.6], [1.4, 3]]) {
    for (let j = 0; j < 3; j++) leaf(g, x + (j - 1) * 0.6, y, 1.3, -Math.PI / 2 + (j - 1) * 0.9, 0.7, CLOVER(0.38), CLOVER(0.66));
    if (r() < 0.7) {
      g.beginPath();
      g.ellipse(x + 0.3, y - 1.6, 0.62, 0.55, 0, 0, Math.PI * 2);
      g.fillStyle = r() < 0.5 ? '#d886b8' : '#f3eef4';
      g.fill();
      g.beginPath();
      g.ellipse(x + 0.12, y - 1.78, 0.25, 0.2, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255, 255, 255, 0.6)';
      g.fill();
    }
  }
  // bees: one at the door, the rest coming and going
  bee(g, 1.6, door + 0.1, 0.62, -0.2);
  bee(g, -9.6, floor - 16, 0.72, 0.5);
  bee(g, 9, floor - 12.5, 0.66, Math.PI - 0.4);
  bee(g, 5.2, floor - 22.5, 0.6, -0.3);
  warmth(g, [-12, -26, 12, 3]);
  contour(ctx, c, '#3b2a1a', 0.36, 0.72);
  // their looping flight, faint
  ctx.save();
  ctx.setLineDash([0.6, 0.7]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 0.28;
  ctx.beginPath();
  ctx.moveTo(-10.8, floor - 15.4);
  ctx.bezierCurveTo(-14, floor - 13, -12, floor - 9, -8, floor - 10.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(10.2, floor - 12);
  ctx.bezierCurveTo(13.5, floor - 14, 12, floor - 18.5, 9, floor - 17);
  ctx.bezierCurveTo(7, floor - 16, 6.5, floor - 21, 6.2, floor - 21.9);
  ctx.stroke();
  ctx.restore();
}
