// What an empty page shows: one of the garden's animals has moved in and is up to something. Each scene is painted in
// parts over one frame, 160 by 120 units, with the animals' own brush (visitors.js), and shared/src/art/empty-scenes.ts
// says how the parts move. The first picture of every scene has to be funny standing still, for whoever asked for less motion.
import { noise2, rng, wobblyEllipse } from './painter.js';
import { blush, butterfly, cat, eye, form, hair, hedgehog, hoopoe, line, outline, rgba, stork, taper, tortoise } from './visitors.js';
import { chick, duck, frog, hare, hen, ladybird, woodpecker } from './animals.js';
import { poppy } from './flowers.js';

const P = (d) => new Path2D(d);

/** Paints `draw` standing at (x, y), `k` times its own size. */
const at = (g, x, y, k, draw) => {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  draw(g);
  g.restore();
};

/** Blades of grass at a foot, each bending its own way. */
function grass(g, x, y, n, tall, spread, seed) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) - 0.5 : 0;
    hair(g, x + t * spread, y + (r() - 0.5) * 0.8, -Math.PI / 2 + t * 1.1 + (r() - 0.5) * 0.3, tall * (0.65 + r() * 0.5), 1.5, r() < 0.5 ? '#6f9a40' : '#8ab650', (r() - 0.5) * 1.6);
  }
}

/** The ground a scene stands on: a low mound of meadow, washed out toward its edges. */
function ground(g, { x = 80, y = 105, rx = 64, ry = 7.5, seed = 5 } = {}) {
  const pts = wobblyEllipse(x, y, rx, ry, seed, 0.06, 90);
  const path = new Path2D();
  pts.forEach(([a, b], i) => (i ? path.lineTo(a, b) : path.moveTo(a, b)));
  path.closePath();
  form(g, path, [x - rx, y - ry, x + rx, y + ry], { base: '#a9c878', light: '#dbe9ad', lightAt: [0.35, 0.1], lightSize: 0.5, shade: '#6f9a55', shadeFrom: [0.5, 0.2], shadeTo: [0.55, 1.15], shadeAlpha: 0.8 });
  const r = rng(seed + 1);
  g.save();
  g.clip(path);
  for (let i = 0; i < 46; i++) blush(g, x - rx + r() * rx * 2, y - ry + r() * ry * 2, 3 + r() * 5, 0.5 + r() * 0.7, r() < 0.5 ? '#c5dd92' : '#83aa5c', 0.35, 0.7);
  g.restore();
}

/** An eyelid closed over an eye at (x, y): skin the colour of the face, and the line the lashes make. */
function lid(g, x, y, rx, ry, skin, lash, width, droop = 0.35) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = skin;
  g.fill();
  line(g, [[x - rx * 0.72, y + ry * 0.12], [x, y + ry * (0.12 + droop * 2)], [x + rx * 0.72, y + ry * 0.12]], width, lash);
}

// ─────────────────────────────────────────────────────────────── the duck that looks for you, under water

const POND = { x: 80, y: 92, rx: 68, ry: 17 };

/** The pond from above and in front, lighter where the sky lies on it, with stones and reeds on its bank. */
function pond(g) {
  const bank = wobblyEllipse(POND.x, POND.y + 1.5, POND.rx + 6, POND.ry + 5, 31, 0.05, 90);
  const edge = new Path2D();
  bank.forEach(([a, b], i) => (i ? edge.lineTo(a, b) : edge.moveTo(a, b)));
  edge.closePath();
  form(g, edge, [6, 70, 154, 116], { base: '#a3c472', light: '#d8e8a8', lightAt: [0.3, 0.1], shade: '#6c9752', shadeFrom: [0.5, 0.2], shadeTo: [0.55, 1.1], shadeAlpha: 0.85 });
  const shore = wobblyEllipse(POND.x, POND.y, POND.rx, POND.ry, 32, 0.045, 90);
  const water = new Path2D();
  shore.forEach(([a, b], i) => (i ? water.lineTo(a, b) : water.moveTo(a, b)));
  water.closePath();
  form(g, water, [12, 75, 148, 109], { base: '#79b8c9', light: '#c9e9ec', lightAt: [0.38, 0.15], lightSize: 0.42, shade: '#3f8399', shadeFrom: [0.5, 0.25], shadeTo: [0.55, 1.05], edge: '#3d7a86', edgeWidth: 2.2, edgeSoft: 0.8 });
  g.save();
  g.clip(water);
  const r = rng(33);
  for (let i = 0; i < 24; i++) {
    const [x, y, w] = [18 + r() * 124, 79 + r() * 27, 5 + r() * 11];
    taper(g, [[x - w, y], [x - w * 0.3, y - 0.6], [x + w * 0.3, y + 0.5], [x + w, y]], [0.1, 0.7 + r() * 0.5, 0.1], r() < 0.65 ? '#d6f0f0' : '#4d93a6', 0.42);
  }
  g.restore();
  grass(g, 17, 82, 8, 9, 9, 34);
  grass(g, 146, 99, 7, 7, 8, 35);
  grass(g, 40, 112, 6, 5, 8, 36);
  // two bulrushes on the far bank
  for (const [x, y, lean, tall] of [[131, 80, 5, 38], [139, 83, 9, 30], [125, 78, -2, 25]]) {
    line(g, [[x, y], [x + lean * 0.3, y - tall * 0.5], [x + lean, y - tall]], 1.1, '#7d9b48');
    form(g, P(`M ${x + lean - 1.7} ${y - tall + 2} C ${x + lean - 1.9} ${y - tall - 7} ${x + lean + 1.9} ${y - tall - 7} ${x + lean + 1.7} ${y - tall + 2} C ${x + lean + 1.4} ${y - tall + 3.6} ${x + lean - 1.4} ${y - tall + 3.6} ${x + lean - 1.7} ${y - tall + 2} Z`), [x + lean - 2, y - tall - 6, x + lean + 2, y - tall + 4], { base: '#8a5a36', light: '#c79264', lightAt: [0.3, 0.3], shade: '#573420' });
  }
  taper(g, [[135, 83], [139, 72], [145, 62], [153, 57]], [1.2, 2.6, 0.2], '#8fb055');
  taper(g, [[128, 80], [124, 70], [119, 62], [112, 59]], [1.2, 2.4, 0.2], '#7ba048');
  // a lily pad with its flower
  form(g, P('M 28 97 C 27 93.5 37 91.8 42.5 94 L 36 96.6 L 43.5 96.4 C 43.5 100.6 29.5 101.4 28 97 Z'), [27, 92, 44, 101], { base: '#7bab4c', light: '#c0de88', lightAt: [0.35, 0.2], shade: '#46753a' });
  for (const [a, k, c] of [[-2.5, 1, '#f4b9c6'], [-0.65, 1, '#f4b9c6'], [-2.05, 1.15, '#f9d2da'], [-1.1, 1.15, '#f9d2da'], [-1.57, 1.2, '#fdeaee']]) {
    g.save();
    g.translate(33.5, 95.4);
    g.rotate(a);
    form(g, P(`M 0 0 C ${2 * k} -1.7 ${4 * k} -1.3 ${5.2 * k} 0 C ${4 * k} 1.3 ${2 * k} 1.7 0 0 Z`), [0, -1.5, 5.4, 1.5], { base: c, light: '#ffffff', lightAt: [0.8, 0.4], shade: '#d98aa0', shadeFrom: [0.6, 0.5], shadeTo: [0, 0.5], shadeAlpha: 0.7 });
    g.restore();
  }
}

/** The pond's own water again, but only what lies in front of something round standing in it at (x, y). */
function before(g, x, y, rx, ry) {
  g.save();
  g.beginPath();
  g.moveTo(26, y);
  g.lineTo(x - rx, y);
  g.ellipse(x, y, rx, ry, 0, Math.PI, 0, true);
  g.lineTo(134, y);
  g.lineTo(134, 98);
  g.lineTo(26, 98);
  g.closePath();
  g.clip();
  pond(g);
  g.restore();
}

/** Half of the ring the water makes round whatever breaks it: the far half lies behind that thing, the near one before it. */
function ring(g, x, y, rx, ry, near) {
  g.save();
  g.lineCap = 'round';
  for (const [k, w, a, c] of [[1, 1.2, 0.9, '#eefafa'], [1.3, 0.8, 0.55, '#dff3f4']]) {
    g.beginPath();
    g.ellipse(x, y, rx * k, ry * k, 0, near ? 0.12 : 3.3, near ? 3.02 : 6.1);
    g.strokeStyle = rgba(c, a);
    g.lineWidth = w;
    g.stroke();
  }
  g.restore();
}

const DUCK = 7.4;
/** The drake upright: his keel lies under the water, which the scene's window hides. */
const swimming = (g, part) => at(g, 82, 107, DUCK, (h) => duck(h, part));
/** The drake with his head at the bottom of the pond: the same bird stood on his bill, so his tail points at the sky. */
const dabbling = (g, part) => {
  g.save();
  g.translate(86, 88);
  g.rotate((-97 * Math.PI) / 180);
  g.translate(-1.2 * DUCK, 3.6 * DUCK);
  g.scale(DUCK, DUCK);
  duck(g, part);
  g.restore();
};

/** One webbed foot in the air, paddling at nothing. */
function paddle(g, x, y, a, dark) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  const c = dark ? '#c06a26' : '#e08434';
  line(g, [[0, 0], [5.5, -0.8], [11, 0]], 2, c);
  form(g, P('M 10 -0.9 C 12.5 -4.6 16 -6 19 -5.6 L 17.8 -2 L 20.4 0.4 L 17.6 2.4 L 18.4 5.6 C 15.4 5.6 12 4 10 0.9 Z'), [10, -6, 20.4, 5.6], { base: c, light: '#ffc07a', lightAt: [0.4, 0.3], lightAlpha: dark ? 0.35 : 0.85, shade: '#a85818' });
  for (const [ex, ey] of [[18.4, -4.6], [19.6, 0.4], [17.8, 4.8]]) line(g, [[11, 0], [ex, ey]], 0.45, '#a85818', 0.6);
  g.restore();
}

