// The animals of a garden, the first eight that came to it, painted the way a storybook paints them: true to the
// animal, soft gouache forms lit from the upper left, fur and feathers suggested by brushed strokes, no ink outline.
// Each stands on its square facing left, about the size it is beside a bench or a bed.
import { rng } from './painter.js';

const P = (d) => new Path2D(d);

/** Canvas pixels per drawing unit here, so a blur keeps its size however far the picture is scaled. */
const px = (g) => {
  const t = g.getTransform();
  return Math.hypot(t.a, t.b);
};

/** A colour of the form #rrggbb at an opacity. */
export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/**
 * Paints one form: its colour, a soft light from the upper left, shade toward the far side and a darker edge feathered
 * inward, all kept inside the shape. box is [x0, y0, x1, y1], the reach of the light and shade.
 */
export function form(g, path, box, o) {
  const [x0, y0, x1, y1] = box;
  const w = x1 - x0;
  const h = y1 - y0;
  g.save();
  g.fillStyle = o.base;
  g.fill(path);
  g.clip(path);
  // Past the box too: a curve that swings out of it would show the box's edge as a straight line.
  const flood = () => g.fillRect(x0 - w - 1, y0 - h - 1, w * 3 + 2, h * 3 + 2);
  if (o.shade) {
    const [s0, s1] = [o.shadeFrom ?? [0.35, 0.3], o.shadeTo ?? [0.85, 1]];
    const grad = g.createLinearGradient(x0 + w * s0[0], y0 + h * s0[1], x0 + w * s1[0], y0 + h * s1[1]);
    grad.addColorStop(0, rgba(o.shade, 0));
    grad.addColorStop(1, rgba(o.shade, o.shadeAlpha ?? 1));
    g.fillStyle = grad;
    flood();
  }
  if (o.light) {
    const [lx, ly] = o.lightAt ?? [0.3, 0.25];
    const cx = x0 + w * lx;
    const cy = y0 + h * ly;
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * (o.lightSize ?? 0.6));
    grad.addColorStop(0, rgba(o.light, o.lightAlpha ?? 1));
    grad.addColorStop(1, rgba(o.light, 0));
    g.fillStyle = grad;
    flood();
  }
  if (o.edge) {
    g.filter = `blur(${(o.edgeSoft ?? 0.18) * px(g)}px)`;
    g.strokeStyle = o.edge;
    g.lineWidth = o.edgeWidth ?? 0.4;
    g.stroke(path);
    g.filter = 'none';
  }
  g.restore();
}

