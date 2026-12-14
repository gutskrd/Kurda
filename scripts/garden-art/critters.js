// The small lives that come and go over a garden: a honeybee that hovers at a flower and a house sparrow that lands on
// the well or a tree, painted like the visitors in soft gouache lit from the upper left, with no ink outline. Each faces
// left. The sparrow stands on its feet at the origin and keeps its body where it is in its two flying frames, so the
// apps can swap frames as it lands; the bee hovers about the origin. None stands on the ground, so none casts a shadow.
import { blush, eye, form, hair, line } from './visitors.js';

const P = (d) => new Path2D(d);

/** Drawn larger than life, as the visitors are, so a bee still reads on a flower on a phone. */
const SCALE = { bee: 3.1, sparrow: 2.6 };

const SPARROW = {
  back: { base: '#9b6b40', light: '#cf9a62', shade: '#5c3b22' },
  breast: { base: '#a99a86', light: '#ddd2c0', shade: '#6e6050' },
  tail: { base: '#6e4c32', light: '#9a7050', shade: '#43301f' },
  head: { base: '#8b5a34', light: '#b88052', shade: '#5a3820' },
  streak: '#3b2616',
  bar: '#f3ebdc',
  bib: '#2b2420',
  crown: '#8e8c88',
  cheek: '#ece6da',
  leg: '#a27c66',
};

/** The sparrow's breast and back, its black bib on the breast and its pale belly. */
function sparrowBody(g) {
  const body = P('M -1.55 -2.75 C -1.85 -1.95 -1.35 -1.15 -0.45 -1.0 C 0.35 -0.9 1.0 -1.25 1.2 -1.85 C 1.35 -2.45 0.95 -3.05 0.25 -3.2 C -0.45 -3.35 -1.25 -3.25 -1.55 -2.75 Z');
  form(g, body, [-1.85, -3.35, 1.35, -0.9], { ...SPARROW.breast, lightAt: [0.3, 0.25] });
  g.save();
  g.clip(body);
  blush(g, 0.15, -3.05, 1.35, 0.5, '#8f6038', 0.95, 0.3);
  blush(g, -0.55, -1.35, 1.0, 0.42, '#e6ddcf', 0.8, 0.25);
  blush(g, -1.6, -2.72, 0.4, 0.52, SPARROW.bib, 0.92, 0.12);
  g.restore();
}

/** The sparrow's head: chestnut, a grey cap, a pale cheek, the black bib under its short seed-cracking beak. */
function sparrowHead(g) {
  const head = P('M -1.0 -3.5 C -1.0 -4.15 -1.5 -4.45 -1.95 -4.4 C -2.5 -4.35 -2.8 -3.95 -2.75 -3.45 C -2.7 -2.95 -2.3 -2.65 -1.8 -2.7 C -1.35 -2.75 -1.0 -3.05 -1.0 -3.5 Z');
  form(g, head, [-2.8, -4.45, -1.0, -2.65], { ...SPARROW.head, lightAt: [0.35, 0.25] });
  g.save();
  g.clip(head);
  blush(g, -1.9, -4.3, 0.78, 0.34, SPARROW.crown, 0.95, 0.12);
  blush(g, -1.7, -3.12, 0.52, 0.32, SPARROW.cheek, 0.95, 0.1);
  blush(g, -2.4, -2.82, 0.4, 0.34, SPARROW.bib, 0.95, 0.08);
  g.restore();
  line(g, [[-2.6, -3.62], [-2.2, -3.68]], 0.12, SPARROW.bib, 0.9);
  const beak = P('M -2.65 -3.7 C -2.95 -3.62 -3.15 -3.5 -3.27 -3.43 C -3.12 -3.35 -2.92 -3.27 -2.65 -3.2 Z');
  form(g, beak, [-3.27, -3.7, -2.65, -3.2], { base: '#3a302a', light: '#74665a', lightAt: [0.3, 0.2] });
  eye(g, -2.14, -3.74, 0.13);
}

/** A wing folded or spread: brown with dark streaks, buff edges and the one white bar. */
function sparrowWing(g, path, box, bar, streaks, far = false) {
  form(g, path, box, far ? { base: '#7a5232', light: '#a27448', shade: '#45301c' } : { ...SPARROW.back, lightAt: [0.3, 0.2] });
  g.save();
  g.clip(path);
  for (const s of streaks) {
    line(g, s, 0.08, SPARROW.streak, far ? 0.55 : 0.75);
    line(g, s.map(([x, y]) => [x + 0.12, y + 0.02]), 0.035, '#d9b88a', 0.5);
  }
  if (bar) line(g, bar, 0.07, SPARROW.bar, far ? 0.6 : 0.85);
  g.restore();
}

/**
 * A spread wing from the shoulder at (x, y), reaching length l along angle a, its trailing edge (toward the tail) a row
 * of rounded feather tips that fan out to fingered primaries at the end.
 */
