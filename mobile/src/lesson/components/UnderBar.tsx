import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { Animated } from 'react-native';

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
