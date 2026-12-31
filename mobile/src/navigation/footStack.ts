import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { timing } from '../theme/animate';
import { duration } from '../theme/motion';
import { spacing } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { useCurrentRoute } from './currentRoute';
import { useFootRoomTaken } from './footRoom';
import { useKeyboardHeight, useTabBarRoom } from './tabBarLayout';
import { TABS } from './tabs';

/**
 * One column at the foot of every screen for what floats over it, so every notice comes from the same place, close to
 * the thumb. It starts just above what the screen already has at its foot (the tab bar and a tab's own button, a typing
 * bar, or the keyboard), and each layer is told where its bottom edge goes so none covers another. What stays (the offline
 * pill, an invite waiting for an answer) sits lowest, so the brief ones coming and going never move it from under a finger.
 */
export type FootLayer = 'offline' | 'invite' | 'bag' | 'gift' | 'notices' | 'snack';
const ORDER: readonly FootLayer[] = ['offline', 'invite', 'bag', 'gift', 'notices', 'snack'];

/** The air over the screen's own foot, and between two layers. */
export const FOOT_GAP = 12;
const LAYER_GAP = spacing.sm;

const heights = new Map<FootLayer, number>();
const listeners = new Set<() => void>();

function report(layer: FootLayer, height: number): void {
  if ((heights.get(layer) ?? 0) === height) return;
  if (height > 0) heights.set(layer, height);
  else heights.delete(layer);
  for (const l of [...listeners]) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** How far the layers under `layer` reach above the floor, with the air between them. */
export function footBelow(layer: FootLayer): number {
  let sum = 0;
  for (const l of ORDER) {
    if (l === layer) break;
    const h = heights.get(l);
    if (h) sum += h + LAYER_GAP;
  }
  return sum;
}

/** How far up from the screen's bottom edge its own foot reaches, with the air over it: where the first layer stands. */
export function useFootFloor(): number {
  const insets = useSafeAreaInsets();
  const route = useCurrentRoute();
  const barRoom = useTabBarRoom();
  const room = useFootRoomTaken();
  const keyboard = useKeyboardHeight();
  const onTab = TABS.some((tab) => tab.name === route.name);
  // The tab bar stays under the keyboard, and with it a tab's own button.
  const foot = keyboard > 0 ? keyboard + (onTab ? 0 : room) : onTab ? barRoom + room : Math.max(room, insets.bottom);
  return foot + FOOT_GAP;
}

/** Where `layer`'s bottom edge goes, up from the screen's bottom edge, given how tall it stands while shown (0 when not). */
export function useFootPlace(layer: FootLayer, height: number): number {
  useEffect(() => {
    report(layer, height);
    return () => report(layer, 0);
  }, [layer, height]);
  const under = useSyncExternalStore(subscribe, () => footBelow(layer), () => footBelow(layer));
  return useFootFloor() + under;
}

export interface FootStyle {
  bottom: number;
  transform: { translateY: Animated.Value }[];
}

/**
 * The layer's place as a style for its wrapper: set at once, and eased there from where it stood, so a layer below
 * coming or going, or the keyboard, carries it smoothly. Under Reduce Motion it moves at once.
 */
export function useFootStyle(layer: FootLayer, height: number): FootStyle {
  const bottom = useFootPlace(layer, height);
  const reduce = useReducedMotion();
  const shift = useAnimated(0);
  const last = useRef(bottom);
  useLayoutEffect(() => {
    const from = last.current;
    last.current = bottom;
    if (from === bottom || reduce) return;
    shift.setValue(bottom - from);
    const run = timing(shift, 0, duration.base);
    run.start();
    return () => run.stop();
  }, [bottom, shift, reduce]);
  return { bottom, transform: [{ translateY: shift }] };
}
