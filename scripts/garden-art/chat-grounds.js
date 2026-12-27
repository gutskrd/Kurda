// The postcards a chat can have behind it (shared/src/chat-backgrounds.ts), made tall: the place at the
// foot of the screen and its sky going on over it. The messages lie on the sky, which is calm.
import { POSTCARDS } from './postcards.js';
import { dab, px, stars } from './postcard-kit.js';
import { rng, soft } from './painter.js';

/** A phone's shape, a little taller than the tallest, so that nothing is ever stretched. */
export const TALL = { w: 120, h: 260, scale: 7 };
const { w: W, h: H } = TALL;

/** The colour a canvas has along a line across it. */
function colourAt(g, y) {
  const at = Math.round(y * px(g));
  const { data } = g.getImageData(0, at, g.canvas.width, 2);
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += data[i + c];
  return `rgb(${sum.map((v) => Math.round(v / (data.length / 4))).join(' ')})`;
}

/** A postcard at the foot, `k` as large and from `x` of its width on. Its sky goes on from its own colour to `sky` at the top. */
const place = (card, { k, x, sky, night = 0, snow = 0 }) => (g) => {
  const y = H - 120 * k;
  g.save();
  g.translate(-x * k, y);
  g.scale(k, k);
  POSTCARDS[card](g);
  g.restore();
  const seam = colourAt(g, y + 1.5);
  // Laid a little over the postcard's edge and let go, so that no line shows where the two meet.
  const grad = g.createLinearGradient(0, 0, 0, y + 8);
  const met = y / (y + 8);
  grad.addColorStop(0, sky);
  grad.addColorStop(met, seam);
  grad.addColorStop(1, seam.replace(')', ' / 0)'));
  g.fillStyle = grad;
  g.fillRect(0, 0, W, y + 8);
  // The broad brushmarks of the postcard's sky, carried up over the seam.
  const r = rng(k * 100 + x);
  g.save();
  g.filter = `blur(${2.6 * px(g)}px)`;
  for (let i = 0; i < 34; i++) dab(g, r() * W, r() * (y + 6), 30 + r() * 40, 2.4 + r() * 5, (r() - 0.5) * 0.12, r() < 0.7 ? '#ffffff' : '#1c3a5c', night ? 0.035 : 0.045);
  g.restore();
  if (night) stars(g, 77, night, y * 1.15);
  for (let i = 0; i < snow; i++) {
    const size = 0.3 + r() ** 2 * 0.7;
    soft(g, r() * W, r() * (y + 20), size, size, '#ffffff', 0.5 + r() * 0.4, 0.12);
  }
};

/** How many times as large: whole pixels for the painters, at the scale of `TALL`. */
const LARGE = 9 / 7;
const CLOSE = 8 / 7;

export const CHAT_GROUNDS = {
  'card-merga-nergizan': place('narcissus', { k: LARGE, x: 28, sky: '#4288bd' }),
  'card-peze-zozanan': place('pastures', { k: LARGE, x: 2, sky: '#2f78b2' }),
  'card-hewraman': place('village', { k: LARGE, x: 66, sky: '#0a1c33', night: 90, snow: 110 }),
  'card-newroza-akre': place('newroz', { k: LARGE, x: 58, sky: '#08172b', night: 130 }),
  'card-keleha-hewlere': place('citadel', { k: CLOSE, x: 41, sky: '#2b648f' }),
  'card-kone-res': place('tent', { k: CLOSE, x: 38, sky: '#2f78b2' }),
  'card-pira-delal': place('bridge', { k: CLOSE, x: 30, sky: '#2f78b2' }),
  'card-quling': place('cranes', { k: 1, x: 17, sky: '#4a7fa6' }),
  'card-seva-gusterkan': place('fireflies', { k: LARGE, x: 70, sky: '#071a30', night: 120 }),
  'card-zebesen-amede': place('melons', { k: LARGE, x: 60, sky: '#2f78b2' }),
  'card-zeytunen-efrine': place('olives', { k: LARGE, x: 84, sky: '#4a93c4' }),
  'card-baxe-hinaran': place('pomegranates', { k: CLOSE, x: 62, sky: '#3f8cc0' }),
};
