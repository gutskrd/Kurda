import { useEffect } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { useSteady } from '../theme/useSteady';

/**
 * Asking again by itself once it can work: the phone has its connection back, or Hevalo has answered after a time it
 * could not be reached. What failed meanwhile comes back without anybody pressing "Try again".
 */

const waiting = new Set<() => void>();

/** Hevalo answers again (auth/AuthContext.tsx). */
export function reachedAgain(): void {
  for (const ask of [...waiting]) ask();
}

/** A connection just back often drops the very first request, so it is given a moment. */
export const SETTLE_MS = 500;

/** Calls `ask` once each time the connection, or Hevalo, is back. Nothing while `on` is false. */
export function useBackOnline(ask: () => void, on = true): void {
  const again = useSteady(ask);
  useEffect(() => {
    if (!on) return undefined;
    let gone = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    // Both can say so at about the same time, which is one reason to ask, not two.
    const soon = (): void => {
      timer ??= setTimeout(() => {
        timer = null;
        again();
      }, SETTLE_MS);
    };
    const stop = NetInfo.addEventListener((state) => {
      if (state.isConnected === false) gone = true;
      else if (state.isConnected === true && gone) {
        gone = false;
        soon();
      }
    });
    waiting.add(soon);
    return () => {
      stop();
      waiting.delete(soon);
      if (timer) clearTimeout(timer);
    };
  }, [again, on]);
}

/** The same beside words that say something could not be read: while they stand there, it asks again by itself. */
export function AskWhenBack({ ask }: { ask: () => void }): null {
  useBackOnline(ask);
  return null;
}
