import { useMemo } from 'react';
import { Gesture, type LegacyPanGesture as PanGesture } from 'react-native-gesture-handler';
import { makeMutable, useSharedValue } from 'react-native-reanimated';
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
  /** When it last left the glass after holding something. */
  liftedAt: makeMutable(0),
};

/**
 * How long a finger rests on something before its round menu opens: the phones' own measure for holding. Shorter, and a
 * thumb resting while its owner reads, or about to scroll, brings the menu out.
 */
export const HELD_MS = 500;
/** Over the last part of it the finger has to be still: one that creeps further than this is setting off to scroll. */
const STILL_MS = 200;
const CREEP = 4;
/** A list that moved this lately is moving still, and a finger landing on it only catches it. */
const CAUGHT_MS = 150;

const movedAt = makeMutable(0);
/** Told by the lists whose posts can be held, as they move. */
export function listMoves(): void {
  movedAt.set(Date.now());
}

/**
 * A finger held still on something opens its round menu there, and is followed from then on. One that moves first scrolls
 * or swipes, as ever. Without `onHold` nothing is held.
 */
export function useWheelHold(onHold: ((at: Spot) => void) | undefined): PanGesture {
  const held = useSteady((x: number, y: number) => onHold?.({ x, y }));
  const can = onHold !== undefined;
  const landed = useSharedValue({ at: 0, x: 0, y: 0 });
  return useMemo(
    () =>
      Gesture.Pan()
        .enabled(can)
        .activateAfterLongPress(HELD_MS)
        .onTouchesDown((e, state) => {
          if (finger.down.get()) return;
          const [touch] = e.allTouches;
          const now = Date.now();
          // Two fingers mean something else.
          if (!touch || e.numberOfTouches > 1 || now - movedAt.get() < CAUGHT_MS) return state.fail();
          landed.set({ at: now, x: touch.absoluteX, y: touch.absoluteY });
        })
        .onTouchesMove((e, state) => {
          const [touch] = e.allTouches;
          if (!touch || finger.down.get()) return;
          const { at, x, y } = landed.get();
          if (Date.now() - at < HELD_MS - STILL_MS) landed.set({ at, x: touch.absoluteX, y: touch.absoluteY });
          else if (Math.hypot(touch.absoluteX - x, touch.absoluteY - y) > CREEP) state.fail();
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
          finger.liftedAt.set(Date.now());
          finger.down.set(false);
        }),
    [can, held, landed],
  );
}
