// The pigeon that brings a postcard to the garden (postcards.js paints the cards): a rock dove as it stands on the grass
// with the card in its bill, and as it flies off once the card is opened, wings up and wings down. Painted like the
// garden's other birds, looking left.
import { rng } from './painter.js';
import { blush, eye, form, line, outline, taper } from './visitors.js';

const P = (d) => new Path2D(d);

function toes(g, x, y, far) {
  const [skin, dark] = far ? ['#a8564a', '#7a3a34'] : ['#cf6f5f', '#8f443b'];
  taper(g, [[x, y], [x - 0.05, y + 0.5], [x, y + 1.0], [x - 0.1, y + 1.5]], [0.42, 0.3, 0.32], skin);
  for (const [dx, dy] of [[-1.05, 0.22], [-0.75, 0.48], [-0.2, 0.55], [0.6, 0.2]]) taper(g, [[x - 0.1, y + 1.45], [x - 0.1 + dx * 0.4, y + 1.5 + dy * 0.4], [x - 0.1 + dx * 0.8, y + 1.5 + dy * 0.9], [x - 0.1 + dx, y + 1.5 + dy]], [0.28, 0.2, 0.08], dx < 0 ? skin : dark);
}

/** The card it carries: mountains and a stamp, held by its upper edge. */
function card(g) {
  g.save();
  g.translate(-5.15, -7.2);
  g.rotate(0.13);
  form(g, P('M -3.1 0 L 2.7 0 L 2.7 4.1 L -3.1 4.1 Z'), [-3.1, 0, 2.7, 4.1], { base: '#fbf5e4', light: '#ffffff', lightAt: [0.3, 0.2], shade: '#c9bb9a', shadeFrom: [0.5, 0.3], shadeTo: [1, 1.1], edge: '#a8997a', edgeWidth: 0.14 });
  form(g, P('M -2.7 0.4 L 2.3 0.4 L 2.3 3.7 L -2.7 3.7 Z'), [-2.7, 0.4, 2.3, 3.7], { base: '#7db9dd', light: '#d3eaf2', lightAt: [0.4, 0.9] });
  g.save();
  g.clip(P('M -2.7 0.4 L 2.3 0.4 L 2.3 3.7 L -2.7 3.7 Z'));
  form(g, P('M -2.9 3.1 L -1.7 1.5 L -0.9 2.3 L 0.4 0.95 L 1.5 2.2 L 2.6 1.6 L 2.6 3.2 Z'), [-2.9, 0.9, 2.6, 3.2], { base: '#8aa9bd', light: '#ffffff', lightAt: [0.5, 0.1], shade: '#5e8199' });
  form(g, P('M -2.9 2.9 C -1.4 2.5 0.4 3.1 2.6 2.6 L 2.6 4 L -2.9 4 Z'), [-2.9, 2.5, 2.6, 4], { base: '#7fb24f', light: '#c0dc84', shade: '#4f8a3a' });
  for (const [x, y] of [[-1.9, 3.2], [-0.8, 3.35], [0.9, 3.25], [1.7, 3.4]]) blush(g, x, y, 0.17, 0.17, '#dc3b2a', 1, 0.05);
  g.restore();
  g.restore();
}

const GREY = { base: '#8d9cb0', light: '#d7dfe8', lightAt: [0.25, 0.25], shade: '#4f5d73', shadeFrom: [0.4, 0.3], shadeTo: [0.75, 1.1] };

/** The tail, with the dark band at its end. */
function tail(g) {
  form(g, P('M 2.6 -4.4 L 7.7 -2.2 C 8.1 -1.9 7.9 -1.2 7.4 -1.2 L 2.0 -2.2 Z'), [2, -4.4, 8, -1.2], { base: '#7d8ca1', light: '#b6c2d0', lightAt: [0.3, 0.2], shade: '#48566b' });
  form(g, P('M 6.3 -2.8 L 7.7 -2.2 C 8.1 -1.9 7.9 -1.2 7.4 -1.2 L 6.0 -1.45 Z'), [6, -2.8, 8, -1.2], { base: '#39445a', shade: '#222a3a' });
}

