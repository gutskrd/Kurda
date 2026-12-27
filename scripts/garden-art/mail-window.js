// The pictures at the top of Hevalo's emails (EMAIL_PICTURES in api/src/email/layout.ts): the window of the letters screen,
// with whatever the mail is about standing on its sill or going on outside it. In each still scene one small thing moves.
import { chick, hen, rooster } from './animals.js';
import { geranium, paintView, washed, wood } from './letter-view.js';
import { env, rng, soft } from './painter.js';
import { dab } from './postcard-kit.js';
import { form, outline, taper } from './visitors.js';

export const SILL = 158;
/** The window without most of its sky, and the village alone, in the view's units; both have the same shape. */
const WINDOW = { x: 0, y: 40, w: 180, h: 130 };
const VILLAGE = { x: 98, y: 52, w: 81, h: 58.5 };

const IRON = { base: '#5a6069', light: '#b4bbc3', shade: '#24272d', lightAt: [0.3, 0.15], shadeFrom: [0.35, 0.3], shadeTo: [0.9, 1] };

/** Draws about (x, y) on a sheet of its own, so that a hole cut in what is drawn shows the scene behind it. */
function apart(g, x, y, turn, size, draw) {
  const sheet = document.createElement('canvas');
  sheet.width = g.canvas.width;
  sheet.height = g.canvas.height;
  const s = sheet.getContext('2d');
  s.setTransform(g.getTransform());
  s.translate(x, y);
  s.rotate((turn * Math.PI) / 180);
  s.scale(size, size);
  draw(s);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(sheet, 0, 0);
  g.restore();
}

const slab = (x, y, w, h, r) => {
  const p = new Path2D();
  p.roundRect(x, y, w, h, r);
  return p;
};

const flat = (pts) => {
  const p = new Path2D();
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
};

// ---- the shutters, closed over the view

const LEAF = { top: 20, foot: 147, hole: [66, 9, 13] };

/** One leaf: upright planks held by two battens, with a diamond cut through them high up. */
function leaf(g, x0, x1, seed) {
  const { top, foot, hole: [hy, hw, hh] } = LEAF;
  const [mid, plank] = [(x0 + x1) / 2, (x1 - x0) / 5];
  const cut = flat([[x0, top], [x1, top], [x1, foot], [x0, foot]]);
  cut.addPath(flat([[mid, hy - hh], [mid + hw, hy], [mid, hy + hh], [mid - hw, hy]]));
  g.save();
  g.clip(cut, 'evenodd');
  for (let i = 0; i < 5; i++) {
    const x = x0 + i * plank;
    wood(g, flat([[x, top], [x + plank, top], [x + plank, foot], [x, foot]]), [x, top, x + plank, foot], seed * 10 + i, { base: ['#a4734a', '#966540', '#9e6d45', '#a87a50', '#93623d'][(i + seed) % 5], light: '#d3a272', shade: '#5b3823', upright: true });
    g.fillStyle = 'rgba(50, 28, 16, 0.72)';
    g.fillRect(x + plank - 0.4, top, 0.8, foot - top);
    g.fillStyle = 'rgba(243, 206, 156, 0.36)';
    g.fillRect(x + 0.4, top, 0.4, foot - top);
  }
  g.restore();
  // the cut's own thickness: its upper edges in shade, its lower ones lit
  taper(g, [[mid - hw, hy], [mid - hw / 2, hy - hh / 2], [mid - hw / 4, hy - (hh * 3) / 4], [mid, hy - hh]], [0.9, 1.1, 0.9], '#4a2c1a');
  taper(g, [[mid, hy - hh], [mid + hw / 4, hy - (hh * 3) / 4], [mid + hw / 2, hy - hh / 2], [mid + hw, hy]], [0.9, 1.1, 0.9], '#55341f');
  taper(g, [[mid - hw, hy], [mid - hw / 2, hy + hh / 2], [mid - hw / 4, hy + (hh * 3) / 4], [mid, hy + hh]], [0.8, 1, 0.8], '#e0b27e');
  taper(g, [[mid, hy + hh], [mid + hw / 4, hy + (hh * 3) / 4], [mid + hw / 2, hy + hh / 2], [mid + hw, hy]], [0.8, 1, 0.8], '#cd9c69');
  for (const y of [44, 124]) {
    soft(g, mid, y + 10, (x1 - x0) / 2 - 2, 1.4, '#2b170c', 0.55, 0.8);
    wood(g, flat([[x0 + 3, y], [x1 - 3, y], [x1 - 3, y + 9], [x0 + 3, y + 9]]), [x0 + 3, y, x1 - 3, y + 9], seed * 7 + y, { base: '#ad794c', light: '#e0b282', shade: '#643f27' });
    for (let i = 0; i < 5; i++) {
      const nx = x0 + (i + 0.5) * plank;
      dab(g, nx + 0.4, y + 5, 2.6, 2.5, 0, '#2a1a10', 0.6);
      dab(g, nx, y + 4.5, 2.3, 2.2, 0, IRON.shade, 1);
      dab(g, nx - 0.35, y + 4.1, 1.1, 0.9, 0, IRON.light, 0.9);
    }
  }
}

