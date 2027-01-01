import { useState } from 'react';

/** A place for a value between two drawings. */
export interface Box<T> {
  get(): T;
  set(value: T): void;
}

/**
 * Keeps what a tap, a timer or an answer needs of the one before, and which no drawing shows. A button that used a ref for
 * it could not be handed to a helper while its page is drawn: the build would then leave that whole page out of what it
 * remembers, and every change would draw all of it again.
 */
export function useBox<T>(first: T): Box<T> {
  const [box] = useState((): Box<T> => {
    let now = first;
    return {
      get: () => now,
      set: (value) => {
        now = value;
      },
    };
  });
  return box;
}
