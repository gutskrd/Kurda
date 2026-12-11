// The garden's looks a learner can choose: each one repaints the hill's grass, the sky, the clouds and the sea of cloud,
// and sets its own scenery round the garden (scenery.js). The default is the green hill of summer, and leaving a field
// out keeps its paint.
import { gouache, soft, wobblyEllipse, rng } from './painter.js';
import {
  AMETHYST, ICE, MERINGUE, ROSE, SNOWSTONE, bushAt, crystals, drift, fireflies, glint, gumdrop, lantern, lavaCracks, leafHeap, lollipop, narcissus, rock,
  shard, snowOn, tint, treeAt,
} from './scenery.js';

/** Where a look's trees stand: pockets behind the garden's far edges, the hill's two sides, and its two front corners. */
const BACK = [[78, 196, 0.5], [118, 190, 0.42], [282, 196, 0.5], [244, 190, 0.42]];
const SIDES = [[20, 304, 0.6], [8, 338, 0.52], [340, 304, 0.6], [352, 338, 0.52]];
const CORNERS = [[34, 414, 0.5], [326, 414, 0.5]];
/** Low pockets of the front slope, between the stones, the hut, the stall and the apple tree. */
const POCKETS = [[58, 368], [300, 330], [222, 428], [128, 432], [240, 400], [44, 300], [316, 300]];

/** Stands things back to front, so the nearer cover the farther. */
function inOrder(ctx, items) {
  for (const [, paint] of items.sort((a, b) => a[0] - b[0])) paint(ctx);
}

const trees = (spots, kind, after) => spots.map(([x, y, s]) => [y, (ctx) => treeAt(ctx, kind, x, y, s, after)]);

/** Stars over the night sky, a few with a cross of light, and a crescent moon to the right of the great cloud. */
function stars(ctx) {
  const r = rng(937);
  for (let i = 0; i < 150; i++) {
    const x = r() * 360;
    const y = r() * 250;
    const s = 0.22 + r() ** 3 * 0.85;
    soft(ctx, x, y, s, s, r() < 0.8 ? '#fffbe8' : '#cfe0ff', 0.45 + (1 - y / 250) * 0.5, 0.1);
    if (s > 0.9) glint(ctx, x, y, s * 1.2);
  }
  const [mx, my, mr] = [272, 104, 9];
  soft(ctx, mx, my, mr * 2.6, mr * 2.6, '#9fb0e0', 0.22, 4);
  const c = document.createElement('canvas');
  c.width = ctx.canvas.width;
  c.height = ctx.canvas.height;
  const g = c.getContext('2d');
  g.setTransform(ctx.getTransform());
  gouache(g, wobblyEllipse(mx, my, mr, mr, 941, 0.01, 48), { base: '#fff4cc', light: '#fffdf0', lightAt: [0.3, 0.35], lightSize: 0.7, rimAlpha: 0 });
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.arc(mx + mr * 0.55, my - mr * 0.3, mr * 0.92, 0, Math.PI * 2);
  g.fill();
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(c, 0, 0);
  ctx.restore();
}

const SUMMER = {
  grass: [[0, [38, 92, 40]], [0.25, [56, 124, 45]], [0.42, [86, 156, 50]], [0.58, [124, 186, 58]], [0.72, [162, 208, 72]], [0.86, [196, 224, 98]], [1, [226, 238, 146]]],
  sky: ['#1592c3', '#1a9ccb', '#62b5da', '#a9d0e2'],
  horizonHaze: '#a9d0e2',
  mist: '#aed0e2',
  seaHaze: '#bcd9e8',
  beyond: ['#d6e9f2', 0.14],
  grid: '#f7fbe2',
  shade: '#1f4a1d',
  ring: { base: ['#c9c2b0', '#b2ab99'], light: '#f1ecdf', rim: '#7c7565' },
  flower: (roll) => (roll < 0.6 ? ['#fffdf2', '#f2b928'] : roll < 0.8 ? ['#f48fb5', '#fff3c4'] : ['#f6d548', '#fff3c4']),
};

