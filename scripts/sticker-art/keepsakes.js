// What one keeps between the pages of a book: stamps, letters, pressed plants, a seal, lace, and small painted animals.
import { Picture, U, blend, clamp, crayon, depth, drawn, fbm, hex, mask, noise, paperLight, printed, scrap, shape, soft, step, torn } from './kit.js';
import { dots, piece, placed, strokes } from './creatures.js';
import { bloom, bow, cutOut, daisy, leaf, stem } from './flora.js';
import { HEART, INK, cutRound, filled, fit, ink, put, write } from './letters.js';
import { columns } from './print.js';
import { layTape } from './scraps.js';

const WHITE = hex('#fbf8f1');

/** Lays a scrap over what is there, in the shade it casts on it. */
function lie(pic, tear, colour, light, how) {
  const under = soft(tear.all, 0.9);
  const off = Math.round(5 * (pic.w + 1));
  pic.lay((i) => (i > off && pic.a[i] > 0.5 ? under[i - off] * 0.26 : 0), hex('#2b1d12'));
  return scrap(pic, tear, colour, light, how);
}

const ring = (x, y, r) => `M${x - r} ${y} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0`;

/** A stamp's paper with its bitten edge, about the middle. */
const stampPaper = (w, h, each = 5.2, r = 1.45) => (g) => {
  g.fillRect(-w / 2, -h / 2, w, h);
  g.globalCompositeOperation = 'destination-out';
  const [across, down] = [Math.round(w / each), Math.round(h / each)];
  for (let k = 0; k <= across; k++) for (const y of [-h / 2, h / 2]) g.fill(new Path2D(ring(-w / 2 + (k * w) / across, y, r)));
  for (let k = 0; k <= down; k++) for (const x of [-w / 2, w / 2]) g.fill(new Path2D(ring(x, -h / 2 + (k * h) / down, r)));
};
const clean = { rough: 0, fine: 0.09, rim: [0, 0.04], ragged: 0 };

/** The post office's mark: two rings, or a round and its waves, in broken ink. */
const postmark = (pic, x, y, r, seed, { colour = hex('#2d2a2c'), turn = 0, waves = 1, strong = 0.72 } = {}) => {
  const inked = printed(mask(put((g) => {
    g.lineWidth = 0.75;
    g.stroke(new Path2D(`${ring(0, 0, r)} ${ring(0, 0, r * 0.72)}`));
    fit(write('HEWLÊR', { font: 'Vazirmatn', track: 2 }), { x: -r * 0.52, y: -r * 0.2, w: r * 1.04, h: r * 0.4 })(g);
    // The waves run out to the right of the rings, or to the left with -1.
    g.scale(waves || 1, 1);
    if (waves) for (let k = -2; k <= 2; k++) g.stroke(new Path2D(`M${r * 1.08} ${k * r * 0.3} c${r * 0.3} ${-r * 0.18} ${r * 0.5} ${r * 0.18} ${r * 0.8} 0 s${r * 0.5} ${r * 0.18} ${r * 0.8} 0`));
  }, { x, y, turn })), seed, { worn: 0.85, strength: strong });
  const paper = pic.a.slice();
  return pic.lay((i, u, v) => (paper[i] > 0.9 ? inked(i, u, v) : 0), colour);
};

/** An old stamp: a white flower among its leaves on grey green, worn by its journey. */
function stampFlower() {
  const pic = new Picture();
  const lean = (draw) => put(draw, { turn: 3 });
  const light = paperLight({ seed: 701, tooth: 0.8 });
  scrap(pic, torn(mask(lean(stampPaper(66, 86))), { seed: 702, ...clean }), hex('#efe6cf'), light);
  const old = fbm(703, 4);
  const panel = mask(lean((g) => g.fillRect(-27, -37, 54, 74)));
  pic.lay(panel, (x, y, i) => blend(hex('#b9bda4'), hex('#98a28a'), clamp(0.4 + old(x * 0.06, y * 0.06))).map((c) => c * light[i]));
  const green = { light: '#7d9468', dark: '#3f5a40' };
  stem(pic, [[50, 52], [52, 70], [47, 84]], 1.7, { ...green, seed: 704 });
  leaf(pic, [51, 72], [70, 58], 9, { ...green, bow: -0.2, seed: 705, veins: 6 });
  leaf(pic, [50, 77], [30, 64], 9, { ...green, bow: 0.2, seed: 706, veins: 6 });
  leaf(pic, [49, 82], [68, 78], 7, { ...green, bow: 0.16, seed: 707, veins: 5 });
  bloom(pic, 49, 42, 19, { count: 6, seed: 708, root: '#d9d2b0', body: '#f6f0de', tip: '#fbf7ea', core: '#c99a3e', wide: 1.06 });
  bloom(pic, 67, 30, 7, { count: 5, seed: 709, root: '#d9d2b0', body: '#f3ecd8', core: '#c99a3e' });
  ink(pic, lean((g) => {
    fit(write('21', { font: 'Lora', weight: 700 }), { x: -24, y: -34, w: 9, h: 7 })(g);
    fit(write('HEVALO', { font: 'Lora', weight: 600, track: 2 }), { x: -13, y: 31, w: 26, h: 4 })(g);
  }), hex('#fbf6e6'), 710);
  postmark(pic, 66, 74, 12, 711, { turn: 12, waves: -1 });
  // Only what lies on the paper keeps the mark.
  const paper = mask(lean(stampPaper(66, 86)));
  for (let i = 0; i < pic.a.length; i++) pic.a[i] *= paper[i];
  return pic.shade();
}

