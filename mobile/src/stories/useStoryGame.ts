import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { StoryGameView } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { ApiError, ApiResult } from '../api/types';
import { useUserEvents } from '../realtime/useUserEvents';
import { getGame, joinGame } from './api';
import { StoryGameLoop } from './gameLoop';
import { useStoryPrefs } from './prefs';
import { useNewest } from '../theme/useNewest';

/** Why a game cannot be shown: missing or not yours (the same to the player), already started, or full. */
type GameGone = 'not-found' | 'started' | 'full';

interface StoryGameHandle {
  view: StoryGameView | null;
  gone: GameGone | null;
  /** A game they are not in yet: nobody takes a seat until they press Join. */
  asking: boolean;
  /** Takes the seat; `gone` says why when there is none. */
  join: () => Promise<void>;
  /** A run of failed requests, so the screen says it is reconnecting. */
  trouble: ApiError | null;
  /** Server time now, corrected for this phone's clock. */
  serverNow: () => number;
  /** Takes an action's answer, or refetches when the failure means the game moved. */
  apply: (res: ApiResult<StoryGameView>) => ApiError | null;
  refresh: () => void;
}

/**
 * One story game on screen: the long-poll loop (gameLoop.ts), paused in the background and nudged by `play_changed`
 * on your channel, which is how a finished game hears the host opened another round. A game you are not in is
 * joined only when you say so, since a link alone can open this page; "no such game" and "not for you" are the same 404.
 */
export function useStoryGame(id: string): StoryGameHandle {
  const { client } = useAuth();
  const { prefs } = useStoryPrefs();
  const [view, setView] = useState<StoryGameView | null>(null);
  const [gone, setGone] = useState<GameGone | null>(null);
  const [trouble, setTrouble] = useState<ApiError | null>(null);
  const [asking, setAsking] = useState(false);
  const seated = useRef(false);
  const extraTime = useRef(prefs.extraTime);
  useNewest(extraTime, prefs.extraTime);

  const loop = useMemo(
    () =>
      new StoryGameLoop({
        fetch: (since) => getGame(client, id, since),
        onView: (v) => {
          seated.current = true;
          setView(v);
          setTrouble(null);
        },
        onFailure: (failure) => {
          if (failure.kind === 'error') {
            setTrouble(failure.error);
            return;
          }
          // Not in it: never, or no longer.
          if (seated.current) setGone('not-found');
          else setAsking(true);
        },
      }),
    [client, id],
  );

  useEffect(() => {
    loop.start();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') loop.resume();
      else if (next === 'background') loop.pause();
    });
    return () => {
      sub.remove();
      loop.stop();
    };
  }, [loop]);

  useUserEvents(
    useCallback(
      (ev) => {
        if ((ev.type === 'play_changed' || ev.type === 'rematch_update') && ev.game === 'stories' && ev.lobbyId === id) loop.refresh();
      },
      [loop, id],
    ),
  );

  const join = useCallback(async (): Promise<void> => {
    const res = await joinGame(client, { id }, extraTime.current);
    setAsking(false);
    if (res.ok) loop.start(res.data);
    else setGone(res.error.code === 'GAME_STARTED' ? 'started' : res.error.code === 'GAME_FULL' ? 'full' : 'not-found');
  }, [client, id, loop]);

  const apply = useCallback(
    (res: ApiResult<StoryGameView>): ApiError | null => {
      if (res.ok) {
        loop.accept(res.data);
        return null;
      }
      // The game moved under the tap (a deadline, another player), so show where it is now.
      if (res.error.status === 409) loop.refresh();
      if (res.error.status === 404) setGone('not-found');
      return res.error;
    },
    [loop],
  );

  return { view, gone, asking, join, trouble, serverNow: () => loop.serverNow(), apply, refresh: () => loop.refresh() };
}
