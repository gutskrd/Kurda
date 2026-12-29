// Kurdish words to stick on a page: written, printed, typed and cut out, each on a paper of its own.
import { N, Picture, U, blend, clamp, crayon, drawn, fbm, hex, mask, noise, paperLight, rng, scrap, shape, soft, step, torn } from './kit.js';
import { bloom, leaf, stem } from './flora.js';
import { wordHands } from './hands.js';
import { HEART, INK, cutRound, cutWords, filled, fit, ink, put, stack, weave, write } from './letters.js';

const [CREAM, KRAFT, WHITE] = ['#f3e8d2', '#c9a57a', '#fbf8f1'].map(hex);

/** A card cut clean by a machine: its edge hardly wanders. */
const card = (draw, seed, colour, light = paperLight({ seed, tooth: 0.7 }), how = {}) => {
  const tear = torn(mask(draw), { seed: seed + 1, rough: 0, fine: 0.07, rim: [0, 0.04], ragged: 0, ...how });
  return { pic: scrap(new Picture(), tear, colour, light), face: tear.face, tear, light };
};

/** A scrap torn by hand. */
const torned = (points, seed, colour, { tooth = 0.9, hills = 0.6, fibres = 0.6, white = WHITE, ...how } = {}) => {
  const light = paperLight({ seed, tooth, hills, fibres });
  const tear = torn(mask(shape(points)), { seed: seed + 1, rough: 0.8, rim: [0.2, 1.5], ...how });
  return { pic: scrap(new Picture(), tear, typeof colour === 'function' ? (x, y, i) => colour(x, y, tear.into[i]) : colour, light, { white }), face: tear.face, tear, light };
};

/** Paper gone brown with the years, in blots. */
const aged = (pale, dark, seed, much = 0.9) => {
  const spots = fbm(seed, 4);
  const [p, d] = [hex(pale), hex(dark)];
  return (x, y) => blend(p, d, clamp(0.3 + spots(x * 0.08, y * 0.08) * much));
};

/** A stroke of chalk: thin where it lands, broad where it is pressed. */
const chalk = (g, points, wide) => {
  for (let k = 0; k < points.length - 1; k++) {
    const [a, b, c, d] = [points[Math.max(0, k - 1)], points[k], points[k + 1], points[Math.min(points.length - 1, k + 2)]];
    for (let t = 0; t < 1; t += 0.02) {
      const at = (i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3);
      const along = (k + t) / (points.length - 1);
      g.beginPath();
      g.arc(at(0), at(1), (wide / 2) * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, along * 1.15 + 0.08))), 0, Math.PI * 2);
      g.fill();
    }
  }
};

/** Two and two make one, in chalk on a school board: the four parts are one land. */
function board() {
  const smear = fbm(691, 4, 0.6);
  const grain = fbm(692, 3, 0.7);
  const wiped = (x, y) => blend(hex('#2c5a4a'), hex('#86a394'), clamp(step(-0.05, 0.6, smear(x * 0.018 + y * 0.01, y * 0.075 - x * 0.02)) * 0.36 + grain(x * 2, y * 2) * 0.05));
  const { pic, face } = torned([[4, 21], [34, 19], [66, 21], [96, 19], [95, 50], [97, 80], [62, 79], [30, 81], [4, 79]], 693, wiped, { tooth: 0.5, hills: 0.4, rim: [0.2, 1.3] });
  const sum = mask(fit((g) => {
    chalk(g, [[12, 43], [14, 33], [20, 29], [26, 35], [24, 48], [17, 62], [9, 71]], 2.7);
    chalk(g, [[9, 71], [18, 68], [29, 66.6]], 2.2);
    chalk(g, [[37.6, 34], [38, 48], [40.4, 63]], 2.6);
    chalk(g, [[31, 50.4], [38, 49], [45.4, 45]], 2);
    chalk(g, [[49.4, 38], [51.6, 30], [57.6, 28.6], [61, 38], [58, 50], [51, 63]], 2.6);
    chalk(g, [[51, 63], [59, 60.6], [68, 60.6]], 2.2);
    chalk(g, [[65, 45], [70, 42.6], [75, 42]], 2.2);
    chalk(g, [[66, 50.6], [71, 50], [77.4, 49]], 2.2);
    chalk(g, [[77, 37], [83, 32.4], [87.6, 28]], 2.2);
    chalk(g, [[87.6, 28], [88.6, 46], [89.4, 63]], 2.8);
  }, { x: 11, y: 27, w: 78, h: 44 }));
  const love = mask(put(filled(HEART), { x: 80, y: 71, turn: 8, s: 0.44 }));
  const [white, pink] = [crayon(sum, 695, { dense: 0.72, rough: 0.16 }), crayon(love, 696, { dense: 0.42, rough: 0.3 })];
  pic.lay((i, x, y) => white(i, x, y) * face[i], hex('#f6e6c0'));
  return pic.lay((i, x, y) => pink(i, x, y) * face[i], hex('#dc8a93')).shade();
}