/** A stamp printed from a carved block in one brown ink. */
function stampBlock() {
  const lean = (draw) => put(draw, { turn: -4 });
  const light = paperLight({ seed: 721, tooth: 1.1 });
  const spots = fbm(723, 4);
  const pic = scrap(new Picture(), torn(mask(lean(stampPaper(64, 84))), { seed: 722, ...clean }), (x, y) => blend(hex('#e9d6ae'), hex('#d2b684'), clamp(0.3 + spots(x * 0.07, y * 0.07))), light);
  const block = mask(lean((g) => {
    g.lineWidth = 1.5;
    g.strokeRect(-26, -36, 52, 72);
    g.lineWidth = 0.6;
    g.strokeRect(-23.6, -33.6, 47.2, 67.2);
    // Flower, buds and leaves, with the cuts of the knife left open.
    for (let k = 0; k < 6; k++) {
      g.save();
      g.translate(0, -9);
      g.rotate((k * Math.PI) / 3);
      g.fill(new Path2D('M0 -3 C-9 -6 -9.5 -17 0 -19.4 C9.5 -17 9 -6 0 -3 Z'));
      g.restore();
    }
    g.lineWidth = 1.7;
    g.stroke(new Path2D('M0 4 C1 14 -1 22 0 31 M0 18 C8 15 14 9 18 3 M0 23 C-8 20 -14 14 -18 7'));
    for (const [x, y, t] of [[19.4, -1, 26], [-19.4, 3, -26]]) put(filled('M0 5 C-5 2 -4.4 -5 0 -8.4 C4.4 -5 5 2 0 5 Z'), { x, y, turn: t })(g);
    for (const [x, y, t] of [[2, 27, 62], [-2, 30, -62], [9, 14, 100], [-9, 19, -100]]) put(filled('M0 0 C-5 -4 -4 -11 0 -15 C4 -11 5 -4 0 0 Z'), { x, y, turn: t })(g);
    g.globalCompositeOperation = 'destination-out';
    g.lineWidth = 0.75;
    for (let k = 0; k < 6; k++) {
      g.save();
      g.translate(0, -9);
      g.rotate((k * Math.PI) / 3);
      g.stroke(new Path2D('M0 -6 V-14.6 M-2.6 -7.4 L-3.6 -12.6 M2.6 -7.4 L3.6 -12.6'));
      g.restore();
    }
    g.lineWidth = 1.2;
    g.stroke(new Path2D(ring(0, -9, 3.5)));
  }));
  pic.lay(printed(block, 724, { worn: 0.8, strength: 0.92, uneven: 0.3 }), hex('#6b3f28'));
  return ink(pic, lean((g) => {
    fit(write('½', { font: 'Lora', weight: 700 }), { x: -21, y: -31, w: 7, h: 8 })(g);
    fit(write('½', { font: 'Lora', weight: 700 }), { x: 14, y: -31, w: 7, h: 8 })(g);
  }), hex('#6b3f28'), 725, { worn: 0.5 }).shade();
}

/** A grey stamp engraved line by line with a heart. */
function stampHeart() {
  const lean = (draw) => put(draw, { turn: 5 });
  const light = paperLight({ seed: 731, tooth: 0.7 });
  const pic = scrap(new Picture(), torn(mask(lean(stampPaper(76, 74))), { seed: 732, ...clean }), hex('#f1ede2'), light);
  const inside = mask(lean(put(filled(HEART), { x: 0, y: -1.5, s: 2.3 })));
  const d = depth(inside);
  const frame = mask(lean((g) => g.fillRect(-31.5, -30.5, 63, 61)));
  const grey = hex('#4c5256');
  const [cs, sn] = [Math.cos((-5 * Math.PI) / 180), Math.sin((-5 * Math.PI) / 180)];
  // The ground is ruled level; in the heart the lines bow, and thicken towards its shaded side.
  pic.lay((i, x, y) => {
    if (frame[i] < 0.02) return 0;
    const [u, v] = [(x - 50) * cs - (y - 50) * sn, (x - 50) * sn + (y - 50) * cs];
    const line = (at, each, wide) => step(0.16, -0.16, Math.abs((((at / each) % 1) + 1) % 1 - 0.5) * each - (each / 2) * wide);
    if (d[i] < -1.1) return frame[i] * line(v, 1.05, 0.5) * 0.85;
    if (d[i] < 0) return 0;
    const shaded = clamp(0.3 + (u + v) * 0.012 + step(9, 1, d[i]) * 0.3);
    return Math.max(line(v + (u * u) / 52, 1.25, shaded), line(u - v * 0.5 + (v * v) / 70, 1.5, clamp(shaded - 0.28))) * 0.95;
  }, grey);
  ink(pic, lean((g) => {
    g.lineWidth = 0.8;
    g.strokeRect(-31.5, -30.5, 63, 61);
  }), grey, 733);
  pic.lay(printed(mask(lean((g) => {
    g.fillRect(-30, 21.4, 22, 7.6);
  })), 734, { worn: 0.1, strength: 1 }), hex('#f1ede2'));
  ink(pic, lean(fit(write('EVÎN', { font: 'Lora', weight: 700, track: 1 }), { x: -28, y: 23, w: 18, h: 5 })), grey, 735);
  postmark(pic, 71, 29, 12, 736, { turn: 14, waves: 0 });
  const paper = mask(lean(stampPaper(76, 74)));
  for (let i = 0; i < pic.a.length; i++) pic.a[i] *= paper[i];
  return pic.shade();
}

const SAYINGS = ['Çiya çiqas bilind be,', 'wê rê pê keve.', 'Dinya gulek e,', 'bêhn bike û bide', 'hevalê xwe.', 'Dar li ser koka', 'xwe şîn dibe.'];
/** A letter written by hand. */
const letter = (g, { x, y, size, lead, turn = 0, rows = 7 }) => put((h) => {
  h.font = `${size}px PinyonScript`;
  for (let k = 0; k < rows; k++) h.fillText(SAYINGS[k % SAYINGS.length], 0, k * lead);
}, { x, y, turn })(g);

/** Lays what is written on a scrap's face. */
const on = (pic, tear, light, draw) => pic.paste(drawn(draw), { cover: (s, i) => s * tear.face[i], colour: (c, x, y, i) => c.map((v) => v * light[i]) });