/** A drop of water thrown up. */
const drop = (x, y, s) => (g) => {
  form(g, P(`M ${x} ${y - 3.2 * s} C ${x + 1.2 * s} ${y - 1.2 * s} ${x + 2 * s} ${y} ${x + 2 * s} ${y + 1 * s} C ${x + 2 * s} ${y + 3.4 * s} ${x - 2 * s} ${y + 3.4 * s} ${x - 2 * s} ${y + 1 * s} C ${x - 2 * s} ${y} ${x - 1.2 * s} ${y - 1.2 * s} ${x} ${y - 3.2 * s} Z`), [x - 2 * s, y - 3.2 * s, x + 2 * s, y + 3 * s], { base: '#9bd3de', light: '#f4fdfd', lightAt: [0.35, 0.5], shade: '#4f97ab' });
};

const duckScene = {
  pond,
  tailRipple: (g) => ring(g, 86, 89, 20, 5.6, false),
  farPaddle: (g) => paddle(g, 93, 66, -1.15, true),
  tail: (g) => dabbling(g, 'body'),
  paddle: (g) => paddle(g, 95, 73, -0.55, false),
  tailWater: (g) => before(g, 86, 88.5, 19, 5.4),
  tailRing: (g) => ring(g, 86, 89, 20, 5.6, true),
  duckRipple: (g) => ring(g, 85, 89, 38, 6.4, false),
  duck: (g) => {
    swimming(g, 'body');
    swimming(g, 'head');
  },
  duckLid: (g) => at(g, 82, 107, DUCK, (h) => lid(h, -2.95, -7.75, 0.26, 0.25, '#2c7f56', '#0f3324', 0.07)),
  duckWater: (g) => before(g, 85, 88.5, 37, 6.2),
  duckRing: (g) => ring(g, 85, 89, 38, 6.4, true),
  drop1: drop(58, 66, 1),
  drop2: drop(112, 62, 0.8),
  drop3: drop(120, 74, 0.6),
};

// ─────────────────────────────────────────────────────────────── the cat with a butterfly on its nose

const CAT = 8;
const [CX, CY] = [80, 106];
const onCat = (g, draw) => at(g, CX, CY, CAT, draw);

/** One of the garden's poppies on its thin stalk. */
function flower(g, x, y, s, lean, seed) {
  line(g, [[x, y], [x + lean * 1.4 * s, y - 6 * s], [x + lean * 0.6 * s, y - 12 * s]], 0.8 * s, '#6f9a40');
  poppy(g, x + lean * 0.6 * s, y - 12.6 * s, 4.6 * s, rng(seed));
}

/** The cat's two odd eyes looking in at its own nose, over the ones it has. */
function crossed(g) {
  const look = (x, y, light, mid, deep, inward) => {
    g.beginPath();
    g.ellipse(x, y, 0.62, 0.64, 0, 0, Math.PI * 2);
    g.fillStyle = '#5a4646';
    g.fill();
    g.save();
    g.beginPath();
    g.ellipse(x, y, 0.56, 0.58, 0, 0, Math.PI * 2);
    g.clip();
    const [ix, iy] = [x + inward * 0.24, y + 0.2];
    const grad = g.createRadialGradient(ix, iy + 0.08, 0.05, ix, iy, 0.72);
    grad.addColorStop(0, light);
    grad.addColorStop(0.5, mid);
    grad.addColorStop(1, deep);
    g.fillStyle = grad;
    g.fillRect(x - 0.7, y - 0.7, 1.4, 1.4);
    g.beginPath();
    g.ellipse(ix, iy, 0.23, 0.32, 0, 0, Math.PI * 2);
    g.fillStyle = '#120d0c';
    g.fill();
    blush(g, x, y - 0.6, 0.7, 0.28, '#2c2222', 0.4, 0.07);
    g.restore();
    blush(g, x - 0.16, y - 0.2, 0.15, 0.15, '#ffffff', 0.95, 0.012);
  };
  look(-1.25, -7.15, '#e2f4fd', '#72b2e2', '#2f6aa6', 1);
  look(0.85, -7.15, '#fdeba4', '#eab546', '#a86414', -1);
}

/** A breath out: three soft curls of air. */
function puff(g) {
  for (const [x, y, s] of [[36, 84, 1], [27, 77, 0.8], [29, 92, 0.7]]) {
    g.save();
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x + 9 * s, y + 0.5 * s);
    g.bezierCurveTo(x + 4 * s, y + 1.5 * s, x - 2 * s, y + 2 * s, x - 3 * s, y - 1 * s);
    g.bezierCurveTo(x - 3.4 * s, y - 3.6 * s, x + 0.6 * s, y - 3.8 * s, x + 0.4 * s, y - 1.2 * s);
    g.strokeStyle = '#a9c7cc';
    g.lineWidth = 1.4 * s;
    g.stroke();
    g.restore();
  }
}

const catScene = {
  ground: (g) => {
    ground(g);
    grass(g, 24, 105, 8, 9, 9, 41);
    grass(g, 137, 107, 7, 7, 8, 42);
    flower(g, 31, 104, 1, -1, 1);
    flower(g, 38, 106, 0.72, 1, 2);
    flower(g, 126, 103, 0.86, 1, 3);
  },
  body: (g) => onCat(g, (h) => cat(h, 'body')),
  head: (g) => onCat(g, (h) => cat(h, 'head')),
  eyes: (g) => onCat(g, (h) => cat(h, 'eyes')),
  crossed: (g) => onCat(g, crossed),
  lids: (g) => onCat(g, (h) => {
    for (const x of [-1.25, 0.85]) line(h, [[x - 0.52, -7.08], [x, -6.72], [x + 0.52, -7.08]], 0.13, '#6b5a5c');
  }),
  puff,
  wings: (g) => butterfly(g, 78.4, 55.5, 3.7, 0, 'monarch', [0.95, 0.95], 1),
};

// ─────────────────────────────────────────────────────────────── the tortoise in full flight, and its passenger

const SHELLED = 8.3;
const onTortoise = (g, part) => at(g, 84, 105, SHELLED, (h) => tortoise(h, part));

/** Its house from outside. */
const HOUSE = 'M 80.5 44 C 79.5 34.5 86 27.5 94 28.4 C 101.5 29.2 105.6 36.5 103.8 43.6 C 102.4 49.6 96.4 52.6 90.4 51.6 C 85 50.8 81 48.6 80.5 44 Z';

