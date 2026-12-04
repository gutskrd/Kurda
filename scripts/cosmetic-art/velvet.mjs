/**
 * Velvet, painted by the compositor (render.mjs): cloth hanging in soft folds, its pile deep where it faces us
 * and pale along every fold where it turns away, as velvet takes the light, with gold thread woven into it from
 * a flat pattern carried over the folds as cloth carries it. A swag of the same cloth may hang across the top.
 * Painted at twice the size and brought down, so the gold's fine lines stay clean.
 */
import { blurField, clamp, frame, rgb, shrink, turbulence } from './pixels.mjs';

const SS = 2;

/** Where the swag's hem hangs at `x`: a curve sagging between its two ends. */
export const hemAt = ({ x0, y0, x1, y1, sag }, x) => {
  const t = (x - x0) / (x1 - x0);
  return y0 + (y1 - y0) * t + 4 * sag * t * (1 - t);
};

const unit = (v) => {
  const l = Math.hypot(...v);
  return v.map((c) => c / l);
};

/** The hanging cloth's height at (x, y): its folds, each leaning a little, and a slow unevenness over them. */
function hangHeight(folds, noise, x, y) {
  let z = 0;
  for (const f of folds) z += f.depth * Math.sin(((x + f.lean * y) / f.wave) * Math.PI * 2 + f.phase);
  return z + noise.fbm(0, x / 300, y / 300, 3) * 22;
}

/** The swag's height: folds running along it, gathered toward its ends, and its belly where it hangs fullest. */
function swagHeight(swag, noise, x, y) {
  const hem = hemAt(swag, x);
  const t = clamp((y - swag.top) / (hem - swag.top), 0, 1);
  const wobble = noise.fbm(1, x / 260, y / 140, 2) * 0.5;
  return swag.depth * Math.sin(Math.PI * 2 * swag.folds * t ** 0.9 + wobble) + swag.belly * Math.sin(Math.PI * t);
}

/**
 * The cloth, `w` × `h`: `folds` ({ wave, depth, lean, phase }) shape the hanging cloth and `swag` ({ x0, y0, x1,
 * y1, sag, top, folds, depth, belly }) the one across the top; `brocade` is the flat pattern's SVG, `span` wide,
 * whose gold is woven in, kept faint over `quiet` ({ x, y, rx, ry, keep }); `colours` are the pile's (body,
 * sheen) and the gold's light (glint); `light` is the direction light comes from.
 */
