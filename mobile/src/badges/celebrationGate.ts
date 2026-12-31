import { createContext, useContext, useEffect } from 'react';

/** Holds badges back while something else is going on; `BadgeCelebrationHost` provides it and counts the holders. */
export interface CelebrationGate {
  hold: () => () => void;
}
export const CelebrationGateContext = createContext<CelebrationGate | null>(null);

/**
 * While `active`, no badge is celebrated: a round being played, something being written or filmed, a result counting
 * up. Released when it turns false or the caller goes, and the badge then takes its turn.
 */
export function useCelebrationHold(active: boolean): void {
  const gate = useContext(CelebrationGateContext);
  useEffect(() => {
    if (!active || !gate) return;
    return gate.hold();
  }, [active, gate]);
}
