// The garden's floor tiles: flat pieces laid over a whole square, so neighbouring squares join into a path or a terrace.
// Each piece is drawn in the square's own u and v, so every stone, brick and plank lies in the grid's perspective.
import { rng, noise2, gouache, stroke, soft, dense } from './painter.js';
import { grid, tileOutline } from './ground.js';

/** A shape round a point of a square in its u and v: an ellipse pressed toward a square as `boxy` grows, its edge wandering. */
export function blob(u, v, a, b, ra, rb, seed, { amp = 0.1, count = 22, boxy = 2, turn = 0 } = {}) {
  const n = noise2(seed);
  const pts = [];
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2 + turn;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const k = 1 + (n(i * 0.7, 1) - 0.5) * amp * 2;
    pts.push(grid(u + a + Math.sign(c) * Math.abs(c) ** (2 / boxy) * ra * k, v + b + Math.sign(s) * Math.abs(s) ** (2 / boxy) * rb * k));
  }
  return pts;
}

/** A four-sided piece given by its corners in the square's u and v, drawn in a little toward its middle and nudged by hand. */
export function piece(u, v, corners, gap, r, wobble = 0.01) {
  const ma = corners.reduce((s, p) => s + p[0], 0) / corners.length;
  const mb = corners.reduce((s, p) => s + p[1], 0) / corners.length;
  return dense(
    corners.map(([a, b]) => {
      const l = Math.hypot(ma - a, mb - b) || 1;
      return grid(u + a + ((ma - a) / l) * gap + (r() - 0.5) * wobble, v + b + ((mb - b) / l) * gap + (r() - 0.5) * wobble);
    }),
    4,
  );
}

/** The corners of a box in the square's u and v. */
export const box = (a0, a1, b0, b1) => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];

/** A piece's own near edge a hair below it, so it reads as laid proud of its joints. */
export function lip(ctx, pts, colour, depth = 0.6) {
  gouache(ctx, pts.map(([x, y]) => [x, y + depth]), { base: colour });
}

/** Washes a square with its joint or bed colour, a touch over its edges so a path of them reads as one. */
function bedOf(ctx, u, v, seed, o) {
  gouache(ctx, dense(tileOutline(u, v, -0.4, seed), 3), { lightAt: [0.35, 0.3], lightSize: 0.8, rimWidth: 1.2, rimSoft: 0.8, rimAlpha: 0.35, ...o });
}

const pick = (r, list) => list[Math.floor(r() * list.length)];

/** Raked gravel: a warm sandy bed thick with small pebbles, its edge left ragged. */
function gravel(ctx, u, v) {
  const r = rng(1100 + u * 7 + v);
  bedOf(ctx, u, v, 1101 + u * 7 + v, { base: '#c8b48c', light: '#e8dab6', rim: '#8f7b57', mottle: ['#d6c49e', '#ad9970'], mottleSize: 3, seed: 1102 });
  const stones = [];
  for (let k = 0; k < 150; k++) stones.push([0.03 + r() * 0.94, 0.03 + r() * 0.94, 0.018 + r() * 0.022]);
  stones.sort((p, q) => p[0] + p[1] - q[0] - q[1]);
  for (const [a, b, s] of stones) {
    const [x, y] = grid(u + a, v + b);
    soft(ctx, x + 0.15, y + 0.35, s * 30, s * 16, '#6c5a3e', 0.35, 0.15);
    const c = pick(r, ['#efe6d2', '#d9cfbd', '#b9b1a3', '#a39a8a', '#c9a979', '#8f8f8c']);
    gouache(ctx, blob(u, v, a, b, s, s, 1200 + Math.floor(r() * 400), { count: 10, amp: 0.18 }), { base: c, light: '#fffaf0', lightAt: [0.35, 0.25], lightSize: 0.6, lightAlpha: 0.7 });
  }
}