/** A snail holding on for dear life: leaning back, both eyes up, facing the way they are going. */
function snail(g, part) {
  if (part === 'scarf') {
    const ends = P('M 77.4 37.4 C 83 33.4 89 37.4 95.5 33.6 C 101 30.6 107 32 113.4 29.4 L 111.6 32.6 L 115 34 L 112 35.6 L 114.4 38.4 C 108.4 38 104 37.6 98.6 40 C 91.6 43 84.6 40.4 78.6 41.8 Z');
    form(g, ends, [77, 29, 115, 43], { base: '#2f8c86', light: '#8ed2c6', lightAt: [0.3, 0.15], lightSize: 0.6, shade: '#175550', shadeFrom: [0.4, 0.35], shadeTo: [0.6, 1.1] });
    g.save();
    g.clip(ends);
    for (const [a, b] of [[104, 105.6], [107.2, 108.8]]) line(g, [[a, 28], [b, 42]], 1.3, '#f1ead8', 0.95);
    g.restore();
    return;
  }
  if (part === 'eyes') {
    for (const [x0, y0, x1, y1, r] of [[70.4, 31.5, 65.4, 20.6, 2.5], [73.6, 31, 73, 19, 2.7]]) {
      line(g, [[x0, y0], [(x0 + x1) / 2 + 0.8, (y0 + y1) / 2], [x1, y1]], 1.9, '#d9b98a');
      g.beginPath();
      g.arc(x1, y1, r, 0, Math.PI * 2);
      g.fillStyle = '#fffaf0';
      g.fill();
      g.lineWidth = 0.35;
      g.strokeStyle = '#a07c50';
      g.stroke();
      eye(g, x1 - 0.75, y1 + 0.1, r * 0.55, { iris: '#3a2418' });
    }
    return;
  }
  // the foot along the shell and the neck rising from it
  const body = outline([[103, 53.5], [96, 50.5], [86, 48.5], [80, 45], [78.6, 38], [77.2, 32.4], [73.2, 29.6], [69, 31], [67.6, 35.4], [69.4, 41], [71, 47], [75, 51.8], [84, 53.6], [94, 54.6]]);
  form(g, body.path, [67, 29, 104, 55], { base: '#e3c596', light: '#fbeccb', lightAt: [0.2, 0.25], shade: '#a57f50', shadeFrom: [0.35, 0.35], shadeTo: [0.7, 1.1], edge: '#a07c50', edgeWidth: 1.4, edgeSoft: 0.6 });
  // the house: one long line wound round and round
  const house = P(HOUSE);
  form(g, house, [79.5, 28, 105, 52], { base: '#c9764a', light: '#f6c08e', lightAt: [0.3, 0.22], shade: '#7c3a24', shadeFrom: [0.4, 0.3], shadeTo: [0.8, 1.1], edge: '#6e3220', edgeWidth: 1.6, edgeSoft: 0.6 });
  g.save();
  g.clip(house);
  g.beginPath();
  for (let i = 0; i <= 120; i++) {
    const t = i / 120;
    const a = t * Math.PI * 4.6 + 0.6;
    const rr = 0.6 + t * 12.2;
    const [x, y] = [93 + Math.cos(a) * rr, 40.4 + Math.sin(a) * rr * 0.94];
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.lineWidth = 1.1;
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(110, 46, 28, 0.75)';
  g.stroke();
  g.restore();
  // the scarf all the way round the neck, a little wider than it; then a wide-open smile and one warm cheek
  form(g, P('M 67.7 37.3 C 68.2 36.8 68.7 36.9 69.2 37.2 C 72.2 39.3 75.6 39 77.9 36.7 C 78.6 36.1 79.2 36.4 79.4 37.2 L 80.2 40.5 C 80.3 41.2 80.1 41.6 79.6 42 C 76.6 44.4 73 44.7 70.2 43 C 69.6 42.6 69.2 42.2 69 41.5 L 67.5 38.3 C 67.4 37.9 67.4 37.6 67.7 37.3 Z'), [67.4, 36.4, 80.3, 44.6], { base: '#2f8c86', light: '#8ed2c6', lightAt: [0.3, 0.2], shade: '#175550' });
  form(g, P('M 68.4 34.6 C 69.8 35.6 71.8 35.5 73 34.5 C 72.8 37 69.4 37.2 68.4 34.6 Z'), [68.4, 34.4, 73, 37], { base: '#7a2f28', light: '#d9705e', lightAt: [0.5, 1], lightSize: 0.6 });
  blush(g, 74.6, 34.4, 1.3, 0.9, '#f0928a', 0.7, 0.3);
}

/** Air rushing past something that is hardly moving. */
function wind(g, x, y, w) {
  taper(g, [[x, y], [x + w * 0.35, y - 0.5], [x + w * 0.7, y + 0.4], [x + w, y]], [0.2, 1.5, 0.1], '#a9c7cc', 0.95);
}

const tortoiseScene = {
  ground: (g) => ground(g, { x: 82, rx: 72, seed: 51 }),
  tuft1: (g) => grass(g, 20, 107, 7, 8, 8, 52),
  tuft2: (g) => {
    grass(g, 20, 108, 5, 6, 6, 53);
    blush(g, 26, 108.6, 3, 1.5, '#b7b9b0', 1, 0.25);
    blush(g, 25.4, 108, 1.7, 0.6, '#e2e3da', 0.9, 0.25);
  },
  farFront: (g) => onTortoise(g, 'farFront'),
  farBack: (g) => onTortoise(g, 'farBack'),
  belly: (g) => onTortoise(g, 'belly'),
  front: (g) => onTortoise(g, 'front'),
  back: (g) => onTortoise(g, 'back'),
  head: (g) => onTortoise(g, 'head'),
  lid: (g) => at(g, 84, 105, SHELLED, (h) => lid(h, -5.95, -4.95, 0.64, 0.64, '#b4c792', '#4a6448', 0.12)),
  shell: (g) => onTortoise(g, 'shell'),
  snail: (g) => snail(g, 'body'),
  scarf: (g) => snail(g, 'scarf'),
  eyes: (g) => snail(g, 'eyes'),
  wind1: (g) => wind(g, 118, 21, 24),
  wind2: (g) => wind(g, 124, 46, 17),
  wind3: (g) => wind(g, 126, 58, 21),
};

// ─────────────────────────────────────────────────────────────── the stork that pulled the plug

const TALL = 6.9;
const [SX, SY] = [98, 107];
const onStork = (g, part) => at(g, SX, SY, TALL, (h) => stork(h, part));
/** Where the bill holds the cable. */
const HELD = [SX - 6.35 * TALL, SY - 12.55 * TALL];

const CABLE = '#3d4a52';
const cable = (g, d) => {
  const path = P(d);
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = '#26323a';
  g.lineWidth = 2.3;
  g.stroke(path);
  g.strokeStyle = CABLE;
  g.lineWidth = 1.7;
  g.stroke(path);
  g.translate(-0.3, -0.35);
  g.strokeStyle = 'rgba(190, 208, 214, 0.55)';
  g.lineWidth = 0.45;
  g.stroke(path);
  g.restore();
};

/** The post by the path with its socket, empty now. */
function socket(g) {
  form(g, P('M 15 106 L 15.6 60.5 C 15.8 58.4 27.6 58 28 60.2 L 28.8 106 C 25 108 18 108 15 106 Z'), [15, 58, 29, 108], { base: '#a67c54', light: '#dcb98c', lightAt: [0.2, 0.2], shade: '#6a4a30', shadeFrom: [0.35, 0.3], shadeTo: [1, 0.7], edge: '#5d4028', edgeWidth: 1.2, edgeSoft: 0.5 });
  for (const [x, y0, y1] of [[18.6, 63, 101], [22.3, 87, 104], [25.6, 62, 98]]) line(g, [[x, y0], [x + 0.4, (y0 + y1) / 2], [x - 0.2, y1]], 0.4, '#6a4a30', 0.55);
  const plate = P('M 13.2 68.6 C 13.2 66.6 14.6 65.2 16.6 65.2 L 27.4 65.2 C 29.4 65.2 30.8 66.6 30.8 68.6 L 30.8 79.4 C 30.8 81.4 29.4 82.8 27.4 82.8 L 16.6 82.8 C 14.6 82.8 13.2 81.4 13.2 79.4 Z');
  blush(g, 22.8, 75.4, 9.4, 9.2, '#3a2416', 0.45, 0.8);
  form(g, plate, [13.2, 65.2, 30.8, 82.8], { base: '#f3efe5', light: '#ffffff', lightAt: [0.3, 0.2], shade: '#b9b2a2', shadeFrom: [0.4, 0.3], shadeTo: [0.9, 1.1] });
  const well = P('M 28 74 C 28 77.4 25.4 80 22 80 C 18.6 80 16 77.4 16 74 C 16 70.6 18.6 68 22 68 C 25.4 68 28 70.6 28 74 Z');
  form(g, well, [16, 68, 28, 80], { base: '#dcd6c8', shade: '#a59d8b', shadeFrom: [0.7, 0.8], shadeTo: [0.2, 0.1] });
  for (const x of [19.7, 24.3]) blush(g, x, 74, 1.15, 1.15, '#2a2420', 1, 0.08);
}

/** The cable that ought to be in the wall, from the grass up to the bill. */
function hanging(g) {
  const [x, y] = HELD;
  cable(g, `M ${x + 1} ${y + 1} C ${x + 6} ${y + 14} ${x + 9} ${y + 32} ${x + 4} ${y + 50} C ${x + 1} ${y + 62} ${x + 2} ${y + 74} ${x + 12} ${y + 84}`);
}

/** The plug in the bill, its two pins in the air. */
function plug(g) {
  const [x, y] = HELD;
  g.save();
  g.translate(x, y);
  g.rotate(-0.42);
  for (const dx of [-2, 2]) form(g, P(`M ${dx - 0.75} -7 L ${dx - 0.75} -13.4 C ${dx - 0.7} -14.4 ${dx + 0.7} -14.4 ${dx + 0.75} -13.4 L ${dx + 0.75} -7 Z`), [dx - 0.75, -14.4, dx + 0.75, -7], { base: '#c9cdd0', light: '#ffffff', lightAt: [0.3, 0.4], shade: '#7f878d', shadeFrom: [0.4, 0.5], shadeTo: [1.1, 0.5] });
  form(g, P('M -4.4 -7.6 C -4.4 -8.6 -3.6 -9 -2.8 -9 L 2.8 -9 C 3.6 -9 4.4 -8.6 4.4 -7.6 L 4 -2.4 C 3.7 0 2.2 1.6 1.4 3.4 L -1.4 3.4 C -2.2 1.6 -3.7 0 -4 -2.4 Z'), [-4.4, -9, 4.4, 3.4], { base: '#4a5963', light: '#a9bac3', lightAt: [0.28, 0.25], lightSize: 0.5, shade: '#25313a', shadeFrom: [0.4, 0.3], shadeTo: [0.9, 1.1] });
  for (const k of [-5.6, -4, -2.4]) line(g, [[-2.6, k], [0, k + 0.3], [2.6, k]], 0.5, '#25313a', 0.6);
  g.restore();
}

const storkScene = {
  ground: (g) => {
    ground(g, { x: 80, rx: 72, seed: 61 });
    cable(g, 'M 66 104.6 C 74 108.6 92 109 104 107 C 116 105 126 101.6 140 104.6');
    socket(g);
    grass(g, 14, 107, 7, 8, 8, 62);
    grass(g, 31, 107, 5, 5, 6, 63);
    grass(g, 141, 106.4, 9, 8, 9, 64);
  },
  farLeg: (g) => onStork(g, 'farLeg'),
  leg: (g) => onStork(g, 'leg'),
  hanging,
  plug,
  tuft: (g) => grass(g, 67, 107.4, 9, 7, 9, 65),
  body: (g) => {
    g.save();
    g.beginPath();
    g.rect(0, SY - 11.05 * TALL, 200, 200);
    g.clip();
    onStork(g, 'body');
    g.restore();
  },
  head: (g) => {
    g.save();
    g.beginPath();
    g.rect(0, -20, 160, SY - 10.9 * TALL + 20);
    g.clip();
    onStork(g, 'body');
    g.restore();
  },
  breast: (g) => onStork(g, 'breast'),
  lid: (g) => at(g, SX, SY, TALL, (h) => lid(h, -2.55, -13.48, 0.24, 0.22, '#5c534c', '#f2efe8', 0.06)),
};

// ─────────────────────────────────────────────────────────────── the egg that isn't ready

const EGG = [44, 84];
/** The crack that runs round the egg. */
const CRACK = [[29.4, 80], [32.6, 83.4], [35.6, 78.6], [39, 82.8], [42.6, 78.2], [46, 82.8], [49.6, 78.6], [52.8, 83], [55.6, 78.8], [58.6, 80]];
const SHELL = { base: '#efd9bb', light: '#fffaf0', lightAt: [0.32, 0.25], shade: '#b98f66', shadeFrom: [0.4, 0.3], shadeTo: [0.9, 1.1] };
const crackLine = (back) => (back ? [...CRACK].reverse() : CRACK).map(([x, y]) => `L ${x} ${y}`).join(' ');

function freckles(g, path, seed) {
  const r = rng(seed);
  g.save();
  g.clip(path);
  for (let i = 0; i < 26; i++) blush(g, EGG[0] - 15 + r() * 30, EGG[1] - 21 + r() * 42, 0.35 + r() * 0.6, 0.3 + r() * 0.4, '#a87850', 0.5, 0.1);
  g.restore();
}

/** Straw laid round the egg: the far side of the nest first, the near side over the egg's foot. */
function straw(g, near) {
  const r = rng(near ? 82 : 81);
  const rows = near ? 5 : 3;
  for (let k = 0; k < rows; k++) {
    const [rx, ry, y] = near ? [27 - k * 1.2, 8 - k * 0.5, 96 + k * 1.9] : [25, 6, 93 + k * 1.6];
    for (let i = 0; i < 34; i++) {
      const a = near ? (i / 33) * Math.PI : Math.PI + (i / 33) * Math.PI;
      const [x, yy] = [EGG[0] + Math.cos(a) * rx, y + Math.sin(a) * ry];
      const turn = Math.atan2(Math.cos(a) * ry, -Math.sin(a) * rx) + (r() - 0.5) * 0.75;
      const len = 6 + r() * 6;
      const c = ['#d8b06a', '#c4964e', '#e8c88a', '#a9783a'][Math.floor(r() * 4)];
      const [dx, dy] = [Math.cos(turn) * len * 0.5, Math.sin(turn) * len * 0.5];
      taper(g, [[x - dx, yy - dy], [x - dx * 0.3, yy - dy * 0.3 - 0.4], [x + dx * 0.3, yy + dy * 0.3 - 0.4], [x + dx, yy + dy]], [0.3, 1.5, 0.3], c);
    }
  }
}

const HEN = 6.9;
/** Where the chick's feet are while it looks out; it sinks from there into the egg. */
const OUT = 87.5;
const henScene = {
  ground: (g) => {
    ground(g, { rx: 72, seed: 83 });
    grass(g, 14, 106, 7, 8, 8, 84);
    grass(g, 146, 105, 7, 8, 8, 85);
  },
  legs: (g) => at(g, 110, 105, HEN, (h) => hen(h, 'legs')),
  hen: (g) => at(g, 110, 105, HEN, (h) => hen(h, 'body')),
  nest: (g) => {
    form(g, P('M 18 96 C 20 88 68 88 70 96 C 68 106 20 106 18 96 Z'), [18, 88, 70, 106], { base: '#7a5630', light: '#a87c48', lightAt: [0.4, 0.2], shade: '#4a321c' });
    straw(g, false);
  },
  hollow: (g) => {
    g.beginPath();
    g.ellipse(EGG[0], 80.6, 14.2, 4.2, 0, 0, Math.PI * 2);
    g.fillStyle = '#7d5d42';
    g.fill();
  },
  chick: (g) => chick(g, EGG[0], OUT, 8.2, true, rng(86)),
  chickLid: (g) => at(g, EGG[0] + 0.72 * 8.2, OUT - 2.42 * 8.2, 8.2, (h) => {
    blush(h, 0, 0, 0.2, 0.2, '#efcd78', 1, 0.02);
    line(h, [[-0.17, 0.02], [0, 0.12], [0.17, 0.02]], 0.07, '#6e4a26');
  }),
  cap: (g) => {
    const path = P(`M 29.4 80 C 30.4 70 36.4 63.6 44 63.6 C 51.6 63.6 57.6 70 58.6 80 ${crackLine(true)} Z`);
    form(g, path, [29, 63.6, 59, 104], SHELL);
    freckles(g, path, 87);
  },
  egg: (g) => {
    const path = P(`M 29.4 80 ${crackLine(false)} C 60 93 54 104 44 104 C 34 104 28 93 29.4 80 Z`);
    form(g, path, [29, 63.6, 59, 104], SHELL);
    freckles(g, path, 88);
    const rim = P(`M 29.4 80 ${crackLine(false)}`);
    g.save();
    g.strokeStyle = '#fffaf0';
    g.lineWidth = 0.9;
    g.lineJoin = 'round';
    g.stroke(rim);
    g.restore();
  },
  straw: (g) => straw(g, true),
};

// ─────────────────────────────────────────────────────────────── the hedgehog and the leaf that comes back

const PRICKLY = 9.4;
const onHedgehog = (g, draw) => at(g, 72, 105, PRICKLY, draw);

const hedgehogScene = {
  ground: (g) => {
    ground(g, { rx: 70, seed: 91 });
    grass(g, 134, 106, 8, 9, 9, 92);
    grass(g, 17, 106, 6, 6, 7, 93);
    flower(g, 142, 105, 0.9, 1, 4);
    flower(g, 128, 107, 0.7, -1, 5);
  },
  body: (g) => onHedgehog(g, (h) => {
    // a darker coat under the spines, so no light comes through between them
    form(h, P('M -1.4 -4.4 C -0.6 -5.9 1.6 -6.3 3 -5.4 C 4.4 -4.4 4.7 -2.6 3.9 -1.4 L -1 -1.4 Z'), [-1.4, -6.2, 4.6, -1.4], { base: '#4a3322' });
    hedgehog(h, 'body');
  }),
  eyes: (g) => onHedgehog(g, (h) => hedgehog(h, 'eyes')),
  lids: (g) => onHedgehog(g, (h) => {
    for (const x of [-3.65, -2.15]) line(h, [[x - 0.24, -3.2], [x, -3.05], [x + 0.24, -3.2]], 0.08, '#3a2418');
  }),
  leaf: (g) => {
    g.save();
    g.translate(100, 48);
    g.rotate(-0.5);
    g.scale(1.25, 1.25);
    line(g, [[-7.6, 1.6], [-10.4, 3], [-12.4, 3.2]], 0.7, '#8a4a22');
    const leaf = P('M -8 1.6 C -6.6 -2.4 -4 -2 -3.4 -4 C -2.6 -6.6 0.8 -6 1.4 -4.6 C 3 -6.6 6 -5.2 6.2 -3.2 C 8.4 -3.6 10.4 -1.4 11.8 0.4 C 9.8 2 7.4 3.2 6 2.6 C 5.4 5 2.4 5.6 1 4.2 C -0.2 6 -3 5.4 -3.8 3.8 C -5 4.4 -6.8 3.6 -8 1.6 Z');
    form(g, leaf, [-8, -6.4, 11.8, 5.8], { base: '#c8652f', light: '#f2a56a', lightAt: [0.35, 0.2], shade: '#8a3a1c', shadeFrom: [0.4, 0.3], shadeTo: [0.8, 1.1] });
    line(g, [[-8, 1.6], [0, 0], [10, 0.3]], 0.6, '#f0b688', 0.9);
    for (const [x, y, x1, y1] of [[-3, 0.7, -0.8, -4], [1.4, 0, 4.2, -3.4], [-1.6, 0.4, 0.6, 3.4], [3.6, 0, 5.4, 1.8]]) line(g, [[x, y], [(x + x1) / 2 + 0.2, (y + y1) / 2], [x1, y1]], 0.4, '#f0b688', 0.7);
    g.restore();
  },
  gust: (g) => {
    wind(g, 122, 26, 26);
    wind(g, 132, 36, 18);
    wind(g, 116, 17, 16);
  },
};

// ─────────────────────────────────────────────────────────────── the frog, holding a conversation

const GREEN = 9.2;
const onFrog = (g, draw) => at(g, 92, 104, GREEN, draw);
const shutEye = (x, y, w) => (g) => onFrog(g, (h) => line(h, [[x - w, y - 0.02], [x, y + 0.36 * w], [x + w, y - 0.02]], 0.1, '#2f5224'));
const dot = (x) => (g) => {
  g.beginPath();
  g.arc(x, 22, 2.9, 0, Math.PI * 2);
  g.fillStyle = '#4f7a34';
  g.fill();
};

const frogScene = {
  ground: (g) => {
    ground(g, { rx: 70, seed: 101 });
    grass(g, 18, 106, 8, 9, 9, 102);
    grass(g, 143, 105, 8, 10, 9, 103);
  },
  stone: (g) => onFrog(g, (h) => frog(h, 'stone')),
  body: (g) => onFrog(g, (h) => frog(h, 'body')),
  farEye: (g) => onFrog(g, (h) => frog(h, 'farEye')),
  farLid: shutEye(-4.34, -5.4, 0.32),
  eye: (g) => onFrog(g, (h) => frog(h, 'eye')),
  lid: shutEye(-1.42, -5.36, 0.62),
  throat: (g) => onFrog(g, (h) => {
    const sac = P('M -4.2 -4.4 C -4.8 -3.75 -4.5 -2.65 -3.3 -2.38 C -2.1 -2.15 -1.2 -3.0 -1.5 -4.05 C -2.3 -4.5 -3.4 -4.62 -4.2 -4.4 Z');
    form(h, sac, [-4.7, -4.6, -1.3, -2.2], { base: '#e4ebb8', light: '#fefeec', lightAt: [0.32, 0.3], shade: '#98b668', shadeFrom: [0.4, 0.35], shadeTo: [0.85, 1.1], edge: '#7da04f', edgeWidth: 0.16 });
  }),
  bubble: (g) => {
    const path = P('M 3 22 C 3 10 13 7 27 7 C 41 7 51 10 51 22 C 51 32 44 35.6 37 36.4 C 37 41.4 38.4 46.6 41.6 50.6 C 34.6 48.6 29.8 43.4 28.6 37 C 12 37.4 3 34 3 22 Z');
    form(g, path, [3, 7, 51, 51], { base: '#e9f2dd', light: '#ffffff', lightAt: [0.35, 0.2], shade: '#c3d8a8', shadeFrom: [0.4, 0.3], shadeTo: [0.6, 1.1], edge: '#8fb069', edgeWidth: 1.6, edgeSoft: 0.4 });
  },
  dot1: dot(17.5),
  dot2: dot(27),
  dot3: dot(36.5),
};

// ─────────────────────────────────────────────────────────────── the hare who has made tea for everyone

const HARE = 7.3;
const onHare = (g, draw) => at(g, 100, 106, HARE, draw);
const wisp = (x, y, s) => (g) => {
  g.save();
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x, y);
  g.bezierCurveTo(x - 4 * s, y - 5 * s, x + 4.5 * s, y - 8 * s, x + 0.5 * s, y - 14 * s);
  g.strokeStyle = '#a9c7cc';
  g.lineWidth = 1.7 * s;
  g.stroke();
  g.restore();
};

