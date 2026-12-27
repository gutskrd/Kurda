// What the postcards' landscapes are painted with: sky and cloud, mountains, rolling land, water, snow and trees, all in
// soft gouache lit from the upper left, far things paler and bluer.
import { cloud, grow } from './clouds.js';
import { rng, noise2, soft } from './painter.js';
import { form, mix, outline, rgba, taper } from './visitors.js';

/** A card in drawing units, and how many pixels each becomes. */
export const CARD = { w: 180, h: 120, scale: 5.5 };
export const { w: W, h: H } = CARD;

export const px = (g) => Math.hypot(g.getTransform().a, g.getTransform().b);

/** A dab of the brush: a small soft-ended stroke turned by `a`. */
export function dab(g, x, y, len, w, a, colour, alpha = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalAlpha = alpha;
  g.fillStyle = colour;
  g.beginPath();
  g.ellipse(0, 0, len / 2, w / 2, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** The sky from top to bottom, with broad brushmarks lying along it. */
export function sky(g, stops, seed) {
  const grad = g.createLinearGradient(0, 0, 0, H);
  stops.forEach(([at, colour]) => grad.addColorStop(at, colour));
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  const r = rng(seed);
  g.save();
  g.filter = `blur(${2.2 * px(g)}px)`;
  for (let i = 0; i < 46; i++) dab(g, r() * W, r() * H * 0.8, 26 + r() * 34, 2 + r() * 4, (r() - 0.5) * 0.12, r() < 0.55 ? '#ffffff' : '#1c3a5c', 0.07);
  g.restore();
}

/** Cumulus in the colours of a card's sky, from its great masses: [x, y, radius] each, its foot melting away at `foot`. */
export function cumulus(g, masses, seed, foot, o = {}) {
  cloud(g, grow(masses, seed, { depth: 2, least: 2 }), seed, { scale: Math.round(px(g) * 100) / 100, width: W, height: H, base: foot, melt: o.melt ?? 5, warp: 0.8, soft: 0.22, ramp: o.ramp, alpha: o.alpha ?? 1 });
}

/** The height of a mountain's edge at x: broad masses with sharp shoulders on them. */
export function profile(seed, o) {
  const n = noise2(seed);
  return (x) => {
    const u = x / (o.wide ?? 46);
    const ridge = (k, s) => 1 - Math.abs(n(u * k + s, s * 1.7) * 2 - 1);
    const peak = o.peak ? Math.max(0, 1 - Math.abs(x - o.peak[0]) / o.peak[1]) ** (o.peak[3] ?? 1) * o.peak[2] : 0;
    return o.y - (ridge(1, 3) * 0.62 + ridge(2.3, 9) * 0.26 + ridge(6, 17) * 0.1 + ridge(15, 5) * 0.035) * o.high - peak;
  };
}

/**
 * A mountain painted plane by plane: each dab takes the light or the shade of the slope above it, the slopes running
 * down slantwise as gullies do. `snow` is how far below the edge snow lies.
 */
export function mountains(g, seed, o) {
  const top = profile(seed, o);
  const r = rng(seed + 5);
  const n = noise2(seed + 9);
  g.save();
  g.beginPath();
  g.moveTo(-2, H + 2);
  for (let x = -2; x <= W + 2; x += 0.6) g.lineTo(x, top(x));
  g.lineTo(W + 2, H + 2);
  g.closePath();
  g.fillStyle = o.base;
  g.fill();
  g.clip();
  const bottom = o.to ?? H;
  const step = o.step ?? 1.5;
  for (let y = 0; y < bottom; y += step) {
    for (let x = -3; x < W + 3; x += step * 1.15) {
      const [bx, by] = [x + (r() - 0.5) * step * 1.4, y + (r() - 0.5) * step * 1.4];
      const edge = top(bx);
      if (by < edge - 0.4) continue;
      const deep = by - edge;
      const at = bx - deep * 0.34 + (n(bx / 9, by / 9) - 0.5) * 7;
      const slope = (top(at + 1.6) - top(at - 1.6)) / 3.2;
      const lit = Math.max(0, Math.min(1, 0.5 - slope * 0.62 + (n(bx / 3.2 + 40, by / 5) - 0.5) * 0.5));
      const white = o.snow !== undefined && deep + (n(bx / 5 + 9, by / 6 + 3) - 0.5) * 16 + slope * 6 < o.snow;
      const colour = white ? mix(o.snowShade ?? '#8fa9cc', o.snowLight ?? '#fbfdff', lit) : mix(o.shade, o.light, lit);
      dab(g, bx, by, step * 2.7, step * 1.15, 1.05 + (n(bx / 7, by / 7 + 60) - 0.5) * 1.1, colour, 0.8);
    }
  }
  if (o.haze) {
    const [from, to] = [o.hazeFrom ?? o.y - o.high * 0.3, bottom];
    const grad = g.createLinearGradient(0, from, 0, to);
    grad.addColorStop(0, rgba(o.haze, 0));
    grad.addColorStop(1, rgba(o.haze, o.hazeAlpha ?? 0.85));
    g.fillStyle = grad;
    g.fillRect(0, from, W, to - from + 4);
  }
  g.restore();
  return top;
}

/** Rolling land under an edge drawn through the given heights, with its light, its shade and brushed grass. */
export function land(g, seed, heights, o) {
  const pts = heights.map((y, i) => [(i / (heights.length - 1)) * (W + 12) - 6, y]);
  const { path } = outline([...pts, [W + 14, H + 14], [-14, H + 14]]);
  const lo = Math.min(...heights);
  form(g, path, [0, lo, W, H], { base: o.base, light: o.light, lightAt: o.lightAt ?? [0.28, 0.05], lightSize: o.lightSize ?? 0.62, lightAlpha: 0.9, shade: o.shade, shadeFrom: [0.3, 0.1], shadeTo: [0.75, 1], shadeAlpha: 0.75 });
  const r = rng(seed);
  const n = noise2(seed + 3);
  g.save();
  g.clip(path);
  const count = o.strokes ?? 900;
  for (let i = 0; i < count; i++) {
    const [x, y] = [r() * W, lo + r() * (H - lo)];
    const near = (y - lo) / (H - lo);
    const colour = n(x / 13, y / 8) + (r() - 0.5) * 0.5 > 0.5 ? o.light : o.shade;
    dab(g, x, y, (o.flat ? 3.4 : 1.3) * (0.6 + near * 1.5), (o.flat ? 0.7 : 0.42) * (0.6 + near), o.flat ? (r() - 0.5) * 0.2 : -Math.PI / 2 + (r() - 0.5) * 0.7, colour, 0.3 + r() * 0.25);
  }
  g.restore();
  return path;
}

/** Snow falling: small soft flakes, larger toward the front. */
export function snowfall(g, seed, count) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const k = r();
    soft(g, r() * W, r() * H, 0.25 + k * k * 0.6, 0.25 + k * k * 0.6, '#ffffff', 0.55 + r() * 0.4, 0.08 + k * 0.1);
  }
}

