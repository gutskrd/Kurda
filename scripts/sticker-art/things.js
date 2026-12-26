// Things cut out of grainy painted paper like the animals: Hevalo's mark and his coin, the glass of tea, the
// tembûr, the fire, the kilim, gifts, two flowers, and what hangs in the sky.
import { Picture, blend, clamp, css, drawn, hex, noise, rng, shape } from './kit.js';
import { dots, filled, piece, placed, strokes } from './creatures.js';
import { bow, cutOut, leaf, petal, stem, veined } from './flora.js';
import { COIN, MARK } from '/marks.js';

/** A round, or a ring of `wide`, as a path. */
const round = (x, y, r, ry = r) => `M${x - r} ${y} A${r} ${ry} 0 1 0 ${x + r} ${y} A${r} ${ry} 0 1 0 ${x - r} ${y} Z`;
const ring = (d, wide, place) => (g) => {
  place?.(g);
  g.lineWidth = wide;
  g.lineCap = 'round';
  g.stroke(new Path2D(d));
};
/** A star of `points`, its tips and its notches at two distances. */
const starry = (x, y, far, near, { points = 5, turn = -Math.PI / 2 } = {}) =>
  Array.from({ length: points * 2 }, (_, k) => {
    const [a, r] = [turn + (k * Math.PI) / points, k % 2 ? near : far];
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });

/** Hevalo's mark cut out of cream paper, on a green round with a scalloped edge. */
function hevalo() {
  const pic = new Picture();
  piece(pic, (g) => {
    g.beginPath();
    for (let k = 0; k <= 720; k++) {
      const a = (k / 720) * Math.PI * 2;
      const far = 43.6 + Math.abs(Math.sin(a * 10)) * 2.6;
      g.lineTo(50 + Math.cos(a) * far, 50 + Math.sin(a) * far);
    }
    g.fill();
  }, '#2f7d4b', { seed: 501, shade: 0 });
  strokes(pic, round(50, 50, 40.6), '#cfe3b4', 0.9, { seed: 502, dense: 0.8 });
  piece(pic, filled(MARK, placed(13.6, 13, 0, 0.74)), '#fbf6e8', { seed: 503, shade: 0.34 });
  return cutOut(pic, 1.7);
}

/** Flames cut one inside the other, with the brush's strokes running up them. */
function streak() {
  const pic = new Picture();
  piece(pic, filled('M52 4 C55 20 79 34 81 60 C82.4 81 68 95.6 50 95.6 C32 95.6 18 82 18.6 62 C19 47 29 40 32 25.6 C38 31 41 37 42.6 43.6 C45.6 32 48.6 19 52 4 Z'), '#b8352a', { seed: 511, shade: 0 });
  strokes(pic, ['M56 21 C62 34 73 44 75.4 59', 'M24.6 66 C24 55 31 47 34.6 37', 'M76.6 68 C75 79 68.4 87 60 91'], '#d8603f', 1.5, { seed: 512, dense: 0.6 });
  piece(pic, filled('M52.6 28 C54 40 71 49 71.6 65.6 C72 82 62.4 93.6 50 93.6 C37 93.6 28 83 28.4 69 C28.8 57.4 36.6 52.4 38 44 C42 48 44.6 52.6 45.6 57 C48.4 49 51 39 52.6 28 Z'), '#dd6f2c', { seed: 513, shade: 0.24 });
  strokes(pic, ['M57 45 C61 52 66.4 57 67 66', 'M33.4 71 C33.4 63 37.4 58.6 40 53.6'], '#f0a04c', 1.3, { seed: 514, dense: 0.6 });
  piece(pic, filled('M50.6 50 C52 58.6 63 64 63 75.4 C63 86 57.4 92.4 50 92.4 C42 92.4 36.6 85.6 37 76.4 C37.4 68.6 42.4 65 43.4 59.4 C45.6 61.6 47 64 47.6 66.6 C49 61.4 50 56 50.6 50 Z'), '#efb03f', { seed: 515, shade: 0.22 });
  piece(pic, filled('M50.4 69 C51 74 56.6 77 56.4 83.4 C56.2 88.8 53.4 91.4 50 91.4 C46.4 91.4 43.6 88.6 43.8 83.8 C44 79.4 49.4 75.6 50.4 69 Z'), '#f9e3a6', { seed: 516, shade: 0.12 });
  return cutOut(pic, 1.7);
}

/** The Zêr coin: gold paper with a beaded rim and its deer raised on a darker field. */
function zer() {
  const pic = new Picture();
  piece(pic, filled(round(50, 50, 44)), '#c08426', { seed: 521, shade: 0 });
  piece(pic, filled(round(50, 50, 41.4)), '#e4ae41', { seed: 522, shade: 0.14 });
  dots(pic, Array.from({ length: 36 }, (_, k) => [50 + Math.cos((k * Math.PI) / 18) * 36.4, 50 + Math.sin((k * Math.PI) / 18) * 36.4, 1.35]), '#b87c22');
  piece(pic, filled(round(50, 50, 31.4)), '#c98a2a', { seed: 523, shade: 0 });
  strokes(pic, 'M23 41 A29 29 0 0 1 66 25.6', '#a56a1c', 1.5, { seed: 524 });
  piece(pic, filled(COIN, placed(50 - 60 * 0.92, 50 - 57 * 0.92, 0, 0.92)), '#f3cd6c', { seed: 525, shade: 0.4 });
  return cutOut(pic, 1.7);
}

/** A parcel in red paper dotted with cream, its ribbon tied in a bow. */
function gift() {
  const pic = new Picture();
  const gold = { light: '#f3cf78', body: '#dba33a', dark: '#a56f1f' };
  const box = piece(pic, filled('M17.4 47 L82.8 46.4 L81 94.4 L19 95 Z'), '#b5352c', { seed: 531, shade: 0 });
  const spots = [];
  for (let j = 0; j < 6; j++) for (let i = 0; i < 8; i++) spots.push([22 + i * 8.6 + (j % 2) * 4.3, 54 + j * 7.6, 1.15]);
  pic.paste(drawn((g) => {
    g.fillStyle = '#f2dfc2';
    for (const [x, y, r] of spots) g.fill(new Path2D(round(x, y, r)));
  }), { cover: (s, i) => s * box[i] });
  piece(pic, filled('M43 46 L57.4 46 L57 95 L43.6 95 Z'), gold.body, { seed: 532, shade: 0.2, clip: box });
  strokes(pic, ['M46.2 58 L46.4 94', 'M54.4 58 L54.2 94'], gold.dark, 0.8, { seed: 533, strong: 0.6 });
  const lid = piece(pic, filled('M12 33.6 L88 33 L87 50 L13 50.6 Z'), '#cb4637', { seed: 534, shade: 0.36 });
  strokes(pic, 'M15 47.6 L85.4 47', '#9c2b24', 0.9, { seed: 535, strong: 0.6 });
  piece(pic, filled('M42.6 33 L57.8 33 L57.4 51 L43 51 Z'), gold.light, { seed: 536, shade: 0.16, clip: lid });
  bow(pic, 50, 27, 1.02, { ...gold, seed: 6 });
  return cutOut(pic, 1.7);
}