/** A tulip glass of tea on its saucer. */
function teaGlass(g, x, y) {
  form(g, P(`M ${x - 6.4} ${y} C ${x - 6.4} ${y - 2.4} ${x + 6.4} ${y - 2.4} ${x + 6.4} ${y} C ${x + 6.4} ${y + 2.6} ${x - 6.4} ${y + 2.6} ${x - 6.4} ${y} Z`), [x - 6.4, y - 2, x + 6.4, y + 2.2], { base: '#f4f0e6', light: '#ffffff', lightAt: [0.3, 0.2], shade: '#b7ae9c' });
  const glass = P(`M ${x - 3.1} ${y - 0.2} C ${x - 3.4} ${y - 4.4} ${x - 1.5} ${y - 5.4} ${x - 2} ${y - 7.4} C ${x - 2.4} ${y - 9.6} ${x - 3.6} ${y - 10.6} ${x - 3.8} ${y - 13} L ${x + 3.8} ${y - 13} C ${x + 3.6} ${y - 10.6} ${x + 2.4} ${y - 9.6} ${x + 2} ${y - 7.4} C ${x + 1.5} ${y - 5.4} ${x + 3.4} ${y - 4.4} ${x + 3.1} ${y - 0.2} C ${x + 1.6} ${y + 0.8} ${x - 1.6} ${y + 0.8} ${x - 3.1} ${y - 0.2} Z`);
  form(g, glass, [x - 3.8, y - 13, x + 3.8, y + 0.6], { base: '#dfe9e8', light: '#ffffff', shade: '#9fb3b3' });
  g.save();
  g.clip(glass);
  const amber = g.createLinearGradient(x - 3.4, 0, x + 3.4, 0);
  amber.addColorStop(0, '#dd7a3a');
  amber.addColorStop(0.45, '#a93d18');
  amber.addColorStop(1, '#74230f');
  g.fillStyle = amber;
  g.fillRect(x - 5, y - 10.6, 10, 10.4);
  g.beginPath();
  g.ellipse(x, y - 10.6, 3.2, 0.8, 0, 0, Math.PI * 2);
  g.fillStyle = '#e99355';
  g.fill();
  g.restore();
  line(g, [[x - 2.6, y - 11.6], [x - 1.4, y - 7.4], [x - 2.2, y - 2.4]], 0.6, '#ffffff', 0.7);
  line(g, [[x - 3.7, y - 12.9], [x, y - 12.5], [x + 3.7, y - 12.9]], 0.5, '#ffffff', 0.9);
}

