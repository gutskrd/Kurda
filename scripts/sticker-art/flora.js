// Flowers and ribbons in flat grainy paint: every petal and leaf is a shape bent along a line, with a few brush strokes.
import { Picture, U, blend, clamp, css, depth, drawn, fbm, hex, lerp, mask, noise, paperLight, rng, scrap, shape, soft, step, torn } from './kit.js';
import { columns } from './print.js';
import { layTape, newsprint, printing, turned } from './scraps.js';

/** A point on a line bent through three points. */
const bend = ([a, b, c], t) => {
  const k = 1 - t;
  return [k * k * a[0] + 2 * k * t * b[0] + t * t * c[0], k * k * a[1] + 2 * k * t * b[1] + t * t * c[1]];
};

/** How wide a leaf is along its length, 0 to 1, for shapes named after what they are. */
const WIDTH = {
  petal: (t) => Math.sin(Math.PI * Math.min(1, t * 0.945 + 0.05)) ** 0.55 * (0.62 + 0.38 * t),
  long: (t) => Math.sin(Math.PI * clamp(t * 0.98 + 0.01)) ** 0.8,
  round: (t) => Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) * (0.75 + 0.25 * t),
  leaf: (t) => Math.sin(Math.PI * clamp(t)) ** 0.75 * (1.12 - 0.35 * t),
  disc: (t) => Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)),
  loop: (t) => Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.68) / 0.32) ** 2)) * (0.2 + 0.8 * step(0, 0.72, t)),
  knot: (t) => 0.72 + 0.28 * Math.sin(Math.PI * t),
  band: (t) => 0.4 + 0.6 * step(0, 0.5, t),
  strap: (t) => Math.min(1, t * 9) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.55) / 0.45) ** 2)),
};

/**
 * Lays one petal or leaf on a picture. `line` is its middle from root to tip; `paint(t, s, x, y)` gives its colour, t along
 * it and s across it from −1 to 1; `notch` cuts a V into its end. It casts a soft shade on what lies under it.
 */
export function petal(pic, { line, wide, kind = 'petal', paint, shade = 0.26, spread = 1.3, ripple = 0, notch = 0, seed = 1, sharp = 0.09 }) {
  const steps = 48;
  const mid = Array.from({ length: steps + 1 }, (_, i) => bend(line, i / steps));
  const reach = wide / 2 + spread * 2 + 1;
  const [x0, x1] = [Math.min(...mid.map((p) => p[0])) - reach, Math.max(...mid.map((p) => p[0])) + reach];
  const [y0, y1] = [Math.min(...mid.map((p) => p[1])) - reach, Math.max(...mid.map((p) => p[1])) + reach];
  const [ax, bx] = [Math.max(0, Math.floor(x0 * U)), Math.min(pic.w - 1, Math.ceil(x1 * U))];
  const [ay, by] = [Math.max(0, Math.floor(y0 * U)), Math.min(pic.h - 1, Math.ceil(y1 * U))];
  const wave = noise(seed * 31 + 7);
  const wash = fbm(seed * 7 + 3, 3);
  const tooth = fbm(seed * 11 + 5, 2, 0.75);
  // Paint dries unevenly and leaves the paper's tooth showing in specks.
  const grainy = (c, x, y) => {
    const l = 1 + wash(x * 0.09, y * 0.09) * 0.07 + step(0.4, 0.62, tooth(x * 3.4, y * 3.4)) * 0.1 - step(0.44, 0.66, -tooth(x * 3.1 + 40, y * 3.1)) * 0.11;
    return [c[0] * l, c[1] * l, c[2] * l];
  };
  const width = WIDTH[kind];
  const lay = (i, c, s) => {
    if (s <= 0.002) return;
    const under = pic.a[i] * (1 - s);
    const all = s + under;
    for (let k = 0; k < 3; k++) pic.rgb[i * 3 + k] = (c[k] * s + pic.rgb[i * 3 + k] * under) / all;
    pic.a[i] = all;
  };
  const dim = [0.1, 0.09, 0.08];
  for (let pass = shade > 0 ? 0 : 1; pass < 2; pass++) {
    for (let py = ay; py <= by; py++) {
      for (let px = ax; px <= bx; px++) {
        const x = px / U - (pass ? 0 : 0.35);
        const y = py / U - (pass ? 0 : 0.6);
        let best = 1e9;
        let at = 0;
        for (let i = 0; i <= steps; i += 2) {
          const d = (x - mid[i][0]) ** 2 + (y - mid[i][1]) ** 2;
          if (d < best) {
            best = d;
            at = i;
          }
        }
        let t = 0;
        let s = 0;
        best = 1e9;
        for (let i = Math.max(0, at - 2); i < Math.min(steps, at + 2); i++) {
          const [px0, py0] = mid[i];
          const [dx, dy] = [mid[i + 1][0] - px0, mid[i + 1][1] - py0];
          const len = dx * dx + dy * dy || 1e-6;
          const k = clamp(((x - px0) * dx + (y - py0) * dy) / len);
          const [ex, ey] = [x - px0 - dx * k, y - py0 - dy * k];
          const d = ex * ex + ey * ey;
          if (d < best) {
            best = d;
            t = (i + k) / steps;
            s = Math.sign(dx * ey - dy * ex) * Math.sqrt(d);
          }
        }
        // A ribbon's end is cut in a V.
        if (notch && (t > 0.9999 || t > 1 - notch * (1 - Math.abs(s) / (wide / 2)))) continue;
        const half = (wide / 2) * width(t) * (1 + ripple * wave(t * 5, Math.sign(s) * 3));
        const out = Math.abs(s) - half;
        const i = py * pic.w + px;
        if (!pass) {
          if (pic.a[i] > 0.02) lay(i, dim, shade * (1 - step(-0.4, spread, out)) * pic.a[i]);
          continue;
        }
        if (out > 0.3) continue;
        lay(i, grainy(paint(t, half > 0.01 ? clamp(s / half, -1, 1) : 0, x, y), x, y), 1 - step(-sharp, sharp, out));
      }
    }
  }
  return pic;
}