function shutters(g) {
  leaf(g, 8.2, 89.7, 1);
  leaf(g, 90.3, 171.8, 2);
  g.fillStyle = 'rgba(30, 16, 9, 0.85)';
  g.fillRect(89.5, LEAF.top, 1, LEAF.foot - LEAF.top);
}

const BAR = { x: 70, y: 98, long: 42 };

/** The iron bar that holds the leaves together, lifted by `turn` degrees off the hook it falls into. */
function bar(g, turn) {
  const { x, y, long } = BAR;
  const plate = (px) => {
    soft(g, px + 0.8, y + 1, 6, 8, '#24120a', 0.4, 0.8);
    form(g, slab(px - 5, y - 7, 10, 14, 2.4), [px - 5, y - 7, px + 5, y + 7], { ...IRON, base: '#454a52' });
    for (const [dx, dy] of [[-2.6, -4.4], [2.6, -4.4], [-2.6, 4.4], [2.6, 4.4]]) dab(g, px + dx, y + dy, 1.3, 1.2, 0, '#1f2227', 0.9);
  };
  plate(x);
  plate(x + long);
  g.save();
  g.translate(x, y);
  g.rotate((-turn * Math.PI) / 180);
  soft(g, long / 2 + 1, 2.6 + turn * 0.12, long / 2 + 2, 1.5, '#1d0f08', 0.5, 0.8);
  form(g, slab(-3.4, -2.5, long + 10, 5, 2.3), [-4, -2.6, long + 7, 2.6], { ...IRON, base: '#666d76', lightAt: [0.4, 0], shadeFrom: [0.4, 0.4] });
  g.restore();
  dab(g, x, y, 4, 4, 0, '#2a2d33', 1);
  dab(g, x - 0.5, y - 0.6, 1.9, 1.5, 0, IRON.light, 0.9);
  // the hook on the other leaf, in front of the bar it holds
  const h = x + long;
  form(g, outline([[h - 1.7, y + 6], [h - 1.9, y - 1], [h - 3, y - 4.6], [h - 1.2, y - 5.2], [h + 1.4, y - 1.4], [h + 1.7, y + 6]]).path, [h - 3, y - 5, h + 2, y + 6], { ...IRON, base: '#6d747d' });
}

// ---- the key on its cord

