import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import type { SpotName } from '../tips';

/** Where a question's parts are kept for the tip to find (LessonTip.tsx); null outside a lesson. */
export const TipSpots = createContext<Map<SpotName, View> | null>(null);

/** A part of a question a tip can light up. */
export function TipSpot({ name, style, children }: { name: SpotName; style?: StyleProp<ViewStyle>; children: ReactNode }): React.JSX.Element {
  const spots = useContext(TipSpots);
  const at = useRef<View>(null);
  useLayoutEffect(() => {
    const view = at.current;
    if (!spots || !view) return;
    spots.set(name, view);
    // The question before this one leaves after it came, and takes only its own part with it.
    return () => {
      if (spots.get(name) === view) spots.delete(name);
    };
  }, [spots, name]);
  return (
    <View ref={at} collapsable={false} style={style}>
      {children}
    </View>
  );
}
