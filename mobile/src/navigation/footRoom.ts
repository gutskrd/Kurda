import { useCallback, useState, useSyncExternalStore } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useKeyboardShown } from './tabBarLayout';

/**
 * Room the screen in front takes at its own foot: a tab's button over the tab bar (Learn's way back to the lesson), or a
 * pushed screen's typing bar, so what floats over the navigator (navigation/footStack.ts) sits above it rather than
 * covering it. Held only while that screen is in front; the tallest wins.
 */
const rooms = new Map<symbol, number>();
const listeners = new Set<() => void>();
let tallest = 0;

function emit(): void {
  tallest = Math.max(0, ...rooms.values());
  for (const l of [...listeners]) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = (): number => tallest;

/**
 * Call from a tab with a button floating over the bar, `room` being how far above the bar's top it reaches, or from a
 * pushed screen with a bar at its foot, `room` being how far up from the screen's bottom edge (or the keyboard) it
 * reaches; 0 when not shown.
 */
export function useFootRoom(room: number): void {
  useFocusEffect(
    useCallback(() => {
      if (room <= 0) return undefined;
      const key = Symbol('foot');
      rooms.set(key, room);
      emit();
      return () => {
        rooms.delete(key);
        emit();
      };
    }, [room]),
  );
}

/** How far above the tab bar's top the tab in front has a button of its own; 0 when it has none. */
export function useFootRoomTaken(): number {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/**
 * For a bar at a pushed screen's foot (a typing bar, a lesson's Check): give its `onLayout`, and its height is held as the
 * screen's room, less what of it is `behind` the keyboard while that is up (`useBarRoom`).
 */
export function useFootBar(behind = 0): (e: LayoutChangeEvent) => void {
  const [height, setHeight] = useState(0);
  const keyboard = useKeyboardShown();
  useFootRoom(height - (keyboard ? behind : 0));
  return useCallback((e: LayoutChangeEvent) => setHeight(Math.round(e.nativeEvent.layout.height)), []);
}