/** A petal's paint: flat, darker at its root with a brushed edge, and `lines` thin strokes drawn along it. */
export function veined({ root, body, tip = body, lines = 2, line = 0.12, long = 0.72, seed = 1 }) {
  const n = noise(seed * 17 + 3);
  return (t, s, x, y) => {
    const brushed = n(s * 5 + seed, t * 1.4) * 0.13;
    const c = blend(blend(root, body, step(0.16, 0.3, t + brushed)), tip, step(0.78, 0.92, t + brushed));
    if (!lines || t > long + brushed) return c;
    let near = 1;
    for (let k = 0; k < lines; k++) near = Math.min(near, Math.abs(s - (lines === 1 ? 0 : lerp(-0.42, 0.42, k / (lines - 1))) * (0.5 + t * 0.6)));
    const dry = 0.6 + 0.4 * step(-0.1, 0.2, n(x * 2.4, y * 2.4));
    return blend(c, root, step(line, line * 0.4, near) * 0.62 * dry);
  };
}

/** A daisy's gold heart: a flat round with dots of a darker paint gathered along its lower side. */
export function heart(pic, x, y, r, { light = '#eab03a', dark = '#b8701f', seed = 1, squash = 1 } = {}) {
  const rand = rng(seed);
  petal(pic, { line: [[x - r, y], [x, y], [x + r, y]], wide: r * 2 * squash, kind: 'disc', seed: seed + 3, shade: 0.24, spread: r * 0.12, paint: () => hex(light) });
  return pic.paste(
    drawn((g) => {
      for (let i = 0; i < 90; i++) {
        const far = Math.sqrt((i + 0.5) / 90) * r * 0.88;
        const a = i * 2.39996;
        const [px, py] = [Math.cos(a) * far, Math.sin(a) * far * squash];
        if (rand() > 0.34 + ((px + py * 1.4) / (r * 2.4) + 0.3) * 0.9) continue;
        g.fillStyle = dark;
        g.beginPath();
        g.arc(x + px, y + py, r * (0.045 + rand() * 0.03), 0, Math.PI * 2);
        g.fill();
      }
    }, pic.w, pic.h),
  );
}

/** A stem: one flat green with a darker brush stroke down its right. */
export function stem(pic, line, wide, { light = '#7f9a58', dark = '#41592f', seed = 1, shade = 0.2 } = {}) {
  const [l, d] = [hex(light), hex(dark)];
  const n = noise(seed * 5 + 1);
  return petal(pic, { line, wide, kind: 'strap', shade, sharp: 0.12, seed, paint: (t, s, x, y) => blend(l, d, step(0.05, 0.35, s + n(x * 0.8, y * 0.8) * 0.3)) });
}

/** A daisy: `count` narrow petals in two rounds, and its gold heart. */
export function daisy(pic, x, y, r, { count = 19, seed = 1, turn = 0, squash = 1, white = '#fbf8f0', grey = '#c9cbc4', core = 0.28, wide = 1, tip } = {}) {
  const rand = rng(seed);
  for (const round of [1, 0]) {
    for (let i = 0; i < count; i++) {
      const a = turn + ((i + round * 0.5) / count) * Math.PI * 2 + (rand() - 0.5) * 0.13;
      const far = r * (0.93 + rand() * 0.12) * (round ? 1 : 0.96);
      const [c, s] = [Math.cos(a), Math.sin(a) * squash];
      const off = (rand() - 0.5) * r * 0.16;
      const from = [x + c * r * core * 0.6, y + s * r * core * 0.6];
      const to = [x + c * far, y + s * far];
      petal(pic, {
        line: [from, [(from[0] + to[0]) / 2 - s * off, (from[1] + to[1]) / 2 + c * off], to],
        wide: ((r * Math.PI * 2) / count) * 0.86 * wide * (0.9 + rand() * 0.2),
        seed: seed * 50 + i + round * 40,
        shade: r > 12 ? 0.2 : 0.16,
        spread: r * 0.05,
        paint: veined({ root: hex(grey), body: hex(white).map((v) => v * (round ? 0.95 : 1)), tip: tip ? hex(tip) : undefined, seed: seed + i }),
      });
    }
  }
  return heart(pic, x, y, r * core, { seed, squash });
}

