import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, type GestureResponderHandlers } from 'react-native';
import { ROJ_H, ROJ_W, type RojCorner } from '@kurda/shared';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { DragSamples, releaseSpring } from '../theme/animate';
import { Pressable } from '../theme/Pressable';
import { SMALL, cornerAt, cornerBeside, smallAt, type Beside } from './stage';

/**
 * The small picture of a Rûbirû, the same in the camera, in the editor and in someone's day: its frame, the corner it
 * stands in, the finger that drags or flicks it to another, and how it grows over the whole frame from there.
 */

/** Grown by this, the small picture's frame covers the whole Roj, with its white edge just outside it. */
export const COVER = ROJ_H / (SMALL.height - 2 * SMALL.edge);
/** How the small one grows over the frame: quick to start, and it stops where it covers. */
export const GROW = { toValue: 1, stiffness: 260, damping: 32, mass: 1, overshootClamping: true, restDisplacementThreshold: 0.001, restSpeedThreshold: 0.01, useNativeDriver: true } as const;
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

/** Takes a frame laid out by `coverFrame` back to the small one's place `at`, for as long as it has not `grown`. */
export function awayFrom(at: Animated.ValueXY, grown: Animated.Value, scale: number) {
  const left = Animated.subtract(1, grown);
  const box = smallFrame(scale);
  return [
    { translateX: Animated.multiply(left, Animated.add(at.x, (box.width - ROJ_W * scale) / 2)) },
    { translateY: Animated.multiply(left, Animated.add(at.y, (box.height - ROJ_H * scale) / 2)) },
    { scale: grown.interpolate({ inputRange: [0, 1], outputRange: [1 / COVER, 1] }) },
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

/** Where the small picture stands: in its corner, under the finger that drags it, or springing to the corner it was let go near. */
export function useCorner({ corner, scale, reduce, onCorner }: { corner?: RojCorner; scale: number; reduce: boolean; onCorner?: (corner: RojCorner) => void }): {
  at: Animated.ValueXY;
  handlers: Partial<GestureResponderHandlers>;
  moves: CornerMoves;
} {
  const { t } = useI18n();
  const now: RojCorner = corner ?? 'top-left';
  const home = smallAt(now);
  const [at] = useState(() => new Animated.ValueXY({ x: home.x * scale, y: home.y * scale }));
  const samples = useRef({ x: new DragSamples(), y: new DragSamples() }).current;

  const spring = (to: RojCorner, velocity: { x: number; y: number }): void => {
    const { x, y } = smallAt(to);
    if (reduce) {
      at.setValue({ x: x * scale, y: y * scale });
      return;
    }
    Animated.parallel([releaseSpring(at.x, x * scale, velocity.x), releaseSpring(at.y, y * scale, velocity.y)]).start();
  };
  // A corner given from outside, or another size of screen.
  const first = useRef(true);
  const flicked = useRef({ x: 0, y: 0 });
  const settle = useEffectEvent(spring);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    settle(now, flicked.current);
    flicked.current = { x: 0, y: 0 };
  }, [now, scale]);

  const letGo = (moved: { x: number; y: number }): void => {
    const velocity = { x: samples.x.velocity(), y: samples.y.velocity() };
    const to = cornerAt({
      x: home.x + SMALL.width / 2 + (moved.x + velocity.x * FLICK_AHEAD) / scale,
      y: home.y + SMALL.height / 2 + (moved.y + velocity.y * FLICK_AHEAD) / scale,
    });
    if (to === now) {
      spring(now, velocity);
      return;
    }
    haptic('select');
    flicked.current = velocity;
    onCorner?.(to);
  };
  const drag = (moved: { x: number; y: number }): void => {
    samples.x.add(moved.x);
    samples.y.add(moved.y);
    at.setValue({ x: home.x * scale + moved.x, y: home.y * scale + moved.y });
  };
  const latest = useRef({ drag, letGo });
  useEffect(() => {
    latest.current = { drag, letGo };
  });

  const movable = onCorner !== undefined;
  const handlers = useMemo(() => {
    if (!movable) return {};
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.hypot(g.dx, g.dy) > TAP_REACH,
      onMoveShouldSetPanResponderCapture: (_, g) => Math.hypot(g.dx, g.dy) > TAP_REACH,
      onPanResponderGrant: () => at.stopAnimation(),
      onPanResponderMove: (_, g) => latest.current.drag({ x: g.dx, y: g.dy }),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => latest.current.letGo({ x: g.dx, y: g.dy }),
      onPanResponderTerminate: (_, g) => latest.current.letGo({ x: g.dx, y: g.dy }),
    }).panHandlers;
  }, [movable, at]);

  // A screen reader moves it a corner at a time.
  const ways = movable ? WAYS.filter((way) => cornerBeside(now, way) !== now) : [];
  const moves = {
    actions: ways.map((way) => ({ name: way, label: t(MOVE_LABEL[way]) })),
    act: (name: string): void => {
      const way = ways.find((w) => w === name);
      if (way) onCorner?.(cornerBeside(now, way));
    },
  };
  return { at, handlers, moves };
}

const styles = StyleSheet.create({ held: { backgroundColor: 'rgba(23,36,43,0.24)' } });
