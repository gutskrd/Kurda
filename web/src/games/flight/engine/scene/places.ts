/**
 * Where things stand round the pigeon, in the flight's own space: it flies at the middle, with `x` to its right, `y` up and `z`
 * behind it. The clouds of a question have their places on the page and keep them, whatever the eye does; it is the pigeon that
 * flies out to one, through it and on. Shared by the valley drawn in the round (scene.ts) and by the pictures that stand in for it (still.ts).
 */
import { clamp01, mix } from '../paint';
import type { Vec3 } from './math';
import type { SceneCloud } from './scene';

/** Half the height of the picture, one unit away: wider at speed. */
export const LENS = 0.6;
/** How far from the eye the clouds stand. */
export const DEEP = 7;
/** The height on the page at which they stand, of the whole. */
export const ROW = 0.37;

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

/** How far a pigeon holds its head up as it flies along, in radians: its back and its wings are seen from behind. */
export const REARED = 0.2;

/** A place on the page, in the page's units, and how deep in the picture something stands there. */
export interface Stand {
  x: number;
  y: number;
  deep: number;
}

/** Where a cloud stands on a page `tall` units high. The eye goes on through one that was hit, but its middle never leaves its place. */
export const cloudStand = (c: SceneCloud, tall: number): Stand => ({ x: c.x, y: tall * ROW - c.high, deep: DEEP * (1 - c.passed) });

/** Where the pigeon hits it, and, as it flies on, how far behind that it is. */
export const hitStand = (c: { x: number; high: number }, tall: number, out: number): Stand => ({ x: c.x, y: tall * ROW - c.high, deep: DEEP + Math.max(0, out - 1) * 8 });

/**
 * Where the pigeon is seen on its way from its own place (`out` 0) to there (1), told on the page, so that it gathers speed to
 * the eye all the way up to the hit: it swings over to the side first, and then climbs in a curve into the cloud.
 */
export function onTheWay(home: Stand, goal: Stand, out: number, swings: number): Stand {
  const k = Math.min(1, out);
  const aside = k > 0 ? mix(k, 1 - (1 - k) ** 1.5, swings) : k;
  return { x: mix(home.x, goal.x, aside), y: mix(home.y, goal.y, k), deep: 1 / mix(1 / home.deep, 1 / goal.deep, k) };
}

/** How it heads there: to the side, and up, in radians. */
export function headingTo(home: Vec3, goal: Vec3, out: number): { aside: number; up: number } {
  const far = Math.max(0.5, home[2] - goal[2]);
  return { aside: Math.atan((goal[0] - home[0]) / far), up: Math.atan(((goal[1] - home[1]) / far) * 1.35 * (1 - clamp01(out)) ** 0.5) };
}
