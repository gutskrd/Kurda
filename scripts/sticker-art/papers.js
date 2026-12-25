// What the papers feel like: each texture is the shade its surface throws, as one see-through layer that suits any colour
// of paper, and some have a second layer of their own colours (pressed petals, clouds).
import { Picture, blend, clamp, field, fbm, hex, lit, noise, rng, step } from './kit.js';
import { leaf, petal, veined } from './flora.js';

/** A page in pixels; it is laid over a paper to cover it. */
export const PAGE = { w: 720, h: 1280 };
const { w, h } = PAGE;
/** Pixels to a unit here, so a page is 100 units wide. */
const P = w / 100;
const at = (paint) => field((x, y) => paint((x * 9.6) / P, (y * 9.6) / P), w, h);

/** From light on a surface to the shade alone: darker where it turns away, and never lighter than the paper. */
function shades(light, { deep = 0.2, rest = 0.3 } = {}) {
  return light.map((l) => clamp((1 - l) * 0.5 + rest * 0.12, 0, 1) * (deep / 0.2));
}

/** Cold-pressed watercolour paper: a close, low tooth, the same all over. */
function rough() {
  const bump = fbm(301, 3, 0.55);
  const fine = fbm(302, 2, 0.6);
  return shades(lit(at((x, y) => bump(x * 1.15, y * 1.15) * 0.62 + fine(x * 2.6, y * 2.6) * 0.3), 0.4, w, h), { deep: 0.17 });
}

/** Handmade paper: a soft, even pulp with nothing lying in it. */
function handmade() {
  const pulp = fbm(312, 4, 0.62);
  return shades(lit(at((x, y) => pulp(x * 0.95, y * 0.95) * 0.75), 0.4, w, h), { deep: 0.17 });
}

/** Linen: threads over and under, some thicker than others. */
function linen() {
  const thick = noise(331);
  const worn = fbm(332, 4, 0.6);
  return at((x, y) => {
    const each = 0.94;
    const [u, v] = [x / each + thick(y * 0.06, 3) * 0.25, y / each + thick(x * 0.06, 9) * 0.25];
    const over = (Math.floor(u) + Math.floor(v)) % 2 === 0;
    const across = Math.abs((((over ? v : u) % 1) + 1) % 1 - 0.5) * 2;
    const along = Math.abs((((over ? u : v) % 1) + 1) % 1 - 0.5) * 2;
    const thread = thick(over ? Math.floor(v) * 3.7 : 50 + Math.floor(u) * 3.7, 0.5) * 0.3;
    return clamp(0.045 + across ** 3 * 0.15 + along ** 4 * 0.1 + thread * 0.16 + worn(x * 0.4, y * 0.4) * 0.05);
  });
}

/** Brown wrapping paper: small soft specks of pulp, and faint bands along it. */
function fibre() {
  const band = noise(341);
  const pulp = fbm(342, 4, 0.66);
  const speck = noise(343);
  const where = noise(344);
  return at((x, y) => {
    const dot = step(0.5, 0.78, speck(x * 0.9, y * 1.5)) * step(-0.1, 0.4, where(x * 0.4, y * 0.4));
    return clamp(0.085 + pulp(x * 1.2, y * 1.2) * 0.06 + band(2, y * 0.22) * 0.02 + dot * 0.22);
  });
}

/** Petals, leaves and small flowers pressed into handmade paper, thickest along its edges. */
function pressed() {
  // Drawn in the kit's units on a canvas as wide as a sticker's, then made as big as the page.
  const pic = new Picture(960, Math.round((960 * h) / w));
  const tall = (100 * h) / w;
  const r = rng(351);
  const tints = [['#d9a7a0', '#ecc9bf'], ['#c98f5e', '#e6bd8c'], ['#8f95b8', '#b9bdd6'], ['#e2c27c', '#f1dfae'], ['#c4756a', '#dfa396']];
  for (let k = 0; k < 74; k++) {
    // The middle stays bare, for words.
    const edge = r() < 0.86;
    const x = edge ? (r() < 0.5 ? r() ** 1.6 * 17 : 100 - r() ** 1.6 * 17) : r() * 100;
    const y = edge ? r() * tall : r() < 0.5 ? r() ** 1.5 * 14 : tall - r() ** 1.5 * 14;
    const a = r() * Math.PI * 2;
    const long = 2 + r() * 4.4;
    const to = [x + Math.cos(a) * long, y + Math.sin(a) * long];
    const kind = r();
    if (kind < 0.62) {
      const [root, body] = tints[Math.floor(r() * tints.length)];
      petal(pic, { line: [[x, y], [(x + to[0]) / 2 + (r() - 0.5) * 2, (y + to[1]) / 2 + (r() - 0.5) * 2], to], wide: long * (0.42 + r() * 0.36), kind: r() < 0.5 ? 'petal' : 'round', shade: 0, seed: k, paint: veined({ root: hex(root), body: hex(body), lines: 3, line: 0.1, long: 0.9, seed: k }) });
    } else if (kind < 0.88) leaf(pic, [x, y], to, long * 0.34, { bow: (r() - 0.5) * 0.4, light: '#a9b185', dark: '#8c9668', seed: k });
    else {
      for (let j = 0; j < 5; j++) {
        const b = a + (j / 5) * Math.PI * 2;
        petal(pic, { line: [[x, y], [x + Math.cos(b) * 0.9, y + Math.sin(b) * 0.9], [x + Math.cos(b) * 1.9, y + Math.sin(b) * 1.9]], wide: 1.5, kind: 'round', shade: 0, seed: k + j, paint: () => hex('#a9aecb') });
      }
    }
  }
  // Pressed under the pulp: paler than they grew.
  const veil = fbm(352, 3);
  for (let i = 0; i < pic.a.length; i++) pic.a[i] *= 0.74 + 0.2 * veil((i % pic.w) * 0.01, Math.floor(i / pic.w) * 0.01);
  return pic;
}

