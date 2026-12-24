/**
 * How things move on the phone's system, as numbers with no screen behind them: springs, the rubber band past an edge,
 * and where a flick comes to rest. The phone's sheets, side menu and springs use these, so a half-dragged sheet decides as
 * a system sheet does and the numbers test without a device. Units are points, seconds for a spring, and points per second
 * for a finger's speed.
 *
 * Those marked 'worklet' are also run by the phone's own engine while a finger drags; anywhere else the mark means nothing.
 */

/** A spring as the animation library's `Animated.spring` takes it. */
export interface Spring {
  stiffness: number;
  damping: number;
  mass: number;
}

/**
 * A spring as the system's UI framework describes it: by `response` (about seconds to settle) and `dampingFraction` (1
 * settles without overshoot, less bounces), or by `duration` and `bounce` (0 none, up to 1; below 0 slower than critical).
 */
export type SpringSpec = { response: number; dampingFraction: number } | { duration: number; bounce: number };

/**
 * The physical spring for such a spec, with a mass of 1: stiffness = (2π / response)², damping = 4π · dampingFraction /
 * response, and a `bounce` of b is a damping fraction of 1 − b (1 / (1 + b) below 0).
 */
export function springFor(spec: SpringSpec): Spring {
  const response = 'response' in spec ? spec.response : spec.duration;
  const fraction = 'response' in spec ? spec.dampingFraction : spec.bounce >= 0 ? 1 - spec.bounce : 1 / (1 + spec.bounce);
  if (!(response > 0) || !(fraction >= 0) || !Number.isFinite(fraction)) throw new RangeError('a spring needs a response above 0 and a bounce between -1 and 1');
  const omega = (2 * Math.PI) / response;
  return { stiffness: omega * omega, damping: (4 * Math.PI * fraction) / response, mass: 1 };
}

/**
 * A spring from rest to 1 as a CSS easing, for a transition that should move as the phone's springs do: the curve
 * sampled into `linear()`, overshoot included, and how long it takes to come within a thousandth of 1 and stay there.
 */
export function springEasing(spec: SpringSpec, samples = 40): { easing: string; ms: number } {
  const { stiffness, damping } = springFor(spec);
  const omega = Math.sqrt(stiffness);
  const zeta = damping / (2 * omega);
  let at: (t: number) => number;
  let settle: number;
  if (zeta < 1) {
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    const k = zeta / Math.sqrt(1 - zeta * zeta);
    at = (t) => 1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + k * Math.sin(wd * t));
    settle = Math.log(Math.sqrt(1 + k * k) / 0.001) / (zeta * omega);
  } else {
    // Critically damped: an underdamped spring's limit, and as close as the presets come to overdamped.
    at = (t) => 1 - Math.exp(-omega * t) * (1 + omega * t);
    settle = 9.23 / omega;
  }
  const points: string[] = [];
  for (let i = 0; i <= samples; i += 1) points.push(i === samples ? '1' : String(Math.round(at((settle * i) / samples) * 10000) / 10000));
  return { easing: `linear(${points.join(', ')})`, ms: Math.round(settle * 1000) };
}

/**
 * The system's named springs: `default` (since version 17), the `smooth`, `snappy` and `bouncy` presets, and `interactive`,
 * the quick, nearly critical one used while a finger still holds what moves. The platform's advice: no bounce unless a
 * gesture with momentum just ended, and little even then.
 */
export const APPLE_SPRINGS = {
  default: { response: 0.55, dampingFraction: 1 },
  smooth: { duration: 0.5, bounce: 0 },
  snappy: { duration: 0.5, bounce: 0.15 },
  bouncy: { duration: 0.5, bounce: 0.3 },
  interactive: { response: 0.15, dampingFraction: 0.86 },
} as const satisfies Record<string, SpringSpec>;

/** How much speed a scroll keeps each millisecond after the finger lifts, as the system's scroll views decelerate. */
export const DECELERATION = { normal: 0.998, fast: 0.99 } as const;

/** The system's rubber-band constant: how stiff the give past an edge is. */
export const RUBBER_BAND = 0.55;

/**
 * How far something dragged `offset` points past its limit is drawn, by the rubber band (1 − 1 / (c · x / d + 1)) · d: it
 * follows the finger at first and gives less and less, never reaching `dimension`. Signed, so past the other edge it is
 * negative.
 */
export function rubberBand(offset: number, dimension: number, stiffness?: number): number {
  'worklet';
  if (offset === 0 || !(dimension > 0)) return 0;
  const c = stiffness ?? RUBBER_BAND;
  const x = Math.abs(offset);
  return Math.sign(offset) * (1 - 1 / ((c * x) / dimension + 1)) * dimension;
}

/** How much further something let go at `velocityPtPerS` travels before resting, decelerating like a scroll view: (v / 1000) · r / (1 − r). */
export function project(velocityPtPerS: number, decelerationRate?: number): number {
  'worklet';
  const rate = decelerationRate ?? DECELERATION.normal;
  return ((velocityPtPerS / 1000) * rate) / (1 - rate);
}

/**
 * Where something let go at `position`, moving at `velocity` points per second, should settle: the stop nearest where the
 * flick would carry it, not where the finger lifted. With no stops, where it is.
 */
export function snapTarget(position: number, velocity: number, stops: readonly number[]): number {
  'worklet';
  const end = position + project(velocity);
  let best = position;
  let distance = Number.POSITIVE_INFINITY;
  for (const stop of stops) {
    const d = Math.abs(stop - end);
    if (d < distance) {
      best = stop;
      distance = d;
    }
  }
  return best;
}

/**
 * Whether a sheet dragged `position` points down from rest and let go at `velocity` (points per second, down positive)
 * should close: when the flick would carry it past half its `height`. A slow drag past halfway closes, a quick flick from
 * near the top closes, and a flick back up keeps it.
 */
export function shouldDismiss(position: number, velocity: number, height: number): boolean {
  'worklet';
  return position + project(velocity) > height / 2;
}

/** Where a dragging finger was and when, in milliseconds. */
export interface DragSample {
  time: number;
  position: number;
}

/** The speed a finger lifts at in points per second, from its travel over the last `windowMs`: steadier than two samples, and zero after holding still. */
export function releaseVelocity(samples: readonly DragSample[], now: number, windowMs = 100): number {
  const recent = samples.filter((s) => now - s.time <= windowMs);
  if (recent.length < 2) return 0;
  const first = recent[0]!;
  const last = recent[recent.length - 1]!;
  const dt = last.time - first.time;
  return dt > 0 ? ((last.position - first.position) / dt) * 1000 : 0;
}
