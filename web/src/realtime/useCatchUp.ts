import { useEffect, useRef } from 'react';
import { onReturn, pollWhileVisible } from '../lib/pollWhileVisible';
import { useRealtime } from './RealtimeProvider';

/**
 * Keeps a view that its own realtime events update in step with the server without a timer while the connection is
 * open. The caller reads on mount and on its events; this reads again when the connection comes back, since the
 * gateway does not replay what was sent in the gap, and when the tab returns after RETURN_AFTER_MS away, since the
 * browser may have paused it. While the connection is down it polls every `fallbackMs` instead, only with the tab in view.
 */

/** How long a tab must be hidden before coming back reads again. */
export const RETURN_AFTER_MS = 10_000;

/** Why a catch-up read happens: the connection came back, the tab did, or the fallback poll ticked. */
export type CatchUpReason = 'reconnect' | 'return' | 'poll';

export function useCatchUp(read: (why: CatchUpReason) => void, fallbackMs: number, on = true): void {
  const { state } = useRealtime();
  const live = state === 'open';
  const handler = useRef(read);
  handler.current = read;

  const was = useRef(state);
  useEffect(() => {
    const before = was.current;
    was.current = state;
    // From 'idle' it is a tab only now told the shared connection is open, which has missed nothing.
    if (on && state === 'open' && before !== 'open' && before !== 'idle') handler.current('reconnect');
  }, [state, on]);

  useEffect(() => {
    if (!on) return;
    if (live) return onReturn(() => handler.current('return'), RETURN_AFTER_MS);
    return pollWhileVisible(() => handler.current('poll'), fallbackMs);
  }, [on, live, fallbackMs]);
}
