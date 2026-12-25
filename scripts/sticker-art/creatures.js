// Animals cut out of grainy painted paper, piece laid on piece, with a few dry strokes of the brush: no hair by hair, no
// roundness, the way a hand would make them for a scrapbook.
import { Picture, U, blend, clamp, crayon, depth, drawn, fbm, hex, lerp, mask, noise, printed, rng, soft, step } from './kit.js';
import { cutOut } from './flora.js';

/** A path in units, filled. */
const filled = (d, place) => (g) => {
  place?.(g);
  g.fill(new Path2D(d));
};

/** Puts what is drawn after it at x, y, turned and sized; `flip` mirrors it. */
const placed = (x, y, turn = 0, s = 1, flip = 1) => (g) => {
  g.translate(x, y);
  g.rotate((turn * Math.PI) / 180);
  g.scale(s * flip, s);
};

/** Lays one piece of painted paper: a clean cut with a hand's small wander, the paint's grain, and a thin shade under it. */
function piece(pic, draw, colour, { seed = 1, shade = 0.2, grain = 1, clip } = {}) {
  const { w, h } = pic;
  const m = mask(draw);
  // Only the box it stands in is worked on.
  let [ax, ay, bx, by] = [w, h, -1, -1];
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (m[i] < 0.01) continue;
      if (x < ax) ax = x;
      if (x > bx) bx = x;
      if (y < ay) ay = y;
      if (y > by) by = y;
    }
  }
  const cover = new Float32Array(w * h);
  if (bx < 0) return cover;
  const room = Math.ceil(U * 1.2);
  [ax, ay, bx, by] = [Math.max(0, ax - room), Math.max(0, ay - room), Math.min(w - 1, bx + room), Math.min(h - 1, by + room)];
  const [bw, bh] = [bx - ax + 1, by - ay + 1];
  const box = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) box.set(m.subarray((ay + y) * w + ax, (ay + y) * w + bx + 1), y * bw);
  const d = depth(box, bw, bh);
  const wander = noise(seed * 13 + 1);
  for (let y = 0, k = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++, k++) {
      const v = d[k];
      if (v < -1) continue;
      const i = (ay + y) * w + ax + x;
      cover[i] = (v > 1 ? 1 : step(-0.07, 0.07, v + wander(((ax + x) / U) * 0.42, ((ay + y) / U) * 0.42) * 0.22)) * (clip ? clip[i] : 1);
    }
  }
  if (shade) {
    const under = soft(cover, 0.75);
    const [dx, dy] = [Math.round(0.2 * U), Math.round(0.45 * U)];
    const before = pic.a.slice();
    pic.lay((i) => (i >= dy * pic.w + dx ? under[i - dy * pic.w - dx] * shade * before[i] : 0), hex('#2b1d12'));
  }
  const wash = fbm(seed * 7 + 3, 3);
  const tooth = fbm(seed * 11 + 5, 2, 0.75);
  const base = typeof colour === 'string' ? hex(colour) : colour;
  pic.lay(cover, (x, y) => {
    const c = typeof base === 'function' ? base(x, y) : base;
    // Paint dries unevenly and leaves the paper's tooth showing in specks.
    const speck = step(0.4, 0.62, tooth(x * 3.4, y * 3.4)) * 0.1 - step(0.44, 0.66, -tooth(x * 3.1 + 40, y * 3.1)) * 0.11;
    return c.map((v) => v * (1 + (wash(x * 0.07, y * 0.07) * 0.07 + speck) * grain));
  });
  return cover;
}

/** Dry strokes of a brush along paths. */
function strokes(pic, paths, colour, wide, { seed = 1, place, dense = 0.5, clip, strong = 0.95 } = {}) {
  const m = mask((g) => {
    place?.(g);
    g.lineWidth = wide;
    for (const d of [paths].flat()) g.stroke(new Path2D(d));
  });
  const dry = crayon(m, seed + 50, { dense });
  return pic.lay((i, x, y) => dry(i, x, y) * strong * (clip ? clip[i] : 1), hex(colour));
}

/** Small round marks: eyes, spots, freckles. */
const dots = (pic, list, colour, place) =>
  pic.paste(
    drawn((g) => {
      place?.(g);
      g.fillStyle = colour;
      for (const [x, y, rx, ry = rx, turn = 0] of list) {
        g.beginPath();
        g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
        g.fill();
      }
    }),
  );

