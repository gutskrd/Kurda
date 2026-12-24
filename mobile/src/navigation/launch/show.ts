import { EASE_AWAY, EASE_FLY } from '../../welcome/hive';

/**
 * How the app opens: the splash picture hops and drops out of the page, bees carry the letters of the name in one by
 * one, and Hevalo peeks over the hill and pops up. Everything is worked out here as tracks over one clock, so the whole
 * scene runs beside the app's own start and never waits for it. Pure, so it is tested without a screen.
 */

export const NAME = ['H', 'e', 'v', 'a', 'l', 'o'] as const;

/** The scene's beats, in milliseconds from the first frame. */
export const SHOW = {
  /** The meadow comes up from under the page. */
  meadow: 40,
  grown: 420,
  /** The splash picture gathers itself, hops and falls behind the hill. */
  hop: 60,
  fall: 210,
  fallen: 500,
  /** The first bee sets off, the next ones after it, how long each flies, and how long it takes to leave. */
  bees: 100,
  beeEvery: 112,
  flight: 500,
  away: 420,
  /** Antlers and eyes come up over the hill, then he pops up whole. */
  peek: 660,
  peeked: 860,
  duck: 1130,
  pop: 1210,
  /** The line under the name. */
  slogan: 1330,
  /** The scene has said what it has to say, and the app may take over. */
  told: 1750,
  /** Nothing moves any more. */
  end: 2200,
} as const;

/** How wide each letter stands and how tall it is, as shares of the lettering's size. */
const LETTER: Readonly<Record<(typeof NAME)[number], { w: number; h: number }>> = {
  H: { w: 0.76, h: 0.72 },
  e: { w: 0.59, h: 0.54 },
  v: { w: 0.56, h: 0.53 },
  a: { w: 0.58, h: 0.54 },
  l: { w: 0.29, h: 0.74 },
  o: { w: 0.61, h: 0.54 },
};

export interface Stage {
  width: number;
  height: number;
  /** The lettering's size, and the line it stands on. */
  size: number;
  line: number;
  letters: { x: number; w: number; top: number }[];
  /** A bee's length. */
  bee: number;
  /** The drawn meadow's height, and where the hill's crest is on the page. */
  meadow: number;
  crest: number;
  /** Hevalo standing: his drawing's corner and size, how far down it his eyes are, and how far down he hides. */
  hero: { left: number; top: number; width: number; height: number; eyes: number; hidden: number };
}

/** How much of him, from the top, stands clear of the hill. */
const CLEAR = 0.62;

/** Where everything stands on a page this big. `figure` is his drawing's frame, its eyes as a share of its height. */
export function stageOf(width: number, height: number, figure: { w: number; h: number; eyes: number }, meadow: { w: number; h: number; crest: number }): Stage {
  const size = Math.round(Math.min(76, width * 0.18));
  const line = Math.round(height * 0.31 + size * 0.36);
  const total = NAME.reduce((sum, l) => sum + LETTER[l].w * size, 0);
  let x = (width - total) / 2;
  const letters = NAME.map((l) => {
    const w = LETTER[l].w * size;
    const at = { x: x + w / 2, w, top: line - LETTER[l].h * size };
    x += w;
    return at;
  });
  const deep = (width * meadow.h) / meadow.w;
  const crest = height - deep + (meadow.crest * width) / meadow.w;
  // He is as tall as the room under the words allows, and never wider than the page likes.
  const room = crest - (line + size * 2.1);
  const tall = Math.min(room / CLEAR, (Math.min(width * 0.74, 330) * figure.h) / figure.w);
  const wide = (tall * figure.w) / figure.h;
  const top = crest - tall * CLEAR;
  return {
    width,
    height,
    size,
    line,
    letters,
    bee: size * 0.62,
    meadow: deep,
    crest,
    hero: { left: (width - wide) / 2, top, width: wide, height: tall, eyes: figure.eyes, hidden: tall * CLEAR + 12 },
  };
}

/** A value over the scene's clock, for `Animated`'s `interpolate`. */
export interface Track {
  inputRange: number[];
  outputRange: number[];
}

const STEP = 24;

/** `at` read every `step` ms from `from` to `to`; it holds its ends before and after. */
export function track(at: (t: number) => number, from: number, to: number, step = STEP): Track {
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  for (let t = from; t < to; t += step) {
    inputRange.push(t);
    outputRange.push(at(t));
  }
  inputRange.push(to);
  outputRange.push(at(to));
  return { inputRange, outputRange };
}

const share = (t: number, from: number, to: number): number => Math.min(1, Math.max(0, (t - from) / (to - from)));
const easeOut = (u: number): number => 1 - (1 - u) ** 3;
const easeIn = (u: number): number => u * u;
/** Up and down again once, over `u` from 0 to 1. */
const hop = (u: number): number => 4 * u * (1 - u);
/** From 1 to 0 on a loose spring, `s` seconds after it is let go. */
const spring = (s: number, stiff: number, fade: number): number => (s <= 0 ? 1 : Math.exp(-fade * s) * Math.cos(stiff * s));

/** The meadow: how far it is below its place. */
export function meadowTrack(stage: Stage): Track {
  return track((t) => stage.meadow * (1 - easeOut(share(t, SHOW.meadow, SHOW.grown))), SHOW.meadow, SHOW.grown);
}

