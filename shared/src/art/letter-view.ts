/**
 * The measures of the wide window on the phone's letters screen, whose pictures scripts/garden-art/letter-view.js paints:
 * where birds stand on its sill, how they fly out over the valley, and what moves in its sky. Places are shares of the
 * picture's width, down as well as across. What the birds act out is the same as in the small window (letters.ts), but
 * here they take off on spread wings as soon as they hold their letter.
 */
import type { TreeSeason } from '../tree.js';
import { LETTER_NOTES, circling, letterDrifts, type LetterDrift, type LetterSkyBird, type LetterSpot } from './letter-sky.js';
import { LETTER_BIRD_FEET, LETTER_PLAY, PECK_LETTER, timed, type LetterPlay } from './letters.js';
import type { TreeSky } from './tree-scene.js';

/** The picture's width and height, the foot of its clouds, its opening and the line on the sill where feet stand, in the painter's units. */
export const LETTER_VIEW = { width: 180, height: 170, clouds: 60, opening: { left: 8.2, right: 171.8, bottom: 146 }, sill: 158 } as const;

/** Where a bird stands and its square's width: alone in the middle, or yours on the left with a visitor before the flowers. */
export const LETTER_VIEW_SPOTS: Readonly<Record<LetterSpot, { x: number; share: number }>> = {
  alone: { x: 72 / LETTER_VIEW.width, share: 0.5 },
  own: { x: 41 / LETTER_VIEW.width, share: 0.4 },
  visitor: { x: 108 / LETTER_VIEW.width, share: 0.4 },
};

/** A spot's square on the picture: left, top and size. */
export function letterViewBox(spot: LetterSpot): { left: number; top: number; size: number } {
  const { x, share } = LETTER_VIEW_SPOTS[spot];
  return { left: x - (share * LETTER_BIRD_FEET.x) / 120, top: LETTER_VIEW.sill / LETTER_VIEW.width - (share * LETTER_BIRD_FEET.y) / 120, size: share };
}

/** How a bird at `from` moves to stand at `to`, about its feet: offset in shares of its square at `from`, and scale. */
export function letterViewShift(from: LetterSpot, to: LetterSpot): { x: number; scale: number } {
  const [a, b] = [LETTER_VIEW_SPOTS[from], LETTER_VIEW_SPOTS[to]];
  return { x: (b.x - a.x) / a.share, scale: b.share / a.share };
}

/** Where every flight ends, small over the mountains, and where a called bird sets out from. */
export const LETTER_VIEW_FAR = { x: 0.33, y: 0.15 } as const;

/** A flight's length, one wingbeat's, and the share of it spent leaving the sill. */
export const LETTER_VIEW_FLIGHT = { ms: 3000, beatMs: 240, lift: 0.1 } as const;

/** A bird's place in its flight: offset from its spot, size, how far it is turned (1 as it stood, -1 the other way), its lean in degrees, and opacity. */
export interface LetterViewKey {
  at: number;
  x: number;
  y: number;
  scale: number;
  turn: number;
  lean: number;
  seen: number;
}

/**
 * The flight from a spot: off the sill to the right, up over the village, and round to the far mountains, smaller all
 * the way. It is one smooth bow written out as many short steps; a bird coming in flies it backwards.
 */
export function letterViewFlight(spot: LetterSpot): LetterViewKey[] {
  const box = letterViewBox(spot);
  const from = { x: box.left + box.size / 2, y: box.top + box.size / 2 };
  const bow = [from, { x: Math.min(0.72, from.x + 0.32), y: from.y - 0.08 }, { x: 0.98, y: 0.1 }, LETTER_VIEW_FAR];
  const { lift } = LETTER_VIEW_FLIGHT;
  const keys: LetterViewKey[] = [
    { at: 0, x: 0, y: 0, scale: 1, turn: 1, lean: 0, seen: 1 },
    { at: lift * 0.7, x: 0, y: 0.014, scale: 1, turn: 1, lean: 0, seen: 1 },
  ];
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const v = 1 - u;
    const place = (axis: 'x' | 'y'): number => v ** 3 * bow[0]![axis] + 3 * v * v * u * bow[1]![axis] + 3 * v * u * u * bow[2]![axis] + u ** 3 * bow[3]![axis];
    const speed = (axis: 'x' | 'y'): number => 3 * (v * v * (bow[1]![axis] - bow[0]![axis]) + 2 * v * u * (bow[2]![axis] - bow[1]![axis]) + u * u * (bow[3]![axis] - bow[2]![axis]));
    const turn = Math.max(-1, Math.min(1, speed('x') * 5));
    keys.push({
      at: lift + (1 - lift) * u,
      x: place('x') - from.x,
      y: place('y') - from.y,
      scale: 1 / (1 + 9 * u ** 2.7),
      turn,
      lean: Math.max(-26, Math.min(12, (speed('y') / (Math.abs(speed('x')) + 0.5)) * 24)) * Math.min(1, u * 5),
      seen: u > 0.9 ? (1 - u) * 10 : 1,
    });
  }
  return keys;
}

/**
 * Sending your letter: it drops onto the sill before your bird, which looks up, is glad of it, picks it up and crouches
 * to fly. Under two seconds, since it stands between a tap and its answer.
 */