/** A goose with a red kerchief. */
function goose() {
  const pic = new Picture();
  const leg = 'M-1.7 -13 L1.7 -13 L1.5 -1.2 C4 0 5.4 1.6 6 3.4 C3.8 3.2 2.6 3.4 1.6 4.6 C0.4 3.4 -0.8 3.4 -2.4 4.6 C-3.4 3.4 -5.4 3.2 -7.4 3.8 C-6.2 1.6 -4 0.2 -1.5 -1.2 Z';
  piece(pic, filled(leg, placed(46, 91.5, 3)), '#dd852c', { seed: 2, shade: 0 });
  piece(pic, filled(leg, placed(60, 90, -4)), '#e59236', { seed: 3, shade: 0 });
  const body = piece(
    pic,
    filled('M22.5 25 C24 35 23.5 43 20.5 51 C15.5 63 21 77 36 81.5 C52 86 71 82 79.5 71 C85 63.5 89 54 94.5 44.5 C85 49 72 52.5 60 50 C48 47.5 42 42 40.5 33 C39.6 27 41 22 38.6 16.5 C35 8.6 23.6 9 21.8 18 C21.4 20.4 22 22.6 22.5 25 Z'),
    '#f1eee6',
    { seed: 4, shade: 0 },
  );
  // Tail feathers and the breast's few strokes.
  strokes(pic, ['M80 57 C84 54 87 51 90 47.6', 'M77.6 62.6 C82 59 86 55 88.6 51.6', 'M28 66 C29 68.4 30.6 70.4 32.6 72', 'M25.6 59.6 C26 61.6 26.6 63 27.4 64.4'], '#a9b4ac', 0.95, { seed: 5, clip: body });
  piece(pic, filled('M41 55.6 C50 51.4 66 54 83 57.8 C80 61.6 77 63 73.6 63.2 C74.6 66.4 70.6 68.4 66.8 67.4 C66.4 71.4 60.4 72.8 56.4 70.4 C47.6 71 40.4 64.6 41 55.6 Z'), '#e2e2da', { seed: 6, shade: 0.24 });
  strokes(pic, ['M49 60.4 C55 62.6 64 63 72.6 62.6', 'M50.6 64.8 C55.6 67 61 67.6 66 67'], '#9daba3', 0.9, { seed: 7 });
  piece(pic, filled('M23.4 17.4 C17 16.8 11 18 6.4 21 C10.6 24.6 17.6 25.4 23.4 23.8 Z'), '#e08a2e', { seed: 8, shade: 0.14 });
  strokes(pic, 'M8.6 21.2 C13 21.8 17.6 21.6 22 20.8', '#6b4524', 0.7, { seed: 9 });
  dots(pic, [[29.2, 18.6, 1.25, 1.5]], '#26302e');
  // The kerchief: a band round the neck and its knot's two ends behind.
  piece(pic, filled('M40 38 C45 37 49 39.4 51.6 43.6 C47.6 43.6 44 44.6 41.4 46.6 Z'), '#8f2a24', { seed: 10, shade: 0.2 });
  piece(pic, filled('M22.4 34.6 C28.6 38.4 35.4 38.6 41 35.8 C42 38 42.8 39.8 44 41.4 C38 47.6 29.6 51.6 21.6 52.6 C20 47 21.6 40.6 22.4 34.6 Z'), '#b8392f', { seed: 11, shade: 0.24 });
  dots(pic, [[27, 40.6, 0.85], [33, 42.2, 0.85], [38.6, 40, 0.85], [25.4, 45.8, 0.85], [31, 47, 0.85], [36.4, 44.8, 0.85]], '#f3e6cc');
  return cutOut(pic, 1.7);
}

