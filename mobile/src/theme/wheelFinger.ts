import { useMemo } from 'react';
import { Gesture, type PanGesture } from 'react-native-gesture-handler';
import { makeMutable } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { Spot } from './wheelShape';
import { useSteady } from './useSteady';

/**
 * The finger that holds something down and, without lifting, chooses from the round menu it opened (theme/Wheel.tsx).
 * The finger stays with what it landed on, which goes on telling where it is, and the wheel, drawn over everything, reads
 * it here. There is one finger and one wheel, so there is one of these.
 */
export const finger = {
  /** Where it is, in the window's points. */
  x: makeMutable(0),
  y: makeMutable(0),
  down: makeMutable(false),
  /** Where it was when the ring now on the screen opened: until it has moved from there, it has chosen nothing. */
  fromX: makeMutable(0),
  fromY: makeMutable(0),
  armed: makeMutable(false),
};

/**
 * A finger held still for `ms` on something opens its round menu there, and is followed from then on. Moving first makes
 * it a scroll or a swipe, as ever. Without `onHold` nothing is held.
 */
export function useWheelHold(ms: number, onHold: ((at: Spot) => void) | undefined): PanGesture {
  const held = useSteady((x: number, y: number) => onHold?.({ x, y }));
  const can = onHold !== undefined;
  return useMemo(
    () =>
      Gesture.Pan()
        .enabled(can)
        .activateAfterLongPress(ms)
        // Two fingers mean something else.
        .onTouchesDown((e, state) => {
          if (e.numberOfTouches > 1 && !finger.down.get()) state.fail();
        })
        .onStart((e) => {
          finger.x.set(e.absoluteX);
          finger.y.set(e.absoluteY);
          finger.fromX.set(e.absoluteX);
          finger.fromY.set(e.absoluteY);
          finger.armed.set(false);
          finger.down.set(true);
          scheduleOnRN(held, e.absoluteX, e.absoluteY);
        })
        .onUpdate((e) => {
          finger.x.set(e.absoluteX);
          finger.y.set(e.absoluteY);
        })
        .onEnd((_e, lifted) => {
          // Taken away by a call or the phone's own gesture, it has chosen nothing.
          if (!lifted) finger.armed.set(false);
          finger.down.set(false);
        }),
    [can, held, ms],
  );
}
