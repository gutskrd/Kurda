// Torn, cut and taped scraps of paper, and what is scribbled or stuck on them.
import { N, Picture, blend, clamp, crayon, css, depth, drawn, fbm, field, hex, lerp, lit, mask, noise, paperLight, printed, rng, scrap, shape, soft, step, tape, torn } from './kit.js';
import { columns } from './print.js';

const INK = hex('#22262b');
const CREAM = hex('#f7efde');
const KRAFT = hex('#cfae83');

/** Rules, squares or dots on a face, in the paper's own faint ink. */
const ruled = (g, { from, to, top, bottom, step: gap, turn = 0 }) => {
  g.save();
  g.translate(50, 50);
  g.rotate((turn * Math.PI) / 180);
  g.translate(-50, -50);
  for (let y = top; y < bottom; y += gap) {
    g.beginPath();
    g.moveTo(from, y);
    g.lineTo(to, y);
    g.stroke();
  }
  g.restore();
};

/** Lays what `draw` paints on a scrap's face, in the paper's light. */
const onFace = (pic, tear, light, draw) => pic.paste(drawn(draw), { cover: (s, i) => s * tear.face[i], colour: (c, x, y, i) => c.map((v) => v * light[i]) });

/** A corner of a ruled exercise book, torn right across. */
function noteLined() {
  const m = mask(shape([[7, 15], [17, 17], [26, 22], [38, 27], [50, 31], [63, 33], [78, 35], [93, 38], [93, 78], [82, 80], [70, 82], [56, 83], [42, 86], [30, 87], [18, 84], [7, 82]]));
  const light = paperLight({ seed: 21, tooth: 0.7 });
  const tear = torn(m, { seed: 11, rough: 1.1, rim: [0.2, 1.9] });
  const pic = scrap(new Picture(), tear, CREAM, light);
  onFace(pic, tear, light, (g) => {
    g.strokeStyle = 'rgba(92,122,150,.62)';
    g.lineWidth = 0.34;
    ruled(g, { from: 0, to: 100, top: 26, bottom: 90, step: 6.3 });
    g.strokeStyle = 'rgba(196,84,74,.72)';
    g.lineWidth = 0.4;
    g.beginPath();
    g.moveTo(22, 0);
    g.lineTo(22, 100);
    g.stroke();
  });
  return pic.shade();
}

/** Squared paper with a binder's holes down one side. */
function noteGrid() {
  const m = mask((g) => {
    shape([[9, 10], [84, 10], [86, 22], [83, 34], [88, 46], [84, 58], [86, 70], [80, 82], [77, 91], [9, 91]])(g);
    g.globalCompositeOperation = 'destination-out';
    for (let y = 17; y < 88; y += 9.6) {
      g.beginPath();
      g.arc(14.6, y, 1.7, 0, Math.PI * 2);
      g.fill();
    }
  });
  const light = paperLight({ seed: 34, tooth: 0.6 });
  const tear = torn(m, { seed: 8, rough: 0.0, fine: 0.0, rim: [0, 0.02], ragged: 0.0 });
  // Only its far side was torn.
  const side = torn(mask(shape([[-5, -5], [82, -5], [84, 14], [85, 26], [82, 38], [87, 49], [83, 61], [85, 73], [79, 85], [76, 105], [-5, 105]])), { seed: 19, rough: 1.3, rim: [0.4, 2.4] });
  for (let i = 0; i < tear.all.length; i++) {
    tear.all[i] *= side.all[i];
    tear.face[i] *= side.face[i];
    tear.into[i] = Math.min(tear.into[i] + 1, side.into[i]);
  }
  const pic = scrap(new Picture(), tear, hex('#fbf6e8'), light);
  onFace(pic, tear, light, (g) => {
    g.strokeStyle = 'rgba(94,108,112,.55)';
    g.lineWidth = 0.24;
    g.beginPath();
    for (let x = 21.5; x < 88; x += 4.1) {
      g.moveTo(x, 15);
      g.lineTo(x, 86);
    }
    for (let y = 15; y < 87; y += 4.1) {
      g.moveTo(21.5, y);
      g.lineTo(95, y);
    }
    g.stroke();
  });
  return pic.shade();
}