/** A bear and a lamb, toys sewn of felt, with their arms round each other. */
function friends() {
  const pic = new Picture();
  const [honey, dark, pale, wool, face] = ['#c08a52', '#a8713d', '#ecd3a8', '#f4ecdc', '#dcc3a4'];
  // The lamb's wool is a cloud's edge.
  const cloud = (cx, cy, rx, ry, count, puff, turn = 0) => (g) => {
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, turn, 0, Math.PI * 2);
    g.fill();
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + turn;
      g.beginPath();
      g.arc(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, puff, 0, Math.PI * 2);
      g.fill();
    }
  };
  // The bear's arm goes behind the lamb, who sits on the left; its paw comes round the far side.
  piece(pic, filled('M66 53 C58 53.4 50 56 42 60 L42 71 C50 70 58 70 64 71 Z'), honey, { seed: 45, shade: 0 });
  piece(pic, filled('M22 84 C22 79 32 78 34.4 83 C36 88.6 33.4 93 28 93 C23 93 21.6 88.6 22 84 Z'), face, { seed: 21, shade: 0 });
  piece(pic, filled('M37 85 C38 80 47.6 80.6 48.4 86 C48.8 91 46 94 42 94 C37.6 94 36.2 89.6 37 85 Z'), face, { seed: 22, shade: 0 });
  piece(pic, cloud(34.6, 71, 14.6, 14.4, 13, 4.3), wool, { seed: 23, shade: 0.2 });
  piece(pic, filled('M17.6 63 C20.4 61.8 24 62.6 26.8 64.4 C30 66.6 30 70.8 26.8 72.4 C23.6 73.8 19.4 73.8 16.6 72.6 C15.9 69.4 16.2 66 17.6 63 Z'), honey, { seed: 46, shade: 0.28 });
  strokes(pic, ['M28.2 67 L25.4 66.8', 'M28.2 69.8 L25.6 69.8'], dark, 0.7, { seed: 47 });
  // Bear, on the right.
  piece(pic, filled('M52 71 C52 58 60 51 69 51 C80 51 87 60 87 72 C87 84 80 91 69.4 91 C58 91 52 83 52 71 Z'), honey, { seed: 24, shade: 0.22 });
  const belly = piece(pic, filled('M60 74 C60 66 64.6 62.4 70.4 62.4 C76.6 62.4 80.6 67 80.6 74 C80.6 82 76 86.6 70.2 86.6 C64 86.6 60 82 60 74 Z'), pale, { seed: 25, shade: 0 });
  strokes(pic, 'M70.4 64.6 L70.4 85', dark, 0.62, { seed: 26, clip: belly, strong: 0.7 });
  strokes(pic, ['M68.8 68 L72 68.2', 'M68.8 72 L72 72.2', 'M68.8 76 L72 76.2', 'M68.8 80 L72 80.2'], dark, 0.62, { seed: 27, strong: 0.8 });
  for (const [x, y, t] of [[59.6, 88, -8], [81, 87.4, 10]]) {
    piece(pic, filled('M-7.4 0 C-7.6 -5.4 -4 -7.6 0 -7.6 C4.4 -7.6 7.6 -5 7.4 0 C7.2 5 4 7 0 7 C-4 7 -7.2 5 -7.4 0 Z', placed(x, y, t)), honey, { seed: 28 + t, shade: 0.24 });
    piece(pic, filled('M-4 0.6 C-4.2 -2.6 -2 -4 0 -4 C2.4 -4 4.2 -2.4 4 0.6 C3.8 3.4 2 4.4 0 4.4 C-2.2 4.4 -3.8 3.4 -4 0.6 Z', placed(x, y, t)), pale, { seed: 29 + t, shade: 0 });
  }
  piece(pic, filled('M83 58 C88 61 91.6 69 91 76 C90.6 80.4 85 80.6 83.6 76.6 C82.4 71.6 81 67 78.6 63.4 Z'), honey, { seed: 32, shade: 0.24 });
  // The lamb's head leans on the bear's cheek.
  piece(pic, filled('M17.6 39.6 C11 38.6 6.6 41 5 45.6 C9.4 48.8 15.6 48.4 19.6 45.4 Z'), face, { seed: 33, shade: 0 });
  piece(pic, filled('M44 45 C48.6 45.6 52.6 49 53.4 53.6 C48.8 54.6 43.6 52.4 41.4 48.4 Z'), face, { seed: 48, shade: 0.14 });
  piece(pic, cloud(32, 40, 13, 11.6, 12, 4, 0.1), wool, { seed: 34, shade: 0.24 });
  const cheeks = piece(pic, filled('M22.4 42 C22.4 35.4 27 32.6 33 33 C39.6 33.4 43.4 37.2 42.8 43.6 C42.2 51 38 55.6 32.4 55.2 C26.4 54.8 22.6 49 22.4 42 Z'), face, { seed: 35, shade: 0.12 });
  piece(pic, cloud(32.6, 32.4, 6.6, 2.6, 7, 3.2, 0.06), wool, { seed: 36, shade: 0.16 });
  dots(pic, [[27.8, 42.6, 1.15, 1.35], [38, 43.2, 1.15, 1.35]], '#2b211b');
  dots(pic, [[25.6, 47, 2.1, 1.4], [40, 47.8, 2, 1.4]], 'rgba(203,110,84,.42)');
  strokes(pic, ['M30.6 47 L32.6 48.6 L34.8 47.2', 'M32.6 48.6 L32.5 50.4 C31.6 51.6 30.4 51.4 29.8 50.8', 'M32.5 50.4 C33.4 51.8 34.6 51.6 35.4 51'], '#6d4632', 0.72, { seed: 37, clip: cheeks });
  // The bear's head.
  for (const [x, y] of [[55, 24.6], [80.4, 26.8]]) {
    piece(pic, filled('M-6.4 0 C-6.4 -4.4 -3.4 -6.8 0 -6.8 C3.8 -6.8 6.6 -4 6.4 0 C6.2 4 3.4 6.4 0 6.4 C-3.6 6.4 -6.4 4 -6.4 0 Z', placed(x, y)), honey, { seed: 38 + x, shade: 0 });
    piece(pic, filled('M-3.6 0.4 C-3.6 -2.4 -2 -3.8 0 -3.8 C2.2 -3.8 3.8 -2.2 3.6 0.4 C3.4 2.8 2 3.8 0 3.8 C-2 3.8 -3.6 2.6 -3.6 0.4 Z', placed(x, y)), '#d9a184', { seed: 39 + x, shade: 0 });
  }
  piece(pic, filled('M48.4 39.4 C48.4 28.6 56.4 23.6 67 24 C78 24.4 85.6 31 85 41 C84.4 51.4 76.6 56.8 66.2 56.4 C55.6 56 48.4 50 48.4 39.4 Z'), honey, { seed: 40, shade: 0.26 });
  piece(pic, filled('M58.6 46.4 C58.6 42 61.6 40 65.4 40.2 C69.6 40.4 72.4 42.8 72 47 C71.6 51 68.6 52.8 65 52.6 C61.2 52.4 58.6 50.4 58.6 46.4 Z'), pale, { seed: 41, shade: 0.1 });
  dots(pic, [[57.8, 38.4, 1.45, 1.65], [74.6, 39.4, 1.45, 1.65]], '#2b1d14');
  piece(pic, filled('M62.6 43.2 C63.8 42 67.4 42.1 68.6 43.4 C68.4 45.4 66.8 46.6 65.6 46.6 C64.2 46.5 62.8 45.2 62.6 43.2 Z'), '#3a251a', { seed: 42, shade: 0 });
  strokes(pic, ['M65.6 46.4 L65.4 48.4 C64.4 49.8 62.8 49.8 61.8 48.8', 'M65.4 48.4 C66.4 50 68.2 50 69.2 49'], '#3a251a', 0.8, { seed: 43 });
  // The lamb's near leg lies across the bear, its hoof on the belly.
  piece(pic, filled('M55 69.4 C61 67.8 67.6 69 68 72.8 C68.2 76.8 61.4 78 55.4 76.8 Z'), '#c9ad8b', { seed: 49, shade: 0.28 });
  const leg = [[41.4, 74.4, 5.4], [45.6, 71.6, 4], [46.4, 76.6, 3.9], [50.4, 70.6, 3.7], [51.4, 76.2, 3.7], [55.4, 70.6, 3.3], [56, 75.6, 3.3], [58.2, 73, 2.9], [49, 73.6, 5]];
  piece(pic, (g) => leg.forEach(([x, y, puff]) => { g.beginPath(); g.arc(x, y, puff, 0, Math.PI * 2); g.fill(); }), wool, { seed: 44, shade: 0.28 });
  return cutOut(pic, 1.7);
}

