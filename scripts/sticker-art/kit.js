// The scrapbook's tools: paper with a grain, torn and cut edges, crayon, print and tape, worked out pixel by pixel on a
// square canvas. A picture is drawn in units, 100 to a side, and every random choice comes from a seed.

/** The square's side in pixels while it is worked on; the script makes it smaller. */
export const N = 960;
/** Pixels to a unit. */
export const U = N / 100;

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
/** 0 below `a`, 1 above `b`, smooth between. */
export const step = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** A colour from its hex, each part 0 to 1. */
export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const blend = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(clamp(v) * 255)).join(',')},${a})`;

/** Smooth noise in 2D, −1 to 1, the same for the same seed. */
export function noise(seed) {
  const r = rng(seed);
  const perm = Uint8Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const p = new Uint8Array(512);
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const gx = new Float32Array(256);
  const gy = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const a = r() * Math.PI * 2;
    gx[i] = Math.cos(a);
    gy[i] = Math.sin(a);
  }
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const X = xi & 255;
    const Y = yi & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const g = (h, dx, dy) => gx[h] * dx + gy[h] * dy;
    const a = g(p[p[X] + Y], fx, fy);
    const b = g(p[p[X + 1] + Y], fx - 1, fy);
    const c = g(p[p[X] + Y + 1], fx, fy - 1);
    const d = g(p[p[X + 1] + Y + 1], fx - 1, fy - 1);
    return 1.5 * (a + u * (b - a) + v * (c + u * (d - c) - a - u * (b - a)));
  };
}

/** Noise over noise, finer each time. */
export function fbm(seed, octaves = 4, gain = 0.5) {
  const layers = Array.from({ length: octaves }, (_, i) => noise(seed + i * 101));
  return (x, y) => {
    let sum = 0;
    let amp = 1;
    let all = 0;
    let f = 1;
    for (const n of layers) {
      sum += n(x * f, y * f) * amp;
      all += amp;
      amp *= gain;
      f *= 2.03;
    }
    return sum / all;
  };
}

/** What `draw` paints, as a canvas in units. */
export function drawn(draw, w = N, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.scale(U, U);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  draw(g);
  return c;
}

/** How much of each pixel `draw` covers, whatever colour it paints in. */
export function mask(draw, w = N, h = w) {
  const { data } = drawn(draw, w, h).getContext('2d').getImageData(0, 0, w, h);
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3] / 255;
  return out;
}

const FAR = 1e9;
/** Squared distances along one line to the nearest pixel that counts. */
function line(f, n, d, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -FAR;
  z[1] = FAR;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = FAR;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

function toNearest(counts, w, h) {
  const g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = counts(i) ? 0 : 1e7;
  const m = Math.max(w, h);
  const [f, d, v, z] = [new Float32Array(m), new Float32Array(m), new Int32Array(m), new Float32Array(m + 1)];
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x];
    line(f, h, d, v, z);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x];
    line(f, w, d, v, z);
    for (let x = 0; x < w; x++) g[y * w + x] = Math.sqrt(d[x]);
  }
  return g;
}

/** How far each pixel is inside a mask's edge, in units; less than nothing outside it. */
export function depth(m, w = N, h = w) {
  const [inside, outside] = [toNearest((i) => m[i] < 0.5, w, h), toNearest((i) => m[i] >= 0.5, w, h)];
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = (inside[i] - outside[i] + (m[i] >= 0.5 ? -0.5 : 0.5)) / U;
  return out;
}

/** A soft copy of values, `r` units wide. */
export function soft(m, r, w = N, h = w) {
  let from = m;
  const reach = Math.max(1, Math.round((r * U) / 2));
  for (let pass = 0; pass < 3; pass++) {
    const mid = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = -reach; x <= reach; x++) sum += from[y * w + clamp(x, 0, w - 1)];
      for (let x = 0; x < w; x++) {
        mid[y * w + x] = sum / (2 * reach + 1);
        sum += from[y * w + Math.min(w - 1, x + reach + 1)] - from[y * w + Math.max(0, x - reach)];
      }
    }
    const out = new Float32Array(w * h);
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = -reach; y <= reach; y++) sum += mid[clamp(y, 0, h - 1) * w + x];
      for (let y = 0; y < h; y++) {
        out[y * w + x] = sum / (2 * reach + 1);
        sum += mid[Math.min(h - 1, y + reach + 1) * w + x] - mid[Math.max(0, y - reach) * w + x];
      }
    }
    from = out;
  }
  return from;
}

/** One value for every pixel, asked in units. */
export function field(at, w = N, h = w) {
  const out = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) out[i] = at(x / U, y / U, i);
  return out;
}

/** The light on a surface that high, from the upper left, 1 where it lies flat. */
export function lit(height, strength, w = N, h = w) {
  const out = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const l = height[y * w + Math.max(0, x - 1)];
      const r = height[y * w + Math.min(w - 1, x + 1)];
      const t = height[Math.max(0, y - 1) * w + x];
      const b = height[Math.min(h - 1, y + 1) * w + x];
      out[i] = 1 + strength * (r - l + (b - t) * 1.25);
    }
  }
  return out;
}

/** The picture being made: layers laid over one another. */
export class Picture {
  constructor(w = N, h = w) {
    this.w = w;
    this.h = h;
    this.rgb = new Float32Array(w * h * 3);
    this.a = new Float32Array(w * h);
  }

  /** Lays a colour, or one asked for each pixel in units, over what is there, as strong as `cover` says. */
  lay(cover, colour) {
    const { w, h, rgb, a } = this;
    const flat = Array.isArray(colour) ? colour : null;
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const s = clamp(typeof cover === 'function' ? cover(i, x / U, y / U) : cover[i]);
        if (s <= 0.002) continue;
        const c = flat ?? colour(x / U, y / U, i);
        const under = a[i] * (1 - s);
        const all = s + under;
        for (let k = 0; k < 3; k++) rgb[i * 3 + k] = (c[k] * s + rgb[i * 3 + k] * under) / all;
        a[i] = all;
      }
    }
    return this;
  }

  /** Lays what was drawn on a canvas; `grain` changes each pixel's colour and cover before it is laid. */
  paste(canvas, grain) {
    const { data } = canvas.getContext('2d').getImageData(0, 0, this.w, this.h);
    const c = [0, 0, 0];
    return this.lay(
      (i, x, y) => {
        const s = data[i * 4 + 3] / 255;
        return grain?.cover && s > 0 ? grain.cover(s, i, x, y) : s;
      },
      (x, y, i) => {
        for (let k = 0; k < 3; k++) c[k] = data[i * 4 + k] / 255;
        return grain?.colour ? grain.colour(c, x, y, i) : c;
      },
    );
  }

  /** Changes every painted pixel's colour. */
  tint(change) {
    const { w, h, rgb, a } = this;
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        if (a[i] <= 0) continue;
        const c = change([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]], x / U, y / U, i);
        for (let k = 0; k < 3; k++) rgb[i * 3 + k] = c[k];
      }
    }
    return this;
  }

  /** Lays the shade a flat thing casts under itself, beneath everything painted so far. */
  shade({ dx = 0.35, dy = 0.7, blur = 1.1, dark = 0.3 } = {}) {
    const { w, h, a, rgb } = this;
    const s = soft(a, blur, w, h);
    const [ox, oy] = [Math.round(dx * U), Math.round(dy * U)];
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const [fx, fy] = [x - ox, y - oy];
        const under = fx >= 0 && fy >= 0 && fx < w && fy < h ? s[fy * w + fx] * dark : 0;
        const add = under * (1 - a[i]);
        if (add <= 0) continue;
        const all = a[i] + add;
        const ink = [0.13, 0.1, 0.08];
        for (let k = 0; k < 3; k++) rgb[i * 3 + k] = (rgb[i * 3 + k] * a[i] + ink[k] * add) / all;
        a[i] = all;
      }
    }
    return this;
  }

  /** The finished picture as a canvas. */
  canvas() {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const g = c.getContext('2d');
    const img = g.createImageData(this.w, this.h);
    for (let i = 0; i < this.a.length; i++) {
      for (let k = 0; k < 3; k++) img.data[i * 4 + k] = clamp(this.rgb[i * 3 + k]) * 255 + 0.5;
      img.data[i * 4 + 3] = clamp(this.a[i]) * 255 + 0.5;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
}

/** The lines through points, closed, for a shape cut or torn by hand. */
export const shape = (points) => (g) => {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
};

/** How paper is torn: `all` is the whole scrap, `face` its printed side, and between them the white of the tear shows. */
export function torn(m, { seed = 1, rough = 0.9, fine = 0.35, rim = [0.3, 2.2], ragged = 0.55, w = N, h = w } = {}) {
  const d = depth(m, w, h);
  const wide = fbm(seed, 3);
  const small = fbm(seed + 7, 4, 0.62);
  const lip = fbm(seed + 13, 3);
  const lipFine = fbm(seed + 17, 4, 0.65);
  const all = new Float32Array(w * h);
  const face = new Float32Array(w * h);
  const into = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (d[i] < -4) continue;
      if (d[i] > 9) {
        all[i] = face[i] = 1;
        into[i] = 9;
        continue;
      }
      const [u, v] = [x / U, y / U];
      const edge = d[i] + wide(u * 0.13, v * 0.13) * rough + small(u * 0.8, v * 0.8) * fine;
      const wider = lerp(rim[0], rim[1], step(-0.35, 0.55, lip(u * 0.09, v * 0.09)));
      const inner = edge - wider + lipFine(u * 0.7, v * 0.7) * ragged * Math.min(1, wider);
      all[i] = step(-0.07, 0.07, edge);
      face[i] = step(-0.06, 0.06, inner) * all[i];
      into[i] = inner;
    }
  }
  return { all, face, into };
}

/** The grain of paper as a light on each pixel: soft hills, tooth, and long fibres. */
export function paperLight({ seed = 3, hills = 0.5, tooth = 1, fibres = 0.6, w = N, h = w } = {}) {
  const broad = fbm(seed, 3);
  const fine = fbm(seed + 5, 3, 0.7);
  const hair = noise(seed + 9);
  const bent = noise(seed + 11);
  const height = field((x, y) => {
    const t = bent(x * 0.05, y * 0.05) * 3;
    const [c, s] = [Math.cos(t), Math.sin(t)];
    const along = hair((x * c + y * s) * 0.22, (-x * s + y * c) * 2.6);
    return broad(x * 0.12, y * 0.12) * hills * 3 + fine(x * 1.7, y * 1.7) * tooth * 0.5 + (1 - Math.abs(along)) ** 6 * fibres * 0.6;
  }, w, h);
  return lit(height, 0.22, w, h);
}

const WHITE = hex('#fbf8f1');
/** A scrap of torn paper: the tear's soft white, and `colour` on its face, both in the paper's own light. */
export function scrap(pic, tear, colour, light, { white = WHITE, lift = 0.16, seed = 5 } = {}) {
  const fluff = fbm(seed + 23, 4, 0.7);
  pic.lay(tear.all, (x, y, i) => {
    const l = 0.94 + fluff(x * 1.5, y * 1.5) * 0.1 + (light[i] - 1) * 0.8;
    // The torn lip lies a little under the face, in its shade.
    const under = 1 - lift * step(-0.7, 0.05, tear.into[i]);
    return white.map((c) => c * l * under);
  });
  return pic.lay(tear.face, (x, y, i) => {
    const c = typeof colour === 'function' ? colour(x, y, i) : colour;
    const edge = 1 + 0.05 * (1 - step(0, 0.5, tear.into[i]));
    return c.map((v) => v * light[i] * edge);
  });
}

/** Ink printed a while ago: its edges eaten a little and its black uneven. */
export function printed(m, seed, { strength = 0.86, worn = 0.35, uneven = 0.24 } = {}) {
  const eat = fbm(seed, 3, 0.7);
  const fade = fbm(seed + 3, 2);
  return (i, x, y) => {
    const s = m[i];
    if (s <= 0) return 0;
    return clamp(s * 1.25 + eat(x * 3.4, y * 3.4) * worn - 0.12) * strength * (1 - uneven * (0.58 - fade(x * 0.12, y * 0.12)));
  };
}

/** Crayon over paper: it catches the paper's tooth and leaves its hollows bare. */
export function crayon(m, seed, { dense = 0.55, rough = 0.55, w = N, h = w } = {}) {
  const d = depth(m, w, h);
  const tooth = fbm(seed, 3, 0.72);
  const drag = noise(seed + 4);
  const edge = fbm(seed + 8, 3, 0.7);
  return (i, x, y) => {
    const into = d[i] + edge(x * 1.1, y * 1.1) * rough;
    if (into < -0.5) return 0;
    const bare = tooth(x * 2.1, y * 2.1) * 0.7 + drag(x * 0.5 + y * 0.35, y * 2.2 - x * 1.2) * 0.35;
    // It is pressed hardest along the middle of a stroke.
    const pressed = dense + 0.35 * step(0, 1.6, into);
    return step(-0.16, 0.12, bare + pressed - 0.28) * step(-0.12, 0.2, into);
  };
}

/** A strip of tape: thin, a little see-through, creased across, its ends cut by a toothed edge. */
export function tape({ x, y, long, wide, turn = 0, seed = 1, teeth = 7 }) {
  const r = rng(seed);
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const at = (u, v) => [x + u * c - v * s, y + u * s + v * c];
  const points = [];
  for (let i = 0; i <= teeth * 2; i++) points.push(at(long / 2 + (i % 2 ? -1 : 0.9) + (r() - 0.5) * 0.5, -wide / 2 + (wide * i) / (teeth * 2)));
  for (let i = 0; i <= teeth * 2; i++) points.push(at(-long / 2 + (i % 2 ? 1 : -0.9) + (r() - 0.5) * 0.5, wide / 2 - (wide * i) / (teeth * 2)));
  /** Where a pixel lies on the strip: along it and across it. */
  const on = (px, py) => [(px - x) * c + (py - y) * s, -(px - x) * s + (py - y) * c];
  return { draw: shape(points), on };
}
