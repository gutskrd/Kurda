import { useState } from 'react';

/**
 * The moment `value` was first had, taken afresh whenever it changes, so what is worked out from it (what may be sold
 * now, and for how much) holds still while it is on screen.
 */
export function useTakenAt(value: unknown): Date {
  const [taken, setTaken] = useState(() => ({ value, at: new Date() }));
  if (taken.value === value) return taken.at;
  const next = { value, at: new Date() };
  setTaken(next);
  return next.at;
}