/** An old iron house key on a red cord, hanging from the origin. */
function key(g) {
  for (const side of [-1, 1]) taper(g, [[0, 0], [side * 1.6, 3.4], [side * 1.7, 6.6], [side * 0.5, 9.4]], [0.95, 1.05, 0.95], side < 0 ? '#d8453a' : '#a92a26');
  dab(g, 0, 0, 2.2, 1.9, 0.2, '#c23a31', 1);
  // the bow, three lobes pierced through
  const ring = new Path2D();
  const lobes = [[0, 11.4, 3.1], [-3.4, 15.6, 3.1], [3.4, 15.6, 3.1], [0, 15, 2.6]];
  lobes.forEach(([lx, ly, r]) => ring.addPath((() => { const p = new Path2D(); p.arc(lx, ly, r, 0, 7); return p; })()));
  form(g, ring, [-6.6, 8, 6.6, 19], { ...IRON });
  g.globalCompositeOperation = 'destination-out';
  for (const [lx, ly, r] of lobes.slice(0, 3)) {
    g.beginPath();
    g.arc(lx, ly, r * 0.5, 0, 7);
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  form(g, flat([[-1.35, 17], [1.35, 17], [1.2, 38], [-1.2, 38]]), [-1.4, 17, 1.4, 38], { ...IRON });
  form(g, outline([[-2.3, 18.2], [2.3, 18.2], [2.3, 20.4], [-2.3, 20.4]]).path, [-2.4, 18, 2.4, 20.6], { ...IRON, base: '#6d747d' });
  // the bit, with the two notches that fit its lock
  form(g, flat([[1.1, 29.6], [7.4, 29.6], [7.4, 32], [5, 32], [5, 33.4], [7.4, 33.4], [7.4, 36.8], [1.1, 36.8]]), [1, 29, 7.4, 37], { ...IRON });
  taper(g, [[-0.7, 20], [-0.75, 26], [-0.7, 31], [-0.6, 37]], [0.3, 0.55, 0.3], '#d5dbe1', 0.75);
}

// ---- the pigeon, drawn as on the letters screen, and the tea of the gift shelf

const BIRD = { y: 159, size: 112, feet: [60, 100], unit: 1.5 };

/** Stands the letters' pigeon on the sill in a pose and answers with where the tip of its beak is. */
export function pigeon(g, { flat: bird, brush, tip }, x = 70) {
  const { y, size, feet, unit } = BIRD;
  const k = size / 120;
  soft(g, x + 2, y, 21, 2.1, '#2b1a10', 0.42, 1.2);
  for (const layer of [bird, brush]) g.drawImage(layer, x - feet[0] * k, y - feet[1] * k, size, size);
  return [x + tip[0] * unit * k, y + tip[1] * unit * k];
}

/** The half width of the gift's glass below its saucer's far edge, down to its foot, and that edge's and the foot's height. */
const GLASS = { from: 62, foot: 99.6, sides: [[23.4, 62], [23.4, 81.6], [22.9, 85.8], [21.2, 90.2], [18.4, 94.6], [15.6, 97.8], [14.2, 99.6]] };

/** The gift's glass of tea; its saucer, drawn there as seen from above, is laid down flat to stand on the sill. */
export function tea(g, cay) {
  const k = 0.53;
  soft(g, 75, 159.4, 24, 3.2, '#2b1a10', 0.4, 1.3);
  g.save();
  g.translate(72 - 60 * k, 157 - 102 * k);
  g.scale(k, k);
  g.save();
  g.translate(0, 93.6);
  g.scale(1, 0.55);
  g.translate(0, -86.8);
  g.beginPath();
  g.rect(0, GLASS.from, 120, 58);
  g.clip();
  g.drawImage(cay, 0, 0, 120, 120);
  g.restore();
  const glass = new Path2D();
  glass.rect(0, 0, 120, GLASS.from);
  GLASS.sides.forEach(([w, y], i) => (i ? glass.lineTo(60 + w, y) : glass.moveTo(60 + w, y)));
  glass.ellipse(60, GLASS.foot, 14.2, 3.4, 0, 0, Math.PI);
  [...GLASS.sides].reverse().forEach(([w, y]) => glass.lineTo(60 - w, y));
  glass.closePath();
  g.clip(glass);
  g.drawImage(cay, 0, 0, 120, 120);
  g.restore();
}

/** Steam off the tea at (x, y), `t` (0 to 1) of the way round: ribbons that widen, waver more and thin away as they rise. */
export function steam(g, x, y, t) {
  g.save();
  g.filter = `blur(${0.7 * g.getTransform().a}px)`;
  for (const [dx, tall, turn, lean] of [[-5, 26, 0, -1.5], [0.6, 36, 2.3, 1.5], [5.6, 23, 4.4, 2.5]]) {
    const edge = (k, side) => {
      const wave = Math.sin(turn + k * 5.6 - t * Math.PI * 2) + 0.4 * Math.sin(turn * 2 + k * 9.4 - t * Math.PI * 4);
      return [x + dx + lean * k + wave * (0.5 + 2.6 * k) + side * (0.5 + 1.5 * k) * (1.15 - k), y - k * tall];
    };
    const at = Array.from({ length: 25 }, (_, i) => i / 24);
    const fade = g.createLinearGradient(0, y, 0, y - tall);
    for (const [k, alpha] of [[0, 0], [0.16, 0.5], [0.45, 0.62], [0.75, 0.3], [1, 0]]) fade.addColorStop(k, `rgba(255, 246, 232, ${alpha})`);
    g.fillStyle = fade;
    g.fill(flat([...at.map((k) => edge(k, -1)), ...at.reverse().map((k) => edge(k, 1))]));
  }
  g.restore();
}

/** Stands a painted animal on the sill at `x`, `k` times its own size, with its shadow `wide` to each side. */
export function stand(g, paint, x, k, wide) {
  soft(g, x + 5, SILL, wide, 2, '#2b1a10', 0.42, 1.2);
  g.save();
  g.translate(x, SILL);
  g.scale(k, k);
  paint(g);
  g.restore();
}

/** Hevalo looking in over the sill from outside, his neck behind its far edge. */
export function looksIn(g, hevalo, x, w = 88) {
  const h = (w * hevalo.height) / hevalo.width;
  g.save();
  g.beginPath();
  g.rect(0, 0, 180, 146.6);
  g.clip();
  g.drawImage(hevalo, x - w / 2, 147 - h, w, h);
  g.restore();
}

// ---- the scenes

/** A key let go of and coming to rest: what is left of the swing after `t` seconds. */
const swing = (t) => 9 * Math.exp(-t * 0.9) * Math.sin(t * 4.4);
const STEP = 60;
const run = (ms, at, step = STEP) => Array.from({ length: Math.round(ms / step) }, (_, i) => ({ ms: step, ...at((i + 1) / Math.round(ms / step)) }));

/**
 * Every picture: the hour outside, the part of the view it shows, what `lay` paints on the still scene, and the moments
 * `draw` paints over it, each on for `ms`. The first moment tells it all, since some programs show no other; the last is
 * the same, and the round is played `rounds` times and then rests, so that nothing moves while the mail is read.
 */
export const MAIL_PICTURES = {
  'pigeon-letter': {
    hour: 'day', view: WINDOW, rounds: 3,
    moments: [{ ms: 1700, pose: 'perched' }, { ms: 130, pose: 'blink' }, { ms: 1000, pose: 'perched' }, { ms: 90, pose: 'turn' }, { ms: 1500, pose: 'front' }, { ms: 90, pose: 'turn' }, { ms: 1400, pose: 'perched' }],
    draw: (g, m, art) => pigeon(g, art[`${m.pose}-letter`]),
  },
  'pigeon-key': {
    hour: 'dawn', view: WINDOW, rounds: 2,
    moments: [{ ms: 1500, pose: 'perched', turn: 0 }, ...run(4200, (t) => ({ pose: t > 0.62 && t < 0.66 ? 'blink' : 'perched', turn: t < 1 ? swing(t * 4.2) : 0 })), { ms: 900, pose: 'perched', turn: 0 }],
    draw: (g, m, art) => {
      const [x, y] = pigeon(g, art[m.pose]);
      apart(g, x, y, m.turn, 0.78, key);
    },
  },
  shutters: {
    hour: 'dusk', view: WINDOW, rounds: 2,
    lay: (g) => {
      washed(g, ['#c9a58f', 0.35], (o) => {
        shutters(o);
        geranium(o, 153, SILL);
      });
    },
    moments: [{ ms: 1700, turn: 0 }, ...run(360, (t) => ({ turn: 26 * t * (2 - t) })), { ms: 420, turn: 26 }, ...run(240, (t) => ({ turn: 26 * (1 - t * t) })), ...run(300, (t) => ({ turn: 5 * Math.sin(t * Math.PI) })), { ms: 1600, turn: 0 }],
    draw: (g, m) => bar(g, m.turn),
  },
  village: { hour: 'night', view: VILLAGE, rounds: 2, lamp: 3, moments: [{ ms: 1600, lit: 1 }, { ms: 1400, lit: 0 }, { ms: 80, lit: 0.4 }, { ms: 80, lit: 0.8 }, { ms: 2600, lit: 1 }] },
  tea: { hour: 'dusk', view: WINDOW, rounds: 3, lay: (g, art) => tea(g, art.cay), moments: run(3900, (t) => ({ t: t % 1 }), 100), draw: (g, m) => steam(g, 72, 117, m.t) },
  hen: {
    hour: 'dawn', view: WINDOW, rounds: 2,
    lay: (g) => stand(g, (o) => ['legs', 'body'].forEach((part) => hen(o, part)), 74, 5.2, 22),
    moments: [{ ms: 1500, a: 0, b: 0 }, ...run(300, (t) => ({ a: t, b: 0 })), ...run(300, (t) => ({ a: t, b: 0 })), { ms: 500, a: 0, b: 0 }, ...run(300, (t) => ({ a: 0, b: t })), { ms: 1900, a: 0, b: 0 }],
    draw: (g, m) => {
      for (const [x, k, flip, t, seed] of [[45, 4.8, true, m.a, 3], [99, 4.4, false, m.b, 4]]) {
        const up = Math.sin(t * Math.PI);
        soft(g, x, SILL, 6 - up * 1.5, 1.2, '#2b1a10', 0.42 - up * 0.2, 0.9);
        chick(g, x, SILL - up * 5, k, flip, rng(seed));
      }
    },
  },
};

/** Pictures that go with a push and no email, at rest only, painted like the others. */
export const PUSH_PICTURES = {
  rooster: {
    hour: 'dawn', view: WINDOW,
    lay: (g) => stand(g, rooster, 68, 5, 20),
  },
  // looking in over the sill, caught with the apple he was to look after
  apple: {
    hour: 'day', view: WINDOW,
    lay: (g, art) => {
      looksIn(g, art.caught, 76);
      geranium(g, 153, SILL);
    },
  },
};

/** What a push shows of a picture, close up and square, since a phone shows it no larger than a stamp until it is opened. */
export const PUSH_VIEWS = {
  'pigeon-letter': { x: 34, y: 81, w: 84, h: 84 },
  tea: { x: 30, y: 76, w: 85, h: 85 },
  hen: { x: 32, y: 80, w: 85, h: 85 },
  rooster: { x: 41, y: 77, w: 90, h: 90 },
  apple: { x: 29, y: 57, w: 95, h: 95 },
  village: { x: 124, y: 62, w: 45, h: 45 },
};

const sheet = (view, width) => {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = Math.round((view.h * width) / view.w);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.scale(width / view.w, width / view.w);
  g.translate(-view.x, -view.y);
  return g;
};

/** Paints a picture `width` pixels wide and answers with its moments as image addresses; `art` holds the drawings it borrows. */
export function paintMail(name, width, art, part) {
  const { hour, view: whole, lay, lamp, moments = [{ ms: 0 }], draw } = MAIL_PICTURES[name] ?? PUSH_PICTURES[name];
  const view = part ?? whole;
  env.scale = width / view.w;
  const scenes = new Map();
  const scene = (lit) => {
    if (!scenes.has(lit)) {
      const g = sheet(view, width);
      paintView(g, 'scene', hour, lamp === undefined ? undefined : { [lamp]: lit });
      lay?.(g, art);
      scenes.set(lit, g.canvas);
    }
    return scenes.get(lit);
  };
  return moments.map((m) => {
    const g = sheet(view, width);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(scene(m.lit), 0, 0);
    g.restore();
    draw?.(g, m, art);
    return { ms: m.ms, url: g.canvas.toDataURL('image/png') };
  });
}
