import { useRef } from 'react';

/**
 * `value` while `on`, and after that what it was last: for what is still drawn as it goes away. It reads a ref as the page
 * is drawn, which the build will not remember, so it is done here and the component using it is still remembered.
 */
export function useLastWhile<T>(on: boolean, value: T): T {
  const last = useRef(value);
  if (on) last.current = value;
  return last.current;
}

/** What `read` finds at this drawing: for what was measured since the last one, which nothing else would tell the page of. */
export function useMeasured<T>(read: () => T): T {
  'use no memo';
  return read();
}
