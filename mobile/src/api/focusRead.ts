import { useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/**
 * Reads a screen's data each time it comes into view, and again whenever its inputs change (a new `read`). The returned
 * function reads again at once, for a Try again or a pull. `read` gets `live()`, false once its answer is no longer
 * wanted: the screen has left view, or a newer read has begun.
 *
 * With `keepFor`, coming back within that many milliseconds of a read that resolved true keeps what is shown: for data
 * that is told of its changes some other way, or that nobody misses for a minute.
 */
export function useFocusRead(read: (live: () => boolean) => void | Promise<boolean>, { keepFor = 0 }: { keepFor?: number } = {}): () => void {
  // Which read is the latest; an answer to any other is let go.
  const latest = useRef(0);
  const good = useRef<{ read: typeof read; at: number } | null>(null);
  const start = useCallback(() => {
    latest.current += 1;
    const mine = latest.current;
    const live = (): boolean => latest.current === mine;
    const at = Date.now();
    good.current = null;
    void Promise.resolve(read(live)).then((whole) => {
      if (whole === true && live()) good.current = { read, at };
    });
  }, [read]);
  useFocusEffect(
    useCallback(() => {
      const was = good.current;
      if (!was || was.read !== read || Date.now() - was.at >= keepFor) start();
      return () => {
        latest.current += 1;
      };
    }, [start, read, keepFor]),
  );
  return start;
}
