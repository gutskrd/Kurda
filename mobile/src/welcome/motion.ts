/**
 * The welcome's own timing. The welcome is one long moment rather than an interface, so, like a celebration, its parts
 * take longer than the interface's 300 ms: the sky, the sheet, the oak. Taps still answer at once, and under Reduce
 * Motion everything simply stands at its end.
 */
import { Animated, Easing } from 'react-native';

/** Arriving and settling, quick then soft. */
export const OUT = Easing.bezier(0.2, 0.8, 0.2, 1);
/** A long soft landing, for the sheet and the sky. */
export const SOFT = Easing.bezier(0.16, 1, 0.3, 1);
/** Gathering speed to leave. */
export const IN = Easing.bezier(0.5, 0, 0.75, 0);
/** A little past and back, for something set down with spirit. */
export const SPRING = Easing.bezier(0.2, 1.3, 0.35, 1);
/** Drawing in from very large: slow to start, then all the way home. */
export const DRAW_IN = Easing.bezier(0.55, 0, 0.12, 1);

export const run = (value: Animated.Value, toValue: number, duration: number, easing: (t: number) => number = OUT, delay = 0): Animated.CompositeAnimation =>
  Animated.timing(value, { toValue, duration, easing, delay, useNativeDriver: true });

/**
 * Parts that arrive one after another, rising a little into place: each part's value goes 0 (below, unseen) to 1 (in
 * place); `rise` takes them on to 2, up and away, all together.
 */
export function arrive(values: readonly Animated.Value[], { step = 45, delay = 0, ms = 560 } = {}): Animated.CompositeAnimation {
  return Animated.parallel(values.map((v, i) => run(v, 1, ms, OUT, delay + i * step)));
}

export function rise(values: readonly Animated.Value[], ms = 320): Animated.CompositeAnimation {
  return Animated.parallel(values.map((v, i) => run(v, 2, ms, Easing.bezier(0.4, 0, 0.9, 0.6), i * 14)));
}

/** How a part looks at its value: faded in from below at 0, in place at 1, faded out above at 2. */
export function partStyle(v: Animated.Value, from = 22, to = -26) {
  return {
    opacity: v.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1, 2], outputRange: [from, 0, to] }) }],
  };
}

/** A wait the choreography can be stopped in, as when the screen leaves before it is done. */
export function pause(ms: number, alive: { current: boolean }): Promise<boolean> {
  return new Promise((done) => setTimeout(() => done(alive.current), ms));
}