function spreadWing(g, x, y, a, l, chord, far) {
  const [dx, dy] = [Math.cos(a), Math.sin(a)];
  const [nx, ny] = [-dy, dx];
  const at = (u, v) => [x + dx * l * u + nx * chord * v, y + dy * l * u + ny * chord * v];
  const path = new Path2D();
  path.moveTo(...at(0, -0.2));
  path.quadraticCurveTo(...at(0.55, -0.32), ...at(1, 0));
  const tips = [[1, 0], [0.9, 0.3], [0.78, 0.5], [0.64, 0.62], [0.48, 0.7], [0.3, 0.74], [0.12, 0.72], [0, 0.62]];
  for (let i = 1; i < tips.length; i++) {
    const [u0, v0] = tips[i - 1];
    const [u1, v1] = tips[i];
    const [cu, cv] = [(u0 + u1) / 2 + 0.04, (v0 + v1) / 2 + 0.16];
    path.quadraticCurveTo(...at(cu, cv), ...at(u1, v1));
  }
  path.closePath();
  const xs = [-0.3, 1.1].flatMap((u) => [-0.4, 0.9].map((v) => at(u, v)));
  const box = [Math.min(...xs.map((p) => p[0])), Math.min(...xs.map((p) => p[1])), Math.max(...xs.map((p) => p[0])), Math.max(...xs.map((p) => p[1]))];
  form(g, path, box, far ? { base: '#7a5232', light: '#a27448', shade: '#45301c' } : { ...SPARROW.back, lightAt: [0.3, 0.2] });
  g.save();
  g.clip(path);
  // the primaries darken toward the tip, each feather's edge a lighter line
  const tip = at(0.88, 0.35);
  blush(g, tip[0], tip[1], l * 0.32, l * 0.22, '#3e2818', far ? 0.5 : 0.7, 0.25);
  for (const u of [0.42, 0.58, 0.72, 0.84]) line(g, [at(u - 0.1, 0.05), at(u, 0.4), at(u + 0.02, 0.72)], 0.04, '#d9b88a', far ? 0.35 : 0.55);
  if (!far) line(g, [at(0.08, 0.15), at(0.3, 0.12), at(0.45, 0.22)], 0.08, SPARROW.bar, 0.85);
  g.restore();
}

/** The sparrow's tail, drooped when it sits and held out when it flies. */
function sparrowTail(g, flying) {
  const tail = flying
    ? P('M 0.85 -2.15 C 1.5 -2.1 2.2 -1.9 2.8 -1.65 C 2.75 -1.4 2.5 -1.35 2.25 -1.4 C 1.6 -1.55 1.05 -1.7 0.6 -1.75 Z')
    : P('M 0.75 -1.95 C 1.4 -1.75 2.1 -1.25 2.7 -0.75 C 2.62 -0.52 2.35 -0.5 2.1 -0.62 C 1.5 -0.95 0.95 -1.3 0.5 -1.55 Z');
  form(g, tail, flying ? [0.6, -2.15, 2.8, -1.35] : [0.5, -1.95, 2.7, -0.5], SPARROW.tail);
}

/** The sparrow sitting, feet gripping the perch at the origin. */
function sparrow(g) {
  sparrowTail(g, false);
  for (const [top, foot] of [[[-0.55, -1.05], [-0.7, 0]], [[-0.05, -1.0], [-0.12, 0]]]) {
    line(g, [top, [top[0] - 0.05, -0.45], foot], 0.075, SPARROW.leg);
    for (const a of [Math.PI - 0.15, -0.1]) hair(g, foot[0], foot[1], a, 0.32, 0.07, '#8a6654');
  }
  sparrowBody(g);
  sparrowWing(
    g,
    P('M -0.75 -3.05 C 0.15 -3.25 1.05 -2.85 1.6 -2.15 C 1.72 -1.85 1.5 -1.68 1.1 -1.78 C 0.3 -2.0 -0.4 -2.35 -0.75 -2.6 Z'),
    [-0.75, -3.25, 1.72, -1.68],
    [[-0.45, -2.55], [0.25, -2.45], [0.85, -2.1]],
    [0, 1, 2, 3].map((k) => [[-0.35 + k * 0.45, -3.0 + k * 0.08], [-0.1 + k * 0.45, -2.55], [0.3 + k * 0.42, -2.05]]),
  );
  sparrowHead(g);
}

/** The sparrow in flight with its wings raised in a V over its back, the far one behind. */
function sparrowUp(g) {
  spreadWing(g, 0.45, -3.0, -1.05, 2.7, 1.25, true);
  sparrowTail(g, true);
  sparrowBody(g);
  line(g, [[-0.4, -1.05], [0.15, -1.15]], 0.07, SPARROW.leg, 0.9);
  spreadWing(g, -0.15, -2.95, -1.3, 3.1, 1.35, false);
  sparrowHead(g);
}

