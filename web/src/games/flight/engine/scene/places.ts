/**
 * Where things stand round the pigeon, in the flight's own space: it flies at the middle, with `x` to its right, `y` up and `z`
 * behind it. Shared by the valley drawn in the round (scene.ts) and by the pictures that stand in for it (still.ts).
 */
import { W, clamp01, mix, smooth } from '../paint';
import type { Vec3 } from './math';
import type { SceneCloud } from './scene';

/** Half the height of the picture, one unit away: wider at speed. */
export const LENS = 0.6;
/** How far ahead of the pigeon the clouds wait. */
export const AHEAD = 34;
/** How far the pigeon shoots ahead of the eye in a dive, and so how far ahead a cloud is when it is hit. */
export const SURGE = 3.2;
export const CONTACT = (SURGE + 0.3) / AHEAD;

/** Where the eye stands round the pigeon, and how it looks. */
export interface Eye {
  around: number;
  above: number;
  away: number;
  /** looks this far over the pigeon */
  tilt: number;
  /** the picture's middle moved up the page, in half heights */
  lift: number;
}
export const CHASE: Eye = { around: 0, above: 0.43, away: 5, tilt: 0.262, lift: 0 };
/** In a dive the eye closes up and rises, to look down on the pigeon's back: from straight behind, a folded bird is only a ball. */
export const risen = (above: number, dive: number): number => above + dive * dive * 0.42;
export const closer = (away: number, dive: number): number => away * (1 - 0.42 * dive);

/** From the page's units across to the flight's, for something as far ahead of the pigeon as the clouds wait. */
export const across = (px: number, aspect: number): number => ((px - W / 2) / W) * 2 * LENS * aspect * (AHEAD + CHASE.away * Math.cos(CHASE.above));
/** How much of the flight one unit of the page is there. */
export const unitAt = (aspect: number): number => (2 * LENS * aspect * (AHEAD + CHASE.away)) / W;
/** The height at which a waiting cloud stands in the middle of its place on the page. */
const CLOUD_Y = Math.sin(CHASE.above) * CHASE.away + (AHEAD + CHASE.away) * Math.tan(Math.atan(0.26 * LENS) - (CHASE.above - CHASE.tilt));

/** How far a cloud still has to come before it is hit, from 1 to 0. */
const toCome = (c: SceneCloud): number => clamp01((c.ahead - CONTACT) / (1 - CONTACT));
/** A cloud draws together as it nears, so that it is seen whole when the pigeon goes through it. */
export const swell = (c: SceneCloud): number => mix(0.5, 1, smooth(toCome(c)));

/** Where the pigeon, at `to`, is seen from the eye, at `from`, through something that lies `z` along the flight; null once that is behind the eye. */
export function through(from: Vec3, to: Vec3, z: number): Vec3 | null {
  const k = (from[2] - z) / (from[2] - to[2]);
  return k > 0.05 ? [mix(from[0], to[0], k), mix(from[1], to[1], k), z] : null;
}

/** Where a cloud is on a page `tall` units high: the one the pigeon has chosen comes round before its eye, to be hit in the middle. */
export function cloudPlace(c: SceneCloud, aspect: number, tall: number, clock: number, eye: Vec3, bird: Vec3): Vec3 {
  const waits = mix(-0.35, CLOUD_Y + (c.high / tall) * 2 * LENS * (AHEAD + CHASE.away), toCome(c)) + Math.sin(clock * 1.1 + c.seed) * 0.1 * smooth(clamp01(c.ahead * 3 - 1));
  const o: Vec3 = [across(c.x, aspect), waits, -c.ahead * AHEAD];
  const met = c.sought ? through(eye, bird, o[2]) : null;
  if (!met) return o;
  const k = smooth(clamp01((0.6 - c.ahead) / (0.6 - CONTACT)));
  return [mix(o[0], met[0], k), mix(o[1], met[1], k), o[2]];
}