/** A morning in the mountains, wide enough to be seen through letters. */
const mountains = () => drawn((g) => {
  const sky = g.createLinearGradient(0, 5, 0, 60);
  sky.addColorStop(0, '#2c567c');
  sky.addColorStop(1, '#c9d8d6');
  g.fillStyle = sky;
  g.fillRect(0, 0, 100, 100);
  const land = (colour, points) => {
    g.fillStyle = colour;
    shape(points)(g);
  };
  land('#8aa3b0', [[0, 52], [16, 36], [27, 46], [41, 31], [55, 45], [70, 34], [84, 44], [100, 36], [100, 100], [0, 100]]);
  land('#4a5d6c', [[0, 66], [20, 52], [34, 40], [52, 20], [66, 38], [80, 50], [100, 60], [100, 100], [0, 100]]);
  // Snow on its lit side, and what the ridge leaves in the shade.
  land('#aebfca', [[52, 20], [38, 36], [42, 35], [40, 42], [47, 36], [49, 44], [54, 37], [57, 43], [60, 34], [58, 30]]);
  land('#35475a', [[52, 20], [66, 38], [80, 50], [100, 60], [100, 74], [70, 62], [60, 46], [58, 34]]);
  land('#6f8a52', [[0, 70], [22, 60], [46, 66], [70, 58], [100, 68], [100, 100], [0, 100]]);
  land('#4f6f3d', [[0, 80], [30, 72], [58, 80], [100, 72], [100, 100], [0, 100]]);
  land('#35522f', [[0, 92], [34, 84], [70, 92], [100, 85], [100, 100], [0, 100]]);
  const r = rng(417);
  for (let k = 0; k < 90; k++) {
    g.fillStyle = r() < 0.7 ? '#c43c33' : '#dca23c';
    g.beginPath();
    g.arc(r() * 100, 76 + r() * 22, 0.45 + r() * 0.55, 0, Math.PI * 2);
    g.fill();
  }
});

/** What is gone does not come back: mountains seen through the letters of a white card. */
function wordPast() {
  const lean = (draw) => put((g) => {
    g.translate(-50, -50);
    draw(g);
  }, { turn: -2.4 });
  const { pic, face, light } = card(lean((g) => g.fillRect(17, 4, 66, 92)), 411, hex('#f6f2e8'));
  const heavy = (word) => write(word, { font: 'ArchivoBlack', size: 20, track: 0.4 });
  const letters = mask(lean(fit(stack([heavy('TIŞTÊ'), heavy('ÇÛ'), heavy('NEDE'), heavy('DÛ')], { x: 0, y: 0, w: 50, gap: 3 }), { x: 23, y: 9, w: 54, h: 82 })));
  const brush = fbm(413, 3, 0.7);
  ink(pic, letters, hex('#5b6a70'), 412, { face, room: 3, worn: 0 });
  return pic.paste(mountains(), { cover: (s, i) => letters[i], colour: (c, x, y, i) => c.map((v) => v * light[i] * (1 + brush(x * 1.6, y * 1.6) * 0.09)) }).shade();
}

/** A crayon smile with a heart: smile, it suits you. */
function wordSmile() {
  const face = mask((g) => {
    // Coloured in round and round, out from the middle.
    g.lineWidth = 3.1;
    g.beginPath();
    for (let a = 0; a < Math.PI * 14; a += 0.1) {
      const r = 1 + (a / (Math.PI * 14)) * 22 + Math.sin(a * 1.7) * 0.5;
      g.lineTo(48 + Math.cos(a) * r, 33 + Math.sin(a) * r * 0.98);
    }
    g.stroke();
  });
  const written = mask(fit(write(['Bikene, ken', 'li te tê'], { font: 'PatrickHand', size: 17, lead: 15.4 }), { x: 16, y: 62, w: 68, h: 29 }));
  const love = mask(put(filled(HEART), { x: 77, y: 15, turn: 20, s: 0.62 }));
  const pic = new Picture();
  cutRound(pic, face.map((v, i) => Math.max(v, written[i], love[i])), WHITE, { wide: 3, close: 7, seed: 421 });
  pic.lay(crayon(face, 422, { dense: 0.62, rough: 0.4 }), hex('#f4c62f'));
  pic.lay(crayon(love, 423, { dense: 0.5, rough: 0.3 }), hex('#e58f8a'));
  const smile = mask((g) => {
    g.lineWidth = 2.2;
    for (const d of ['M41 25 L41.6 31.4', 'M53 24 L53.4 30.4', 'M34 37 C38 50 58 50 63 35', 'M31.8 38 L36 35.8', 'M60.8 33.4 L65.2 35.4']) g.stroke(new Path2D(d));
  });
  pic.lay(crayon(smile, 424, { dense: 0.8, rough: 0.25 }), hex('#3a2a1c'));
  return ink(pic, written, INK, 425).shade();
}

/** Woman, life, freedom, in a calligrapher's hand. */
const wordJin = () => cutWords((g) => {
  const hand = { font: 'PinyonScript', size: 31 };
  write('Jin,', { ...hand, x: 20, y: 33 })(g);
  write('Jiyan,', { ...hand, x: 42, y: 62 })(g);
  write('Azadî', { ...hand, x: 60, y: 92 })(g);
}, { paper: CREAM, seed: 431, wide: 2.8, close: 9 }).shade();

/** The same three words in Soranî. */
const wordJinSorani = () => cutWords((g) => {
  const hand = { font: 'Amiri', size: 28, rtl: true };
  write('ژن،', { ...hand, x: 76, y: 30 })(g);
  write('ژیان،', { ...hand, x: 58, y: 58 })(g);
  write('ئازادی', { ...hand, x: 36, y: 86 })(g);
}, { paper: CREAM, seed: 433, wide: 3, close: 9 }).shade();