export const stars = (g, seed, count, to) => {
  const r = rng(seed);
  for (let i = 0; i < count; i++) soft(g, r() * W, r() ** 1.3 * to, 0.16 + r() * 0.16, 0.16 + r() * 0.16, '#f4f1e2', 0.35 + r() * 0.5, 0.05);
};


/** Paints with a drawing made about its own foot, set down at (x, y) and scaled by k. */
export function stand(g, draw, x, y, k, flip = false) {
  g.save();
  g.translate(x, y);
  g.scale(flip ? -k : k, k);
  draw(g);
  g.restore();
}

/** Water from the far bank to the near one, inside a path: the sky lying in it, darker toward the front, with light on its ripples. */
export function water(g, path, [x0, y0, x1, y1], seed, o = {}) {
  form(g, path, [x0, y0, x1, y1], { base: o.base ?? '#5fa3b8', light: o.light ?? '#cfe6e6', lightAt: o.lightAt ?? [0.4, 0.05], lightSize: 0.6, shade: o.shade ?? '#2f6a86', shadeFrom: o.shadeFrom ?? [0.4, 0.2], shadeTo: o.shadeTo ?? [0.6, 1], shadeAlpha: 0.9 });
  const r = rng(seed);
  g.save();
  g.clip(path);
  for (let i = 0; i < (o.ripples ?? 260); i++) {
    const t = r();
    const [x, y] = [x0 + r() * (x1 - x0), y0 + t * (y1 - y0)];
    dab(g, x, y, (2.4 + r() * 7) * (0.35 + t), 0.34 + t * 0.5, (r() - 0.5) * 0.08, r() < 0.45 ? '#ffffff' : (o.deep ?? '#2b6580'), 0.16 + r() * 0.22);
  }
  g.restore();
}

