import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { Gesture, type PanGesture } from 'react-native-gesture-handler';
import { cancelAnimation, useAnimatedStyle, useSharedValue, type SharedValue, type WithSpringConfig } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { ROJ_H, ROJ_W, type RojCorner } from '@kurda/shared';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { Pressable } from '../theme/Pressable';
import { letGo, settle } from '../theme/settle';
import { useSteady } from '../theme/useSteady';
import { useTakesTouch } from '../theme/useTakesTouch';
import { SMALL, cornerAt, cornerBeside, smallAt, type Beside } from './stage';

/**
 * The small one of two sides, the same in the camera, in the editor and in someone's day: its frame, the corner it
 * stands in, the finger that drags or flicks it to another, and how it grows over the whole frame from there.
 */

/** Grown by this, the small picture's frame covers the whole Roj, with its white edge just outside it. */
export const COVER = ROJ_H / (SMALL.height - 2 * SMALL.edge);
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

/** The small picture's frame at `grown` times its size. */
export const smallFrame = (scale: number, grown = 1): { width: number; height: number; borderRadius: number; borderWidth: number } => ({
  width: SMALL.width * scale * grown,
  height: SMALL.height * scale * grown,
  borderRadius: SMALL.radius * scale * grown,
  borderWidth: Math.max(1, SMALL.edge * scale) * grown,
});

/** The same frame grown over the whole Roj, where it stands for as long as it is the large one. */
export function coverFrame(scale: number): ReturnType<typeof smallFrame> & { left: number; top: number } {
  const cover = smallFrame(scale, COVER);
  return { ...cover, left: (ROJ_W * scale - cover.width) / 2, top: (ROJ_H * scale - cover.height) / 2 };
}

/** Where the small picture's own top left stands now, in points. */
export interface CornerSpot {
  x: SharedValue<number>;
  y: SharedValue<number>;
}

/** Takes a frame laid out by `coverFrame` back to the small one's place, for as long as it has not `grown`. */
export function awayFrom(x: number, y: number, grown: number, scale: number): [{ translateX: number }, { translateY: number }, { scale: number }] {
  'worklet';
  const left = 1 - grown;
  return [
    { translateX: left * (x + ((SMALL.width - ROJ_W) * scale) / 2) },
    { translateY: left * (y + ((SMALL.height - ROJ_H) * scale) / 2) },
    { scale: 1 / COVER + (1 - 1 / COVER) * grown },
  ];
}

export interface CornerMoves {
  actions: { name: string; label: string }[];
  act: (name: string) => void;
}

/** The whole small picture as a button; a screen reader moves it with its actions. */
export function CornerButton({ label, onPress, moves, radius }: { label?: string; onPress: () => void; moves: CornerMoves; radius: number }): React.JSX.Element {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityActions={moves.actions}
      onAccessibilityAction={(e) => moves.act(e.nativeEvent.actionName)}
      testID="roj-swap"
      style={({ pressed }) => [StyleSheet.absoluteFill, { borderRadius: radius }, pressed && styles.held]}
    />
  );
}

/**
 * Where the small picture stands: in its corner, under the finger that drags it, or springing to the corner it was let go
 * near. `place` is the style of the view that `finger` is on.
 */
export function useCorner({
  corner,
  scale,
  shut,
  onCorner,
  onHold,
}: {
  corner?: RojCorner;
  scale: number;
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
  const now: RojCorner = corner ?? 'top-left';
  const home = smallAt(now);
  const x = useSharedValue(home.x * scale);
  const y = useSharedValue(home.y * scale);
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
    scheduleOnUI(() => {
      'worklet';
      stands.set(now);
      if (held.get()) return;
      const to = smallAt(now);
      x.set(settle(to.x * scale));
      y.set(settle(to.y * scale));
    });
  }, [now, scale, stands, held, x, y]);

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
          from.set({ x: x.get() - e.translationX, y: y.get() - e.translationY });
        })
        .onUpdate((e) => {
          movedAt.set(Date.now());
          x.set(from.get().x + e.translationX);
          y.set(from.get().y + e.translationY);
        })
        .onEnd((e) => {
          held.set(false);
          const speed = { x: letGo(e.velocityX, movedAt.get()), y: letGo(e.velocityY, movedAt.get()) };
          const middle = { x: SMALL.width / 2 + (x.get() + speed.x * FLICK_AHEAD) / scale, y: SMALL.height / 2 + (y.get() + speed.y * FLICK_AHEAD) / scale };
          const to = cornerAt(middle, closed);
          const rest = smallAt(to);
          x.set(settle(rest.x * scale, speed.x));
          y.set(settle(rest.y * scale, speed.y));
          if (to === stands.get()) return;
          stands.set(to);
          scheduleOnRN(dropped, to);
        }),
    [movable, told, closed, scale, x, y, stands, from, held, movedAt, dropped, hold],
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
