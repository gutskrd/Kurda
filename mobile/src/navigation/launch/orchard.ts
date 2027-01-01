import { APPLE_VIEW, BOUGH_LEAVES, BOUGH_TWIG } from '@kurda/shared';
import { SPLASH_LEAN } from './splash';
import { track, type Track } from './track';

/**
 * How the app opens on the lesson road's own scene, drawn big: the deer on the icon draws back out of his picture, an apple
 * bough swings in from the page's edge, Hevalo peeks out from behind it, leans down to the apple and takes one bite, and
 * the name comes in on that bite. All of it is worked out here as tracks over one clock, so the scene runs beside the
 * app's own start and never waits for it. Pure, so it is tested without a screen.
 */

/** The scene's beats, in milliseconds from the first frame. */
export const ORCHARD = {
  /** The splash picture gives way to one that can move; its deer looks in a little more and draws back out, and the empty picture goes. */
  wake: 20,
  woken: 90,
  duck: 90,
  ducked: 440,
  gone: 600,
  /** The bough swings in. */
  bough: 170,
  /** He peeks out behind it, sees the apple, then leans down to it. */
  peek: 470,
  look: 640,
  lean: 900,
  /** His teeth close on the apple, and the name comes in. */
  bite: 1380,
  name: 1410,
  slogan: 1640,
  /** The scene is told, and the app may take over. */
  told: 2250,
  /** Nothing moves any more. */
  end: 2700,
} as const;

/** Hevalo in the scene, in its points: his half drawing's height, and the middle of its foot, which he leans about. */
export const ACTOR = { high: 157, x: -34, y: 148, lean: 47 } as const;

export interface Orchard {
  width: number;
  height: number;
  /** The scene's scale, and how far down the page its top is. */
  scale: number;
  top: number;
  /** The lettering's size, and the line it stands on. */
  size: number;
  line: number;
  /** The splash picture's tile. */
  tile: number;
}

/** How wide the scene is, and how far it reaches from its highest leaf to where the name starts, in its points. */
const SCENE = { wide: 122, above: 10, name: 146 } as const;

/** Where everything stands on a page this big. `splash` is the tile's side in the splash picture. */
export function orchardOf(width: number, height: number, splash: number): Orchard {
  const size = Math.round(Math.min(76, width * 0.18));
  const lettering = size * 1.5;
  const scale = Math.min(width / SCENE.wide, (height * 0.92 - lettering) / (SCENE.above + SCENE.name));
  const top = Math.round((height - (SCENE.above + SCENE.name) * scale - lettering) / 2 + SCENE.above * scale);
  return { width, height, scale, top, size, line: Math.round(top + SCENE.name * scale + size * 0.9), tile: splash };
}

/** Where the line under the name starts. */
export const noteTop = (page: Orchard): number => page.line + page.size * 0.26;

const share = (t: number, from: number, to: number): number => Math.min(1, Math.max(0, (t - from) / (to - from)));
/** From rest to rest, speeding up and slowing down without a jerk anywhere. */
const smooth = (u: number): number => u * u * u * (10 - 15 * u + 6 * u * u);
const mix = (a: number, b: number, u: number): number => a + (b - a) * u;
/** From 1 to 0 on a spring let go at rest at `from`: it eases away as well as in. */
const spring = (t: number, from: number, stiff: number, fade: number): number => {
  if (t <= from) return 1;
  const s = (t - from) / 1000;
  return Math.exp(-fade * s) * (Math.cos(stiff * s) + (fade / stiff) * Math.sin(stiff * s));
};
/** A tug from `at`: up to 1 over `rise`, then let go on a spring. */
const tug = (t: number, at: number, rise: number, stiff: number, fade: number): number => (t < at + rise ? smooth(share(t, at, at + rise)) : spring(t, at + rise, stiff, fade));
/** Through each value at its time, standing still for an instant at every one. */
const through = (t: number, keys: readonly (readonly [number, number])[]): number => {
  const next = keys.findIndex(([at]) => at > t);
  if (next === 0) return keys[0]![1];
  if (next < 0) return keys[keys.length - 1]![1];
  const [from, to] = [keys[next - 1]!, keys[next]!];
  return mix(from[1], to[1], smooth(share(t, from[0], to[0])));
};

/** How far the icon's deer is back along his own neck, as a share of the tile: a little further in first, then all the way out. */
const drawnBack = (t: number): number =>
  through(t, [
    [ORCHARD.duck, 0],
    [ORCHARD.duck + 120, -0.045],
    [ORCHARD.ducked, 0.95],
  ]);