/** Two young penguins, the small one leaning on the big one. */
function penguins() {
  const pic = new Picture();
  const penguin = (x, y, s, turn, coat, k) => {
    const at = placed(x, y, turn, s);
    const [white, orange] = ['#f6f0e2', '#dd8630'];
    for (const u of [-7.4, 7.4]) piece(pic, filled('M-5.6 2.6 C-5.8 -0.6 -2.4 -2.8 0.4 -2.6 C4 -2.4 6.4 0 5.8 2.6 C4 3.8 2.8 3 1.8 2.6 C0.6 3.8 -0.8 3.8 -2 2.8 C-3.2 3.8 -4.6 3.8 -5.6 2.6 Z', (g) => { at(g); g.translate(u, 32.4); }), orange, { seed: k + 1, shade: 0 });
    // The wings behind, then the body, all one egg with the head.
    piece(pic, filled('M-14 -2 C-21 4 -25 13 -24.6 20.4 C-24 23 -20.6 22.6 -19 20.6 C-16 17 -14 13 -12.6 8 Z', at), coat[1], { seed: k + 2, shade: 0 });
    piece(pic, filled('M14 -2 C21 4 25 13 24.6 20.4 C24 23 20.6 22.6 19 20.6 C16 17 14 13 12.6 8 Z', at), coat[1], { seed: k + 3, shade: 0 });
    piece(pic, filled('M0 -33 C11 -33 17 -25 17 -15 C17 -8 18.6 -1 19.6 8 C21 23 13 33 0 33 C-13 33 -21 23 -19.6 8 C-18.6 -1 -17 -8 -17 -15 C-17 -25 -11 -33 0 -33 Z', at), coat[0], { seed: k + 4, shade: 0.24 });
    piece(pic, filled('M0 -5.4 C9 -5.4 14.4 4 14.2 14.6 C14 25.6 8.6 31 0 31 C-8.6 31 -14 25.6 -14.2 14.6 C-14.4 4 -9 -5.4 0 -5.4 Z', at), white, { seed: k + 5, shade: 0 });
    // The face: two round cheeks meeting over the beak.
    piece(pic, filled('M0 -19.6 C2 -24.6 7 -26.4 10.4 -24 C14.6 -21 14.6 -13 11 -9 C8 -5.8 3.4 -5 0 -5 C-3.4 -5 -8 -5.8 -11 -9 C-14.6 -13 -14.6 -21 -10.4 -24 C-7 -26.4 -2 -24.6 0 -19.6 Z', at), white, { seed: k + 6, shade: 0 });
    dots(pic, [[-6.4, -16.6, 1.45, 1.7], [6.4, -16.6, 1.45, 1.7]], '#23211f', at);
    dots(pic, [[-9, -12, 2.2, 1.45], [9, -12, 2.2, 1.45]], 'rgba(214,120,92,.4)', at);
    piece(pic, filled('M-3 -14.4 C-1.6 -16 1.6 -16 3 -14.4 C2.4 -12.4 1.2 -11.2 0 -10.8 C-1.2 -11.2 -2.4 -12.4 -3 -14.4 Z', at), orange, { seed: k + 7, shade: 0.12 });
    strokes(pic, ['M-4 4 L-3 6', 'M3.4 2.6 L4.2 4.6', 'M-1 9 L-0.2 11', 'M6 11 L6.8 13', 'M-7.4 13.4 L-6.6 15.4'], '#c9bea6', 0.8, { seed: k + 8, place: at });
  };
  penguin(35, 49, 1.12, 5, ['#5e6f7b', '#4c5b66'], 60);
  penguin(69.4, 57.4, 0.9, -13, ['#38424b', '#2b333b'], 80);
  return cutOut(pic, 1.7);
}

