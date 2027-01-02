import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { Gesture, type LegacyPanGesture as PanGesture } from 'react-native-gesture-handler';
import { cancelAnimation, useAnimatedStyle, useSharedValue, type SharedValue, type WithSpringConfig } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import type { RojCorner } from '@kurda/shared';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { Pressable } from '../theme/Pressable';
import { letGo, settle, untilCaught } from '../theme/settle';
import { useSteady } from '../theme/useSteady';
import { useTakesTouch } from '../theme/useTakesTouch';
import { cornerBeside, cornerNear, type Beside, type SidesFrame } from './frame';

/**
 * The small one of two sides, the same in the camera, in the editor, in someone's day and on a post: the corner it stands
 * in, and the finger that drags or flicks it to another.
 */

/** How the small one grows over the frame: quick to start, and it stops where it covers. */
export const GROW: WithSpringConfig = { stiffness: 260, damping: 32, mass: 1, overshootClamping: true };
/** A finger that moved less than this meant to tap. */
const TAP_REACH = 6;
/** How far ahead of the finger, in seconds of its speed, a flick looks for its corner. */
const FLICK_AHEAD = 0.12;

const MOVE_LABEL: Readonly<Record<Beside, TranslationKey>> = {
  up: 'letters.paper.move.up',
  down: 'letters.paper.move.down',
  left: 'letters.paper.move.left',
  right: 'letters.paper.move.right',
};
const WAYS = Object.keys(MOVE_LABEL) as Beside[];

/** Where the small side's own top left stands now, in points. */
export interface CornerSpot {
  x: SharedValue<number>;
  y: SharedValue<number>;
}

export interface CornerMoves {
  actions: { name: string; label: string }[];
  act: (name: string) => void;
}

/** The whole small side as a button; a screen reader moves it with its actions. */
export function CornerButton({ label, onPress, moves, radius, testID = 'side-swap' }: { label?: string; onPress: () => void; moves: CornerMoves; radius: number; testID?: string }): React.JSX.Element {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityActions={moves.actions}
      onAccessibilityAction={(e) => moves.act(e.nativeEvent.actionName)}
      testID={testID}
      style={({ pressed }) => [StyleSheet.absoluteFill, { borderRadius: radius }, pressed && styles.held]}
    />
  );
}

/**
 * Where the small side stands: in its corner, under the finger that drags it, or springing to the corner it was let go
 * near. `place` is the style of the view that `finger` is on.
 */
export function useCorner({
  corner: now,
  frame,
  shut,
  onCorner,
  onHold,
}: {
  corner: RojCorner;
  frame: SidesFrame;
  /** Corners it may not stand in, since something to be tapped is there. */
  shut?: readonly RojCorner[];
  onCorner?: (corner: RojCorner) => void;
  /** A finger is on it, or has left it. */
  onHold?: (held: boolean) => void;
}): {
  at: CornerSpot;
  place: ReturnType<typeof useAnimatedStyle>;
  finger: PanGesture;
  /** For the same view, so a drag of it is not also a tap that trades the two. */
  taken: ReturnType<typeof useTakesTouch> | null;
  moves: CornerMoves;
} {
  const { t } = useI18n();
  const home = frame.spots[now];
  const x = useSharedValue(home.x);
  const y = useSharedValue(home.y);
  /** The corner it stands in or is on its way to, known here before the app has heard of it. */
  const stands = useSharedValue(now);
  const from = useSharedValue({ x: 0, y: 0 });
  const held = useSharedValue(false);
  const movedAt = useSharedValue(0);

  // A corner given from outside, or another size of screen. A finger that has it decides by itself where it goes.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const to = frame.spots[now];
    scheduleOnUI(() => {
      'worklet';
      stands.set(now);
      if (held.get()) return;
      x.set(settle(to.x));
      y.set(settle(to.y));
    });
  }, [now, frame, stands, held, x, y]);

  const dropped = useSteady((to: RojCorner) => {
    haptic('select');
    onCorner?.(to);
  });
  const hold = useSteady((held: boolean) => onHold?.(held));
  const movable = onCorner !== undefined;
  const told = onHold !== undefined;
  const closed = useMemo(() => (shut ? [...shut] : []), [shut]);
  const finger = useMemo(
    () =>
      Gesture.Pan()
        .enabled(movable)
        .minDistance(TAP_REACH)
        .averageTouches(true)
        .onBegin(() => {
          if (told) scheduleOnRN(hold, true);
        })
        .onFinalize(() => {
          if (told) scheduleOnRN(hold, false);
        })
        .onStart((e) => {
          cancelAnimation(x);
          cancelAnimation(y);
          held.set(true);
          from.set({ x: x.get() - untilCaught(e.translationX, TAP_REACH), y: y.get() - untilCaught(e.translationY, TAP_REACH) });
        })
        .onUpdate((e) => {
          movedAt.set(Date.now());
          x.set(from.get().x + e.translationX);
          y.set(from.get().y + e.translationY);
        })
        .onEnd((e) => {
          held.set(false);
          const speed = { x: letGo(e.velocityX, movedAt.get()), y: letGo(e.velocityY, movedAt.get()) };
          const middle = { x: x.get() + frame.small.width / 2 + speed.x * FLICK_AHEAD, y: y.get() + frame.small.height / 2 + speed.y * FLICK_AHEAD };
          const to = cornerNear(middle, frame, closed);
          const rest = frame.spots[to];
          x.set(settle(rest.x, speed.x));
          y.set(settle(rest.y, speed.y));
          if (to === stands.get()) return;
          stands.set(to);
          scheduleOnRN(dropped, to);
        }),
    [movable, told, closed, frame, x, y, stands, from, held, movedAt, dropped, hold],
  );
  const taken = useTakesTouch('any', TAP_REACH);
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }] }));

  // A screen reader moves it a corner at a time.
  const ways = movable ? WAYS.filter((way) => cornerBeside(now, way) !== now && !closed.includes(cornerBeside(now, way))) : [];
  const moves = {
    actions: ways.map((way) => ({ name: way, label: t(MOVE_LABEL[way]) })),
    act: (name: string): void => {
      const way = ways.find((w) => w === name);
      if (way) onCorner?.(cornerBeside(now, way));
    },
  };
  return { at: { x, y }, place, finger, taken: movable ? taken : null, moves };
}

const styles = StyleSheet.create({ held: { backgroundColor: 'rgba(23,36,43,0.24)' } });
