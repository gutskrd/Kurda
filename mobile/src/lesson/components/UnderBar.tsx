import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { decorative } from '../../a11y/a11y';
import { clearOf } from '../../theme/palette';

/** How far the lesson's page has slid up under its bar; null where nothing scrolls. */
export const PageSlid = createContext<Animated.Value | null>(null);

/** Nothing to the eye, while a screen reader still finds it: the iPhone passes over what is fully clear. */
const GONE = 0.02;

/** A line over the question that melts away before the bar would slice through its letters. */
export function MeltsUnderBar({ from, to, children }: { from: number; to: number; children: ReactNode }): React.JSX.Element {
  const slid = useContext(PageSlid);
  const opacity = useMemo(() => slid?.interpolate({ inputRange: [from, to], outputRange: [1, GONE], extrapolate: 'clamp' }) ?? 1, [slid, from, to]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

/** How far down the page's edge fades, and how far the page has slid once it does so fully. */
const EDGE = 20;

/** The page's own colour laid over its upper edge once it has slid, so a picture melts under the bar rather than being cut. */
export function PageEdge({ ground }: { ground: string }): React.JSX.Element | null {
  const slid = useContext(PageSlid);
  const opacity = useMemo(() => slid?.interpolate({ inputRange: [0, EDGE], outputRange: [0, 1], extrapolate: 'clamp' }), [slid]);
  if (!opacity) return null;
  return (
    <Animated.View style={[styles.edge, { opacity }]} pointerEvents="none" {...decorative()}>
      <LinearGradient colors={[ground, clearOf(ground)]} style={styles.fill} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  edge: { position: 'absolute', top: 0, left: 0, right: 0, height: EDGE },
  fill: { flex: 1 },
});