export const LETTER_VIEW_SEND: LetterPlay = timed({
  ms: 1440,
  moves: [
    { at: 0 },
    { at: 200, tilt: -9 },
    { at: 420, tilt: 0 },
    { at: 560, y: -0.07, sx: 0.96, sy: 1.05 },
    { at: 720, y: 0, sx: 1.07, sy: 0.91 },
    { at: 820, x: 0.07, sx: 1, sy: 1 },
    { at: 930 },
    { at: 1010, sx: 1.03, sy: 0.96 },
    { at: 1120, sx: 1, sy: 1 },
    { at: 1220 },
    { at: 1340, x: 0.03, sx: 1.07, sy: 0.9 },
    { at: 1440, x: 0, sx: 1, sy: 1 },
  ],
  poses: [
    [0, 'perched', false],
    [500, 'happy', false],
    [780, 'perched', false],
    [890, 'peck-1', false],
    [930, 'peck-2', false],
    [970, 'peck', false],
    [1090, 'peck-2', true],
    [1150, 'peck-1', true],
    [1210, 'perched', true],
  ],
  letterAt: 0.07 + PECK_LETTER,
  letter: [
    { at: 0, y: -1.1, seen: 0 },
    { at: 60, y: -1, seen: 1 },
    { at: 420, y: 0, seen: 1 },
    { at: 500, y: -0.05, seen: 1 },
    { at: 580, y: 0, seen: 1 },
    { at: 1086, y: 0, seen: 1 },
    { at: 1090, y: 0, seen: 0 },
    { at: 1440, y: 0, seen: 0 },
  ],
});

/** A play from the small window up to where its bird would flutter on the spot: here it crouches instead, and is off. */
function thenOff(play: LetterPlay): LetterPlay {
  const until = play.poses.find(([, pose]) => pose === 'wings-up')![0];
  const [rest, crouch] = [until * play.ms, 180];
  const ms = rest + crouch;
  const at = (share: number): number => Math.min(1, (share * play.ms) / ms);
  const moves = play.moves.filter((k) => k.at <= until).map((k) => ({ ...k, at: at(k.at) }));
  const still = { ...moves[moves.length - 1]!, x: 0, y: 0, tilt: 0, sx: 1, sy: 1 };
  return {
    ...play,
    ms,
    moves: [...moves, { ...still, at: rest / ms }, { ...still, at: (rest + crouch * 0.5) / ms, x: 0.03, sx: 1.07, sy: 0.9 }, { ...still, at: 1 }],
    poses: play.poses.filter(([share]) => share < until).map(([share, pose, letter]) => [at(share), pose, letter] as const),
    letter: play.letter.map((k) => ({ ...k, at: at(k.at) })),
  };
}

/** What a visiting bird does before it leaves: taking your answer, or picking its own letter up again. */
export const LETTER_VIEW_LEAVE: Readonly<Record<'answered' | 'sent-on', LetterPlay>> = { answered: thenOff(LETTER_PLAY.take), 'sent-on': thenOff(LETTER_PLAY.fetch) };

/** The far-off birds over the mountains; the first circles where every flight ends, since a call brings that one down. */
export const LETTER_VIEW_SKY: readonly LetterSkyBird[] = [
  circling(LETTER_VIEW_FAR.x, LETTER_VIEW_FAR.y, 0.06, 0.022, 0.05, 7200, 0, 1),
  circling(0.16, 0.2, 0.06, 0.02, 0.04, 9400, 2, -1),
  circling(0.54, 0.2, 0.06, 0.02, 0.036, 8600, 4, 1),
  circling(0.44, 0.07, 0.05, 0.018, 0.034, 10200, 1, 1),
  circling(0.68, 0.25, 0.05, 0.016, 0.036, 8000, 3, -1),
  circling(0.2, 0.09, 0.05, 0.016, 0.032, 11000, 5, -1),
];

/** The middle of the painted moon, and how far off its glow the twinkling stars keep. */
const MOON = { x: 41.5 / LETTER_VIEW.width, y: 27.5 / LETTER_VIEW.width, clear: 0.09 };

/** What the air carries past (letterDrifts), spread from the small window's opening over the wide one's. No snow: the valley is always green. */
export function letterViewDrifts(season: TreeSeason, sky: TreeSky): LetterDrift[] {
  const drifts = letterDrifts(season, sky).filter((d) => d.sprite !== 'snow');
  const spread = drifts.map((d) => ({ ...d, keys: d.keys.map((k) => ({ ...k, x: 0.06 + (k.x - 0.2) * 1.47, y: (k.y - 0.17) * 1.45 })) }));
  return spread.filter((d) => d.sprite !== 'star' || Math.hypot(d.keys[0]!.x - MOON.x, d.keys[0]!.y - MOON.y) > MOON.clear);
}

/** The song when two people become pen pals, rising between their two birds. */
export const LETTER_VIEW_NOTES: readonly LetterDrift[] = LETTER_NOTES.map((d) => ({ ...d, keys: d.keys.map((k) => ({ ...k, x: k.x + 0.02, y: k.y - 0.12 })) }));