/** A line printed small on a rough strip. */
function wordSun() {
  const { pic, face } = torned([[4, 38], [40, 36], [96, 39], [95, 62], [60, 64], [5, 61]], 441, hex('#d9d0bd'), { tooth: 1.7, hills: 1, rim: [0.2, 1.4] });
  return ink(pic, fit(write('Zarokên Rojê', { font: 'Lora', weight: 500 }), { x: 14, y: 43, w: 72, h: 14 }), INK, 443, { face }).shade();
}

/** How a letter begins, on old paper. */
function wordDear() {
  const { pic, face } = torned([[4, 30], [96, 28], [95, 71], [5, 73]], 451, aged('#dcc8a4', '#bd9f72', 453), { rough: 0.7, rim: [0.1, 0.8] });
  return ink(pic, fit(write('Dilê min,', { font: 'PinyonScript' }), { x: 14, y: 36, w: 72, h: 29, turn: -3 }), hex('#1d1a22'), 454, { face, worn: 0.08 }).shade();
}

/** An admission ticket: bitten corners, toothed ends. */
const ticket = (w, h) => (g) => {
  g.fillRect(-w / 2, -h / 2, w, h);
  g.globalCompositeOperation = 'destination-out';
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      g.beginPath();
      g.arc((sx * w) / 2, (sy * h) / 2, 5, 0, Math.PI * 2);
      g.fill();
    }
    for (let y = -h / 2 + 7.2; y < h / 2 - 6; y += 3.4) {
      g.beginPath();
      g.arc((sx * w) / 2, y, 1.05, 0, Math.PI * 2);
      g.fill();
    }
  }
};

/** A ticket to one's memories. */
function ticketMemories() {
  const lean = (draw) => put(draw, { turn: -9 });
  const { pic, face } = card(lean(ticket(88, 44)), 461, hex('#d9c4a0'));
  ink(pic, mask(lean((g) => {
    g.lineWidth = 0.7;
    g.beginPath();
    g.roundRect(-37, -17, 74, 34, 4);
    g.stroke();
  })), hex('#b5503f'), 463, { face });
  return ink(pic, mask(lean(fit(write('BÎRANÎN', { font: 'SpecialElite', track: 1 }), { x: -31, y: -11, w: 62, h: 22 }))), hex('#33283a'), 464, { face, worn: 0.34 }).shade();
}

/** A pink ticket with pressed flowers lying over its stub. */
function ticketRemember() {
  const lower = (draw) => put(draw, { y: 63 });
  const { pic, face } = card(lower(ticket(92, 46)), 471, aged('#d9a59d', '#c28b84', 473), paperLight({ seed: 471, tooth: 1 }), { rough: 0.15, fine: 0.2, rim: [0.05, 0.5], ragged: 0.2 });
  ink(pic, mask(lower((g) => {
    g.lineWidth = 0.5;
    g.strokeRect(-40, -18, 80, 36);
    g.beginPath();
    g.moveTo(20, -18);
    g.lineTo(20, 18);
    g.stroke();
    fit(write('Ji bîr neke:', { font: 'PinyonScript' }), { x: -36, y: -14, w: 44, h: 14 })(g);
    fit(write('tu pir hêja yî.', { font: 'Lora', weight: 500 }), { x: -36, y: 4, w: 52, h: 9 })(g);
  })), hex('#2c1a1a'), 474, { face, worn: 0.24 });
  const thin = { light: '#7c8a4c', dark: '#4c5a2e' };
  stem(pic, [[80, 83], [81, 52], [77, 21]], 0.9, { ...thin, seed: 475 });
  stem(pic, [[80, 72], [86, 52], [88, 38]], 0.8, { ...thin, seed: 476 });
  leaf(pic, [80.6, 66], [73, 53], 4, { seed: 477 });
  leaf(pic, [82, 62], [91, 60], 3.6, { seed: 478 });
  bloom(pic, 76.4, 17, 10, { count: 5, seed: 479, squash: 0.72, root: '#d9812a', body: '#eab63a', tip: '#f2cd62', core: '#7a4a1c', wide: 1.2 });
  bloom(pic, 88, 35, 7.6, { count: 5, seed: 480, squash: 0.86, root: '#dfe4ee', body: '#8aa0c8', tip: '#a9b9d8', core: '#e2c25a', wide: 1.05 });
  return pic.shade();
}

