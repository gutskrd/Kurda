import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { QUICK_RELEASE_MS } from './Pressable';
import {
  CARD_TURN_MS,
  CARD_TURN_SETTLE,
  ENTRANCE,
  POP_SCALE,
  PRESS_SCALE,
  SHAKE_MS,
  SHAKE_STEPS,
  countAt,
  countUpMs,
  curve,
  duration,
  easeOut,
  entranceDelay,
  spring,
} from './motion';

/**
 * The motion tokens (motion.ts) as React Native easings and springs, plus the small animations screens share: press,
 * shake, pop, count-up, list entrance. All run on the native driver, move only transform and opacity, and check
 * Reduce Motion themselves.
 */

export const ease = {
  out: Easing.bezier(...curve.out),
  emphasis: Easing.bezier(...curve.emphasis),
};

/** A native-driver timing, out-curved unless told otherwise. */
export function timing(
  value: Animated.Value,
  toValue: number,
  ms: number,
  opts: { delay?: number; easing?: (t: number) => number } = {},
): Animated.CompositeAnimation {
  return Animated.timing(value, { toValue, duration: ms, delay: opts.delay ?? 0, easing: opts.easing ?? ease.out, useNativeDriver: true });
}

/**
 * When a spring counts as arrived: within this much of its end, and this slow. Left to itself it goes on for up to a
 * second after nothing can be seen to move, and whatever waits for its end waits as long.
 */
const ARRIVED = {
  /** A value from 0 to 1 that a scale, a fade or a way across the screen is drawn from. */
  share: { restDisplacementThreshold: 0.002, restSpeedThreshold: 0.02 },
  /** A place on the screen. */
  points: { restDisplacementThreshold: 0.5, restSpeedThreshold: 5 },
} as const;

/** One of the springs (motion.ts `spring`) on the native driver: `chrome` for the interface, the others for moments. */
export function springTo(value: Animated.Value, toValue: number, kind: keyof typeof spring = 'standard', delay = 0, of: keyof typeof ARRIVED = 'share'): Animated.CompositeAnimation {
  return Animated.spring(value, { toValue, ...spring[kind], ...ARRIVED[of], delay, useNativeDriver: true });
}

/**
 * A game card turning over, `value` 0 to 1, in the shared `CARD_TURN_MS`: arriving quickly, a touch past flat, then
 * settling, like a card put down. Anything drawn from it must tolerate it passing 1 briefly (clamp opacities). The
 * caller leaves it at 1 under Reduce Motion.
 */
export function turnCard(value: Animated.Value): Animated.CompositeAnimation {
  return timing(value, 1, CARD_TURN_MS, { easing: Easing.out(Easing.back(CARD_TURN_SETTLE)) });
}

/** The dip's duration for a press released at once: quick enough that the spring back still feels like the press. */
const QUICK_DIP_MS = 70;

/**
 * A press that shrinks slightly under the finger and springs back, for buttons, cards and tiles; under Reduce Motion
 * it does not move and the caller's pressed dimming is the feedback. A release right after the press
 * (`QUICK_RELEASE_MS`) first dips fully, quickly, so every accepted press is seen.
 */
export function usePressScale(enabled = true): {
  scale: Animated.Value | number;
  onPressIn: () => void;
  onPressOut: () => void;
} {
  const reduce = useReducedMotion();
  const value = useRef(new Animated.Value(1)).current;
  const pressedAt = useRef(0);
  const live = enabled && !reduce;
  const onPressIn = useCallback(() => {
    if (!live) return;
    pressedAt.current = Date.now();
    value.stopAnimation();
    timing(value, PRESS_SCALE, duration.quick - 20).start();
  }, [live, value]);
  const onPressOut = useCallback(() => {
    if (!live) return;
    // Back on the interface spring: a button is used all day and must recover at once.
    if (Date.now() - pressedAt.current < QUICK_RELEASE_MS) {
      value.stopAnimation();
      Animated.sequence([timing(value, PRESS_SCALE, QUICK_DIP_MS), springTo(value, 1, 'chrome')]).start();
    } else {
      springTo(value, 1, 'chrome').start();
    }
  }, [live, value]);
  return { scale: live ? value : 1, onPressIn, onPressOut };
}

/**
 * A chunky button pushed down into its lip: `sink` runs 0 to `depth` points as the finger lands and springs back up with
 * a touch of bounce as it lifts. Under Reduce Motion it does not move; the caller dims it instead.
 */