/** A flower of a few broad petals, such as a cornflower blue or a pink one of the meadow. */
export function bloom(pic, x, y, r, { count = 5, seed = 1, turn = 0, squash = 1, root = '#f2e6b8', body = '#5f7fb8', tip, wide = 1.02, kind = 'round', core = '#e2b13c', coreSize = 0.16, notch = 0 } = {}) {
  const rand = rng(seed);
  for (let i = 0; i < count; i++) {
    const a = turn + (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.12;
    const far = r * (0.94 + rand() * 0.1);
    const [c, s] = [Math.cos(a), Math.sin(a) * squash];
    petal(pic, {
      line: [[x, y], [x + c * far * 0.5 - s * (rand() - 0.5) * r * 0.2, y + s * far * 0.5 + c * (rand() - 0.5) * r * 0.2], [x + c * far, y + s * far]],
      wide: ((r * Math.PI * 2) / count) * 0.8 * wide,
      kind,
      ripple: notch,
      seed: seed * 60 + i,
      shade: 0.2,
      spread: r * 0.08,
      paint: veined({ root: hex(root), body: hex(body), tip: tip ? hex(tip) : undefined, seed: seed * 9 + i }),
    });
  }
  if (core) {
    const n = rng(seed + 90);
    pic.paste(
      drawn((g) => {
        for (let i = 0; i < 16; i++) {
          const a = n() * Math.PI * 2;
          const far = Math.sqrt(n()) * r * coreSize;
          g.fillStyle = css(hex(core).map((v) => v * (0.8 + n() * 0.35)));
          g.beginPath();
          g.arc(x + Math.cos(a) * far, y + Math.sin(a) * far * squash, r * 0.055, 0, Math.PI * 2);
          g.fill();
        }
      }, pic.w, pic.h),
    );
  }
  return pic;
}

/** A leaf from its foot to its tip. */
export function leaf(pic, from, to, wide, { bow = 0.15, light = '#8aa565', dark = '#4c6a3d', seed = 1, kind = 'leaf', veins = 0 } = {}) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const [l, d] = [hex(light), hex(dark)];
  const n = noise(seed * 3 + 2);
  return petal(pic, {
    line: [from, [from[0] + dx * 0.5 - dy * bow, from[1] + dy * 0.5 + dx * bow], to],
    wide,
    kind,
    seed,
    shade: 0.2,
    paint: (t, s, x, y) => {
      // One half lies in shade; the rib and its veins are thin pale strokes.
      const c = blend(l, d, step(-0.05, 0.05, s + n(x * 0.5, y * 0.5) * 0.08));
      const rib = step(0.09, 0.04, Math.abs(s)) * step(0.96, 0.84, t);
      const side = veins ? step(0.12, 0.05, Math.abs((((t * veins - Math.abs(s) * 1.1) % 1) + 1) % 1 - 0.5)) * step(0.86, 0.6, Math.abs(s)) : 0;
      return blend(c, blend(l, [1, 1, 0.86], 0.35), Math.max(rib, side * 0.6) * 0.8);
    },
  });
}

/** The shape a sticker is cut to: `wide` round what is painted, with no slits left in the narrow places. */
export function edging(a, wide, w, h, close = 2.4) {
  const d = depth(a, w, h);
  const out = depth(d.map((v) => (v > -wide - close ? 1 : 0)), w, h);
  return out.map((v) => step(close - 0.08, close + 0.08, v));
}

/** Closes the gaps of an edge that are shut in on all sides and smaller than `most` square units, where the page would show as a spot. */
export function filledIn(m, w, h, most = 90) {
  const seen = new Uint8Array(w * h);
  const out = m.slice();
  for (let start = 0; start < m.length; start++) {
    if (seen[start] || m[start] > 0.5) continue;
    const gap = [start];
    let open = false;
    seen[start] = 1;
    for (let k = 0; k < gap.length; k++) {
      const i = gap[k];
      const x = i % w;
      const y = (i - x) / w;
      if (!x || !y || x === w - 1 || y === h - 1) open = true;
      for (const n of [x ? i - 1 : i, x < w - 1 ? i + 1 : i, y ? i - w : i, y < h - 1 ? i + w : i]) {
        if (seen[n] || m[n] > 0.5) continue;
        seen[n] = 1;
        gap.push(n);
      }
    }
    if (open || gap.length > most * U * U) continue;
    // The rim of the gap is half covered already; it is closed with it.
    for (const i of gap) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) out[i + dy * w + dx] = 1;
  }
  return out;
}