/** Tea for guests: a copper kettle with the little porcelain pot keeping warm on top, two glasses and a brass tray. */
function tea(g) {
  blush(g, 35, 107.6, 30, 3.4, '#3f5f2c', 0.4, 1);
  form(g, P('M 5.6 102.4 C 5.6 95 64.4 95 64.4 102.4 C 64.4 105 63 106.4 60 107.6 C 48 112 22 112 10 107.6 C 7 106.4 5.6 105 5.6 102.4 Z'), [5, 96, 65, 111], { base: '#b98540', light: '#e8c383', lightAt: [0.3, 0.1], shade: '#7a5122', shadeFrom: [0.4, 0.4], shadeTo: [0.6, 1.1] });
  form(g, P('M 8.6 101.8 C 8.6 96.4 61.4 96.4 61.4 101.8 C 61.4 107.4 8.6 107.4 8.6 101.8 Z'), [8, 97, 62, 106], { base: '#d8ab62', light: '#f7e3b4', lightAt: [0.32, 0.2], shade: '#a97838', shadeFrom: [0.4, 0.3], shadeTo: [0.8, 1.1] });
  const COPPER = { base: '#bd6a42', light: '#f1b08a', lightAt: [0.28, 0.25], lightSize: 0.5, shade: '#6e3018', shadeFrom: [0.4, 0.3], shadeTo: [0.9, 1.05], edge: '#6e3018', edgeWidth: 0.9, edgeSoft: 0.4 };
  const PORCELAIN = { base: '#ece9e2', light: '#ffffff', lightAt: [0.3, 0.25], shade: '#a9adb4', shadeFrom: [0.4, 0.3], shadeTo: [0.9, 1.1], edge: '#9a9fa8', edgeWidth: 0.7, edgeSoft: 0.4 };
  // the kettle: its handle to the left, its spout to the right
  const loop = (d, w, c, l) => {
    g.save();
    g.lineCap = 'round';
    g.strokeStyle = c;
    g.lineWidth = w;
    g.stroke(P(d));
    g.strokeStyle = l;
    g.lineWidth = w * 0.3;
    g.translate(-w * 0.16, -w * 0.18);
    g.stroke(P(d));
    g.restore();
  };
  loop('M 26 84.6 C 18.6 82.4 17.6 94 25.6 96', 2.6, '#7d3d22', '#d58e68');
  form(g, P('M 43.6 95.6 C 49.6 94.6 49.4 86 54 82.6 L 56 84.6 C 53.6 90.4 53.4 99.4 43.8 100.4 Z'), [43, 82, 56, 101], COPPER);
  form(g, P('M 28.4 82 L 41.6 82 C 47.4 86 48.4 97 42.6 102.2 C 38.6 103.6 31.4 103.6 27.4 102.2 C 21.6 97 22.6 86 28.4 82 Z'), [22, 82, 48, 103.4], COPPER);
  line(g, [[24.4, 91.6], [35, 93.4], [45.6, 91.6]], 0.6, '#6e3018', 0.5);
  // the little pot on top
  loop('M 29.4 71.4 C 24 70.6 23.8 78.4 29.4 79.4', 1.8, '#c9ccd1', '#ffffff');
  form(g, P('M 40.4 78.6 C 44.4 77.6 43.8 72.4 46.6 70 L 48.2 71.6 C 46.8 75.6 46.6 81.4 40.8 82 Z'), [40, 70, 48.2, 82], PORCELAIN);
  form(g, P('M 30.4 70 L 39.6 70 C 43.6 73 43.6 79.6 40.6 82.6 L 29.4 82.6 C 26.4 79.6 26.4 73 30.4 70 Z'), [27, 70, 43, 83], PORCELAIN);
  form(g, P('M 29.6 70.4 C 30.4 66 39.6 66 40.4 70.4 C 37 71.4 33 71.4 29.6 70.4 Z'), [29.6, 67, 40.4, 71.2], PORCELAIN);
  blush(g, 35, 65.8, 1.3, 1.2, '#b8452f', 1, 0.06);
  for (const [x, y, c] of [[33.6, 76.6, '#c5432f'], [36.6, 76.2, '#c5432f'], [35.1, 78.2, '#b03425']]) blush(g, x, y, 1.5, 1.4, c, 1, 0.1);
  for (const [x, y, x1, y1] of [[32.4, 78, 30.4, 79.4], [37.8, 77.6, 39.8, 78.8]]) taper(g, [[x, y], [(x + x1) / 2, y + 0.4], [(x + x1) / 2, y1], [x1, y1]], [0.4, 1.3, 0.2], '#5d8a3c');
  teaGlass(g, 17.6, 105);
  teaGlass(g, 54, 105.6);
}

const hareScene = {
  ground: (g) => {
    ground(g, { rx: 73, seed: 111 });
    grass(g, 148, 105, 7, 8, 7, 112);
    flower(g, 142, 106, 0.8, 1, 6);
  },
  body: (g) => onHare(g, (h) => hare(h, 'body')),
  farEar: (g) => onHare(g, (h) => hare(h, 'farEar')),
  ear: (g) => onHare(g, (h) => hare(h, 'ear')),
  head: (g) => onHare(g, (h) => hare(h, 'head')),
  eyes: (g) => onHare(g, (h) => hare(h, 'eyes')),
  lids: (g) => onHare(g, (h) => line(h, [[-3.32, -7.46], [-2.95, -7.22], [-2.58, -7.46]], 0.1, '#5c4030')),
  tea,
  wisp1: wisp(47.6, 73, 1),
  wisp2: wisp(18, 88, 0.72),
  wisp3: wisp(55, 91, 0.72),
};

// ─────────────────────────────────────────────────────────────── the ladybird that will not leave a picture hanging straight

const plank = (g, d, box, lit) =>
  form(g, P(d), box, { base: lit ? '#b98252' : '#97643c', light: lit ? '#e2b383' : '#bd8a5c', lightAt: [0.3, 0.2], shade: '#6a4226', shadeFrom: [0.4, 0.3], shadeTo: [0.9, 1.1], edge: '#5a3820', edgeWidth: 0.9, edgeSoft: 0.4 });

