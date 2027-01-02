import type { ViewStyle } from 'react-native';
import { shareOrigin } from './turnPoint';

/**
 * One round of a movement that never ends: a breath, a sway, a bob. It is told as where a part stands at each moment of
 * it, and laid out once as steps, which the phone joins by itself (`Endless`).
 */
export interface Round {
  /** How long it takes, in milliseconds. */
  ms: number;
  /** Where the part is at a moment of it, from 0 to 1, in the same terms at every one. */
  at: (moment: number) => Pose;
  /** The moments, from 0 to 1, between which each of its values goes straight; evenly spaced ones without. */
  moments?: readonly number[];
  /** It turns in a plane seen from the side: tilted by so many degrees, and so much flatter than it is wide. */
  plane?: Plane;
  /** It goes far in a short time. Anything else looks the same at half the frames, which spares the battery. */
  quick?: true;
}

export interface Pose {
  /** Moved across and down, in points. */
  x?: number;
  y?: number;
  /** Turned and leaned, in degrees. */
  turn?: number;
  lean?: number;
  scaleX?: number;
  scaleY?: number;
  opacity?: number;
}

export interface Plane {
  tilt: number;
  squash: number;
}

/** So many that a straight line between two of them strays from a sine by a seven-hundredth of its height. */
export const STEPS = 48;
const EVENLY: readonly number[] = Array.from({ length: STEPS + 1 }, (_, step) => step / STEPS);
/** A part's own middle, as shares of it across and down. */
export const MIDDLE = [0.5, 0.5] as const;
/** The time a part takes from its round's last moment to its first: none that anybody sees. */
const JUMP = 1e-5;

/** From 0 to 1 and back, slowest at either end. */
export const thereAndBack = (moment: number): number => (1 - Math.cos(2 * Math.PI * moment)) / 2;
/** From 0 to 1, over to -1 and back. */
export const sideToSide = (moment: number): number => Math.sin(2 * Math.PI * moment);

/** The value at a moment on a straight way from key to key, each a moment and its value. */
export function through(keys: readonly (readonly [number, number])[], moment: number): number {
  const next = keys.findIndex(([at]) => at >= moment);
  if (next < 0) return keys[keys.length - 1]![1];
  const [to, value] = keys[next]!;
  const [from, before] = keys[Math.max(0, next - 1)]!;
  return to === from ? value : before + ((value - before) * (moment - from)) / (to - from);
}

/** What a part that does nothing stands in: a value that never leaves this is not moved at all. */
const RESTS: Required<Pose> = { x: 0, y: 0, turn: 0, lean: 0, scaleX: 1, scaleY: 1, opacity: 1 };

type Key = Pose & { at: number };

/** Into how many straight pieces an eased way from key to key is cut. */
const PIECES = 6;

/**
 * A round told by its keys: where the part is at each of these moments, in order, going from one to the next straight or
 * by `ease`. Two keys at one moment are a jump.
 */
export function keyed(ms: number, told: readonly Key[], { ease, ...rest }: Pick<Round, 'plane' | 'quick'> & { ease?: (share: number) => number } = {}): Round {
  const names = (Object.keys(RESTS) as (keyof Pose)[]).filter((name) => told.some((key) => valueOf(key, name) !== RESTS[name]));
  const poseBy = (value: (name: keyof Pose) => number): Pose => Object.fromEntries(names.map((name) => [name, value(name)]));
  const keys = told.flatMap((key, i): Key[] => {
    const before = told[i - 1];
    if (!ease || !before || before.at === key.at || names.every((name) => valueOf(before, name) === valueOf(key, name))) return [key];
    return Array.from({ length: PIECES }, (_, piece) => {
      const share = (piece + 1) / PIECES;
      const mix = (from: number, to: number, by: number): number => (by === 1 ? to : from + (to - from) * by);
      return { at: mix(before.at, key.at, share), ...poseBy((name) => mix(valueOf(before, name), valueOf(key, name), ease(share))) };
    });
  });
  const moments = keys.map((key, i) => (i > 0 && keys[i - 1]!.at === key.at ? Math.min(1, key.at + JUMP) : key.at));
  const poses = new Map(keys.map((key, i) => [moments[i]!, poseBy((name) => valueOf(key, name))]));
  return {
    ...rest,
    ms,
    at: (moment) => poses.get(moment) ?? poseBy((name) => through([...poses].map(([at, pose]) => [at, pose[name]!] as const), moment)),
    moments: [...(moments[0] === 0 ? [] : [0]), ...moments, ...(moments[moments.length - 1] === 1 ? [] : [1])],
  };
}

