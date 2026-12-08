import { useSyncExternalStore } from 'react';

/**
 * How far up from the screen's bottom edge the system tab bar reaches, measured from inside a tab (TabShell.native.tsx),
 * for what floats over all the tabs at once (gifts/BagNews.tsx, play/InviteBanner.tsx). Null until a tab has measured it.
 */
let room: number | null = null;
const listeners = new Set<() => void>();

export function noteTabBarRoom(next: number): void {
  const rounded = Math.max(0, Math.round(next));
  if (rounded === room) return;
  room = rounded;
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = (): number | null => room;

export function useMeasuredTabBarRoom(): number | null {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
