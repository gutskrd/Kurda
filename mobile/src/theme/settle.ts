import { Easing, withSpring, withTiming, type AnimationCallback, type WithSpringConfig, type WithTimingConfig } from 'react-native-reanimated';
import { curve, duration, spring } from './motion';

/**
 * How something dragged comes to rest, worked out by the phone's own engine, so it stays with the finger and lands
 * smoothly while the app is busy. For gestures and shared values; `animate.ts` holds the same springs and curves for
 * what no finger moves. Both follow the phone's Reduce Motion setting by themselves.
 */

/** A finger that has not moved for this long has stopped. */
const STOPPED_MS = 80;

/**
 * The part of a drag's first movement that went before the thing began to follow: the `slop` points it takes to tell a
 * drag from a tap, left out so that it does not jump. A busy phone tells a whole quick flick at once; what is past the
 * slop is the flick itself, and is followed.
 */
export function untilCaught(translation: number, slop: number): number {
  'worklet';
  return Math.max(-slop, Math.min(slop, translation));
}

/** The speed something is let go of at: none when the finger had stopped before it lifted, which is still told as the speed it last moved at. */
export function letGo(velocity: number, movedAt: number): number {
  'worklet';
  return Date.now() - movedAt > STOPPED_MS ? 0 : velocity;
}

/** To its rest on one of the app's springs (motion.ts `spring`), leaving the finger at the speed it was let go of, in points per second. */
export function settle(to: number, velocity = 0, kind: keyof typeof spring = 'release', done?: AnimationCallback): number {
  'worklet';
  const config: WithSpringConfig = { ...spring[kind], velocity };
  return withSpring(to, config, done);
}

/** The same without passing its rest, for something leaving the screen or meeting an edge. */
export function land(to: number, velocity = 0, kind: keyof typeof spring = 'release', done?: AnimationCallback): number {
  'worklet';
  const config: WithSpringConfig = { ...spring[kind], velocity, overshootClamping: true };
  return withSpring(to, config, done);
}

const OUT = Easing.bezier(...curve.out);

/** A timed move on the app's out-curve. */
export function glide(to: number, ms?: number, done?: AnimationCallback): number {
  'worklet';
  const config: WithTimingConfig = { duration: ms ?? duration.base, easing: OUT };
  return withTiming(to, config, done);
}