export const THEMES = {
  default: SUMMER,

  // Newroz: almond trees in blossom with their petals fallen round them, narcissus in clumps, the grass fresh
  spring: {
    ...SUMMER,
    grass: [[0, [40, 110, 60]], [0.25, [58, 146, 66]], [0.42, [88, 178, 74]], [0.58, [126, 204, 86]], [0.72, [164, 224, 104]], [0.86, [198, 238, 136]], [1, [232, 248, 184]]],
    sky: ['#2a9fd0', '#3aa9d6', '#86c6e4', '#cfe6ee'],
    beyond: ['#f6b2cc', 0.45],
    bushes: ['#f7b6cf', 0.35],
    drift: 0.5,
    flower: (roll) => (roll < 0.5 ? ['#fffdf4', '#f5a623'] : roll < 0.8 ? ['#f7a8c8', '#fff3c4'] : ['#b99ae8', '#fff3c4']),
    hill(ctx, h) {
      const spots = [...BACK, ...SIDES, ...CORNERS];
      h.clipped(() => {
        const r = rng(5101);
        for (const [x, y, s] of spots) {
          for (let i = 0; i < 46; i++) soft(ctx, x + (r() - 0.5) * 40 * s, y + (r() - 0.3) * 10 * s, 0.75 * s, 0.5 * s, r() < 0.8 ? '#f6a6c6' : '#ffffff', 0.95, 0.1);
        }
      });
      inOrder(ctx, [
        ...trees(spots, 'almond'),
        ...POCKETS.map(([x, y], i) => [y, (g) => narcissus(g, x, y, h.near(y) * 0.95, 5200 + i)]),
        ...POCKETS.slice(0, 5).map(([x, y], i) => [y + 4, (g) => narcissus(g, x + 9, y + 5, h.near(y) * 0.8, 5300 + i)]),
      ]);
    },
  },

  // autumn: trees turned gold and rust, raked heaps of their leaves, the grass gone to straw
  autumn: {
    ...SUMMER,
    grass: [[0, [70, 64, 30]], [0.25, [104, 92, 38]], [0.42, [140, 120, 46]], [0.58, [176, 148, 58]], [0.72, [200, 170, 74]], [0.86, [220, 192, 106]], [1, [238, 216, 152]]],
    sky: ['#2f88b8', '#4194c0', '#93bcd0', '#e2d6bf'],
    horizonHaze: '#d9cdb4',
    mist: '#c9cfcb',
    seaHaze: '#e0d4bd',
    cloud: [[-1, [128, 150, 172]], [-0.5, [148, 166, 182]], [-0.15, [174, 186, 194]], [0.15, [204, 208, 206]], [0.4, [228, 226, 218]], [0.65, [244, 238, 226]], [1, [252, 248, 238]]],
    beyond: ['#e08a3c', 0.5],
    bushes: ['#d9772b', 0.45],
    grid: '#fff1cf',
    shade: '#4a3a16',
    drift: 0.66,
    flower: (roll) => (roll < 0.5 ? ['#f2c14e', '#fff3c4'] : roll < 0.8 ? ['#e08a3c', '#fff3c4'] : ['#fffdf2', '#f2b928']),
    hill(ctx, h) {
      inOrder(ctx, [
        ...trees([...BACK, SIDES[0], SIDES[2], ...CORNERS], 'autumn'),
        ...trees([SIDES[1], SIDES[3]], 'pine'),
        ...POCKETS.slice(0, 5).map(([x, y], i) => [y, (g) => leafHeap(g, x, y, h.near(y) * 0.8, 5400 + i)]),
      ]);
    },
  },

  // winter: pines heavy with snow, boulders capped white, drifts banked against them
  winter: {
    ...SUMMER,
    grass: [[0, [124, 144, 172]], [0.25, [152, 172, 198]], [0.42, [182, 200, 220]], [0.58, [206, 220, 234]], [0.72, [224, 234, 244]], [0.86, [238, 244, 250]], [1, [251, 253, 255]]],
    sky: ['#5f95c2', '#77a6cc', '#aac6dc', '#dce6ee'],
    horizonHaze: '#d8e2ea',
    mist: '#d4dfe8',
    seaHaze: '#e2e9ef',
    cloud: [[-1, [146, 162, 184]], [-0.5, [164, 178, 196]], [-0.15, [186, 198, 212]], [0.15, [210, 218, 228]], [0.4, [230, 235, 241]], [0.65, [243, 246, 249]], [1, [252, 253, 254]]],
    beyond: ['#eef4fa', 0.25],
    far: (c) => snowOn(c, 2),
    bushes: ['#ffffff', 0.15],
    stones: ['#ffffff', 0.35],
    grid: '#8fa9c6',
    shade: '#4a5f7e',
    ring: { base: ['#aab4c2', '#98a3b3'], light: '#ffffff', rim: '#66748a' },
    drift: 0.9,
    flower: () => ['#ffffff', '#dfe8f4'],
    hill(ctx, h) {
      const snowy = (c) => snowOn(c, 2.6);
      inOrder(ctx, [
        ...trees([...BACK, ...SIDES, ...CORNERS, [100, 200, 0.36], [262, 200, 0.36]], 'pine', snowy),
        ...[POCKETS[0], POCKETS[1], POCKETS[3], POCKETS[4]].map(([x, y], i) => [y, (g) => {
          drift(g, x + 4, y + 1.5, 9 * h.near(y), 5500 + i);
          rock(g, x, y, 5 * h.near(y), 3 * h.near(y), 5510 + i, SNOWSTONE);
        }]),
        ...[POCKETS[2], POCKETS[5], POCKETS[6]].map(([x, y], i) => [y, (g) => drift(g, x, y, 11 * h.near(y), 5520 + i)]),
      ]);
    },
  },

  // cotton candy: floss trees on white sticks, lollipops and gumdrops, meringue rocks, a pink hill under pink clouds
  candy: {
    ...SUMMER,
    grass: [[0, [190, 104, 152]], [0.25, [216, 132, 176]], [0.42, [236, 158, 196]], [0.58, [246, 182, 210]], [0.72, [250, 202, 224]], [0.86, [253, 220, 234]], [1, [255, 238, 245]]],
    sky: ['#8cc2ec', '#a7cff0', '#e2c4e6', '#fbd8e6'],
    horizonHaze: '#f6d2e2',
    mist: '#f1cfe0',
    seaHaze: '#f7d9e8',
    cloud: [[-1, [214, 150, 196]], [-0.5, [226, 168, 206]], [-0.15, [238, 190, 218]], [0.15, [246, 210, 230]], [0.4, [251, 226, 238]], [0.65, [254, 238, 245]], [1, [255, 248, 251]]],
    sea: [[-1, [176, 196, 236]], [-0.5, [192, 208, 240]], [-0.15, [212, 222, 244]], [0.15, [232, 230, 246]], [0.4, [246, 236, 246]], [0.65, [252, 244, 250]], [1, [255, 252, 253]]],
    beyond: ['#f7a8cf', 0.55],
    bushes: ['#c9a8f0', 0.5],
    grid: '#ffffff',
    shade: '#8a3a6a',
    ring: { base: ['#ffffff', '#f3e3ee'], light: '#ffffff', rim: '#c98ab0' },
    drift: 0.7,
    flower: (roll) => (roll < 0.5 ? ['#ffffff', '#ff9ec7'] : roll < 0.8 ? ['#9fe3c9', '#ffffff'] : ['#fff1a6', '#ff9ec7']),
    hill(ctx, h) {
      const pink = ['#e2588e', '#ffd0e2', '#ff8ab6'];
      const blue = ['#4a86d8', '#d8ecff', '#8ec2ff'];
      const mint = ['#3aa88a', '#d8fff0', '#8ee6c8'];
      const drops = [[0, 0, '#ff8ab6', '#ffd0e2'], [7, 2, '#8ee6c8', '#e0fff4'], [-6, 3, '#fff08a', '#fffbe0'], [2, 5, '#b48cff', '#efe4ff']];
      const at = (i) => [POCKETS[i][0], POCKETS[i][1], h.near(POCKETS[i][1])];
      inOrder(ctx, [
        ...BACK.map(([x, y, s], i) => [y, (g) => treeAt(g, i % 2 ? 'candyBlue' : 'candyPink', x, y, s)]),
        ...[...SIDES, ...CORNERS].map(([x, y, s], i) => [y, (g) => treeAt(g, i % 2 ? 'candyPink' : 'candyBlue', x, y, s)]),
        ...[[0, pink], [1, blue], [4, mint]].map(([i, colours]) => {
          const [x, y, k] = at(i);
          return [y, (g) => lollipop(g, x, y, k * 0.85, colours)];
        }),
        ...[2, 3].flatMap((i) => {
          const [x, y, k] = at(i);
          return drops.map(([dx, dy, c, l]) => [y + dy, (g) => gumdrop(g, x + dx * k * (i === 2 ? -1 : 1), y + dy, k * 0.72, c, l)]);
        }),
        ...[5, 6].map((i) => {
          const [x, y, k] = at(i);
          return [y, (g) => rock(g, x, y, 6 * k, 4 * k, 5600 + i, MERINGUE)];
        }),
      ]);
    },
  },

  // a volcano's flank: dark basalt split by cracks with lava glowing down in them, under an ember sky and smoke
  volcano: {
    ...SUMMER,
    grass: [[0, [26, 18, 22]], [0.25, [42, 30, 34]], [0.42, [60, 44, 44]], [0.58, [80, 60, 56]], [0.72, [102, 78, 68]], [0.86, [126, 98, 82]], [1, [154, 124, 102]]],
    sky: ['#25101f', '#481828', '#a33a2c', '#ee8a3e'],
    horizonHaze: '#c8573a',
    mist: '#9e4a3c',
    seaHaze: '#8a3a32',
    cloud: [[-1, [62, 38, 52]], [-0.5, [86, 50, 60]], [-0.15, [120, 64, 66]], [0.15, [166, 88, 72]], [0.4, [208, 120, 84]], [0.65, [236, 160, 104]], [1, [250, 204, 150]]],
    sea: [[-1, [58, 38, 48]], [-0.5, [78, 50, 56]], [-0.15, [104, 64, 64]], [0.15, [138, 82, 72]], [0.4, [176, 108, 84]], [0.65, [212, 140, 102]], [1, [238, 180, 136]]],
    beyond: ['#1a0e10', 0.7],
    bushes: ['#24140f', 0.72],
    stones: ['#2a1a1a', 0.45],
    grid: '#ff9a6a',
    shade: '#0c0608',
    ring: { base: ['#4a3a38', '#3a2e2c'], light: '#8a6a5a', rim: '#1a1010' },
    flower: (roll) => (roll < 0.5 ? ['#ff9a3c', '#fff0b0'] : roll < 0.8 ? ['#ff5a1f', '#ffd56a'] : ['#ffd56a', '#fff8d8']),
    hill: (ctx, h) => h.clipped(() => lavaCracks(ctx, h, 907)),
  },

  // ice-blue grass swirled with lilac, and clusters of crystal grown up out of it
  diamond: {
    ...SUMMER,
    grass: [[0, [70, 94, 150]], [0.25, [96, 130, 186]], [0.42, [128, 168, 214]], [0.58, [166, 202, 234]], [0.72, [196, 224, 246]], [0.86, [222, 240, 252]], [1, [246, 252, 255]]],
    alt: [[0, [92, 78, 150]], [0.25, [120, 104, 182]], [0.42, [152, 136, 210]], [0.58, [184, 170, 230]], [0.72, [208, 196, 242]], [0.86, [228, 220, 250]], [1, [246, 242, 255]]],
    sky: ['#4a5cb4', '#6a82cc', '#b2c0ea', '#e6eafa'],
    horizonHaze: '#d8def6',
    mist: '#d2d8f2',
    seaHaze: '#e0e4f8',
    cloud: [[-1, [150, 156, 214]], [-0.5, [168, 174, 224]], [-0.15, [190, 196, 234]], [0.15, [212, 216, 242]], [0.4, [232, 234, 248]], [0.65, [244, 245, 252]], [1, [253, 253, 255]]],
    beyond: ['#cfe0ff', 0.6],
    bushes: ['#bcd6ff', 0.55],
    grid: '#ffffff',
    shade: '#2c3a78',
    ring: { base: ['#e6f2ff', '#cfe0f6'], light: '#ffffff', rim: '#7a92c8' },
    flower: (roll) => (roll < 0.4 ? ['#ffffff', '#8ff0ff'] : roll < 0.7 ? ['#8ff0ff', '#ffffff'] : ['#ffc2f0', '#ffffff']),
    hill(ctx, h) {
      const spots = [[36, 300], [66, 352], [112, 412], [300, 300], [326, 352], [248, 418], [206, 446], [20, 380], [344, 400], [150, 440], [60, 268], [300, 268], [226, 396], [100, 370], [290, 390]];
      const hues = [ICE, ICE, AMETHYST, ICE, ROSE];
      const items = spots.filter(([x, y]) => h.free(x, y, 8) && h.onHill(x, y)).map(([x, y], i) => [y, (g) => crystals(g, x, y, h.near(y) * 1.1, 913 + i, hues[i % hues.length])]);
      // single shards out in the grass between the clusters
      const r = rng(919);
      for (let tries = 0, n = 0; tries < 300 && n < 10; tries++) {
        const x = 8 + r() * 344;
        const y = 290 + r() * 156;
        if (!h.free(x, y, 5) || !h.onHill(x, y) || spots.some(([sx, sy]) => Math.hypot(x - sx, (y - sy) * 1.8) < 26)) continue;
        const pal = hues[n % hues.length];
        items.push([y, (g) => shard(g, x, y, h.near(y) * 0.75, 931 + n, pal)]);
        n++;
      }
      inOrder(ctx, items);
    },
  },

  // a clear night: trees under the moon, lanterns along the stones, fireflies about the bushes and the stars out
  night: {
    ...SUMMER,
    grass: [[0, [12, 30, 44]], [0.25, [20, 48, 58]], [0.42, [30, 68, 72]], [0.58, [44, 90, 86]], [0.72, [60, 112, 102]], [0.86, [86, 136, 124]], [1, [120, 164, 148]]],
    sky: ['#0a1230', '#141f48', '#2a386c', '#55669a'],
    horizonHaze: '#3a4a7a',
    mist: '#34446e',
    seaHaze: '#3c4c7c',
    cloud: [[-1, [34, 46, 84]], [-0.5, [46, 60, 100]], [-0.15, [64, 80, 120]], [0.15, [90, 106, 146]], [0.4, [122, 138, 176]], [0.65, [158, 172, 206]], [1, [200, 212, 236]]],
    sea: [[-1, [40, 52, 92]], [-0.5, [54, 68, 108]], [-0.15, [72, 88, 128]], [0.15, [98, 114, 154]], [0.4, [128, 144, 182]], [0.65, [162, 176, 208]], [1, [198, 210, 234]]],
    beyond: ['#0a1230', 0.5],
    bushes: ['#0a1a34', 0.5],
    stones: ['#0a1640', 0.45],
    grid: '#9fc0d8',
    shade: '#04080f',
    ring: { base: ['#6a7690', '#5a6680'], light: '#a8b8d8', rim: '#2a3450' },
    drift: 0.8,
    flower: (roll) => (roll < 0.6 ? ['#c8d8ff', '#ffffff'] : ['#8fa4d8', '#dfe8ff']),
    sky2: stars,
    hill(ctx, h) {
      const dusk = (c) => tint(c, '#0a1a34', 0.5);
      inOrder(ctx, [
        ...trees([...BACK, ...SIDES, ...CORNERS], 'night'),
        ...[[152, 350], [208, 374], [150, 400], [214, 428]].map(([x, y]) => [y, (g) => lantern(g, x, y, h.near(y) * 0.75)]),
        ...[POCKETS[0], POCKETS[1]].flatMap(([x, y], i) => [
          [y, (g) => bushAt(g, x, y, 0.7, 81 + i, dusk)],
          [y + 1, (g) => fireflies(g, x, y - 4, 0.9, 6100 + i, 6)],
        ]),
      ]);
    },
  },
};

export const THEME_NAMES = Object.keys(THEMES);