/** The same picture with room round it, for an edge or a shade that reaches past its square. */
export function roomy(pic, room = 5) {
  const pad = Math.round(room * U);
  const out = new Picture(pic.w + pad * 2, pic.h + pad * 2);
  for (let y = 0; y < pic.h; y++) {
    const to = (y + pad) * out.w + pad;
    out.a.set(pic.a.subarray(y * pic.w, (y + 1) * pic.w), to);
    out.rgb.set(pic.rgb.subarray(y * pic.w * 3, (y + 1) * pic.w * 3), to * 3);
  }
  return out;
}

/** The white edge a sticker is cut out with. */
export function cutOut(pic, wide = 1.7, { colour = hex('#fffdf8'), close } = {}) {
  const whole = roomy(pic);
  const under = new Picture(whole.w, whole.h);
  under.lay(filledIn(edging(whole.a, wide, whole.w, whole.h, close), whole.w, whole.h), colour);
  // The picture goes back on over its white.
  under.lay(whole.a, (x, y, i) => [whole.rgb[i * 3], whole.rgb[i * 3 + 1], whole.rgb[i * 3 + 2]]);
  return under.shade({ dark: 0.26 });
}

/** A big white daisy with two leaves, printed. */
function daisyPrint() {
  const pic = new Picture();
  stem(pic, [[55, 60], [57, 78], [50, 96]], 2.9, { seed: 2 });
  leaf(pic, [54, 82], [84, 70], 11, { bow: -0.18, seed: 4, veins: 7 });
  leaf(pic, [53, 88], [23, 82], 10, { bow: 0.2, seed: 5, veins: 7 });
  daisy(pic, 50, 41, 37, { count: 21, seed: 7, core: 0.27 });
  return cutOut(pic, 1.6);
}

/** White lilies with a bud, printed. */
function lily() {
  const pic = new Picture();
  const green = { light: '#7f9b62', dark: '#3d5a38' };
  stem(pic, [[52, 60], [55, 80], [47, 99]], 2.8, { ...green, seed: 3 });
  stem(pic, [[54, 74], [70, 66], [78, 50]], 1.9, { ...green, seed: 4 });
  leaf(pic, [53, 84], [88, 82], 7.4, { ...green, bow: -0.2, seed: 6 });
  leaf(pic, [51, 90], [16, 78], 7.6, { ...green, bow: 0.22, seed: 7 });
  leaf(pic, [53, 78], [78, 96], 6.4, { ...green, bow: -0.16, seed: 8 });
  // The bud, three petals still folded.
  for (const [k, off] of [[0, -2.2], [1, 2.2], [2, 0]]) {
    petal(pic, { line: [[78, 53], [80 + off * 1.4, 40], [82 + off * 0.3, 25]], wide: 8, kind: 'long', seed: 20 + k, paint: veined({ root: hex('#a9bd84'), body: hex('#eef0dc'), tip: hex('#dfe6c6'), seed: k + 2 }) });
  }
  const [cx, cy] = [45, 43];
  const six = [
    [-1.62, 38, 15, 0.1], [0.42, 37, 15, -0.1], [2.55, 36, 15, 0.12],
    [-0.55, 40, 18.5, 0.12], [1.5, 34, 18.5, 0.1], [-2.72, 40, 18.5, -0.12],
  ];
  six.forEach(([a, far, wide, bow], k) => {
    const to = [cx + Math.cos(a) * far, cy + Math.sin(a) * far * 0.94];
    const [dx, dy] = [to[0] - cx, to[1] - cy];
    petal(pic, {
      line: [[cx, cy], [cx + dx * 0.55 - dy * bow, cy + dy * 0.55 + dx * bow], to],
      wide,
      kind: 'long',
      ripple: 0.06,
      seed: 40 + k,
      shade: 0.24,
      spread: 2,
      paint: veined({ root: hex('#b9c78c'), body: hex('#f7f4ea'), tip: hex('#fdfbf5'), seed: k + 5 }),
    });
  });
  // Its threads, and the brown dust they carry.
  const r = rng(8);
  for (let k = 0; k < 6; k++) {
    const a = -1.95 + k * 0.52;
    const to = [cx + Math.cos(a) * (16 + r() * 3), cy + Math.sin(a) * (17 + r() * 3) - 1];
    petal(pic, { line: [[cx, cy], [(cx + to[0]) / 2 + 1.5, (cy + to[1]) / 2 - 2], to], wide: 0.95, kind: 'strap', shade: 0.3, spread: 0.6, seed: k, paint: () => hex('#dfe4bd') });
    const t = a + 1.2;
    petal(pic, { line: [[to[0] - Math.cos(t) * 2.7, to[1] - Math.sin(t) * 2.7], to, [to[0] + Math.cos(t) * 2.7, to[1] + Math.sin(t) * 2.7]], wide: 2, kind: 'long', shade: 0.3, spread: 0.6, seed: k + 9, paint: veined({ root: hex('#8c4318'), body: hex('#b8621f'), seed: k }) });
  }
  return cutOut(pic, 1.6);
}

