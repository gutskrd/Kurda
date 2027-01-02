import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LayoutChangeEvent, ViewStyle } from 'react-native';
import { Gesture, type LegacyPanGesture as PanGesture } from 'react-native-gesture-handler';
import { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withTiming, type AnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { duration } from '../theme/motion';
import { glide, letGo, settle, untilCaught } from '../theme/settle';
import { leaveMs } from '../theme/sheetMotion';
import { useSteady } from '../theme/useSteady';
import { SWIPE, SWIPE_FALLBACK_WIDTH, swipeOffset, swipeRest } from './swipe';

/** How long a deleted row takes to slide off, and then to close up so the rows under it rise into its place. */
const LEAVE = { slideMs: 180, closeMs: 180, closeDelayMs: 100 } as const;

/**
 * A notification row under a finger (rules in swipe.ts, shared with the website): it follows the finger, opens past
 * halfway, closes short of it, and is deleted when pulled most of the way across. A movement that starts vertically is
 * the list scrolling for that whole touch. The phone moves the row itself, so a busy screen cannot make it lag.
 *
 * Deleted (`leaving`), it slides off, closes up and reports it is gone; put back, it is simply there again. Under
 * Reduce Motion it still follows the finger but rests, opens, closes and goes at once. `sign` is 1 when the row's start
 * is the left, -1 when it is the right.
 */
export function useRowSwipe({
  open,
  leaving,
  sign,
  onOpen,
  onRemove,
  onGone,
  onTouch,
  onSwiping,
}: {
  open: boolean;
  leaving: boolean;
  sign: 1 | -1;
  onOpen: (open: boolean) => void;
  onRemove: () => void;
  onGone: () => void;
  /** A finger has started pulling this row, so whichever other row was open can close. */
  onTouch: () => void;
  /** Whether a finger is pulling the row now, so the list can hold still. */
  onSwiping: (swiping: boolean) => void;
}): {
  /** How far the row is from rest toward its start, in points (negative toward it). */
  offset: SharedValue<number>;
  /** What the row itself wears, inside a detector of `drag`: its place on the screen, whichever side its start is. */
  slide: AnimatedStyle<ViewStyle>;
  drag: PanGesture;
  /** What is under the row is to be drawn: it is pulled, open, or on its way out. */
  exposed: boolean;
  /** What the row's box wears: its own height, less and less of it while it closes up. */
  box: AnimatedStyle<ViewStyle>;
  width: number;
  /**
   * Whether the touch just ended pulled the row, so it is not a tap; forgotten once asked. A phone cancels the press
   * itself, but a browser still sends a click when the mouse is let go.
   */
  pulled: () => boolean;
  onRowLayout: (e: LayoutChangeEvent) => void;
  onBoxLayout: (e: LayoutChangeEvent) => void;
} {
  const reduce = useReducedMotion();
  const offset = useSharedValue(open ? -SWIPE.open : 0);
  /** Its height at rest, and how much of it is left while it closes up. */
  const tall = useSharedValue(0);
  const closing = useSharedValue(1);
  // Where the row was last sent to rest, so being told what it already is changes nothing.
  const resting = useSharedValue(open ? -SWIPE.open : 0);
  /** The speed it was let go of at, on its way off. */
  const thrown = useSharedValue(0);
  const [exposed, setExposed] = useState(open);
  const [collapsing, setCollapsing] = useState(false);
  const [width, setWidth] = useState(SWIPE_FALLBACK_WIDTH);
  // The open state this row has just asked for itself, already on its way there.
  const asked = useRef<boolean | null>(null);
  // This touch moved the row, so what ends it is not a tap.
  const moved = useRef(false);

  const covered = useSteady(() => setExposed(false));
  const rest = useCallback(
    (to: number, speed: number) => {
      'worklet';
      resting.set(to);
      // A throw finishes on the release spring; anything else on the interface spring.
      offset.set(
        settle(to, speed, speed ? 'release' : 'chrome', (finished) => {
          'worklet';
          if (finished && to === 0 && resting.get() === 0) scheduleOnRN(covered);
        }),
      );
    },
    [offset, resting, covered],
  );

  // Opened or closed from outside: another row opened, a tap closed it, the list scrolled.
  useEffect(() => {
    const own = asked.current === open;
    asked.current = null;
    const to = open ? -SWIPE.open : 0;
    if (own || resting.get() === to) return;
    if (open) setExposed(true);
    rest(to, 0);
  }, [open, rest, resting]);

  // Taken away: off toward its start, and closed up behind it; or put back, when the server kept it.
  const went = useRef(false);
  const gone = useSteady(onGone);
  const across = useSteady(() => {
    if (reduce) return gone();
    setCollapsing(tall.get() > 0);
    // Thrown, it goes on as fast as it was let go of; taken away by a tap, it starts from rest.
    const speed = -thrown.get();
    thrown.set(0);
    offset.set(
      speed > 0
        ? glide(-width, leaveMs(width + offset.get(), speed, LEAVE.slideMs, duration.quick))
        : withTiming(-width, { duration: LEAVE.slideMs, easing: Easing.in(Easing.quad) }),
    );
    closing.set(withDelay(LEAVE.closeDelayMs, withTiming(0, { duration: LEAVE.closeMs, easing: Easing.out(Easing.quad) }, (finished) => finished && scheduleOnRN(gone))));
  });
  useEffect(() => {
    if (!leaving) {
      if (!went.current) return;
      went.current = false;
      resting.set(0);
      offset.set(0);
      closing.set(1);
      setCollapsing(false);
      setExposed(false);
      return;
    }
    went.current = true;
    setExposed(true);
    across();
    // The list leaving the screen meanwhile stops it where it is.
    return () => {
      cancelAnimation(offset);
      cancelAnimation(closing);
    };
  }, [leaving, across, offset, closing, resting]);

  const touched = useSteady(() => {
    moved.current = false;
  });
  const took = useSteady(() => {
    moved.current = true;
    setExposed(true);
    onTouch();
    onSwiping(true);
  });
  const left = useSteady((to: 'away' | 'open' | 'closed') => {
    onSwiping(false);
    if (to === 'away') return onRemove();
    if ((to === 'open') === open) return;
    asked.current = !open;
    onOpen(!open);
  });
  const from = useSharedValue(0);
  const movedAt = useSharedValue(0);
  const drag = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!leaving)
        .activeOffsetX([-SWIPE.slop, SWIPE.slop])
        .failOffsetY([-SWIPE.scroll, SWIPE.scroll])
        .onBegin(() => scheduleOnRN(touched))
        .onStart((e) => {
          // From where the finger caught it, even mid-flight, without the few points it took to decide.
          cancelAnimation(offset);
          from.set(offset.get() - untilCaught(e.translationX, SWIPE.slop) * sign);
          scheduleOnRN(took);
        })
        .onUpdate((e) => {
          offset.set(swipeOffset(from.get(), e.translationX * sign, width));
          movedAt.set(Date.now());
        })
        .onEnd((e) => {
          const speed = sign * letGo(e.velocityX, movedAt.get());
          const to = swipeRest(offset.get(), width, speed);
          if (to === 'away') thrown.set(speed);
          else rest(to === 'open' ? -SWIPE.open : 0, speed);
          scheduleOnRN(left, to);
        }),
    [leaving, sign, width, offset, from, movedAt, thrown, rest, touched, took, left],
  );

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() * sign }] }));
  const box = useAnimatedStyle(() => (collapsing ? { height: closing.get() * tall.get(), overflow: 'hidden' } : {}));

  return {
    offset,
    slide,
    drag,
    exposed,
    box,
    width,
    pulled: () => {
      const was = moved.current;
      moved.current = false;
      return was;
    },
    onRowLayout: (e) => {
      // Measured at rest, not while it closes up.
      if (!collapsing) tall.set(e.nativeEvent.layout.height);
    },
    onBoxLayout: (e) => {
      const w = Math.round(e.nativeEvent.layout.width);
      if (w > 0 && w !== width) setWidth(w);
    },
  };
}