const LEAN = (SPLASH_LEAN * Math.PI) / 180;

/** Hevalo: where the middle of his foot is off its place, how he leans, and how far he stretches. */
export function pose(t: number): { x: number; y: number; lean: number; stretch: number } {
  const { bite, lean, peek } = ORCHARD;
  const peeked = 1 - spring(t, peek, 7, 10);
  const inAll = 1 - spring(t, lean, 6.5, 9.5);
  const hidden = { x: -46, y: 6, lean: -52 };
  const peeking = { x: -15, y: 5, lean: -23 };
  const at = (k: 'x' | 'y' | 'lean'): number => mix(mix(hidden[k], peeking[k], peeked), 0, inAll);
  // He gathers himself before he leans in.
  const gather = through(t, [
    [lean - 190, 0],
    [lean, 1],
    [lean + 260, 0],
  ]);
  // He draws back, bites, tugs, and rests a little clear of the apple, his mouth in sight.
  const biting = through(t, [
    [bite - 330, 0],
    [bite - 150, 4.5],
    [bite, -4.5],
    [bite + 260, 2],
    [bite + 760, 3.5],
  ]);
  const reaching = through(t, [
    [bite - 330, 0],
    [bite - 150, -0.025],
    [bite, 0.03],
    [bite + 300, 0],
  ]);
  return { x: at('x') - 2 * gather, y: at('y'), lean: ACTOR.lean + at('lean') - 2.5 * gather + biting, stretch: 1 + reaching - 0.012 * gather };
}

/** How far off its place along the edge the bough is while it comes in, in the scene's points. */
const boughIn = (t: number): number => -150 * spring(t, ORCHARD.bough, 6, 11);
/** The bough's turn about its root: swinging as it comes in, dragged down by the bite and let go. */
export const boughTurn = (t: number): number => -18 * spring(t, ORCHARD.bough, 8, 6) + 2.6 * tug(t, ORCHARD.bite - 30, 130, 10, 5);
/** The apple swinging on its twig: behind the bough as it comes in, pulled toward him by the bite and let go. */
export const twigTurn = (t: number): number => 22 * spring(t, ORCHARD.bough + 60, 8.5, 5.2) - 4.5 * tug(t, ORCHARD.bite - 20, 260, 8, 3.8);

export interface OrchardTracks {
  splash: Track;
  /** The icon's tile, and the deer drawing back out of it. */
  tile: { scale: Track; deer: { x: Track; y: Track } };
  him: { x: Track; y: Track; lean: Track; stretch: Track };
  bough: { x: Track; turn: Track };
  twig: Track;
  leaves: Track[];
  /** The bitten apple over the whole one. */
  bitten: Track;
  whole: Track;
  crumbs: { kind: 'flesh' | 'skin'; long: number; x: Track; y: Track; turn: Track; seen: Track }[];
  falling: { long: number; tone: 0 | 1; x: Track; y: Track; turn: Track; flip: Track; seen: Track }[];
  name: { y: Track; seen: Track };
}