/** A tulip seen from the side, its three front petals over the back ones. */
function tulip(pic, x, y, s, { turn = 0, colours = ['#8f1f22', '#c8312c', '#e2604a'], seed = 1, open = 1 } = {}) {
  const [root, body, tip] = colours.map(hex);
  const at = (u, v) => [x + (u * Math.cos(turn) - v * Math.sin(turn)) * s, y + (u * Math.sin(turn) + v * Math.cos(turn)) * s];
  const parts = [
    [-3.4, -20, 0.6, 9, 0.8], [3.6, -20.5, -0.6, 9, 0.8],
    [-8.6 * open, -19, -9.6, 10.5, 1], [8.6 * open, -19, 9.6, 10.5, 1], [0, -21.5, 0, 13, 1.06],
  ];
  parts.forEach(([u, v, b, wide, bright], k) =>
    petal(pic, {
      line: [at(u * 0.12, 0), at(b, -10), at(u, v)],
      wide: wide * s,
      kind: 'long',
      seed: seed * 10 + k,
      shade: 0.26,
      spread: 1.2 * s,
      paint: veined({ root: root.map((c) => c * bright), body: body.map((c) => c * bright), tip: tip.map((c) => c * bright), seed: seed + k }),
    }),
  );
  return pic;
}

/** Three mountain tulips. */
function tulips() {
  const pic = new Picture();
  const green = { light: '#8aa66a', dark: '#446341' };
  stem(pic, [[50, 34], [49, 66], [51, 98]], 2.4, { ...green, seed: 1 });
  stem(pic, [[25, 48], [32, 74], [48, 98]], 2.2, { ...green, seed: 2 });
  stem(pic, [[76, 46], [70, 74], [54, 98]], 2.2, { ...green, seed: 3 });
  leaf(pic, [49, 98], [10, 66], 10, { ...green, bow: 0.22, seed: 4 });
  leaf(pic, [54, 98], [91, 68], 10, { ...green, bow: -0.22, seed: 5 });
  leaf(pic, [51, 98], [62, 56], 8.6, { ...green, bow: -0.12, seed: 6 });
  tulip(pic, 25, 50, 1.12, { turn: -0.26, seed: 2 });
  tulip(pic, 76, 48, 1.12, { turn: 0.24, seed: 3 });
  tulip(pic, 50, 37, 1.38, { turn: 0.02, seed: 1 });
  return cutOut(pic, 1.6);
}

