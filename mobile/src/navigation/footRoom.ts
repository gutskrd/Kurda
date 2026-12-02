import { useCallback, useSyncExternalStore } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/**
 * Room a tab's own button takes over the tab bar (Learn's way back to the lesson), so what floats over the navigator
 * (gifts/BagNews.tsx) sits above it rather than covering it. Held only while the tab is in front; the tallest wins.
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

/** Call from a tab with a button floating over the bar: `room` is how far above the bar's top it reaches, 0 when not shown. */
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