const ladybirdScene = {
  nail: (g) => {
    line(g, [[80, 15], [80.6, 11.4]], 1.6, '#7f878d');
    form(g, P('M 77.6 11 C 77.6 8.6 83.6 8.6 83.6 11 C 83.6 13 77.6 13 77.6 11 Z'), [77.6, 9, 83.6, 12.6], { base: '#aeb5ba', light: '#f4f7f8', shade: '#6c757b' });
  },
  frame: (g) => {
    line(g, [[46, 46], [63, 29.5], [80, 13.4]], 0.9, '#8a7a66');
    line(g, [[80, 13.4], [97, 29.5], [114, 46]], 0.9, '#8a7a66');
    form(g, P('M 40 54 L 120 54 L 120 100 L 40 100 Z'), [40, 54, 120, 100], { base: '#f1ead8', light: '#fffdf6', lightAt: [0.35, 0.3], shade: '#d3c6a8', shadeFrom: [0.4, 0.4], shadeTo: [0.9, 1.1], shadeAlpha: 0.7 });
    // what will hang here one day, in a few pencil lines
    g.save();
    g.setLineDash([2.6, 2.4]);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#b9ab8c';
    g.lineWidth = 0.95;
    g.stroke(P('M 47 92 L 62 71 L 70 81 L 84 64 L 103 92 M 78 72 L 84 75 L 89 71.5'));
    g.stroke(P('M 105 68 C 105 63.6 111.6 63.6 111.6 68 C 111.6 72.4 105 72.4 105 68 Z'));
    g.restore();
    plank(g, 'M 30 44 L 130 44 L 120 54 L 40 54 Z', [30, 44, 130, 54], true);
    plank(g, 'M 30 44 L 40 54 L 40 100 L 30 110 Z', [30, 44, 40, 110], true);
    plank(g, 'M 130 44 L 130 110 L 120 100 L 120 54 Z', [120, 44, 130, 110], false);
    plank(g, 'M 30 110 L 40 100 L 120 100 L 130 110 Z', [30, 100, 130, 110], false);
    for (const [x, y] of [[80, 49], [80, 105]]) {
      for (const dx of [-24, -12, 0, 12, 24]) form(g, P(`M ${x + dx - 3} ${y} L ${x + dx} ${y - 2.4} L ${x + dx + 3} ${y} L ${x + dx} ${y + 2.4} Z`), [x + dx - 3, y - 2.4, x + dx + 3, y + 2.4], { base: '#c5432f', light: '#e98a68', shade: '#8a2a1e' });
    }
  },
  legs: (g) => at(g, 80, 55.2, 4.7, (h) => ladybird(h, 'legs')),
  body: (g) => at(g, 80, 55.2, 4.7, (h) => ladybird(h, 'body')),
};

// ─────────────────────────────────────────────────────────────── the woodpecker at the letterbox

const PECK = 6.4;
const onPecker = (g, part) => at(g, 114, 107, PECK, (h) => woodpecker(h, part));

const woodpeckerScene = {
  ground: (g) => {
    ground(g, { rx: 70, seed: 121 });
    form(g, P('M 56 58 L 67 58 L 67.6 106 C 64 107.6 59 107.6 55.4 106 Z'), [55, 58, 68, 107], { base: '#a67c54', light: '#dcb98c', lightAt: [0.2, 0.2], shade: '#6a4a30', shadeFrom: [0.35, 0.3], shadeTo: [1, 0.7], edge: '#5d4028', edgeWidth: 1.1, edgeSoft: 0.5 });
    for (const [x, y0, y1] of [[59, 66, 100], [63.4, 72, 103]]) line(g, [[x, y0], [x + 0.4, (y0 + y1) / 2], [x - 0.2, y1]], 0.4, '#6a4a30', 0.55);
    grass(g, 52, 107, 7, 8, 8, 122);
    grass(g, 71, 107, 7, 7, 8, 123);
    grass(g, 140, 105, 7, 8, 8, 124);
    flower(g, 18, 105, 0.9, 1, 7);
    flower(g, 25, 107, 0.7, -1, 8);
  },
  tail: (g) => onPecker(g, 'tail'),
  perch: (g) => {
    taper(g, [[64, 90], [86, 87.6], [106, 86.6], [131, 82.6]], [4.4, 3.8, 1.6], '#7d6350');
    taper(g, [[65, 89], [86, 86.6], [106, 85.7], [129, 82.2]], [1.5, 1.3, 0.4], '#b79c80', 0.8);
    for (const [x, y, a] of [[130, 83, -0.35], [124, 84, 0.75]]) {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      form(g, P('M 0 0 C 3 -2.6 8.6 -2.8 13 0 C 8.6 2.6 3 2.4 0 0 Z'), [0, -2.6, 13, 2.6], { base: '#6f9f47', light: '#b9d884', lightAt: [0.4, 0.15], shade: '#40692f', shadeFrom: [0.5, 0.1], shadeTo: [0.5, 1.1] });
      line(g, [[0.6, 0], [11.4, 0]], 0.4, '#c8e09c', 0.7);
      g.restore();
    }
  },
  bird: (g) => onPecker(g, 'body'),
  head: (g) => onPecker(g, 'head'),
  box: (g) => {
    form(g, P('M 35 32 L 87 32 L 86 62 C 86 63.4 85 64 84 64 L 38 64 C 37 64 36 63.4 36 62 Z'), [35, 32, 87, 64], { base: '#33807c', light: '#8accc0', lightAt: [0.25, 0.2], lightSize: 0.6, shade: '#184f4d', shadeFrom: [0.4, 0.3], shadeTo: [0.9, 1.1], edge: '#17494a', edgeWidth: 1.2, edgeSoft: 0.5 });
    form(g, P('M 28.6 33.6 L 61 13.6 L 93.4 33.6 L 91 37.4 L 61 20.4 L 31 37.4 Z'), [28.6, 13.6, 93.4, 37.4], { base: '#a4663c', light: '#dca577', lightAt: [0.3, 0.3], shade: '#68391f', shadeFrom: [0.4, 0.3], shadeTo: [0.9, 1.1], edge: '#5a3018', edgeWidth: 0.9, edgeSoft: 0.4 });
    form(g, P('M 36 34.6 L 61 20.4 L 86 34.6 Z'), [36, 20, 86, 35], { base: '#2c706d', light: '#6cb4aa', shade: '#184f4d' });
    // a slot, and nothing in it
    form(g, P('M 45 42.6 L 77 42.6 L 77 50.6 L 45 50.6 Z'), [45, 42.6, 77, 50.6], { base: '#12201f', shade: '#050a0a' });
    for (const [x, d] of [[46, 0], [52, 1], [70, 0], [76, 1]]) form(g, P(`M ${x - 1.6} ${57 + d * 0} L ${x} 55 L ${x + 1.6} 57 L ${x} 59 Z`), [x - 1.6, 55, x + 1.6, 59], { base: '#f1ead8', light: '#ffffff', shade: '#c9bda0' });
    form(g, P('M 57 57 L 61 52.8 L 65 57 L 61 61.2 Z'), [57, 52.8, 65, 61.2], { base: '#f1ead8', light: '#ffffff', shade: '#c9bda0' });
  },
  flap: (g) => {
    form(g, P('M 43.8 41.4 L 78.2 41.4 L 78.2 50 C 78.2 51 77.4 51.6 76.4 51.6 L 45.6 51.6 C 44.6 51.6 43.8 51 43.8 50 Z'), [43.8, 41.4, 78.2, 51.6], { base: '#d9d3c4', light: '#ffffff', lightAt: [0.3, 0.3], shade: '#9d9684', shadeFrom: [0.4, 0.3], shadeTo: [0.8, 1.1], edge: '#857d6a', edgeWidth: 0.8, edgeSoft: 0.3 });
    line(g, [[54, 47.6], [61, 48.4], [68, 47.6]], 1, '#857d6a', 0.8);
  },
  wings: (g) => butterfly(g, 30, 34, 3.3, -0.2, 'blue', [0.95, 0.95], 1),
};

// ─────────────────────────────────────────────────────────────── nobody home: the tortoise that comes out at the wrong end

const HOME = [72, 117];
const inShell = (g, part) => at(g, ...HOME, SHELLED, (h) => tortoise(h, part));
/** The shell's middle, about which the wrong end is the right one turned round. */
const MIDDLE = 81;

const gone = {
  ground: (g) => {
    ground(g, { rx: 74, seed: 131 });
    grass(g, 13, 105, 6, 7, 7, 132);
    grass(g, 147, 105, 6, 7, 7, 133);
  },
  head: (g) => inShell(g, 'head'),
  lid: (g) => inShellLid(g),
  wrongHead: (g) => turned(g, (h) => inShell(h, 'head')),
  wrongLid: (g) => turned(g, inShellLid),
  shell: (g) => {
    blush(g, MIDDLE, 104.6, 40, 2.4, '#4a6b34', 0.4, 1.2);
    inShell(g, 'shell');
  },
};
function inShellLid(g) {
  at(g, ...HOME, SHELLED, (h) => lid(h, -5.95, -4.95, 0.64, 0.64, '#b4c792', '#4a6448', 0.12));
}
function turned(g, draw) {
  g.save();
  g.translate(MIDDLE * 2, 0);
  g.scale(-1, 1);
  draw(g);
  g.restore();
}

// ─────────────────────────────────────────────────────────────── the hoopoe and the bookworm

const HOOP = 6.4;
const onHoopoe = (g, part) => at(g, 116, 106, HOOP, (h) => hoopoe(h, part));

/** A closed book lying down, its pages toward us and its back to the left. */
function book(g, x, y, w, h, base, light, shade) {
  form(g, P(`M ${x + 3} ${y + 1.6} L ${x + w - 1.5} ${y + 1.6} L ${x + w - 1.5} ${y + h - 1.6} L ${x + 3} ${y + h - 1.6} Z`), [x, y, x + w, y + h], { base: '#efe4ca', light: '#fffdf4', shade: '#c5b48e' });
  for (let i = 1; i < 5; i++) line(g, [[x + 4, y + 1.6 + (i * (h - 3.2)) / 5], [x + w / 2, y + 1.7 + (i * (h - 3.2)) / 5], [x + w - 2, y + 1.6 + (i * (h - 3.2)) / 5]], 0.25, '#b3a27c', 0.7);
  form(g, P(`M ${x + w} ${y} L ${x + 3} ${y} C ${x - 1.4} ${y} ${x - 1.4} ${y + h} ${x + 3} ${y + h} L ${x + w} ${y + h} L ${x + w} ${y + h - 2.2} L ${x + 4} ${y + h - 2.2} C ${x + 2.2} ${y + h - 3} ${x + 2.2} ${y + 3} ${x + 4} ${y + 2.2} L ${x + w} ${y + 2.2} Z`), [x - 1, y, x + w, y + h], { base, light, lightAt: [0.3, 0.1], shade, shadeFrom: [0.4, 0.2], shadeTo: [0.6, 1.1] });
}