/** Two fawns asleep, their heads leaning together. */
function fawns() {
  const pic = new Picture();
  const [cream, inner, ink] = ['#f1e0bf', '#e3b795', '#3a281d'];
  const spots = [[-15, -9, 1.5], [-9, -14.6, 1.6], [-2, -17.4, 1.5], [-18, -1.6, 1.4], [-11.4, -5.6, 1.7], [-4.4, -10, 1.7], [-16.4, 5.6, 1.5], [-9.4, 2.6, 1.7], [4, -14, 1.5], [-13, 11, 1.4]];
  const body = (x, y, flip, coat, k, front) => {
    const at = placed(x, y, 0, 1, flip);
    piece(pic, filled('M-23 6 C-24.6 -9 -14 -21 1 -21 C15 -21 25 -10 25 4 C25 16 15 21.6 0 21.4 C-13 21.2 -22 17 -23 6 Z', at), coat[0], { seed: k, shade: front ? 0.26 : 0 });
    piece(pic, filled('M-19.4 11 C-19.4 2 -12 -3 -4 -1.6 C4 -0.2 8.6 7 7 14 C5.6 19.6 0 21.4 -6.4 21 C-14.4 20.6 -19.4 17.4 -19.4 11 Z', at), coat[1], { seed: k + 1, shade: 0.14 });
    piece(pic, filled('M-22 10.6 C-26 8.4 -27.4 3.6 -25.4 0.4 C-21.8 1.8 -19 5 -18.8 8.8 Z', at), cream, { seed: k + 2, shade: 0.14 });
    dots(pic, spots.map(([u, v, w], i) => [u, v, w, w * 0.72, i * 0.8]), cream, at);
    // A hind leg and a foreleg folded in front, each with its dark hoof.
    piece(pic, filled('M-11 16.4 C-3 14 6 14.2 14 15.8 C17.4 16.6 17.4 20.4 14.4 20.8 C6 22.4 -4 22.8 -10.4 22 C-14 21.4 -14 17.4 -11 16.4 Z', at), coat[0], { seed: k + 3, shade: 0.24 });
    piece(pic, filled('M12.6 15.6 C16 15.6 18.8 16.6 18.8 18.4 C18.8 20.2 16 21 13 21 Z', at), ink, { seed: k + 4, shade: 0 });
  };
  const head = (x, y, turn, flip, coat, k) => {
    const at = placed(x, y, turn, 1.02, flip);
    for (const side of [-1, 1]) {
      const ear = (g) => {
        at(g);
        g.scale(side, 1);
      };
      piece(pic, filled('M7 -9.6 C11 -17 18 -21.6 25 -21.4 C26 -14.4 20.6 -6.6 11.6 -3.4 Z', ear), coat[0], { seed: k + 5 + side, shade: 0.22 });
      piece(pic, filled('M11.4 -8.8 C14.4 -13.4 18.6 -16.8 22.6 -17.8 C22.2 -13.2 18.4 -8.4 13.2 -5.8 Z', ear), inner, { seed: k + 8 + side, shade: 0 });
    }
    const face = piece(pic, filled('M0 -13.4 C8.4 -13.4 13.4 -8 13.2 -1 C13 5 9.4 8 7.8 13 C6.4 18 3.6 20.4 0 20.4 C-3.6 20.4 -6.4 18 -7.8 13 C-9.4 8 -13 5 -13.2 -1 C-13.4 -8 -8.4 -13.4 0 -13.4 Z', at), coat[0], { seed: k + 11, shade: 0.28 });
    piece(pic, filled('M-6 -14 C-4 -7 -2.4 -2 0 2.4 C2.4 -2 4 -7 6 -14 Z', at), coat[1], { seed: k + 12, shade: 0, clip: face });
    piece(pic, filled('M-9 10.6 C-5 7.8 -2.6 9.6 0 9.6 C2.6 9.6 5 7.8 9 10.6 L9 22 L-9 22 Z', at), cream, { seed: k + 13, shade: 0, clip: face });
    piece(pic, filled('M-3.4 11.4 C-2 10.2 2 10.2 3.4 11.4 C3.2 13.8 1.4 15.2 0 15.2 C-1.4 15.2 -3.2 13.8 -3.4 11.4 Z', at), ink, { seed: k + 14, shade: 0 });
    strokes(pic, ['M-9.6 1.6 C-8 4.2 -4.8 4.2 -3.4 1.8', 'M9.6 1.6 C8 4.2 4.8 4.2 3.4 1.8'], ink, 1.15, { seed: k + 15, place: at, dense: 0.85 });
    strokes(pic, 'M-2 17.4 C-1 18.2 1 18.2 2 17.4', ink, 0.75, { seed: k + 16, place: at });
    dots(pic, [[-2.4, -9, 0.9], [2.4, -9, 0.9], [0, -6, 0.8]], cream, at);
  };
  const [one, two] = [['#bb7e48', '#a56a39'], ['#cf9963', '#b98150']];
  body(70.6, 66.6, -1, two, 100, false);
  body(29.4, 68.4, 1, one, 120, true);
  head(63.4, 43.4, -13, 1, two, 140);
  head(37.4, 47, 12, 1, one, 160);
  return cutOut(pic, 1.7);
}

