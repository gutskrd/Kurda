import { useCallback, useEffect, useState } from 'react';
import { useDayLogo } from '../../theme/dayLogo';
import { startLeaving } from '../../theme/sheetLeaving';
import { firstOpenToday } from './firstToday';
import { letSplashGo } from './holdSplash';
import { ORCHARD } from './orchard';
import { LAUNCH } from './splash';

/** Where the opening is: on the screen, giving way to the app, or gone. */
export type LaunchPhase = 'showing' | 'leaving' | 'gone';

/** Once the opening has gone it stays away until the app is started again, also when the screens are mounted anew. */
let over = false;

/** For tests: the app as it is when it starts. */
export const resetLaunch = (): void => void (over = false);

/**
 * How long the opening stays and whether its scene plays. The day's first opening plays it to its end, with the app
 * starting behind it meanwhile, and a touch lets it go at once. Any other gives way as soon as the app is `ready`, and
 * plays the scene only when that takes a moment. `still` is the scene without motion, which is read rather than watched.
 * All of it begins once the opening's picture is `drawn`; until then the native splash stays over it. It also stays while a
 * page somebody came for is `coming` over the tabs, which would otherwise be seen first.
 */
export function useLaunch(ready: boolean, still: boolean, coming = false): { phase: LaunchPhase; begun: boolean; plays: boolean; skip: () => void; gone: () => void; drawn: () => void } {
  // Whether the opening is kept to its end; not known until the phone has said if this is the day's first.
  const [held, setHeld] = useState<boolean | null>(null);
  const [plays, setPlays] = useState(false);
  const [left, setLeft] = useState(over);
  const [drawn, setDrawn] = useState(over);
  const face = useDayLogo();
  const phase: LaunchPhase = left ? 'gone' : ready && !coming && held === false ? 'leaving' : 'showing';

  useEffect(() => {
    if (drawn) return letSplashGo();
    const timer = setTimeout(() => setDrawn(true), LAUNCH.drawMs);
    return () => clearTimeout(timer);
  }, [drawn]);

  useEffect(() => {
    if (left || !drawn) return;
    let mounted = true;
    void firstOpenToday().then((first) => {
      if (!mounted) return;
      setHeld((now) => now ?? first);
      if (first) setPlays(true);
    });
    return () => {
      mounted = false;
    };
  }, [drawn, left]);

  useEffect(() => {
    if (held === null || phase !== 'showing') return;
    const timer = held ? setTimeout(() => setHeld(false), still ? LAUNCH.stillMs : ORCHARD.told + (face ? LAUNCH.faceMs : 0)) : setTimeout(() => setPlays(true), LAUNCH.waitMs);
    return () => clearTimeout(timer);
  }, [face, held, phase, still]);

  // A sheet the app would open behind the opening waits until it has gone, since the system would put it in front.
  const covering = ready && !left;
  useEffect(() => (covering ? startLeaving() : undefined), [covering]);

  return {
    phase,
    begun: drawn,
    plays,
    drawn: useCallback(() => setDrawn(true), []),
    skip: useCallback(() => setHeld(false), []),
    gone: useCallback(() => {
      over = true;
      setLeft(true);
    }, []),
  };
}
