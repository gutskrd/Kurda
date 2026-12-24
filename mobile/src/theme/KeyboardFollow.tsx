import { useLayoutEffect, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { KeyboardGestureArea, useKeyboardHandler, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Moving, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useFootRoomTaken } from '../navigation/footRoom';

/** The `nativeID` of a field in a bar at a page's foot, by which an iPhone lets the finger take the keyboard from the bar's top on. */
export const BAR_FIELD = 'bar-field';

const IOS = Platform.OS === 'ios';

/**
 * The part of a page over the keyboard, reaching down to the screen's bottom edge, with something to type in at its foot.
 * It moves with the keyboard in the phone's own engine, up and down alike, and under the finger that pulls the keyboard
 * away (`keyboardDismissMode="interactive"` on the scroller, from the top of the `useFootBar` bar on).
 *
 * `newestBelow` is for a chat, whose messages stand on the bar and rise with it. Anything else keeps its place and gives
 * up room at the foot. `behind` is how much of the foot is only room for the home indicator and may go behind the
 * keyboard (`useBarRoom`).
 */
export function KeyboardFollow({ newestBelow = false, behind = 0, children }: { newestBelow?: boolean; behind?: number; children: ReactNode }): React.JSX.Element {
  const bar = useFootRoomTaken();
  const { height } = useReanimatedKeyboardAnimation();
  /** How far the foot is up as the keyboard moves, and where it stands once the keyboard is still. */
  const up = useSharedValue(0);
  const still = useSharedValue(0);
  /** Where it is on its way to: an iPhone moves what is set as its keyboard starts along with it, by itself. */
  const bound = useSharedValue(0);

  // A page opened while the keyboard is up starts above it.
  useLayoutEffect(() => {
    const now = -height.get();
    for (const value of [up, still, bound]) value.set(now);
  }, [height, up, still, bound]);

  useKeyboardHandler(
    {
      onStart: (e) => {
        'worklet';
        if (IOS) bound.set(e.height);
        if (e.height === 0) still.set(0);
      },
      onMove: (e) => {
        'worklet';
        up.set(e.height);
        if (!IOS) bound.set(e.height);
      },
      onInteractive: (e) => {
        'worklet';
        up.set(e.height);
        bound.set(e.height);
        still.set(0);
      },
      onEnd: (e) => {
        'worklet';
        up.set(e.height);
        bound.set(e.height);
        still.set(e.height);
      },
    },
    [],
  );

  const follows = useAnimatedStyle(() => {
    const over = (keyboard: number): number => {
      'worklet';
      return Math.max(0, keyboard - behind);
    };
    // A chat is moved whole, which costs nothing while it moves; its list is given the room it really has once all is still.
    return newestBelow
      ? { paddingTop: over(still.get()), paddingBottom: 0, transform: [{ translateY: -over(bound.get()) }] }
      : { paddingTop: 0, paddingBottom: over(up.get()), transform: [{ translateY: 0 }] };
  });

  return (
    <View style={styles.clip}>
      <KeyboardGestureArea style={styles.flex} interpolator="ios" enableSwipeToDismiss={bar > 0} offset={bar} textInputNativeID={BAR_FIELD}>
        <Moving.View style={[styles.flex, follows]}>{children}</Moving.View>
      </KeyboardGestureArea>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // What rises past the top goes under the header, not over it.
  clip: { flex: 1, overflow: 'hidden' },
});