/** Three flat stepping stones set in the lawn along the square, the grass left to grow round them. */
function steppingStones(ctx, u, v) {
  const r = rng(1300 + u * 7 + v);
  const STONES = [
    [0.3, 0.32, 0.2, 0.17, 0.4],
    [0.68, 0.62, 0.21, 0.18, 1.3],
    [0.24, 0.76, 0.1, 0.09, 2.1],
    [0.78, 0.2, 0.08, 0.07, 0.7],
  ];
  STONES.forEach(([a, b, ra, rb, turn], i) => {
    const seed = 1310 + i + u * 7 + v;
    const pts = blob(u, v, a, b, ra, rb, seed, { amp: 0.12, boxy: 2.6, turn });
    // the bare earth trodden round each stone, then the stone a hair proud of it
    gouache(ctx, blob(u, v, a, b + 0.01, ra + 0.035, rb + 0.035, seed + 50, { amp: 0.1, turn }), { base: '#6f7a3c', rim: '#4b5a28', rimWidth: 1, rimSoft: 0.7, rimAlpha: 0.5 });
    lip(ctx, pts, '#6c6658', 0.8);
    gouache(ctx, pts, { base: pick(r, ['#c4bdad', '#bcb6a8', '#cbbfa6']), light: '#f1ece0', lightAt: [0.35, 0.25], lightSize: 0.75, rim: '#787060', rimWidth: 1, rimSoft: 0.5, rimAlpha: 0.55, mottle: ['#d4cebf', '#a29b8b'], mottleSize: 2.4, seed });
  });
  // grass blades leaning over the stones' edges
  for (let k = 0; k < 18; k++) {
    const [a, b] = pick(r, STONES);
    const t = r() * Math.PI * 2;
    const [x, y] = grid(u + a + Math.cos(t) * 0.2, v + b + Math.sin(t) * 0.17);
    stroke(ctx, [[x, y], [x + (r() - 0.5) * 1.2, y - 1.4 - r()]], pick(r, ['#5d9a35', '#82bd4b']), 0.55, 0.9);
  }
}

/** Grey granite setts in rows, each rounded by wear, in dark sand. */
function cobbles(ctx, u, v) {
  const r = rng(1400 + u * 7 + v);
  bedOf(ctx, u, v, 1401 + u * 7 + v, { base: '#6e6658', light: '#8a8170', rim: '#4a4438' });
  const n = 4;
  for (let j = 0; j < n; j++) {
    const shift = j % 2 ? 0.5 / n : 0;
    for (let i = -1; i <= n; i++) {
      const a0 = i / n + shift;
      const a1 = a0 + 1 / n;
      if (a1 <= 0.001 || a0 >= 0.999) continue;
      const [lo, hi] = [Math.max(0, a0), Math.min(1, a1)];
      const seed = 1410 + j * 9 + i + u * 7 + v;
      const pts = blob(u, v, (lo + hi) / 2, (j + 0.5) / n, (hi - lo) / 2 - 0.02, 0.5 / n - 0.02, seed, { boxy: 3.4, amp: 0.06 });
      lip(ctx, pts, '#4d4c4c', 0.7);
      gouache(ctx, pts, { base: pick(r, ['#9a9fa6', '#8d939b', '#a7a8a6', '#9b958b']), light: '#d9dde2', lightAt: [0.32, 0.22], lightSize: 0.7, lightAlpha: 0.8, rim: '#5b5f66', rimWidth: 0.8, rimSoft: 0.4, rimAlpha: 0.55, mottle: ['#b1b5ba', '#80858d'], mottleSize: 1.8, seed });
    }
  }
}

/** Terracotta bricks in a basket weave: pairs laid one way, then the other, on pale mortar. */
function bricks(ctx, u, v) {
  const r = rng(1500 + u * 7 + v);
  bedOf(ctx, u, v, 1501 + u * 7 + v, { base: '#d8c9ad', light: '#efe3cb', rim: '#9a8a6c' });
  const n = 4;
  const c = 1 / n;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const across = (i + j + u + v) % 2 === 0;
      for (let k = 0; k < 2; k++) {
        const corners = across
          ? box(i * c, (i + 1) * c, j * c + (k * c) / 2, j * c + ((k + 1) * c) / 2)
          : box(i * c + (k * c) / 2, i * c + ((k + 1) * c) / 2, j * c, (j + 1) * c);
        const pts = piece(u, v, corners, 0.014, r);
        lip(ctx, pts, '#7a3418', 0.55);
        const tone = pick(r, [
          { base: '#b4552f', light: '#d97c4e', mottle: ['#c4643a', '#9a4425'] },
          { base: '#a64a2a', light: '#c96b43', mottle: ['#b55833', '#8c3c20'] },
          { base: '#c06238', light: '#e08b5c', mottle: ['#cf7146', '#a14d2c'] },
        ]);
        gouache(ctx, pts, { ...tone, lightAt: [0.3, 0.25], lightSize: 0.8, lightAlpha: 0.6, rim: '#6f2d14', rimWidth: 0.6, rimSoft: 0.3, rimAlpha: 0.5, mottleSize: 1.6, seed: 1510 + i + j * 5 + k });
      }
    }
  }
}