/** A long strip of old paper, torn on every side. */
function strip() {
  const m = mask(shape([[5, 38], [18, 36], [34, 39], [52, 36], [70, 38], [94, 35], [96, 60], [80, 62], [62, 60], [45, 63], [24, 61], [6, 64]]));
  const light = paperLight({ seed: 41, tooth: 1.1, fibres: 1 });
  return scrap(new Picture(), torn(m, { seed: 23, rough: 1, rim: [0.8, 2.6] }), hex('#ead6b4'), light).shade();
}

const newsprint = hex('#e7ddc6');
/** A paper's face printed with `draw`, as a colour for `scrap`. */
function printing(draw, paper, seed, ink = INK) {
  const cover = printed(mask(draw), seed);
  const stain = fbm(seed + 31, 3);
  return (x, y, i) => {
    const old = 0.5 + 0.5 * stain(x * 0.05, y * 0.05);
    const base = blend(paper, hex('#cdb68c'), old * 0.34);
    return blend(base, ink, cover(i, x, y));
  };
}
const turned = (deg, draw) => (g) => {
  g.save();
  g.translate(50, 50);
  g.rotate((deg * Math.PI) / 180);
  g.translate(-50, -50);
  draw(g);
  g.restore();
};

/** A piece of an old newspaper. */
function news() {
  const m = mask(shape([[8, 30], [20, 20], [36, 25], [52, 18], [70, 24], [90, 17], [94, 38], [90, 56], [94, 74], [76, 80], [60, 76], [42, 83], [26, 78], [9, 82], [12, 62], [7, 46]]));
  const light = paperLight({ seed: 52, tooth: 0.9, hills: 0.9 });
  const face = printing(turned(-7, (g) => columns(g, { x: -12, y: 4, w: 130, h: 100, from: 3 })), newsprint, 61);
  return scrap(new Picture(), torn(m, { seed: 33, rough: 1.1, rim: [0.1, 1.5] }), face, light).shade();
}

/** Hearts scribbled in red crayon on a page of an old book, cut out with a few snips. */
function crayonHearts() {
  const one = (x, y, s, turn) => (g) => {
    g.save();
    g.translate(x, y);
    g.rotate((turn * Math.PI) / 180);
    g.scale(s, s);
    g.beginPath();
    g.moveTo(0, 13);
    g.bezierCurveTo(-7, 8, -15, 1, -14, -7);
    g.bezierCurveTo(-13, -14, -4, -14, 0, -6);
    g.bezierCurveTo(4, -15, 14, -14, 14, -6);
    g.bezierCurveTo(14, 2, 6, 8, 0, 13);
    g.restore();
  };
  const hearts = [one(28, 32, 1.12, -8), one(72, 36, 1.2, 9), one(47, 73, 1.14, -5)];
  const m = mask(shape([[8, 17], [22, 10], [33, 13], [40, 9], [50, 18], [57, 17], [66, 12], [82, 11], [93, 24], [92, 44], [82, 62], [70, 65], [67, 79], [56, 94], [40, 92], [27, 80], [28, 62], [36, 57], [16, 48], [7, 34]]));
  const light = paperLight({ seed: 63, tooth: 0.8, hills: 0.8 });
  const page = printing(turned(-3, (g) => columns(g, { x: -6, y: 0, w: 112, h: 104, wide: 54, size: 3.7, heads: ['Dinya gulek e'], from: 11 })), hex('#e2d2ae'), 71, hex('#3b3026'));
  // Cut with scissors, so its edge is clean.
  const pic = scrap(new Picture(), torn(m, { seed: 5, rough: 0, fine: 0.05, rim: [0, 0.05], ragged: 0 }), page, light);
  const line = mask((g) => {
    g.lineWidth = 4.2;
    for (const h of hearts) {
      h(g);
      g.stroke();
    }
  });
  const inside = mask((g) => {
    for (const h of hearts) {
      g.save();
      h(g);
      g.clip();
      g.lineWidth = 2.1;
      const r = rng(9);
      for (let k = -60; k < 160; k += 3.1) {
        g.beginPath();
        g.moveTo(k + r() * 2, 0);
        g.lineTo(k - 46 + r() * 3, 100);
        g.stroke();
      }
      g.restore();
    }
  });
  const red = hex('#b3231f');
  pic.lay(crayon(inside, 83, { dense: 0.16 }), (x, y, i) => red.map((c) => c * light[i] * 0.98));
  pic.lay(crayon(line, 87, { dense: 0.55 }), (x, y, i) => red.map((c) => c * light[i] * 0.94));
  return pic.shade();
}