export async function velvet(w, h, { brocade, span, folds, swag = null, quiet = null, colours, light = [-0.55, -0.5, 0.67], seed = 1 }, rasterise) {
  const W2 = w * SS;
  const H2 = h * SS;
  const noise = turbulence(seed, 1, 1);
  const L = unit(light);
  const flat = unit([light[0], light[1]]);
  const half = unit([L[0], L[1], L[2] + 1]);
  const body = rgb(colours.body);
  const sheen = rgb(colours.sheen);
  const glint = rgb(colours.glint);

  // the heights: the hanging cloth everywhere, and the swag's own where it hangs in front
  const hang = new Float32Array(W2 * H2);
  const drape = new Float32Array(W2 * H2);
  const onSwag = new Uint8Array(W2 * H2);
  for (let j = 0; j < H2; j++) {
    const y = (j + 0.5) / SS;
    for (let i = 0; i < W2; i++) {
      const x = (i + 0.5) / SS;
      const k = j * W2 + i;
      hang[k] = hangHeight(folds, noise, x, y);
      if (swag && x > swag.x0 && y < hemAt(swag, x)) {
        onSwag[k] = 1;
        drape[k] = swagHeight(swag, noise, x, y);
      } else drape[k] = hang[k];
    }
  }
  const slope = (field, k, i, j, di, dj) => {
    const a = field[clamp(j - dj, 0, H2 - 1) * W2 + clamp(i - di, 0, W2 - 1)];
    const b = field[clamp(j + dj, 0, H2 - 1) * W2 + clamp(i + di, 0, W2 - 1)];
    return ((b - a) * SS) / 2;
  };

  // the pattern, flat, and where each pixel of the hanging cloth finds it: across each row, the cloth's own length
  // up to that point, so where a fold turns away the pattern on it is drawn together
  const pattern = await rasterise(brocade, span * SS, h * SS, 1 / SS);
  const along = new Float32Array(W2 * H2);
  for (let j = 0; j < H2; j++) {
    let u = (span - w * 1.25) / 2;
    for (let i = 0; i < W2; i++) {
      const k = j * W2 + i;
      along[k] = u;
      const s = slope(hang, k, i, j, 1, 0);
      u += Math.sqrt(1 + s * s) / SS;
    }
  }
  const gold = new Float32Array(W2 * H2 * 4);
  const pw = pattern.w;
  for (let j = 0; j < H2; j++) {
    for (let i = 0; i < W2; i++) {
      const k = j * W2 + i;
      if (onSwag[k]) continue;
      const fx = clamp(along[k] * SS - 0.5, 0, pw - 2);
      const fy = clamp(j, 0, pattern.h - 2);
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const a = (fy * pw + x0) * 4;
      for (let c = 0; c < 4; c++) gold[k * 4 + c] = pattern.px[a + c] * (1 - tx) + pattern.px[a + 4 + c] * tx;
    }
  }
  // (the pile stands up round the gold and is pressed down under it, so the gold sits in a shadow of its own)
  const alpha = new Float32Array(W2 * H2);
  for (let k = 0; k < alpha.length; k++) alpha[k] = gold[k * 4 + 3];
  const halo = blurField(alpha, W2, H2, 3 * SS);

  const out = frame(W2, H2);
  const p = out.px;
  for (let j = 0; j < H2; j++) {
    const y = (j + 0.5) / SS;
    for (let i = 0; i < W2; i++) {
      const x = (i + 0.5) / SS;
      const k = j * W2 + i;
      const field = onSwag[k] ? drape : hang;
      const hx = slope(field, k, i, j, 1, 0);
      const hy = slope(field, k, i, j, 0, 1);
      const len = Math.hypot(hx, hy, 1);
      const nx = -hx / len;
      const ny = -hy / len;
      const nz = 1 / len;
      const diff = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      // velvet: dark where it faces us, its sheen along the flanks of the folds, more on the side toward the light
      const flank = (1 - nz) ** 1.3;
      const side = clamp(0.5 + 1.4 * (nx * flat[0] + ny * flat[1]), 0, 1);
      const mottle = 1 + noise.fbm(2, x / 70, y / 110, 3) * 0.12 + noise.plain(3, x / 2.2, y / 2.2) * 0.05;
      const lum = (0.2 + 0.8 * diff) * mottle;
      const glow = flank * (0.2 + 0.8 * side) * 0.9 * mottle;
      let r = body[0] * lum + sheen[0] * glow;
      let g = body[1] * lum + sheen[1] * glow;
      let b = body[2] * lum + sheen[2] * glow;
      if (onSwag[k]) {
        // the swag's foot in its own fold-shadow just above the hem
        const lift = clamp((hemAt(swag, x) - y) / 26, 0, 1);
        const keep = 0.55 + 0.45 * lift;
        r *= keep;
        g *= keep;
        b *= keep;
      } else {
        const press = 1 - 0.42 * halo[k];
        r *= press;
        g *= press;
        b *= press;
        // the shadow the swag throws on the cloth below it, the light being high on the left
        if (swag) {
          const d = y - hemAt(swag, x - 18);
          if (d > -6) {
            const s = 1 - 0.62 * Math.exp(-Math.max(0, d) / 42);
            r *= s;
            g *= s;
            b *= s;
          }
        }
        // the gold: its own colour lit as metal is — by the light on it and a glint where it faces between the light
        // and the eye — and the threads it is woven in, each catching the light a little differently
        let a = gold[k * 4 + 3];
        if (quiet && a > 0) a *= 1 - (1 - quiet.keep) * Math.exp(-(((x - quiet.x) / quiet.rx) ** 2) - ((y - quiet.y) / quiet.ry) ** 2);
        if (a > 0.002) {
          const inv = 1 / Math.max(gold[k * 4 + 3], 1e-4);
          const spec = Math.max(0, nx * half[0] + ny * half[1] + nz * half[2]) ** 22;
          const thread = 0.8 + 0.2 * Math.cos(y * Math.PI) ** 2 + noise.plain(1, along[k] / 1.6 + 900, y / 3.2) * 0.3;
          const lit = (0.28 + 0.9 * diff) * thread;
          const gr = gold[k * 4] * inv * lit + glint[0] * spec * 0.9;
          const gg = gold[k * 4 + 1] * inv * lit + glint[1] * spec * 0.9;
          const gb = gold[k * 4 + 2] * inv * lit + glint[2] * spec * 0.9;
          r += (gr - r) * a;
          g += (gg - g) * a;
          b += (gb - b) * a;
        }
      }
      const q = k * 4;
      p[q] = clamp(r, 0, 1);
      p[q + 1] = clamp(g, 0, 1);
      p[q + 2] = clamp(b, 0, 1);
      p[q + 3] = 1;
    }
  }
  return shrink(out, SS);
}
