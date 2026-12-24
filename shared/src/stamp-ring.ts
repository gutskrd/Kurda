/**
 * The Games page's ring of stamps: every playable game stands on a drum that turns under a finger, the one in front
 * facing the reader and its neighbours turning away round the drum. Both apps draw it from this arithmetic, so it turns
 * the same everywhere. A position is a fractional index (2.4 is between the third and the fourth stamp). Six stamps or
 * more close the ring, so turning past the last comes round to the first; fewer stand on an arc in front, which stops at
 * either end, since a ring of so few would turn each one too far away to read.
 */

/** The fewest stamps that close the ring. */
export const RING_CLOSES = 6;
/** A turn this close to its stamp, in stamps, has ended to the eye, though its spring has a little way still to run. */
export const RING_AT_REST = 0.01;
/** An arc spaces its stamps as a ring of this many would. */
export const RING_PLACES = 8;
/** Beyond this angle a stamp has turned its face away; it is still drawn, showing its back, as a stamp on a drum would. */
const SIDEWAYS = 90;

/** Whether `count` stamps close the ring. */
export function ringLoops(count: number): boolean {
  'worklet';
  return count >= RING_CLOSES;
}

/** The angle between neighbouring stamps, in degrees. */
export function ringStep(count: number): number {
  'worklet';
  return 360 / (ringLoops(count) ? count : RING_PLACES);
}

/** The drum's radius for stamps `width` wide with `gap` between their edges. */
export function ringRadius(width: number, gap: number, count: number): number {
  const half = (ringStep(count) / 2) * (Math.PI / 180);
  return (width + gap) / 2 / Math.tan(half);
}

/** Where `index` stands from the front at `position`, in stamps; on a closed ring wrapped into [-count/2, count/2). */
export function ringOffset(index: number, position: number, count: number): number {
  'worklet';
  if (count <= 0) return 0;
  if (!ringLoops(count)) return index - position;
  const raw = (((index - position) % count) + count) % count;
  return raw >= count / 2 ? raw - count : raw;
}

/** A position brought into [0, count): round a closed ring, or held at the ends of an arc. */
export function ringWrap(position: number, count: number): number {
  'worklet';
  if (count <= 0) return 0;
  return ringLoops(count) ? ((position % count) + count) % count : Math.max(0, Math.min(count - 1, position));
}

/** The stamp in front at `position`. */
export function ringFront(position: number, count: number): number {
  'worklet';
  return count > 0 ? Math.round(ringWrap(position, count)) % count : 0;
}

export interface RingPlace {
  /** degrees round the drum, positive towards the end the ring turns to next */
  angle: number;
  /** across from the middle, as a share of the radius */
  across: number;
  /** towards the reader, as a share of the radius: 0 in front, -2 at the back */
  depth: number;
  /** how far the stamp has turned from the light, 0 in front to 1 edge-on and beyond */
  shade: number;
  /** whether it is drawn: a stamp right behind the drum is hidden by the ones in front */
  shown: boolean;
}

/** How a stamp `offset` places from the front sits on a drum of `count` stamps. */
export function ringPlace(offset: number, count: number): RingPlace {
  'worklet';
  const angle = offset * ringStep(count);
  const radians = angle * (Math.PI / 180);
  return {
    angle,
    across: Math.sin(radians),
    depth: Math.cos(radians) - 1,
    shade: Math.min(1, Math.abs(angle) / SIDEWAYS),
    shown: Math.abs(angle) < 160,
  };
}

/**
 * The stamp a turn comes to rest on: from `position` moving at `velocity` stamps a second, the ring coasts about a
 * fifth of a second's travel and settles on the nearest stamp, never more than two past where the finger left it, so a
 * flick moves on and a slow release stays put. On a closed ring the answer may lie outside [0, count), so it turns the
 * short way; an arc stops at its ends.
 */
export function ringSettle(position: number, velocity: number, count: number): number {
  'worklet';
  if (count <= 0) return 0;
  const coast = Math.max(-2, Math.min(2, velocity * 0.2));
  const to = Math.round(position + coast);
  return ringLoops(count) ? to : Math.max(0, Math.min(count - 1, to));
}

/**
 * Whether a press at `position` catches a ring turning towards `target` (null when it is not turning). Only a turn
 * still seen is caught; one already still to the eye is left to end, so a tap just after a swipe reaches its stamp.
 */
export function ringCatches(position: number, target: number | null): boolean {
  'worklet';
  return target !== null && Math.abs(position - target) > RING_AT_REST;
}

/** The target nearest `position` that shows stamp `index`, so a jump turns the short way round. */
export function ringTowards(position: number, index: number, count: number): number {
  'worklet';
  return position + ringOffset(index, position, count);
}
