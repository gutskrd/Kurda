import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, StyleSheet } from 'react-native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useScreenReaderAnswer } from '../a11y/useScreenReader';
import { springTo, timing } from './animate';
import { GlassFill, useGlassShape } from './LiquidGlass';
import { duration } from './motion';
import { radii } from './tokens';

/** How far down a banner is pulled before letting go sends it away. */
const FLING_PX = 28;
/** How long a banner stays after a finger lets go of it without sending it away. */
const LINGER_MS = 3000;
/** The least a timed banner stays while a screen reader is on, so there is time to reach it. */
export const BANNER_READER_MS = 10_000;
/** How far below its place a banner starts, and sinks back to as it goes. */
const RISE = 24;
/** How far it gives when pulled up, away from its way out. */
const GIVE = 12;

/**
 * Every in-app notice's card (navigation/footStack.ts places them): a rounded glass card that rises into its place at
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
  const glass = useGlassShape('raised');
  const shown = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const [leaving, setLeaving] = useState(false);
  const clock = useRef<ReturnType<typeof setTimeout>>(undefined);
  const gone = useRef<ReturnType<typeof setTimeout>>(undefined);
  const done = useRef(onGone);
  done.current = onGone;
  const stay = stayMs === undefined ? undefined : reader ? Math.max(stayMs, BANNER_READER_MS) : stayMs;

  const leave = useCallback(() => {
    if (gone.current) return;
    clearTimeout(clock.current);
    setLeaving(true);
    timing(shown, 0, duration.base).start();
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
    const run = reduce ? timing(shown, 1, duration.base) : springTo(shown, 1, 'arrive');
    run.start();
    return () => run.stop();
  }, [shown, reduce]);

  const linger = stay === undefined ? undefined : LINGER_MS;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderGrant: () => clearTimeout(clock.current),
        // Down follows the finger; up gives a little and no more.
        onPanResponderMove: (_, g) => drag.setValue(g.dy > 0 ? g.dy : Math.max(g.dy * 0.25, -GIVE)),
        onPanResponderRelease: (_, g) => {
          if (g.dy > FLING_PX || g.vy > 0.5) return leave();
          springTo(drag, 0, 'release').start();
          wait(linger);
        },
        onPanResponderTerminate: () => {
          springTo(drag, 0, 'release').start();
          wait(linger);
        },
      }),
    [drag, leave, wait, linger],
  );

  const rise = shown.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] });
  const fade = shown.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  return (
    <Animated.View
      {...pan.panHandlers}
      onTouchStart={() => clearTimeout(clock.current)}
      onTouchEnd={() => wait(linger)}
      onTouchCancel={() => wait(linger)}
      accessibilityLiveRegion="polite"
      pointerEvents={leaving ? 'none' : 'auto'}
      accessibilityElementsHidden={leaving}
      importantForAccessibility={leaving ? 'no-hide-descendants' : 'auto'}
      style={[
        styles.card,
        ...glass,
        reduce ? { opacity: shown, transform: [{ translateY: drag }] } : { opacity: fade, transform: [{ translateY: Animated.add(rise, drag) }] },
      ]}
      testID={testID}
    >
      <GlassFill radius={radii.xl} lift="raised" />
      {children(leave)}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', maxWidth: 420, borderRadius: radii.xl },
});
