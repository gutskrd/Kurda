/**
 * The small move each animal of the garden makes when it is touched, and now and then by itself: a hare hops, a hen pecks,
 * a ladybird rocks on its leaf. Every animal faces left, so a peck tips that way. A move is drawn once as a smooth curve
 * and sampled, so one timing plays it on the phone's own engine.
 */
import type { Animated } from 'react-native';
import type { GardenVisitorKey } from '@kurda/shared';

/** Where an animal is at one moment of its move: aside and up in heights of its picture, tipped in degrees about its foot, and how tall. */
interface Pose {
  x?: number;
  y?: number;
  turn?: number;
  tall?: number;
}

export interface AnimalMove {
  ms: number;
  poses: ReadonlyArray<Required<Pose>>;
}

const STEPS = 28;
const AT = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
const drawn = (ms: number, pose: (p: number) => Pose): AnimalMove => ({ ms, poses: AT.map((p) => ({ x: 0, y: 0, turn: 0, tall: 1, ...pose(p) })) });
/** Up and down again once between `from` and `to`, and nothing outside them. */
const once = (p: number, from: number, to: number): number => (p <= from || p >= to ? 0 : Math.sin((Math.PI * (p - from)) / (to - from)));

const hop = drawn(660, (p) => ({ y: -0.17 * once(p, 0.08, 0.52) - 0.09 * once(p, 0.56, 0.88), tall: 1 - 0.07 * (once(p, 0, 0.12) + once(p, 0.48, 0.62) + once(p, 0.86, 1)) }));
const peck = drawn(980, (p) => ({ turn: -13 * (once(p, 0.02, 0.34) ** 1.4 + once(p, 0.36, 0.68) ** 1.4) }));
const waddle = drawn(900, (p) => ({ turn: 5 * Math.sin(4 * Math.PI * p) * (1 - p) }));
const shuffle = drawn(1500, (p) => ({ x: -0.14 * once(p, 0, 1), turn: 1.6 * Math.sin(8 * Math.PI * p) * once(p, 0, 1) }));
const bend = drawn(1400, (p) => ({ turn: 4.5 * Math.sin(3 * Math.PI * p) * (1 - p) }));
const flutter = drawn(1700, (p) => ({ x: 0.07 * Math.sin(2 * Math.PI * p), y: -0.16 * once(p, 0, 1) * (1 + 0.3 * Math.sin(9 * Math.PI * p)) }));
const puff = drawn(900, (p) => ({ tall: 1 + 0.08 * (once(p, 0, 0.45) + once(p, 0.47, 0.92)) }));

export const ANIMAL_MOVES: Readonly<Record<GardenVisitorKey, AnimalMove>> = {
  butterflies: flutter,
  hedgehog: shuffle,
  hoopoe: peck,
  tortoise: shuffle,
  cat: waddle,
  partridge: peck,
  stork: peck,
  nightingale: bend,
  hen: peck,
  frog: puff,
  duck: waddle,
  ladybird: bend,
  woodpecker: bend,
  hare: hop,
};

/** How long an animal stands before it moves by itself: at least so long, and up to so much longer. */
export const ALONE_MS = { least: 7000, over: 9000 } as const;

/** A move as the transform of a picture `tall` points high, while `go` runs from 0 to 1 at one speed. */
export function moveOf(move: AnimalMove, go: Animated.Value, tall: number): Animated.WithAnimatedArray<{ translateX: number } | { translateY: number } | { rotate: string } | { scaleY: number }> {
  const along = (of: keyof Pose, by = 1): Animated.AnimatedInterpolation<number> => go.interpolate({ inputRange: AT, outputRange: move.poses.map((p) => p[of] * by) });
  return [
    { translateX: along('x', tall) },
    { translateY: along('y', tall) },
    { rotate: go.interpolate({ inputRange: AT, outputRange: move.poses.map((p) => `${p.turn.toFixed(3)}deg`) }) },
    { scaleY: along('tall') },
  ];
}
