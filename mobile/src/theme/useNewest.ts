import { useInsertionEffect, type RefObject } from 'react';

/**
 * Keeps the newest `value` in `ref`, for what runs after the page is drawn: a timer, an answer, an effect or a gesture
 * made once. It is there before any effect of that drawing runs, and must not be read while drawing.
 */
export function useNewest<T>(ref: RefObject<T>, value: T): void {
  useInsertionEffect(() => {
    ref.current = value;
  }, [ref, value]);
}