/** A deck of oak planks running along the square, with the dark of the gaps between and a nail at each end. */
function deck(ctx, u, v) {
  const r = rng(1600 + u * 7 + v);
  // the boards' own thickness along the near edges, then the gaps under them
  lip(ctx, dense(tileOutline(u, v, 0.1, 1601 + u * 7 + v), 3), '#5b3a1e', 1.4);
  gouache(ctx, dense(tileOutline(u, v, 0.1, 1601 + u * 7 + v), 3), { base: '#3f2814' });
  const n = 5;
  for (let j = 0; j < n; j++) {
    const pts = piece(u, v, box(0.01, 0.99, j / n, (j + 1) / n), 0.012, r, 0.004);
    const tone = pick(r, [
      { base: '#b97c45', light: '#ddaa6e', mottle: ['#c98d54', '#a06633'] },
      { base: '#ad7140', light: '#d39d63', mottle: ['#bd814c', '#935b2d'] },
      { base: '#c38851', light: '#e6b67b', mottle: ['#d39a60', '#a8703c'] },
    ]);
    gouache(ctx, pts, { ...tone, lightAt: [0.25, 0.3], lightSize: 0.9, lightAlpha: 0.55, rim: '#6b4220', rimWidth: 0.6, rimSoft: 0.3, rimAlpha: 0.55, mottleSize: 2, seed: 1610 + j });
    // the grain, running the board's length
    for (let k = 0; k < 3; k++) {
      const b = (j + 0.2 + r() * 0.6) / n;
      const a0 = r() * 0.3;
      const a1 = a0 + 0.35 + r() * 0.35;
      stroke(ctx, [grid(u + a0, v + b), grid(u + (a0 + a1) / 2, v + b + (r() - 0.5) * 0.02), grid(u + a1, v + b)], '#7d4f27', 0.3, 0.45);
    }
    for (const a of [0.06, 0.94]) {
      const [x, y] = grid(u + a, v + (j + 0.5) / n);
      soft(ctx, x, y, 0.3, 0.2, '#3a2512', 0.9, 0.02);
    }
  }
}

/** Where each stone of a crazy paving lies on its square, as corners in u and v. */
const CRAZY = [
  [[0, 0], [0.56, 0], [0.48, 0.42], [0, 0.5]],
  [[0.56, 0], [1, 0], [1, 0.36], [0.48, 0.42]],
  [[0, 0.5], [0.48, 0.42], [0.62, 0.72], [0.4, 1], [0, 1]],
  [[0.48, 0.42], [1, 0.36], [1, 0.68], [0.62, 0.72]],
  [[0.62, 0.72], [1, 0.68], [1, 1], [0.4, 1]],
];

/** Warm sandstone laid as crazy paving: big uneven slabs with moss in the joints. */
function flagstones(ctx, u, v) {
  const r = rng(1700 + u * 7 + v);
  bedOf(ctx, u, v, 1701 + u * 7 + v, { base: '#71804a', light: '#8e9d5c', rim: '#4b5730', mottle: ['#7f8f52', '#5f6d3c'], mottleSize: 3, seed: 1702 });
  CRAZY.forEach((corners, i) => {
    const pts = piece(u, v, corners, 0.022, r, 0.02);
    lip(ctx, pts, '#7d6446', 0.7);
    const tone = pick(r, [
      { base: '#d9b98a', light: '#f3dcb3', mottle: ['#e4c79b', '#c09d6c'] },
      { base: '#d1a983', light: '#eccaa5', mottle: ['#dcb792', '#b48d67'] },
      { base: '#e0c79c', light: '#f7e6c4', mottle: ['#ead5ad', '#c8ad80'] },
    ]);
    gouache(ctx, pts, { ...tone, lightAt: [0.3, 0.25], lightSize: 0.8, lightAlpha: 0.6, rim: '#8a6c48', rimWidth: 0.8, rimSoft: 0.4, rimAlpha: 0.55, mottleSize: 2.4, seed: 1710 + i + u + v });
  });
  for (let k = 0; k < 6; k++) {
    const [a, b] = pick(r, [[0.5, 0.21], [0.25, 0.46], [0.74, 0.39], [0.55, 0.86], [0.81, 0.7]]);
    const [x, y] = grid(u + a + (r() - 0.5) * 0.08, v + b + (r() - 0.5) * 0.08);
    soft(ctx, x, y, 0.9, 0.45, '#5f8a35', 0.8, 0.15);
  }
}

