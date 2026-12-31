import { useCallback, useMemo, useRef } from 'react';
import { I18nManager, type ViewStyle } from 'react-native';
import { Gesture, type PanGesture } from 'react-native-gesture-handler';
import { interpolate, useAnimatedStyle, useSharedValue, type AnimatedStyle } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { haptic } from '../feedback/haptics';
import { letGo, settle, untilCaught } from '../theme/settle';
import { useSteady } from '../theme/useSteady';

/** How far a finger goes before it is a pull, and how far down or up before it is the thread scrolling. */
const SLOP = 14;
const SCROLL = 10;
/** Pulled this far, letting go answers; past it the message gives less and less. */
export const REPLY_AT = 52;
const GIVE = 0.22;

/** Where a message stands under a finger that has pulled it `by` points. */
export function replyPull(by: number): number {
  'worklet';
  return by <= REPLY_AT ? Math.max(0, by) : REPLY_AT + (by - REPLY_AT) * GIVE;
}

/**
 * Pulling a message aside to answer it. It follows the finger, knocks once where letting go will answer, and springs back
 * either way. It goes against the direction the phone's own swipe back takes, which starts anywhere on a page, so neither
 * is ever mistaken for the other.
 */
export function useReplySwipe(onReply: (() => void) | undefined): {
  pull: PanGesture;
  /** What the message wears. */
  aside: AnimatedStyle<ViewStyle>;
  /** What the arrow in the room it leaves wears. */
  arrow: AnimatedStyle<ViewStyle>;
  /** Whether that room is at the right. */
  right: boolean;
  /** Whether the touch just ended pulled it, so it is not a tap; forgotten once asked. */
  pulled: () => boolean;
} {
  const sign = I18nManager.isRTL ? 1 : -1;
  const on = onReply !== undefined;
  const offset = useSharedValue(0);
  const from = useSharedValue(0);
  const ready = useSharedValue(false);
  const movedAt = useSharedValue(0);
  const moved = useRef(false);
  const touched = useSteady(() => {
    moved.current = false;
  });
  const took = useSteady(() => {
    moved.current = true;
  });
  const knock = useSteady(() => haptic('tap'));
  const answer = useSteady(() => onReply?.());
  const pull = useMemo(
    () =>
      Gesture.Pan()
        .enabled(on)
        .activeOffsetX(sign * SLOP)
        .failOffsetX(-sign * SCROLL)
        .failOffsetY([-SCROLL, SCROLL])
        .onBegin(() => scheduleOnRN(touched))
        .onStart((e) => {
          // From where the finger caught it, without the few points it took to decide.
          from.set(untilCaught(e.translationX, SLOP) * sign);
          scheduleOnRN(took);
        })
        .onUpdate((e) => {
          const at = replyPull(e.translationX * sign - from.get());
          if (at >= REPLY_AT !== ready.get()) {
            ready.set(at >= REPLY_AT);
            if (at >= REPLY_AT) scheduleOnRN(knock);
          }
          offset.set(at);
          movedAt.set(Date.now());
        })
        .onEnd(() => {
          if (ready.get()) scheduleOnRN(answer);
        })
        .onFinalize((e) => {
          ready.set(false);
          if (offset.get() !== 0) offset.set(settle(0, sign * letGo(e.velocityX, movedAt.get()), 'chrome'));
        }),
    [on, sign, offset, from, ready, movedAt, touched, took, knock, answer],
  );
  const aside = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() * sign }] }));
  const arrow = useAnimatedStyle(() => ({
    opacity: interpolate(offset.get(), [8, REPLY_AT], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(offset.get(), [8, REPLY_AT - 1, REPLY_AT], [0.6, 0.86, 1], 'clamp') }],
  }));
  const pulled = useCallback((): boolean => {
    const was = moved.current;
    moved.current = false;
    return was;
  }, []);
  return { pull, aside, arrow, right: sign < 0, pulled };
}