/** A honeybee from above, its wings of tracing paper. */
function bee() {
  const pic = new Picture();
  const at = placed(47, 49, 38, 1.02);
  const [ink, gold, pale] = ['#33251b', '#dc9b30', '#f0c665'];
  strokes(
    pic,
    ['M-7 -15 C-13 -18 -16 -21 -18.6 -27', 'M7 -15 C13 -18 16 -21 18.6 -27', 'M-8 -8 C-16 -8 -21 -4 -25.6 1', 'M8 -8 C16 -8 21 -4 25.6 1', 'M-6 -4 C-12 3 -16 11 -17.4 20', 'M6 -4 C12 3 16 11 17.4 20'],
    ink, 2, { seed: 140, place: at, dense: 0.8 },
  );
  strokes(pic, ['M-3 -29 C-4.6 -35 -8 -39 -13 -41.6', 'M3 -29 C4.6 -35 8 -39 13 -41.6'], ink, 1.3, { seed: 141, place: at, dense: 0.8 });
  const tail = piece(pic, filled('M0 -5 C9 -5 13 4 12.4 15 C11.8 27 6 37 0 42 C-6 37 -11.8 27 -12.4 15 C-13 4 -9 -5 0 -5 Z', at), gold, { seed: 142, shade: 0.2 });
  for (const [y, h, bow] of [[5.4, 4.4, 2], [14.6, 4.6, 2.4], [23.6, 4.6, 2.6], [32, 12, 2.6]]) piece(pic, filled(`M-15 ${y} C-6 ${y + bow} 6 ${y + bow} 15 ${y} L15 ${y + h} C6 ${y + h + bow} -6 ${y + h + bow} -15 ${y + h} Z`, at), ink, { seed: 143 + y, shade: 0, clip: tail });
  // Wings: thin enough to see the stripes through.
  for (const side of [-1, 1]) {
    const wing = (g) => {
      at(g);
      g.scale(side, 1);
    };
    for (const [d, veins, k] of [
      ['M4 -8 C13 -6 24 5 28 17 C30 24 24 27 18.6 22.6 C11 16 5.6 5 3 -4 Z', ['M5 -5 C13 3 19 12 23 22', 'M12 3 C17 5 22 10 25.6 15'], 1],
      ['M4 -12 C19 -19 36 -14 45.6 -2 C50 5 45 11 37 8 C24 3.6 11 -3 3 -8.6 Z', ['M6 -11 C20 -11 33 -5 43.6 4', 'M20 -12.6 C24 -8 28 -4.4 31 -3', 'M30 -12 C33 -7 37 -3 40.6 -0.6'], 2],
    ]) {
      const m = mask(filled(d, wing));
      const deep = depth(m);
      const fibre = fbm(150 + k, 4, 0.6);
      pic.lay((i, x, y) => m[i] * (0.62 + 0.12 * fibre(x * 0.5, y * 0.5) + 0.3 * step(1.1, 0.2, deep[i])), hex('#f2ead8'));
      strokes(pic, veins, '#8d7a62', 0.6, { seed: 160 + k, place: wing, clip: m, strong: 0.8 });
      strokes(pic, d, '#6f5c46', 0.62, { seed: 165 + k, place: wing, strong: 0.85 });
    }
  }
  piece(pic, filled('M0 -31 C5.6 -31 8.6 -27.6 8.4 -24 C8.2 -20 4.6 -17.6 0 -17.6 C-4.6 -17.6 -8.2 -20 -8.4 -24 C-8.6 -27.6 -5.6 -31 0 -31 Z', at), ink, { seed: 170, shade: 0.2 });
  // The collar of down is cut in small snips all round.
  piece(
    pic,
    (g) => {
      at(g);
      g.beginPath();
      for (let k = 0; k < 72; k++) {
        const a = (k / 72) * Math.PI * 2;
        const far = k % 2 ? 9.8 : 11.8;
        g.lineTo(Math.cos(a) * far, -11 + Math.sin(a) * far);
      }
      g.fill();
    },
    gold,
    { seed: 171, shade: 0.26 },
  );
  const r = rng(8);
  strokes(pic, Array.from({ length: 34 }, () => {
    const [a, far] = [r() * Math.PI * 2, 2 + r() * 6];
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return `M${c * far} ${-11 + s * far} L${c * (far + 2.2)} ${-11 + s * (far + 2.2)}`;
  }), pale, 0.7, { seed: 172, place: at, dense: 0.7 });
  dots(pic, [[-5, -25.6, 2, 3.1, 0.35], [5, -25.6, 2, 3.1, -0.35]], '#6b4a33', at);
  return cutOut(pic, 1.5);
}

