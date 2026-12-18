/**
 * A request refused because a parent switched something off, Hevalo is resting (403 PARENTAL_BLOCKED or
 * PARENTAL_PAUSED), or the country the account is used from keeps that part closed at its age (403 CLOSED_HERE). The
 * API client reports it here, outside React, so the app catches up at once rather than at the next minute's beat or
 * the next read of the account; the refusal itself is still said where it happened.
 */
export type ParentalRefusalCode = 'PARENTAL_BLOCKED' | 'PARENTAL_PAUSED' | 'CLOSED_HERE';

type Listener = (code: ParentalRefusalCode) => void;

const listeners = new Set<Listener>();

export function noteParentalRefusal(code: ParentalRefusalCode): void {
  for (const l of [...listeners]) l(code);
}

export function onParentalRefusal(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
