// The garden's clouds, painted: towering cumulus heaped in tiers, each tier lit as one great form from the low sun on
// the left and shaded a clear sky-blue on its far side, its billows boiling along the outline and melting into haze.
import { rng, noise2 } from './painter.js';

const unit = (v) => {
  const n = Math.hypot(...v);
  return v.map((k) => k / n);
};

/** Where the sun stands for the clouds: low on the left and a little above, so each billow is lit from the side. */
export const SUN = unit([-0.78, -0.5, 0.32]);

/** Cumulus in sunlight over a cyan sky: shade that takes the sky's blue, a pale body and white light. */
export const RAMP = [
  [-1, [122, 168, 202]],
  [-0.5, [140, 182, 210]],
  [-0.15, [164, 198, 219]],
  [0.15, [192, 214, 228]],
  [0.4, [218, 229, 236]],
  [0.65, [237, 240, 241]],
  [1, [250, 250, 248]],
];

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function shade(stops, v) {
  if (v <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [p, cp] = stops[i - 1];
      const [q, cq] = stops[i];
      const t = (v - p) / (q - p);
      return cp.map((k, j) => k + (cq[j] - k) * t);
    }
  }
  return stops[stops.length - 1][1];
}

const rgb = (hex) => hex.match(/\w\w/g).map((h) => parseInt(h, 16));

/** A box blur of a field, run twice each way, which is near enough a Gaussian for soft shade. */
function blurred(src, w, h, radius) {
  const a = Float32Array.from(src);
  const b = new Float32Array(w * h);
  const pass = (from, to, len, count, stride, step) => {
    for (let k = 0; k < count; k++) {
      const base = k * stride;
      let sum = 0;
      const at = (i) => from[base + Math.min(len - 1, Math.max(0, i)) * step];
      for (let i = -radius; i <= radius; i++) sum += at(i);
      for (let i = 0; i < len; i++) {
        to[base + i * step] = sum / (radius * 2 + 1);
        sum += at(i + radius + 1) - at(i - radius);
      }
    }
  };
  for (let n = 0; n < 2; n++) {
    pass(a, b, w, h, w, 1);
    pass(b, a, h, w, 1, w);
  }
  return a;
}

/** The normal of an ellipsoid seen face on, carried on past its rim so the billows on its edge keep facing outward. */
function rounded(x, y, cx, cy, ax, ay) {
  let ux = (x - cx) / ax;
  let uy = (y - cy) / ay;
  const reach = Math.hypot(ux, uy);
  if (reach > 0.97) {
    ux *= 0.97 / reach;
    uy *= 0.97 / reach;
  }
  return [ux, uy, Math.sqrt(1 - ux * ux - uy * uy)];
}

/** The rounded maximum of two heights, so two forms meet in a soft fold rather than a cut. */
function meld(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + (h * h * k) / 4;
}

/**
 * Paints one cloud from billows grown by grow(). Each tier is one body: its great masses melt into each other and its
 * billows melt lightly into that body, while a nearer tier stands in front of a farther one with a clean edge. The
 * light follows the tier as a whole more than any billow, so a tier reads as one lit side and one shaded side, and
 * where the surface sinks below what is round it, the hollow takes the shade. The base can melt into the haze.
 */
