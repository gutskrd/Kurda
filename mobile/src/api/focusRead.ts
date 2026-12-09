import { useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/**
 * Reads a screen's data each time it comes into view, and again whenever its inputs change (a new `read`). The returned
 * function reads again at once, for a Try again or a pull. `read` gets `live()`, false once its answer is no longer
 * wanted: the screen has left view, or a newer read has begun.
 */
export function useFocusRead(read: (live: () => boolean) => void): () => void {
  // Which read is the latest; an answer to any other is let go.
  const latest = useRef(0);
  const start = useCallback(() => {
    latest.current += 1;
    const mine = latest.current;
    read(() => latest.current === mine);
  }, [read]);
  useFocusEffect(
    useCallback(() => {
      start();
      return () => {
        latest.current += 1;
      };
    }, [start]),
  );
  return start;
}
