import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Moving, { useAnimatedProps, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

/** How far a row goes by before it is out of sight, in points. */
const LEFT_BY = 18;

/**
 * A row over a sheet of paper, which fades as the page carries it past (`past`, in points) under what stays at the top,
 * so it never stands there cut in half. Once it has faded it takes no touches either.
 */
export function LeavesWhole({ past, style, children }: { past?: SharedValue<number>; style?: StyleProp<ViewStyle>; children: ReactNode }): React.JSX.Element {
  const leaving = useAnimatedStyle(() => ({ opacity: past ? Math.min(1, Math.max(0, 1 - past.get() / LEFT_BY)) : 1 }));
  const touched = useAnimatedProps(() => ({ pointerEvents: past && past.get() >= LEFT_BY ? ('none' as const) : ('auto' as const) }));
  return (
    <Moving.View style={[style, leaving]} animatedProps={touched}>
      {children}
    </Moving.View>
  );
}
