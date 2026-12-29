// The three putting their heads in, as Hevalo does in the logo: on a torn piece of card, and by themselves for a page's edge.
import { Picture, N, U, drawn, hex, mask, paperLight, scrap, shape, torn } from './kit.js';
import { cutOut, edging } from './flora.js';
import { DAYS } from './days.js';

/** How far he leans, and his picture's own middle of the head and its radius, as scripts/generate-brand-marks.mjs has them. */
const LEAN = (-32 * Math.PI) / 180;
const HEAD = { x: 369, y: 289, r: 385 };

let portrait;
const cast = {};
/** Loads their pictures; the script serves them. Call it once before drawing them. */
export async function loadCast() {
  const load = async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  };
  portrait = await load('/brand/hevalo.png');
  await Promise.all(['hamo', 'xezo', ...Object.keys(DAYS)].map(async (who) => (cast[who] = await load(`/cast/${who}.svg`))));
}

/** The upper half of Hamo and of Xezo in their own drawings: how wide it is, and the middle of the face. */
const FACES = { hamo: { w: 278, x: 156, y: 78 }, xezo: { w: 236, x: 121, y: 72 } };
/** Draws Hamo or Xezo with the middle of the face at x, y, `s` units to one of their own, leaning by `turn`. */
function putting(g, who, x, y, s, turn) {
  const { w, x: fx, y: fy } = FACES[who];
  g.save();
  g.imageSmoothingQuality = 'high';
  g.translate(x, y);
  g.rotate((turn * Math.PI) / 180);
  g.scale(s, s);
  g.drawImage(cast[who], -fx, -fy, w, (w * cast[who].naturalHeight) / cast[who].naturalWidth);
  g.restore();
}

/** Draws him with his head's circle at x, y and `r` units wide, his neck running on past the end of his picture. */
function leaning(g, x, y, r) {
  const { width: w, height: h } = portrait;
  g.save();
  g.imageSmoothingQuality = 'high';
  g.translate(x, y);
  g.rotate(LEAN);
  g.scale(r / HEAD.r, r / HEAD.r);
  g.translate(-HEAD.x, -HEAD.y);
  // The neck widens a little with every row, as it does in the picture.
  for (let i = 0; i < 300; i += 2) g.drawImage(portrait, 0, h - 3, w, 1, -i * 0.21 * (w / 409), h - 3 + i, w + i * 0.42 * (w / 409), 3);
  g.drawImage(portrait, 0, 0);
  g.restore();
}

/** What is drawn, on a torn piece of card: nobody reaches past its edge. */
function onCard(points, seed, colour, draw) {
  const tear = torn(mask(shape(points)), { seed, rough: 1, rim: [0.7, 2.6] });
  const light = paperLight({ seed: seed + 110, tooth: 0.7, hills: 0.5, fibres: 0.15 });
  const pic = scrap(new Picture(), tear, hex(colour), light);
  return pic.paste(drawn(draw), { cover: (s, i) => s * tear.face[i], colour: (c, x, y, i) => c.map((v) => v * (1 + (light[i] - 1) * 0.55)) }).shade();
}

const SQUARE = [[8, 10], [30, 7], [52, 9], [74, 6], [92, 9], [94, 30], [91, 52], [94, 74], [91, 92], [70, 94], [48, 91], [26, 94], [8, 91], [6, 70], [9, 48], [6, 28]];
const WIDE = [[4, 16], [28, 13], [52, 15], [76, 12], [96, 15], [97, 38], [95, 60], [97, 86], [72, 88], [48, 86], [24, 88], [4, 85], [3, 60], [5, 38]];

/** Somebody cut out with a white edge, and cut straight where `out` says the page begins. */
function cutAt(draw, out) {
  const pic = new Picture();
  pic.paste(drawn(draw), { cover: (s, i, x, y) => (out(x, y) ? 0 : s) });
  const edge = edging(pic.a, 1.7, N, N);
  const cut = new Picture();
  cut.lay((i, x, y) => (out(x, y) ? 0 : edge[i]), hex('#fffdf8'));
  cut.lay(pic.a, (x, y, i) => [pic.rgb[i * 3], pic.rgb[i * 3 + 1], pic.rgb[i * 3 + 2]]);
  cut.shade({ dark: 0.26 });
  for (let i = 0; i < cut.a.length; i++) if (out((i % N) / U, Math.floor(i / N) / U)) cut.a[i] = 0;
  return cut;
}

