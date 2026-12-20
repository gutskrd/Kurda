/**
 * A game screen's header Back. The game sits below the header, so while one is under way it holds the header's Back
 * through `useGameBack` (navigation/hardwareBack), and the header asks as Android's back does instead of leaving.
 */
import { createContext, useCallback, useContext, useEffect, useRef } from 'react';

type Hold = (ask: (() => void) | null) => void;
const HeaderBack = createContext<Hold | null>(null);

/** Wraps a game below a header, given the `hold` from `useHeaderBack`. */
export const HeaderBackScope = HeaderBack.Provider;

/** The header's Back (`back`): the held way out while a game is under way, else `onExit`. */
export function useHeaderBack(onExit: () => void): { back: () => void; hold: Hold } {
  const held = useRef<(() => void) | null>(null);
  const hold = useCallback<Hold>((ask) => {
    held.current = ask;
  }, []);
  const back = useCallback(() => (held.current ?? onExit)(), [onExit]);
  return { back, hold };
}

/** Holds the nearest header's Back with `onBack` while it is given; null lets it go. */
export function useHoldHeaderBack(onBack: (() => void) | null): void {
  const hold = useContext(HeaderBack);
  useEffect(() => {
    if (!hold || !onBack) return undefined;
    hold(onBack);
    return () => hold(null);
  }, [hold, onBack]);
}