const hoopoeScene = {
  ground: (g) => {
    ground(g, { rx: 73, seed: 141 });
    grass(g, 146, 105, 7, 8, 8, 142);
    grass(g, 10, 105, 5, 6, 6, 143);
    book(g, 15, 92.6, 64, 13.4, '#2f7a72', '#84c6ba', '#174b48');
    book(g, 20, 80.4, 55, 12.2, '#b8452f', '#ec9474', '#79241a');
  },
  // the open book on top, its far pages behind whoever lives in it
  farPages: (g) => {
    form(g, P('M 47 79 C 41 70 29 68.4 17 71.4 L 17 74 L 47 81 L 77 74 L 77 71.4 C 65 68.4 53 70 47 79 Z'), [17, 68, 77, 81], { base: '#e2d5b6', light: '#f7efdc', lightAt: [0.3, 0.2], shade: '#b9a780' });
  },
  worm: (g) => {
    const body = outline([[42.4, 90], [42, 78], [41.6, 68], [42.2, 60], [47, 56], [51.8, 60], [52.2, 68], [51.8, 78], [51.6, 90]]);
    form(g, body.path, [41, 55, 53, 90], { base: '#a9c763', light: '#e3f0ae', lightAt: [0.3, 0.2], shade: '#6f9440', shadeFrom: [0.35, 0.3], shadeTo: [1, 0.6], edge: '#6b8f3d', edgeWidth: 1, edgeSoft: 0.4 });
    for (const y of [70.6, 75.6, 80.6]) line(g, [[42.2, y - 0.6], [47, y + 1], [51.8, y - 0.6]], 0.6, '#6f9440', 0.7);
    const head = outline([[39.6, 58], [40.6, 52.4], [47, 49.6], [53.4, 52.4], [54.4, 58], [52.4, 63.6], [47, 65.8], [41.6, 63.6]]);
    form(g, head.path, [39.6, 49.6, 54.4, 65.8], { base: '#b7d26e', light: '#edf6bf', lightAt: [0.32, 0.22], shade: '#7aa047', shadeFrom: [0.4, 0.35], shadeTo: [0.85, 1.1], edge: '#6b8f3d', edgeWidth: 0.9, edgeSoft: 0.4 });
    for (const s of [-1, 1]) {
      line(g, [[47 + s * 3, 51], [47 + s * 4.2, 47.6], [47 + s * 5.6, 45.6]], 0.7, '#6b8f3d');
      blush(g, 47 + s * 5.7, 45.2, 1.1, 1.1, '#6b8f3d', 1, 0.05);
      blush(g, 47 + s * 5.2, 61.2, 1.3, 0.8, '#ef9a86', 0.65, 0.25);
    }
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(47 + s * 3.3, 57, 2.75, 0, Math.PI * 2);
      g.fillStyle = '#fffdf6';
      g.fill();
      eye(g, 47 + s * 3.3 + 0.7, 57.1, 1.25, { iris: '#3a2418' });
      g.beginPath();
      g.arc(47 + s * 3.3, 57, 2.95, 0, Math.PI * 2);
      g.strokeStyle = '#5a3820';
      g.lineWidth = 0.75;
      g.stroke();
    }
    line(g, [[46.4, 56.6], [47, 56.3], [47.6, 56.6]], 0.7, '#5a3820');
    line(g, [[45, 61.6], [47, 63], [49, 61.6]], 0.65, '#5f7f34');
  },
  nearPages: (g) => {
    for (const s of [-1, 1]) {
      const X = (dx) => 47 + s * dx;
      form(g, P(`M ${X(0)} 81.2 C ${X(6)} 73.6 ${X(18)} 72 ${X(30)} 74.4 L ${X(30)} 78.4 C ${X(18)} 76.4 ${X(6)} 78 ${X(0)} 84.4 Z`), [17, 72, 77, 85], { base: '#f3ead2', light: '#fffdf4', lightAt: [0.35, 0.2], shade: '#c9b88f', shadeFrom: [0.4, 0.3], shadeTo: [0.6, 1.1] });
      for (const k of [1, 2]) line(g, [[X(1), 81.2 + k * 1.05], [X(14), 73.8 + k * 1.2], [X(29.6), 74.4 + k * 1.3]], 0.25, '#b3a27c', 0.7);
      form(g, P(`M ${X(0)} 84 C ${X(6)} 78 ${X(18)} 76.2 ${X(31)} 78.2 L ${X(31)} 80.2 C ${X(20)} 78.6 ${X(8)} 80.4 ${X(3)} 83.4 L ${X(0)} 84.6 Z`), [16, 76, 78, 85], { base: '#3d5f8a', light: '#8fb0d6', lightAt: [0.3, 0.1], shade: '#22395a' });
    }
  },
  farFoot: (g) => onHoopoe(g, 'farFoot'),
  foot: (g) => onHoopoe(g, 'foot'),
  crest3: (g) => onHoopoe(g, 'crest3'),
  crest2: (g) => onHoopoe(g, 'crest2'),
  crest1: (g) => onHoopoe(g, 'crest1'),
  crest0: (g) => onHoopoe(g, 'crest0'),
  body: (g) => onHoopoe(g, 'body'),
  eyes: (g) => onHoopoe(g, 'eyes'),
  lids: (g) => at(g, 116, 106, HOOP, (h) => line(h, [[-2.98, -7.3], [-2.75, -7.16], [-2.52, -7.3]], 0.08, '#5a3420')),
};

// ─────────────────────────────────────────────────────────────── the chick that types with its feet

const CHICK = 9.6;
/** Where it stands on the keys, and where its feet's marks come out on the paper. */
const KEYS = [80, 90];
const MARKS = { x: [64.5, 73, 81.5, 90], typed: 43, over: 32 };

/** The mark of one foot: three toes, a little askew as a chick's step is. */
function mark(g, x, y, lean) {
  g.save();
  g.translate(x, y);
  g.rotate(lean);
  for (const a of [-0.62, 0, 0.62]) line(g, [[0, 2.7], [Math.sin(a) * 2.4, 2.7 - Math.cos(a) * 2.7], [Math.sin(a) * 4.6, 2.7 - Math.cos(a) * 5.1]], 1.15, '#3b4a52');
  g.restore();
}
const LEANS = [-0.16, 0.12, -0.06, 0.2];
const row = (y) => (g) => MARKS.x.forEach((x, i) => mark(g, x, y, LEANS[i]));

