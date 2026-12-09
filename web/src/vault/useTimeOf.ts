/**
 * The clock as it read when a value last changed, so figures worked out against the time hold still between renders
 * and move on only with new numbers.
 */
import { useState } from 'react';

export function useTimeOf(value: unknown): Date {
  const [held, setHeld] = useState(() => ({ value, at: new Date() }));
  if (held.value === value) return held.at;
  const next = { value, at: new Date() };
  setHeld(next);
  return next.at;
}
