import { useEffect, useRef } from 'react';
import type { GiftUserEvent } from '@kurda/shared';
import { useNewest } from '../theme/useNewest';

/**
 * Gift events passed on to whichever screen is open: `gift_received` and `gift_opened` arrive on the person's own
 * channel and one listener takes them off it (GiftArrivals, mounted once). An open chat needs them too (to swap in the
 * recipient's card, or mark the sender's bubble "Opened"), so the listener hands each on here.
 */
type Listener = (event: GiftUserEvent) => void;
const listeners = new Set<Listener>();

export function emitGiftEvent(event: GiftUserEvent): void {
  for (const listen of [...listeners]) listen(event);
}

/** Hear gift events while mounted. The handler may change on every render. */
export function useGiftEvents(onEvent: Listener): void {
  const ref = useRef(onEvent);
  useNewest(ref, onEvent);
  useEffect(() => {
    const listen: Listener = (e) => ref.current(e);
    listeners.add(listen);
    return () => {
      listeners.delete(listen);
    };
  }, []);
}
