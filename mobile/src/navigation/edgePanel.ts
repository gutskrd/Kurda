import { useEffect, useMemo } from 'react';
import { BackHandler, Platform, type ViewStyle } from 'react-native';
import { Gesture, type LegacyPanGesture as PanGesture } from 'react-native-gesture-handler';
import { Extrapolation, cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, type AnimatedStyle } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { rubberBand, snapTarget } from '@kurda/shared';
import { DRAG_SLOP } from '../theme/motion';
import { letGo, settle, untilCaught } from '../theme/settle';
import { useSteady } from '../theme/useSteady';

/**
 * How a panel attached to a side of the screen moves: in and out on the interface spring, dragged shut by a finger, and
 * shut by Android's back. The menu and the new-message panel both use it.
 *
 * `sign` is 1 for the right edge and -1 for the left. The panel wears `slide` inside a detector of `drag`, and the scrim
 * under it `scrim`. Under Reduce Motion the panel is simply there or not.
 */
export function useEdgePanel({
  open,
  onClose,
  width,
  sign,
}: {
  open: boolean;
  onClose: () => void;
  width: number;
  sign: 1 | -1;
}): { drag: PanGesture; slide: AnimatedStyle<ViewStyle>; scrim: AnimatedStyle<ViewStyle> } {
  /** How far it is from open, in points towards its edge: 0 is open, `width` is gone. It starts out gone, so it slides in even if it is built as it opens. */
  const away = useSharedValue(width);
  /** Where it is on its way to, so a panel a finger has already thrown shut is not sent again. */
  const bound = useSharedValue(width);

  useEffect(() => {
    const to = open ? 0 : width;
    if (bound.get() === to) return;
    bound.set(to);
    away.set(settle(to, 0, 'chrome'));
  }, [open, away, bound, width]);

  // The system back gesture closes the panel before it leaves the screen.
  useEffect(() => {
    // BackHandler is Android-only; the web build logs an error if it is touched.
    if (!open || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [open, onClose]);

  /**
   * Drag it shut. Only horizontal movement claims the gesture, so a list inside still scrolls. It follows the finger
   * towards its edge and rubber-bands the other way; let go, it goes where the flick would carry it, at the finger's
   * speed.
   */
  const close = useSteady(onClose);
  const from = useSharedValue(0);
  const movedAt = useSharedValue(0);
  const drag = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-DRAG_SLOP, DRAG_SLOP])
        .failOffsetY([-DRAG_SLOP, DRAG_SLOP])
        .onStart((e) => {
          // From where the finger caught it, even mid-flight.
          cancelAnimation(away);
          from.set(away.get() - sign * untilCaught(e.translationX, DRAG_SLOP));
        })
        .onUpdate((e) => {
          // Positive is towards the edge it came from.
          const at = from.get() + sign * e.translationX;
          away.set(at < 0 ? -rubberBand(-at, width) : Math.min(at, width));
          movedAt.set(Date.now());
        })
        .onEnd((e) => {
          const speed = sign * letGo(e.velocityX, movedAt.get());
          // From where the finger lifted: a slow phone may not have drawn its last steps yet.
          const to = snapTarget(from.get() + sign * e.translationX, speed, [0, width]);
          bound.set(to);
          away.set(settle(to, speed));
          if (to > 0) scheduleOnRN(close);
        }),
    [away, bound, from, movedAt, sign, width, close],
  );

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: sign * away.get() }] }));
  const scrim = useAnimatedStyle(() => ({ opacity: interpolate(away.get(), [0, width], [1, 0], Extrapolation.CLAMP) }));
  return { drag, slide, scrim };
}

/**
 * Panels open over a screen close when a page is pushed over it; left open underneath, they took Android's back from
 * the page in front.
 */
export function useCloseOnBlur(navigation: { addListener: (type: 'blur', listener: () => void) => () => void }, close: () => void): void {
  useEffect(() => navigation.addListener('blur', close), [navigation, close]);
}
