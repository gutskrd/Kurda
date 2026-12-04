import { useMemo, type ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';

/**
 * The top clearance every screen gets on a phone that reports none. A phone held upright always has a camera or a
 * status bar along its top edge, yet some builds (the web build without safe-area support among them) report a top
 * inset of 0, which put titles and menus under the camera. This is the height of a status bar beside a camera cut-out.
 */
export const TOP_FLOOR = 50;

/** The insets as reported, with the top raised to `TOP_FLOOR` on an upright screen that reports none. */
export function flooredInsets(insets: EdgeInsets, width: number, height: number): EdgeInsets {
  return insets.top === 0 && height > width ? { ...insets, top: TOP_FLOOR } : insets;
}

/** Hands every screen below it the floored insets, so each one's own `useSafeAreaInsets` keeps clear of the camera. */
export function SafeAreaFloor({ children }: { children: ReactNode }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const value = useMemo(() => flooredInsets(insets, width, height), [insets, width, height]);
  return <SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>;
}
