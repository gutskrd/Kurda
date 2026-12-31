import { useCallback, useEffect, useRef } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

/** How long a tab keeps what it loaded when it comes back by a tab switch. */
export const TAB_REUSE_MS = 30_000;

/**
 * Loads a tab's data each time the tab comes into view, except that a tab switch within TAB_REUSE_MS of the last
 * complete load keeps what is shown. Coming back from any page pushed over the tabs (a lesson, practice, a story, the
 * shop) always loads again, since those pages are where progress and balances change; so does a new `load` or a new
 * `round`, which is how a pull to refresh or a retry asks.
 *
 * `load` gets `live()`, false once the tab is out of view, and resolves true when its answers are complete enough to
 * keep; a failed or abandoned load is asked again at the next focus.
 *
 * `shown: false` is for a page lying beside the one on show (theme/SwipePager): it loads once, so that it is ready to be
 * turned to, and brings what it holds up to date only when it is turned to. With `ahead: false` as well it asks nothing
 * until then, for a page this person may never turn to.
 *
 * Returns `again`, for news that makes what is held old: asked now if the tab is on show, else when it next is.
 */
export function useTabFocusLoad(load: (live: () => boolean) => Promise<boolean>, round = 0, shown = true, ahead = true): () => void {
  const navigation = useNavigation();
  const kept = useRef<{ load: typeof load; round: number; at: number } | null>(null);
  const ask = useRef<(() => void) | null>(null);

  // The tabs' own screen loses focus whenever a page is pushed over them, whichever tab is showing; a page that is no
  // tab loses its own.
  useEffect(
    () =>
      (navigation.getParent() ?? navigation).addListener('blur', () => {
        if (kept.current) kept.current.at = 0;
      }),
    [navigation],
  );

  useFocusEffect(
    useCallback(() => {
      let live = true;
      const read = (): void => {
        kept.current = null;
        const at = Date.now();
        void load(() => live).then((keep) => {
          if (live && keep) kept.current = { load, round, at };
        });
      };
      const was = kept.current;
      const enough = was && was.load === load && was.round === round && (!shown || Date.now() - was.at < TAB_REUSE_MS);
      if (!enough && (shown || ahead)) read();
      ask.current = shown ? read : null;
      return () => {
        live = false;
        ask.current = null;
      };
    }, [load, round, shown, ahead]),
  );

  return useCallback(() => {
    if (ask.current) ask.current();
    else if (kept.current) kept.current.at = 0;
  }, []);
}