export function usePressSink(depth: number, enabled = true): { sink: Animated.Value | number; onPressIn: () => void; onPressOut: () => void } {
  const reduce = useReducedMotion();
  const value = useRef(new Animated.Value(0)).current;
  const live = enabled && !reduce;
  const onPressIn = useCallback(() => {
    if (!live) return;
    value.stopAnimation();
    timing(value, depth, SINK_MS).start();
  }, [live, value, depth]);
  const onPressOut = useCallback(() => {
    if (!live) return;
    springTo(value, 0, 'release').start();
  }, [live, value]);
  return { sink: live ? value : 0, onPressIn, onPressOut };
}

/** How quickly a button sinks into its lip: at once, so the press is felt under the finger. */
const SINK_MS = 60;

/** A wrong answer's short shake (about 300 ms, three diminishing swings); `run()` plays it, and under Reduce Motion the colour says it alone. */
export function useShake(): { translateX: Animated.Value; run: () => void } {
  const reduce = useReducedMotion();
  const translateX = useRef(new Animated.Value(0)).current;
  const run = useCallback(() => {
    if (reduce) return;
    translateX.stopAnimation();
    translateX.setValue(0);
    const step = SHAKE_MS / (SHAKE_STEPS.length - 1);
    Animated.sequence(SHAKE_STEPS.slice(1).map((x) => timing(translateX, x, step, { easing: Easing.inOut(Easing.quad) }))).start();
  }, [reduce, translateX]);
  // One object while nothing changes, so a callback that shakes can list it.
  return useMemo(() => ({ translateX, run }), [translateX, run]);
}

/**
 * A code or password refused: the shake, with the error felt (feedback/haptics.ts), from one place so every refused
 * field answers the same way. Under Reduce Motion the field's red edge and its words say it, and it is still felt.
 */
export function useErrorShake(): { translateX: Animated.Value; run: () => void } {
  const { translateX, run: shake } = useShake();
  const run = useCallback(() => {
    haptic('error');
    shake();
  }, [shake]);
  return useMemo(() => ({ translateX, run }), [translateX, run]);
}

/** A right answer's gentle pop on the spring; nothing under Reduce Motion. */
export function usePop(): { scale: Animated.Value; run: () => void } {
  const reduce = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const run = useCallback(() => {
    if (reduce) return;
    scale.stopAnimation();
    scale.setValue(1);
    Animated.sequence([timing(scale, POP_SCALE, duration.quick), springTo(scale, 1, 'bouncy')]).start();
  }, [reduce, scale]);
  return { scale, run };
}

/**
 * A number counting from `from` up to `to` once, after `delayMs`; straight to `to` under Reduce Motion, or once `over`
 * says the moment it belongs to was skipped. Driven by frames rather than the native driver, since the text itself
 * changes.
 */
export function useCountUp(to: number, { from = 0, delayMs = 0, ms, over = false }: { from?: number; delayMs?: number; ms?: number; over?: boolean } = {}): number {
  const reduce = useReducedMotion();
  const total = reduce || over ? 0 : (ms ?? countUpMs(to - from, reduce));
  const [value, setValue] = useState(total > 0 ? from : to);
  useEffect(() => {
    if (total <= 0 || reduce) {
      setValue(to);
      return;
    }
    let frame: ReturnType<typeof requestAnimationFrame> | null = null;
    let began: number | null = null;
    const wait = setTimeout(() => {
      const tick = (now: number) => {
        began ??= now;
        const t = (now - began) / total;
        setValue(countAt(from, to, easeOut(t)));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, delayMs);
    return () => {
      clearTimeout(wait);
      if (frame !== null) cancelAnimationFrame(frame);
    };
    // Counts once per set of numbers.
  }, [to, from, total, delayMs, reduce]);
  return value;
}

/**
 * Whether a freshly filled list's rows should rise in: only the first screenful, once, while the list is arriving.
 * Rows mounted later (scrolled to or recycled) and later refreshes just appear. `ready` is whether the list has its
 * first content.
 */
export function useListEntrance(ready: boolean): (index: number) => number | null {
  const reduce = useReducedMotion();
  const since = useRef<number | null>(null);
  if (ready && since.current === null) since.current = Date.now();
  return useCallback(
    (index: number) => {
      if (reduce || since.current === null || Date.now() - since.current > ENTRANCE.windowMs) return null;
      return entranceDelay(index);
    },
    [reduce],
  );
}

/** A value from 0 to 1, played once after `delayMs` when `play` is set at mount. */
export function useEnter(play: boolean, delayMs = 0, ms: number = duration.slow): Animated.Value {
  const [initial] = useState(play ? 0 : 1);
  const value = useRef(new Animated.Value(initial)).current;
  // Plays only once, on mount, with the timing asked for then.
  const [first] = useState({ ms, delayMs });
  useEffect(() => {
    if (initial === 1) return undefined;
    const run = timing(value, 1, first.ms, { delay: first.delayMs });
    run.start();
    return () => run.stop();
  }, [initial, value, first]);
  return value;
}