/** The word for a friend, marked in a page torn from a dictionary. */
function dictFriend() {
  const { pic, face } = torned([[6, 15], [30, 12], [62, 14], [95, 12], [96, 46], [94, 85], [70, 87], [44, 90], [20, 86], [5, 80], [7, 50]], 481, hex('#e3cdac'), { tooth: 1.1, rough: 1.3, rim: [0.4, 2.2] });
  const marker = fbm(483, 3);
  const heval = fit(write('heval', { font: 'ArchivoBlack' }), { x: 16, y: 24, w: 42, h: 16 });
  const marked = mask((g) => {
    g.lineWidth = 15;
    g.lineCap = 'butt';
    g.stroke(new Path2D('M13 32.8 L62 31.4'));
  });
  pic.lay((i, x, y) => marked[i] * face[i] * (0.8 + marker(x * 0.1, y * 1.3) * 0.2), hex('#eab93d'));
  const left = { font: 'Lora', align: 'left' };
  ink(pic, heval, hex('#26211c'), 484, { face });
  return ink(pic, (g) => {
    fit(write('/hɛˈvɑːl/', { font: 'Lora' }), { x: 66, y: 29, w: 20, h: 7 })(g);
    fit((line) => {
      write(['Kesê ku di rojên xweş', 'û nexweş de li ba te ye.'], { ...left, weight: 500, lead: 27, x: 0, y: 0 })(line);
      write('hevaltî', { ...left, weight: 700, x: 0, y: 64 })(line);
      write('têkiliya hevalan', { ...left, weight: 500, x: 78, y: 64 })(line);
    }, { x: 16, y: 47, w: 68, h: 33 })(g);
  }, hex('#26211c'), 485, { face }).shade();
}

/** The word for love, typed on paper whose edges were burnt. */
function dictLove() {
  const spots = fbm(493, 4);
  const old = aged('#ecdcbd', '#d3b78a', 493, 0.8);
  const { pic, tear } = torned([[6, 16], [36, 13], [44, 17], [95, 14], [96, 50], [94, 85], [60, 88], [30, 84], [6, 87], [4, 52]], 491, (x, y, into) => {
    const burnt = into + spots(x * 0.3, y * 0.3) * 1.6;
    return blend(blend(hex('#2a1a10'), hex('#9b7040'), step(0.1, 1.2, burnt)), old(x, y), step(0.7, 4, burnt));
  }, { hills: 1.5, rough: 2.1, fine: 0.8, rim: [0, 0.05], ragged: 0 });
  const typed = { font: 'SpecialElite', align: 'left' };
  return ink(pic, (g) => {
    fit(write('evîn', typed), { x: 16, y: 23, w: 40, h: 21 })(g);
    fit(write('[ɛˈviːn]', typed), { x: 62, y: 35, w: 20, h: 8 })(g);
    fit(write(['Hezkirineke mezin ku', 'dilê mirov germ dike.'], { ...typed, lead: 27 }), { x: 16, y: 53, w: 64, h: 22 })(g);
  }, INK, 494, { face: tear.all, room: 5.5, worn: 0.24 }).shade();
}

/** A friend's note, cut out round its words. */
const wordWorld = () => cutWords(write(['Hevaltiya te', 'dinyaya', 'min e.'], { font: 'PatrickHand', lead: 19 }), { turn: -5, paper: hex('#ead6bb'), seed: 501, wide: 4, close: 8 }).shade();

/** Three strips cut from a book. */
function wordStars() {
  const pic = new Picture();
  for (const [k, [line, x, y, w, turn]] of [['“Tu roja min î,', 8, 22, 68, -1.5], ['heyva min î', 34, 42.5, 56, 1.2], ['û stêrkên min î.”', 9, 63, 80, -0.8]].entries()) {
    const words = mask(fit(write(line, { font: 'InstrumentSerif' }), { x, y, w, h: 15, turn }));
    cutRound(pic, words, hex('#f1e7d3'), { wide: 3, close: 9, seed: 511 + k });
    ink(pic, words, INK, 515 + k);
  }
  return pic.shade();
}

/** When you come to my mind, flowers open. */
const wordBloom = () => cutWords(write(['Gava tu têyî', 'bîra min,', 'kulîlk vedibin.'], { font: 'SpecialElite', align: 'left', lead: 27 }), {
  turn: -1.5, paper: hex('#dcc6a8'), seed: 521, wide: 5, close: 12, worn: 0.26, light: paperLight({ seed: 522, tooth: 1.5, hills: 1, fibres: 0.1 }),
}).shade();

/** Big letters cut with a knife, a little crooked. */
function wordMe() {
  const r = rng(531);
  const row = (text, size, x, y) => (g) => {
    g.font = `${size}px ArchivoBlack`;
    let pen = x;
    for (const each of text) {
      const [turn, wide, tall] = [(r() - 0.5) * 0.1, 1 + (r() - 0.5) * 0.1, 1 + (r() - 0.5) * 0.14];
      g.save();
      g.translate(pen, y);
      g.rotate(turn);
      g.scale(wide, tall);
      g.fillText(each, 0, 0);
      g.restore();
      pen += g.measureText(each).width * 0.98;
    }
  };
  const letters = mask((g) => {
    row('“EV', 30, 9, 33)(g);
    row('EZ', 33, 20, 61)(g);
    row('IM”', 30, 27, 88)(g);
  });
  const pic = new Picture();
  const dust = fbm(533, 3, 0.7);
  const paper = cutRound(pic, letters, (x, y) => blend(hex('#24221f'), hex('#4a453e'), step(0.25, 0.6, dust(x * 2.4, y * 2.4))), { wide: 3, close: 5, seed: 532 });
  const chipped = fbm(534, 3, 0.7);
  pic.lay((i, x, y) => letters[i] * paper[i] * step(-0.5, -0.4, chipped(x * 0.5 + 9, y * 0.5) + 0.02), (x, y) => hex('#f0e0c0').map((c) => c * (1 + dust(x * 1.8, y * 1.8) * 0.12)));
  return pic.shade();
}

