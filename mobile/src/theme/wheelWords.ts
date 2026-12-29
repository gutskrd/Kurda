import { RING, halfOf, petalAngle, wordSpot, type Petal } from './wheelShape';

/**
 * The words in a petal of the round menu (theme/Wheel.tsx), laid out before anything is on the screen: on how many lines,
 * how large and where, so that they lie wholly in their petal in every language and at every text size.
 */

/** How wide a letter runs, as a part of its size, in the app's semibold face: near enough to break and fit a word. */
const NARROW = /[iljtfrI.,:;'’()[\]\s›‹!|]/;
const WIDE = /[mwMW]/;
const JOINED = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFEFF]/;
const letterWidth = (c: string): number => (c === '\u200c' || c === '\u200f' ? 0 : JOINED.test(c) ? 0.55 : NARROW.test(c) ? 0.33 : WIDE.test(c) ? 0.9 : c !== c.toLowerCase() ? 0.7 : 0.6);

/** How wide words run at a size of 1. */
export function wordsWidth(words: string): number {
  return [...words].reduce((sum, c) => sum + letterWidth(c), 0);
}

/** The same words on two lines, broken where the longer one is shortest; one word stays whole, unless Persian writes it in two parts. */
export function twoLines(words: string): [string, string] | null {
  const all = words.trim().split(/\s/.test(words.trim()) ? /\s+/ : '\u200c');
  let best: [string, string] | null = null;
  for (let k = 1; k < all.length; k += 1) {
    const pair: [string, string] = [all.slice(0, k).join(' '), all.slice(k).join(' ')];
    if (!best || Math.max(...pair.map(wordsWidth)) < Math.max(...best.map(wordsWidth))) best = pair;
  }
  return best;
}

/** The words' usual size, as a part of the reading size, and the smallest a whole ring comes down to for its longest, once grown. */
const USUAL = 0.84;
const EVEN = 0.7;
/** One petal's words may be smaller still, down to this; a name is cut off sooner. */
const SMALLEST = 0.42;
const NAME = 0.6;
const STEP = 0.02;
const LEADING = 1.22;
/** Kept free between the words and their petal's edge. */
const CLEAR = 4;
/** What follows the words of a petal that opens a ring of its own. */
const ON = '\u00a0›';

export interface SetWords {
  /** The middle of the picture with its words, from the wheel's middle. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** The picture's size, and the room between it and the words. */
  picture: number;
  space: number;
  lines: readonly string[];
  /** A line's height before the reader's own text size, and the letters as a part of the reading size. */
  line: number;
  fit: number;
}

/** What a petal shows: its words, if any, under an icon or under somebody's face, which is larger. */
export interface PetalWords {
  label: string;
  face?: boolean;
  /** It opens a ring of its own. */
  opens?: boolean;
  /** How much larger than written these letters come out. */
  grown: number;
}

function setWords({ label, face = false, opens = false, grown }: PetalWords, { angle, half, radius }: { angle: number; half: number; radius: number }, size: number, most: number): SetWords {
  const petal: Pick<Petal, 'angle' | 'half' | 'from' | 'to' | 'gap'> = { angle, half, from: radius * RING.foot, to: radius * RING.outer, gap: radius * RING.gap };
  const picture = Math.round(radius * (!face ? 0.185 : label ? 0.25 : 0.34));
  const space = label ? Math.round(radius * 0.02) : 0;
  const least = face ? NAME : SMALLEST;
  /** The largest these lines can be set: smaller words are lower as well, which gives them more room again. */
  const lay = (lines: readonly string[]): SetWords & { over: number } => {
    const wide = Math.max(0, ...lines.map(wordsWidth)) * size * grown;
    for (let fit = most; ; fit -= STEP) {
      const line = Math.round(size * fit * LEADING);
      const text = lines.length * line * grown;
      const spot = wordSpot(petal, { picture, space, text }, CLEAR, wide * fit);
      const over = Math.max(0, wide * fit - spot.width);
      if (over === 0 || fit - STEP < least) return { over, x: spot.x, y: spot.y, width: Math.max(spot.width + CLEAR, picture), height: picture + space + text, picture, space, lines, line, fit };
    }
  };
  const end = opens ? ON : '';
  const one = lay(label ? [label + end] : []);
  const pair = one.fit < most && !face ? twoLines(label) : null;
  if (!pair) return one;
  const two = lay([pair[0], pair[1] + end]);
  return two.fit > one.fit || two.over < one.over ? two : one;
}

/**
 * The words of a whole ring, `size` being the reading size. They share the size its longest words need, so that the ring
 * is even; where that would be too small to read, only those words are smaller. Two lines are taken where that lets them
 * stay larger.
 */
export function ringWords(petals: readonly PetalWords[], radius: number, rtl: boolean, size: number): SetWords[] {
  const half = halfOf(petals.length);
  const lay = (most: number): SetWords[] => petals.map((petal, i) => setWords(petal, { angle: petalAngle(i, petals.length, rtl), half, radius }, size, most));
  const own = lay(USUAL);
  const shared = Math.max(EVEN / Math.max(1, ...petals.map((petal) => petal.grown)), Math.min(USUAL, ...own.filter((_, i) => petals[i]!.label).map((set) => set.fit)));
  return shared < USUAL ? lay(shared) : own;
}