/** An arrow in black chalk on a cut scrap; `points` are the arrow's three strokes. */
function arrow(cutout, strokes, seed) {
  const m = mask(shape(cutout));
  const light = paperLight({ seed, tooth: 1, fibres: 0.8 });
  const pic = scrap(new Picture(), torn(m, { seed, rough: 0.7, fine: 0.4, rim: [0, 0.35], ragged: 0.2 }), hex('#e3cfb2'), light);
  const line = mask((g) => {
    g.lineWidth = 5;
    for (const [a, b, c] of strokes) {
      g.beginPath();
      g.moveTo(...a);
      if (c) g.quadraticCurveTo(...b, ...c);
      else g.lineTo(...b);
      g.stroke();
    }
  });
  return pic.lay(crayon(line, seed + 2, { dense: 0.42 }), hex('#1c2427')).shade();
}
const arrowRight = () => arrow([[7, 36], [38, 35], [37, 24], [60, 21], [79, 33], [95, 50], [80, 66], [61, 78], [38, 74], [39, 64], [8, 65]], [[[18, 50], [46, 46], [78, 50]], [[60, 33], [70, 42], [79, 50]], [[61, 67], [70, 58], [78, 50]]], 14);
const arrowDown = () => arrow([[36, 6], [65, 8], [64, 38], [76, 37], [78, 60], [66, 80], [51, 95], [35, 81], [22, 61], [24, 38], [35, 39]], [[[50, 18], [54, 46], [50, 78]], [[34, 60], [42, 70], [50, 79]], [[67, 61], [59, 70], [50, 78]]], 27);
const arrowTurn = () => arrow([[9, 70], [16, 40], [36, 18], [58, 14], [60, 6], [78, 10], [94, 30], [84, 48], [66, 60], [57, 57], [58, 46], [44, 48], [36, 62], [35, 82], [22, 88]], [[[23, 74], [24, 34], [76, 30]], [[63, 17], [70, 23], [77, 30]], [[64, 47], [70, 39], [77, 30]]], 38);

/** Little scraps, each with a star in black pen. */
function starScraps() {
  const light = paperLight({ seed: 74, tooth: 0.8, hills: 1.4 });
  const pic = new Picture();
  const r = rng(5);
  for (const [x, y, s, turn] of [[73, 24, 1.05, 12], [36, 47, 1, -10], [67, 56, 1, 20], [22, 77, 1, 4], [54, 84, 0.98, -16]]) {
    const cut = Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2 + (r() - 0.5) * 0.4;
      const far = (13 + r() * 3.6) * s;
      return [x + Math.cos(a) * far, y + Math.sin(a) * far];
    });
    const tear = torn(mask(shape(cut)), { seed: Math.round(x * 7), rough: 0.5, fine: 0.2, rim: [0.1, 0.7], ragged: 0.3 });
    // Each scrap keeps the crease it was crumpled by.
    const bend = r() * 3;
    scrap(pic, tear, (px, py) => {
      const side = (px - x) * Math.cos(bend) + (py - y) * Math.sin(bend);
      return hex('#f1eee6').map((c) => c * (side > 0 ? 1.02 : 0.93));
    }, light, { white: hex('#ffffff') });
    pic.paste(
      drawn((g) => {
        g.translate(x, y);
        g.rotate((turn * Math.PI) / 180);
        g.strokeStyle = '#16191c';
        g.lineWidth = 1.75;
        g.beginPath();
        for (let k = 0; k <= 10; k++) {
          const a = -Math.PI / 2 + (k * Math.PI) / 5;
          const far = (k % 2 ? 3.6 : 8.6) * s + (r() - 0.5) * 0.7;
          g.lineTo(Math.cos(a) * far, Math.sin(a) * far);
        }
        g.stroke();
      }),
    );
  }
  return pic.shade();
}

/** Felt or card with a tooth, for things cut out of one piece. */
const card = (colour, light, seed) => {
  const mottle = fbm(seed, 4, 0.6);
  return (x, y, i) => colour.map((c) => c * light[i] * (1 + 0.05 * mottle(x * 0.4, y * 0.4)));
};

