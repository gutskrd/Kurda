// The pictures that go with a push (PUSH_PICTURES in api/src/push/pictures.ts): the window of the letters screen, with
// whatever the push is about standing on its sill or going on outside it. The emails and the widget borrow what stands there.
import { chick, hen, rooster } from './animals.js';
import { geranium, paintView } from './letter-view.js';
import { env, rng, soft } from './painter.js';

export const SILL = 158;
/** The window without most of its sky, and the village alone, in the view's units; both have the same shape. */
const WINDOW = { x: 0, y: 40, w: 180, h: 130 };
const VILLAGE = { x: 98, y: 52, w: 81, h: 58.5 };

export const flat = (pts) => {
  const p = new Path2D();
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
};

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
const GLASS = { from: 62, foot: 99.6, sides: [[21, 62], [22.2, 66], [23.2, 71], [23.4, 81.6], [22.9, 85.8], [21.2, 90.2], [18.4, 94.6], [15.6, 97.8], [14.2, 99.6]] };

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
export function steam(g, x, y, t, ink = '255, 246, 232') {
  g.save();
  g.filter = `blur(${0.7 * g.getTransform().a}px)`;
  for (const [dx, tall, turn, lean] of [[-5, 26, 0, -1.5], [0.6, 36, 2.3, 1.5], [5.6, 23, 4.4, 2.5]]) {
    const edge = (k, side) => {
      const wave = Math.sin(turn + k * 5.6 - t * Math.PI * 2) + 0.4 * Math.sin(turn * 2 + k * 9.4 - t * Math.PI * 4);
      return [x + dx + lean * k + wave * (0.5 + 2.6 * k) + side * (0.5 + 1.5 * k) * (1.15 - k), y - k * tall];
    };
    const at = Array.from({ length: 25 }, (_, i) => i / 24);
    const fade = g.createLinearGradient(0, y, 0, y - tall);
    for (const [k, alpha] of [[0, 0], [0.16, 0.5], [0.45, 0.62], [0.75, 0.3], [1, 0]]) fade.addColorStop(k, `rgba(${ink}, ${alpha})`);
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

/** The hen between two of her chicks; `hop` gives how high each is off the ground, 0 to 1. */
export function family(g, hop = [0, 0]) {
  stand(g, (o) => ['legs', 'body'].forEach((part) => hen(o, part)), 74, 5.2, 22);
  [[45, 4.8, true, 3], [99, 4.4, false, 4]].forEach(([x, k, flip, seed], i) => {
    const up = hop[i];
    soft(g, x, SILL, 6 - up * 1.5, 1.2, '#2b1a10', 0.42 - up * 0.2, 0.9);
    chick(g, x, SILL - up * 5, k, flip, rng(seed));
  });
}

/** Every picture: the hour outside, the part of the view it shows, and what `lay` paints on the scene. */
export const PUSH_PICTURES = {
  'pigeon-letter': { hour: 'day', view: WINDOW, lay: (g, art) => pigeon(g, art['perched-letter']) },
  tea: {
    hour: 'dusk', view: WINDOW,
    lay: (g, art) => {
      tea(g, art.cay);
      steam(g, 72, 117, 0);
    },
  },
  hen: { hour: 'dawn', view: WINDOW, lay: (g) => family(g) },
  rooster: { hour: 'dawn', view: WINDOW, lay: (g) => stand(g, rooster, 68, 5, 20) },
  // looking in over the sill, caught with the apple he was to look after
  apple: {
    hour: 'day', view: WINDOW,
    lay: (g, art) => {
      looksIn(g, art.caught, 76);
      geranium(g, 153, SILL);
    },
  },
  village: { hour: 'night', view: VILLAGE, lamp: 3 },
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

/** An empty sheet `width` pixels wide whose units are the view's. */
export const sheet = (view, width) => {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = Math.round((view.h * width) / view.w);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.scale(width / view.w, width / view.w);
  g.translate(-view.x, -view.y);
  return g;
};

/** Paints a picture, or one `part` of its view, `width` pixels wide; `art` holds the drawings it borrows. */
export function paintPush(name, width, art, part) {
  const { hour, view: whole, lay, lamp } = PUSH_PICTURES[name];
  const view = part ?? whole;
  env.scale = width / view.w;
  const g = sheet(view, width);
  paintView(g, 'scene', hour, lamp === undefined ? undefined : { [lamp]: 1 });
  lay?.(g, art);
  return g.canvas.toDataURL('image/png');
}