/** A small bird on the wing: `up` and `down` say how its two wings are held, in degrees. */
function bird(pic, x, y, s, turn, flip, { coat, wing, pale, near, far, seed }) {
  const at = placed(x, y, turn, s, flip);
  const ink = '#3a2c22';
  // A wing is a row of long feathers under one covering piece, its lower edge cut in scallops.
  const fan = (angle, long, tones, k) => {
    const spread = (g) => {
      at(g);
      g.translate(-1, -2.4);
      g.rotate((angle * Math.PI) / 180);
      g.scale(1, angle < 0 ? 1 : -1);
    };
    for (let j = 0; j < 8; j++) {
      const t = j / 7;
      const far = long * lerp(0.5, 1, t ** 0.75);
      const from = long * lerp(0.05, 0.42, t);
      piece(pic, filled(`M0 -1.6 C${far * 0.3} -3.4 ${far * 0.8} -3 ${far} 0.4 C${far * 0.8} 3 ${far * 0.3} 2.8 0 1.8 Z`, (g) => {
        spread(g);
        g.translate(from * 0.55, from * 0.02);
        g.rotate(lerp(1.02, 0.06, t));
      }), tones[j % 2], { seed: k + j, shade: 0.2 });
    }
    piece(pic, filled(`M-3 1 C3 -5.4 ${long * 0.5} -6 ${long * 0.82} -1.4 C${long * 0.74} 1.6 ${long * 0.66} 2 ${long * 0.6} 1.6 C${long * 0.58} 4.4 ${long * 0.48} 5.4 ${long * 0.42} 4.4 C${long * 0.4} 7.4 ${long * 0.28} 8.4 ${long * 0.24} 7 C${long * 0.2} 9.6 2 10.6 -1 7 Z`, spread), tones[2], { seed: k + 12, shade: 0.24 });
    dots(pic, [0.12, 0.28, 0.44, 0.6].map((t, j) => [long * t, 3.6 - j * 1.5, 0.72, 0.6]), pale, spread);
  };
  fan(far, 24, [wing[1], wing[0], wing[1]], seed + 20);
  // Tail: three feathers.
  for (const [a, k] of [[0.16, 1], [-0.16, 2], [0, 3]]) piece(pic, filled('M0 0 C-5 -2.2 -13 -2.8 -17 -1.8 L-17 1.8 C-13 2.8 -5 2.2 0 0 Z', (g) => { at(g); g.translate(-10, 1.4); g.rotate(a); }), k === 3 ? wing[0] : wing[1], { seed: seed + k, shade: 0.2 });
  const body = piece(pic, filled('M20.6 -4.4 C19 -9 13 -10.4 8.4 -8 C1 -6.6 -7 -3.4 -13.6 1.6 C-9 6.4 0 8.8 7 7 C13.4 5.4 17.6 1.4 18.6 -1.8 C20 -2.4 20.8 -3.2 20.6 -4.4 Z', at), pale, { seed: seed + 5, shade: 0.24 });
  piece(pic, filled('M22 -5 C20 -11 12 -12 7.4 -9.4 C0 -8 -8 -5 -15 1.4 C-6 -0.4 4 -2.6 10.6 -2.8 C15 -3 19 -3.4 22 -5 Z', at), coat, { seed: seed + 6, shade: 0, clip: body });
  const r = rng(seed);
  dots(pic, Array.from({ length: 22 }, () => {
    const u = -7 + r() * 22;
    return [u, 0.4 + r() * (5.4 - Math.abs(u - 5) * 0.24), 0.72, 0.4, 0.3];
  }), coat, at);
  piece(pic, filled('M19.8 -6 L25.8 -3.6 L19.6 -2.8 Z', at), '#8a6a3f', { seed: seed + 7, shade: 0 });
  dots(pic, [[16, -5.6, 1.05]], ink, at);
  fan(near, 27, [wing[0], wing[1], coat], seed + 40);
  return pic;
}