/** A soft feathered patch of colour: a blush, a shadow under a chin, the glow on a shell. */
export function blush(g, x, y, rx, ry, colour, alpha, soft = 0.3) {
  g.save();
  g.filter = `blur(${soft * px(g)}px)`;
  g.globalAlpha = alpha;
  g.fillStyle = colour;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** One brushed hair, spine or barb: from a base of width w to a fine point, bending a little along the way. */
export function hair(g, x, y, a, len, w, colour, bend = 0) {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const nx = (-dy * w) / 2;
  const ny = (dx * w) / 2;
  const mx = x + dx * len * 0.5 - dy * bend;
  const my = y + dy * len * 0.5 + dx * bend;
  g.beginPath();
  g.moveTo(x + nx, y + ny);
  g.quadraticCurveTo(mx + nx * 0.6, my + ny * 0.6, x + dx * len, y + dy * len);
  g.quadraticCurveTo(mx - nx * 0.6, my - ny * 0.6, x - nx, y - ny);
  g.closePath();
  g.fillStyle = colour;
  g.fill();
}

/** A line of paint through points, round at its ends; three points make one smooth curve. */
export function line(g, pts, width, colour, alpha = 1) {
  g.save();
  g.globalAlpha = alpha;
  g.beginPath();
  g.moveTo(...pts[0]);
  if (pts.length === 3) g.quadraticCurveTo(...pts[1], ...pts[2]);
  else for (const p of pts.slice(1)) g.lineTo(...p);
  g.strokeStyle = colour;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.stroke();
  g.restore();
}

/** A glossy eye: the dark bead, a soft rim round it, and the window's light caught twice. */
export function eye(g, x, y, r, o = {}) {
  if (o.ring) {
    g.beginPath();
    g.arc(x, y, r * (o.ringSize ?? 1.45), 0, Math.PI * 2);
    g.fillStyle = o.ring;
    g.fill();
  }
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  const grad = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  grad.addColorStop(0, o.iris ?? '#3a2a20');
  grad.addColorStop(1, '#0d0907');
  g.fillStyle = grad;
  g.fill();
  g.beginPath();
  g.arc(x - r * 0.32, y - r * 0.34, r * 0.3, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255, 255, 255, 0.92)';
  g.fill();
  g.beginPath();
  g.arc(x + r * 0.35, y + r * 0.3, r * 0.12, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255, 255, 255, 0.6)';
  g.fill();
}

/** Whether a point in drawing units falls inside a path as it stands under the current transform. */
function inside(g, path, x, y) {
  const p = g.getTransform().transformPoint(new DOMPoint(x, y));
  return g.isPointInPath(path, p.x, p.y);
}


/** Two #rrggbb colours mixed, t of the way from a to b. */
export function mix(a, b, t) {
  const p = (hex) => [0, 8, 16].map((s) => (parseInt(hex.slice(1), 16) >> (16 - s)) & 255);
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(', ')})`;
}

/** A smooth closed outline through the given points: the path to paint, and points close along it to hang fur on. */
export function outline(pts) {
  const n = pts.length;
  const path = new Path2D();
  const run = [];
  path.moveTo(...pts[0]);
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    path.bezierCurveTo(...c1, ...c2, ...p2);
    for (let s = 0; s < 10; s++) {
      const t = s / 10;
      const u = 1 - t;
      const at = (k) => u * u * u * p1[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t * t * t * p2[k];
      run.push([at(0), at(1)]);
    }
  }
  path.closePath();
  return { path, run };
}

/** Fur over part of an outline: soft tufts leaving the edge outward and falling a little, from the from-th to the to-th of its points (ten per given point). */
/** The colour already painted just at a point, so fur grown from it can match it exactly. */
function under(g, x, y) {
  const p = g.getTransform().transformPoint(new DOMPoint(x, y));
  const d = g.getImageData(Math.round(p.x) - 2, Math.round(p.y) - 2, 5, 5).data;
  const sum = [0, 0, 0, 0];
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue;
    for (let k = 0; k < 3; k++) sum[k] += d[i + k];
    sum[3]++;
  }
  return sum[3] ? `rgb(${Math.round(sum[0] / sum[3])}, ${Math.round(sum[1] / sum[3])}, ${Math.round(sum[2] / sum[3])})` : null;
}

export function fringe(g, shape, from, to, o, r) {
  const { run, path } = shape;
  const n = run.length;
  g.save();
  if (o.soft) g.filter = `blur(${o.soft * px(g)}px)`;
  for (let i = from; i < to; i += o.every ?? 1) {
    const [p, q, m] = [run[(i + n) % n], run[(i + 1 + n) % n], run[(i - 1 + n) % n]];
    let a = Math.atan2(q[1] - m[1], q[0] - m[0]) + Math.PI / 2;
    if (inside(g, path, p[0] + Math.cos(a) * 0.05, p[1] + Math.sin(a) * 0.05)) a += Math.PI;
    // 'under' takes the colour of the fur just inside the edge, so the tufts are the same white as the body they grow from
    const matched = o.colour === 'under' ? under(g, p[0] - Math.cos(a) * (o.inset ?? 0.22), p[1] - Math.sin(a) * (o.inset ?? 0.22)) : null;
    a = Math.atan2(Math.sin(a) + (o.fall ?? 0), Math.cos(a));
    a += (o.lean ?? 0) + (r() - 0.5) * (o.jitter ?? 0.4);
    const len = o.len * (0.7 + r() * 0.6);
    const back = o.root ?? 0.4;
    const colour = o.colour === 'under' ? matched ?? o.fallback : typeof o.colour === 'function' ? o.colour(p[0], p[1]) : o.colour;
    hair(g, p[0] - Math.cos(a) * len * back, p[1] - Math.sin(a) * len * back, a, len * (1 + back), o.width, colour, (r() - 0.5) * 0.1);
  }
  g.restore();
}

/** A brushed stroke along a cubic curve, its width swelling from w0 through wm to w1, like a loaded brush lifted at both ends. */
export function taper(g, c, [w0, wm, w1], colour, alpha = 1) {
  const left = [];
  const right = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const u = 1 - t;
    const at = (k) => u * u * u * c[0][k] + 3 * u * u * t * c[1][k] + 3 * u * t * t * c[2][k] + t * t * t * c[3][k];
    const d = (k) => 3 * u * u * (c[1][k] - c[0][k]) + 6 * u * t * (c[2][k] - c[1][k]) + 3 * t * t * (c[3][k] - c[2][k]);
    const len = Math.hypot(d(0), d(1)) || 1;
    const w = (w0 * u + w1 * t + (wm - (w0 + w1) / 2) * Math.sin(t * Math.PI)) / 2;
    left.push([at(0) - (d(1) / len) * w, at(1) + (d(0) / len) * w]);
    right.push([at(0) + (d(1) / len) * w, at(1) - (d(0) / len) * w]);
  }
  g.save();
  g.globalAlpha = alpha;
  g.beginPath();
  g.moveTo(...left[0]);
  for (const p of left.slice(1)) g.lineTo(...p);
  for (const p of right.reverse()) g.lineTo(...p);
  g.closePath();
  g.fillStyle = colour;
  g.fill();
  g.restore();
}

/**
 * Lets an animal be painted one part at a time, for a picture whose parts move. `to(name)` says which part comes next and
 * gives the canvas for it: the real one when that part is wanted, else a spare nobody sees, so every brush stroke takes
 * its turn and falls where it does in the whole animal. With no part wanted the whole animal is painted.
 */
export function cut(g, wanted) {
  if (!wanted) return () => g;
  const spare = document.createElement('canvas');
  spare.width = g.canvas.width;
  spare.height = g.canvas.height;
  const s = spare.getContext('2d');
  s.setTransform(g.getTransform());
  return (name) => (name === wanted ? g : s);
}

/** A small round hedgehog turning its face to us: a dome of brown spines tipped with cream, a soft pale face, pink ears and cheeks. */
export function hedgehog(whole, part) {
  const r = rng(21);
  const to = cut(whole, part);
  let g = to('body');
  const C = [0.9, -2.85];
  const [RX, RY] = [3.2, 2.6];
  const paw = (x, dark) => {
    const foot = P(`M ${x - 0.26} -0.6 C ${x - 0.3} -0.3 ${x - 0.42} -0.12 ${x - 0.42} -0.02 C ${x - 0.4} 0.07 ${x + 0.26} 0.08 ${x + 0.29} -0.01 C ${x + 0.3} -0.2 ${x + 0.27} -0.4 ${x + 0.25} -0.6 Z`);
    form(g, foot, [x - 0.42, -0.6, x + 0.3, 0.08], { base: dark ? '#c99a8e' : '#efc8ba', light: '#fbe4da', lightAlpha: dark ? 0.2 : 0.8, shade: '#a8766a', shadeAlpha: 0.6 });
    for (const t of [-0.3, -0.16, -0.02]) line(g, [[x + t, 0.05], [x + t + 0.03, -0.04]], 0.03, '#a8766a', 0.6);
  };
  paw(-0.25, true);
  paw(3.25, true);
  // the dark under-coat, then the pale belly over its lower edge
  g.save();
  g.beginPath();
  g.rect(-3, -6, 8, 5.1);
  g.clip();
  g.beginPath();
  g.ellipse(C[0], C[1], RX, RY, 0, 0, Math.PI * 2);
  g.fillStyle = '#3a281c';
  g.fill();
  g.restore();
  paw(-0.95, false);
  paw(2.6, false);
  const belly = outline([[-2.4, -2.4], [-1.95, -0.95], [-0.6, -0.45], [1.2, -0.38], [2.9, -0.45], [3.9, -0.95], [3.9, -1.9], [1.2, -2.3], [-1.0, -3.1]]);
  form(g, belly.path, [-2.4, -3.1, 3.9, -0.38], { base: '#e6d6bc', light: '#f8efe0', shade: '#b39878', shadeFrom: [0.5, 0.2], shadeTo: [0.6, 1.1] });
  // the spines, laid ring by ring from the rim inward so each overlaps the root of the one beyond it, all leaning back;
  // they stop along a line that rises from the hind legs to under the ear, leaving the chest and lower sides to soft fur
  const coatFoot = (x) => (x < 2.0 ? -1.3 - (2.0 - x) * 0.45 : -1.25);
  for (let x = -0.8; x < 4; x += 0.4) blush(g, x, coatFoot(x) + 0.32, 0.45, 0.16, '#8a6a4e', 0.22, 0.14);
  const dart = (x, y, a, len, w, lit) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const p = P(`M 0 ${-w * 0.3} C ${len * 0.16} ${-w * 0.62} ${len * 0.6} ${-w * 0.42} ${len} 0 C ${len * 0.6} ${w * 0.42} ${len * 0.16} ${w * 0.62} 0 ${w * 0.3} C ${-w * 0.22} ${w * 0.18} ${-w * 0.22} ${-w * 0.18} 0 ${-w * 0.3} Z`);
    const grad = g.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, '#2a1b12');
    grad.addColorStop(0.42, mix('#3f2b1e', '#6a4a33', lit));
    grad.addColorStop(0.72, mix('#76563c', '#c09a6c', lit));
    grad.addColorStop(1, mix('#c8ac88', '#fbf0da', lit));
    g.fillStyle = grad;
    g.fill(p);
    g.restore();
  };
  for (let ring = 0; ring < 13; ring++) {
    const rho = 1.02 - ring * 0.075;
    const n = Math.max(5, Math.round(rho * 40));
    for (let j = 0; j < n; j++) {
      const th = ((j + (ring % 2) * 0.5 + (r() - 0.5) * 0.4) / n) * Math.PI * 2;
      const x = C[0] + Math.cos(th) * RX * rho;
      const y = C[1] + Math.sin(th) * RY * rho;
      if (y > coatFoot(x) || x < -2.6) continue;
      const out = [Math.cos(th) / RX, Math.sin(th) / RY];
      const k = Math.hypot(...out);
      const w = 0.25 + rho * 0.45;
      let a = Math.atan2((out[1] / k) * w - 0.12, (out[0] / k) * w + 0.5) + (r() - 0.5) * 0.16;
      if (a > 0.55) a = 0.55 + (a - 0.55) * 0.25;
      if (a < -2.2) a = -2.2;
      const lit = Math.max(0, Math.min(1, 0.6 - ((y - C[1]) / RY) * 0.45 - ((x - C[0]) / RX) * 0.25));
      dart(x, y, a, 1.0 + rho * 0.3 + (r() - 0.5) * 0.15, 0.38, lit);
    }
  }
  // the belly and face tufts take the colour of the skin they grow from
  fringe(g, belly, 10, 50, { len: 0.3, width: 0.2, colour: 'under', fallback: '#e6d6bc', inset: 0.35, soft: 0.03, fall: 0.8, jitter: 0.4 }, r);
  // the face turned toward us, its short muzzle to the left, framed by the spines over the crown
  const ear = (x, y, s) => {
    form(g, P(`M ${x - 0.55 * s} ${y + 0.3 * s} C ${x - 0.65 * s} ${y - 0.55 * s} ${x + 0.55 * s} ${y - 0.65 * s} ${x + 0.55 * s} ${y + 0.25 * s} Z`), [x - 0.65 * s, y - 0.6 * s, x + 0.55 * s, y + 0.3 * s], {
      base: '#dcc6ae',
      light: '#f6e9d8',
      shade: '#a88a70',
    });
    form(g, P(`M ${x - 0.36 * s} ${y + 0.22 * s} C ${x - 0.4 * s} ${y - 0.35 * s} ${x + 0.36 * s} ${y - 0.42 * s} ${x + 0.36 * s} ${y + 0.18 * s} Z`), [x - 0.4 * s, y - 0.4 * s, x + 0.36 * s, y + 0.22 * s], {
      base: '#eaa6a0',
      light: '#f8cfc6',
      lightAt: [0.4, 0.5],
      shade: '#c27e7a',
      shadeFrom: [0.5, 0],
      shadeTo: [0.5, 1],
      shadeAlpha: 0.5,
    });
  };
  // spines tucked behind the face's far edge, so the face hides their roots
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    dart(-1.2 + Math.sin(t * Math.PI) * 0.2, -3.9 + t * 1.2, -0.45 + t * 0.5, 1.15 + r() * 0.2, 0.36, 0.5 - t * 0.25);
  }
  ear(-3.65, -4.15, 0.5);
  const face = outline([[-2.25, -4.6], [-1.15, -4.25], [-0.6, -3.35], [-0.7, -2.2], [-1.35, -1.45], [-2.4, -1.2], [-3.35, -1.45], [-3.95, -1.95], [-4.3, -2.6], [-4.0, -3.35], [-3.6, -4.0], [-3.0, -4.5]]);
  form(g, face.path, [-4.3, -4.6, -0.6, -1.2], { base: '#ebdcc2', light: '#fff9ee', lightAt: [0.35, 0.3], lightSize: 0.6, shade: '#b89c7c', shadeFrom: [0.45, 0.35], shadeTo: [0.95, 1.05], shadeAlpha: 0.7 });
  fringe(g, face, 30, 95, { len: 0.3, width: 0.24, colour: 'under', fallback: '#ebdcc2', inset: 0.5, soft: 0.035, fall: 0.7, jitter: 0.45 }, r);
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    const x = -3.55 + t * 2.75 + (r() - 0.5) * 0.12;
    const y = -4.2 - Math.sin(t * Math.PI) * 0.4 + t * 0.15;
    dart(x, y, -1.95 + t * 1.6 + (r() - 0.5) * 0.2, 0.7 + Math.sin(t * Math.PI) * 0.25 + r() * 0.15, 0.34, 0.85 - t * 0.3);
  }
  ear(-0.95, -4.45, 0.82);
  // a soft white muzzle, rosy cheeks, two bright eyes, a black button nose and a small smile
  blush(g, -3.3, -2.35, 0.8, 0.5, '#fffaf2', 0.9, 0.2);
  blush(g, -1.6, -2.45, 0.42, 0.25, '#f0928a', 0.55, 0.14);
  blush(g, -4.0, -2.95, 0.2, 0.15, '#f0928a', 0.4, 0.1);
  g = to('eyes');
  eye(g, -3.65, -3.18, 0.24, { iris: '#3a2418' });
  eye(g, -2.15, -3.2, 0.26, { iris: '#3a2418' });
  g = to('body');
  g.beginPath();
  g.ellipse(-3.2, -2.57, 0.29, 0.21, 0, 0, Math.PI * 2);
  g.fillStyle = '#1c1410';
  g.fill();
  blush(g, -3.28, -2.65, 0.1, 0.05, '#ffffff', 0.75, 0.02);
  line(g, [[-3.2, -2.36], [-3.2, -2.23]], 0.045, '#6e4a3a', 0.8);
  line(g, [[-3.52, -2.25], [-3.36, -2.07], [-3.2, -2.23]], 0.045, '#6e4a3a', 0.8);
  line(g, [[-3.2, -2.23], [-3.04, -2.07], [-2.87, -2.25]], 0.045, '#6e4a3a', 0.8);
}

/** A tortoise walking with its head up: an ochre dome with soft grey plate lines over sage-green skin, a large kind eye. */
export function tortoise(whole, part) {
  const r = rng(32);
  const to = cut(whole, part);
  let g = to('farFront');
  const skin = (path, box, dark) =>
    form(g, path, box, { base: dark ? '#71906c' : '#93ae84', light: '#cfdcae', lightAlpha: dark ? 0.25 : 0.85, shade: '#56735a', shadeAlpha: 0.9, edge: '#56735a', edgeWidth: 0.2 });
  const toes = (x, y) => {
    for (const d of [0, 0.32, 0.64]) line(g, [[x + d, y], [x + d + 0.05, y - 0.3]], 0.05, '#4f6a52', 0.6);
  };
  skin(P('M -0.6 -2.0 C -0.7 -1.2 -0.9 -0.5 -1.3 -0.15 C -1.2 0.02 -0.2 0.04 0.3 0.0 C 0.45 -0.5 0.45 -1.3 0.4 -2.0 Z'), [-1.3, -2, 0.5, 0], true);
  g = to('farBack');
  skin(P('M 4.2 -2.0 C 4.3 -1.2 4.4 -0.5 4.3 -0.1 C 4.6 0.03 5.5 0.03 5.7 -0.1 C 5.6 -0.6 5.4 -1.3 5.2 -2.0 Z'), [4.2, -2, 5.7, 0], true);
  g = to('belly');
  skin(P('M 5.2 -2.3 C 5.8 -2.2 6.3 -1.9 6.6 -1.45 C 6.1 -1.45 5.5 -1.6 5.0 -1.8 Z'), [5, -2.3, 6.6, -1.4]);
  form(g, P('M -2.7 -1.9 L 4.9 -1.9 C 4.5 -1.25 -2.1 -1.2 -2.7 -1.9 Z'), [-2.7, -1.9, 4.9, -1.2], { base: '#cfc98e', light: '#ece6b4', shade: '#9a9a68' });
  g = to('front');
  const front = P('M -2.0 -2.2 C -2.2 -1.3 -2.5 -0.6 -3.25 -0.3 C -3.55 -0.15 -3.4 0.06 -3.05 0.06 L -1.5 0.06 C -1.2 -0.25 -1.05 -1.2 -0.85 -2.1 Z');
  skin(front, [-3.5, -2.2, -0.8, 0.06]);
  toes(-3.0, 0.02);
  g = to('back');
  const back = P('M 2.7 -2.1 C 2.75 -1.3 2.7 -0.5 2.45 0.06 L 4.25 0.06 C 4.5 -0.1 4.45 -0.45 4.2 -0.65 C 4.05 -1.0 4.1 -1.6 4.2 -2.1 Z');
  skin(back, [2.4, -2.1, 4.5, 0.06]);
  toes(3.3, 0.02);
  for (let i = 0; i < 16; i++) {
    const near = r() < 0.5;
    const [x, y] = near ? [-2.6 + r() * 1.4, -1.8 + r() * 1.4] : [2.8 + r() * 1.2, -1.8 + r() * 1.5];
    g = to(near ? 'front' : 'back');
    blush(g, x, y, 0.16, 0.1, '#5e7c5c', 0.3, 0.04);
  }
  // the neck reaching forward and the round head raised
  g = to('head');
  const neck = P('M -2.6 -3.3 C -3.4 -3.6 -4.1 -4.2 -4.6 -4.6 L -5.4 -3.4 C -4.7 -2.9 -3.9 -2.3 -3.0 -2.0 Z');
  skin(neck, [-5.4, -4.6, -2.6, -2]);
  for (let i = 0; i < 4; i++) line(g, [[-3.4 - i * 0.45, -2.35 - i * 0.4], [-3.6 - i * 0.45, -2.75 - i * 0.4], [-3.45 - i * 0.45, -3.15 - i * 0.4]], 0.05, '#56735a', 0.4);
  const head = P('M -4.4 -4.4 C -4.3 -5.6 -5.3 -6.3 -6.3 -6.15 C -7.2 -6.0 -7.6 -5.2 -7.5 -4.5 C -7.4 -3.9 -6.9 -3.55 -6.1 -3.45 C -5.3 -3.4 -4.5 -3.6 -4.4 -4.4 Z');
  form(g, head, [-7.6, -6.2, -4.3, -3.4], { base: '#a5bb8c', light: '#e2e7b4', lightAt: [0.35, 0.3], shade: '#5f7c5e', shadeFrom: [0.4, 0.2], shadeTo: [0.9, 1], edge: '#56735a', edgeWidth: 0.2 });
  g.save();
  g.clip(head);
  blush(g, -6.4, -3.75, 0.9, 0.3, '#e2dc9c', 0.7, 0.2);
  g.restore();
  line(g, [[-7.4, -4.25], [-6.9, -4.0], [-6.35, -4.05]], 0.06, '#4a6448', 0.8);
  blush(g, -7.35, -4.9, 0.05, 0.05, '#2f3a2a', 0.9, 0.01);
  eye(g, -5.95, -4.95, 0.36, { ring: '#f4efc4', ringSize: 1.7 });
  line(g, [[-6.55, -5.62], [-5.95, -5.85], [-5.35, -5.6]], 0.06, '#56735a', 0.5);
  g = to('shell');
  // the shell: a domed ochre back whose plates meet toward its crown, drawn in soft grey-blue, over the pale band of its rim
  const shell = P('M -3.5 -2.3 C -3.7 -4.6 -1.8 -6.5 1.0 -6.55 C 3.8 -6.55 5.7 -4.8 5.65 -2.5 C 5.65 -2.0 5.25 -1.75 4.7 -1.75 L -2.7 -1.75 C -3.2 -1.75 -3.5 -1.95 -3.5 -2.3 Z');
  form(g, shell, [-3.7, -6.6, 5.7, -1.75], { base: '#c08f55', light: '#ecc98c', lightAt: [0.32, 0.18], lightSize: 0.55, shade: '#8a5f36', shadeFrom: [0.4, 0.35], shadeTo: [0.75, 1.05], edge: '#7a5634', edgeWidth: 0.3 });
  g.save();
  g.clip(shell);
  for (let i = 0; i < 30; i++) blush(g, -3 + r() * 8.5, -6.3 + r() * 4.4, 0.4 + r() * 0.6, 0.3 + r() * 0.4, r() < 0.5 ? '#dab474' : '#a87a48', 0.2, 0.25);
  const plate = '#76847e';
  const wob = (pts) => pts.map(([x, y]) => [x + (r() - 0.5) * 0.12, y + (r() - 0.5) * 0.12]);
  const crown = [[-2.9, -3.4], [-2.1, -4.6], [-0.85, -5.25], [0.4, -5.55], [1.65, -5.55], [2.95, -5.2], [4.1, -4.5], [4.9, -3.3]];
  g.filter = `blur(${0.045 * px(g)}px)`;
  line(g, wob(crown), 0.11, plate, 0.55);
  line(g, wob([[-3.3, -2.6], [-1.0, -2.85], [1.2, -2.9], [3.4, -2.85], [5.4, -2.6]]), 0.11, plate, 0.55);
  for (const [[x0, y0], [x1, y1]] of [[[-2.1, -2.85], [-2.1, -4.6]], [[-0.05, -2.9], [-0.85 + 0.6, -5.38]], [[2.2, -2.9], [1.65 + 0.5, -5.45]], [[4.1, -2.8], [4.1, -4.5]]]) {
    line(g, wob([[x0, y0], [(x0 + x1) / 2 + 0.08, (y0 + y1) / 2], [x1, y1]]), 0.1, plate, 0.5);
  }
  for (const x of [-0.25, 1.05, 2.35]) line(g, wob([[x, -5.45], [x + 0.05, -6.6]]), 0.1, plate, 0.45);
  g.filter = 'none';
  g.restore();
  const rim = P('M -3.55 -2.35 C -3.3 -1.8 -2.9 -1.55 -2.3 -1.55 L 4.85 -1.55 C 5.45 -1.55 5.8 -1.95 5.7 -2.6 C 4.9 -2.3 3.9 -2.25 1.2 -2.25 C -1.2 -2.25 -2.6 -2.3 -3.55 -2.35 Z');
  form(g, rim, [-3.6, -2.6, 5.8, -1.55], { base: '#d2a868', light: '#efd29a', shade: '#9a6c3e', shadeFrom: [0.5, 0], shadeTo: [0.5, 1], edge: '#7a5634', edgeWidth: 0.2 });
  for (let x = -2.6; x < 5.2; x += 0.9) line(g, [[x, -2.2], [x - 0.05, -1.62]], 0.07, plate, 0.45);
}

/** A white Wan cat kitten sitting up, one eye blue and one amber, big pink-lined ears, a fluffy bib and its tail round its paws. */
export function cat(whole, part) {
  const r = rng(43);
  const to = cut(whole, part);
  let g = to('body');
  const FUR = { base: '#f3f0eb', light: '#fffdf8', lightAt: [0.3, 0.2], shade: '#a9b0c2', shadeAlpha: 0.75 };
  // every tuft takes the colour of the fur it grows from, so the coat reads as one white
  const tufts = { len: 0.34, width: 0.24, colour: 'under', fallback: FUR.base, soft: 0.02, fall: 0.7, jitter: 0.45 };
  blush(g, 0.4, 0.12, 3.1, 0.3, '#8e97a8', 0.38, 0.25);
  // the body, small under the big kitten head, its haunch rounding out on the far side
  const body = outline([[-1.3, -5.4], [-1.9, -4.2], [-2.15, -2.6], [-2.05, -1.0], [-1.7, -0.1], [0.0, 0.05], [1.7, 0.0], [2.45, -0.4], [2.7, -1.5], [2.4, -2.9], [1.7, -4.3], [1.1, -5.4], [-0.1, -5.7]]);
  form(g, body.path, [-2.15, -5.7, 2.7, 0.05], { ...FUR, shadeFrom: [0.35, 0.2], shadeTo: [1, 0.85] });
  const haunch = outline([[0.9, -0.1], [0.75, -1.2], [1.15, -2.4], [1.95, -2.8], [2.6, -2.3], [2.8, -1.2], [2.55, -0.3], [1.8, 0.02]]);
  form(g, haunch.path, [0.75, -2.8, 2.8, 0.02], { ...FUR, lightAt: [0.3, 0.15], shadeFrom: [0.2, 0.2], shadeTo: [0.95, 1], shadeAlpha: 0.8 });
  fringe(g, haunch, 25, 60, { ...tufts, len: 0.26, width: 0.2 }, r);
  // the two front legs standing straight, a soft shadow between them, and round paws
  blush(g, -0.38, -1.7, 0.14, 1.3, '#9aa3b6', 0.55, 0.1);
  for (const [dx, shade] of [[0, 0.45], [1.15, 0.7]]) {
    const leg = outline([[-1.45 + dx, -3.4], [-0.45 + dx, -3.4], [-0.4 + dx, -1.6], [-0.45 + dx, -0.4], [-1.45 + dx, -0.4], [-1.5 + dx, -1.6]]);
    form(g, leg.path, [-1.5 + dx, -3.4, -0.4 + dx, -0.4], { ...FUR, lightAt: [0.25, 0.3], shadeFrom: [0.3, 0.5], shadeTo: [1.05, 0.5], shadeAlpha: shade });
  }
  for (const x of [-0.95, 0.2]) {
    const paw = P(`M ${x - 0.6} -0.25 C ${x - 0.6} -0.72 ${x + 0.6} -0.72 ${x + 0.6} -0.25 C ${x + 0.6} 0.1 ${x - 0.6} 0.1 ${x - 0.6} -0.25 Z`);
    form(g, paw, [x - 0.6, -0.66, x + 0.6, 0.1], { ...FUR, lightAt: [0.4, 0.1], shadeFrom: [0.5, 0.3], shadeTo: [0.55, 1.1], shadeAlpha: 0.5 });
    for (const k of [-0.2, 0.2]) line(g, [[x + k, 0.05], [x + k, -0.16]], 0.035, '#aab1c0', 0.75);
  }
  // the fluffy bib under the chin, falling in soft locks over the tops of the legs
  const bib = outline([[-1.4, -5.6], [-1.95, -4.6], [-1.75, -3.5], [-1.1, -2.9], [-0.4, -2.75], [0.3, -2.9], [0.95, -3.5], [1.15, -4.6], [0.75, -5.6]]);
  form(g, bib.path, [-1.95, -5.6, 1.15, -2.75], { ...FUR, lightAt: [0.4, 0.25], lightSize: 0.7, shadeFrom: [0.45, 0.3], shadeTo: [1, 0.8], shadeAlpha: 0.4 });
  fringe(g, bib, 14, 66, { ...tufts, len: 0.34, width: 0.3, fall: 1.4, soft: 0.03 }, r);
  // the tail comes round from behind the haunch and lies along the ground in front of the paws
  const tail = outline([[2.7, -0.7], [2.85, -0.05], [2.3, 0.35], [1.2, 0.5], [0.1, 0.48], [-0.65, 0.35], [-0.95, 0.12], [-0.7, 0.02], [0.1, 0.12], [1.2, 0.1], [2.05, 0.0], [2.4, -0.45]]);
  form(g, tail.path, [-0.95, -0.7, 2.85, 0.5], { ...FUR, lightAt: [0.3, 0.1], shadeFrom: [0.5, 0.1], shadeTo: [0.5, 1.1] });
  fringe(g, tail, 0, 70, { ...tufts, len: 0.24, width: 0.2, fall: 0.2 }, r);
  // a shadow under the chin, the big ears, and the round head with full cheeks
  blush(g, -0.2, -5.35, 1.7, 0.38, '#9aa3b6', 0.5, 0.2);
  g = to('head');
  for (const s of [-1, 1]) {
    const cx = -0.2 + s * 1.5;
    const [bOut, bIn, tip] = [[-0.2 + s * 2.35, -8.0], [-0.2 + s * 0.55, -9.3], [-0.2 + s * 2.15, -10.75]];
    const ear = P(`M ${bOut[0]} ${bOut[1]} C ${bOut[0] + s * 0.05} -9.2 ${tip[0] + s * 0.05} -10.3 ${tip[0]} ${tip[1]} C ${tip[0] - s * 0.25} -10.6 ${bIn[0] + s * 0.35} -9.8 ${bIn[0]} ${bIn[1]} Z`);
    form(g, ear, [Math.min(bOut[0], bIn[0]), -10.75, Math.max(bOut[0], bIn[0]), -8.0], { ...FUR, lightAt: [s < 0 ? 0.3 : 0.6, 0.3], shadeFrom: [0.3, 0.3], shadeTo: [1, 0.9], shadeAlpha: s < 0 ? 0.4 : 0.6 });
    const it = [tip[0] - s * 0.12, -10.35];
    const inner = P(`M ${cx + s * 0.55} -8.45 C ${it[0] + s * 0.05} -9.3 ${it[0]} -9.9 ${it[0]} ${it[1]} C ${it[0] - s * 0.25} -10.0 ${cx - s * 0.35} -9.4 ${cx - s * 0.6} -8.95 Z`);
    form(g, inner, [cx - 0.7, -10.35, cx + 0.7, -8.45], { base: '#f0acaa', light: '#fcd9d3', lightAt: [0.5, 0.6], shade: '#d0868a', shadeFrom: [0.5, 0], shadeTo: [0.5, 1], shadeAlpha: 0.6 });
    g.save();
    g.filter = `blur(${0.02 * px(g)}px)`;
    for (let i = 0; i < 10; i++) hair(g, cx - 0.35 + r() * 0.7, -8.55 - r() * 0.35, -Math.PI / 2 + s * 0.3 + (r() - 0.5) * 0.6, 0.5 + r() * 0.45, 0.08, rgba(FUR.light, 0.92));
    g.restore();
  }
  const head = outline([[-0.2, -9.45], [1.35, -9.15], [2.25, -8.2], [2.5, -6.95], [2.25, -5.95], [1.3, -5.3], [-0.2, -5.1], [-1.7, -5.3], [-2.65, -5.95], [-2.9, -6.95], [-2.65, -8.2], [-1.75, -9.15]]);
  form(g, head.path, [-2.9, -9.45, 2.5, -5.1], { ...FUR, lightAt: [0.35, 0.25], lightSize: 0.7, shadeFrom: [0.45, 0.3], shadeTo: [1, 1], shadeAlpha: 0.5 });
  fringe(g, head, 30, 52, { ...tufts, fall: 0.9 }, r);
  fringe(g, head, 68, 90, { ...tufts, fall: 0.9 }, r);
  fringe(g, head, 105, 135, { ...tufts, len: 0.16, width: 0.14, fall: 0 }, r);
  // the face: a white muzzle, odd eyes, a pink nose, a small mouth and fine whiskers
  blush(g, -0.2, -5.95, 1.15, 0.6, FUR.light, 0.95, 0.22);
  const catEye = (x, y, light, mid, deep) => {
    g.beginPath();
    g.ellipse(x, y, 0.62, 0.64, 0, 0, Math.PI * 2);
    g.fillStyle = '#5a4646';
    g.fill();
    g.save();
    g.beginPath();
    g.ellipse(x, y, 0.56, 0.58, 0, 0, Math.PI * 2);
    g.clip();
    const grad = g.createRadialGradient(x, y + 0.14, 0.05, x, y, 0.58);
    grad.addColorStop(0, light);
    grad.addColorStop(0.55, mid);
    grad.addColorStop(1, deep);
    g.fillStyle = grad;
    g.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      line(g, [[x + Math.cos(a) * 0.26, y + Math.sin(a) * 0.3], [x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.52]], 0.025, light, 0.35);
    }
    g.beginPath();
    g.ellipse(x, y + 0.02, 0.24, 0.4, 0, 0, Math.PI * 2);
    g.fillStyle = '#120d0c';
    g.fill();
    blush(g, x, y - 0.6, 0.7, 0.28, '#2c2222', 0.4, 0.07);
    g.restore();
    blush(g, x - 0.2, y - 0.22, 0.16, 0.16, '#ffffff', 0.95, 0.012);
    blush(g, x + 0.22, y + 0.22, 0.07, 0.07, '#ffffff', 0.75, 0.008);
  };
  g = to('eyes');
  catEye(-1.25, -7.15, '#e2f4fd', '#72b2e2', '#2f6aa6');
  catEye(0.85, -7.15, '#fdeba4', '#eab546', '#a86414');
  g = to('head');
  for (const s of [-1, 1]) blush(g, -0.2 + s * 0.4, -5.95, 0.44, 0.32, FUR.light, 0.95, 0.07);
  for (const s of [-1, 1]) for (const [dx, dy] of [[0.25, -0.06], [0.45, 0.04], [0.3, 0.12]]) blush(g, -0.2 + s * dx, -5.95 + dy, 0.024, 0.024, '#b5aeb4', 0.7, 0.005);
  const nose = P('M -0.58 -6.42 C -0.4 -6.54 0.0 -6.54 0.18 -6.42 C 0.13 -6.18 -0.1 -6.04 -0.2 -6.04 C -0.3 -6.04 -0.53 -6.18 -0.58 -6.42 Z');
  form(g, nose, [-0.58, -6.54, 0.18, -6.04], { base: '#eca0a2', light: '#fbd0cc', lightAt: [0.35, 0.2], shade: '#c97478' });
  line(g, [[-0.2, -6.04], [-0.2, -5.84]], 0.045, '#c08e92', 0.9);
  line(g, [[-0.58, -5.68], [-0.38, -5.62], [-0.2, -5.84]], 0.045, '#c08e92', 0.9);
  line(g, [[-0.2, -5.84], [-0.02, -5.62], [0.18, -5.68]], 0.045, '#c08e92', 0.9);
  for (const s of [-1, 1]) {
    for (const k of [0, 1, 2]) {
      const x0 = -0.2 + s * 0.62;
      const y0 = -5.98 + k * 0.11;
      line(g, [[x0, y0], [x0 + s * 1.4, y0 - 0.26 + k * 0.18], [x0 + s * 2.75, y0 - 0.1 + k * 0.42]], 0.024, k === 1 ? '#ffffff' : '#a8aeba', 0.7);
    }
  }
}

/** A hoopoe standing: a fan of orange crest feathers tipped white and black, a long curved bill, wings barred black and cream. */
export function hoopoe(whole, part) {
  const r = rng(54);
  const to = cut(whole, part);
  let g = to('farFoot');
  const foot = (x, dark) => {
    const c = dark ? '#6c6662' : '#8f8984';
    line(g, [[x + 0.15, -2.6], [x, -1.2], [x - 0.12, 0]], 0.2, c);
    line(g, [[x - 0.12, 0], [x - 0.75, 0.04]], 0.1, c);
    line(g, [[x - 0.12, 0], [x - 0.55, 0.16]], 0.1, c);
    line(g, [[x - 0.12, 0], [x + 0.35, 0.02]], 0.1, c);
  };
  foot(0.95, true);
  g = to('body');
  // the tail, black with its white band
  const tail = P('M 2.3 -3.95 C 3.8 -3.4 5.4 -2.5 6.6 -1.8 C 6.75 -1.55 6.55 -1.3 6.25 -1.35 C 4.8 -1.9 3.4 -2.6 2.1 -3.0 Z');
  form(g, tail, [2.1, -4, 6.7, -1.3], { base: '#1e1b19', light: '#55504a', lightAt: [0.2, 0.2], shade: '#0e0c0b' });
  g.save();
  g.clip(tail);
  form(g, P('M 4.35 -3.3 L 5.05 -2.95 L 4.7 -1.9 L 4.0 -2.25 Z'), [4, -3.3, 5.05, -1.9], { base: '#efe9de', light: '#ffffff', shade: '#bdb6aa', shadeAlpha: 0.6 });
  g.restore();
  // the buff body, paler underneath
  const body = P('M -1.9 -6.0 C -2.7 -4.9 -2.6 -3.4 -1.4 -2.7 C -0.2 -2.1 1.6 -2.2 2.8 -2.9 C 3.6 -3.4 3.6 -4.3 2.9 -4.9 C 1.6 -6.0 -0.5 -6.9 -1.9 -6.0 Z');
  form(g, body, [-2.7, -6.5, 3.6, -2.2], { base: '#dc9f68', light: '#f4c996', lightAt: [0.2, 0.3], shade: '#9e6436', shadeFrom: [0.3, 0.2], shadeTo: [0.7, 1.1] });
  g.save();
  g.clip(body);
  blush(g, 0.4, -2.4, 2.4, 0.7, '#f3e2c8', 0.85, 0.4);
  blush(g, 2.6, -2.9, 0.7, 0.4, '#ffffff', 0.8, 0.2);
  for (let i = 0; i < 40; i++) hair(g, -2.2 + r() * 3.0, -5.6 + r() * 2.8, 0.9 + (r() - 0.5) * 0.4, 0.4 + r() * 0.3, 0.06, rgba(r() < 0.6 ? '#f6d2a4' : '#b47a48', 0.45));
  g.restore();
  g = to('foot');
  foot(0.0, false);
  g = to('body');
  // the folded wing: black, crossed by broad cream bars
  const wing = P('M -1.0 -5.6 C 0.4 -6.0 2.2 -5.2 3.6 -4.1 C 4.4 -3.5 4.7 -3.0 4.25 -2.85 C 2.8 -3.0 0.8 -3.3 -0.3 -3.7 C -1.0 -4.0 -1.3 -4.9 -1.0 -5.6 Z');
  form(g, wing, [-1.3, -6, 4.7, -2.85], { base: '#211d1a', light: '#4d4640', lightAt: [0.25, 0.2], shade: '#0d0b0a' });
  g.save();
  g.clip(wing);
  for (let k = 0; k < 6; k++) {
    const cx = -0.35 + k * 0.82;
    const band = P(`M ${cx + 0.45} -6.2 C ${cx + 0.2} -5.0 ${cx - 0.1} -4.0 ${cx - 0.45} -2.6 L ${cx - 0.1} -2.6 C ${cx + 0.25} -4.0 ${cx + 0.55} -5.0 ${cx + 0.8} -6.2 Z`);
    form(g, band, [cx - 0.5, -6.2, cx + 0.8, -2.6], { base: k === 0 ? '#e9c79a' : '#f1e6cc', light: '#fffaf0', lightAt: [0.5, 0.2], shade: '#b5a688', shadeAlpha: 0.6 });
  }
  g.restore();
  form(g, wing, [-1.3, -6, 4.7, -2.85], { base: 'rgba(0, 0, 0, 0)', edge: '#120f0d', edgeWidth: 0.25 });
  // the crest: feathers fanned up from the crown, orange, then a white band, then black tips
  const crown = [-1.95, -7.6];
  const feathers = [];
  for (let i = 0; i < 11; i++) feathers.push({ a: -0.5 - i * 0.22 + (r() - 0.5) * 0.08, len: 2.3 + Math.sin((i / 10) * Math.PI) * 0.6 + (r() - 0.5) * 0.3 });
  for (const [i, { a, len }] of feathers.entries()) {
    g = to(`crest${Math.min(3, Math.floor(i / 3))}`);
    g.save();
    g.translate(...crown);
    g.rotate(a);
    const L = len;
    const f = P(`M 0 -0.1 C ${L * 0.4} -0.21 ${L * 0.72} -0.29 ${L * 0.86} -0.23 C ${L * 0.95} -0.17 ${L * 1.0} -0.07 ${L * 1.02} 0 C ${L * 1.0} 0.07 ${L * 0.95} 0.17 ${L * 0.86} 0.23 C ${L * 0.72} 0.29 ${L * 0.4} 0.21 0 0.1 Z`);
    form(g, f, [0, -0.29, L, 0.29], { base: '#ea8a30', light: '#ffbd66', lightAt: [0.45, 0.3], shade: '#b85a18', shadeFrom: [0.5, 0], shadeTo: [0.5, 1.2] });
    g.save();
    g.clip(f);
    g.fillStyle = '#f6f1e8';
    g.fillRect(L * 0.66, -0.4, L * 0.13, 0.8);
    g.fillStyle = '#1b1715';
    g.fillRect(L * 0.79, -0.4, L * 0.3, 0.8);
    for (let k = 0; k < 6; k++) hair(g, L * (0.1 + k * 0.1), (r() - 0.5) * 0.2, (r() - 0.5) * 0.3, L * 0.18, 0.05, 'rgba(255, 214, 160, 0.5)');
    g.restore();
    g.restore();
  }
  // the neck and head, the long slender bill curving down, and a dark bright eye
  g = to('body');
  const neck = P('M -2.9 -6.7 C -2.95 -6.0 -2.6 -5.4 -1.9 -5.15 L -0.8 -5.9 C -1.15 -6.4 -1.35 -7.0 -1.55 -7.6 Z');
  form(g, neck, [-2.95, -7.6, -0.8, -5.15], { base: '#e0a268', light: '#f6cc98', shade: '#b07040', shadeFrom: [0.2, 0.2], shadeTo: [0.9, 0.9], shadeAlpha: 0.3 });
  const head = P('M -1.25 -7.3 C -1.3 -8.0 -1.9 -8.25 -2.4 -8.2 C -3.0 -8.1 -3.38 -7.6 -3.38 -7.05 C -3.38 -6.55 -3.0 -6.2 -2.5 -6.15 C -1.8 -6.15 -1.2 -6.6 -1.25 -7.3 Z');
  form(g, head, [-3.4, -8.25, -1.2, -6.15], { base: '#e5a66a', light: '#fad2a0', lightAt: [0.35, 0.3], shade: '#b37040', shadeAlpha: 0.8 });
  const bill = P('M -3.22 -7.3 C -4.4 -7.35 -5.9 -6.95 -7.1 -5.75 C -5.85 -6.6 -4.4 -6.85 -3.18 -6.72 Z');
  form(g, bill, [-7.1, -7.35, -3.18, -5.75], { base: '#3a393d', light: '#7c7a80', lightAt: [0.8, 0.1], lightSize: 0.5, shade: '#1c1b1e', shadeFrom: [0.5, 0.2], shadeTo: [0.5, 1] });
  line(g, [[-3.35, -7.22], [-5.0, -7.0], [-6.7, -6.0]], 0.04, '#9a989e', 0.6);
  blush(g, -2.75, -7.25, 0.32, 0.28, '#8a5a34', 0.4, 0.08);
  g = to('eyes');
  eye(g, -2.75, -7.28, 0.2);
}

/** A chukar partridge: plump and blue-grey, a black band from the bill through the eye ringing its cream throat, red bill and eye-ring, barred flanks. */
export function partridge(g) {
  const foot = (x, dark) => {
    const c = dark ? '#a8402e' : '#d4563f';
    line(g, [[x + 0.1, -1.5], [x - 0.05, -0.7], [x - 0.12, 0]], 0.2, c);
    line(g, [[x - 0.12, 0], [x - 0.7, 0.04]], 0.1, c);
    line(g, [[x - 0.12, 0], [x - 0.5, 0.16]], 0.1, c);
    line(g, [[x - 0.12, 0], [x + 0.3, 0.02]], 0.1, c);
  };
  foot(0.85, true);
  const tail = P('M 3.3 -3.9 C 4.1 -4.05 4.85 -3.8 5.15 -3.35 C 4.75 -3.0 4.0 -2.85 3.3 -2.95 Z');
  form(g, tail, [3.3, -4.05, 5.15, -2.85], { base: '#a0765c', light: '#c99e80', shade: '#6e4c3a' });
  // head, neck and body as one round form, so the head grows out of the bird rather than sitting on it
  const bird = P('M -3.95 -6.02 C -3.75 -6.55 -3.2 -6.82 -2.65 -6.72 C -2.1 -6.62 -1.85 -6.15 -1.85 -5.65 C -1.75 -5.2 -1.2 -4.98 -0.4 -5.02 C 1.2 -5.15 2.7 -4.8 3.6 -4.15 C 4.2 -3.7 4.25 -3.0 3.8 -2.45 C 3.0 -1.5 1.6 -1.05 0.1 -1.05 C -1.3 -1.1 -2.5 -1.7 -2.85 -2.8 C -3.1 -3.6 -3.2 -4.2 -3.45 -4.6 C -3.75 -5.0 -3.98 -5.4 -3.95 -6.02 Z');
  form(g, bird, [-3.98, -6.82, 4.25, -1.05], { base: '#aaa59e', light: '#dcd8d1', lightAt: [0.25, 0.2], lightSize: 0.55, shade: '#766c64', shadeFrom: [0.35, 0.3], shadeTo: [0.7, 1.1] });
  g.save();
  g.clip(bird);
  blush(g, -2.2, -3.3, 1.2, 1.4, '#a3a8b2', 0.7, 0.45);
  blush(g, -2.75, -6.55, 0.9, 0.35, '#a89888', 0.6, 0.2);
  // the cream throat ringed by the black band: from the bill's root through the eye, down the neck and round under the throat
  const throat = P('M -3.95 -5.9 L -3.2 -5.92 C -2.62 -5.8 -2.42 -5.3 -2.46 -4.86 C -2.52 -4.45 -3.0 -4.28 -3.42 -4.52 C -3.72 -4.88 -3.97 -5.4 -3.95 -5.9 Z');
  form(g, throat, [-3.97, -5.92, -2.42, -4.3], { base: '#f3e9d3', light: '#fffbf2', lightAt: [0.3, 0.3], shade: '#cdbf9f', shadeFrom: [0.4, 0.2], shadeTo: [0.9, 1], shadeAlpha: 0.6 });
  g.filter = `blur(${0.02 * px(g)}px)`;
  taper(g, [[-3.98, -6.0], [-3.4, -6.08], [-2.5, -5.95], [-2.46, -4.95]], [0.07, 0.2, 0.22], '#1c1715');
  taper(g, [[-2.46, -5.0], [-2.48, -4.4], [-3.0, -4.15], [-3.5, -4.58]], [0.22, 0.2, 0.06], '#1c1715');
  g.filter = 'none';
  blush(g, -2.15, -5.55, 0.22, 0.3, '#b07a58', 0.45, 0.1);
  // the barred flank: soft black and chestnut bars on cream, curved with the body, fading into the buff belly
  blush(g, 1.4, -2.55, 2.1, 0.95, '#ece3cf', 0.85, 0.3);
  for (let k = 0; k < 8; k++) {
    const x = -0.45 + k * 0.5;
    const top = -3.75 + Math.abs(k - 3.5) * 0.06;
    const bottom = -1.75 - Math.abs(k - 3.5) * 0.05;
    const lean = 0.32;
    taper(g, [[x + lean, top], [x + lean * 0.6, top + 0.6], [x + 0.05, bottom - 0.5], [x - 0.1, bottom]], [0.05, 0.19, 0.02], '#231b17', 0.92);
    taper(g, [[x + lean + 0.17, top + 0.05], [x + lean * 0.6 + 0.17, top + 0.6], [x + 0.22, bottom - 0.5], [x + 0.08, bottom - 0.05]], [0.04, 0.12, 0.02], '#8c4626', 0.9);
  }
  blush(g, 0.4, -1.15, 2.8, 0.45, '#e6cc9e', 0.9, 0.3);
  g.restore();
  foot(-0.15, false);
  // the folded wing, warm grey-brown with pale feather edges
  const wing = P('M -1.15 -4.85 C 0.35 -5.25 2.2 -4.95 3.4 -4.15 C 3.75 -3.85 3.6 -3.45 3.1 -3.42 C 1.8 -3.32 0.35 -3.5 -0.6 -3.88 C -1.2 -4.1 -1.45 -4.6 -1.15 -4.85 Z');
  form(g, wing, [-1.45, -5.25, 3.75, -3.32], { base: '#a6927e', light: '#d3c5b4', lightAt: [0.3, 0.2], shade: '#78685a', shadeFrom: [0.4, 0.3], shadeTo: [0.8, 1.1] });
  g.save();
  g.clip(wing);
  for (const [y, x0, x1] of [[-4.62, -0.6, 2.4], [-4.12, -0.3, 3.0], [-3.65, 0.4, 2.9]]) {
    for (let x = x0; x < x1; x += 0.5) line(g, [[x - 0.24, y - 0.04], [x + 0.02, y + 0.12], [x + 0.26, y - 0.02]], 0.06, '#efe6da', 0.42);
  }
  blush(g, 3.0, -3.7, 0.9, 0.35, '#5e5248', 0.45, 0.18);
  g.restore();
  // the eye on its band, ringed red, and the short red bill
  eye(g, -3.22, -6.02, 0.13, { ring: '#d6493a', ringSize: 1.9 });
  const bill = P('M -3.92 -6.12 C -4.28 -6.12 -4.52 -5.9 -4.55 -5.6 C -4.32 -5.72 -4.12 -5.7 -3.94 -5.62 Z');
  form(g, bill, [-4.55, -6.12, -3.92, -5.6], { base: '#d44c3a', light: '#f27c66', lightAt: [0.4, 0.2], shade: '#9e2e22' });
}

/** A white stork standing tall on red legs: white body and neck in one long curve, black flight feathers, a long straight red bill. */
export function stork(whole, part) {
  const r = rng(76);
  const to = cut(whole, part);
  let g = to('farLeg');
  const WHITE = { base: '#efede8', light: '#ffffff', lightAt: [0.22, 0.2], lightSize: 0.6, shade: '#a6aebd', shadeFrom: [0.35, 0.3], shadeTo: [0.65, 1.1] };
  const leg = (x0, x1, dark) => {
    const c = dark ? '#a83c30' : '#d4493a';
    line(g, [[x0, -6.3], [x0 + 0.1, -3.4]], 0.24, c);
    line(g, [[x0 + 0.1, -3.4], [x1, 0]], 0.22, c);
    blush(g, x0 + 0.1, -3.4, 0.16, 0.16, c, 1, 0.01);
    for (const [dx, dy] of [[-0.9, 0.05], [-0.6, 0.2], [0.35, 0.03]]) line(g, [[x1, 0], [x1 + dx, dy]], 0.1, c);
  };
  leg(1.0, 1.35, true);
  g = to('body');
  // head, neck and body in one outline: over the crown, down the nape into the back, under the belly and up the full foreneck
  const bird = P('M -2.92 -13.72 C -2.75 -14.18 -2.15 -14.35 -1.78 -14.08 C -1.45 -13.82 -1.4 -13.35 -1.5 -12.92 C -1.62 -12.3 -1.5 -11.55 -1.08 -10.98 C -0.62 -10.42 0.2 -10.28 0.95 -10.0 C 2.05 -9.5 3.4 -8.5 4.7 -7.9 C 5.3 -7.62 5.5 -7.22 4.9 -6.95 C 3.6 -6.3 1.6 -6.1 -0.2 -6.5 C -1.9 -6.92 -2.78 -8.1 -2.6 -9.35 C -2.5 -10.05 -2.88 -10.85 -2.98 -11.65 C -3.06 -12.35 -2.86 -12.85 -2.86 -13.12 C -2.9 -13.35 -2.96 -13.5 -2.92 -13.72 Z');
  form(g, bird, [-3.06, -14.35, 5.5, -6.1], WHITE);
  g.save();
  g.clip(bird);
  blush(g, -1.35, -11.6, 0.35, 1.3, '#b7bdc9', 0.5, 0.3);
  blush(g, -2.0, -12.9, 0.5, 0.9, '#ffffff', 0.7, 0.25);
  g.restore();
  // the long loose feathers of the lower foreneck, hanging soft over the breast
  g = to('breast');
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    const [x, y] = [-2.62 + t * 0.1, -11.3 + t * 0.95];
    blush(g, x + 0.3, y + 1.15, 0.35, 0.12, '#aeb5c2', 0.35, 0.08);
    g.save();
    g.translate(x, y);
    g.rotate(Math.PI / 2 - 0.12 + (r() - 0.5) * 0.1);
    const [L, w] = [1.2 + r() * 0.2, 0.6];
    const f = P(`M 0 ${-w / 2} C ${L * 0.5} ${-w * 0.62} ${L * 0.88} ${-w * 0.36} ${L} 0 C ${L * 0.88} ${w * 0.36} ${L * 0.5} ${w * 0.62} 0 ${w / 2} Z`);
    form(g, f, [0, -w * 0.6, L, w * 0.6], { base: '#f2f1ed', light: '#ffffff', lightAt: [0.3, 0.7], shade: '#bcc3cf', shadeFrom: [0.4, 0.5], shadeTo: [1.0, 0.1], shadeAlpha: 0.55 });
    g.restore();
  }
  g = to('body');
  // the black flight feathers along the lower back, reaching past the tail, under a soft white edge of coverts
  const black = P('M 0.0 -8.0 C 1.6 -8.3 3.6 -7.8 5.4 -7.1 C 6.1 -6.8 6.3 -6.4 5.8 -6.25 C 4.0 -6.1 1.8 -6.3 0.5 -6.7 C -0.1 -7.0 -0.3 -7.6 0.0 -8.0 Z');
  form(g, black, [-0.3, -8.3, 6.3, -6.1], { base: '#1f1d1c', light: '#56514c', lightAt: [0.3, 0.15], shade: '#0c0b0a' });
  for (let k = 0; k < 6; k++) line(g, [[0.6 + k * 0.8, -7.9 + k * 0.12], [2.4 + k * 0.7, -6.7 + k * 0.05], [3.2 + k * 0.55, -6.3]], 0.05, '#5d5955', 0.7);
  g.save();
  g.clip(black);
  blush(g, 2.4, -8.15, 3.2, 0.32, '#eeece6', 0.95, 0.12);
  for (let k = 0; k < 6; k++) line(g, [[0.2 + k * 0.85, -7.85 + k * 0.13], [0.6 + k * 0.85, -7.62 + k * 0.13], [1.0 + k * 0.85, -7.72 + k * 0.13]], 0.05, '#b8bec9', 0.8);
  g.restore();
  g = to('leg');
  leg(0.25, -0.1, false);
  g = to('body');
  // the bill, and the dark bare skin round the eye
  const bill = P('M -2.95 -13.6 C -4.4 -13.3 -5.9 -12.85 -7.4 -12.3 C -5.9 -12.65 -4.4 -12.85 -2.95 -13.05 Z');
  form(g, bill, [-7.4, -13.6, -2.95, -12.3], { base: '#d8473a', light: '#f58a6e', lightAt: [0.7, 0.1], lightSize: 0.5, shade: '#9c2a22', shadeFrom: [0.5, 0.2], shadeTo: [0.5, 1] });
  blush(g, -2.55, -13.45, 0.3, 0.25, '#2a2420', 0.8, 0.05);
  eye(g, -2.55, -13.48, 0.15);
}

/** A nightingale singing on a rose bush, the old pairing of the rose and the songbird: plain warm brown, rufous tail, open bill. */
export function nightingale(g) {
  const r = rng(87);
  const STEM = '#5b6b38';
  const leaflet = (x, y, a, s) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(s, s);
    const leaf = P('M 0 0 C 0.25 -0.32 0.75 -0.34 1.1 0 C 0.75 0.34 0.25 0.32 0 0 Z');
    form(g, leaf, [0, -0.34, 1.1, 0.34], { base: '#5a8740', light: '#9ec06e', lightAt: [0.4, 0.2], shade: '#355a2a', shadeFrom: [0.5, 0], shadeTo: [0.5, 1] });
    line(g, [[0.05, 0], [0.95, 0]], 0.03, '#a8c88a', 0.7);
    g.restore();
  };
  const sprig = (x, y, a, s) => {
    line(g, [[x, y], [x + Math.cos(a) * 1.1 * s, y + Math.sin(a) * 1.1 * s]], 0.06, STEM);
    leaflet(x + Math.cos(a) * 1.05 * s, y + Math.sin(a) * 1.05 * s, a, 0.9 * s);
    leaflet(x + Math.cos(a) * 0.55 * s, y + Math.sin(a) * 0.55 * s, a - 0.9, 0.75 * s);
    leaflet(x + Math.cos(a) * 0.55 * s, y + Math.sin(a) * 0.55 * s, a + 0.9, 0.75 * s);
  };
  // the rose bush: its cane from the ground, a side cane the bird perches on, leaves, and a few grass blades at its foot
  for (let i = 0; i < 9; i++) hair(g, 1.0 + r() * 1.3, 0.05, -Math.PI / 2 + (r() - 0.5) * 1.0, 0.4 + r() * 0.4, 0.14, r() < 0.5 ? '#6f9a40' : '#8ab650');
  line(g, [[1.6, 0.05], [1.75, -4.0], [2.6, -8.6]], 0.2, STEM);
  line(g, [[2.0, -6.4], [3.0, -6.6], [3.7, -7.3]], 0.1, STEM);
  sprig(1.7, -2.2, -2.6, 1.0);
  sprig(1.75, -3.3, -0.4, 1.1);
  sprig(2.2, -7.2, -2.9, 0.9);
  line(g, [[1.72, -4.1], [0.0, -4.95], [-2.8, -5.0]], 0.14, STEM);
  for (const [x, y, a] of [[1.66, -1.2, 0], [1.75, -5.4, 3.1], [2.3, -7.6, 0], [-0.6, -4.95, -1.6], [-2.0, -5.0, -1.4]]) {
    g.beginPath();
    g.moveTo(x - 0.06, y);
    g.lineTo(x + Math.cos(a - 0.6) * 0.25, y + Math.sin(a - 0.6) * 0.25);
    g.lineTo(x + 0.06, y);
    g.fillStyle = '#8a5a3a';
    g.fill();
  }
  sprig(-2.0, -5.0, -2.2, 0.8);
  // the nightingale on the side cane, facing left, head lifted in song
  const tail = P('M 0.35 -6.05 C 1.2 -5.75 2.0 -5.1 2.55 -4.45 C 2.45 -4.2 2.15 -4.2 1.9 -4.35 C 1.3 -4.8 0.6 -5.25 0.05 -5.5 Z');
  form(g, tail, [0.05, -6.05, 2.55, -4.2], { base: '#a95a2c', light: '#d6904e', lightAt: [0.3, 0.3], shade: '#733818' });
  const body = P('M -2.15 -6.85 C -2.45 -6.0 -2.05 -5.2 -1.2 -4.95 C -0.4 -4.75 0.4 -5.0 0.8 -5.5 C 1.1 -5.9 0.9 -6.5 0.4 -6.9 C -0.3 -7.4 -1.6 -7.55 -2.15 -6.85 Z');
  form(g, body, [-2.45, -7.5, 1.1, -4.75], { base: '#8c6a4c', light: '#c09a74', lightAt: [0.3, 0.2], shade: '#5a4030' });
  g.save();
  g.clip(body);
  blush(g, -1.3, -5.2, 1.1, 0.6, '#e8dccb', 0.9, 0.25);
  g.restore();
  const wing = P('M -1.2 -6.95 C -0.2 -7.05 0.7 -6.55 1.15 -5.85 C 1.25 -5.55 1.05 -5.35 0.65 -5.45 C -0.2 -5.65 -0.9 -5.95 -1.2 -6.35 Z');
  form(g, wing, [-1.2, -7.05, 1.25, -5.35], { base: '#7c5a3e', light: '#a88262', lightAt: [0.3, 0.2], shade: '#4e3626' });
  for (let k = 0; k < 3; k++) line(g, [[-0.6 + k * 0.5, -6.8 + k * 0.1], [-0.3 + k * 0.5, -6.15], [0.2 + k * 0.45, -5.6]], 0.035, '#c4a282', 0.6);
  for (const x of [-1.15, -0.6]) line(g, [[x, -5.05], [x - 0.05, -4.92]], 0.07, '#9a7064');
  const head = P('M -1.45 -7.5 C -1.45 -8.1 -1.9 -8.35 -2.25 -8.3 C -2.75 -8.25 -3.0 -7.9 -2.95 -7.45 C -2.9 -7.0 -2.55 -6.75 -2.1 -6.8 C -1.7 -6.85 -1.45 -7.1 -1.45 -7.5 Z');
  form(g, head, [-3, -8.35, -1.45, -6.75], { base: '#8e6c4e', light: '#c4a07a', lightAt: [0.35, 0.25], shade: '#5c4232' });
  blush(g, -2.55, -7.0, 0.4, 0.2, '#efe6d6', 0.9, 0.08);
  form(g, P('M -2.82 -7.72 L -3.62 -8.12 L -2.85 -7.5 Z'), [-3.62, -8.12, -2.82, -7.5], { base: '#3c302a', light: '#6e5e54' });
  form(g, P('M -2.85 -7.38 L -3.52 -7.5 L -2.8 -7.2 Z'), [-3.52, -7.5, -2.8, -7.2], { base: '#4a3c34', light: '#7a6a5e' });
  eye(g, -2.22, -7.62, 0.15, { ring: '#efe4cf', ringSize: 1.55 });
  // the rose in bloom above the bird, and a bud, red and full
  const bloom = [2.65, -8.95];
  const petal = (x, y, a, w, h, colour) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const p = P(`M ${-w} 0 C ${-w} ${-h * 1.1} ${w} ${-h * 1.1} ${w} 0 C ${w * 0.6} ${h * 0.35} ${-w * 0.6} ${h * 0.35} ${-w} 0 Z`);
    form(g, p, [-w, -h, w, h * 0.35], { base: colour, light: '#f07080', lightAt: [0.4, 0.2], lightAlpha: 0.6, shade: '#7a1424', shadeFrom: [0.5, 0], shadeTo: [0.5, 1.2], shadeAlpha: 0.7 });
    line(g, [[-w * 0.85, -h * 0.3], [0, -h * 1.02], [w * 0.85, -h * 0.3]], 0.05, '#f38a96', 0.7);
    g.restore();
  };
  for (const [a, k] of [[-0.6, 1], [0.6, 1], [-1.6, 0.9], [1.6, 0.9]]) petal(bloom[0] + Math.sin(a) * 0.5, bloom[1] + 0.1, a * 0.6, 0.55 * k, 0.75 * k, '#a81e30');
  petal(bloom[0], bloom[1] + 0.25, 0, 0.75, 0.7, '#c42a3c');
  petal(bloom[0] - 0.25, bloom[1] - 0.1, -0.35, 0.45, 0.55, '#d43a4a');
  petal(bloom[0] + 0.25, bloom[1] - 0.1, 0.35, 0.45, 0.55, '#c83242');
  line(g, [[bloom[0] - 0.3, bloom[1] - 0.25], [bloom[0], bloom[1] - 0.45], [bloom[0] + 0.25, bloom[1] - 0.2]], 0.05, '#7a1424', 0.8);
  line(g, [[bloom[0] - 0.1, bloom[1] - 0.1], [bloom[0] + 0.1, bloom[1] - 0.3], [bloom[0] + 0.05, bloom[1]]], 0.04, '#7a1424', 0.7);
  for (const a of [-0.5, 0.4]) leaflet(bloom[0] + Math.sin(a) * 0.4, bloom[1] + 0.5, Math.PI / 2 + a * 2.4, 0.55);
  const bud = P('M 3.75 -7.35 C 3.45 -7.6 3.5 -8.15 3.85 -8.45 C 4.15 -8.1 4.15 -7.6 3.75 -7.35 Z');
  form(g, bud, [3.45, -8.45, 4.15, -7.35], { base: '#b8243a', light: '#e85a6a', shade: '#7a1424' });
  for (const a of [-0.7, 0.7]) line(g, [[3.75, -7.35], [3.75 + Math.sin(a) * 0.35, -7.75]], 0.06, '#4e7a36');
}

/**
 * One butterfly in flight, seen three-quarters from above: its far wings narrowed by the turn of its body, its near wings
 * spread full. The blue is a watercolour wash that pools deeper at the rims; the orange one is veined and bordered in black.
 */
export function butterfly(g, x, y, k, a, kind, [far, near], farSide = -1) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(k, k);
  const fore = P('M 0 -0.05 C 0.35 -0.8 1.25 -1.95 2.35 -2.45 C 2.78 -2.62 3.08 -2.42 3.02 -2.02 C 2.92 -1.35 2.6 -0.6 2.05 -0.15 C 1.45 0.25 0.6 0.2 0 0.06 Z');
  const hind = P('M 0 0.06 C 0.55 0.0 1.45 0.25 1.95 0.85 C 2.28 1.25 2.12 1.75 1.78 1.95 C 1.45 2.16 1.0 2.08 0.72 1.78 C 0.36 1.32 0.1 0.72 0 0.25 Z');
  const VEINS = { fore: [[2.55, -2.25], [2.9, -1.75], [2.8, -1.1], [2.45, -0.55], [1.9, -0.05]], hind: [[1.9, 0.95], [1.85, 1.65], [1.25, 1.98], [0.65, 1.55]] };
  const wing = (path, box, which, dim) => {
    if (kind === 'blue') {
      form(g, path, box, { base: '#d7ebf9', light: '#ffffff', lightAt: [0.3, 0.5], lightSize: 0.45, lightAlpha: 0.9 });
      g.save();
      g.clip(path);
      g.filter = `blur(${0.28 * px(g)}px)`;
      g.strokeStyle = rgba('#5d9cd8', 0.85);
      g.lineWidth = 0.75;
      g.stroke(path);
      g.filter = 'none';
      blush(g, 0.15, which === 'fore' ? -0.25 : 0.4, 0.55, 0.55, '#7fb6e6', 0.55, 0.25);
      for (const [tx, ty] of VEINS[which]) line(g, [[0.05, 0.02], [tx * 0.5, ty * 0.5 + 0.06], [tx, ty]], 0.03, '#4e8bcb', 0.5);
      const dots = which === 'fore'
        ? [[2.55, -2.05, 0.07], [2.72, -1.62, 0.07], [2.7, -1.18, 0.07], [2.5, -0.76, 0.065], [2.18, -0.4, 0.06], [2.0, -1.85, 0.05], [2.15, -1.42, 0.05], [2.1, -0.98, 0.05], [1.3, -1.0, 0.09], [1.55, -0.55, 0.07]]
        : [[1.9, 1.25, 0.065], [1.72, 1.62, 0.065], [1.38, 1.86, 0.06], [1.02, 1.72, 0.055], [1.5, 1.05, 0.045], [1.28, 1.4, 0.045]];
      for (const [dx, dy, dr] of dots) blush(g, dx, dy, dr, dr, '#3a74ba', 0.85, 0.015);
      for (const [dx, dy] of which === 'fore' ? [[2.82, -1.9], [2.85, -1.4], [2.7, -0.95]] : [[1.98, 1.45], [1.6, 1.9]]) blush(g, dx, dy, 0.045, 0.045, '#ffffff', 0.9, 0.01);
      g.restore();
      g.save();
      g.filter = `blur(${0.02 * px(g)}px)`;
      g.lineWidth = 0.05;
      g.strokeStyle = rgba('#3b72b2', 0.8);
      g.stroke(path);
      g.restore();
    } else {
      form(g, path, box, { base: '#e7842c', light: '#ffc874', lightAt: [0.3, 0.45], lightSize: 0.6, shade: '#b2521a', shadeFrom: [0.3, 0.5], shadeTo: [1, 0.5], shadeAlpha: 0.45 });
      g.save();
      g.clip(path);
      for (const [tx, ty] of VEINS[which]) taper(g, [[0.05, 0.02], [tx * 0.35, ty * 0.35 + 0.08], [tx * 0.7, ty * 0.7 + 0.04], [tx, ty]], [0.09, 0.06, 0.09], '#1d1410');
      if (which === 'fore') taper(g, [[0.0, -0.05], [0.6, -1.0], [1.5, -2.05], [2.6, -2.5]], [0.1, 0.12, 0.16], '#1d1410');
      g.lineWidth = 0.46;
      g.strokeStyle = '#1d1410';
      g.stroke(path);
      if (which === 'fore') blush(g, 2.62, -2.0, 0.48, 0.34, '#1d1410', 1, 0.06);
      g.restore();
      const dots = which === 'fore'
        ? [[2.62, -2.22], [2.82, -1.88], [2.86, -1.48], [2.76, -1.08], [2.56, -0.7], [2.25, -0.36], [2.36, -2.1], [2.58, -1.7]]
        : [[1.94, 1.0], [1.96, 1.38], [1.82, 1.72], [1.52, 1.94], [1.14, 1.92], [0.84, 1.72]];
      for (const [dx, dy] of dots) blush(g, dx * 0.97, dy * 0.97, 0.045, 0.045, '#fff6e8', 1, 0.006);
      if (which === 'fore') for (const [dx, dy, dr] of [[2.2, -1.82, 0.08], [2.36, -1.5, 0.07], [2.0, -1.58, 0.06]]) blush(g, dx, dy, dr, dr * 0.75, '#ffdca8', 0.95, 0.008);
    }
    if (dim) {
      g.save();
      g.clip(path);
      g.fillStyle = 'rgba(40, 50, 70, 0.18)';
      g.fillRect(-1, -3, 5, 6);
      g.restore();
    }
  };
  const pair = (side, spread, dim) => {
    g.save();
    g.scale(side * spread, 1);
    wing(hind, [0, 0, 2.28, 2.16], 'hind', dim);
    wing(fore, [0, -2.62, 3.08, 0.25], 'fore', dim);
    g.restore();
  };
  pair(farSide, far, true);
  const dark = kind === 'blue' ? '#4a5a6e' : '#241a14';
  form(g, P('M 0 -0.2 C 0.11 -0.05 0.12 0.8 0.05 1.4 C 0.03 1.5 -0.03 1.5 -0.05 1.4 C -0.12 0.8 -0.11 -0.05 0 -0.2 Z'), [-0.12, -0.2, 0.12, 1.5], { base: dark, light: kind === 'blue' ? '#9ab0c8' : '#6a5444', lightAt: [0.3, 0.2] });
  blush(g, 0, -0.18, 0.16, 0.24, dark, 1, 0.03);
  blush(g, 0, -0.55, 0.12, 0.11, dark, 1, 0.01);
  for (const s of [-1, 1]) {
    line(g, [[0, -0.62], [s * 0.28, -1.35], [s * 0.55, -1.95]], 0.03, dark);
    blush(g, s * 0.55, -1.97, 0.055, 0.07, dark, 1, 0.005);
  }
  pair(-farSide, near, false);
  g.restore();
}

/** A few butterflies dancing above the square: an orange one veined in black and two small watercolour blues. */
export function butterflies(g) {
  butterfly(g, 2.5, -8.6, 0.66, 0.45, 'blue', [0.4, 0.85], -1);
  butterfly(g, -1.3, -6.0, 1.0, -0.3, 'monarch', [0.5, 0.95], 1);
  butterfly(g, 1.9, -3.5, 0.56, -0.2, 'blue', [0.55, 0.9], 1);
}

/** Every visitor’s picture, by the name the apps know it by. */
export const VISITOR_PICTURES = { butterflies, hedgehog, hoopoe, tortoise, cat, partridge, stork, nightingale };
