import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View, useWindowDimensions, type ViewProps } from 'react-native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { springTo, timing } from './animate';
import { duration } from './motion';
import { usePageWidth } from './pageWidth';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';
import { radii, spacing, typography } from './tokens';
import { useAnimated } from './useAnimated';

/** How long a button shows its check after the work is done, before its words come back. */
export const DONE_MS = 1200;

/** How long a word about a button stays beside it. */
export const BUBBLE_MS = 2600;

/** How far the bubble keeps from the window's edge and from the button. */
const EDGE = 8;
const GAP = 8;

/** Tells the card a bubble stands in that one has opened or closed. */
const Lift = createContext<((open: boolean) => void) | null>(null);

/**
 * A card's outer view that rises over the cards beside it while a bubble inside it shows: a bubble's own order only
 * ranks it among what is in its card, so a neighbour drawn later would cover it.
 */
export function RisesForBubble({ style, children, ...rest }: ViewProps): React.JSX.Element {
  const [open, setOpen] = useState(0);
  const lift = useCallback((up: boolean) => setOpen((n) => Math.max(0, n + (up ? 1 : -1))), []);
  return (
    <Lift.Provider value={lift}>
      <View {...rest} style={[style, open > 0 ? styles.risen : null]}>
        {children}
      </View>
    </Lift.Provider>
  );
}

/**
 * A word about a button in a small bubble pointing at it, such as why it cannot be pressed yet. `shown` counts the
 * presses that asked, so each one shows it again; it leaves by itself. Screen readers hear it as it appears. It sits
 * over its neighbours rather than among them, so nothing moves, and is kept inside the page.
 */
export function WhyBubble({ text, shown, place = 'above' }: { text: string; shown: number; place?: 'above' | 'below' }): React.JSX.Element | null {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const window = useWindowDimensions().width;
  const page = usePageWidth();
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const p = useAnimated(0);
  const anchor = useRef<View>(null);
  const lift = useContext(Lift);

  useEffect(() => {
    if (!open || !lift) return;
    lift(true);
    return () => lift(false);
  }, [open, lift]);

  useEffect(() => {
    if (shown <= 0) return;
    setOpen(true);
    AccessibilityInfo.announceForAccessibility?.(text);
    p.stopAnimation();
    p.setValue(reduce ? 1 : 0);
    if (!reduce) springTo(p, 1, 'bouncy').start();
    const timer = setTimeout(() => {
      if (reduce) setOpen(false);
      else timing(p, 0, duration.base).start(({ finished }) => finished && setOpen(false));
    }, BUBBLE_MS);
    return () => clearTimeout(timer);
  }, [shown, text, reduce, p]);

  // Kept inside the page: measured once drawn, then nudged along by what spills over an edge.
  const fit = useCallback(
    (width: number) => {
      anchor.current?.measureInWindow?.((x, _y, w) => {
        const left = x + (w - width) / 2;
        const edge = (window - page) / 2 + EDGE;
        const over = Math.min(0, window - edge - (left + width)) + Math.max(0, edge - left);
        setShift(over);
      });
    },
    [window, page],
  );

  if (!open) return null;
  return (
    <View ref={anchor} pointerEvents="none" style={[styles.lane, place === 'above' ? styles.above : styles.below]}>
      <Animated.View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onLayout={(e) => fit(e.nativeEvent.layout.width)}
        style={[
          styles.bubble,
          { backgroundColor: colors.textPrimary, shadowColor: colors.softShadow },
          {
            opacity: p.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
            transform: [
              { translateX: shift },
              { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [place === 'above' ? 4 : -4, 0] }) },
              { scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) },
            ],
          },
        ]}
      >
        <Text style={[styles.text, { color: colors.background }]}>{text}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // A lane far wider than the button, centred on it, so a bubble wider than a small button is still centred on it.
  lane: { position: 'absolute', left: -160, right: -160, alignItems: 'center', zIndex: 20, elevation: 20 },
  // A line at the button's edge that the bubble stands on, or hangs from.
  above: { top: -GAP, height: 0, justifyContent: 'flex-end' },
  below: { bottom: -GAP, height: 0, justifyContent: 'flex-start' },
  bubble: {
    maxWidth: 280,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  text: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  risen: { zIndex: 30 },
});

/** A moment of done: `flash()` sets it for `ms`, as a button’s check after its work succeeds. */
export function useDoneFlash(ms: number = DONE_MS): [boolean, () => void] {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const flash = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setDone(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setDone(false);
    }, ms);
  }, [ms]);
  return [done, flash];
}