/** The splash picture: how far it is from where it was, and how it squashes. */
export function pictureTracks(stage: Stage): { y: Track; squash: Track; turn: Track } {
  const drop = stage.height / 2 + 160;
  return {
    y: track((t) => (t < SHOW.fall ? -26 * easeOut(share(t, SHOW.hop, SHOW.fall)) : -26 + (drop + 26) * easeIn(share(t, SHOW.fall, SHOW.fallen))), SHOW.hop, SHOW.fallen),
    squash: track((t) => 1 - 0.07 * hop(share(t, SHOW.hop - 40, SHOW.hop + 70)) + 0.05 * hop(share(t, SHOW.hop + 60, SHOW.fallen)), 20, SHOW.fallen),
    turn: track((t) => 10 * easeIn(share(t, SHOW.fall, SHOW.fallen)), SHOW.fall, SHOW.fallen),
  };
}

export interface BeeTracks {
  /** When it sets off, lets go of its letter, and is gone. */
  from: number;
  lands: number;
  gone: number;
  /** Which way it flies: 1 to the right, -1 to the left. */
  way: 1 | -1;
  bee: { x: Track; y: Track; turn: Track };
  letter: { x: Track; y: Track; turn: Track; squash: Track };
}

/** How far over its place a letter is let go. */
const DROP = 15;

/** Bee `i` and the letter it brings: in from one side and then the other, down to the letter's place, and off again. */
export function beeTracks(stage: Stage, i: number): BeeTracks {
  const letter = stage.letters[i]!;
  const way = i % 2 === 0 ? 1 : -1;
  const from = SHOW.bees + i * SHOW.beeEvery;
  const lands = from + SHOW.flight;
  const gone = lands + SHOW.away;
  const L = stage.bee;
  // The bee holds the letter by its top.
  const over = { x: letter.x, y: letter.top - DROP - L * 0.44 };
  const start = { x: way === 1 ? -L * 1.6 : stage.width + L * 1.6, y: over.y + [-90, 60, -150, 110, -120, 30][i]! };
  // Far enough over the top that they stay out of sight as the page sinks away.
  const end = { x: over.x + way * stage.width * 0.34, y: -L * 2 - stage.height * 0.12 };
  const at = (t: number): { x: number; y: number } => {
    if (t <= lands) {
      const u = EASE_FLY(share(t, from, lands));
      return { x: start.x + (over.x - start.x) * u, y: start.y + (over.y - start.y) * u - Math.sin(Math.PI * u) * 34 + 3 * Math.sin(t / 38 + i) * (1 - u) };
    }
    const u = EASE_AWAY(share(t, lands, gone));
    // Lighter without its letter, it bobs up before it goes.
    return { x: over.x + (end.x - over.x) * u, y: over.y + (end.y - over.y) * u - 9 * Math.sin(Math.PI * share(t, lands, lands + 160)) };
  };
  const climb = (t: number): number => {
    const v = (at(t + 8).y - at(t - 8).y) / 16;
    return Math.max(-24, Math.min(24, v * 26)) * way;
  };
  const wave = SHOW.pop + 90 + Math.abs(i - 2.5) * 26;
  const settled = Math.max(lands + 420, wave + 300);
  return {
    from,
    lands,
    gone,
    way,
    bee: { x: track((t) => at(t).x, from, gone), y: track((t) => at(t).y, from, gone), turn: track(climb, from, gone) },
    letter: {
      x: track((t) => at(t).x - over.x, from, lands),
      y: track((t) => {
        if (t <= lands) return at(t).y - over.y - DROP;
        const fall = share(t, lands, lands + 100);
        const bounce = 5 * hop(share(t, lands + 100, lands + 250));
        return -DROP * (1 - easeIn(fall)) - bounce - stage.size * 0.15 * hop(share(t, wave, wave + 260));
      }, from, settled),
      // It swings behind the bee, then steadies.
      turn: track((t) => {
        if (t <= lands) return way * 15 * Math.sin(Math.PI * Math.min(1, share(t, from, lands) * 1.12));
        return -way * 7 * spring((t - lands) / 1000, 22, 9) * share(t, lands, lands + 60);
      }, from, settled),
      squash: track((t) => 1 - 0.14 * hop(share(t, lands + 80, lands + 190)) + 0.05 * hop(share(t, wave, wave + 200)), lands, settled),
    },
  };
}

/** Hevalo behind the hill: up to his eyes, a look, a duck, and up. */
export function heroTracks(stage: Stage): { y: Track; stretch: Track; turn: Track } {
  const { top, height, eyes, hidden } = stage.hero;
  const peek = stage.crest - 16 - (top + eyes * height);
  const low = peek + height * 0.07;
  // Under the page until the hill is up to hide him.
  const under = stage.height - top + 24;
  const y = (t: number): number => {
    if (t < SHOW.peek) return under + (hidden - under) * share(t, SHOW.grown, SHOW.peek);
    if (t < SHOW.peeked) return hidden + (peek - hidden) * easeOut(share(t, SHOW.peek, SHOW.peeked));
    if (t < SHOW.pop) return peek + (low - peek) * easeIn(share(t, SHOW.duck, SHOW.pop));
    return low * spring((t - SHOW.pop) / 1000, 13.5, 8.5);
  };
  const lean = (t: number): number => {
    if (t < SHOW.duck) return 5 * Math.sin((share(t, SHOW.peek, SHOW.duck) * 2 - 0.35) * Math.PI) * share(t, SHOW.peek, SHOW.peeked);
    return 5 * Math.sin(1.65 * Math.PI) * spring((t - SHOW.duck) / 1000, 16, 9);
  };
  return {
    y: track(y, SHOW.grown, SHOW.end),
    stretch: track((t) => 1 - 0.05 * hop(share(t, SHOW.duck, SHOW.pop + 30)) + 0.07 * hop(share(t, SHOW.pop, SHOW.pop + 210)), SHOW.duck, SHOW.end),
    turn: track(lean, SHOW.peek, SHOW.end),
  };
}
