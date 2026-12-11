import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * A moment a garden shows for a while, as on the website (web/src/garden/moment.ts): what it is for, and the way to
 * start it, which ends it after `ms`. Under Reduce Motion it never starts.
 */
export function useMoment<T>(ms: number, empty: T, reduce: boolean): [T, (value: T) => void] {
  const [value, setValue] = useState(empty);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const start = useCallback(
    (next: T) => {
      if (reduce) return;
      setValue(next);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setValue(empty), ms);
    },
    [ms, empty, reduce],
  );
  return [value, start];
}
