/**
 * One round of a movement that never ends: a breath, a sway, a bob. It is told as where a part stands at each moment of
 * it, and laid out once as evenly spaced steps, which the phone joins by itself (`Endless`).
 */
export interface Round {
  /** How long it takes, in milliseconds. */
  ms: number;
  /** Where the part is at a moment of it, from 0 to 1. What it does not name stays as it was laid out. */
  at: (moment: number) => Pose;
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

/** So many that a straight line between two of them strays from a sine by a seven-hundredth of its height. */
export const STEPS = 48;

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

/** Every step of a round, from its first moment to its last. */
export const posesOf = (round: Round): Pose[] => Array.from({ length: STEPS + 1 }, (_, step) => round.at(step / STEPS));

/**
 * A pose as the affine map the phone's own movements are written in: x' = ax + cy + tx and y' = bx + dy + ty, for a part
 * that is scaled, leaned, turned and then moved.
 */
export function mapOf({ x = 0, y = 0, turn = 0, lean = 0, scaleX = 1, scaleY = 1 }: Pose): [number, number, number, number, number, number] {
  const radians = Math.PI / 180;
  const [cos, sin, tan] = [Math.cos(turn * radians), Math.sin(turn * radians), Math.tan(lean * radians)];
  return [cos * scaleX, sin * scaleX, (cos * tan - sin) * scaleY, (sin * tan + cos) * scaleY, x, y];
}
