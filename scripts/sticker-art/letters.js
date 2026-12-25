// Setting words: every line is measured and sized to the room it has, and words that would leave their paper stop the work.
import { Picture, U, clamp, depth, field, hex, mask, noise, paperLight, printed, step } from './kit.js';

export const INK = hex('#23211f');

/** Writes lines of words; `y` is the first one's foot. */
export const write = (lines, { font, size = 20, x = 50, y = 50, lead = size * 1.2, align = 'center', track = 0, weight = 400, rtl = false }) => (g) => {
  g.save();
  g.translate(x, y);
  g.direction = rtl ? 'rtl' : 'ltr';
  g.textAlign = align;
  g.letterSpacing = `${track}px`;
  for (const [i, line] of [lines].flat().entries()) {
    g.font = `${weight} ${size}px ${font}`;
    g.fillText(line, 0, i * lead);
  }
  g.restore();
};

const SEEN = 5;
const ROOM = 150;
/** The box that what is drawn fills, wherever it lands. */
function boxOf(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = (100 + ROOM * 2) * SEEN;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.scale(SEEN, SEEN);
  g.translate(ROOM, ROOM);
  g.lineCap = g.lineJoin = 'round';
  draw(g);
  const { data } = g.getImageData(0, 0, c.width, c.height);
  let [ax, ay, bx, by] = [c.width, c.width, -1, -1];
  for (let y = 0, i = 3; y < c.height; y++) {
    for (let x = 0; x < c.width; x++, i += 4) {
      if (data[i] < 40) continue;
      if (x < ax) ax = x;
      if (x > bx) bx = x;
      if (y < ay) ay = y;
      if (y > by) by = y;
    }
  }
  return { x: ax / SEEN - ROOM, y: ay / SEEN - ROOM, w: (bx - ax + 1) / SEEN, h: (by - ay + 1) / SEEN };
}

/** The same drawing, as large as the box x, y, w, h holds, in its middle; `turn` leans it first. */
export function fit(draw, { x, y, w, h, turn = 0 }) {
  const leant = (g) => {
    g.rotate((turn * Math.PI) / 180);
    draw(g);
  };
  const box = boxOf(leant);
  const s = Math.min(w / box.w, h / box.h);
  return (g) => {
    g.save();
    g.translate(x + w / 2, y + h / 2);
    g.scale(s, s);
    g.translate(-box.x - box.w / 2, -box.y - box.h / 2);
    leant(g);
    g.restore();
  };
}

/** Rows one under another, each as wide as `w`, `gap` apart, from x, y down. */
export function stack(rows, { x, y, w, gap }) {
  let at = y;
  const placed = rows.map((draw) => {
    const box = boxOf(draw);
    const h = (box.h * w) / box.w;
    at += h + gap;
    return fit(draw, { x, y: at - h - gap, w, h });
  });
  return (g) => placed.forEach((draw) => draw(g));
}

/** Prints words on a paper; `face` is where the paper is, and the words must keep `room` from its edge. */
export function ink(pic, draw, colour = INK, seed = 1, { face, room = 1.6, ...how } = {}) {
  const m = typeof draw === 'function' ? mask(draw) : draw;
  if (face) {
    const into = depth(face);
    for (let i = 0; i < m.length; i++) {
      if (m[i] > 0.3 && into[i] < room) throw new Error(`Words come within ${into[i].toFixed(1)} of their paper's edge at ${((i % pic.w) / U).toFixed(0)}, ${(i / pic.w / U).toFixed(0)}.`);
    }
  }
  return pic.lay(printed(m, seed, { strength: 0.96, worn: 0.14, uneven: 0.08, ...how }), colour);
}

/** Paper cut with scissors round what is on it: as far away as `wide`, bridging what is nearer together than `close`. */
export function cutRound(pic, m, colour, { wide = 3.6, close = 6, seed = 1, light = paperLight({ seed, tooth: 0.8, hills: 0.5, fibres: 0.1 }) } = {}) {
  // Worked out with room all round, so the picture's own edge never counts as paper.
  const pad = Math.ceil((wide + close + 2) * U);
  const [pw, ph] = [pic.w + pad * 2, pic.h + pad * 2];
  const roomy = new Float32Array(pw * ph);
  for (let y = 0; y < pic.h; y++) roomy.set(m.subarray(y * pic.w, (y + 1) * pic.w), (y + pad) * pw + pad);
  const far = depth(depth(roomy, pw, ph).map((v) => (v > -wide - close ? 1 : 0)), pw, ph);
  const reach = new Float32Array(m.length);
  for (let y = 0; y < pic.h; y++) reach.set(far.subarray((y + pad) * pw + pad, (y + pad) * pw + pad + pic.w), y * pic.w);
  const hand = noise(seed * 7 + 3);
  const cover = new Float32Array(m.length);
  for (let i = 0; i < m.length; i++) {
    if (reach[i] < close - 2) continue;
    cover[i] = step(-0.07, 0.07, reach[i] - close + hand(((i % pic.w) / U) * 0.09, (Math.floor(i / pic.w) / U) * 0.09) * 0.45);
  }
  pic.lay(cover, (x, y, i) => (typeof colour === 'function' ? colour(x, y, i) : colour).map((c) => c * light[i]));
  return cover;
}

/** Words written on a paper of their own, cut out round them. */
export function cutWords(draw, { box = { x: 9, y: 9, w: 82, h: 82 }, turn = 0, paper, colour = INK, seed, wide = 3.4, close = 6, light, ...how }) {
  const pic = new Picture();
  const words = mask(fit(draw, { ...box, turn }));
  cutRound(pic, words, paper, { wide, close, seed, ...(light && { light }) });
  return ink(pic, words, colour, seed + 1, how);
}

/** The light on cloth: threads over and under. */
export function weave({ each = 1.1, strong = 0.16, seed = 1 } = {}) {
  const thick = noise(seed);
  return field((x, y) => {
    const [u, v] = [x / each + thick(y * 0.12, 3) * 0.4, y / each + thick(x * 0.12, 9) * 0.4];
    const over = (Math.floor(u) + Math.floor(v)) % 2 === 0;
    const across = Math.abs(((((over ? v : u) % 1) + 1) % 1) - 0.5) * 2;
    return clamp(1.04 - across ** 2 * strong - (over ? 0 : strong * 0.3) + thick(Math.floor(u) * 3.1, Math.floor(v) * 3.1) * strong * 0.35, 0, 1.2);
  });
}

/** What is drawn about 0, 0 put at x, y, turned and sized. */
export const put = (draw, { x = 50, y = 50, turn = 0, s = 1 } = {}) => (g) => {
  g.save();
  g.translate(x, y);
  g.rotate((turn * Math.PI) / 180);
  g.scale(s, s);
  draw(g);
  g.restore();
};

export const HEART = 'M0 10 C-15 -1 -10 -14 0 -6 C10 -14 15 -1 0 10Z';
export const filled = (d) => (g) => g.fill(new Path2D(d));
