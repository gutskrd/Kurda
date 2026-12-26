import { useLayoutEffect, useRef } from 'react';
import { useAnimatedReaction, useSharedValue, scrollTo, withDelay, type AnimatedRef, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import type { ScrollView } from '../theme/Scroll';
import { duration } from '../theme/motion';
import { glide, settle } from '../theme/settle';
import type { CarriageMove } from './caret';

/**
 * Where a carriage's head and rod stand on the sheet, in points, on their way to the caret. A key moves the head along;
 * a new line sends it back. On a page that can be rolled (`PageRoll`) the rod then stands still on the screen and the
 * paper goes up under it, as a platen feeds it: the page's scroll and the rod's place are one movement.
 */

/** The page a sheet lies on, rolled by the carriage (letters/usePaperScroll.ts). */
export interface PageRoll {
  ref: AnimatedRef<ScrollView>;
  /** Takes the page to be rolled on by `by`, and tells how far it can go and where it then stands. */
  begin: (by: number) => { by: number; end: number };
  /** The page is still again. */
  done: () => void;
}

/** How long the paper takes to feed up a line. */
const FEED_MS = 170;
/** How long after its key the head steps on: the hammer strikes first. */
const STEP_AFTER_MS = 45;

export function useRide({
  x: toX,
  y: toY,
  line,
  move,
  roll,
  strikes,
}: {
  x: number;
  y: number;
  /** The caret's line, whose change is what feeds the paper. */
  line: number;
  move: CarriageMove;
  roll?: PageRoll;
  /** The head strikes each letter before it steps on. */
  strikes: boolean;
}): { x: SharedValue<number>; y: SharedValue<number> } {
  const reduce = useReducedMotion();
  const x = useSharedValue(toX);
  const y = useSharedValue(toY);
  /** While the page rolls: where it ends, the rod's place then, and how far the page goes for each point of the rod's. */
  const rolling = useSharedValue<{ end: number; rod: number; share: number } | null>(null);
  const was = useRef({ line, y: toY });

  useLayoutEffect(() => {
    if (reduce || move === 'jump') x.set(toX);
    else if (move === 'return') {
      haptic('tap');
      x.set(glide(toX));
    } else x.set(strikes ? withDelay(STEP_AFTER_MS, glide(toX, duration.quick)) : settle(toX));
  }, [x, toX, move, reduce, strikes, line]);

  useLayoutEffect(() => {
    const before = was.current;
    was.current = { line, y: toY };
    const by = toY - before.y;
    if (by === 0) return;
    if (line === before.line || move === 'jump' || !roll) {
      rolling.set(null);
      y.set(toY);
      return;
    }
    const page = roll.begin(by);
    rolling.set({ end: page.end, rod: toY, share: page.by / by });
    const { done } = roll;
    if (reduce) {
      y.set(toY);
      done();
      return;
    }
    y.set(
      glide(toY, FEED_MS, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(done);
      }),
    );
  }, [y, toY, line, move, reduce, roll, rolling]);

  const page = roll?.ref;
  useAnimatedReaction(
    () => y.get(),
    (now) => {
      const to = rolling.get();
      if (to && page) scrollTo(page, 0, to.end - (to.rod - now) * to.share, false);
    },
  );
  return { x, y };
}
