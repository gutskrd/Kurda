import { useCallback, useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion';

/** A moment a garden shows for a while, such as drops falling: its value, and the way to start it, which ends it after `ms`. */
export function useMoment<T>(ms: number, empty: T): [T, (value: T) => void] {
  const [value, setValue] = useState(empty);
  const timer = useRef<number | null>(null);
  useEffect(() => () => void (timer.current !== null && window.clearTimeout(timer.current)), []);
  const start = useCallback(
    (next: T) => {
      if (prefersReducedMotion()) return;
      setValue(next);
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setValue(empty), ms);
    },
    [ms, empty],
  );
  return [value, start];
}