/** The box one ticks: I am not a robot. */
function wordHuman() {
  const lean = (draw) => put(draw, { turn: -3 });
  const { pic, face } = card(lean((g) => g.fillRect(-46, -23, 92, 46)), 541, hex('#f7f5ef'), paperLight({ seed: 541, tooth: 0.5, fibres: 0 }));
  ink(pic, mask(lean((g) => {
    g.lineWidth = 0.5;
    g.strokeRect(-42, -19, 84, 38);
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(-35, -10.5, 21, 21, 2);
    g.stroke();
  })), hex('#8d9096'), 543, { face });
  ink(pic, mask(lean(fit(write(['Ez ne', 'robot im'], { font: 'Vazirmatn', align: 'left', lead: 23 }), { x: -5, y: -13, w: 41, h: 26 }))), INK, 544, { face });
  const tick = mask(lean((g) => {
    g.lineWidth = 3.4;
    g.stroke(new Path2D('M-31 -1 C-28 2 -26 5 -25 7 C-21 -4 -16 -12 -8 -17'));
  }));
  return pic.lay(crayon(tick, 545, { dense: 0.75, rough: 0.3 }), hex('#2f8a45')).shade();
}

/** Heavy letters on strips of cloth, one line under another. */
function wordDream() {
  const cloth = weave({ each: 0.9, strong: 0.1, seed: 551 });
  const worn = fbm(552, 4);
  const pic = new Picture();
  const words = mask(fit(write(['EV', 'BÎRANÎN E', 'AN', 'XEWN E?'], { font: 'ArchivoBlack', lead: 22 }), { x: 9, y: 9, w: 82, h: 82 }));
  cutRound(pic, words, (x, y) => blend(hex('#cbbea8'), hex('#a99a80'), clamp(0.4 + worn(x * 0.04, y * 0.3))), { wide: 3.6, close: 14, seed: 553, light: cloth });
  return ink(pic, words, hex('#1d1b19'), 554, { worn: 0.26 }).shade();
}

/** Round letters on dotted black paper: I miss you. */
function wordMiss() {
  const r = rng(561);
  const dots = drawn((g) => {
    for (let k = 0; k < 620; k++) {
      g.fillStyle = ['#e9e2d2', '#d98f8a', '#8fb0c9', '#e7c069'][Math.floor(r() * 4)];
      g.beginPath();
      g.arc(r() * 100, r() * 100, 0.42, 0, Math.PI * 2);
      g.fill();
    }
  });
  const at = dots.getContext('2d').getImageData(0, 0, dots.width, dots.height).data;
  return cutWords(put(stack(['Bêriya', 'te dikim!'].map((text) => write(text, { font: 'Caprasimo' })), { x: -41, y: -25, w: 82, gap: 2.4 }), { x: 50, y: 50, turn: -3 }), {
    paper: (x, y, i) => (at[i * 4 + 3] > 120 ? [at[i * 4] / 255, at[i * 4 + 1] / 255, at[i * 4 + 2] / 255] : hex('#1d1a20')),
    colour: hex('#f7ead0'), seed: 562, wide: 3, close: 14, strength: 1, worn: 0.04, uneven: 0,
  }).shade();
}

/** Written with a brush on linen, with an arrow to whoever stands below. */
function wordFriends() {
  const pic = new Picture();
  const words = mask(fit((g) => {
    put(write('Hevalên', { font: 'CaveatBrush', size: 32, x: 0, y: 0 }), { x: 43, y: 38, turn: -5 })(g);
    put(write('min', { font: 'CaveatBrush', size: 32, x: 0, y: 0 }), { x: 40, y: 66, turn: -5 })(g);
    g.lineWidth = 3;
    g.stroke(new Path2D('M63 57 C80 52 88 64 80 86'));
    g.stroke(new Path2D('M71 76 L79.6 87 L90 78'));
  }, { x: 9, y: 9, w: 82, h: 82 }));
  cutRound(pic, words, hex('#dcc6a2'), { wide: 3.6, close: 9, seed: 572, light: weave({ each: 0.95, strong: 0.13, seed: 571 }) });
  return pic.lay(crayon(words, 573, { dense: 0.95, rough: 0.22 }), hex('#1f5136')).shade();
}

/** A care label sewn from woven cotton: made with love. */
function labelLove() {
  const lean = (draw) => put(draw, { turn: 2 });
  const { pic, face } = card(lean((g) => g.fillRect(-46, -35, 92, 70)), 581, hex('#d8bfa2'), weave({ each: 1.35, strong: 0.2, seed: 581 }), { rough: 0.35, fine: 0.5 });
  const sewn = mask(lean((g) => {
    g.lineWidth = 1;
    g.lineCap = 'butt';
    g.setLineDash([3, 1.5]);
    for (const y of [-30.6, 30.6]) {
      g.beginPath();
      g.moveTo(-43, y);
      g.lineTo(43, y);
      g.stroke();
    }
  }));
  const under = soft(sewn, 0.5);
  pic.lay((i) => under[i] * 0.4, hex('#7c6247'));
  pic.lay(sewn, hex('#f1e2cb'));
  return ink(pic, mask(lean((g) => {
    fit(write(['BI EVÎNÊ', 'HATIYE', 'ÇÊKIRIN'], { font: 'ArchivoBlack', lead: 22 }), { x: -37, y: -26.5, w: 74, h: 38 })(g);
    g.lineWidth = 0.9;
    g.translate(0, 21);
    // Wash by hand, no machine, dry flat, iron warm.
    g.stroke(new Path2D('M-32 -3 L-30 4 L-20 4 L-18 -3 M-32 -3 C-30 -1 -28 -5 -25 -3 C-22 -1 -20 -5 -18 -3'));
    g.stroke(new Path2D('M-12 -4.4 H-2 V4.4 H-12 Z M-10.4 0 A3.4 3.4 0 1 0 -3.6 0 A3.4 3.4 0 1 0 -10.4 0 M-13 -5.4 L-1 5.4 M-1 -5.4 L-13 5.4'));
    g.stroke(new Path2D('M4 -4.4 H13 V4.4 H4 Z M5.6 0 H11.4'));
    g.stroke(new Path2D('M19 4 H32 L30.4 -3.4 H24 M19 4 C19.4 0 22 -1 31 -1'));
  })), hex('#27283a'), 583, { face, worn: 0.2 }).shade();
}