/** Soft clouds painted on cloth. */
function clouds() {
  const pic = new Picture(w, h);
  const puff = fbm(361, 5, 0.52);
  const body = fbm(362, 3, 0.5);
  const dry = fbm(363, 3, 0.7);
  const banks = [[16, 14, 26, 9], [84, 34, 30, 11], [12, 66, 24, 9], [92, 92, 26, 10], [22, 122, 30, 11], [78, 152, 32, 11], [10, 170, 22, 8]];
  const cover = at((x, y) => {
    let c = 0;
    for (const [cx, cy, rx, ry] of banks) {
      const [u, v] = [(x - cx) / rx, (y - cy) / ry];
      // Flat below, heaped above.
      const d = 1 - Math.hypot(u, v > 0 ? v * 1.7 : v) + puff(x * 0.075, y * 0.1 + cx) * 0.62 + body(x * 0.03, y * 0.03) * 0.2;
      c = Math.max(c, step(0.12, 0.72, d));
    }
    return c * (0.66 + 0.16 * dry(x * 1.6, y * 1.6));
  });
  return pic.lay(cover, (x, y, i) => blend(hex('#f1ead9'), hex('#fffdf6'), clamp(cover[i] * 1.2)));
}

/** Old paper: brown towards its edges, with stains, spots, and the ring a glass of tea left. */
function aged() {
  const pic = new Picture(w, h);
  const slow = fbm(371, 4);
  const spots = fbm(372, 2, 0.5);
  const fine = fbm(373, 4, 0.62);
  const cover = at((x, y) => {
    const edge = Math.min(x, 100 - x, y, (100 * h) / w - y) + slow(x * 0.07, y * 0.07) * 7;
    const rim = step(17, -2, edge) ** 1.7 * 0.5;
    const cloud = step(0.05, 0.6, slow(x * 0.035 + 9, y * 0.035)) * 0.16;
    const spot = step(0.44, 0.6, spots(x * 0.3, y * 0.3)) * 0.12;
    const out = Math.hypot(x - 79, y - 150) - 11.4 + slow(x * 0.1, y * 0.1) * 0.7;
    const ring = step(0.62, 0, Math.abs(out)) * (0.16 + 0.1 * slow(x * 0.12, y * 0.12)) + step(0.4, -5, out) * 0.05;
    return clamp((rim + cloud + spot + Math.max(0, ring)) * (0.86 + 0.24 * fine(x * 0.5, y * 0.5)));
  });
  return pic.lay(cover, (x, y, i) => blend(hex('#b5803f'), hex('#6d4420'), clamp(cover[i] * 1.5)));
}

/** A school board after the sponge: wide sweeps of chalk dust. */
function chalk() {
  const pic = new Picture(w, h);
  const r = rng(381);
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  const g = c.getContext('2d');
  g.lineCap = 'butt';
  for (let k = 0; k < 34; k++) {
    const [x, y] = [(r() * 120 - 10) * P, r() * h];
    const [long, wide, bow] = [(60 + r() * 70) * P, (11 + r() * 9) * P, (r() - 0.5) * 46 * P];
    const turn = -0.35 + (r() - 0.5) * 0.7;
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    // A sponge leaves broad bands side by side, faint at the ends of its sweep.
    for (let j = 0; j < 22; j++) {
      const off = (j / 22 - 0.5) * wide;
      const faint = (0.012 + r() * 0.03) * (1 - Math.abs(j / 11 - 1) ** 3);
      const run = g.createLinearGradient(-long / 2, 0, long / 2, 0);
      for (const [at, much] of [[0, 0], [0.3, 1], [0.7, 0.8], [1, 0]]) run.addColorStop(at, `rgba(0,0,0,${faint * much})`);
      g.strokeStyle = run;
      g.lineWidth = (wide / 22) * (1.2 + r() * 1.6);
      g.beginPath();
      g.moveTo(-long / 2 + r() * 5 * P, off);
      g.quadraticCurveTo(0, off + bow, long / 2 - r() * 5 * P, off);
      g.stroke();
    }
    g.restore();
  }
  const { data } = g.getImageData(0, 0, w, h);
  const dust = fbm(382, 5, 0.6);
  const grain = noise(383);
  const cover = at((x, y) => clamp(0.045 + dust(x * 0.04, y * 0.04) * 0.07));
  return pic.lay((i, x, y) => clamp((cover[i] + (data[i * 4 + 3] / 255) * 0.9) * (0.92 + 0.2 * grain(x * 1.6, y * 1.6))), hex('#f4f1e6'));
}

/** Small flecks of colour let into the sheet. */
function flecks() {
  const r = rng(391);
  const pic = new Picture(w, h);
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  const g = c.getContext('2d');
  for (let k = 0; k < 760; k++) {
    g.fillStyle = ['#e9e2d2', '#d98f8a', '#8fb0c9', '#e7c069'][Math.floor(r() * 4)];
    g.beginPath();
    g.ellipse(r() * w, r() * h, (0.22 + r() * 0.24) * P, (0.18 + r() * 0.2) * P, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  return pic.paste(c, { cover: (s) => s * 0.86 });
}

/** The shades the textures throw, and the pictures that lie on some in colours of their own. */
export const SHADES = { rough, handmade, linen, fibre };
export const COLOURS = { petals: pressed, clouds, aged, chalk, flecks };