/** A wall of field stones laid in rough courses, lit from the left, filling a path. */
export function stones(g, path, [x0, y0, x1, y1], seed, o = {}) {
  const r = rng(seed);
  const [a, b, dark] = o.colours ?? ['#a8977a', '#83735c', '#4e4438'];
  g.save();
  g.clip(path);
  g.fillStyle = dark;
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
  const row = o.row ?? 4;
  for (let y = y0, k = 0; y < y1 + row; y += row * (0.86 + r() * 0.2), k++) {
    for (let x = x0 - r() * row * 1.6; x < x1 + row; ) {
      const w = row * (1.1 + r() * 1.3);
      const h = row * (0.8 + r() * 0.16);
      const p = outline([[x + w * 0.06, y + h * 0.3], [x + w * 0.3, y + h * 0.04], [x + w * 0.8, y + h * 0.06], [x + w * 0.96, y + h * 0.4], [x + w * 0.88, y + h * 0.9], [x + w * 0.4, y + h * 0.98], [x + w * 0.08, y + h * 0.8]]);
      const base = mix(a, b, r());
      g.fillStyle = base;
      g.fill(p.path);
      g.save();
      g.clip(p.path);
      dab(g, x + w * 0.38, y + h * 0.28, w * 0.8, h * 0.5, -0.1, '#fff4dc', 0.2 + r() * 0.16);
      dab(g, x + w * 0.65, y + h * 0.92, w, h * 0.4, 0, dark, 0.34);
      g.restore();
      x += w * 1.0;
    }
  }
  if (o.shade) {
    const grad = g.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, rgba(o.shade, 0));
    grad.addColorStop(1, rgba(o.shade, o.shadeAlpha ?? 0.6));
    g.fillStyle = grad;
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  g.restore();
}

/** Snow lying along the top of something from (x0, y0) to (x1, y1), `deep` thick, rounded over the edge. */
export function snowCap(g, x0, y0, x1, y1, deep, seed) {
  const r = rng(seed);
  const n = Math.max(4, Math.round((x1 - x0) / 9));
  const top = Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n - deep * (i === 0 || i === n ? 0.35 : 0.85 + r() * 0.3)]);
  const low = Array.from({ length: n + 1 }, (_, i) => [x1 - ((x1 - x0) * i) / n, y1 - ((y1 - y0) * i) / n + deep * (0.05 + r() * 0.32)]);
  const cap = outline([...top, ...low]);
  form(g, cap.path, [x0, Math.min(y0, y1) - deep, x1, Math.max(y0, y1) + deep * 0.4], { base: '#e3ecf7', light: '#ffffff', lightAt: [0.3, 0.1], lightSize: 0.7, shade: '#8fa8ca', shadeFrom: [0.5, 0.2], shadeTo: [0.55, 1.1], shadeAlpha: 0.95 });
}

/** A bare broad tree in winter or a leafy one, its boughs forking from (x, y) up to height h. `leaf` paints at each twig's end. */
export function boughs(g, x, y, h, seed, colour, leaf) {
  const r = rng(seed);
  const ends = [];
  const grow = (px0, py0, a, len, w, left) => {
    const [x1, y1] = [px0 + Math.cos(a) * len, py0 + Math.sin(a) * len];
    const bend = (r() - 0.5) * len * 0.35;
    const mid = [px0 + Math.cos(a) * len * 0.5 - Math.sin(a) * bend, py0 + Math.sin(a) * len * 0.5 + Math.cos(a) * bend];
    taper(g, [[px0, py0], mid, mid, [x1, y1]], [w, w * 0.82, w * 0.62], colour);
    if (left === 0) return ends.push([x1, y1]);
    const forks = left > 2 ? 2 : 2 + (r() < 0.5 ? 1 : 0);
    for (let i = 0; i < forks; i++) grow(x1, y1, a + (i - (forks - 1) / 2) * (0.62 + r() * 0.3) + (r() - 0.5) * 0.22, len * (0.68 + r() * 0.14), w * 0.62, left - 1);
  };
  grow(x, y, -Math.PI / 2 + (r() - 0.5) * 0.12, h * 0.33, h * 0.075, 5);
  if (leaf) for (const [ex, ey] of ends) leaf(ex, ey, r);
  return ends;
}
