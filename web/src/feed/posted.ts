import { useEffect } from 'react';

/** A post was just made from the bar's "+", so the wall on screen reloads with it first. */
const EVENT = 'hevalo:posted';

export function announcePosted(): void {
  window.dispatchEvent(new Event(EVENT));
}

export function usePosted(reload: () => void): void {
  useEffect(() => {
    window.addEventListener(EVENT, reload);
    return () => window.removeEventListener(EVENT, reload);
  }, [reload]);
}
