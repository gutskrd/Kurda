// A small gouache painter on a 2D canvas: wobbly hand-drawn shapes, soft rims, mottled fills, highlight squiggles and grain.

/** The canvas's pixels per drawing unit, so feathering keeps its size when the drawing is scaled. */
export const env = { scale: 1 };

export function rng(seed) {
  let s = (seed >>> 0) % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Smooth value noise in 2D, the same for the same seed. */
export function noise2(seed) {
  const r = rng(seed);
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    perm[i] = i;
    vals[i] = r();
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const at = (x, y) => vals[perm[(x & 255) + perm[y & 255]]];
  const fade = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = fade(x - xi);
    const fy = fade(y - yi);
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * fx;
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * fx;
    return a + (b - a) * fy;
  };
}

/** Points round an ellipse whose edge wanders like a hand-drawn line: slow drift plus a little tremble. */
export function wobblyEllipse(cx, cy, rx, ry, seed, amp = 0.05, count = 64, rot = 0) {
  const n = noise2(seed);
  const pts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const k = 1 + (n(Math.cos(a) * 1.6 + 5, Math.sin(a) * 1.6 + 5) - 0.5) * 2 * amp + (n(Math.cos(a) * 6 + 9, Math.sin(a) * 6 + 9) - 0.5) * amp * 0.35;
    const x = Math.cos(a) * rx * k;
    const y = Math.sin(a) * ry * k;
    pts.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
  }
  return pts;
}

/** Points round a rounded rectangle, the sides bowing a little the way a hand draws them. */
export function wobblyRect(x, y, w, h, r, seed, amp = 1.2) {
  const n = noise2(seed);
  const pts = [];
  const per = 2.2;
  const corner = (cx, cy, a0) => {
    for (let i = 0; i <= 6; i++) {
      const a = a0 + (i / 6) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  const side = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(2, Math.round(len / per));
    for (let i = 1; i < steps; i++) pts.push([x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps]);
  };
  corner(x + w - r, y + r, -Math.PI / 2);
  side(x + w, y + r, x + w, y + h - r);
  corner(x + w - r, y + h - r, 0);
  side(x + w - r, y + h, x + r, y + h);
  corner(x + r, y + h - r, Math.PI / 2);
  side(x, y + h - r, x, y + r);
  corner(x + r, y + r, Math.PI);
  side(x + r, y, x + w - r, y);
  // push each point out or in along the way from the centre, by slow noise
  const cx = x + w / 2;
  const cy = y + h / 2;
  return pts.map(([px, py], i) => {
    const d = (n(i * 0.09 + seed * 0.01, 3.3) - 0.5) * 2 * amp + (n(i * 0.5, 7.7) - 0.5) * amp * 0.4;
    const dx = px - cx;
    const dy = py - cy;
    const l = Math.hypot(dx, dy) || 1;
    return [px + (dx / l) * d, py + (dy / l) * d];
  });
}

/** More points along each edge of a polygon, so the smoothing in trace keeps its corners nearly sharp. */
export function dense(pts, per = 6) {
  const out = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    for (let k = 0; k < per; k++) out.push([p[0] + ((q[0] - p[0]) * k) / per, p[1] + ((q[1] - p[1]) * k) / per]);
  });
  return out;
}

/** A smooth closed path through points, by the midpoints. */
export function trace(ctx, pts) {
  ctx.beginPath();
  const m = pts.length;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts[m - 1], pts[0]);
  ctx.moveTo(start[0], start[1]);
  for (let i = 0; i < m; i++) {
    const p = pts[i];
    const q = mid(p, pts[(i + 1) % m]);
    ctx.quadraticCurveTo(p[0], p[1], q[0], q[1]);
  }
  ctx.closePath();
}

/** Points along the smooth line trace() draws through pts, close enough together that tracing them again draws the same line. */
export function along(pts, per = 4) {
  const m = pts.length;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const out = [];
  for (let i = 0; i < m; i++) {
    const a = mid(pts[(i + m - 1) % m], pts[i]);
    const p = pts[i];
    const b = mid(p, pts[(i + 1) % m]);
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const u = 1 - t;
      out.push([u * u * a[0] + 2 * u * t * p[0] + t * t * b[0], u * u * a[1] + 2 * u * t * p[1] + t * t * b[1]]);
    }
  }
  return out;
}

/**
 * A raised bed: the two faces toward the viewer hang straight down from the top's own outline, so their ends meet its rounded
 * corners exactly, then the top goes over them.
 */