const valueOf = (pose: Pose, name: keyof Pose): number => pose[name] ?? RESTS[name];

/** Whether a round moves its part at all: one of a picture's many parts may only stand there. */
export const goesAnywhere = (round: Round): boolean => Object.keys(round.at(0)).length > 0;

/**
 * The same round with evenly spaced moments among its own. An iPhone goes straight from map to map, which is another way
 * than from turn to turn where the two lie far apart.
 */
export function finely(round: Round): Round {
  if (!round.moments || round.moments.length > STEPS) return round;
  return { ...round, moments: [...new Set([...round.moments, ...EVENLY])].sort((one, other) => one - other) };
}

/** A round laid out from where in it the part starts (`phase`, from 0 to 1): when each step is, and where the part is then. */
export function stepsOf(round: Round, phase = 0): { times: number[]; poses: Pose[] } {
  const moments = round.moments ?? EVENLY;
  if (phase === 0) return { times: [...moments], poses: moments.map(round.at) };
  const ahead = moments.filter((moment) => moment > phase);
  const behind = moments.filter((moment) => moment < phase);
  return {
    times: [0, ...ahead.map((moment) => moment - phase), ...behind.map((moment) => Math.min(1, moment + 1 - phase + JUMP)), 1],
    poses: [phase, ...ahead, ...behind, phase].map(round.at),
  };
}

/** How a round about a point of its part begins, as a style: where the part stands while nothing moves. */
export function beginning({ at, plane }: Round, [across, down]: readonly [number, number] = MIDDLE): ViewStyle {
  const { x, y, turn, lean, scaleX, scaleY, opacity } = at(0);
  return {
    ...(opacity === undefined ? null : { opacity }),
    transformOrigin: shareOrigin(across, down),
    transform: [
      ...(x === undefined ? [] : [{ translateX: x }]),
      ...(y === undefined ? [] : [{ translateY: y }]),
      ...(turn === undefined ? [] : inPlane({ rotate: `${turn}deg` }, plane)),
      ...(lean === undefined ? [] : [{ skewX: `${lean}deg` }]),
      ...(scaleX === undefined ? [] : [{ scaleX }]),
      ...(scaleY === undefined ? [] : [{ scaleY }]),
    ],
  };
}

/** A turn within its plane, as the list of turns and scales that make it. */
export function inPlane<Turn>(turn: Turn, plane?: Plane): (Turn | { rotate: string } | { scaleY: number })[] {
  if (!plane) return [turn];
  return [{ rotate: `${plane.tilt}deg` }, { scaleY: plane.squash }, turn, { scaleY: 1 / plane.squash }, { rotate: `${-plane.tilt}deg` }];
}

/** x' = ax + cy + tx and y' = bx + dy + ty. */
type Map = readonly [a: number, b: number, c: number, d: number, tx: number, ty: number];

/** A pose as the affine map the phone's own movements are written in: scaled, leaned, turned and then moved. */
export function mapOf({ x = 0, y = 0, turn = 0, lean = 0, scaleX = 1, scaleY = 1 }: Pose, plane?: Plane): Map {
  const turned = plane
    ? [rotated(plane.tilt), scaled(1, plane.squash), rotated(turn), scaled(1, 1 / plane.squash), rotated(-plane.tilt)].reduce(after)
    : rotated(turn);
  const [a, b, c, d] = [turned, [1, 0, Math.tan((lean * Math.PI) / 180), 1, 0, 0] as const, scaled(scaleX, scaleY)].reduce(after);
  return [a, b, c, d, x, y];
}

const rotated = (degrees: number): Map => {
  const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return [cos, sin, -sin, cos, 0, 0];
};
const scaled = (x: number, y: number): Map => [x, 0, 0, y, 0, 0];
/** The one map that does `inner` first and `outer` after it; none of those joined here moves the middle. */
const after = (outer: Map, inner: Map): Map => [
  outer[0] * inner[0] + outer[2] * inner[1],
  outer[1] * inner[0] + outer[3] * inner[1],
  outer[0] * inner[2] + outer[2] * inner[3],
  outer[1] * inner[2] + outer[3] * inner[3],
  0,
  0,
];
