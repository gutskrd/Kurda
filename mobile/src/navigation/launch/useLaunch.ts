import { useCallback, useEffect, useState } from 'react';
import { SHOW } from './show';
import { firstOpenToday } from './firstToday';

/** Where the opening is: on the screen, giving way to the app, or gone. */
export type LaunchPhase = 'showing' | 'leaving' | 'gone';

/**
 * How long the opening stays. It gives way as soon as the app is `ready`, except on the day's first opening, which is
 * shown to its end; the app starts behind it meanwhile, and a touch lets it go at once.
 */
export function useLaunch(ready: boolean): { phase: LaunchPhase; skip: () => void; gone: () => void } {
  // Not known until the phone has said whether this is the day's first opening.
  const [held, setHeld] = useState<boolean | null>(null);
  const [left, setLeft] = useState(false);

  useEffect(() => {
    let over = false;
    const opened = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    void firstOpenToday().then((first) => {
      const rest = SHOW.told - (Date.now() - opened);
      if (over) return;
      setHeld(first && rest > 0);
      if (!first || rest <= 0) return;
      timer = setTimeout(() => setHeld(false), rest);
    });
    return () => {
      over = true;
      clearTimeout(timer);
    };
  }, []);

  return {
    phase: !ready ? 'showing' : left ? 'gone' : held === false ? 'leaving' : 'showing',
    skip: useCallback(() => setHeld(false), []),
    gone: useCallback(() => setLeft(true), []),
  };
}
