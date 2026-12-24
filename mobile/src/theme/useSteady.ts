import { useCallback, useLayoutEffect, useRef } from 'react';

/** One function for as long as the component lives, which always does the newest `work`: what a gesture built once calls back. */
export function useSteady<A extends unknown[]>(work: (...args: A) => void): (...args: A) => void {
  const latest = useRef(work);
  useLayoutEffect(() => {
    latest.current = work;
  });
  return useCallback((...args: A) => latest.current(...args), []);
}