/** A few heads of tiny flowers on branching threads: `heads` says where they end. */
function breath(pic, foot, heads, { seed = 1, size = 1, green = ['#8d9a78', '#5a6a4c'], white = '#fbf7ec' } = {}) {
  const r = rng(seed);
  const threads = drawn((g) => {
    for (const [x, y] of heads) {
      const knee = [lerp(foot[0], x, 0.62), lerp(foot[1], y, 0.55)];
      g.strokeStyle = green[1];
      g.lineWidth = 0.62 * size;
      g.beginPath();
      g.moveTo(...foot);
      g.quadraticCurveTo(...knee, x, y);
      g.stroke();
    }
  }, pic.w, pic.h);
  pic.paste(threads);
  const all = [];
  for (const [x, y] of heads) {
    const many = 17;
    for (let k = 0; k < many; k++) {
      const a = r() * Math.PI * 2;
      const far = Math.sqrt(r()) * 8.2 * size;
      all.push([x + Math.cos(a) * far, y + Math.sin(a) * far * 0.9, x, y + 3 * size, (1.05 + r() * 0.75) * size, r()]);
    }
  }
  pic.paste(
    drawn((g) => {
      g.strokeStyle = green[0];
      g.lineWidth = 0.34 * size;
      for (const [x, y, fx, fy] of all) {
        g.beginPath();
        g.moveTo(fx, fy);
        g.quadraticCurveTo((fx + x) / 2, (fy + y) / 2 - 1, x, y);
        g.stroke();
      }
      const w = hex(white);
      for (const [x, y, , , s, t] of all) {
        // Each is a small ruffled ball of petals.
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * Math.PI * 2 + t * 6;
          const up = 0.86 + 0.14 * clamp(0.5 - (Math.cos(a) + Math.sin(a)) * 0.45);
          g.fillStyle = css(w.map((c) => c * up));
          g.beginPath();
          g.ellipse(x + Math.cos(a) * s * 0.56, y + Math.sin(a) * s * 0.56, s * 0.58, s * 0.4, a, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = css(w.map((c) => c * 0.88));
        g.beginPath();
        g.arc(x + s * 0.08, y + s * 0.1, s * 0.3, 0, Math.PI * 2);
        g.fill();
      }
    }, pic.w, pic.h),
  );
  return pic;
}

/** Baby's breath taped on a torn piece of the newspaper. */
function breathNews() {
  const m = mask(shape([[14, 10], [34, 7], [56, 12], [80, 8], [90, 26], [86, 48], [91, 70], [84, 92], [60, 89], [40, 94], [16, 90], [10, 68], [14, 46], [9, 28]]));
  const light = paperLight({ seed: 172, tooth: 0.9, hills: 1.1 });
  const pic = scrap(new Picture(), torn(m, { seed: 91, rough: 1.2, rim: [0.2, 1.9] }), printing(turned(4, (g) => columns(g, { x: -8, y: -4, w: 120, h: 112, from: 6, heads: ['Dinya gulek e', 'Roj baş!', 'Zimanê şîrîn'] })), newsprint, 173), light).shade();
  breath(pic, [52, 84], [[33, 28], [50, 19], [67, 27], [41, 38], [59, 37], [77, 40], [24, 43], [50, 50]], { seed: 5, size: 1.12 });
  return layTape(pic, { x: 52, y: 72, long: 32, wide: 8.4, turn: -7, seed: 34, teeth: 5 }, { colour: hex('#d9b98a'), strong: 0.9 });
}

/** Paper wrapped round a bouquet: `front` is the folded sheet's outline, its folds shading it. */
function wrap(pic, outline, colour, light, { folds = [], seed = 1, cut = false } = {}) {
  const tear = torn(mask(shape(outline)), cut ? { seed, rough: 0.05, fine: 0.05, rim: [0, 0.03], ragged: 0 } : { seed, rough: 0.5, fine: 0.25, rim: [0.1, 0.8], ragged: 0.4 });
  const under = soft(tear.all, 2);
  pic.lay((i) => under[i] * 0.3 * (pic.a[i] > 0.3 ? 1 : 0), hex('#2c2117'));
  return scrap(pic, tear, (x, y, i) => {
    const c = typeof colour === 'function' ? colour(x, y, i) : colour;
    let l = 1;
    for (const [ax, ay, bx, by, deep] of folds) {
      const [dx, dy] = [bx - ax, by - ay];
      const len = Math.hypot(dx, dy);
      const off = ((x - ax) * dy - (y - ay) * dx) / len;
      const along = ((x - ax) * dx + (y - ay) * dy) / (len * len);
      if (along < -0.05 || along > 1.05) continue;
      l -= deep * Math.exp(-Math.max(0, off) * 0.36) * (off > 0 ? 1 : 0);
      l += deep * 0.3 * Math.exp(-Math.max(0, -off) * 0.5) * (off <= 0 ? 1 : 0);
    }
    return c.map((v) => v * l);
  }, light);
}

/** A ribbon's bow with its two ends: flat paint, its folds brushed on in a darker and a lighter tone. */
export function bow(pic, x, y, s, { light = '#c08e6c', body = '#a56b4c', dark = '#70422e', seed = 1 } = {}) {
  const at = (u, v) => [x + u * s, y + v * s];
  const [l, b, d] = [light, body, dark].map(hex);
  // Folds start at the knot and run out before the ribbon's end.
  const folded = (k, base = b, reach = 0.6) => {
    const n = noise(k * 7 + seed);
    return (t, q) => {
      const waver = n(t * 3, k) * 0.14;
      const fold = (at0, wide, long) => step(wide, wide * 0.35, Math.abs(q - at0 * (0.4 + t) - waver)) * step(long, long - 0.16, t + n(q * 6, 4) * 0.1);
      const c = blend(base, l, fold(-0.34, 0.13, reach + 0.14) * 0.85);
      return blend(c, d, Math.max(fold(0.12, 0.08, reach), fold(0.52, 0.09, reach - 0.14)) * 0.8);
    };
  };
  const tail = (line, k, base) => petal(pic, { line: line.map(([u, v]) => at(u, v)), wide: 9 * s, kind: 'band', notch: 0.12, seed: k, paint: folded(k, base, 0.5), spread: s });
  tail([[0.6, 1], [6.4, 13], [14, 27]], 4);
  tail([[-0.6, 1], [-6.4, 13], [-15, 26]], 5);
  for (const side of [-1, 1]) {
    const loop = (points) => points.map(([u, v]) => at(side * u, v));
    petal(pic, { line: loop([[0.5, 0], [13, -7], [25, -4]]), wide: 17 * s, kind: 'loop', seed: 7 + side, paint: folded(9 + side), spread: 1.2 * s });
    // The loop is open towards its far end, and its inside is in shade.
    const inside = noise(seed + 40 + side);
    petal(pic, { line: loop([[7.6, -3], [15, -6], [22.4, -4.2]]), wide: 9.4 * s, kind: 'loop', shade: 0, seed: 20 + side, paint: (t, q) => blend(d, b, step(0.1, 0.3, inside(t * 2, q * 3)) * 0.3) });
  }
  const crease = (t, q) => blend(b, d, step(0.16, 0.06, Math.abs(q - 0.42 + (t - 0.5) * 0.3)) * step(0.9, 0.7, t) * 0.7);
  petal(pic, { line: [at(-3.6, 0.2), at(0, -0.2), at(3.6, 0.2)], wide: 9.6 * s, kind: 'knot', seed: 8, paint: (t, q) => blend(crease(q * 0.5 + 0.5, t * 2 - 1), l, step(0.3, 0.12, Math.abs(t - 0.3)) * 0.6), spread: s });
  return pic;
}

/** A satin bow. */
function ribbon() {
  return cutOut(bow(new Picture(), 50, 39, 1.62, { seed: 3 }), 1.6);
}

/** A bunch of daisies in brown paper, cut out with a white edge. */
function bouquetDaisies() {
  const pic = new Picture();
  const r = rng(6);
  const green = { light: '#8aa564', dark: '#4a6a3b' };
  for (const [x, y] of [[24, 24], [78, 26], [14, 40], [88, 42], [50, 9], [36, 13], [66, 12]]) leaf(pic, [50, 66], [x, y], 6, { ...green, bow: (r() - 0.5) * 0.2, seed: Math.round(x) });
  const heads = [[30, 28, 11], [70, 27, 11.5], [50, 20, 12], [20, 42, 10], [82, 43, 10], [41, 38, 12.5], [62, 41, 12.5], [32, 50, 10.5], [73, 53, 9.6], [51, 53, 11]];
  heads.forEach(([x, y, s], k) => daisy(pic, x, y, s, { count: 15, seed: 21 + k, turn: k, core: 0.33, squash: 0.94 }));
  const light = paperLight({ seed: 181, tooth: 1, hills: 0.7, fibres: 1.1 });
  wrap(pic, [[14, 47], [30, 58], [46, 62], [66, 60], [87, 46], [78, 66], [63, 84], [60, 97], [41, 97], [38, 84], [24, 66]], hex('#c99f6d'), light, { cut: true, seed: 4, folds: [[18, 50, 48, 88, 0.16], [84, 50, 53, 88, -0.14], [34, 60, 46, 90, 0.1], [66, 62, 55, 90, 0.1]] });
  bow(pic, 50, 80, 0.5, { light: '#f6eee0', body: '#e4d5bd', dark: '#a98f6d', seed: 5 });
  return cutOut(pic, 1.5);
}

/** Flowers from the hills wrapped in a page of the newspaper. */
function bouquetNews() {
  const pic = new Picture();
  const r = rng(14);
  const green = { light: '#93a86c', dark: '#50693f' };
  const light = paperLight({ seed: 191, tooth: 0.8, hills: 1.1 });
  const page = (turn, from) => printing(turned(turn, (g) => columns(g, { x: -12, y: -6, w: 130, h: 120, size: 1.7, wide: 18, from })), newsprint, 192 + from);
  // The page's far side stands up behind the flowers.
  wrap(pic, [[16, 40], [28, 26], [50, 30], [72, 24], [86, 38], [74, 70], [30, 72]], page(24, 9), light, { seed: 93 });
  for (let k = 0; k < 22; k++) {
    const a = -Math.PI / 2 + (k / 21 - 0.5) * 2.1;
    const far = 40 + r() * 15;
    leaf(pic, [50, 66], [50 + Math.cos(a) * far, 62 + Math.sin(a) * far], 2.6 + r() * 1.8, { ...green, bow: (r() - 0.5) * 0.24, seed: k + 1, kind: 'long' });
  }
  breath(pic, [50, 62], [[20, 32], [80, 30], [38, 12], [64, 11]], { seed: 9, size: 0.86 });
  const poppy = (x, y, s, seed) => bloom(pic, x, y, s, { count: 5, seed, root: '#7a1518', body: '#cf3a2c', tip: '#e8684a', wide: 1.25, core: '#2d2320', coreSize: 0.2, notch: 0.12, squash: 0.92, turn: seed });
  const blue = (x, y, s, seed) => bloom(pic, x, y, s, { count: 11, seed, root: '#33457f', body: '#5470b4', tip: '#87a0d4', kind: 'petal', wide: 1, core: '#2c3666', coreSize: 0.24, turn: seed });
  const pink = (x, y, s, seed) => bloom(pic, x, y, s, { count: 5, seed, root: '#f3dcc0', body: '#e59a9c', tip: '#f1bdb6', wide: 1.12, turn: seed, notch: 0.1 });
  blue(29, 30, 7.4, 3);
  pink(58, 16, 7.8, 4);
  blue(74, 40, 7.6, 6);
  daisy(pic, 44, 25, 9, { count: 15, seed: 31, core: 0.32 });
  poppy(67, 29, 9.8, 2);
  pink(31, 45, 8.6, 7);
  daisy(pic, 66, 49, 8.6, { count: 15, seed: 33, core: 0.32 });
  poppy(48, 43, 10.6, 5);
  blue(21, 45, 5.8, 8);
  pink(81, 52, 6, 9);
  wrap(pic, [[13, 50], [30, 53], [47, 60], [58, 57], [88, 53], [76, 71], [62, 86], [63, 98], [40, 98], [40, 86], [26, 70]], page(-17, 2), light, { seed: 95, folds: [[20, 52, 50, 92, 0.2], [85, 54, 52, 92, -0.18], [47, 60, 52, 92, 0.13]] });
  bow(pic, 51, 83, 0.46, { light: '#d2664e', body: '#b03a30', dark: '#6b1d1c', seed: 6 });
  return cutOut(pic, 1.6);
}

/** Tulips, lilies of the valley and blue flowers in cream paper, painted. */
function bouquetPainted() {
  const pic = new Picture();
  const r = rng(24);
  const green = { light: '#9db07f', dark: '#5f7a55' };
  for (let k = 0; k < 16; k++) {
    const a = -Math.PI / 2 + (k / 15 - 0.5) * 2;
    const far = 42 + r() * 12;
    leaf(pic, [50, 64], [50 + Math.cos(a) * far, 62 + Math.sin(a) * far], 5 + r() * 3, { ...green, bow: (r() - 0.5) * 0.3, seed: k + 40 });
  }
  const rose = ['#d99a8c', '#efbfae', '#f9ddcd'];
  const cream = ['#d8c48e', '#f3e6c4', '#fbf5e4'];
  const red = ['#92282a', '#c6453c', '#e58169'];
  tulip(pic, 33, 32, 0.82, { turn: -0.3, colours: rose, seed: 11 });
  tulip(pic, 68, 31, 0.82, { turn: 0.28, colours: cream, seed: 12 });
  tulip(pic, 51, 27, 0.92, { turn: 0.03, colours: red, seed: 13 });
  // Lilies of the valley, bells down one side of a bent stalk.
  for (const [x, y, side] of [[20, 26, -1], [81, 25, 1]]) {
    const line = [[50 + side * 6, 60], [x - side * 6, y - 4], [x + side * 5, y + 8]];
    stem(pic, line, 0.9, { ...green, seed: 3, shade: 0.12 });
    for (let k = 0; k < 6; k++) {
      const [bx, by] = bend(line, 0.52 + k * 0.09);
      const s = 1.05 - k * 0.07;
      petal(pic, { line: [[bx, by], [bx + side * 1.2, by + 2.4 * s], [bx + side * 1.4, by + 5.6 * s]], wide: 4.7 * s, kind: 'petal', seed: k, shade: 0.24, paint: veined({ root: hex('#d8dcb4'), body: hex('#fbf8ec'), seed: k }) });
    }
  }
  const blue = (x, y, s, seed) => bloom(pic, x, y, s, { count: 5, seed, root: '#f0ead0', body: '#7f9cc0', tip: '#a9c0d8', wide: 1.15, turn: seed, core: '#d9b24a' });
  for (const [x, y, s, k] of [[41, 40, 5.6, 1], [59, 42, 5.6, 2], [27, 46, 5, 3], [74, 45, 5.2, 4], [50, 50, 6, 5], [36, 53, 4.6, 6], [66, 54, 4.6, 7]]) blue(x, y, s, k);
  const light = paperLight({ seed: 201, tooth: 0.9, hills: 0.7 });
  const mottle = fbm(202, 4);
  const colour = (x, y) => blend(hex('#f3e7cf'), hex('#e6d2ae'), 0.5 + 0.6 * mottle(x * 0.06, y * 0.06));
  wrap(pic, [[15, 46], [33, 55], [50, 62], [66, 55], [86, 45], [77, 66], [62, 84], [64, 97], [38, 97], [39, 84], [24, 66]], colour, light, { cut: true, seed: 6, folds: [[18, 49, 49, 88, 0.15], [84, 48, 52, 88, -0.14], [50, 62, 51, 90, 0.12], [30, 58, 45, 90, 0.08]] });
  bow(pic, 50.5, 82, 0.56, { light: '#cfd9cf', body: '#93aaa0', dark: '#50685f', seed: 7 });
  return cutOut(pic, 1.6);
}

export const FLORA = { daisyPrint, lily, tulips, bouquetNews, bouquetPainted, bouquetDaisies, breathNews, ribbon };