const ring = (x, y, r) => `M${x - r} ${y} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0`;
/** The bites along the edge of a stamp, taken out of what is drawn. */
const bites = (g, x, y, w, h, each, r) => {
  g.save();
  g.globalCompositeOperation = 'destination-out';
  const [across, down] = [Math.round(w / each), Math.round(h / each)];
  for (let k = 0; k <= across; k++) for (const at of [y, y + h]) g.fill(new Path2D(ring(x + (k * w) / across, at, r)));
  for (let k = 0; k <= down; k++) for (const at of [x, x + w]) g.fill(new Path2D(ring(at, y + (k * h) / down, r)));
  g.restore();
};

/** A postcard with a wish: make time for the things that gladden your heart. */
function postcard() {
  const { pic, face } = card((g) => g.fillRect(3, 16, 94, 68), 591, hex('#efe4ca'));
  ink(pic, (g) => {
    g.fillRect(5.5, 18.5, 89, 63);
    bites(g, 5.5, 18.5, 89, 63, 5.24, 1.6);
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.fillRect(10, 23, 80, 54);
    g.restore();
  }, hex('#8399ab'), 593, { uneven: 0.2 });
  ink(pic, (g) => {
    fit(write('KARTPOSTAL', { font: 'Lora', weight: 500, track: 2 }), { x: 36, y: 27.6, w: 28, h: 4 })(g);
    g.lineWidth = 0.4;
    g.stroke(new Path2D(`${ring(19, 31, 5)} ${ring(19, 31, 3.6)}`));
  }, hex('#7a7063'), 594, { face });
  ink(pic, (g) => {
    g.lineWidth = 0.4;
    for (let k = 0; k < 4; k++) g.stroke(new Path2D(`M${[23.6, 24.4, 24.4, 23.6][k]} ${29.05 + k * 1.3} c1.6 -1.2 2.9 1.2 4.6 0 s2.6 -.9 3.4 -.5`));
  }, hex('#7a7063'), 595);
  ink(pic, (g) => {
    g.fillRect(77, 25.4, 9.6, 11.2);
    bites(g, 77, 25.4, 9.6, 11.2, 1.3, 0.36);
  }, hex('#d9c6a2'), 598);
  ink(pic, put(filled(HEART), { x: 81.8, y: 31.2, s: 0.3 }), hex('#c2514b'), 596);
  return ink(pic, fit(write(['Ji bo tiştên ku', 'dilê te şad dikin,', 'dem veqetîne!'], { font: 'CaveatBrush', lead: 19 }), { x: 15, y: 39.5, w: 70, h: 34, turn: -3 }), hex('#262a30'), 597, { face, room: 9 }).shade();
}