/** The body and neck without wing, legs or bill. */
function body(g) {
  const r = rng(177);
  const bird = outline([[-3.0, -8.7], [-2.5, -9.7], [-1.5, -10.15], [-0.5, -9.8], [0.1, -8.9], [0.3, -7.8], [1.4, -6.6], [3.1, -5.2], [4.3, -3.7], [3.9, -2.5], [2.3, -1.6], [0.2, -1.2], [-1.8, -1.6], [-3.1, -2.8], [-3.6, -4.6], [-3.2, -6.3], [-2.8, -7.5]]);
  form(g, bird.path, [-3.6, -10.2, 4.3, -1.2], GREY);
  g.save();
  g.clip(bird.path);
  // the head's deeper blue grey, and the neck shining green with a breath of rose under it
  blush(g, -1.4, -9.2, 1.9, 1.35, '#6d7f98', 0.8, 0.35);
  blush(g, -1.6, -7.1, 2.0, 1.05, '#3f8f78', 0.85, 0.45);
  blush(g, -2.2, -5.9, 1.9, 0.75, '#a0708a', 0.7, 0.5);
  blush(g, -2.4, -7.5, 0.7, 0.5, '#a9dcc4', 0.6, 0.3);
  for (let i = 0; i < 60; i++) {
    const [x, y] = [-3.2 + r() * 3.4, -7.9 + r() * 2.4];
    line(g, [[x - 0.16, y - 0.06], [x, y + 0.1], [x + 0.16, y - 0.04]], 0.07, r() < 0.5 ? '#c3e8d2' : '#2f5f5a', 0.4);
  }
  for (let i = 0; i < 70; i++) {
    const [x, y] = [-3.2 + r() * 4, -4.9 + r() * 3.4];
    line(g, [[x - 0.2, y - 0.05], [x, y + 0.1], [x + 0.2, y - 0.03]], 0.07, r() < 0.6 ? '#eef2f6' : '#5a697e', 0.4);
  }
  g.restore();
}

/** The bill with the pale cere above it, and the eye. */
function face(g) {
  form(g, P('M -2.7 -8.6 C -3.3 -8.7 -3.9 -8.3 -4.5 -7.4 C -4.6 -7.0 -4.4 -6.8 -4.1 -6.9 C -3.7 -7.3 -3.2 -7.5 -2.6 -7.6 Z'), [-4.6, -8.7, -2.6, -6.8], { base: '#4b505c', light: '#8f95a3', lightAt: [0.4, 0.15], shade: '#252933' });
  form(g, P('M -2.75 -8.75 C -3.15 -9.0 -3.6 -8.7 -3.6 -8.35 C -3.3 -8.25 -3.0 -8.2 -2.7 -8.3 Z'), [-3.6, -9, -2.7, -8.2], { base: '#efe9e2', light: '#ffffff', shade: '#b9afa8' });
  eye(g, -1.95, -8.85, 0.36, { iris: '#d9722c' });
}

/** Standing on the grass, the card held by its edge. */
export function pigeon(g) {
  tail(g);
  toes(g, 1.35, -1.75, true);
  body(g);
  toes(g, -0.35, -1.4, false);
  // the folded wing with its two dark bars
  const wing = P('M -1.5 -5.6 C -0.2 -6.6 1.7 -6.1 3.2 -4.9 C 4.6 -3.9 5.6 -2.9 6.4 -1.9 C 4.8 -1.7 3.0 -1.9 1.4 -2.3 C -0.4 -2.7 -1.8 -3.7 -1.5 -5.6 Z');
  form(g, wing, [-1.6, -6.4, 6.4, -1.8], { base: '#a3b0c1', light: '#e6ecf2', lightAt: [0.2, 0.2], shade: '#5b6a80', shadeFrom: [0.35, 0.3], shadeTo: [0.85, 1], edge: '#5b6a80', edgeWidth: 0.2 });
  g.save();
  g.clip(wing);
  for (const [x, w] of [[1.7, 0.62], [3.25, 0.55]]) taper(g, [[x + 0.55, -6.2], [x + 0.35, -4.9], [x, -3.4], [x - 0.75, -1.9]], [w, w, w * 0.8], '#39445a', 0.95);
  taper(g, [[3.6, -4.2], [4.5, -3.5], [5.4, -2.7], [6.5, -1.8]], [0.3, 1.0, 0.7], '#46536a', 0.9);
  for (let i = 0; i < 5; i++) line(g, [[-0.9 + i * 0.28, -4.9 + i * 0.5], [0.2 + i * 0.3, -4.5 + i * 0.44], [1.1 + i * 0.3, -4.2 + i * 0.4]], 0.07, '#6c7b91', 0.55);
  g.restore();
  card(g);
  face(g);
}