/** A wooden chest with a domed lid, bands of brass and a lock. */
function chest() {
  const pic = new Picture();
  const [wood, deep, brass, dark] = ['#a5683a', '#6d3f22', '#dba23f', '#a06a1e'];
  const body = piece(pic, filled('M9 50 L91 49.6 L89.4 87 C89 89 88 90 86 90 L14 90.4 C12 90.4 11 89.4 10.8 87.4 Z'), '#935930', { seed: 541, shade: 0 });
  const lid = piece(pic, filled('M8.6 47.6 C7 24 21 11.6 40 11 L61 11 C80 11.4 93.4 24 91.6 47.2 Z'), wood, { seed: 542, shade: 0 });
  strokes(pic, ['M11.4 38 C38 36.6 62 36.6 89 37.8', 'M15 27 C38 25.4 62 25.4 85.6 26.8', 'M25 17.6 C42 16.4 60 16.4 76 17.6'], deep, 0.95, { seed: 543, clip: lid, strong: 0.8 });
  strokes(pic, ['M11 64 L89.4 63.6', 'M11.6 77 L89 76.8'], deep, 0.95, { seed: 544, clip: body, strong: 0.8 });
  strokes(pic, ['M36 31.4 C40 30.6 44 31.8 48 31', 'M30 42.6 C34 41.8 38 43 41 42.2', 'M55 21.6 C59 21 62 22.2 65 21.4', 'M34 70.6 C38 69.8 42 71 45 70.4', 'M56 83.4 C60 82.6 64 84 67 83.2', 'M33 84 C35 83.4 37 84.2 39 83.8'], '#7f4d2a', 0.75, { seed: 545, strong: 0.8 });
  const rivets = [];
  for (const [u, k] of [[22.6, 1], [77.4, 2]]) {
    piece(pic, filled(`M${u - 4.6} 48 C${u - 5} 30 ${u - 3} 20 ${u + (k === 1 ? 1 : -9)} 9 L${u + (k === 1 ? 9 : -1)} 9 C${u + (k === 1 ? 4 : 3)} 20 ${u + 5} 30 ${u + 4.6} 48 Z`), brass, { seed: 546 + k, shade: 0.24, clip: lid });
    piece(pic, filled(`M${u - 4.6} 49 L${u + 4.6} 49 L${u + 4.4} 91 L${u - 4.4} 91 Z`), brass, { seed: 548 + k, shade: 0.24, clip: body });
    rivets.push([u, 59.4, 1.1], [u, 70.4, 1.1], [u, 81.4, 1.1], [u + (k === 1 ? 0.2 : -0.2), 34, 1.1], [u + (k === 1 ? 2 : -2), 23, 1.1]);
  }
  piece(pic, filled('M7.4 44.6 L92.6 44.2 L92.2 53.4 L7.8 53.8 Z'), '#e6b659', { seed: 551, shade: 0.34 });
  strokes(pic, 'M9.6 51.6 L90.6 51.2', dark, 0.8, { seed: 552, strong: 0.7 });
  dots(pic, [...rivets, [13.4, 49, 1.1], [33, 49, 1.1], [67, 48.8, 1.1], [86.6, 48.8, 1.1]], dark);
  piece(pic, filled('M41.4 40.4 L58.6 40.2 L58.4 56 C58 62.4 54.4 65.4 50 65.6 C45.6 65.4 42 62.4 41.6 56 Z'), '#f0cb77', { seed: 553, shade: 0.36 });
  piece(pic, filled('M50 47 C53 47 54.4 49.6 53.4 51.8 C52.8 53 52.2 53.4 52.2 54 L53 59.4 L47 59.4 L47.8 54 C47.8 53.4 47.2 53 46.6 51.8 C45.6 49.6 47 47 50 47 Z'), '#4d2c17', { seed: 554, shade: 0 });
  return cutOut(pic, 1.7);
}

/** A rock dove on its feet, a letter in its beak. */
function pigeon() {
  const pic = new Picture();
  const [grey, pale, slate] = ['#8c9aa3', '#b3bec2', '#4c5862'];
  // Feet first: three toes forward and one back, under feathered thighs.
  const foot = 'M-1.7 -14 L1.7 -14 L1.7 -2.4 C5 -2 9 -0.4 11.6 2.2 C12 3.6 10.6 4 9.4 3.4 C7.4 2.4 5.6 1.8 4 1.6 C5 2.8 5.8 4.4 6 6 C5.8 7.2 4.4 7.2 3.8 6.2 C2.8 4.2 1.4 2.4 -0.2 1.6 C-1 3 -2.2 4.4 -3.8 5.4 C-5 5.6 -5.4 4.4 -4.6 3.6 C-3.6 2.6 -2.8 1.4 -2.4 0.2 C-4 0.2 -5.6 0.4 -7 1 C-8.2 1.2 -8.6 -0.2 -7.4 -0.8 C-5.6 -1.8 -3.6 -2.2 -1.7 -2.4 Z';
  piece(pic, filled(foot, placed(41, 89.6)), '#a8443a', { seed: 561, shade: 0 });
  piece(pic, filled(foot, placed(57.4, 90.6)), '#c25546', { seed: 562, shade: 0 });
  // The tail, its end in a dark band.
  const tail = piece(pic, filled('M26 56 C16 63 8 69 1.6 76.6 C1 79 2.4 81.4 5 81.6 C15 79 25 76 35 71 Z'), grey, { seed: 563, shade: 0 });
  piece(pic, filled('M0 74 L8.6 84 L13 80 L6.4 69 Z'), slate, { seed: 564, shade: 0, clip: tail });
  strokes(pic, ['M8 77 C16 72 24 67 32 63.4', 'M6 73.4 C12 68.6 18 64 25 60'], '#6d7b85', 0.8, { seed: 565, clip: tail });
  const body = piece(
    pic,
    filled('M62.6 10 C69 9 74.4 13 75.4 19 C76 23.4 75 27 76 32 C79 40 81.4 49 78 59 C74 71 62 79 48.6 79 C36 79 26 73 24 64 C23 56 29 47 38 41.6 C46 37 52 33 53.6 26 C54 19 55 11.6 62.6 10 Z'),
    grey,
    { seed: 566, shade: 0.2 },
  );
  // The neck shimmers green, and rosy where it meets the breast.
  piece(pic, filled('M50 27 C57 30 68 30 78 25.6 L80 38 C73 42.6 58 43 45 37 Z'), '#4f8a75', { seed: 567, shade: 0, clip: body });
  piece(pic, filled('M44 37 C57 42.6 72 42 82 36.6 L84 46 C73 50.6 60 49.6 48 43.6 Z'), '#a87f78', { seed: 568, shade: 0, clip: body });
  strokes(pic, ['M57 31.6 C62 33.4 68 33.4 73 31.6', 'M55 35 C61 37.4 69 37.4 75 35', 'M60 28.6 C64 29.6 69 29.4 72.6 28'], '#86b89c', 0.95, { seed: 569, clip: body });
  strokes(pic, ['M66 54 C70 55 74 54.6 78 53', 'M64 60 C68 61.6 72 61.4 76 60', 'M60 67 C64 68.6 68 68.4 71 67', 'M54 73.6 C58 74.6 61 74.4 64 73.4'], '#74828c', 0.8, { seed: 570, clip: body, strong: 0.7 });
  // The folded wing: a pale shoulder, two dark bars, and the long feathers over the tail.
  piece(pic, filled('M40 60 C30 64 18 68 7 73.4 C10 76.6 16 77 22 75.6 C32 74.4 44 73 52 68 Z'), slate, { seed: 571, shade: 0.24 });
  strokes(pic, ['M12 74 C22 70.6 32 68 42 65.6', 'M20 75 C28 73 38 71.4 46 69'], '#6f7d88', 0.8, { seed: 572 });
  const wing = piece(pic, filled('M39 43.6 C47 39 58 41 62.4 48 C64.6 55 59 64 49 68.4 C40 71.4 29 70 20 71 C24 63 29 50 39 43.6 Z'), pale, { seed: 573, shade: 0.28 });
  for (const [d, k] of [['M46 41 C49 51 45 61 35 72 L30.4 71 C40 60 44 51 41.4 42 Z', 1], ['M34.4 46 C36 54 33 62 26.6 71 L22 71 C28 62 31 55 30.4 49 Z', 2]]) piece(pic, filled(d), slate, { seed: 574 + k, shade: 0, clip: wing });
  strokes(pic, ['M52 46 C54 49 54 52.6 52.6 56', 'M57 47.6 C58.6 51 58 54.6 56 58', 'M50.6 60 C49 62.4 47 64.6 44.6 66.4'], '#8b989f', 0.85, { seed: 577, clip: wing });
  // Beak, its white cere, and the orange eye.
  piece(pic, filled('M73.4 16.6 C78.6 16 84 18 87 21.6 C87.4 23.6 86.4 24.8 84.6 24.4 C81 23.8 77.4 24.2 74 24.8 Z'), '#4b4f53', { seed: 578, shade: 0 });
  strokes(pic, 'M75.6 21.6 C79 20.8 82 21.2 85 22.8', '#23262a', 0.7, { seed: 583, dense: 0.9 });
  piece(pic, filled('M73.4 18.6 C73.6 14.4 78.8 13.6 80.6 17.2 C79 18.8 76 19.4 73.4 18.6 Z'), '#f1ebe0', { seed: 579, shade: 0 });
  dots(pic, [[66.8, 17.6, 2.3]], '#d9762e');
  dots(pic, [[66.9, 17.6, 1.25]], '#241c18');
  // The letter, held by its corner and sealed with a heart.
  const held = placed(86.8, 32.6, 11);
  piece(pic, filled('M-11 -8 L11 -8 L11 8 L-11 8 Z', held), '#f7eed9', { seed: 580, shade: 0.3 });
  strokes(pic, ['M-10.4 7.4 L-2.4 0.4', 'M10.4 7.4 L2.4 0.4', 'M-10.6 -7.4 L0 2 L10.6 -7.4'], '#b39b78', 0.75, { seed: 581, place: held, dense: 0.8 });
  piece(pic, filled('M0 6 C-6 2 -4.6 -3 -1.4 -2.6 C-0.6 -2.4 -0.2 -1.8 0 -1.2 C0.2 -1.8 0.6 -2.4 1.4 -2.6 C4.6 -3 6 2 0 6 Z', held), '#b8392f', { seed: 582, shade: 0.12 });
  return cutOut(pic, 1.7);
}