/** A smiling sun cut from card, pasted on brown paper torn round it. */
function paperSun() {
  const r = rng(12);
  const lobes = Array.from({ length: 64 }, (_, i) => {
    const a = (i / 64) * Math.PI * 2;
    const far = 43 + 2.6 * Math.cos(a * 7 + 0.6) + (r() - 0.5) * 1.6;
    return [50 + Math.cos(a) * far, 50 + Math.sin(a) * far];
  });
  const light = paperLight({ seed: 85, tooth: 1.1, fibres: 1.2 });
  const pic = scrap(new Picture(), torn(mask(shape(lobes)), { seed: 45, rough: 1.2, rim: [1.4, 3.4], ragged: 0.8 }), hex('#cdb48a'), light, { white: hex('#ded0b2') });
  const sun = mask((g) => {
    // Twenty-one rays, each a strip cut by hand.
    for (let k = 0; k < 21; k++) {
      g.save();
      g.translate(50, 50);
      g.rotate((k / 21) * Math.PI * 2 - Math.PI / 2 + (r() - 0.5) * 0.05);
      g.fillRect(22, -1.15, 12.6 + r() * 1.6, 2.3);
      g.restore();
    }
    g.beginPath();
    for (let k = 0; k <= 60; k++) {
      const a = (k / 60) * Math.PI * 2;
      const far = 20.4 + Math.sin(a * 3 + 1) * 0.45 + Math.sin(a * 5) * 0.25;
      g.lineTo(50 + Math.cos(a) * far, 50 + Math.sin(a) * far);
    }
    g.fill();
  });
  const under = soft(sun, 0.7);
  pic.lay((i) => under[i] * 0.22, hex('#4a3820'));
  pic.lay(sun, card(hex('#efc04a'), light, 47));
  return pic.paste(face(50, 47.5, 1, '#33302b')).shade();
}

