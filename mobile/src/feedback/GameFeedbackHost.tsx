import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { NavigationContainerRefContext } from '@react-navigation/native';
import { Platform } from 'react-native';
import { APP_FEEDBACK_DELAY_MS } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { getFeedbackState, storeReviewPrompted } from './api';
import { APP_VERSION, appPlatform } from './appInfo';
import { onGameFinished, onResultsLeft, type GameFinish } from './gameFinished';
import { isCelebrating, onceCalm } from '../badges/calm';
import { RatingBox } from './RatingBox';
import { feedbackSession, type FeedbackSession } from './session';
import { requestStoreReview } from './storeReview';

/** A second or two into the results, never as the game ends. */
export const STORE_PROMPT_DELAY_MS = 1800;

/**
 * Shows the rating box over whichever game just finished. Mounted once beside the screens. Each game calls
 * `reportGameFinished` on entering its finished state; this asks the API whether the account is due and decides
 * once per session (session.ts):
 *
 * - the box: after the account's first finished game, about 1.2 s into the results, or after the win and any badge
 *   have had their moment, in a sheet over them. Leaving those results closes it, and it does not open once they are left;
 * - or the system store prompt: after a win or personal best, when the API allows it for this phone (a few games
 *   over
 *   more than a day, an adult, once per version, months apart);
 * - or, nearly always, nothing.
 *
 * A lesson that kept all three hearts reports itself too, but only ever for the store prompt: lessons never open the box.
 */
export function GameFeedbackHost({ session = feedbackSession }: { session?: FeedbackSession }): React.JSX.Element | null {
  const { client, user } = useAuth();
  // The app's navigation, to know which screen the results were on; null outside a NavigationContainer (tests, a
  // standalone screen).
  const nav = useContext(NavigationContainerRefContext);
  const [open, setOpen] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** The screen the game finished on. */
  const resultsRoute = useRef<string | undefined>(undefined);
  /** Bumped when the results are left, so a box still waiting to appear does not. */
  const visit = useRef(0);
  const currentRoute = useCallback(() => (nav?.isReady() ? nav.getCurrentRoute()?.key : undefined), [nav]);
  const box = useRef<{ leave: () => void }>(null);

  const giveUps = useRef<(() => void)[]>([]);

  /** After `ms`, or as long after whatever is celebrated then: a question never lands on a win. */
  const later = useCallback((ms: number, fn: () => void) => {
    const wait = (): void => {
      timers.current.push(setTimeout(() => (isCelebrating() ? void giveUps.current.push(onceCalm(wait)) : fn()), ms));
    };
    wait();
  }, []);

  const handle = useCallback(
    async (finish: GameFinish) => {
      const finishedOn = currentRoute();
      const thisVisit = visit.current;
      const platform = appPlatform(Platform.OS);
      const res = await getFeedbackState(client, platform, APP_VERSION);
      const decision = session.decide({
        state: res.ok ? res.data : null,
        finish,
        platform,
        minor: user?.minor === true,
      });
      if (decision === 'box') {
        session.boxShown = true;
        later(APP_FEEDBACK_DELAY_MS, () => {
          if (currentRoute() !== finishedOn || visit.current !== thisVisit) {
            // Left the results before it appeared: it was never seen, so a later game this session may still offer it.
            session.boxShown = false;
            return;
          }
          resultsRoute.current = finishedOn;
          setOpen(true);
        });
      } else if (decision === 'store') {
        session.storeAsked = true;
        later(STORE_PROMPT_DELAY_MS, () => {
          void requestStoreReview().then((asked) => {
            if (asked) void storeReviewPrompted(client, APP_VERSION);
            // Not there after all (an old build, TestFlight): this session may still show the box.
            else session.storeAsked = false;
          });
        });
      }
    },
    [client, user?.minor, session, currentRoute, later],
  );

  // Leaving the results closes the box unanswered, so the server is not told it was shown and another session may
  // offer it again; this one will not (session.boxShown stays true).
  useEffect(() => {
    if (!open || !nav) return;
    return nav.addListener('state', () => {
      if (currentRoute() !== resultsRoute.current) setOpen(false);
    });
  }, [open, nav, currentRoute]);

  useEffect(() => onGameFinished((finish) => void handle(finish)), [handle]);
  // A game that plays again on the same screen (Race again) leaves its results too.
  useEffect(
    () =>
      onResultsLeft(() => {
        visit.current += 1;
        setOpen(false);
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const t of timers.current) clearTimeout(t);
      for (const giveUp of giveUps.current) giveUp();
    },
    [],
  );

  return (
    <BottomSheet visible={open} onClose={() => box.current?.leave()} plain testID="rating-box">
      <SheetScrollView keyboardShouldPersistTaps="handled">
        <RatingBox ref={box} source="first_game" onClose={() => setOpen(false)} />
      </SheetScrollView>
    </BottomSheet>
  );
}