/** An open book, a tulip on its left page and a ribbon to keep the place. */
function book() {
  const pic = new Picture();
  const [page, edge, ink] = ['#f8f0dd', '#dfcfae', '#9c8a6c'];
  piece(pic, filled('M4 25 C20 21 38 22 50 28 C62 22 80 21 96 25 L96 82 C80 78.6 62 79.6 50 85.6 C38 79.6 20 78.6 4 82 Z'), '#2c6470', { seed: 591, shade: 0 });
  strokes(pic, ['M6.6 79.4 C21 76.4 38 77.4 49 82.8', 'M93.4 79.4 C79 76.4 62 77.4 51 82.8'], '#4c8792', 0.9, { seed: 592 });
  for (const side of [-1, 1]) {
    const half = (g) => {
      g.translate(50, 0);
      g.scale(side, 1);
    };
    piece(pic, filled('M0 24.6 C12 17.6 28 16.4 43 19.4 L43.6 77 C28 74.4 12 75.6 0 81.4 Z', half), edge, { seed: 594 + side, shade: 0.2 });
    piece(pic, filled('M0 23.4 C12 15.6 26 14 41 17 L41.4 74.6 C27 72 12 73.4 0 79.6 Z', half), page, { seed: 597 + side, shade: 0.14 });
    // The fold in the middle lies in shade.
    piece(pic, filled('M0 23.4 C2 22 4 21 6 20.2 L6 76.6 C4 77.4 2 78.4 0 79.6 Z', half), side < 0 ? '#eadfc6' : '#e4d7ba', { seed: 600 + side, shade: 0 });
  }
  strokes(pic, Array.from({ length: 6 }, (_, k) => {
    const y = 26.6 + k * 7.4;
    return `M59.6 ${y + 1.6} C67 ${y - 1.4} 76 ${y - 2.6} ${k === 5 ? 74 : 86} ${y - (k === 5 ? 2.4 : 1.8)}`;
  }), ink, 1.05, { seed: 603, dense: 0.7 });
  // The picture on the left page.
  const [stalk, leafy] = ['#5c7d4a', '#7f9b5c'];
  strokes(pic, 'M28 43 C28.8 52 28 60 28.6 67', stalk, 1.5, { seed: 604, dense: 0.95 });
  piece(pic, filled('M28.4 66 C21 63 17.6 56 17 48 C23.6 52 28 58 28.4 66 Z'), leafy, { seed: 605, shade: 0 });
  piece(pic, filled('M28.6 66.4 C34.6 62.6 38 56 38.6 47.6 C32.6 52 29 58.4 28.6 66.4 Z'), stalk, { seed: 606, shade: 0 });
  piece(pic, filled('M19.6 26.6 C21.6 29 23.4 30 24.6 30.6 C25.6 28 26.8 26 28 24.6 C29.4 26 30.6 28 31.4 30.4 C32.8 29.6 34.4 28.4 36.2 26 C37.6 34 35.6 43.6 28 44.4 C20.4 43.8 18.4 34.6 19.6 26.6 Z'), '#c03a30', { seed: 607, shade: 0 });
  strokes(pic, ['M24.8 32 C25 36 26 39.6 27.4 42', 'M31.4 32 C31 36 30.2 39.6 28.8 42'], '#8c2620', 0.8, { seed: 608 });
  // The ribbon comes over the page's top and hangs below it.
  piece(pic, filled('M75 16 L81.6 16.2 L81 48.4 L77.6 45 L74.4 48 Z'), '#c03a30', { seed: 609, shade: 0.28 });
  return cutOut(pic, 1.7);
}

/** A gold cup with two handles on a foot of walnut, a star on it. */
function trophy() {
  const pic = new Picture();
  const [gold, light, dark] = ['#dba339', '#f0c767', '#a86f20'];
  for (const side of [-1, 1]) {
    const half = (g) => {
      g.translate(50, 0);
      g.scale(side, 1);
    };
    piece(pic, ring('M22 17.6 C38 14.6 43 22 40 32 C37 41.6 28 46 17 47.6', 6, half), dark, { seed: 612 + side, shade: 0 });
    strokes(pic, 'M23 17.4 C37 14.8 41.4 22 38.6 31 C36 39.4 28 43.6 18 45.4', light, 1.3, { seed: 615 + side, place: half, strong: 0.7 });
  }
  piece(pic, filled('M44.6 54 L55.4 54 C54.6 62 56 67 61 71.6 L39 71.6 C44 67 45.4 62 44.6 54 Z'), dark, { seed: 618, shade: 0 });
  piece(pic, filled('M40.6 60 C40.6 57.4 59.4 57.4 59.4 60 C59.4 63.6 40.6 63.6 40.6 60 Z'), light, { seed: 619, shade: 0.24 });
  const cup = piece(pic, filled('M24.4 11 L75.6 10.6 C76.6 34 68 57 50 57.4 C32 57 23.4 34 24.4 11 Z'), gold, { seed: 620, shade: 0.28 });
  piece(pic, filled('M58 10 L77 10 C78 34 69 57 52 58 C62 48 65 28 58 10 Z'), '#c58a2c', { seed: 621, shade: 0, clip: cup });
  strokes(pic, ['M29.6 21 C30.4 33 34 43 40.4 49.6', 'M33.6 20.6 C34.2 28 35.6 34 38 39'], '#f6dc98', 1.4, { seed: 622, clip: cup, strong: 0.85 });
  piece(pic, filled('M21.6 7.4 C21.6 6 78.4 5.6 78.4 7 L78 14 C78 15.4 22 15.8 22 14.4 Z'), light, { seed: 623, shade: 0.3 });
  piece(pic, shape(starry(50, 34.4, 12.4, 5.6)), '#fbeec4', { seed: 624, shade: 0.34 });
  piece(pic, filled('M30.6 71 L69.4 70.8 L72 80 L28 80.2 Z'), '#7a4a29', { seed: 625, shade: 0.24 });
  piece(pic, filled('M23.6 79.6 L76.4 79.4 L78.6 93 L21.4 93.2 Z'), '#60371d', { seed: 626, shade: 0.24 });
  piece(pic, filled('M38 82.6 L62 82.4 L62.4 90 L37.6 90.2 Z'), light, { seed: 627, shade: 0.2 });
  return cutOut(pic, 1.7);
}

