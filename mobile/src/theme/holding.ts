import { RUBBER_BAND, rubberBand } from '@kurda/shared';

/**
 * The numbers behind things that lie loose on a surface and are held by fingers (useHolding.ts): where a thing is once
 * the fingers holding it have moved, spread or turned, how it gives at its limits, and where it comes to rest. Pure, and
 * worked out on the phone's own thread while a finger moves.
 */

/** Where a thing stands: its middle and its size in the surface's own units, and its turn in degrees. */
export interface Pose {
  x: number;
  y: number;
  size: number;
  turn: number;
}

export type Span = readonly [least: number, most: number];

/** How far a thing may go. One without a limit to its turn goes all the way round, and straightens when it nearly is. */
export interface Limits {
  x: Span;
  y: Span;
  size: Span;
  turn: Span | null;
}

/** What the fingers have done since they took a thing: how far they went, how many times further apart they are, and how far round. */
export interface Fingers {
  x: number;
  y: number;
  scale: number;
  turn: number;
}

/**
 * A thing as it was when the fingers took it, or when one more came or went: where they had asked it to be, where it was
 * seen within its limits, what they had done by then, and the point between them.
 */
export interface Grip {
  asked: Pose;
  seen: Pose;
  by: Fingers;
  x: number;
  y: number;
}

/** A turn this close to upright, or to lying on its side, is meant to be. */
const NEARLY_STRAIGHT = 5;

/** An angle within half a turn either way, straightened when it nearly is. */
export function settledTurn(turn: number): number {
  'worklet';
  const short = ((((turn + 180) % 360) + 360) % 360) - 180;
  const straight = Math.round(short / 90) * 90;
  return Math.abs(short - straight) <= NEARLY_STRAIGHT ? straight : short;
}

/** `turn` told as the angle nearest to `from`, so a thing goes there the short way round. */
export function shortWay(turn: number, from: number): number {
  'worklet';
  return turn + Math.round((from - turn) / 360) * 360;
}

function within(v: number, span: Span): number {
  'worklet';
  return Math.max(span[0], Math.min(span[1], v));
}

/** Past a limit it gives like rubber, less and less. What has no room at all does not give. */
function give(v: number, span: Span): number {
  'worklet';
  const edge = within(v, span);
  return edge + rubberBand(v - edge, span[1] - span[0]);
}

/** What had been asked of something seen at `v`, so one caught on its way back from past a limit stays where it is. */
function askedFor(v: number, span: Span): number {
  'worklet';
  const edge = within(v, span);
  const room = span[1] - span[0];
  if (v === edge || room <= 0) return edge;
  const given = Math.min(0.99, Math.abs(v - edge) / room);
  return edge + (Math.sign(v - edge) * (1 / (1 - given) - 1) * room) / RUBBER_BAND;
}

/** Takes hold of a thing that is seen at `seen`, with the fingers round (`x`, `y`). */
export function takenAt(seen: Pose, limits: Limits, by: Fingers, x: number, y: number): Grip {
  'worklet';
  const asked = {
    x: askedFor(seen.x, limits.x),
    y: askedFor(seen.y, limits.y),
    size: askedFor(seen.size, limits.size),
    turn: limits.turn ? askedFor(seen.turn, limits.turn) : seen.turn,
  };
  return { asked, seen, by, x, y };
}

/**
 * Where the thing is once the fingers have done `by`: it goes with them, grows and turns round the point between them,
 * and that point stays between them, also when it is as large or as far round as it goes.
 */
export function carried(grip: Grip, by: Fingers, limits: Limits): { asked: Pose; seen: Pose } {
  'worklet';
  const size = (grip.asked.size * by.scale) / grip.by.scale;
  const turn = grip.asked.turn + by.turn - grip.by.turn;
  const seenSize = give(size, limits.size);
  const seenTurn = limits.turn ? give(turn, limits.turn) : settledTurn(turn);
  const k = seenSize / grip.seen.size;
  const round = ((seenTurn - grip.seen.turn) * Math.PI) / 180;
  const [along, across] = [k * Math.cos(round), k * Math.sin(round)];
  const [dx, dy] = [grip.asked.x - grip.x, grip.asked.y - grip.y];
  const x = grip.x + by.x - grip.by.x + along * dx - across * dy;
  const y = grip.y + by.y - grip.by.y + across * dx + along * dy;
  return { asked: { x, y, size, turn }, seen: { x: give(x, limits.x), y: give(y, limits.y), size: seenSize, turn: seenTurn } };
}

/** Where a thing let go of at `pose` comes to rest. */
export function rested(pose: Pose, limits: Limits): Pose {
  'worklet';
  return {
    x: within(pose.x, limits.x),
    y: within(pose.y, limits.y),
    size: within(pose.size, limits.size),
    turn: limits.turn ? within(pose.turn, limits.turn) : settledTurn(pose.turn),
  };
}