/** Words lettered on white bits of paper, with stars of gold paper between them: all will be well. */
function wordFine() {
  const pic = new Picture();
  const light = paperLight({ seed: 601, tooth: 0.5, fibres: 0 });
  for (const [k, [word, x, y, w, turn]] of [['HER', 9, 15, 30, -4], ['TIŞT', 48, 15, 36, 3], ['DÊ', 9, 41, 21, 4], ['BAŞ', 39, 41, 32, -3], ['BIBE', 24, 68, 38, 2]].entries()) {
    const letters = mask(fit(write(word, { font: 'PatrickHand', track: 0.8 }), { x, y, w, h: 18, turn }));
    cutRound(pic, letters, WHITE, { wide: 3, close: 6, seed: 602 + k, light });
    ink(pic, letters, INK, 608 + k);
  }
  const foil = fbm(614, 3);
  for (const [x, y, s, turn] of [[84, 52, 8, 12], [12, 77, 7, -14], [76, 78, 9, 8]]) {
    const star = mask(put((g) => {
      g.beginPath();
      for (let k = 0; k < 10; k++) {
        const [a, r] = [(k / 10) * Math.PI * 2 - Math.PI / 2, k % 2 ? s * 0.45 : s];
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
    }, { x, y, turn }));
    pic.lay(star, (px, py, i) => blend(hex('#cf9a37'), hex('#e6b850'), clamp(0.5 + foil(px * 0.1, py * 0.1) * 1.2)).map((c) => c * light[i]));
  }
  return pic.shade();
}

/** Letters cut from as many papers as there are letters: congratulations. */
function wordCheers() {
  const pic = new Picture();
  const papers = [['#b9382f', '#fbf3e0'], ['#f3e8d2', '#23211f'], ['#2f5d6b', '#f7ecd2'], ['#e2b04a', '#23211f'], ['#fbf8f1', '#b9382f'], ['#46684a', '#f7ecd2'], ['#23211f', '#f3e8d2'], ['#d98f7a', '#23211f']];
  const faces = ['ArchivoBlack', 'Lora', 'Caprasimo', 'SpecialElite', 'ArchivoBlack', 'Lora', 'Caprasimo', 'ArchivoBlack'];
  const spots = [[14, 32, -6], [32, 30, 4], [50, 33, -3], [68, 30, 5], [86, 33, -4], [30, 71, -5], [51.5, 73, 4], [71, 70, 7]];
  const r = rng(631);
  [...'PÎROZBE!'].forEach((letter, k) => {
    const [x, y, turn] = spots[k];
    const [half, tall] = [k < 5 ? 9.2 : 10.4, k < 5 ? 14.5 : 15.5];
    const corner = () => (r() - 0.5) * 2.4;
    const light = paperLight({ seed: 632 + k, tooth: 0.9 });
    const place = (draw) => mask(put(draw, { x, y, turn }));
    const cut = place(shape([[-half + corner(), -tall + corner()], [half + corner(), -tall + corner()], [half + corner(), tall + corner()], [-half + corner(), tall + corner()]]));
    const under = soft(cut, 0.8);
    pic.lay((i) => (pic.a[i] > 0.5 ? under[Math.max(0, i - 4 * pic.w)] * 0.3 : 0), hex('#2b1d12'));
    pic.lay(cut, (px, py, i) => hex(papers[k][0]).map((c) => c * light[i]));
    ink(pic, place(fit(write(letter, { font: faces[k], weight: faces[k] === 'Lora' ? 700 : 400 }), { x: -half + 2, y: -tall + 4, w: half * 2 - 4, h: tall * 2 - 8 })), hex(papers[k][1]), 641 + k, { face: cut, room: 0.8 });
  });
  return pic.shade();
}

/** Thank you very much, in Soranî, on brown paper. */
function wordThanksSorani() {
  const { pic, face } = torned([[5, 29], [50, 26], [96, 30], [95, 71], [48, 74], [4, 70]], 651, KRAFT, { tooth: 1.1, rough: 1, rim: [0.3, 1.9] });
  return ink(pic, fit(write('زۆر سوپاس', { font: 'ArefRuqaa', rtl: true }), { x: 13, y: 34, w: 74, h: 32 }), hex('#fdf6e6'), 653, { face }).shade();
}

/** I love you, in Soranî, with a heart. */
function wordLoveSorani() {
  const words = mask(fit(write(['خۆشم', 'دەوێیت'], { font: 'ArefRuqaa', size: 31, lead: 30, rtl: true }), { x: 24, y: 10, w: 67, h: 80 }));
  const love = mask(put(filled(HEART), { x: 18.5, y: 31, turn: -14, s: 0.92 }));
  const pic = new Picture();
  cutRound(pic, words.map((v, i) => Math.max(v, love[i])), WHITE, { wide: 3.4, close: 8, seed: 661 });
  pic.lay(crayon(love, 662, { dense: 0.6, rough: 0.35 }), hex('#c23a36'));
  return ink(pic, words, INK, 663).shade();
}

/** I love you, on a red heart cut from paper. */
function wordLove() {
  const { pic, face } = card(put(filled(HEART), { y: 49, s: 4.3 }), 671, hex('#b9322f'), paperLight({ seed: 671, tooth: 0.9 }), { rough: 0.6, rim: [0.2, 1.4], ragged: 0.5, fine: 0.35 });
  return ink(pic, fit(write(['Ez ji te', 'hez dikim'], { font: 'CaveatBrush', lead: 18 }), { x: 24, y: 26, w: 52, h: 32, turn: -4 }), hex('#fdf3e2'), 673, { face, room: 3 }).shade();
}

/** Words and forget-me-nots on torn cardboard: life is good together. */
function cardboard() {
  const ribs = noise(683);
  const { pic, face } = torned([[14, 5], [48, 4], [54, 9], [93, 13], [90, 34], [96, 48], [86, 60], [89, 76], [82, 92], [58, 96], [40, 85], [26, 71], [8, 56], [16, 34]], 681, (x, y) => hex('#b98a5e').map((c) => c * (1 + ribs(x * 0.06, y * 1.1) * 0.06)), {
    tooth: 0.8, hills: 0.7, rough: 1.4, rim: [0.3, 4.4], ragged: 0.9, white: hex('#dcbc98'),
  });
  ink(pic, fit(write(['Jiyan', 'bi hev re', 'xweş e'], { font: 'CaveatBrush', lead: 18 }), { x: 30, y: 17, w: 48, h: 49, turn: -3 }), hex('#221a14'), 684, { face });
  const r = rng(685);
  for (const [k, [x, y, s]] of [[14, 50, 4.4], [21, 54, 5], [11, 58, 4.2], [18, 63, 5.4], [27, 66, 4.4], [24, 73, 4.8], [33, 76, 5.2], [31, 83, 4], [42, 82, 4.6], [40, 90, 4.8], [50, 89, 4], [53, 95, 3.6]].entries()) {
    bloom(pic, x, y, s, { count: 5, seed: 686 + k, turn: r() * 6, root: '#f3f1ea', body: k % 3 ? '#8fb0dc' : '#a7bfe4', tip: '#b9cdec', core: '#eac24a', wide: 1.02 });
  }
  return pic.shade();
}

/** Lines of tall letters, each set by hand a little out of true, as wide as one another. */
const handSet = (lines, seed, gap) => {
  const r = rng(seed);
  return stack(lines.map((line) => (g) => {
    g.font = '40px Anton';
    let pen = 0;
    for (const each of line) {
      const [turn, tall, lift] = [(r() - 0.5) * 0.07, 1 + (r() - 0.5) * 0.09, (r() - 0.5) * 1.2];
      g.save();
      g.translate(pen, lift);
      g.rotate(turn);
      g.scale(1, tall);
      g.fillText(each === 'Ş' ? 'S' : each, 0, 0);
      if (each === 'Ş') {
        // The font's own tail hangs so low that it would push the lines up.
        g.scale(1.05, 0.72);
        g.fillText('¸', (g.measureText('S').width - g.measureText('¸').width) / 2, 0);
      }
      g.restore();
      pen += g.measureText(each).width + 1.6;
    }
  }), { x: 0, y: 0, w: 80, gap });
};

/** Said out loud: letters printed twice on a torn scrap, dark first and then in colour a little to the side, as on a market poster. */
function shout(lines, { scrap: points, seed, paper, white, colour, dark, lean, gap = 6, deep = 1.5, ...box }) {
  const { pic, face } = torned(points, seed, hex(paper), { tooth: 0.28, hills: 0.1, fibres: 0.05, rough: 1, rim: [0.5, 1.9], ragged: 0.8, white: hex(white) });
  const words = mask(fit(handSet(lines, seed + 5, gap), { ...box, turn: lean }));
  const block = words.slice();
  for (let k = 1; k <= deep * U; k++) for (let i = N * k + k; i < block.length; i++) block[i] = Math.max(block[i], words[i - N * k - k]);
  ink(pic, block, hex(dark), seed + 6, { face, room: 1.8, worn: 0.06, uneven: 0.04 });
  return ink(pic, words, hex(colour), seed + 7, { worn: 0.08, uneven: 0.05 }).shade();
}

const labelThanks = () => shout(['SPAS!'], {
  scrap: [[3, 36], [30, 31], [62, 25], [94, 20], [97, 44], [95, 68], [64, 73], [36, 79], [7, 83], [5, 60]],
  seed: 624, paper: '#cfab7c', white: '#efe0c4', colour: '#cf2f27', dark: '#2a1b18', lean: -9, x: 11, y: 28, w: 77, h: 47,
});

const labelMorning = () => shout(['ROJ', 'BAŞ'], {
  scrap: [[14, 5], [40, 5], [66, 8], [90, 9], [90, 36], [87, 64], [87, 95], [60, 95], [36, 92], [9, 92], [11, 62], [11, 32]],
  seed: 621, paper: '#eba63a', white: '#fbf1d6', colour: '#fdf6e6', dark: '#3a2416', lean: 4, gap: 5, x: 17, y: 11, w: 65, h: 77,
});

/** A poppy painted beside brushed words on torn watercolour paper: life is nicer in Kurdish. */
function wordKurdi() {
  const { pic, face } = torned([[7, 13], [30, 9], [56, 12], [80, 8], [94, 14], [92, 36], [95, 58], [91, 82], [70, 87], [46, 84], [24, 89], [8, 84], [10, 60], [6, 36]], 701, hex('#f5ead3'), {
    tooth: 1.1, hills: 0.5, rough: 1, rim: [0.4, 2.4],
  });
  const brushed = (words, box) => fit(write(words, { font: 'CaveatBrush' }), { ...box, turn: -4 });
  ink(pic, mask((g) => {
    brushed('Jiyan', { x: 15, y: 18, w: 34, h: 23 })(g);
    brushed('xweştir e', { x: 17, y: 58, w: 52, h: 20 })(g);
  }), hex('#26211c'), 702, { face });
  ink(pic, brushed('bi kurdî', { x: 14, y: 36, w: 54, h: 25 }), hex('#c42f2b'), 703, { face });
  stem(pic, [[79, 82], [77.6, 62], [79, 36]], 1.1, { seed: 704 });
  leaf(pic, [78, 72], [87, 60], 3.8, { seed: 705 });
  bloom(pic, 79, 29, 10.8, { count: 5, seed: 707, turn: 2, squash: 0.92, root: '#7a1518', body: '#cf3a2c', tip: '#e8684a', core: '#2d2320', coreSize: 0.2, notch: 0.12, wide: 1.25 });
  return pic.shade();
}

export const WORDS = {
  board, wordPast, wordSmile, wordJin, wordJinSorani, wordSun, wordDear, ticketMemories, ticketRemember, dictFriend, dictLove, wordWorld, wordStars, wordHands, wordBloom,
  wordMe, wordHuman, wordDream, wordMiss, wordFriends, labelLove, postcard, wordFine, wordCheers, wordThanksSorani, wordLoveSorani, wordLove, cardboard,
  labelMorning, labelThanks, wordKurdi,
};