/** The sparrow in flight with its wings swept down, the near one below its breast. */
function sparrowDown(g) {
  spreadWing(g, 0.5, -2.7, 0.75, 1.9, 1.0, true);
  sparrowTail(g, true);
  sparrowBody(g);
  line(g, [[-0.4, -1.05], [0.15, -1.15]], 0.07, SPARROW.leg, 0.9);
  spreadWing(g, -0.25, -2.55, 1.2, 2.7, 1.25, false);
  sparrowHead(g);
}

/** A honeybee hovering, seen from the side: clear wings raised, a fuzzy thorax and a striped golden body. */
function bee(g) {
  for (const [x, y, rx, ry, a, alpha] of [[0.55, -0.78, 0.85, 0.42, -0.3, 0.55], [0.15, -0.92, 1.0, 0.5, -0.55, 0.72]]) {
    g.save();
    g.globalAlpha = alpha;
    g.beginPath();
    g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
    const glass = g.createLinearGradient(x - rx, y - ry, x + rx, y + ry);
    glass.addColorStop(0, '#ffffff');
    glass.addColorStop(1, '#cfe2f2');
    g.fillStyle = glass;
    g.fill();
    g.restore();
    line(g, [[x - rx * 0.7 * Math.cos(a), y - rx * 0.7 * Math.sin(a)], [x, y + ry * 0.2], [x + rx * 0.7 * Math.cos(a), y + rx * 0.7 * Math.sin(a)]], 0.035, '#8fa6ba', 0.5);
  }
  for (const [x, a] of [[-0.55, 1.75], [-0.25, 1.6], [0.1, 1.45]]) line(g, [[x, 0.35], [x - 0.05, 0.6], [x + Math.cos(a) * 0.1, 0.85]], 0.06, '#3a2616', 0.85);
  const body = P('M -0.2 0.0 C -0.2 -0.5 0.35 -0.68 0.8 -0.6 C 1.3 -0.5 1.55 -0.15 1.5 0.15 C 1.45 0.5 1.0 0.68 0.5 0.62 C 0.05 0.55 -0.2 0.35 -0.2 0.0 Z');
  form(g, body, [-0.2, -0.68, 1.55, 0.68], { base: '#e3a42a', light: '#ffe08a', lightAt: [0.3, 0.2], shade: '#9a5f10' });
  g.save();
  g.clip(body);
  for (const x of [0.28, 0.78, 1.22]) {
    g.beginPath();
    g.ellipse(x, 0, 0.13, 0.8, 0.12, 0, Math.PI * 2);
    g.fillStyle = '#2e1d10';
    g.globalAlpha = 0.9;
    g.fill();
  }
  g.restore();
  const thorax = P('M -0.95 0.0 C -0.95 -0.4 -0.6 -0.55 -0.35 -0.52 C 0.0 -0.48 0.15 -0.2 0.12 0.05 C 0.08 0.35 -0.2 0.5 -0.48 0.48 C -0.78 0.45 -0.95 0.3 -0.95 0.0 Z');
  form(g, thorax, [-0.95, -0.55, 0.15, 0.5], { base: '#7a4e24', light: '#c99652', lightAt: [0.35, 0.25], shade: '#3e2614' });
  for (let k = 0; k < 9; k++) hair(g, -0.85 + k * 0.11, -0.42 - Math.sin(k) * 0.04, -1.9 + k * 0.12, 0.16, 0.05, '#e0b46a');
  const head = P('M -0.85 0.02 C -0.85 -0.3 -1.1 -0.4 -1.3 -0.36 C -1.55 -0.3 -1.65 -0.05 -1.6 0.15 C -1.55 0.35 -1.3 0.45 -1.1 0.38 C -0.9 0.32 -0.85 0.2 -0.85 0.02 Z');
  form(g, head, [-1.65, -0.4, -0.85, 0.45], { base: '#3a2616', light: '#6e5034', lightAt: [0.35, 0.25] });
  blush(g, -1.25, -0.15, 0.14, 0.18, '#1a100a', 0.9, 0.04);
  g.beginPath();
  g.arc(-1.3, -0.2, 0.05, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255, 255, 255, 0.85)';
  g.fill();
  for (const [dx, a] of [[0, -2.3], [0.12, -2.0]]) line(g, [[-1.4 + dx, -0.32], [-1.55 + dx + Math.cos(a) * 0.2, -0.55], [-1.75 + dx + Math.cos(a) * 0.35, -0.72]], 0.045, '#2e1d10');
}

/** Draws a critter larger than life about its origin; none casts a shadow. */
const sized = (draw, k) => Object.assign((g) => {
  g.save();
  g.scale(k, k);
  draw(g);
  g.restore();
}, { flat: true });

/** Every critter picture by name: the bee, and the sparrow sitting and in its two flying frames. */
export const CRITTER_PICTURES = {
  'critter-bee': sized(bee, SCALE.bee),
  'critter-sparrow': sized(sparrow, SCALE.sparrow),
  'critter-sparrow-up': sized(sparrowUp, SCALE.sparrow),
  'critter-sparrow-down': sized(sparrowDown, SCALE.sparrow),
};