export function orchardTracks(page: Orchard): OrchardTracks {
  const { scale, tile } = page;
  const whole = (at: (t: number) => number): Track => track(at, 0, ORCHARD.end, 8);
  /** A leaf on its stem lags behind the wood: how it flaps, `i` telling it from its neighbours. */
  const flap = (i: number) => (t: number): number => {
    const speed = (boughTurn(t + 10) - boughTurn(t - 10)) / 20 + (boughIn(t + 10) - boughIn(t - 10)) / 90;
    return 22 * Math.tanh((-speed * 60 * (0.7 + ((i * 37) % 10) / 16)) / 22) + 1.4 * Math.sin(t / 170 + i * 1.7);
  };
  // Where he bites, on the page.
  const mouth = { x: (BOUGH_TWIG.x + 13) * scale, y: page.top + (BOUGH_TWIG.y + BOUGH_TWIG.long + 16) * scale };
  return {
    splash: track((t) => 1 - share(t, ORCHARD.wake, ORCHARD.woken), ORCHARD.wake, ORCHARD.woken),
    tile: {
      // A small swell, then away to nothing.
      scale: whole((t) => (1 + 0.07 * smooth(share(t, ORCHARD.wake, ORCHARD.ducked))) * (1 - smooth(share(t, ORCHARD.ducked - 20, ORCHARD.gone)))),
      deer: { x: whole((t) => drawnBack(t) * tile * Math.sin(LEAN)), y: whole((t) => drawnBack(t) * tile * Math.cos(LEAN)) },
    },
    him: {
      x: whole((t) => pose(t).x * scale),
      y: whole((t) => pose(t).y * scale),
      lean: whole((t) => pose(t).lean),
      stretch: whole((t) => pose(t).stretch),
    },
    bough: { x: whole((t) => boughIn(t) * scale), turn: whole(boughTurn) },
    twig: whole(twigTurn),
    leaves: BOUGH_LEAVES.map((l, i) => whole((t) => l.turn + flap(i)(t))),
    whole: track((t) => (t < ORCHARD.bite ? 1 : 0), ORCHARD.bite - 1, ORCHARD.bite, 1),
    bitten: track((t) => (t < ORCHARD.bite ? 0 : 1), ORCHARD.bite - 1, ORCHARD.bite, 1),
    crumbs: crumbsOf(mouth, page),
    falling: fallingLeaves(page),
    name: {
      y: track((t) => page.size * 0.3 * spring(t, ORCHARD.name, 5, 10), ORCHARD.name, ORCHARD.name + 800, 16),
      seen: track((t) => smooth(share(t, ORCHARD.name, ORCHARD.name + 280)), ORCHARD.name, ORCHARD.name + 280, 16),
    },
  };
}

/** The crumbs the bite throws out: a little up and aside, then down. */
function crumbsOf(mouth: { x: number; y: number }, page: Orchard): OrchardTracks['crumbs'] {
  const from = ORCHARD.bite;
  const to = from + 600;
  const u = (t: number): number => share(t, from, to);
  return (
    [
      { kind: 'flesh', long: 3.2, dx: -16, up: 14 },
      { kind: 'skin', long: 2.8, dx: 18, up: 17 },
      { kind: 'flesh', long: 2.4, dx: 8, up: 8 },
    ] as const
  ).map((c, k) => ({
    kind: c.kind,
    long: c.long * page.scale,
    x: track((t) => mouth.x + c.dx * page.scale * u(t), from, to, 16),
    y: track((t) => mouth.y + (-c.up * 3 * u(t) + (c.up * 3 + 95) * u(t) ** 2) * page.scale, from, to, 16),
    turn: track((t) => (k % 2 ? 1 : -1) * 300 * u(t), from, to, 16),
    seen: track((t) => (t < from + 8 ? 0 : 1 - smooth(share(t, to - 220, to))), from, to, 8),
  }));
}

/** The leaves the bite shakes loose, rocking down past him. */
function fallingLeaves(page: Orchard): OrchardTracks['falling'] {
  return (
    [
      { x: 100, y: 44, long: 13, tone: 1, drift: 11, spin: 130 },
      { x: 116, y: 50, long: 11, tone: 0, drift: -6, spin: -170 },
    ] as const
  ).map((l, i) => {
    const from = ORCHARD.bite + 40 + i * 240;
    const to = ORCHARD.end;
    const u = (t: number): number => share(t, from, to);
    const fall = page.height - page.top - l.y * page.scale + 40;
    return {
      long: l.long * page.scale,
      tone: l.tone,
      x: track((t) => (l.x + l.drift * u(t) + 4 * Math.sin(u(t) * 8 + i) * Math.min(1, u(t) * 5)) * page.scale, from, to, 16),
      y: track((t) => page.top + l.y * page.scale + fall * (0.4 * u(t) + 0.6 * u(t) ** 2), from, to, 16),
      turn: track((t) => l.spin * u(t) + 22 * Math.sin(u(t) * 9), from, to, 16),
      flip: track((t) => 0.72 + 0.28 * Math.cos(u(t) * 7 + i), from, to, 16),
      seen: track((t) => share(t, from, from + 60), from, from + 60),
    };
  });
}

/** The apple's canvas in the scene's points, its stalk's top at the twig's end. */
export const APPLE_AT = {
  x: BOUGH_TWIG.x - (APPLE_VIEW.w * APPLE_VIEW.size) / 2,
  y: BOUGH_TWIG.y + BOUGH_TWIG.long - APPLE_VIEW.stalk * APPLE_VIEW.size,
  w: APPLE_VIEW.w * APPLE_VIEW.size,
  h: APPLE_VIEW.h * APPLE_VIEW.size,
} as const;