/** Tea in a waisted glass on its saucer, two lumps of sugar beside it. */
function tea() {
  const pic = new Picture();
  const [china, red, gold] = ['#f6efe0', '#b5352c', '#d9a441'];
  // The saucer: a gold edge, china, a wreath of red leaves, and the well the glass stands in.
  piece(pic, filled(round(50, 83, 45.6, 11.8)), '#b98a3a', { seed: 631, shade: 0 });
  piece(pic, filled(round(50, 81.4, 45.6, 11.4)), gold, { seed: 632, shade: 0 });
  const plate = piece(pic, filled(round(50, 81.2, 43.4, 10.2)), china, { seed: 633, shade: 0 });
  // Set out by the length of the edge, so they don't crowd where the plate turns away.
  const round360 = Array.from({ length: 361 }, (_, k) => (k * Math.PI) / 180);
  const gone = round360.map(((sum) => (a, k) => (sum += k ? Math.hypot(Math.cos(a) - Math.cos(round360[k - 1]), 0.214 * (Math.sin(a) - Math.sin(round360[k - 1]))) : 0))(0));
  const wreath = Array.from({ length: 22 }, (_, k) => {
    const a = round360[gone.findIndex((v) => v >= ((k + 0.5) / 22) * gone[360])];
    return [50 + Math.cos(a) * 37, 81.2 + Math.sin(a) * 7.9, 2.5, 1, Math.atan2(Math.cos(a) * 7.9, -Math.sin(a) * 37) + 0.45];
  });
  pic.paste(drawn((g) => {
    g.fillStyle = red;
    for (const [x, y, rx, ry, turn] of wreath) {
      g.beginPath();
      g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
      g.fill();
    }
  }), { cover: (s, i) => s * plate[i] });
  piece(pic, filled(round(50, 81, 28.4, 5.8)), '#e6dac2', { seed: 634, shade: 0 });
  // The glass, the tea in it up to the gold line, and its thick foot.
  const glass = piece(pic, filled('M30.6 9.6 C31.6 24 39 32 38.6 41 C38.2 49 31 53 31 63.4 C31 73 38 80.6 41 82.6 C44 84.4 56 84.4 59 82.6 C62 80.6 69 73 69 63.4 C69 53 61.8 49 61.4 41 C61 32 68.4 24 69.4 9.6 Z'), '#dfeae8', { seed: 635, shade: 0.34 });
  const drink = piece(pic, filled('M33.4 19.4 C35 28 41.4 33 41 41.4 C40.6 50.4 33.6 54 33.6 63.4 C33.6 70.6 38 75.6 41.4 77.4 C45 78.8 55 78.8 58.6 77.4 C62 75.6 66.4 70.6 66.4 63.4 C66.4 54 59.4 50.4 59 41.4 C58.6 33 65 28 66.6 19.4 Z'), '#a8351d', { seed: 636, shade: 0 });
  piece(pic, filled('M56 18 L68 18 C66 29 60 33 60.2 41.4 C60.6 50 67.4 54 67.4 63.4 C67.4 71 62 77 57 79 L50 79 C57 74 60 69 59.8 62 C59.6 54 53.6 50 53.4 41 C53.2 33 57 28 56 18 Z'), '#8a2616', { seed: 637, shade: 0, clip: drink });
  piece(pic, filled(round(50, 19.4, 16.6, 3)), '#c9562f', { seed: 638, shade: 0 });
  strokes(pic, ['M38.4 25 C40 30 43 34 43 40', 'M38 57 C36.4 61 36.6 66 38.6 70'], '#e58a5c', 1.5, { seed: 639, clip: drink, strong: 0.8, dense: 0.8 });
  piece(pic, ring(round(50, 10.4, 18.6, 3.5), 1.9), gold, { seed: 640, shade: 0 });
  strokes(pic, 'M38.8 41.4 C44 43.2 56 43.2 61.2 41.4', gold, 1.5, { seed: 641, clip: glass, dense: 0.9 });
  // Two lumps of sugar, each with a lit top and a side in shade.
  for (const [x, y, k] of [[82, 79.4, 1], [74.4, 83, 0]]) {
    piece(pic, shape([[x - 5, y - 3.6], [x + 0.6, y - 5.8], [x + 5.4, y - 3.8], [x + 5.2, y + 2.4], [x - 0.4, y + 5], [x - 4.8, y + 2.6]]), '#fdfaf2', { seed: 642 + k, shade: 0.3 });
    piece(pic, shape([[x - 0.2, y - 1.4], [x + 5.4, y - 3.8], [x + 5.2, y + 2.4], [x - 0.4, y + 5]]), '#d9cfba', { seed: 644 + k, shade: 0 });
  }
  return cutOut(pic, 1.7);
}

/** The tembûr: a long neck with tied frets, a bowl of mulberry wood, and a red tassel at its head. */
function saz() {
  const pic = new Picture();
  const at = placed(48.4, 50.6, 41, 1.02);
  const [wood, deep, board, dark] = ['#9c5a2c', '#6b3a1c', '#dba867', '#43240f'];
  // Pegs behind the head.
  for (const [k, [x, y, side]] of [[-3, -53.4, -1], [3, -50, 1], [-3, -46.8, -1]].entries()) {
    piece(pic, filled(`M${x} ${y - 0.9} L${x + side * 4.4} ${y - 1} C${x + side * 5} ${y - 2.6} ${x + side * 8.4} ${y - 2.6} ${x + side * 8.4} ${y} C${x + side * 8.4} ${y + 2.6} ${x + side * 5} ${y + 2.6} ${x + side * 4.4} ${y + 1} L${x} ${y + 0.9} Z`, at), deep, { seed: 651 + k, shade: 0 });
  }
  piece(pic, filled('M-2.7 6 C-6 14 -17.6 22 -17.6 37.4 C-17.6 50 -9.4 57 0 57 C9.4 57 17.6 50 17.6 37.4 C17.6 22 6 14 2.7 6 Z', at), wood, { seed: 655, shade: 0 });
  const face = piece(pic, filled('M-2.4 11 C-5.4 17.4 -14.6 24.6 -14.6 37.4 C-14.6 48 -7.8 53.8 0 53.8 C7.8 53.8 14.6 48 14.6 37.4 C14.6 24.6 5.4 17.4 2.4 11 Z', at), board, { seed: 656, shade: 0.2 });
  strokes(pic, ['M-9.4 27 C-10.6 33 -10.6 41 -8.4 47', 'M9.4 27 C10.6 33 10.6 41 8.4 47', 'M-5.6 22 C-6.4 26 -6.8 30 -6.8 33', 'M5.8 44 C5.6 47 5 49.4 4 51'], '#bd8443', 0.9, { seed: 657, place: at, clip: face, strong: 0.8 });
  dots(pic, [[0, 30.6, 1.5], ...Array.from({ length: 6 }, (_, k) => [Math.cos((k * Math.PI) / 3) * 3.7, 30.6 + Math.sin((k * Math.PI) / 3) * 3.7, 0.95])], dark, at);
  // The neck and the head, and the frets tied round it.
  piece(pic, filled('M-2.7 -43 L2.7 -43 L3 15.4 L-3 15.4 Z', at), deep, { seed: 658, shade: 0.3 });
  piece(pic, filled('M-3 -43.4 L-3.7 -56 C-3.4 -59 3.4 -59 3.7 -56 L3 -43.4 Z', at), wood, { seed: 659, shade: 0.24 });
  strokes(pic, [-37, -31, -25.4, -20, -15, -10.2, -5.6, -1.2, 3, 7, 10.8].map((y) => `M-2.7 ${y} L2.7 ${y}`), '#ecd3a0', 0.75, { seed: 660, place: at, dense: 0.95 });
  piece(pic, filled('M-3.3 -44.4 L3.3 -44.4 L3.2 -42.4 L-3.2 -42.4 Z', at), '#f3e6c8', { seed: 661, shade: 0 });
  strokes(pic, [-1.4, 0, 1.4].map((x) => `M${x} -43.4 L${x * 1.5} 46`), '#fbf3df', 0.42, { seed: 662, place: at, dense: 1, strong: 0.9 });
  piece(pic, filled('M-6 44.8 L6 44.8 L5.4 47.6 L-5.4 47.6 Z', at), dark, { seed: 663, shade: 0.2 });
  return cutOut(pic, 1.7);
}