const typistScene = {
  ground: (g) => {
    ground(g, { rx: 70, seed: 151 });
    grass(g, 142, 105, 8, 9, 9, 152);
    grass(g, 17, 106, 6, 7, 7, 153);
    flower(g, 19, 105, 0.85, -1, 6);
  },
  // it bows over at the top, so more of it can always come out of the machine
  paper: (g) => {
    const sheet = P('M 54 55 L 54.6 17 C 54.8 11.6 57 9.4 60.4 9.4 L 98.6 9.4 C 102.6 9.4 105.2 12 105.4 17 L 106 55 Z');
    form(g, sheet, [54, 9, 106, 55], { base: '#f6eed9', light: '#fffdf5', lightAt: [0.35, 0.45], lightSize: 0.7, shade: '#d8c9a4', shadeFrom: [0.5, 0.75], shadeTo: [0.55, 1.05], edge: '#bfae84', edgeWidth: 1.1, edgeSoft: 0.2 });
    g.save();
    g.clip(sheet);
    blush(g, 80, 9.6, 27, 3, '#cdbd95', 0.6, 1);
    g.restore();
  },
  upper: row(MARKS.over),
  lower: row(MARKS.typed),
  mark1: (g) => mark(g, MARKS.x[0], MARKS.typed, LEANS[0]),
  mark2: (g) => mark(g, MARKS.x[1], MARKS.typed, LEANS[1]),
  mark3: (g) => mark(g, MARKS.x[2], MARKS.typed, LEANS[2]),
  mark4: (g) => mark(g, MARKS.x[3], MARKS.typed, LEANS[3]),
  carriage: (g) => {
    // the lever, the knobs, and the roller the paper goes round
    line(g, [[37, 54], [29, 51], [24.5, 43.5]], 1.9, '#8f9ba0');
    blush(g, 24.3, 42.6, 2.5, 2.5, '#d6503c', 1, 0.15);
    for (const x of [31.5, 122.5]) form(g, P(`M ${x} 50.6 C ${x} 49.4 ${x + 1} 49 ${x + 2} 49 L ${x + 4} 49 C ${x + 5} 49 ${x + 6} 49.4 ${x + 6} 50.6 L ${x + 6} 58 C ${x + 6} 59.2 ${x + 5} 59.6 ${x + 4} 59.6 L ${x + 2} 59.6 C ${x + 1} 59.6 ${x} 59.2 ${x} 58 Z`), [x, 49, x + 6, 59.6], { base: '#c98f56', light: '#efc594', lightAt: [0.4, 0.2], shade: '#80502a' });
    form(g, P('M 40 49.6 L 120 49.6 C 122.6 49.6 123.4 51.4 123.4 54.4 C 123.4 57.4 122.6 59.2 120 59.2 L 40 59.2 C 37.4 59.2 36.6 57.4 36.6 54.4 C 36.6 51.4 37.4 49.6 40 49.6 Z'), [36.6, 49.6, 123.4, 59.2], { base: '#46545b', light: '#93a3aa', lightAt: [0.5, 0.12], lightSize: 0.9, shade: '#1d272c', shadeFrom: [0.5, 0.35], shadeTo: [0.5, 1.05] });
  },
  machine: (g) => {
    for (const x of [44, 107]) form(g, P(`M ${x} 99 L ${x + 9} 99 L ${x + 8} 105.4 L ${x + 1} 105.4 Z`), [x, 99, x + 9, 105.4], { base: '#33403f', light: '#5f6f6d', shade: '#1a2322' });
    const body = P('M 51 57 L 109 57 C 113 57 115 59 115.8 62 L 122.6 93 C 123.8 99 121 102.4 115 102.4 L 45 102.4 C 39 102.4 36.2 99 37.4 93 L 44.2 62 C 45 59 47 57 51 57 Z');
    form(g, body, [37, 57, 123, 102.4], { base: '#2f8c86', light: '#8ed2c6', lightAt: [0.3, 0.1], lightSize: 0.6, shade: '#175550', shadeFrom: [0.45, 0.3], shadeTo: [0.7, 1.1], edge: '#13433f', edgeWidth: 1.2, edgeSoft: 0.5 });
    // where the letters rise from, and a woven band along the front
    form(g, P('M 58 59.6 L 102 59.6 C 101 68 92 72.6 80 72.6 C 68 72.6 59 68 58 59.6 Z'), [58, 59.6, 102, 72.6], { base: '#173b39', light: '#2b5a55', lightAt: [0.5, 1], shade: '#0c2423' });
    for (let i = -4; i <= 4; i++) line(g, [[80 + i * 4.3, 60.4], [80 + i * 3.7, 65.4], [80 + i * 2.4, 70.4 - Math.abs(i) * 0.75]], 0.75, '#a9b8b6', 0.85);
    const well = P('M 48.6 76 L 111.4 76 C 113.2 76 114.2 77 114.6 78.6 L 117.6 93.6 C 118 95.8 117 97 115 97 L 45 97 C 43 97 42 95.8 42.4 93.6 L 45.4 78.6 C 45.8 77 46.8 76 48.6 76 Z');
    form(g, well, [42, 76, 118, 97], { base: '#1d4f4b', light: '#2d6a64', lightAt: [0.4, 1], shade: '#123532', shadeFrom: [0.5, 0.6], shadeTo: [0.5, 0] });
    const key = (x, y, w = 3.1) => {
      form(g, P(`M ${x - w} ${y + 1} C ${x - w} ${y + 3.6} ${x + w} ${y + 3.6} ${x + w} ${y + 1} L ${x + w} ${y} L ${x - w} ${y} Z`), [x - w, y, x + w, y + 3], { base: '#a89a78' });
      const top = new Path2D();
      top.ellipse(x, y, w, 2.05, 0, 0, Math.PI * 2);
      form(g, top, [x - w, y - 2, x + w, y + 2], { base: '#f4ecd6', light: '#fffdf4', lightAt: [0.35, 0.25], shade: '#d3c39c' });
    };
    for (let i = 0; i < 8; i++) key(53 + i * 7.7, 79.4);
    for (let i = 0; i < 9; i++) key(49.2 + i * 7.7, 85.4);
    for (const x of [49, 56.8, 103.2, 111]) key(x, 91.6);
    key(80, 91.8, 17);
  },
  chick: (g) => chick(g, KEYS[0], KEYS[1], CHICK, false, rng(154)),
  chickLid: (g) => at(g, KEYS[0], KEYS[1], CHICK, (h) => lid(h, -0.72, -2.42, 0.2, 0.2, '#f0cd74', '#6b4a22', 0.07)),
};

// ─────────────────────────────────────────────────────────────── the snail that passes a picture on, in its own time

const SLOW = 2.12;
/** The tortoise's passenger, on its own foot now: its place on the ground, and where any point of it comes to. */
const onSnail = (g, draw) => at(g, 82 - 87 * SLOW, 105.6 - 54.6 * SLOW, SLOW, draw);

/** The picture it carries, standing behind its house: mountains over a meadow, in a white border. */
function carriedPicture(g) {
  g.save();
  g.translate(98.5, 52);
  g.rotate(0.12);
  form(g, P('M -19 -43 L 19 -43 L 19 13 L -19 13 Z'), [-19, -43, 19, 13], { base: '#fbf8f0', light: '#ffffff', shade: '#d9d3c4', edge: '#cfc7b4', edgeWidth: 0.9, edgeSoft: 0.3 });
  const inside = P('M -15.8 -39.6 L 15.8 -39.6 L 15.8 9 L -15.8 9 Z');
  form(g, inside, [-15.8, -39.6, 15.8, 9], { base: '#a9d4e2', light: '#dff0f1', lightAt: [0.5, 0.7] });
  g.save();
  g.clip(inside);
  form(g, P('M -20 -12 L -9 -28 L -3 -20 L 4 -31 L 20 -9 L 20 10 L -20 10 Z'), [-20, -31, 20, 10], { base: '#7f9aa0', light: '#b5c9ca', lightAt: [0.35, 0.2], shade: '#56737c' });
  form(g, P('M 4 -31 L 9.4 -23.6 L 6 -24.6 L 3.6 -22.4 L 1 -26.2 Z'), [1, -31, 10, -22], { base: '#fbfdfb', shade: '#cfdfe2' });
  form(g, P('M -9 -28 L -5 -22.7 L -7.6 -23.8 L -9.6 -21.8 L -12.4 -23.1 Z'), [-13, -28, -5, -21], { base: '#fbfdfb', shade: '#cfdfe2' });
  form(g, P('M -20 -12 C -10 -17 2 -14 20 -9 L 20 10 L -20 10 Z'), [-20, -17, 20, 10], { base: '#8fb858', light: '#c9de8f', lightAt: [0.35, 0.2], shade: '#5f8b45' });
  g.restore();
  g.restore();
}

const snailScene = {
  ground: (g) => ground(g, { x: 80, rx: 72, seed: 161 }),
  tuft1: (g) => grass(g, 20, 107, 7, 8, 8, 162),
  tuft2: (g) => {
    grass(g, 20, 108, 5, 6, 6, 163);
    blush(g, 26, 108.6, 3, 1.5, '#b7b9b0', 1, 0.25);
    blush(g, 25.4, 108, 1.7, 0.6, '#e2e3da', 0.9, 0.25);
  },
  picture: (g) => carriedPicture(g),
  snail: (g) => onSnail(g, (h) => snail(h, 'body')),
  // two cords across its house, going round behind the picture and holding it on
  cord: (g) => onSnail(g, (h) => {
    h.save();
    h.clip(P(HOUSE));
    for (const c of [[[79, 36.2], [87, 39.4], [96, 41.6], [106, 39.8]], [[79, 42.4], [86, 46.2], [95, 48.2], [106, 45.4]]]) {
      taper(h, c.map(([x, y]) => [x + 0.1, y + 0.55]), [1.5, 1.7, 1.5], '#5a2413', 0.45);
      taper(h, c, [1.5, 1.7, 1.5], '#2f8c86');
      taper(h, c.map(([x, y]) => [x, y - 0.38]), [0.3, 0.5, 0.2], '#8ed2c6', 0.7);
    }
    h.restore();
  }),
  eyes: (g) => onSnail(g, (h) => snail(h, 'eyes')),
  lids: (g) => onSnail(g, (h) => {
    lid(h, 65.4, 20.6, 2.5, 2.5, '#e3c596', '#8a663c', 0.45, 0.12);
    lid(h, 73, 19, 2.7, 2.7, '#e3c596', '#8a663c', 0.45, 0.12);
  }),
};

export const EMPTY_PICTURES = {
  duck: duckScene, cat: catScene, tortoise: tortoiseScene, stork: storkScene, hen: henScene, hedgehog: hedgehogScene,
  frog: frogScene, hare: hareScene, ladybird: ladybirdScene, woodpecker: woodpeckerScene, gone, hoopoe: hoopoeScene,
  typist: typistScene, snail: snailScene,
};
export const FRAME = [160, 120];

/** The paper's tooth, the same at one place for every part, so two parts of one thing keep one grain where they meet. */
function tooth(g, w, h) {
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  const r = rng(71);
  const n = noise2(72);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const speck = (r() - 0.5) * 10;
      const i = (y * w + x) * 4;
      if (d[i + 3] === 0) continue;
      const v = speck + (n(x / 9, y / 9) - 0.5) * 6 + (n(x / 34 + 50, y / 34) - 0.5) * 6;
      for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, d[i + k] + v));
    }
  }
  g.putImageData(img, 0, 0);
}

/** Cuts a canvas to its painted pixels, out to whole steps of `step`, and says where that box lies. */
function trimmed(c, step) {
  const { data, width, height } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 3) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) throw new Error('nothing painted');
  const box = [Math.floor(x0 / step), Math.floor(y0 / step), Math.ceil((x1 + 1) / step), Math.ceil((y1 + 1) / step)];
  const out = document.createElement('canvas');
  out.width = (box[2] - box[0]) * step;
  out.height = (box[3] - box[1]) * step;
  out.getContext('2d').drawImage(c, -box[0] * step, -box[1] * step);
  return { url: out.toDataURL('image/png'), box: [box[0], box[1], box[2] - box[0], box[3] - box[1]] };
}

/** Paints one part of a scene at `scale` pixels a unit and returns it cut out, its box in the scene's units. */
export function paintPart(scene, part, scale) {
  const spare = 40;
  const c = document.createElement('canvas');
  c.width = (FRAME[0] + spare * 2) * scale;
  c.height = (FRAME[1] + spare * 2) * scale;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.scale(scale, scale);
  g.translate(spare, spare);
  EMPTY_PICTURES[scene][part](g);
  tooth(g, c.width, c.height);
  const { url, box } = trimmed(c, scale);
  return { url, box: [box[0] - spare, box[1] - spare, box[2], box[3]] };
}
