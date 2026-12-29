import { useSyncExternalStore } from 'react';

/**
 * How the voices of posts are heard while pages are turned. They start by themselves, as quietly as the phone's own
 * ring switch says; one turned on by hand is meant to be heard and plays through it; one turned off keeps the next ones
 * quiet too, until one is turned on again or the app is closed.
 */
export type PostSound = 'auto' | 'on' | 'off';

let sound: PostSound = 'auto';
const listeners = new Set<() => void>();

export function setPostSound(next: PostSound): void {
  if (next === sound) return;
  sound = next;
  for (const tell of [...listeners]) tell();
}

const now = (): PostSound => sound;
const listen = (tell: () => void): (() => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

export const usePostSound = (): PostSound => useSyncExternalStore(listen, now, now);
