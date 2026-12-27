// The things at the top of Hevalo's emails (EMAIL_PICTURES in api/src/email/layout.ts): the pigeon with a letter or a key,
// the rooster, a glass of tea, the hen and her chicks. Each stands alone on the mail's own page, and in each one
// small part moves. Mail programs play no moving picture with half-clear pixels, so a soft shadow or steam is laid down as
// fine grain, which shows the page through it in light and in dark mode alike.
import { rooster } from './animals.js';
import { family, flat, pigeon, sheet, stand, steam } from './mail-window.js';
import { env, soft } from './painter.js';
import { dab } from './postcard-kit.js';
import { form, outline, taper } from './visitors.js';

const IRON = { base: '#5a6069', light: '#b4bbc3', shade: '#24272d', lightAt: [0.3, 0.15], shadeFrom: [0.35, 0.3], shadeTo: [0.9, 1] };
const EARTH = '#2b1a10';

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

// ---- the rooster

/** The rooster by a village gate, telling everyone that somebody has come: `call` (0 to 1) is how far he leans into it. */
function crowing(g, call) {
  stand(g, (o) => {
    rooster(o, 'legs');
    o.translate(0, -5);
    o.rotate((-7 * call * Math.PI) / 180);
    o.scale(1, 1 + 0.05 * call);
    o.translate(0, 5);
    rooster(o, 'body');
  }, 70, 5.2, 20);
}

// ---- the pictures

const STEP = 60;
const run = (ms, at, step = STEP) => Array.from({ length: Math.round(ms / step) }, (_, i) => ({ ms: step, ...at((i + 1) / Math.round(ms / step)) }));
/** A key let go of and coming to rest: what is left of the swing after `t` seconds. */
const swing = (t) => 9 * Math.exp(-t * 0.9) * Math.sin(t * 4.4);
/** Steam that shows against a white page and a dark one. */
const STEAM = '150, 160, 170';

/**
 * Every thing: the square it stands in, and the moments `draw` paints, each on for `ms`. The first moment tells it all,
 * since some programs show no other; the last is the same, and the round is played `rounds` times and then rests, so that
 * nothing moves while the mail is read.
 */
export const MAIL_THINGS = {
  letter: {
    view: { x: 39, y: 96, size: 67 }, rounds: 3,
    moments: [{ ms: 1700, pose: 'perched' }, { ms: 130, pose: 'blink' }, { ms: 1000, pose: 'perched' }, { ms: 90, pose: 'turn' }, { ms: 1500, pose: 'front' }, { ms: 90, pose: 'turn' }, { ms: 1400, pose: 'perched' }],
    draw: (g, m, art) => pigeon(g, art[`${m.pose}-letter`]),
  },
  key: {
    view: { x: 36, y: 96, size: 67 }, rounds: 2,
    moments: [{ ms: 1500, pose: 'perched', turn: 0 }, ...run(4200, (t) => ({ pose: t > 0.62 && t < 0.66 ? 'blink' : 'perched', turn: t < 1 ? swing(t * 4.2) : 0 }), 80), { ms: 900, pose: 'perched', turn: 0 }],
    draw: (g, m, art) => {
      const [x, y] = pigeon(g, art[m.pose]);
      apart(g, x, y, m.turn, 0.78, key);
    },
  },
  rooster: {
    view: { x: 37, y: 80.5, size: 83 }, rounds: 2,
    moments: [{ ms: 1600, call: 0 }, ...run(300, (t) => ({ call: t * (2 - t) })), { ms: 900, call: 1 }, ...run(300, (t) => ({ call: 1 - t * t })), { ms: 2200, call: 0 }],
    draw: (g, m) => crowing(g, m.call),
  },
  tea: {
    view: { x: 30, y: 78, size: 86 }, rounds: 3,
    moments: run(3900, (t) => ({ t: t % 1 }), 100),
    draw: (g, m, art) => {
      soft(g, 73, 159.4, 27, 3.4, EARTH, 0.4, 1.4);
      g.drawImage(art.cay, 40.2, 102.9, 63.6, 63.6);
      steam(g, 72, 117, m.t, STEAM);
    },
  },
  hen: {
    view: { x: 37, y: 91.5, size: 71 }, rounds: 2,
    moments: [{ ms: 1500, a: 0, b: 0 }, ...run(300, (t) => ({ a: t, b: 0 })), ...run(300, (t) => ({ a: t, b: 0 })), { ms: 500, a: 0, b: 0 }, ...run(300, (t) => ({ a: 0, b: t })), { ms: 1900, a: 0, b: 0 }],
    draw: (g, m) => family(g, [Math.sin(m.a * Math.PI), Math.sin(m.b * Math.PI)]),
  },
};

/** Makes every pixel wholly there or wholly clear: a shadow's and the steam's by a fine even grain, a drawing's edge and its glass without. */
function grained(g) {
  const { width, height } = g.canvas;
  const picture = g.getImageData(0, 0, width, height);
  for (let i = 0; i < width * height; i++) {
    const [x, y] = [i % width, Math.floor(i / width)];
    const grain = (52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1)) % 1;
    const there = picture.data[i * 4 + 3] / 255;
    picture.data[i * 4 + 3] = there >= 0.5 || there > 0.14 + grain * 0.86 ? 255 : 0;
  }
  g.putImageData(picture, 0, 0);
}

/** Paints a thing `width` pixels square and answers with its moments as image addresses, and itself at rest, soft edges and all. */
export function paintThing(name, width, art) {
  const { view: { x, y, size }, moments, draw } = MAIL_THINGS[name];
  const view = { x, y, w: size, h: size };
  env.scale = width / size;
  const paint = (m) => {
    const g = sheet(view, width);
    draw(g, m, art);
    return g;
  };
  const still = paint(moments[0]).canvas.toDataURL('image/png');
  return { still, moments: moments.map((m) => {
    const g = paint(m);
    grained(g);
    return { ms: m.ms, url: g.canvas.toDataURL('image/png') };
  }) };
}