/** A letter, a stamp with a daisy, brown paper and a dried sprig, taped together. */
function collage() {
  const pic = new Picture();
  const kraft = paperLight({ seed: 741, tooth: 1.1 });
  scrap(pic, torn(mask(shape([[30, 8], [60, 5], [92, 10], [95, 40], [90, 72], [62, 74], [34, 70], [28, 40]])), { seed: 742, rough: 1.3, rim: [0.3, 2] }), hex('#c39a68'), kraft, { white: hex('#e2c9a2') });
  const paper = paperLight({ seed: 743, tooth: 0.7 });
  const old = fbm(744, 4);
  const page = torn(mask(shape([[5, 40], [30, 36], [56, 40], [74, 38], [77, 62], [72, 92], [44, 95], [18, 92], [4, 94], [7, 66]])), { seed: 745, rough: 1.4, rim: [0.4, 2.4] });
  lie(pic, page, (x, y) => blend(hex('#f1e4c8'), hex('#dfc99f'), clamp(0.25 + old(x * 0.06, y * 0.06))), paper);
  on(pic, page, paper, (g) => {
    g.fillStyle = '#4a3a30';
    letter(g, { x: 31, y: 66.5, size: 7.2, lead: 5.8, turn: -2, rows: 5 });
  });
  const lean = (draw) => put(draw, { x: 60, y: 33, turn: 6 });
  const stampLight = paperLight({ seed: 746, tooth: 0.8 });
  lie(pic, torn(mask(lean(stampPaper(42, 50, 4.2, 1.15))), { seed: 747, ...clean }), hex('#f6efdc'), stampLight);
  pic.lay(mask(lean((g) => g.fillRect(-17.4, -21.4, 34.8, 42.8))), (x, y, i) => hex('#7f9b8c').map((c) => c * stampLight[i]));
  stem(pic, [[60, 34], [59, 46], [56, 53]], 1.2, { seed: 748 });
  leaf(pic, [59, 45], [70, 41], 4.6, { bow: -0.2, seed: 749 });
  daisy(pic, 61, 29, 12.4, { count: 15, seed: 750, core: 0.32 });
  ink(pic, lean(fit(write('15', { font: 'Lora', weight: 700 }), { x: -15, y: 13, w: 7, h: 5.6 })), hex('#fbf6e6'), 751);
  postmark(pic, 79, 49, 9.4, 752, { turn: -14, waves: 0, strong: 0.6 });
  const dry = { light: '#b08a57', dark: '#71502d' };
  stem(pic, [[15, 87], [19, 56], [14, 20]], 0.95, { ...dry, seed: 753 });
  for (const [k, [x, y, u, v]] of [[16.4, 74, 26, 66], [17, 66, 7, 58], [17.4, 57, 27, 47], [17, 48, 7, 40], [16.4, 40, 25, 31], [15.6, 32, 8, 25], [14.8, 26, 21, 17], [14, 21, 10, 11]].entries()) leaf(pic, [x, y], [u, v], 3.6, { light: k % 2 ? '#c39b62' : '#a98150', dark: '#7a5732', bow: k % 2 ? 0.16 : -0.16, seed: 754 + k });
  layTape(pic, { x: 17, y: 81, long: 22, wide: 7.6, turn: -18, seed: 770, teeth: 5 }, { colour: hex('#c98f3c'), strong: 0.8 });
  layTape(pic, { x: 86, y: 14, long: 22, wide: 7, turn: 34, seed: 771, teeth: 5 }, { colour: hex('#71845c'), strong: 0.8 });
  return pic.shade();
}

/** One frond of a fern, pressed flat. */
function fern(pic, foot, tip, wide, { light, dark, seed }) {
  const [dx, dy] = [tip[0] - foot[0], tip[1] - foot[1]];
  const long = Math.hypot(dx, dy);
  const [ux, uy] = [dx / long, dy / long];
  const at = (t) => [foot[0] + dx * t - uy * Math.sin(t * 2.6) * 3.4, foot[1] + dy * t + ux * Math.sin(t * 2.6) * 3.4];
  stem(pic, [foot, at(0.5), tip], 0.9, { light, dark, seed });
  for (let k = 0; k < 17; k++) {
    const t = 0.16 + (k / 17) * 0.82;
    const [x, y] = at(t);
    const reach = wide * Math.sin(Math.PI * (0.12 + (1 - t) * 0.72)) * (t > 0.9 ? 0.7 : 1);
    for (const side of [-1, 1]) {
      const [a, b] = [-uy * side * 0.88 + ux * 0.47, ux * side * 0.88 + uy * 0.47];
      leaf(pic, [x, y], [x + a * reach, y + b * reach], Math.max(1.5, reach * 0.24), { light, dark, bow: side * 0.1, seed: seed + k * 2 + (side > 0 ? 1 : 0) });
    }
  }
}

/** A page from a book, a lined slip and a pressed fern under one strip of tape. */
function fernPage() {
  const pic = new Picture();
  const book = paperLight({ seed: 781, tooth: 0.8 });
  const page = torn(mask(shape([[8, 10], [34, 7], [66, 9], [70, 34], [66, 62], [69, 88], [40, 92], [10, 90], [7, 50]])), { seed: 782, rough: 1.3, rim: [0.4, 2.2] });
  scrap(pic, page, hex('#eadcc0'), book);
  on(pic, page, book, (g) => {
    g.fillStyle = '#4b423a';
    columns(g, { x: 13, y: 14, w: 49, h: 66, size: 2.5, wide: 49, from: 5, ink: '#4b423a' });
  });
  const kraft = paperLight({ seed: 783, tooth: 1.1 });
  const slip = torn(mask((g) => {
    shape([[40, 34], [94, 28], [96, 78], [45, 84]])(g);
    g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 6; k++) g.fill(new Path2D(ring(45 + k * 0.42, 40 + k * 7.8, 1.25)));
  }), { seed: 784, rough: 0.2, rim: [0, 0.4], ragged: 0.2 });
  lie(pic, slip, hex('#cda675'), kraft, { white: hex('#e4cda8') });
  on(pic, slip, kraft, (g) => {
    g.strokeStyle = 'rgba(96,66,38,.5)';
    g.lineWidth = 0.32;
    for (let k = 0; k < 7; k++) g.stroke(new Path2D(`M50 ${41.6 + k * 5.6} L94 ${36.8 + k * 5.6}`));
  });
  fern(pic, [62, 90], [54, 14], 17, { light: '#7c8d56', dark: '#4a5a34', seed: 790 });
  return layTape(pic, { x: 61, y: 72, long: 34, wide: 8.4, turn: -9, seed: 830, teeth: 6 }, { colour: hex('#e6d9b8'), strong: 0.72 }).shade();
}