/** Two dots and a smile in pen. */
const face = (x, y, s, ink, turn = 0) =>
  drawn((g) => {
    g.translate(x, y);
    g.rotate((turn * Math.PI) / 180);
    g.scale(s, s);
    g.fillStyle = g.strokeStyle = ink;
    for (const at of [-6, 6]) {
      g.beginPath();
      g.ellipse(at, -2.4, 1.35, 1.6, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.lineWidth = 1.55;
    g.beginPath();
    g.moveTo(-6.6, 4.6);
    g.bezierCurveTo(-4.6, 9.6, 4.6, 9.6, 6.6, 4.6);
    g.stroke();
  });

/** A star cut from pale card, with a face. */
function paperStar() {
  const r = rng(31);
  const m = mask((g) => {
    const pts = Array.from({ length: 10 }, (_, k) => {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const far = (k % 2 ? 23 : 45) + (r() - 0.5) * 1.6;
      return [50 + Math.cos(a) * far, 53 + Math.sin(a) * far];
    });
    // Cut round at the points, as scissors go.
    g.beginPath();
    pts.forEach((p, i) => {
      const next = pts[(i + 1) % 10];
      const before = pts[(i + 9) % 10];
      const t = i % 2 ? 0.05 : 0.17;
      const a = [lerp(p[0], before[0], t), lerp(p[1], before[1], t)];
      const b = [lerp(p[0], next[0], t), lerp(p[1], next[1], t)];
      if (i) g.lineTo(...a);
      else g.moveTo(...a);
      g.quadraticCurveTo(...p, ...b);
    });
    g.closePath();
    g.fill();
  });
  const light = paperLight({ seed: 96, tooth: 0.7, hills: 0.35, fibres: 0.1 });
  const speck = noise(58);
  const base = card(hex('#eed58f'), light, 59);
  const pic = scrap(new Picture(), torn(m, { seed: 6, rough: 0.1, fine: 0.08, rim: [0.05, 0.4], ragged: 0.1 }), (x, y, i) => {
    const s = step(0.62, 0.8, speck(x * 1.5, y * 1.5));
    return blend(base(x, y, i), hex('#a87f45'), s * 0.5);
  }, light, { white: hex('#f8ebc6') });
  return pic
    .paste(
      drawn((g) => {
        g.strokeStyle = '#4a2a22';
        g.lineWidth = 3.3;
        for (const x of [41, 59]) {
          g.beginPath();
          g.moveTo(x, 48);
          g.lineTo(x, 54.5);
          g.stroke();
        }
        g.strokeStyle = '#d2543f';
        g.lineWidth = 1.5;
        for (const [x, y] of [[30.6, 62], [33.4, 61], [66.8, 61], [69.6, 62]]) {
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - 0.7, y + 3.4);
          g.stroke();
        }
      }),
    )
    .shade();
}

/** A square note with a smile in felt pen. */
function smile() {
  const m = mask((g) => {
    g.translate(50, 50);
    g.rotate((-13 * Math.PI) / 180);
    g.beginPath();
    g.moveTo(-34, -33);
    g.quadraticCurveTo(0, -34, 34, -33);
    g.quadraticCurveTo(34.5, 2, 33, 34);
    g.quadraticCurveTo(0, 32.6, -34, 34.6);
    g.closePath();
    g.fill();
  });
  const light = paperLight({ seed: 107, tooth: 0.35, hills: 0.3, fibres: 0.2 });
  const t = (-13 * Math.PI) / 180;
  const pic = scrap(new Picture(), torn(m, { seed: 3, rough: 0, fine: 0.03, rim: [0, 0.02], ragged: 0 }), (x, y) => {
    // The glued end lies flat; the free one curls up into the light.
    const down = -(x - 50) * Math.sin(-t) * -1 + (y - 50) * Math.cos(t) - (x - 50) * Math.sin(t) * 0;
    const curl = step(-10, 36, down);
    return blend(hex('#e9d98d'), hex('#f6ecb0'), curl).map((c) => c * (1 - 0.1 * step(-20, -34, down)));
  }, light);
  return pic.paste(face(50, 47, 2.05, '#1d1f22', -13)).shade({ dx: 0.5, dy: 1.6, blur: 1.8, dark: 0.32 });
}

/** A cloud in a blue sky, torn out of a magazine. */
function sky() {
  const m = mask(shape([[4, 45], [16, 43], [30, 39], [38, 28], [50, 23], [61, 24], [68, 32], [76, 37], [96, 41], [97, 60], [94, 75], [80, 77], [62, 74], [44, 78], [24, 75], [6, 78], [7, 62]]));
  const light = paperLight({ seed: 118, tooth: 0.5, hills: 0.9 });
  const puff = fbm(64, 5, 0.55);
  const edge = fbm(66, 4, 0.48);
  const balls = [[27, 60, 11], [37, 55, 12], [47, 46, 12.5], [56, 48, 11], [66, 57, 12], [77, 61, 8.5], [50, 60, 15], [18, 63, 5]];
  const paint = (x, y) => {
    const wx = x + edge(x * 0.16, y * 0.16) * 6;
    const wy = y + edge(x * 0.16 + 40, y * 0.16) * 6;
    let body = -9;
    for (const [cx, cy, r] of balls) body = Math.max(body, r - Math.hypot(wx - cx, (wy - cy) * 1.12));
    body = Math.min(body, 68.5 - wy + puff(x * 0.2, 3) * 2);
    const cover = step(-1.2, 2.6, body);
    const blue = blend(hex('#2f6f9f'), hex('#4f93bb'), step(22, 78, y));
    const high = step(66, 38, y + puff(x * 0.14, y * 0.14) * 16 - x * 0.05);
    return blend(blue, blend(hex('#a9b2b6'), hex('#fbf3e0'), high), cover);
  };
  return scrap(new Picture(), torn(m, { seed: 55, rough: 1.1, rim: [0.5, 2.4] }), paint, light).shade();
}

/** A daisy painted on a torn strip of orange checks. */
function daisyScrap() {
  const m = mask(shape([[4, 31], [18, 29], [34, 32], [52, 29], [70, 32], [84, 30], [96, 33], [95, 50], [97, 69], [78, 71], [60, 69], [44, 72], [24, 68], [5, 70], [6, 50]]));
  const light = paperLight({ seed: 129, tooth: 1.4, hills: 0.9 });
  const tear = torn(m, { seed: 65, rough: 0.9, rim: [0.4, 1.9] });
  const wash = fbm(67, 4, 0.6);
  const pic = scrap(new Picture(), tear, (x, y) => blend(hex('#e9a935'), hex('#f2c255'), 0.5 + 0.5 * wash(x * 0.12, y * 0.12)), light, { white: hex('#f6e6c4') });
  const checks = mask((g) => {
    g.lineWidth = 1.5;
    for (const [a, b] of [[[16, 20], [18, 80]], [[53, 20], [50, 80]], [[69, 20], [71, 80]], [[86, 20], [84, 80]], [[0, 41], [100, 38]], [[0, 58], [100, 56]]]) {
      g.beginPath();
      g.moveTo(...a);
      g.lineTo(...b);
      g.stroke();
    }
  });
  const chalk = crayon(checks, 68, { dense: 0.3 });
  pic.lay((i, x, y) => chalk(i, x, y) * tear.face[i], hex('#cf6426'));
  const flower = drawn((g) => {
    g.lineWidth = 2.6;
    g.strokeStyle = '#2f3b40';
    g.beginPath();
    g.moveTo(37, 55);
    g.quadraticCurveTo(43, 60, 48, 74);
    g.stroke();
    g.fillStyle = '#2f7150';
    g.beginPath();
    g.moveTo(46, 68);
    g.bezierCurveTo(42, 58, 47, 52, 52, 53);
    g.bezierCurveTo(54, 59, 51, 65, 46, 68);
    g.fill();
    g.fillStyle = '#fbf4e6';
    for (let k = 0; k < 8; k++) {
      g.save();
      g.translate(33, 49);
      g.rotate((k / 8) * Math.PI * 2 + 0.2);
      g.beginPath();
      g.moveTo(2, 0);
      g.bezierCurveTo(4, -4.6, 13, -5, 13.6, 0);
      g.bezierCurveTo(13, 5, 4, 4.6, 2, 0);
      g.fill();
      g.restore();
    }
    g.fillStyle = '#e2642b';
    g.beginPath();
    g.arc(33, 49, 4.6, 0, Math.PI * 2);
    g.fill();
  });
  return pic.paste(flower, { cover: (s, i) => s * tear.face[i], colour: (c, x, y, i) => c.map((v) => v * (1 + (light[i] - 1) * 1.6)) }).shade();
}

/** Lays a strip of tape over a picture: warm brown paper tape, or a woven band when `band` paints it. */
export function layTape(pic, spec, { colour = hex('#c79a5e'), strong = 0.86, band } = {}) {
  const { draw, on } = tape(spec);
  const m = mask(draw, pic.w, pic.h);
  const crease = fbm(spec.seed + 71, 3);
  const height = field((x, y) => {
    const [u, v] = on(x, y);
    // A few folds run across it, where it was pressed down unevenly.
    const fold = Math.max(0, 1 - Math.abs(crease(u * 0.09 + v * 0.05, v * 0.03 + 9)) * 11);
    return fold * 0.8 + crease(u * 0.3, v * 0.3) * 0.7 + crease(u * 3, v * 3) * 0.05;
  }, pic.w, pic.h);
  const light = lit(height, 0.42, pic.w, pic.h);
  const under = soft(m, 0.8, pic.w, pic.h);
  pic.lay((i) => under[i] * 0.16 * (pic.a[i] > 0.2 ? 1 : 0), hex('#2b2015'));
  return pic.lay((i) => m[i] * strong, (x, y, i) => (band ? band(...on(x, y)) : colour).map((c) => clamp(c * light[i])));
}

/** A strip of brown paper tape. */
const tapeStrip = () => layTape(new Picture(), { x: 50, y: 50, long: 88, wide: 17, turn: -6, seed: 4, teeth: 8 }, { strong: 0.94 }).shade({ dark: 0.2 });

/** A strip of tape printed as a kilim's band: diamonds with stepped sides between rows of teeth. */
function kilimTape() {
  const red = hex('#a32f2b');
  const [cream, blue, gold, green] = ['#f3e6c8', '#2c4a63', '#d79a3a', '#3f6f5b'].map(hex);
  const band = (u, v) => {
    const a = Math.abs(v);
    if (a > 8.3) return green;
    if (a > 7.5) return cream;
    // Teeth along both edges.
    const tooth = Math.abs((((u + 400) % 3.6) / 3.6) * 2 - 1);
    if (a > 5.2) return a - 5.2 > tooth * 2.3 ? cream : red;
    const each = 13;
    const at = Math.round(u / each);
    const x = Math.abs(u - at * each);
    const stepped = Math.ceil(x / 1.05) * 1.05 + Math.ceil(a / 1.05) * 1.05;
    if (stepped <= 1.2) return cream;
    if (stepped <= 2.4) return at % 2 ? gold : blue;
    if (stepped <= 4.4) return cream;
    if (stepped <= 5.4) return at % 2 ? blue : gold;
    return red;
  };
  const weave = noise(91);
  const cloth = (u, v) => {
    const c = band(u, v);
    const thread = 0.94 + 0.06 * Math.sin(u * 9) * Math.sin(v * 9 + (Math.floor(u * 2.86) % 2) * Math.PI) + weave(u * 3, v * 3) * 0.05;
    return c.map((k) => k * thread);
  };
  return layTape(new Picture(), { x: 50, y: 50, long: 90, wide: 18.4, turn: 5, seed: 14, teeth: 9 }, { strong: 0.98, band: cloth }).shade({ dark: 0.24 });
}

/** A ruled leaf torn out of a spiral pad and taped up. */
function taped() {
  const t = (3 * Math.PI) / 180;
  const m = mask((g) => {
    g.translate(52, 53);
    g.rotate(t);
    g.beginPath();
    g.moveTo(-34, -38);
    g.lineTo(38, -36);
    g.quadraticCurveTo(37.6, 6, 36, 39);
    g.quadraticCurveTo(4, 38.4, -33, 39);
    // Down the side the wire tore out of, each hole open to the edge.
    for (let y = 33; y > -36; y -= 9.4) {
      g.lineTo(-34.6 + Math.sin(y) * 0.8, y + 2.5);
      g.lineTo(-31, y + 2.1);
      g.lineTo(-30.6, y - 1.9);
      g.lineTo(-34.4, y - 2.4);
    }
    g.closePath();
    g.fill();
  });
  const light = paperLight({ seed: 140, tooth: 0.55, hills: 0.7 });
  const tear = torn(m, { seed: 75, rough: 0.12, fine: 0.16, rim: [0, 0.25], ragged: 0.1 });
  const pic = scrap(new Picture(), tear, (x, y) => {
    const low = step(58, 96, y + (x - 50) * 0.35);
    return blend(hex('#f3e7d6'), hex('#fdf6ea'), low);
  }, light);
  onFace(pic, tear, light, (g) => {
    g.translate(52, 53);
    g.rotate(t);
    g.strokeStyle = 'rgba(110,74,66,.62)';
    g.lineWidth = 0.36;
    for (let y = -29; y < 38; y += 6.2) {
      g.beginPath();
      g.moveTo(-26, y);
      g.lineTo(36, y + 0.4);
      g.stroke();
    }
  });
  pic.shade({ dx: 0.9, dy: 1.7, blur: 1.9, dark: 0.34 });
  return layTape(pic, { x: 52, y: 14, long: 28, wide: 11, turn: 2, seed: 24, teeth: 6 }, { colour: hex('#cf9440'), strong: 0.93 });
}

/** A heart in a speech bubble, in large pixels. */
function pixelHeart() {
  const rows = [
    '....#########....',
    '..##ooooooooo##..',
    '.#ooooooooooooo#.',
    '#ooooRR.ooRRooos#',
    '#oooRrrRoRrRRoos#',
    '#oooRrRRRRRRRoos#',
    '#ooooRRRRRRRooss#',
    '.#ooooRRRRRoosss#',
    '..#ooooRRRooosss#',
    '...##oooRoossss#.',
    '.....#ooosss###..',
    '.....#oos###.....',
    '.....#os#........',
    '.....###.........',
  ].map((r) => r.replace(/\.(?=.*#)/g, (dot, at, all) => (/#/.test(all.slice(0, at)) ? 'o' : dot)));
  const ink = { '#': '#5f544c', o: '#ead5b4', s: '#d8bd96', R: '#a5332f', r: '#cf5a4c' };
  const px = 52 / N * 100;
  return new Picture()
    .paste(
      drawn((g) => {
        rows.forEach((row, y) => {
          for (let x = 0; x < row.length; x++) {
            if (!ink[row[x]]) continue;
            g.fillStyle = ink[row[x]];
            g.fillRect(Math.round(((100 - row.length * px) / 2) * (N / 100)) / (N / 100) + x * px, Math.round(((100 - rows.length * px) / 2) * (N / 100)) / (N / 100) + y * px, px, px);
          }
        });
      }),
    )
    .shade({ dark: 0.2 });
}

/** A postage stamp with snowy mountains, posted once. */
function stamp() {
  const m = mask((g) => {
    g.translate(50, 50);
    g.rotate(-0.07);
    g.fillRect(-32, -41, 64, 82);
    g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k <= 16; k++) for (const x of [-32, 32]) dot(g, x, -41 + k * 5.125);
    for (let k = 0; k <= 12; k++) for (const y of [-41, 41]) dot(g, -32 + k * 5.333, y);
  });
  function dot(g, x, y) {
    g.beginPath();
    g.arc(x, y, 1.45, 0, Math.PI * 2);
    g.fill();
  }
  const light = paperLight({ seed: 151, tooth: 0.8, hills: 0.4 });
  const pic = scrap(new Picture(), torn(m, { seed: 2, rough: 0, fine: 0.1, rim: [0, 0.04], ragged: 0 }), hex('#f6efdf'), light);
  const art = drawn((g) => {
    g.translate(50, 50);
    g.rotate(-0.07);
    g.beginPath();
    g.rect(-26.5, -35.5, 53, 71);
    g.clip();
    const sky = g.createLinearGradient(0, -36, 0, 24);
    sky.addColorStop(0, '#6f9fb0');
    sky.addColorStop(1, '#f0d7ae');
    g.fillStyle = sky;
    g.fillRect(-30, -40, 60, 80);
    const hill = (fill, pts) => {
      g.fillStyle = fill;
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
      g.fill();
    };
    hill('#50798a', [[-30, 12], [-20, -4], [-13, 2], [-2, -20], [8, -4], [14, -11], [30, 10], [30, 40], [-30, 40]]);
    hill('#f7f1e2', [[-2, -20], [-7.6, -9.5], [-4, -11], [-2, -7], [1, -11], [4, -9.4], [3, -12]]);
    hill('#f7f1e2', [[14, -11], [10.4, -6.8], [13, -6.6], [15, -4.4], [18.6, -5.4]]);
    hill('#39604f', [[-30, 16], [-14, 8], [2, 15], [16, 9], [30, 15], [30, 40], [-30, 40]]);
    hill('#2b4a3b', [[-30, 27], [-10, 20], [12, 26], [30, 21], [30, 40], [-30, 40]]);
    g.fillStyle = '#b8352e';
    for (const [x, y, s] of [[-19, 30, 1], [-13, 27.4, 0.8], [-6, 31, 1.05], [2, 28.4, 0.8], [9, 31.6, 1], [17, 28, 0.85], [22, 31.4, 1]]) {
      g.beginPath();
      g.moveTo(x - 1.9 * s, y - 1.6 * s);
      g.quadraticCurveTo(x - 1.9 * s, y + 2 * s, x, y + 2 * s);
      g.quadraticCurveTo(x + 1.9 * s, y + 2 * s, x + 1.9 * s, y - 1.6 * s);
      g.lineTo(x + 0.9 * s, y - 0.2 * s);
      g.lineTo(x, y - 2 * s);
      g.lineTo(x - 0.9 * s, y - 0.2 * s);
      g.fill();
    }
    g.fillStyle = '#f7f1e2';
    g.font = '700 9px Lora';
    g.textAlign = 'right';
    g.fillText('21', 24, -26.5);
  });
  const old = fbm(152, 4, 0.65);
  pic.paste(art, { colour: (c, x, y, i) => c.map((v) => lerp(v, 0.93, 0.08 + 0.07 * old(x * 0.8, y * 0.8)) * light[i]) });
  const mark = mask((g) => {
    g.lineWidth = 0.8;
    for (const r of [15, 11.6]) {
      g.beginPath();
      g.arc(76, 25, r, 0, Math.PI * 2);
      g.stroke();
    }
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      for (let x = 8; x < 62; x += 1) g.lineTo(x, 15 + k * 5 + Math.sin(x * 0.32) * 1.5);
      g.stroke();
    }
  });
  const ink = printed(mark, 153, { strength: 0.72, worn: 0.9 });
  return pic.lay((i, x, y) => ink(i, x, y) * (m[i] > 0.5 ? 1 : 0), hex('#2a2f38')).shade();
}

export const SCRAPS = { noteLined, noteGrid, strip, news, taped, tape: tapeStrip, kilimTape, stamp, arrowRight, arrowDown, arrowTurn, crayonHearts, pixelHeart, starScraps, paperSun, paperStar, smile, sky, daisyScrap };
export { KRAFT, css, newsprint, printing, turned };