/** A spread wing from the shoulder, its flight feathers fanned out behind it: raised over the back, or beaten down. */
function wing(g, up, far) {
  const [path, box] = up
    ? [P('M -1.6 -5.6 C -1.7 -8.6 0.2 -12.2 3.2 -14.6 C 4.0 -14.9 4.3 -14.4 4.1 -13.8 C 4.9 -13.6 5.1 -13.0 4.8 -12.5 C 5.5 -12.1 5.6 -11.4 5.1 -11.0 C 5.7 -10.4 5.6 -9.7 5.0 -9.4 C 5.3 -8.6 4.9 -7.9 4.2 -7.8 C 4.1 -6.8 3.4 -5.8 2.4 -5.2 C 1.0 -4.5 -1.0 -4.6 -1.6 -5.6 Z'), [-1.7, -14.9, 5.7, -4.5]]
    : [P('M -1.6 -5.8 C -0.4 -6.6 1.6 -6.2 2.8 -5.2 C 4.2 -3.9 5.0 -2.4 5.2 -1.0 C 5.6 -0.4 5.4 0.2 4.8 0.2 C 5.0 0.9 4.6 1.4 4.0 1.2 C 4.0 1.9 3.5 2.3 2.9 2.0 C 2.7 2.6 2.1 2.8 1.6 2.4 C 0.2 0.6 -1.6 -2.6 -1.6 -5.8 Z'), [-1.6, -6.6, 5.6, 2.8]];
  g.save();
  if (far) g.translate(-1.5, 0.3);
  form(g, path, box, far ? { base: '#76859b', light: '#a3b0c1', lightAt: [0.3, 0.3], shade: '#4a586d' } : { base: '#a3b0c1', light: '#e6ecf2', lightAt: up ? [0.15, 0.85] : [0.2, 0.15], shade: '#5b6a80', shadeFrom: up ? [0.4, 0.7] : [0.3, 0.3], shadeTo: up ? [0.9, 0.0] : [0.8, 1], edge: '#5b6a80', edgeWidth: 0.2 });
  g.clip(path);
  // the dark tips, the two bars across the feathers, and the feathers' own edges
  if (up) {
    blush(g, 4.0, -13.4, 1.9, 1.7, '#39445a', 0.9, 0.4);
    for (const [x, w] of [[0.6, 0.55], [2.0, 0.5]]) taper(g, [[x - 0.7, -4.6], [x + 0.2, -6.2], [x + 1.4, -7.6], [x + 2.8, -8.8]], [w, w, w * 0.8], '#39445a', 0.95);
    for (let i = 0; i < 6; i++) line(g, [[0.2 + i * 0.25, -7.2 - i * 0.9], [2.2 + i * 0.22, -8.4 - i * 0.85], [4.6, -8.3 - i * 1.05]], 0.08, '#5b6a80', 0.5);
  } else {
    blush(g, 3.4, 1.5, 2.2, 1.3, '#39445a', 0.9, 0.4);
    for (const [y, w] of [[-3.6, 0.55], [-2.2, 0.5]]) taper(g, [[-1.0, y + 1.5], [0.6, y + 0.9], [2.4, y - 0.1], [4.6, y - 1.6]], [w, w, w * 0.8], '#39445a', 0.95);
    for (let i = 0; i < 6; i++) line(g, [[0.2 + i * 0.5, -3.4 + i * 0.1], [1.0 + i * 0.55, -1.4], [1.7 + i * 0.62, 1.8 - i * 0.35]], 0.08, '#5b6a80', 0.5);
  }
  g.restore();
}

/** In flight, the card delivered: the body level, the legs drawn up. */
const flying = (up) => (g) => {
  g.save();
  g.translate(-0.4, -5.2);
  g.rotate(-0.28);
  g.translate(0.4, 5.2);
  wing(g, up, true);
  tail(g);
  body(g);
  face(g);
  wing(g, up, false);
  g.restore();
};

/** As large as it stands beside the stall, a little larger than life like the garden's other small animals. */
const SCALE = 1.85;
const scaled = (draw, flat = false) =>
  Object.assign(
    (g) => {
      g.save();
      g.scale(SCALE, SCALE);
      draw(g);
      g.restore();
    },
    { flat },
  );

export const MAIL_PICTURES = { 'mail-pigeon': scaled(pigeon), 'critter-pigeon-up': scaled(flying(true), true), 'critter-pigeon-down': scaled(flying(false), true) };
/** The same unscaled, to look at one large. */
export const MAIL_DRAWN = { pigeon, up: flying(true), down: flying(false) };