export function cloud(ctx, lobes, seed, o = {}) {
  const S = o.scale;
  const W = o.width;
  const H = o.height;
  const [lx, ly, lz] = o.sun ?? SUN;
  const sway = o.warp ?? 1.6;
  const pad = 3 + sway;
  // painted a little past the scene's edges, so the final softening has cloud to draw on there and the edge stays whole
  const m = 8;
  const x0 = Math.max(-m, Math.floor((Math.min(...lobes.map(([x, , q]) => x - q)) - pad) * S));
  const x1 = Math.min(W * S + m, Math.ceil((Math.max(...lobes.map(([x, , q]) => x + q)) + pad) * S));
  const y0 = Math.max(-m, Math.floor((Math.min(...lobes.map(([, y, q]) => y - q)) - pad) * S));
  const y1 = Math.min(H * S + m, Math.ceil((Math.max(...lobes.map(([, y, q]) => y + q)) + pad) * S));
  if (x1 <= x0 || y1 <= y0) return;
  const bw = x1 - x0;
  const bh = y1 - y0;
  // vapour is never a perfect ball, so every outline is pushed about a little by a slow noise
  const wx = new Float32Array(bw * bh);
  const wy = new Float32Array(bw * bh);
  const n1 = noise2(seed + 3);
  const n2 = noise2(seed + 5);
  for (let Y = y0; Y < y1; Y++) {
    for (let X = x0; X < x1; X++) {
      const x = (X + 0.5) / S;
      const y = (Y + 0.5) / S;
      const j = (Y - y0) * bw + (X - x0);
      wx[j] = (n1(x / 7, y / 7) - 0.5 + (n2(x / 2.6, y / 2.6) - 0.5) * 0.5) * sway * 2;
      wy[j] = (n2(x / 7 + 9, y / 7) - 0.5 + (n1(x / 2.6, y / 2.6 + 9) - 0.5) * 0.5) * sway * 2;
    }
  }
  const depth = new Float32Array(bw * bh).fill(-1e6);
  const owner = new Int32Array(bw * bh).fill(-1);
  const inside = new Float32Array(bw * bh);
  const kMass = o.melds ?? 22;
  const kBillow = o.meld ?? 2.4;
  for (const tier of new Set(lobes.map((l) => l[5] ?? 0))) {
    const body = new Float32Array(bw * bh);
    const first = new Int32Array(bw * bh).fill(-1);
    lobes.forEach((lobe, k) => {
      const [cx, cy, rad, cz = 0, root = k, group = 0] = lobe;
      if (group !== tier) return;
      const fold = root === k ? kMass : kBillow;
      const X0 = Math.max(x0, Math.floor((cx - rad - sway * 1.5) * S));
      const X1 = Math.min(x1, Math.ceil((cx + rad + sway * 1.5) * S));
      const Y0 = Math.max(y0, Math.floor((cy - rad - sway * 1.5) * S));
      const Y1 = Math.min(y1, Math.ceil((cy + rad + sway * 1.5) * S));
      for (let Y = Y0; Y < Y1; Y++) {
        for (let X = X0; X < X1; X++) {
          const j = (Y - y0) * bw + (X - x0);
          const dx = (X + 0.5) / S + wx[j] - cx;
          const dy = (Y + 0.5) / S + wy[j] - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 >= rad * rad) continue;
          const z = cz + Math.sqrt(rad * rad - d2);
          body[j] = first[j] < 0 ? z : meld(body[j], z, fold);
          if (first[j] < 0) first[j] = k;
          const e = rad - Math.sqrt(d2);
          if (e > inside[j]) inside[j] = e;
        }
      }
    });
    for (let j = 0; j < depth.length; j++) {
      if (first[j] >= 0 && body[j] > depth[j]) {
        depth[j] = body[j];
        owner[j] = first[j];
      }
    }
  }
  let low = Infinity;
  for (let j = 0; j < depth.length; j++) if (owner[j] >= 0 && depth[j] < low) low = depth[j];
  const filled = depth.map((z, j) => (owner[j] >= 0 ? z : low - 6));
  const nearR = Math.max(1, Math.round((o.crease ?? 3) * S));
  const wideR = Math.max(1, Math.round((o.hollow ?? 10) * S));
  const surface = blurred(filled, bw, bh, Math.max(1, Math.round((o.round ?? 2.2) * S)));
  const near = blurred(filled, bw, bh, nearR);
  const wide = blurred(filled, bw, bh, wideR);
  // each tier is lit as one great rounded form, an ellipsoid over everything it holds
  const box = new Map();
  for (const [x, y, rad, , , tier = 0] of lobes) {
    const t = box.get(tier) ?? [Infinity, Infinity, -Infinity, -Infinity];
    box.set(tier, [Math.min(t[0], x - rad), Math.min(t[1], y - rad), Math.max(t[2], x + rad), Math.max(t[3], y + rad)]);
  }
  const forms = new Map([...box].map(([k, [a, b, c, e]]) => [k, [(a + c) / 2, (b + e) / 2, (c - a) / 2, (e - b) / 2]]));
  const [wl, wg] = o.weights ?? [0.4, 0.6];
  const top = y0 / S;
  const base = o.base ?? y1 / S;
  const span = Math.max(1, base - top);
  const wob = noise2(seed + 7);
  const brush = noise2(seed + 11);
  const light = new Float32Array(bw * bh);
  for (let Y = y0; Y < y1; Y++) {
    const y = (Y + 0.5) / S;
    for (let X = x0; X < x1; X++) {
      const j = (Y - y0) * bw + (X - x0);
      const k = owner[j];
      if (k < 0) continue;
      const x = (X + 0.5) / S;
      // the billow's own roundness, from a softened surface so neighbours melt into each other where they meet
      const left = X > x0 ? surface[j - 1] : surface[j];
      const right = X < x1 - 1 ? surface[j + 1] : surface[j];
      const up = Y > y0 ? surface[j - bw] : surface[j];
      const down = Y < y1 - 1 ? surface[j + bw] : surface[j];
      const sx = -(right - left) * S * 0.5;
      const sy = -(down - up) * S * 0.5;
      const sl = Math.hypot(sx, sy, 1);
      const [gx, gy, gz] = rounded(x, y, ...forms.get(lobes[k][5] ?? 0));
      const nx = (sx / sl) * wl + gx * wg;
      const ny = (sy / sl) * wl + gy * wg;
      const nz = (1 / sl) * wl + gz * wg;
      // light wraps round a cloud: it is soft, not a stone
      let v = ((nx * lx + ny * ly + nz * lz) / Math.hypot(nx, ny, nz)) * 1.25 + 0.04;
      const crease = Math.max(0, near[j] - depth[j]) / (nearR / S);
      const hollow = Math.max(0, wide[j] - depth[j]) / (wideR / S);
      v -= Math.min(1, crease) * (o.creaseShade ?? 0.2) + Math.min(1, hollow) * (o.hollowShade ?? 0.6);
      v -= smooth(0.45, 1, (y - top) / span) * (o.baseShade ?? 0.35);
      // the rim against the sky is thin, so light comes through it and an edge in shade is never muddy
      v += (1 - smooth(0, 2.4, inside[j])) * (o.rim ?? 0.16);
      v += (wob(x / 11, y / 11) - 0.5) * 0.12 + (brush(x / 2.2, y / 1.3) - 0.5) * 0.05;
      light[j] = v;
    }
  }
  // a little softness over the light keeps the meeting of two billows a painted edge, not a cut one
  const soft = blurred(light, bw, bh, Math.max(1, Math.round((o.blend ?? 0.5) * S)));
  const c = document.createElement('canvas');
  c.width = W * S + m * 2;
  c.height = H * S + m * 2;
  const g = c.getContext('2d');
  const img = g.createImageData(bw, bh);
  const d = img.data;
  const stops = o.ramp ?? RAMP;
  const mist = o.mist ? rgb(o.mist) : null;
  const mistFrom = o.mistFrom ?? base;
  for (let Y = y0; Y < y1; Y++) {
    const y = (Y + 0.5) / S;
    for (let X = x0; X < x1; X++) {
      const j = (Y - y0) * bw + (X - x0);
      if (owner[j] < 0) continue;
      // the light is only softened within the cloud, so at the outline the sky does not bleed into it
      let [r, gg, b] = shade(stops, inside[j] > 1.2 ? soft[j] : light[j]);
      if (mist) {
        const t = smooth(mistFrom, base, y) * (o.mistMax ?? 0.8);
        r += (mist[0] - r) * t;
        gg += (mist[1] - gg) * t;
        b += (mist[2] - b) * t;
      }
      let a = smooth(0, o.edge ?? 1, inside[j]);
      if (o.base !== undefined) a *= smooth(base, base - (o.melt ?? 40), y);
      if (a <= 0) continue;
      const i = j * 4;
      d[i] = r;
      d[i + 1] = gg;
      d[i + 2] = b;
      d[i + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, x0 + m, y0 + m);
  if (o.haze) {
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = o.haze;
    g.globalAlpha = o.hazeAlpha ?? 0.3;
    g.fillRect(0, 0, c.width, c.height);
    g.restore();
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.filter = `blur(${(o.soft ?? 0.35) * S}px)`;
  ctx.drawImage(c, -m, -m);
  ctx.restore();
}

/**
 * A cloud's billows grown from its great masses, each [x, y, radius, depth, tier]: every mass sprouts billows round
 * its upper rim and down its sides, and those sprout smaller ones again where they break the outline, so the edge
 * boils at every size while the body stays a few big forms. Each billow keeps the mass it grew from and its tier.
 */
export function grow(masses, seed, o = {}) {
  const r = rng(seed);
  const out = masses.map(([x, y, rad, cz = 0, tier = 0], k) => [x, y, rad, cz, k, tier]);
  let parents = out.slice();
  const levels = o.depth ?? 3;
  const least = o.least ?? 4;
  for (let level = 0; level < levels; level++) {
    const next = [];
    for (const [x, y, rad, cz, root, tier] of parents) {
      if (rad < least) continue;
      const rim = Math.round(2 + rad / (o.every ?? (level ? 5 : 6)) + r() * 1.4);
      for (let i = 0; i < rim; i++) {
        // round the upper rim and down the sides
        const a = Math.PI * (0.9 + ((i + 0.15 + r() * 0.7) / rim) * 1.2);
        const cr = rad * (level ? 0.22 + r() * 0.2 : 0.2 + r() * 0.3);
        const reach = rad * (level ? 0.7 + r() * 0.2 : 0.78 + r() * 0.18);
        const cx = x + Math.cos(a) * reach;
        const cy = y + Math.sin(a) * reach;
        if (o.ceiling !== undefined && cy - cr < o.ceiling) continue;
        // a billow hidden inside another shows nothing, so only those that break the outline are kept
        const tip = [cx + Math.cos(a) * cr, cy + Math.sin(a) * cr];
        if (out.some(([qx, qy, qr]) => (qx !== x || qy !== y) && Math.hypot(tip[0] - qx, tip[1] - qy) < qr * 0.92)) continue;
        const surface = cz + Math.sqrt(Math.max(0, rad * rad - reach * reach));
        next.push([cx, cy, cr, surface - cr * (0.55 + r() * 0.2), root, tier]);
      }
      // a few billows across the face, sunk almost level with it, so the lit body is never bare
      const face = level > 1 ? 0 : Math.round(rad / (o.across ?? (level ? 9 : 12)) + r() * 0.8);
      for (let i = 0; i < face; i++) {
        const a = Math.PI * (0.85 + r() * 1.3);
        const reach = rad * (0.15 + r() * 0.55);
        const cr = rad * (level ? 0.22 + r() * 0.14 : 0.2 + r() * 0.16);
        const cx = x + Math.cos(a) * reach;
        const cy = y + Math.sin(a) * reach;
        const surface = cz + Math.sqrt(Math.max(0, rad * rad - reach * reach));
        next.push([cx, cy, cr, surface - cr * (0.8 + r() * 0.1), root, tier]);
      }
    }
    out.push(...next);
    parents = next;
  }
  return out;
}
