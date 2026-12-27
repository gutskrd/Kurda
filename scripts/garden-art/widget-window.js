// The scenes of the home-screen widget "Hevalo's window" (mobile/targets/letter-widget/WindowWidget.swift): the window of the
// letters screen as a square, at the hour it is, with whoever is up at that hour on its sill; and the wood its words stand on.
import { hen, chick, rooster } from './animals.js';
import { paintView, washed, wood } from './letter-view.js';
import { SILL, looksIn, pigeon, stand, steam, tea } from './mail-window.js';
import { env, rng, soft } from './painter.js';

/** Whoever is there stands right of the middle, clear of the streak's sign at the top left. */
const VIEW = { x: 10, y: 45, w: 125, h: 125 };
/** At night it moves over to the village and its lights. */
const NIGHT = { x: 46, y: 45, w: 125, h: 125 };

/** By name: the hour, the part of the view, and what `lay` paints on it. */
export const WIDGET_SCENES = {
  rooster: { hour: 'dawn', view: VIEW, lay: (g) => stand(g, rooster, 82, 4.7, 19) },
  hen: {
    hour: 'dawn', view: VIEW,
    lay: (g) => {
      stand(g, (o) => ['legs', 'body'].forEach((part) => hen(o, part)), 82, 5.2, 22);
      for (const [x, k, flip, seed] of [[53, 4.8, true, 3], [109, 4.4, false, 4]]) {
        soft(g, x, SILL, 6, 1.2, '#2b1a10', 0.42, 0.9);
        chick(g, x, SILL, k, flip, rng(seed));
      }
    },
  },
  apple: { hour: 'day', view: VIEW, lay: (g, art) => looksIn(g, art.caught, 90, 66) },
  pleased: { hour: 'day', view: VIEW, lay: (g, art) => looksIn(g, art.pleased, 90, 66) },
  tea: {
    hour: 'dusk', view: VIEW,
    lay: (g, art) => {
      g.translate(8, 0);
      tea(g, art.cay);
      steam(g, 72, 117, 0);
    },
  },
  pigeon: { hour: 'dusk', view: VIEW, lay: (g, art) => pigeon(g, art.turn, 80) },
  awake: { hour: 'night', view: NIGHT, lay: (g, art) => washed(g, ['#1d2a4a', 0.3], (o) => pigeon(o, art.front, 100)) },
  asleep: { hour: 'night', view: NIGHT, lay: (g, art) => washed(g, ['#1d2a4a', 0.3], (o) => pigeon(o, art.sleep, 100)) },
};

const sheet = (view, width, height = Math.round((view.h * width) / view.w)) => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [width, height];
  const g = c.getContext('2d', { willReadFrequently: true });
  g.scale(width / view.w, width / view.w);
  g.translate(-view.x, -view.y);
  env.scale = width / view.w;
  return g;
};

export function paintScene(name, width, art) {
  const { hour, view, lay } = WIDGET_SCENES[name];
  const g = sheet(view, width);
  paintView(g, 'scene', hour);
  lay(g, art);
  return g.canvas.toDataURL('image/png');
}

/** The dark boards the words stand on, upright like an open shutter's. */
export function paintBoards(width) {
  const view = { x: 0, y: 0, w: 120, h: 120 };
  const g = sheet(view, width);
  const plank = view.w / 4;
  for (let i = 0; i < 4; i++) {
    const x = i * plank;
    const board = new Path2D();
    board.rect(x, 0, plank, 120);
    wood(g, board, [x, 0, x + plank, 120], 31 + i, { base: ['#5f3a24', '#573420', '#613b26', '#5a3621'][i], light: '#6f4429', shade: '#432818', upright: true });
    g.fillStyle = 'rgba(30, 16, 9, 0.6)';
    g.fillRect(x + plank - 0.5, 0, 0.5, 120);
  }
  return g.canvas.toDataURL('image/png');
}