/** A narcissus seen from the front: six pointed petals and a cup with a frilled rim. */
function nergiz(pic, x, y, r, { turn = 0, seed = 1 } = {}) {
  const rand = rng(seed);
  for (const under of [1, 0]) {
    for (let k = 0; k < 3; k++) {
      const a = turn + ((k * 2 + under) / 6) * Math.PI * 2 + (rand() - 0.5) * 0.08;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      petal(pic, {
        line: [[x + c * r * 0.1, y + s * r * 0.1], [x + c * r * 0.55 - s * r * 0.05, y + s * r * 0.55 + c * r * 0.05], [x + c * r, y + s * r]],
        wide: r * 0.74,
        kind: 'leaf',
        seed: seed * 40 + k + under * 7,
        shade: 0.24,
        spread: 1.2,
        paint: veined({ root: hex('#cfcb9f'), body: hex(under ? '#e9e2c6' : '#f8f2dd'), lines: 3, seed: seed + k }),
      });
    }
  }
  const cup = Array.from({ length: 48 }, (_, k) => {
    const a = (k / 48) * Math.PI * 2;
    const far = r * (0.335 + 0.026 * Math.sin(a * 9 + seed));
    return [x + Math.cos(a) * far, y + Math.sin(a) * far];
  });
  piece(pic, shape(cup), '#e8952d', { seed: seed * 40 + 21, shade: 0.34 });
  piece(pic, filled(round(x, y, r * 0.22)), '#c66a1c', { seed: seed * 40 + 22, shade: 0 });
  return dots(pic, Array.from({ length: 5 }, (_, k) => [x + Math.cos(k * 1.257 + turn) * r * 0.1, y + Math.sin(k * 1.257 + turn) * r * 0.1, r * 0.045]), '#f7d47c');
}

/** Two narcissi among their strap leaves. */
function narcissus() {
  const pic = new Picture();
  const green = { light: '#7fa062', dark: '#456b45' };
  leaf(pic, [46, 96], [10, 58], 7, { ...green, bow: 0.18, kind: 'long', seed: 671 });
  stem(pic, [[62, 60], [61, 78], [51, 97]], 2.6, { ...green, seed: 672 });
  stem(pic, [[37, 32], [45, 66], [49, 97]], 2.6, { ...green, seed: 673 });
  leaf(pic, [54, 96], [92, 70], 7, { ...green, bow: -0.2, kind: 'long', seed: 674 });
  nergiz(pic, 36.4, 29.6, 26, { turn: -Math.PI / 2 - 0.12, seed: 3 });
  nergiz(pic, 65.6, 54, 23, { turn: -Math.PI / 2 + 0.3, seed: 5 });
  leaf(pic, [49.6, 97], [31, 66], 6.6, { ...green, bow: 0.1, kind: 'long', seed: 675 });
  leaf(pic, [51, 97], [66, 79], 5.6, { ...green, bow: -0.12, kind: 'long', seed: 676 });
  return cutOut(pic, 1.7);
}