/** The logo on a torn piece of green card. */
const logo = () => onCard(SQUARE, 101, '#7cc46b', (g) => leaning(g, 52, 52.5, 39.5));
/** The logo of one of its days, on card of that day's colour: his picture is one and a half times the logo's square. */
const day = (mood, seed, [x, y, side] = [8.8, 10, 82.1]) => () =>
  onCard(SQUARE, seed, DAYS[mood], (g) => {
    g.imageSmoothingQuality = 'high';
    g.drawImage(cast[mood], x - side / 4, y - side / 4, side * 1.5, side * 1.5);
  });
/** Hamo from the left. */
const hamo = () => onCard(SQUARE, 121, '#8fb6bf', (g) => putting(g, 'hamo', 43, 47, 0.45, 40));
/** Xezo from below. */
const xezo = () => onCard(SQUARE, 141, '#e6b59c', (g) => putting(g, 'xezo', 50, 65, 0.53, 7));
/** Hamo from the left, Xezo in the middle and Hevalo from the right. */
const together = (g) => {
  putting(g, 'hamo', 22, 41, 0.33, 36);
  leaning(g, 73.5, 44, 24.5);
  putting(g, 'xezo', 48.5, 70, 0.325, 4);
};
const three = () => onCard(WIDE, 161, '#7cc46b', together);

/** The three by themselves. Their heads are half as big as on their own stickers, so the white edge is half as wide too. */
function threeCut() {
  const frame = mask((g) => {
    g.beginPath();
    g.roundRect(8, 4, 88, 84, 5);
    g.fill();
  });
  const pic = new Picture();
  pic.paste(drawn(together), { cover: (s, i) => s * frame[i] });
  return cutOut(pic, 0.85, { close: 0.9 });
}

/** The picture over the first lesson on Home, nine wide and five high: the three before the shop's red kilim. */
export async function greeting() {
  const [w, h] = [1080, 600];
  const sheet = (draw) => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [w, h];
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    draw(g);
    return canvas;
  };
  const rug = new Image();
  rug.src = '/shop/made-21-kilima-sor.webp';
  await rug.decode();
  const people = sheet((g) => {
    g.scale(w / 100, w / 100);
    putting(g, 'hamo', 18.5, 28, 0.262, 32);
    leaning(g, 79.5, 28.5, 18.6);
    putting(g, 'xezo', 49, 39.5, 0.262, 4);
  });
  return sheet((g) => {
    // The floor round the rug stays outside, and the window's light falls behind his dark antlers.
    const s = (w / rug.naturalWidth) * 1.09;
    g.save();
    g.translate(w / 2, h / 2);
    g.scale(-s, s);
    g.filter = 'brightness(1.22)';
    g.drawImage(rug, -rug.naturalWidth / 2, -rug.naturalHeight / 2);
    g.restore();
    g.shadowColor = 'rgba(30, 12, 8, 0.55)';
    g.shadowBlur = 22;
    g.shadowOffsetY = 6;
    g.drawImage(people, 0, 0);
  });
}

/** Each cut straight on the side they come from, to look over the edge of a page or a picture. */
const peek = () => cutAt((g) => leaning(g, 46.5, 50, 44), (x, y) => x >= 97 || y >= 97);
const peekHamo = () => cutAt((g) => putting(g, 'hamo', 49, 46, 0.5, 36), (x, y) => x < 3 || y >= 97);
const peekXezo = () => cutAt((g) => putting(g, 'xezo', 50, 60, 0.6, 6), (x, y) => x < 3 || x >= 97 || y >= 92);

export const HEVALO = {
  logo, hamo, xezo, three, threeCut, peek, peekHamo, peekXezo,
  logoNewroz: day('newroz', 211, [10, 7, 80]), logoYelda: day('yelda', 221), logoZiman: day('ziman', 231), logoAla: day('ala', 241),
  logoBehar: day('behar', 251), logoBerf: day('berf', 261), logoXew: day('xew', 271), logoSev: day('sev', 281),
};