export function raisedBed(ctx, top, lift, o) {
  const c = along(top, 4);
  const m = c.length;
  let iL = 0;
  let iR = 0;
  let iB = 0;
  c.forEach(([x, y], i) => {
    if (x < c[iL][0]) iL = i;
    if (x > c[iR][0]) iR = i;
    if (y > c[iB][1]) iB = i;
  });
  const chain = (from, to) => {
    const pts = [];
    for (let i = from; ; i = (i + 1) % m) {
      pts.push(c[i]);
      if (i === to) break;
    }
    return pts;
  };
  const face = (pts) => [...pts, ...pts.map(([x, y]) => [x, y + lift]).reverse()];
  gouache(ctx, face(chain(iR, iB)), o.right);
  gouache(ctx, face(chain(iB, iL)), o.left);
  gouache(ctx, top, o.top);
}

/**
 * Fills a shape the way gouache sits: a base colour, a soft light bloom toward the upper left, and a darker rim
 * feathered inward, the paint thicker at the edge.
 */
export function gouache(ctx, pts, o) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const w = x1 - x0;
  const h = y1 - y0;
  ctx.save();
  trace(ctx, pts);
  ctx.fillStyle = o.base;
  ctx.fill();
  ctx.clip();
  if (o.light) {
    const lx = x0 + w * (o.lightAt?.[0] ?? 0.38);
    const ly = y0 + h * (o.lightAt?.[1] ?? 0.32);
    const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, Math.max(w, h) * (o.lightSize ?? 0.55));
    g.addColorStop(0, o.light);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = o.lightAlpha ?? 0.85;
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, w, h);
    ctx.globalAlpha = 1;
  }
  if (o.shade) {
    // the side away from the light, darker
    const g = ctx.createLinearGradient(x0 + w * 0.25, y0 + h * 0.2, x0 + w * 0.85, y0 + h);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, o.shade);
    ctx.globalAlpha = o.shadeAlpha ?? 0.6;
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, w, h);
    ctx.globalAlpha = 1;
  }
  if (o.rim) {
    ctx.filter = `blur(${(o.rimSoft ?? 2) * env.scale}px)`;
    trace(ctx, pts);
    ctx.strokeStyle = o.rim;
    ctx.lineWidth = o.rimWidth ?? 4;
    ctx.globalAlpha = o.rimAlpha ?? 0.8;
    ctx.stroke();
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
  }
  if (o.mottle) {
    // brush mottling: soft blotches a shade lighter and darker
    const r = rng(o.seed ?? 1);
    const count = Math.round((w * h) / (o.mottleSize ?? 40) ** 2) * 3 + 4;
    ctx.filter = `blur(${(o.mottleSize ?? 40) * 0.35 * env.scale}px)`;
    for (let i = 0; i < count; i++) {
      ctx.globalAlpha = 0.12 + r() * 0.12;
      ctx.fillStyle = r() < 0.5 ? o.mottle[0] : o.mottle[1];
      ctx.beginPath();
      ctx.ellipse(x0 + r() * w, y0 + r() * h, (o.mottleSize ?? 40) * (0.4 + r() * 0.6), (o.mottleSize ?? 40) * (0.3 + r() * 0.4), r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** A hand stroke: a line through points with round ends, its width swelling and thinning a little along the way. */
export function stroke(ctx, pts, colour, width, alpha = 1) {
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = alpha;
  for (let i = 1; i < pts.length; i++) {
    const t = i / pts.length;
    ctx.lineWidth = width * (0.75 + Math.sin(t * Math.PI) * 0.35);
    ctx.beginPath();
    const a = pts[i - 1];
    const b = pts[i];
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }
  ctx.restore();
}

/** Points along a quadratic curve, for strokes. */
export function curve(x0, y0, cx, cy, x1, y1, steps = 10) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    pts.push([u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]);
  }
  return pts;
}

/** A soft blob of colour with a feathered edge, for glows, shadows and the light on a hill. */
export function soft(ctx, cx, cy, rx, ry, colour, alpha, blur) {
  ctx.save();
  ctx.filter = `blur(${blur * env.scale}px)`;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * The grain over a finished picture: fine specks lighter and darker at every pixel, larger soft mottling under them,
 * as pastel and gouache leave on paper.
 */
export function grain(ctx, w, h, seed, amount = 18, mottle = 7) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const r = rng(seed);
  const n = noise2(seed + 1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] === 0) continue;
      const speck = (r() - 0.5) * amount + (r() < 0.04 ? (r() - 0.5) * amount * 2.2 : 0);
      const m = (n(x / 9, y / 9) - 0.5) * mottle + (n(x / 34 + 50, y / 34) - 0.5) * mottle;
      const v = speck + m;
      d[i] = Math.max(0, Math.min(255, d[i] + v));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + v));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + v * 0.9));
    }
  }
  ctx.putImageData(img, 0, 0);
}