/** A whole pomegranate, and half of one packed with seeds between its thin walls. */
function pomegranate() {
  const pic = new Picture();
  const [red, deep, light] = ['#b92f2b', '#8c1f22', '#d95a45'];
  leaf(pic, [31, 70], [3.6, 82], 11.6, { light: '#7f9b5c', dark: '#4b6a3e', bow: -0.14, seed: 681 });
  leaf(pic, [32, 70], [25, 96], 11, { light: '#8aa565', dark: '#54733f', bow: 0.14, seed: 682 });
  // The whole one, its crown open above it.
  piece(pic, filled('M27.4 21 C25.6 15.6 23.4 11.4 20.4 7.4 C24.6 8.8 27.6 10.6 30 13.2 C31 9.8 32.6 7 35 4 C37.2 7 38.8 9.8 39.8 13 C42.4 10.4 45.6 8.6 49.8 7.6 C46.6 11.6 44.6 16 43 21.4 Z'), deep, { seed: 683, shade: 0 });
  const whole = piece(pic, filled('M35 17.6 C41 17 47 19 52 21.6 C62 27 67.4 36 67 47 C66.6 63 53 74.6 36 74.6 C18 74.6 4.4 62.6 4.6 46.4 C4.8 34 12 25 22 20.4 C26 18.4 30.6 17.6 35 17.6 Z'), red, { seed: 684, shade: 0.2 });
  piece(pic, filled('M50 18 C59 27 62.6 37 61 47.6 C58.6 62 45 71.6 27 73.6 L40 82 L74 72 L72 22 Z'), deep, { seed: 685, shade: 0, clip: whole });
  strokes(pic, ['M11.4 47 C11 38 15.4 31 21.4 27', 'M16.6 49.6 C16 43 18.6 37 22.6 33'], light, 1.9, { seed: 686, clip: whole, dense: 0.7 });
  // The half in front of it: skin, pith, and six rooms of seeds.
  const [cx, cy, r] = [66.4, 67.4, 29];
  piece(pic, filled(round(cx, cy, r)), deep, { seed: 687, shade: 0.34 });
  piece(pic, filled(round(cx - 0.3, cy - 0.4, r - 2.2)), '#f3dcae', { seed: 688, shade: 0 });
  const rand = rng(689);
  const [seeds, behind] = [[], []];
  const walls = 6;
  for (let tries = 0; tries < 16000; tries++) {
    const a = rand() * Math.PI * 2;
    const far = Math.sqrt(rand()) * (r - 5.4);
    const room = (((a - 0.3) / (Math.PI * 2)) * walls + walls) % 1;
    if (far < 4.6 || Math.min(room, 1 - room) * ((Math.PI * 2) / walls) * far < 2.05) continue;
    const [x, y] = [cx + Math.cos(a) * far, cy + Math.sin(a) * far];
    // The front ones lie side by side; deeper, darker ones fill the room between them.
    const free = (list, apart) => list.every(([u, v]) => (u - x) ** 2 + (v - y) ** 2 >= apart ** 2);
    if (tries < 9000 ? free(seeds, 2.8) : free(seeds, 1.7) && free(behind, 1.7)) (tries < 9000 ? seeds : behind).push([x, y, a]);
  }
  // Each room is red behind its seeds, so no gap shows the pith.
  piece(pic, (g) => {
    for (let k = 0; k < walls; k++) {
      const [from, to] = [0.3 + (k / walls) * Math.PI * 2, 0.3 + ((k + 1) / walls) * Math.PI * 2];
      const mid = (from + to) / 2;
      const [ox, oy] = [cx + Math.cos(mid) * 1.7, cy + Math.sin(mid) * 1.7];
      g.beginPath();
      g.moveTo(ox + Math.cos(mid) * 1.6, oy + Math.sin(mid) * 1.6);
      g.arc(ox, oy, r - 5.4, from + 0.02, to - 0.02);
      g.closePath();
      g.fill();
    }
  }, '#8f1a24', { seed: 690, shade: 0 });
  dots(pic, behind.map(([x, y, a]) => [x, y, 1.75, 1.45, a]), '#ab2431');
  pic.paste(drawn((g) => {
    for (const [x, y, a] of seeds) {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.fillStyle = css(blend(hex('#c02733'), hex('#dd4a48'), rand()));
      g.beginPath();
      g.ellipse(0, 0, 1.95, 1.6, 0, 0, Math.PI * 2);
      g.fill();
      g.rotate(-a);
      g.fillStyle = '#f4a79a';
      g.beginPath();
      g.ellipse(-0.55, -0.6, 0.52, 0.4, -0.6, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }));
  return cutOut(pic, 1.7);
}

/** Snow on two mountains, a round sun behind them, and red tulips on the green hills. */
function mountains() {
  const pic = new Picture();
  piece(pic, filled(round(70.6, 24, 14.6)), '#e8a63a', { seed: 701, shade: 0 });
  piece(pic, shape([[44, 60], [47, 40], [52, 33.6], [57, 30], [62, 34], [66, 60]]), '#a9bfc6', { seed: 700, shade: 0.2 });
  const far = piece(pic, shape([[42, 70], [51, 51], [58, 42], [63.4, 33], [68, 27.4], [73, 33.6], [79, 41], [87, 52], [97, 66], [97, 80], [42, 80]]), '#7d9cab', { seed: 702, shade: 0.24 });
  piece(pic, shape([[50, 20], [84, 20], [84, 47], [79.6, 43.6], [76.6, 47.4], [72.6, 41.4], [69, 46.4], [65, 41.6], [61.6, 46], [56, 41]]), '#f6f3ea', { seed: 703, shade: 0, clip: far });
  piece(pic, shape([[68, 26], [98, 60], [98, 82], [80, 82], [77, 62], [71.4, 48], [70, 38]]), '#5f8092', { seed: 704, shade: 0, clip: far });
  piece(pic, shape([[68, 26], [84, 45], [79.8, 43.6], [76.6, 47.4], [72.6, 41.4], [70.6, 44]]), '#d5dcda', { seed: 705, shade: 0, clip: far });
  const near = piece(pic, shape([[3, 72], [10, 57], [18, 45], [25, 31], [31, 20], [36, 12], [42.4, 21], [49, 32], [57, 46], [66, 60], [74, 76], [70, 84], [3, 84]]), '#4d7186', { seed: 706, shade: 0.3 });
  piece(pic, shape([[36, 11], [78, 76], [74, 90], [47, 90], [44, 64], [38.4, 46], [39, 30]]), '#38586d', { seed: 707, shade: 0, clip: near });
  piece(pic, shape([[14, 8], [58, 8], [58, 40], [50.6, 36.4], [46.8, 41], [42.4, 33.4], [38.4, 40.6], [34, 34], [29.4, 40], [25.4, 35], [18, 40]]), '#fbf8ef', { seed: 708, shade: 0, clip: near });
  piece(pic, shape([[36, 11], [56, 40], [50.6, 36.4], [46.8, 41], [42.4, 33.4], [39.4, 38.6], [38.6, 26]]), '#d8dfdd', { seed: 709, shade: 0, clip: near });
  strokes(pic, ['M17 58 C20 52 22.6 47 25 43', 'M27.4 62 C29 55 31 50 32.4 45.6', 'M52 60 C54 65 57 69 60 73'], '#7f9fae', 1.1, { seed: 710, clip: near, strong: 0.8 });
  // The hills, one before the other.
  const back = piece(pic, filled('M97 64 C84 58 70 62 58 70 C46 76 34 80 30 88 L97 92 Z'), '#7f9f5b', { seed: 711, shade: 0.28 });
  strokes(pic, ['M68 69 C76 65 84 65 92 67.6', 'M62 76 C72 71.4 82 71 94 74'], '#a3bd78', 1.2, { seed: 712, clip: back });
  const front = piece(pic, filled('M3 70 C16 62.6 32 65 46 73 C62 81 80 81 97 76 L97 88 C97 92 94 94 90 94 L10 94 C6 94 3 92 3 88 Z'), '#557f43', { seed: 713, shade: 0.3 });
  strokes(pic, ['M8 73 C18 68.6 30 70 42 76', 'M54 83 C66 87 80 86.4 93 82', 'M10 88.6 C20 85.6 30 86 40 89'], '#86a65c', 1.2, { seed: 714, clip: front });
  for (const [k, [x, y, s]] of [[15.4, 80, 1.1], [27, 85.6, 1.2], [40, 83.6, 1.06], [66, 85.6, 1.18], [84.4, 85.4, 1.04]].entries()) {
    const spot = placed(x, y, k % 2 ? 5 : -5, s);
    strokes(pic, 'M0 0 L0 5.4', '#2f5330', 1, { seed: 715 + k, place: spot, dense: 1 });
    piece(pic, filled('M-3.3 -5.6 L-1.5 -3.8 L0 -6.4 L1.5 -3.8 L3.3 -5.6 C4 -1.6 2.6 1.2 0 1.2 C-2.6 1.2 -4 -1.6 -3.3 -5.6 Z', spot), '#c8362d', { seed: 720 + k, shade: 0.24 });
  }
  return cutOut(pic, 1.7);
}

/** The Newroz fire: crossed logs burning in a ring of stones, the flames round them from the ground up. */
function newroz() {
  const pic = new Picture();
  const log = (x, y, turn, long, seed) => {
    const spot = placed(x, y, turn);
    piece(pic, filled(`M${-long} -4.6 L${long} -4.6 L${long} 4.6 L${-long} 4.6 Z`, spot), '#7a4826', { seed, shade: 0.3 });
    strokes(pic, [`M${-long + 3} -1.4 L${long - 5} -1.8`, `M${-long + 8} 1.6 L${long - 9} 1.4`], '#4f2b14', 0.9, { seed: seed + 1, place: spot });
    piece(pic, filled(round(long, 0, 3.6, 4.7), spot), '#d9ab6e', { seed: seed + 2, shade: 0 });
    strokes(pic, round(long, 0, 1.6, 2.2), '#a06f3a', 0.7, { seed: seed + 3, place: spot, dense: 0.9 });
  };
  piece(pic, filled(round(50, 85, 41, 9)), '#5b4738', { seed: 730, shade: 0 });
  // The flames stand on the ground behind the logs, wider than the wood is burning, so no paper shows between them.
  piece(pic, filled('M49 4 C53 17 66 25 68.4 38 C70.4 34.6 71 31 70.4 26 C81 36 88 49 87 63 C86.4 72 85 80 80 88 L20 88 C15 80 12.6 72 12.8 63 C13 51 20.6 43 24.4 33 C28 37 30.4 41 31.4 46 C35 34 47 22 49 4 Z'), '#b5342a', { seed: 735, shade: 0.2 });
  strokes(pic, ['M19.6 66 C18.6 58 22 50 25.6 44', 'M81 64 C82 55 79 47 76 41', 'M50.6 14 C54 23 61 29 63.6 37'], '#dc6a45', 1.5, { seed: 736, dense: 0.6 });
  piece(pic, filled('M50.6 24 C53 35 63 40 65 51 C67 48.6 68 46 68 43 C75 50 80 59 79.4 69 C79 76 77 82 73 88 L27 88 C22.6 82 20.6 76 20.8 69 C21 60 26.6 54 29.4 47 C32.4 50.6 34 54.4 34.4 58 C37.4 48 49 38 50.6 24 Z'), '#df732c', { seed: 737, shade: 0.24 });
  piece(pic, filled('M50 42 C52 50 60 54 61.4 62 C63 60.4 63.8 59 64 57 C69 62.6 72 69 71 76 C70.4 81 68 85 65 88 L35 88 C31.6 85 29 81 28.8 76 C28.6 69.6 33 65 36.4 60 C38.6 62.4 39.8 64.6 40.4 67 C42 59 49.6 52 50 42 Z'), '#efb23f', { seed: 738, shade: 0.22 });
  piece(pic, filled('M50 58 C51.6 65 59 69 60 77 C60.6 82 58 86 55 88 L45 88 C41.6 86 39.6 82 40 77.6 C40.6 70 49.4 66 50 58 Z'), '#fae7b0', { seed: 739, shade: 0.12 });
  // Ash lies over the foot of the flames, so none shows under the logs.
  piece(pic, filled('M12 83 C24 80.6 38 80 50 80 C62 80 76 80.6 88 83 C86 89 70 93 50 93 C30 93 14 89 12 83 Z'), '#5b4738', { seed: 740, shade: 0 });
  log(51, 81, -9, 36, 731);
  log(49, 81.6, 189, 36, 741);
  // Two tongues come up over the wood, which glows where they stand.
  for (const [k, [x, wide, tall]] of [[35.4, 7, 19], [63.6, 8, 23]].entries()) {
    const spot = placed(x, 84, k ? 4 : -4);
    const tongue = (w, h) => `M0 ${-h} C${w * 0.16} ${-h * 0.72} ${w} ${-h * 0.6} ${w} ${-h * 0.26} C${w} ${-h * 0.04} ${w * 0.56} 0 0 0 C${-w * 0.56} 0 ${-w} ${-h * 0.04} ${-w} ${-h * 0.3} C${-w} ${-h * 0.56} ${-w * 0.3} ${-h * 0.66} 0 ${-h} Z`;
    piece(pic, filled(tongue(wide, tall), spot), '#df732c', { seed: 744 + k * 3, shade: 0.2 });
    piece(pic, filled(tongue(wide * 0.56, tall * 0.62), spot), '#f3c45a', { seed: 745 + k * 3, shade: 0.12 });
  }
  // The stones lie round it, nearest last.
  const stones = [[9.6, 84, 6.4, 5], [90.6, 84.4, 6.4, 5], [20, 89, 7.6, 5.8], [80, 89.4, 7.6, 5.8], [34.6, 91, 8, 5.8], [65.4, 91.2, 8, 5.8], [50, 91.6, 8.6, 5.8]];
  for (const [k, [x, y, rx, ry]] of stones.entries()) {
    piece(pic, filled(`M${x - rx} ${y + ry * 0.5} C${x - rx * 1.08} ${y - ry * 0.5} ${x - rx * 0.5} ${y - ry} ${x + rx * 0.1} ${y - ry} C${x + rx * 0.8} ${y - ry * 0.95} ${x + rx * 1.1} ${y - ry * 0.2} ${x + rx} ${y + ry * 0.5} C${x + rx * 0.8} ${y + ry} ${x - rx * 0.8} ${y + ry} ${x - rx} ${y + ry * 0.5} Z`), ['#8a8f8c', '#7b817f', '#979b95'][k % 3], { seed: 751 + k, shade: 0.34 });
    strokes(pic, `M${x - rx * 0.6} ${y - ry * 0.35} C${x - rx * 0.3} ${y - ry * 0.7} ${x} ${y - ry * 0.75} ${x + rx * 0.35} ${y - ry * 0.68}`, '#c4c6bd', 1, { seed: 761 + k });
  }
  return cutOut(pic, 1.7);
}

/** A small kilim laid askew: three stepped medallions between borders of teeth, tassels at both ends. */
function kilim() {
  const pic = new Picture();
  const [red, cream, blue, gold, green] = ['#a5302b', '#f3e6c8', '#2c4a63', '#d79a3a', '#3f6f5b'].map(hex);
  const [turn, long, wide] = [-24, 40.6, 26];
  const at = placed(50, 50, turn);
  const tassels = Array.from({ length: 11 }, (_, k) => -wide + 2.6 + k * ((wide * 2 - 5.2) / 10));
  for (const side of [-1, 1]) for (const [k, v] of tassels.entries()) piece(pic, filled(`M${side * (long - 1)} ${v - 1.5} L${side * (long + 6)} ${v - 1.9} L${side * (long + 6.4)} ${v + 1.9} L${side * (long - 1)} ${v + 1.5} Z`, at), '#e9d9b6', { seed: 771 + k + (side > 0 ? 20 : 0), shade: 0 });
  const [c, s] = [Math.cos((-turn * Math.PI) / 180), Math.sin((-turn * Math.PI) / 180)];
  const weave = noise(781);
  const woven = (x, y) => {
    const [dx, dy] = [x - 50, y - 50];
    const [u, v] = [dx * c - dy * s, dx * s + dy * c];
    // How far in from the nearest edge; the border runs round all four sides.
    const [iu, iv] = [long - Math.abs(u), wide - Math.abs(v)];
    const inside = Math.min(iu, iv);
    const along = iu < iv ? v : u;
    let paint = red;
    if (inside < 2.2) paint = green;
    else if (inside < 3.2) paint = cream;
    else if (inside < 7.6) {
      const tooth = Math.abs(((((along + 400) % 5.2) / 5.2) * 2 - 1));
      paint = inside - 3.2 > tooth * 4.4 ? blue : gold;
    } else if (inside < 8.6) paint = cream;
    else {
      const each = 21;
      const near = Math.max(-1, Math.min(1, Math.round(u / each)));
      const q = 1.2;
      // Half medallions grow in from the long borders between the whole ones.
      const side = (Math.ceil(Math.abs(Math.abs(u) - each / 2) / q) + Math.ceil((wide - 8.6 - Math.abs(v)) / q)) * q;
      const corner = (Math.ceil((long - 8.6 - Math.abs(u)) / q) + Math.ceil((wide - 8.6 - Math.abs(v)) / q)) * q;
      const far = (Math.ceil(Math.abs(u - near * each) / q) + Math.ceil(Math.abs(v) / q)) * q;
      const tint = near ? blue : green;
      if (far <= 2 * q) paint = cream;
      else if (far <= 4 * q) paint = near ? gold : red;
      else if (far <= 5 * q) paint = cream;
      else if (far <= 8 * q) paint = tint;
      else if (far <= 9 * q) paint = cream;
      else if (Math.min(side, corner) <= 3 * q) paint = gold;
      else if (Math.min(side, corner) <= 5 * q) paint = blue;
      else if (Math.min(side, corner) <= 6 * q) paint = cream;
    }
    const thread = 0.95 + 0.05 * Math.sin(u * 7) * Math.sin(v * 7) + weave(u * 2.4, v * 2.4) * 0.05;
    return paint.map((k) => k * thread);
  };
  piece(pic, filled(`M${-long} ${-wide} L${long} ${-wide} L${long} ${wide} L${-long} ${wide} Z`, at), woven, { seed: 782, shade: 0.24 });
  return cutOut(pic, 1.7);
}

/** One red rose, its petals laid round one another, on a stem with leaves. */
function rose() {
  const pic = new Picture();
  const green = { light: '#7f9b5c', dark: '#456540' };
  stem(pic, [[50, 52], [53, 76], [47, 97]], 3.2, { ...green, seed: 791 });
  leaf(pic, [50.6, 84], [16, 71], 15, { ...green, bow: 0.18, veins: 5, seed: 792 });
  leaf(pic, [51.4, 77], [85, 69], 15, { ...green, bow: -0.2, veins: 5, seed: 793 });
  for (const [k, a] of [-0.5, 0.35, 1.2, 1.95, 2.8, 3.65].entries()) leaf(pic, [50 + Math.cos(a) * 20, 36 + Math.sin(a) * 20], [50 + Math.cos(a) * 36, 36 + Math.sin(a) * 34], 9, { ...green, seed: 794 + k });
  const [x, y] = [50, 36];
  const rounds = [[5, 31, 34, '#94212a', '#b02b30', 0.2], [5, 23.6, 27, '#a3242c', '#c43a37', 0.9], [4, 16.4, 21, '#94212a', '#b9302f', 0.35], [3, 10.4, 15, '#a3242c', '#cd4a41', 1.1]];
  for (const [n, [count, far, wide, root, body, turn]] of rounds.entries()) {
    for (let k = 0; k < count; k++) {
      const a = turn + (k / count) * Math.PI * 2;
      petal(pic, {
        line: [[x, y], [x + Math.cos(a) * far * 0.5, y + Math.sin(a) * far * 0.5], [x + Math.cos(a) * far, y + Math.sin(a) * far]],
        wide,
        kind: 'round',
        seed: 800 + n * 10 + k,
        shade: 0.34,
        spread: 1.6,
        paint: veined({ root: hex(root), body: hex(body), tip: hex(body).map((v) => v * 1.1), lines: 0, seed: n * 7 + k }),
      });
    }
  }
  piece(pic, filled(round(x, y, 6.4)), '#8a1c25', { seed: 841, shade: 0.3 });
  strokes(pic, 'M50 36.4 C51.4 35.2 52.6 36.8 51.4 38.2 C49.6 40 46.6 38.4 46.8 35.6 C47 32.4 51 31 53.4 33.2', '#dd6a5c', 1.2, { seed: 842, dense: 0.9 });
  return cutOut(pic, 1.7);
}

const HEART = 'M50 92 C36 82 6 63 6 35.6 C6 19 18 9.4 30 9.4 C39 9.4 46 14.4 50 22 C54 14.4 61 9.4 70 9.4 C82 9.4 94 19 94 35.6 C94 63 64 82 50 92 Z';

/** A heart of red paper with a stitched edge and a tulip between two sprigs cut in cream. */
function heart() {
  const pic = new Picture();
  piece(pic, filled(HEART), '#bb332c', { seed: 851, shade: 0 });
  pic.paste(drawn((g) => {
    g.translate(50, 47.6);
    g.scale(0.85, 0.85);
    g.translate(-50, -48.6);
    g.setLineDash([3.4, 3.1]);
    g.lineCap = 'round';
    g.lineWidth = 1.25;
    g.strokeStyle = '#f6e9cd';
    g.stroke(new Path2D(HEART));
  }));
  const cream = '#f8edd3';
  const motif = placed(6, 8.6, 0, 0.88);
  strokes(pic, 'M50 46 L50 77', cream, 1.9, { seed: 853, place: motif, dense: 1 });
  piece(pic, filled('M40 25.6 C42.6 28.4 44.6 30 46 30.8 C47.2 27.6 48.6 25 50 23 C51.4 25 52.8 27.6 54 30.8 C55.4 30 57.4 28.4 60 25.6 C62.4 36 59.6 48 50 48.6 C40.4 48 37.6 36 40 25.6 Z', motif), cream, { seed: 854, shade: 0.2 });
  strokes(pic, ['M46 34 C46.2 38 47.4 42 49 44.6', 'M54 34 C53.8 38 52.6 42 51 44.6'], '#bb332c', 1.1, { seed: 855, place: motif, dense: 0.95 });
  for (const side of [-1, 1]) {
    const half = (g) => {
      motif(g);
      g.translate(50, 0);
      g.scale(side, 1);
    };
    piece(pic, filled('M0.4 76.6 C7 76.4 13 73 16.4 66.4 C9 66 3 69.4 0.4 76.6 Z', half), cream, { seed: 857 + side, shade: 0.2 });
    // A sprig whose leaves grow out of it in pairs.
    strokes(pic, 'M0.4 66 C12 60 23 50 27 34', cream, 1.5, { seed: 860 + side, place: half, dense: 1 });
    for (const [k, [x, y, turn]] of [[15.4, 54.4, -112], [15.4, 54.4, 12], [22.2, 45.6, -122], [22.2, 45.6, 2]].entries()) {
      piece(pic, filled('M-0.6 0 C2.4 -3 6.4 -2.9 9 0 C6.4 2.9 2.4 3 -0.6 0 Z', (g) => {
        half(g);
        placed(x, y, turn, 0.92)(g);
      }), cream, { seed: 863 + k + side * 5, shade: 0 });
    }
    dots(pic, [[27.4, 32.4, 2.3]], cream, half);
  }
  return cutOut(pic, 1.7);
}

/** A star folded from gold paper: one side of every ridge lit, the other in shade. */
function star() {
  const pic = new Picture();
  const tips = starry(50, 53, 47, 20.4);
  piece(pic, shape(tips), '#e0a63a', { seed: 871, shade: 0 });
  for (let k = 0; k < 10; k++) {
    const [a, b] = [tips[k], tips[(k + 1) % 10]];
    // Light comes from the upper left: the folds that face it are pale.
    const [mx, my] = [(a[0] + b[0]) / 2 - 50, (a[1] + b[1]) / 2 - 53];
    const facing = (-mx * 0.5 - my * 0.7) / Math.hypot(mx, my);
    const lit = blend(hex(k % 2 ? '#e3a93e' : '#c5832a'), hex(k % 2 ? '#f8df9a' : '#e2ab44'), clamp(facing * 0.5 + 0.5));
    piece(pic, shape([[50, 53], a, b]), lit, { seed: 872 + k, shade: 0 });
  }
  return cutOut(pic, 1.7);
}

/** The new moon over a bank of cloud, on a round of night. */
function moon() {
  const pic = new Picture();
  const night = piece(pic, filled(round(50, 50, 44.6)), '#24405a', { seed: 891, shade: 0 });
  strokes(pic, round(50, 50, 41.2), '#5b7f97', 0.9, { seed: 892, dense: 0.8 });
  const crescent = piece(pic, filled('M59 14.6 C37 14 21.6 29 21.6 48.6 C21.6 68 37 82.6 57 81.6 C66 81 73.6 77 79 70.6 C62.6 73.6 45 63.6 43.6 46 C42.6 33 49 21.6 59 14.6 Z'), '#f0cf7e', { seed: 893, shade: 0.4 });
  strokes(pic, ['M29 54 C28 44 31 34 38 27', 'M34.6 60 C38 68 45 73.6 53 75.4'], '#fbeabb', 1.6, { seed: 894, clip: crescent, dense: 0.7 });
  dots(pic, [[66, 24, 1.3], [79, 36, 1.7], [60.6, 40, 1.1], [73, 52, 1.2], [15, 41, 1.2], [22, 25, 1.4], [84.6, 53, 1]], '#fbeec9');
  piece(pic, filled('M10 74 C12 67 21 65.6 25.6 70 C29 62.6 41 62.6 44.6 70 C49 67 56 68.4 58 73.6 C64 71 72 73 73.6 78.6 C76 84 72 97 50 97 C28 97 6 90 10 74 Z'), '#8fb0bd', { seed: 896, shade: 0.34, clip: night });
  piece(pic, filled('M32 84 C34 78 42 77 46 81 C50 75 60 75.6 63 82 C68 79 76 80 78 85 C82 90 70 98 50 98 C36 98 29 92 32 84 Z'), '#dfe8e4', { seed: 897, shade: 0.3, clip: night });
  return cutOut(pic, 1.7);
}

const PUFF = 'M-19 8.6 C-25 8 -26.4 -0.6 -20.4 -3 C-20.6 -9 -13 -11.6 -9.4 -7.6 C-6 -15 6 -15 9 -7.4 C13.4 -11 21 -7.6 20.4 -1.8 C26 0 25 8 19 8.6 Z';

/** A rainbow of five papers with a cloud at each foot. */
function rainbow() {
  const pic = new Picture();
  const bands = ['#bf3a30', '#dd7a33', '#e8b044', '#5d8b52', '#3d7391'];
  for (const [k, colour] of bands.entries()) {
    const r = 42.6 - k * 5.9;
    const lies = piece(pic, filled(`M${50 - r} 74 L${50 - r} 58 A${r} ${r} 0 0 1 ${50 + r} 58 L${50 + r} 74 L${50 + r - 6.6} 74 L${50 + r - 6.6} 58 A${r - 6.6} ${r - 6.6} 0 0 0 ${50 - r + 6.6} 58 L${50 - r + 6.6} 74 Z`), colour, { seed: 901 + k, shade: k ? 0.22 : 0 });
    const at = r - 2.2;
    strokes(pic, `M${50 - at * 0.95} ${58 - at * 0.31} A${at} ${at} 0 0 1 ${50 - at * 0.31} ${58 - at * 0.95}`, css(blend(hex(colour), [1, 0.96, 0.86], 0.36)).replace(/rgba\((\d+),(\d+),(\d+),1\)/, (_, a, b, c) => `#${[a, b, c].map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`), 1.1, { seed: 911 + k, clip: lies });
  }
  for (const [k, x] of [21, 79].entries()) {
    piece(pic, filled(PUFF, placed(x, 78, 0, 0.84, k ? -1 : 1)), '#c9d9da', { seed: 921 + k, shade: 0.3 });
    piece(pic, filled(PUFF, placed(x + (k ? -2 : 2), 81.6, 0, 0.62, k ? 1 : -1)), '#f7f4ea', { seed: 923 + k, shade: 0.2 });
  }
  return cutOut(pic, 1.7);
}

/** A cloud asleep. */
function cloud() {
  const pic = new Picture();
  const puff = piece(pic, filled('M22 78 C8 77.6 2.6 62 13 54 C9.6 40 25 30 36 37 C41 19 68 18.4 74 36 C86 33 96 45 90.6 56 C99 64.6 93 77.6 80 78 Z'), '#a9c8d3', { seed: 931, shade: 0 });
  piece(pic, filled('M14 70 C22 62 32 66 37 71 C44 63 58 63 63 71 C70 65 82 65 90 71 L92 84 L10 84 Z'), '#cfe0e2', { seed: 932, shade: 0, clip: puff });
  strokes(pic, ['M17 52 C15.6 45 21 39.6 28 40.6', 'M42 34 C46 26 57 24 64 29.4', 'M80 41 C86 41.6 88.6 47 86.6 52'], '#e4eff0', 1.9, { seed: 933, clip: puff, dense: 0.7 });
  dots(pic, [[33.6, 60, 5, 3.4], [68.4, 60, 5, 3.4]], '#e2a094');
  strokes(pic, ['M35.6 51.4 C38 54.6 43 54.6 45.4 51.4', 'M56.6 51.4 C59 54.6 64 54.6 66.4 51.4', 'M47.6 59 C49 61.4 53 61.4 54.4 59'], '#2f4a58', 1.8, { seed: 934, dense: 1 });
  return cutOut(pic, 1.7);
}

/** Three little stars cut from gold paper, for letters written with them long ago. */
function sparkle() {
  const pic = new Picture();
  for (const [k, [x, y, r, turn, colour]] of [[40, 45, 33, -0.12, '#e2a93d'], [76, 24, 17, 0.2, '#f1cd79'], [75, 74, 21, 0.06, '#cf8d2e']].entries()) piece(pic, shape(starry(x, y, r, r * 0.47, { turn: turn - Math.PI / 2 })), colour, { seed: 941 + k, shade: 0 });
  return cutOut(pic, 1.7);
}

export const THINGS = {
  hevalo, streak, zer, gift, chest, pigeon, book, trophy,
  tea, saz, narcissus, pomegranate, mountains, newroz, kilim, rose,
  heart, star, moon, rainbow, cloud, sparkle,
};
