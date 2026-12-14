import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, StyleSheet, type LayoutChangeEvent } from 'react-native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { springTo, timing } from './animate';
import { floating } from './floating';
import { GlassFill, useGlassShape } from './LiquidGlass';
import { duration } from './motion';
import { radii } from './tokens';

/** How far up a banner is pushed before letting go sends it away. */
const FLING_PX = 28;
/** How long a banner stays after a finger lets go of it without sending it away. */
const LINGER_MS = 3000;

/**
 * A banner at the top of the screen, drawn as the phone's own: a rounded glass card that drops from under the status bar
 * on a spring and goes back up the way it came, by itself after `stayMs`, or sooner when flicked up or when its contents
 * call `leave`. A finger resting on it holds it there. Under Reduce Motion it fades in and out where it stands.
 */
export function Banner({
  top,
  stayMs,
  onGone,
  testID,
  children,
}: {
  /** How far below the screen's top edge the banners start, so each can start and leave just past that edge. */
  top: number;
  stayMs: number;
  /** Its way out is over: the caller can let it go. */
  onGone: () => void;
  testID: string;
  children: (leave: () => void) => ReactNode;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const glass = useGlassShape('raised');
  const shown = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const [leaving, setLeaving] = useState(false);
  // Where its bottom edge sits below the banners' top, once laid out.
  const [extent, setExtent] = useState(120);
  const clock = useRef<ReturnType<typeof setTimeout>>(undefined);
  const gone = useRef<ReturnType<typeof setTimeout>>(undefined);
  const done = useRef(onGone);
  done.current = onGone;

  const leave = useCallback(() => {
    if (gone.current) return;
    clearTimeout(clock.current);
    setLeaving(true);
    timing(shown, 0, duration.base).start();
    gone.current = setTimeout(() => done.current(), duration.base);
  }, [shown]);
  const wait = useCallback(
    (ms: number) => {
      clearTimeout(clock.current);
      if (!gone.current) clock.current = setTimeout(leave, ms);
    },
    [leave],
  );

  useEffect(() => {
    wait(stayMs);
    return () => {
      clearTimeout(clock.current);
      clearTimeout(gone.current);
    };
  }, [wait, stayMs]);
  useEffect(() => {
    if (gone.current) return;
    const run = reduce ? timing(shown, 1, duration.base) : springTo(shown, 1, 'arrive');
    run.start();
    return () => run.stop();
  }, [shown, reduce]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy < -6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderGrant: () => clearTimeout(clock.current),
        onPanResponderMove: (_, g) => drag.setValue(Math.min(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (g.dy < -FLING_PX || g.vy < -0.5) return leave();
          springTo(drag, 0, 'release').start();
          wait(LINGER_MS);
        },
        onPanResponderTerminate: () => {
          springTo(drag, 0, 'release').start();
          wait(LINGER_MS);
        },
      }),
    [drag, leave, wait],
  );

  const measure = (e: LayoutChangeEvent): void => setExtent(e.nativeEvent.layout.y + e.nativeEvent.layout.height);
  // From its place to just past the screen's top edge, shadow and all.
  const reach = top + extent + floating.raised.shadowRadius;
  const fall = shown.interpolate({ inputRange: [0, 1], outputRange: [-reach, 0] });
  return (
    <Animated.View
      {...pan.panHandlers}
      onLayout={measure}
      onTouchStart={() => clearTimeout(clock.current)}
      onTouchEnd={() => wait(LINGER_MS)}
      onTouchCancel={() => wait(LINGER_MS)}
      accessibilityLiveRegion="polite"
      pointerEvents={leaving ? 'none' : 'auto'}
      accessibilityElementsHidden={leaving}
      importantForAccessibility={leaving ? 'no-hide-descendants' : 'auto'}
      style={[styles.card, ...glass, reduce ? { opacity: shown, transform: [{ translateY: drag }] } : { transform: [{ translateY: Animated.add(fall, drag) }] }]}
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