/** A glazed tile's flower: four petals and a heart, in the tile's u and v. */
function flower(ctx, u, v, a, b, s, petal, heart, seed) {
  for (let k = 0; k < 4; k++) {
    const t = (k / 4) * Math.PI * 2 + Math.PI / 4;
    gouache(ctx, blob(u, v, a + Math.cos(t) * s * 0.5, b + Math.sin(t) * s * 0.5, s * 0.36, s * 0.36, seed + k, { count: 14, amp: 0.06 }), { base: petal });
  }
  gouache(ctx, blob(u, v, a, b, s * 0.22, s * 0.22, seed + 9, { count: 12, amp: 0.05 }), { base: heart });
}

/** Glazed tiles in cobalt and white, each with a four-petalled flower, set in white grout with a gloss on the glaze. */
function blueTiles(ctx, u, v) {
  const r = rng(1800 + u * 7 + v);
  bedOf(ctx, u, v, 1801 + u * 7 + v, { base: '#ece6d6', light: '#fffaf0', rim: '#a59d8a' });
  const n = 3;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const blue = (u * n + i + v * n + j) % 2 === 0;
      const pts = piece(u, v, box(i / n, (i + 1) / n, j / n, (j + 1) / n), 0.012, r, 0.004);
      lip(ctx, pts, blue ? '#1d3f73' : '#a9a493', 0.5);
      gouache(ctx, pts, blue
        ? { base: '#2e62ad', light: '#5d8fd6', lightAt: [0.3, 0.25], lightSize: 0.8, lightAlpha: 0.7, rim: '#1c3e75', rimWidth: 0.8, rimSoft: 0.3, rimAlpha: 0.6 }
        : { base: '#f4f0e4', light: '#ffffff', lightAt: [0.3, 0.25], lightSize: 0.8, lightAlpha: 0.7, rim: '#aaa28c', rimWidth: 0.6, rimSoft: 0.3, rimAlpha: 0.5 });
      const [a, b] = [(i + 0.5) / n, (j + 0.5) / n];
      flower(ctx, u, v, a, b, 0.42 / n, blue ? '#f4f0e4' : '#2e62ad', blue ? '#3fb5b0' : '#e0a030', 1820 + i * 3 + j);
      // the gloss: a soft streak of light across the glaze
      const [x, y] = grid(u + a - 0.08, v + b - 0.1);
      soft(ctx, x, y, 2.2, 0.7, '#ffffff', 0.35, 0.5);
    }
  }
}

/**
 * A mosaic of small stones: an eight-pointed star of terracotta round a golden heart, on cream, in a ring of turquoise
 * with a cobalt border, each tessera cut a little unevenly.
 */
function mosaic(ctx, u, v) {
  const r = rng(1900 + u * 7 + v);
  bedOf(ctx, u, v, 1901 + u * 7 + v, { base: '#a89e8a', light: '#c7bfac', rim: '#6d6553' });
  const n = 12;
  const colourAt = (a, b) => {
    const dx = a - 0.5;
    const dy = b - 0.5;
    const edge = Math.max(Math.abs(dx), Math.abs(dy));
    if (edge > 0.42) return ['#2c5aa0', '#3466b0', '#28508f'];
    const d = Math.hypot(dx, dy);
    const t = Math.atan2(dy, dx);
    if (d < 0.09) return ['#e8b23a', '#f0c34e', '#d9a02c'];
    const star = 0.22 + 0.11 * Math.abs(Math.cos(t * 4)) ** 3;
    if (d < star) return ['#b8532f', '#c96440', '#a8472a'];
    if (d > 0.33 && d < 0.4) return ['#3fb0a6', '#4cc0b5', '#349d94'];
    return ['#efe7d3', '#f6efdd', '#e4dbc4'];
  };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n;
      const b = (j + 0.5) / n;
      const pts = piece(u, v, box(i / n, (i + 1) / n, j / n, (j + 1) / n), 0.009, r, 0.012);
      gouache(ctx, pts, { base: pick(r, colourAt(a, b)), light: '#ffffff', lightAt: [0.3, 0.25], lightSize: 0.7, lightAlpha: 0.25 });
    }
  }
  // a soft light over the whole, as stone set in a floor catches the sky
  const [x, y] = grid(u + 0.35, v + 0.3);
  soft(ctx, x, y, 8, 3.4, '#fffaf0', 0.18, 2);
}

/** Every tile's painter by its key, in the order of shared garden-tiles.ts. */
export const TILE_PAINTERS = { gravel, steppingStones, cobbles, bricks, deck, flagstones, blueTiles, mosaic };