/** A folded card shut with red wax, a tulip pressed into it: with love. */
function sealCard() {
  const light = paperLight({ seed: 841, tooth: 1.3, hills: 0.8 });
  const tear = torn(mask(shape([[4, 20], [50, 18], [96, 20], [97, 50], [96, 81], [50, 83], [4, 81], [3, 50]])), { seed: 842, rough: 0.7, fine: 0.5, rim: [0.2, 1.6] });
  const pic = scrap(new Picture(), tear, hex('#eee2ca'), light);
  ink(pic, fit(write('Bi hezkirin', { font: 'PinyonScript' }), { x: 14, y: 26, w: 72, h: 19 }), hex('#3a2c28'), 843, { face: tear.face });
  const run = noise(844);
  const wax = mask(put((g) => {
    g.beginPath();
    for (let a = 0; a < Math.PI * 2; a += 0.04) {
      const r = 14.6 + run(Math.cos(a) * 1.7 + 5, Math.sin(a) * 1.7) * 2.4;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  }, { y: 63 }));
  const d = depth(wax);
  const under = soft(wax, 0.9);
  const off = 6 * pic.w + 3;
  pic.lay((i) => (i > off ? under[i - off] * 0.34 : 0), hex('#2b1510'));
  const pressed = mask(put((g) => {
    g.lineWidth = 1.05;
    g.stroke(new Path2D('M0 -1 V8.6 M0 6.6 C-4.6 6 -6.6 2.6 -6.8 -1 M0 6.6 C4.6 6 6.6 2.6 6.8 -1'));
    g.fill(new Path2D('M-4.4 -8 C-5.4 -2.6 -3.4 1 0 1 C3.4 1 5.4 -2.6 4.4 -8 L2.1 -5.2 L0 -8.8 L-2.1 -5.2 Z'));
  }, { y: 62.6 }));
  const grain = fbm(845, 3, 0.7);
  const [body, deep, pale] = ['#a62a28', '#7a1a1c', '#c4473f'].map(hex);
  pic.lay(wax, (x, y, i) => {
    // A flat disc where the seal was pressed, inside the rim the wax ran out to.
    const out = Math.hypot(x - 50, y - 63);
    const c = blend(body, deep, step(0.7, 0.1, Math.abs(out - 11.2)) * 0.75);
    return blend(c, pale, step(0.75, 0.15, Math.abs(out - 12.4)) * 0.6 + step(1.7, 0.5, d[i]) * 0.12).map((v) => v * (1 + grain(x * 0.8, y * 0.8) * 0.06));
  });
  const lip = Math.round(3 * (pic.w + 1));
  pic.lay((i) => pressed[Math.max(0, i - lip)] * 0.8, deep);
  return pic.lay(pressed, pale).shade();
}

/** Flowers drawn without lifting the pen, on a sheet that was once crumpled. */
function lineFlowers() {
  const crease = noise(851);
  const light = paperLight({ seed: 852, tooth: 0.5, hills: 1.6 });
  const tear = torn(mask(shape([[14, 9], [50, 7], [87, 10], [86, 50], [88, 92], [50, 94], [13, 91], [15, 50]])), { seed: 853, rough: 0.6, rim: [0.1, 0.9] });
  const pic = scrap(new Picture(), tear, (x, y) => {
    const fold = Math.max(0, 1 - Math.abs(crease(x * 0.045 + y * 0.02, y * 0.04)) * 16) + Math.max(0, 1 - Math.abs(crease(y * 0.05 + 30, x * 0.03 - y * 0.02)) * 18);
    return hex('#f4efe3').map((c) => c * (1 - Math.min(1, fold) * 0.075));
  }, light);
  const line = mask((g) => {
    g.lineWidth = 0.95;
    g.stroke(new Path2D('M46 88 C45 74 47 62 45 49 C40 51 31 49 30 43 C24 41 24 33 30 31 C29 24 37 21 41 26 C46 20 54 24 52 31 C58 34 57 42 51 43 C51 49 47 51 45 49 M41 26 C39 33 43 33 41 37 C36 34 34 36 30 43 M41 37 C45 37 47 33 52 31 M41 37 C43 42 46 41 51 43 M41 37 C40 42 43 45 45 49'));
    g.stroke(new Path2D('M46 88 C50 78 58 72 63 62 C58 61 55 56 58 52 C56 47 61 43 65 46 C69 42 75 45 73 50 C78 53 76 60 71 60 C70 64 65 65 63 62 M65 46 C65 51 67 51 66 54 C62 52 60 53 58 52 M66 54 C69 53 70 51 73 50 M66 54 C67 57 69 57 71 60'));
    g.stroke(new Path2D('M46 88 C40 84 32 82 28 73 C36 71 43 76 45.6 82 M46.4 84 C52 82 60 84 66 78 C60 73 52 76 47 80'));
  });
  ink(pic, line, INK, 854, { face: tear.face, worn: 0.1 });
  layTape(pic, { x: 20, y: 13, long: 26, wide: 8, turn: -38, seed: 855, teeth: 5 }, { colour: hex('#d8bf8c'), strong: 0.72 });
  return layTape(pic, { x: 81, y: 14, long: 26, wide: 8, turn: 36, seed: 856, teeth: 5 }, { colour: hex('#d8bf8c'), strong: 0.72 }).shade();
}

/** A bow of white cotton lace. */
function laceBow() {
  const pic = bow(new Picture(), 50, 38, 1.62, { light: '#fffdf6', body: '#efe8d8', dark: '#bfb198', seed: 9 });
  const d = depth(pic.a);
  /** Points `apart` from each other along the line that lies `into` from the edge. */
  const along = (into, apart) => {
    const found = [];
    for (let y = 0; y < pic.h; y += 2) {
      for (let x = 0; x < pic.w; x += 2) {
        if (Math.abs(d[y * pic.w + x] - into) > 0.14) continue;
        const [u, v] = [x / U, y / U];
        if (!found.some(([p, q]) => Math.hypot(p - u, q - v) < apart)) found.push([u, v]);
      }
    }
    return found;
  };
  const beads = (points, r) => mask((g) => {
    for (const [x, y] of points) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  });
  const [hem, holes, small] = [beads(along(0, 1.9), 1.25), beads(along(1.05, 1.9), 0.42), beads(along(3.1, 1.9), 0.3)];
  const before = pic.a.slice();
  pic.lay((i) => hem[i] * (1 - before[i]), hex('#f4eee0'));
  pic.lay((i) => Math.max(holes[i], small[i]) * 0.7, hex('#8f8168'));
  return cutOut(pic, 1.5);
}

/** A crocheted mat with a few words sewn on: life is good. */
function laceMat() {
  const oval = (a, rx, ry) => [50 + Math.cos(a) * rx, 50 + Math.sin(a) * ry];
  const m = mask((g) => {
    g.beginPath();
    g.ellipse(50, 50, 40, 27, 0, 0, Math.PI * 2);
    g.fill();
    for (let k = 0; k < 34; k++) {
      const [x, y] = oval((k / 34) * Math.PI * 2, 41.4, 28.4);
      g.beginPath();
      g.arc(x, y, 4.1, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 34; k++) {
      const [x, y] = oval((k / 34) * Math.PI * 2, 42, 29);
      g.beginPath();
      g.arc(x, y, 1.75, 0, Math.PI * 2);
      g.fill();
      const [u, v] = oval(((k + 0.5) / 34) * Math.PI * 2, 35, 22.4);
      g.beginPath();
      g.ellipse(u, v, 1.3, 2, Math.atan2((v - 50) * 1.4, u - 50) + Math.PI / 2, 0, Math.PI * 2);
      g.fill();
    }
  });
  const pic = new Picture();
  pic.lay(m, (x, y) => {
    // Row upon row of upright stitches, each row a few more than the one inside it.
    const [u, v] = [(x - 50) / 40, (y - 50) / 27];
    const [out, a] = [Math.hypot(u, v) * 9, Math.atan2(v, u)];
    const [row, t] = [Math.floor(out), out % 1];
    const raised = step(0, 0.24, t) * step(1, 0.76, t);
    const stitch = raised * (0.6 + 0.4 * Math.cos(a * (12 + row * 11) + row * 1.7));
    return hex('#f3ead6').map((c) => c * (0.9 + stitch * 0.12));
  });
  const words = mask(fit(write(['Jiyan', 'xweş e'], { font: 'CaveatBrush', lead: 18 }), { x: 28, y: 35, w: 44, h: 30, turn: -4 }));
  pic.lay(printed(words, 872, { strength: 0.95, worn: 0.1, uneven: 0.05 }), hex('#a5302c'));
  return pic.shade();
}

/** A plump little bird, coloured in and drawn round with a thick crayon. */
function gardenBird(pic, x, y, s, flip, { coat, wing, breast, cap, seed, look = 0, line = true }) {
  const at = placed(x, y, look, s, flip);
  const body = 'M-17 3 C-17 -5 -12 -8 -8.4 -12 C-6 -18.4 3 -20.4 8.4 -16 C12 -13 13 -9.6 12.4 -6.4 C15.6 -1 15.6 6 11 10.4 C5 16 -7 16 -13 11.4 C-16 9 -17 6.4 -17 3 Z';
  const tail = 'M-13 4 C-20 2.4 -25 -1.6 -29.4 -5.6 C-29.6 -0.6 -27 5.8 -14 9.8 Z';
  const crayoned = (d, colour, wide, k) => pic.lay(crayon(mask((g) => {
    at(g);
    g.lineWidth = wide;
    g.stroke(new Path2D(d));
  }), seed + k, { dense: 0.9, rough: 0.4 }), hex(colour));
  crayoned('M-2 14 L-3 21 M-6.4 21.6 L-3 21 L-1 22.4 M5 14 L5 21 M1.6 22 L5 21 L7.4 22.2', '#3a2a20', 1.5, 1);
  piece(pic, (g) => { at(g); g.fill(new Path2D(tail)); }, wing, { seed: seed + 2, shade: 0 });
  if (line) crayoned(tail, '#3a2a20', 1.7, 8);
  const round = piece(pic, (g) => { at(g); g.fill(new Path2D(body)); }, coat, { seed: seed + 3, shade: 0 });
  piece(pic, (g) => { at(g); g.fill(new Path2D('M13.6 -4 C16.4 2 14 10 7 13 C1 15 -4 14 -5 11 C1 9 8 4 7.6 -4 Z')); }, breast, { seed: seed + 4, shade: 0, clip: round });
  if (cap) piece(pic, (g) => { at(g); g.fill(new Path2D('M-10 -9 C-8 -20 4 -23 13 -14 C7 -13 -2 -10.6 -10 -9 Z')); }, cap, { seed: seed + 5, shade: 0, clip: round });
  piece(pic, (g) => { at(g); g.fill(new Path2D('M12.2 -11.6 L18.6 -9 L12.4 -6.6 Z')); }, '#d9973a', { seed: seed + 6, shade: 0 });
  piece(pic, (g) => { at(g); g.fill(new Path2D('M-13 0 C-9 -5 0 -5 3.6 0 C3 6 -4 9.6 -13 7 Z')); }, wing, { seed: seed + 7, shade: 0 });
  if (line) crayoned(body, '#3a2a20', 1.9, 9);
  crayoned(line ? 'M-13 0 C-9 -5 0 -5 3.6 0 C3 6 -4 9.6 -13 7 M-8 3.4 C-5 4.6 -2 4 0 2.4 M12.2 -11.6 L18.6 -9 L12.4 -6.6' : 'M-9 1.4 C-5 3 -1 2.4 1.4 0.4 M-10 4.6 C-6 6.4 -2 5.6 0.6 3.4', '#3a2a20', line ? 1.3 : 0.9, 10);
  dots(pic, [[7.2, -10.6, 1.45]], '#2a1d16', at);
  dots(pic, [[7.7, -11.1, 0.42]], '#fbf3e0', at);
}

/** Four small birds of the garden. */
function gardenBirds() {
  const pic = new Picture();
  gardenBird(pic, 29, 28, 0.86, 1, { coat: '#8aa0a8', wing: '#5f7680', breast: '#e3a06e', seed: 900 });
  gardenBird(pic, 73, 29, 0.84, -1, { coat: '#c08a56', wing: '#8a5a35', breast: '#f0dfc0', cap: '#7a4a2b', seed: 920 });
  gardenBird(pic, 27, 73, 0.84, 1, { coat: '#93a066', wing: '#63713f', breast: '#efe2b4', cap: '#3c4433', seed: 940 });
  gardenBird(pic, 72, 74, 0.86, -1, { coat: '#b5533f', wing: '#7f3529', breast: '#f0d3b4', seed: 960 });
  return cutOut(pic, 1.7);
}

/** A tall painted flower with two ladybirds walking on it. */
function ladybirds() {
  const pic = new Picture();
  const green = { light: '#8aa565', dark: '#47663b' };
  stem(pic, [[50, 36], [54, 66], [47, 97]], 2.6, { ...green, seed: 981 });
  leaf(pic, [52, 70], [82, 54], 13, { ...green, bow: -0.2, seed: 982, veins: 7 });
  leaf(pic, [50, 84], [18, 68], 13, { ...green, bow: 0.2, seed: 983, veins: 7 });
  bloom(pic, 49, 27, 25, { count: 5, seed: 984, turn: 0.3, root: '#e4d9b6', body: '#fbf6e8', tip: '#f1e9d4', core: '#d79a37', coreSize: 0.2, wide: 1.1, notch: 0.05 });
  const lady = (x, y, turn, s, k) => {
    const at = placed(x, y, turn, s);
    piece(pic, (g) => { at(g); g.fill(new Path2D('M-3.4 -5.4 C-3 -8.8 3 -8.8 3.4 -5.4 Z')); }, '#2a1f1b', { seed: k, shade: 0.2 });
    strokes(pic, ['M-1.6 -8 L-3.4 -10.4', 'M1.6 -8 L3.4 -10.4', 'M-5.6 -2 L-8 -3.4', 'M5.6 -2 L8 -3.4', 'M-6 2 L-8.6 2.4', 'M6 2 L8.6 2.4'], '#2a1f1b', 0.8, { seed: k + 1, place: at, dense: 0.9 });
    piece(pic, (g) => { at(g); g.beginPath(); g.ellipse(0, 0, 6.2, 6.8, 0, 0, Math.PI * 2); g.fill(); }, '#c2352b', { seed: k + 2, shade: 0.24 });
    strokes(pic, 'M0 -6.2 V6.4', '#2a1f1b', 0.8, { seed: k + 3, place: at, dense: 0.95 });
    dots(pic, [[-3, -2.4, 1.3], [3, -2.4, 1.3], [-3.2, 2.4, 1.2], [3.2, 2.4, 1.2]], '#2a1f1b', at);
  };
  lady(68, 60, 62, 0.86, 990);
  lady(52.4, 74, -8, 0.7, 1000);
  return cutOut(pic, 1.7);
}

/** A fawn asleep, its head turned back to rest on its own side, a small bird keeping watch. */
function sleepingFawn() {
  const pic = new Picture();
  const [coat, deep, light, pale, rosy, ink] = ['#c48d57', '#a9733f', '#d3a06b', '#f3e4c6', '#e4b99a', '#3a281d'];
  const p = (d, colour, seed, shade = 0, clip) => piece(pic, (g) => g.fill(new Path2D(d)), colour, { seed, shade, clip });
  // The far foreleg's knee and the tail stand out from behind the body.
  p('M22 72 C15 69 7 71 5 76 C3.6 80.6 7 84 12 84 L26 84 Z', deep, 1010);
  p('M86 56 C93 57 98.4 63 98 71 C97.8 76.6 94.4 80.6 91.4 79.6 C89.4 78.8 90 74 89 69 Z', deep, 1011);
  p('M92 63.4 C96 66 97.4 71 96.2 75.4 C95.4 78.6 93 80 91.6 79.4 C90.6 78 91.6 73 91 69 Z', pale, 1012);
  const body = p('M24 60 C32 46 46 40.4 60 39.6 C76 38.8 89 47 92.6 60 C95 70 92 80 82 84 C66 88 38 88 26 84 C16 80 17 70 24 60 Z', coat, 1013);
  p('M30 50 C42 40 56 37 70 38.6 C82 40.4 91 49 97 62 L92 66 C87 53 79 46.4 69 45 C56 43 44 47 34 56 Z', deep, 1014, 0, body);
  dots(pic, [[66, 48.6, 1.7], [73, 49.4, 1.7], [80, 52.6, 1.6], [70, 54.6, 1.8], [77.4, 56.4, 1.6], [84.6, 58.4, 1.5], [64.6, 59.6, 1.6], [41, 66, 1.5], [47.4, 63.4, 1.6], [53.4, 62.6, 1.5], [44.6, 71, 1.5], [51.4, 69.4, 1.4]].map(([x, y, w]) => [x, y, w, w * 0.76, 0.35]), pale);
  // The hind leg: thigh, then the shank folded forward under it.
  p('M57.4 80 C55.6 69 62.6 59.6 73.6 58.8 C85 58.2 93.4 65.4 92.8 74.4 C92.4 81.4 86 86 77 86.4 C68 86.8 58.8 86.6 57.4 80 Z', light, 1015, 0.24);
  dots(pic, [[74, 65, 1.6], [81.4, 66.6, 1.6], [86.6, 71.6, 1.4], [78, 72.4, 1.5], [69.6, 70.6, 1.4]].map(([x, y, w]) => [x, y, w, w * 0.76, 0.35]), pale);
  p('M83 80.6 C89.6 79.6 92 85 88 88 C84 90.4 74 90.6 66 91.4 C59 92.2 52 93.6 46.6 95 L45.2 91.2 C51 88.6 58 86.6 65 85 C72 83.6 78 81.8 83 80.6 Z', coat, 1016, 0.26);
  const hoof = (d, k) => p(d, ink, k);
  hoof('M48.6 89.8 L49.8 94.2 C46 95.6 41.6 97 39.4 96.4 C37.6 95.6 38.4 93.4 40.6 92.4 C43 91.2 46 90.6 48.6 89.8 Z', 1017);
  // The near foreleg: down from the chest to the knee, and folded back.
  p('M34 66 C26 64 15 67.6 11 74 C8.4 78.6 10.6 83.8 16.4 84.8 C26 86.2 36.6 85.6 46 83.6 L45.2 79.4 C38 80.4 31.6 80.2 27 79 C33 77.4 37.6 73.6 38 69 C38 66 36.4 66 34 66 Z', light, 1018, 0.26);
  hoof('M44.2 79 L45 83.9 C48.4 83.6 52 82.8 53.6 81.4 C54.6 80 53 78.6 50.8 78.4 C48.6 78.2 46.2 78.6 44.2 79 Z', 1019);
  // Neck and chest in one sweep, paler down the front.
  const neck = p('M12.6 68 C10.6 56 15 44 24 36 C31 30.6 42 32.6 45 40 C47 49 42 57 36 62.6 C30 69 26 73.6 20 73.6 C15.6 73.6 13.2 71.4 12.6 68 Z', coat, 1020, 0.26);
  p('M10 72 C8.6 56 14 43 29 30 L30 33.6 C20 44 16.8 58 20.4 75 Z', pale, 1021, 0, neck);
  // Ears first, so the crown covers where they grow.
  p('M40 23 C37.4 15 40 6.4 46.4 2.4 C51.4 7 52 16 48.4 24 Z', deep, 1022, 0.2);
  p('M42.6 21 C41 15 42.6 9.4 46.2 6.6 C48.8 10.6 48.8 16 46.8 21 Z', rosy, 1023);
  p('M33.6 29 C25 30.6 16.6 27.4 11.4 19.6 C9.4 16.4 9.2 13.4 10 11.6 C18 10.6 28 13.6 34.4 21 Z', coat, 1024, 0.22);
  p('M31 26 C24.4 26.8 18 24.4 14 18.6 C13 17 12.8 15.6 13.2 14.6 C19.4 14.6 26 17 30.6 21.6 Z', rosy, 1025);
  const head = p('M28.6 33 C27.6 25 33.6 18.4 42 18.6 C50 19 55.4 24.6 56.8 32 C57.8 37.6 60.6 42 63.4 46.4 C66 51 63.6 56 58.6 56.4 C54 56.6 50 54 45.8 51.4 C38.6 47.4 29.8 42.6 28.6 33 Z', light, 1026, 0.3);
  p('M34 17 C40 16 46 18 49 23 C52 28 55 35 58.4 41 C54 39 49.6 34 46.4 29.4 C43.4 25 39 22.6 33 23.4 Z', coat, 1027, 0, head);
  p('M36 46 C41 44.4 46.6 46.4 51 48.8 C54.6 50.6 58.6 51 62 49.4 L66 60 L48 58 Z', pale, 1028, 0, head);
  p('M58.8 44.6 C61.6 44 64.6 47 65 50 C65.2 52.6 63 53.8 61 52.4 C58.6 50.6 56.8 46 58.8 44.6 Z', ink, 1029, 0, head);
  strokes(pic, ['M41.4 34.8 C41.6 38.6 45.4 41.6 49.6 41'], ink, 1.35, { seed: 1030, dense: 0.95 });
  strokes(pic, ['M42.4 38 L40.4 39.6', 'M44.8 40.4 L43.6 42.4', 'M47.6 41.4 L47.4 43.6'], ink, 0.8, { seed: 1031, dense: 0.95 });
  strokes(pic, ['M53.6 52.6 C55.8 53.8 58.4 53.8 60.2 52.8'], ink, 0.8, { seed: 1032, dense: 0.9 });
  dots(pic, [[37, 25.4, 1], [41, 27.4, 1], [36.4, 30, 0.9]], pale);
  gardenBird(pic, 77, 28.6, 0.6, -1, { coat: '#7f97a0', wing: '#566d77', breast: '#e0905c', seed: 1040, line: false });
  return cutOut(pic, 1.7);
}

/** Five blossoms printed in one pale brown, cut out one by one. */
function blossoms() {
  const pic = new Picture();
  for (const [k, [x, y, r, turn]] of [[29, 27, 19, 0.2], [73, 24, 15, 0.9], [51, 55, 20, 0.5], [22, 76, 15.5, 1.1], [80, 76, 17.5, 0.1]].entries()) {
    const petals = mask(put((g) => {
      for (let j = 0; j < 5; j++) {
        g.save();
        g.rotate((j * Math.PI * 2) / 5);
        g.fill(new Path2D('M0 -0.6 C-7 -3.6 -9.6 -12 -5.4 -17 C-3 -19.4 -1.4 -18 0 -16.4 C1.4 -18 3 -19.4 5.4 -17 C9.6 -12 7 -3.6 0 -0.6 Z'));
        g.restore();
      }
    }, { x, y, turn: turn * 57, s: r / 19 }));
    cutRound(pic, petals, WHITE, { wide: 1.6, close: 3, seed: 1060 + k });
    const wash = fbm(1070 + k, 3);
    const d = depth(petals);
    pic.lay(printed(petals, 1080 + k, { strength: 0.95, worn: 0.3, uneven: 0.1 }), (u, v, i) => blend(blend(hex('#dcc3a0'), hex('#c9a87f'), clamp(0.4 + wash(u * 0.12, v * 0.12))), hex('#a98459'), step(0.9, 0.1, d[i]) * 0.6));
    pic.lay(printed(mask(put((g) => {
      g.lineWidth = 0.42;
      for (let j = 0; j < 5; j++) {
        g.save();
        g.rotate((j * Math.PI * 2) / 5);
        g.stroke(new Path2D('M0 -4 V-13.6 M-1.6 -4.4 C-3 -8 -3.8 -10 -4 -13 M1.6 -4.4 C3 -8 3.8 -10 4 -13'));
        g.rotate(Math.PI / 5);
        g.lineWidth = 0.5;
        g.stroke(new Path2D('M0 -2 V-6.6'));
        g.beginPath();
        g.arc(0, -7.2, 0.75, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      g.beginPath();
      g.arc(0, 0, 2.2, 0, Math.PI * 2);
      g.fill();
    }, { x, y, turn: turn * 57, s: r / 19 })), 1090 + k, { strength: 0.9, worn: 0.4 }), hex('#8a6238'));
  }
  return pic.shade();
}

/** A moth, and what is still in one's heart, in strips of typing. */
function moth() {
  const pic = new Picture();
  const at = placed(50, 36, 0, 1.08);
  const wing = (side) => (g) => {
    at(g);
    g.scale(side, 1);
  };
  const [brown, sand, cream, dark] = ['#a9794c', '#d6b283', '#f1e2c2', '#4a3222'];
  for (const [k, side] of [-1, 1].entries()) {
    const place = wing(side);
    const p = (d) => (g) => {
      place(g);
      g.fill(new Path2D(d));
    };
    const low = piece(pic, p('M2 6 C12 6 25 10 27.6 18 C28.6 27 20 33 12 29 C6 25 3 16 2 6 Z'), sand, { seed: 1100 + k, shade: 0.2 });
    piece(pic, p('M8 30 C18 34 29 28 28.6 17 L33 20 L26 36 L8 36 Z'), brown, { seed: 1102 + k, shade: 0, clip: low });
    const high = piece(pic, p('M2 6 C1 -4 8 -17 22 -23 C32 -26 40 -24 42 -20 C42 -10 36 4 27 9 C18 12 8 10 2 6 Z'), brown, { seed: 1104 + k, shade: 0.24 });
    piece(pic, p('M42 -26 L45 -16 C40 -4 34 6 26 12 L22 10 C31 4 36 -8 37 -22 Z'), dark, { seed: 1106 + k, shade: 0, clip: high });
    piece(pic, p('M10 -14 C16 -8 22 2 23 11 L18 13 C17 4 12 -4 6 -9 Z'), cream, { seed: 1108 + k, shade: 0, clip: high });
    dots(pic, [[27.4, -9.6, 4.4], [17, 19.6, 3.9]], cream, place);
    dots(pic, [[27.4, -9.6, 3.1], [17, 19.6, 2.7]], dark, place);
    dots(pic, [[28.4, -10.8, 0.9], [18, 18.6, 0.8]], cream, place);
    strokes(pic, ['M4 2 C12 -4 20 -14 26 -21', 'M4 5 C14 2 24 -2 33 -7', 'M5 9 C12 12 18 20 20 28'], dark, 0.55, { seed: 1110 + k, place, strong: 0.55 });
    strokes(pic, 'M1.4 -9 C4 -16 8 -20 12.6 -21.6', dark, 0.9, { seed: 1112 + k, place, dense: 0.9 });
  }
  piece(pic, (g) => { at(g); g.fill(new Path2D('M0 -11 C4 -11 5.4 -7 4.8 -2 C5 8 3.4 18 0 23 C-3.4 18 -5 8 -4.8 -2 C-5.4 -7 -4 -11 0 -11 Z')); }, cream, { seed: 1120, shade: 0.24 });
  strokes(pic, ['M-4 4 C-1 5.4 1 5.4 4 4', 'M-3.8 9 C-1 10.4 1 10.4 3.8 9', 'M-3 14 C-1 15.2 1 15.2 3 14'], brown, 1.2, { seed: 1121, place: at });
  const whole = cutOut(pic, 1.3);
  // Back to a page of the usual size, with the strips over its lower wings.
  const out = new Picture();
  const pad = (whole.w - out.w) / 2;
  out.lay((i) => whole.a[(Math.floor(i / out.w) + pad) * whole.w + (i % out.w) + pad], (x, y, i) => {
    const j = (Math.floor(i / out.w) + pad) * whole.w + (i % out.w) + pad;
    return [whole.rgb[j * 3], whole.rgb[j * 3 + 1], whole.rgb[j * 3 + 2]];
  });
  for (const [k, [text, x, y, w, turn]] of [['hîn jî', 14, 63, 30, -3], ['di dilê min', 38, 74, 50, 2], ['de ye', 20, 86.5, 25, -2]].entries()) {
    const words = mask(fit(write(text, { font: 'SpecialElite' }), { x, y, w, h: 8.4, turn }));
    const paper = mask(put((g) => g.fillRect(-w / 2 - 3.4, -6.2, w + 6.8, 12.4), { x: x + w / 2, y: y + 4.2, turn }));
    const under = soft(paper, 0.8);
    out.lay((i) => (out.a[i] > 0.5 ? under[Math.max(0, i - 5 * out.w)] * 0.28 : 0), hex('#2b1d12'));
    const light = paperLight({ seed: 1130 + k, tooth: 0.8 });
    out.lay(paper, (u, v, i) => hex('#f4ead3').map((c) => c * light[i]));
    ink(out, words, INK, 1140 + k, { face: paper, room: 0.8, worn: 0.3 });
  }
  return out.shade({ dark: 0.2 });
}

export const KEEPSAKES = {
  stampFlower, stampBlock, stampHeart, collage, fernPage, sealCard, lineFlowers, laceBow, laceMat, gardenBirds, ladybirds, sleepingFawn, blossoms, moth,
};