/** Three small birds, each in a turn of its own. */
function birds() {
  const pic = new Picture();
  bird(pic, 68, 31, 0.76, -8, 1, { coat: '#9a6b43', wing: ['#7c5434', '#b98a5b'], pale: '#f2e3c4', near: -132, far: -76, seed: 200 });
  bird(pic, 31, 55, 0.82, 10, -1, { coat: '#6f7f7c', wing: ['#566663', '#93a29c'], pale: '#f0e7d3', near: -140, far: -84, seed: 300 });
  bird(pic, 68, 76, 0.72, -6, 1, { coat: '#b1573f', wing: ['#8d4231', '#cf8160'], pale: '#f5e3c8', near: 128, far: -104, seed: 400 });
  return cutOut(pic, 1.4);
}

/** Two paw prints, stamped in brown ink. */
function paws() {
  const print = mask((g) => {
    for (const [x, y, turn, s] of [[28, 67, -16, 1.5], [73, 32, 10, 1.5]]) {
      g.save();
      placed(x, y, turn, s)(g);
      g.fill(new Path2D('M0 -1.4 C4.6 -1.6 9 4 8.4 8.2 C7.6 12 3.4 10 0 10 C-3.4 10 -7.6 12 -8.4 8.2 C-9 4 -4.6 -1.6 0 -1.4 Z'));
      for (const [u, v, t, w, h] of [[-9.2, -2.4, -0.42, 2.5, 3.7], [-3.6, -7.6, -0.12, 2.7, 4.1], [3.6, -7.6, 0.12, 2.7, 4.1], [9.2, -2.4, 0.42, 2.5, 3.7]]) {
        g.beginPath();
        g.ellipse(u, v, w, h, t, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
  });
  const ink = printed(print, 240, { strength: 0.94, worn: 0.95 });
  const pool = depth(print);
  const pic = new Picture();
  // Ink gathers along the edge of a stamp.
  pic.lay((i, x, y) => clamp(ink(i, x, y) * (0.86 + 0.2 * step(1.2, 0.2, pool[i]))), (x, y, i) => blend(hex('#6d4a33'), hex('#4a3022'), step(1.6, 0.3, pool[i])));
  return cutOut(pic, 1.9);
}

export { dots, filled, piece, placed, strokes };
export const CREATURES = { goose, friends, penguins, fawns, bee, birds, paws };
