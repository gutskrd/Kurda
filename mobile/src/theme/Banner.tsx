import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Extrapolation, cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDecay } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useScreenReaderAnswer } from '../a11y/useScreenReader';
import { duration } from './motion';
import { glide, letGo, settle } from './settle';
import { SolidEdge, useSolidCard } from './SolidCard';
import { radii } from './tokens';
import { useSteady } from './useSteady';
import { useNewest } from './useNewest';

/** How far down a banner is pulled before letting go sends it away. */
const FLING_PX = 28;
/** The speed down, in points per second, that sends it away from anywhere. */
const FLING_SPEED = 500;
/** A finger that has moved this far up or down is moving the banner. */
const PULL_SLOP = 6;
/** How long a banner stays after a finger lets go of it without sending it away. */
const LINGER_MS = 3000;
/** The least a timed banner stays while a screen reader is on, so there is time to reach it. */
export const BANNER_READER_MS = 10_000;
/** How far below its place a banner starts, and sinks back to as it goes. */
const RISE = 24;
/** How far it gives when pulled up, away from its way out. */
const GIVE = 12;

/**
 * Every in-app notice's card (navigation/footStack.ts places them): a rounded card that rises into its place at
 * the foot of the screen on a spring and sinks back the way it came, by itself after `stayMs`, or sooner when flicked
 * down or when its contents call `leave`. Without `stayMs` it stays until answered. A finger resting on it holds it
 * there. Under Reduce Motion it fades in and out where it stands.
 */
export function Banner({
  stayMs,
  onGone,
  testID,
  children,
}: {
  stayMs?: number;
  /** Its way out is over: the caller can let it go. */
  onGone: () => void;
  testID: string;
  children: (leave: () => void) => ReactNode;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const reader = useScreenReaderAnswer();
  const card = useSolidCard();
  const shown = useSharedValue(0);
  const drag = useSharedValue(0);
  const movedAt = useSharedValue(0);
  const [leaving, setLeaving] = useState(false);
  const clock = useRef<ReturnType<typeof setTimeout>>(undefined);
  const gone = useRef<ReturnType<typeof setTimeout>>(undefined);
  const done = useRef(onGone);
  useNewest(done, onGone);
  const stay = stayMs === undefined ? undefined : reader ? Math.max(stayMs, BANNER_READER_MS) : stayMs;

  const leave = useCallback(() => {
    if (gone.current) return;
    clearTimeout(clock.current);
    setLeaving(true);
    shown.set(glide(0));
    gone.current = setTimeout(() => done.current(), duration.base);
  }, [shown]);
  const wait = useCallback(
    (ms: number | undefined) => {
      clearTimeout(clock.current);
      if (ms !== undefined && !gone.current) clock.current = setTimeout(leave, ms);
    },
    [leave],
  );

  useEffect(() => {
    wait(stay);
    return () => clearTimeout(clock.current);
  }, [wait, stay]);
  useEffect(() => () => clearTimeout(gone.current), []);
  useEffect(() => {
    if (gone.current) return;
    shown.set(reduce ? 1 : settle(1, 0, 'arrive'));
  }, [shown, reduce]);

  // A finger on it holds it there, whether or not it goes on to pull it.
  const hold = useSteady(() => clearTimeout(clock.current));
  const linger = useSteady(() => wait(stay === undefined ? undefined : LINGER_MS));
  const away = useSteady(leave);
  const pull = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-PULL_SLOP, PULL_SLOP])
        .failOffsetX([-2 * PULL_SLOP, 2 * PULL_SLOP])
        .onBegin(() => scheduleOnRN(hold))
        .onStart(() => cancelAnimation(drag))
        // Down follows the finger; up gives a little and no more.
        .onUpdate((e) => {
          drag.set(e.translationY > 0 ? e.translationY : Math.max(e.translationY * 0.25, -GIVE));
          movedAt.set(Date.now());
        })
        .onEnd((e) => {
          const speed = letGo(e.velocityY, movedAt.get());
          if (drag.get() > FLING_PX || speed > FLING_SPEED) {
            drag.set(withDecay({ velocity: Math.max(0, speed) }));
            scheduleOnRN(away);
          } else {
            drag.set(settle(0, speed));
          }
        })
        .onFinalize(() => scheduleOnRN(linger)),
    [drag, movedAt, hold, linger, away],
  );

  const place = useAnimatedStyle(() => {
    const up = shown.get();
    if (reduce) return { opacity: up, transform: [{ translateY: drag.get() }] };
    return { opacity: interpolate(up, [0, 0.5, 1], [0, 1, 1], Extrapolation.CLAMP), transform: [{ translateY: (1 - up) * RISE + drag.get() }] };
  });
  return (
    <GestureDetector gesture={pull}>
      <Animated.View
        accessibilityLiveRegion="polite"
        pointerEvents={leaving ? 'none' : 'auto'}
        accessibilityElementsHidden={leaving}
        importantForAccessibility={leaving ? 'no-hide-descendants' : 'auto'}
        style={[styles.card, ...card, place]}
        testID={testID}
      >
        <SolidEdge radius={radii.xl} />
        {children(leave)}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', maxWidth: 420, borderRadius: radii.xl },
});
