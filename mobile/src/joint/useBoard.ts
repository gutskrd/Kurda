import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, useRef } from 'react';
import { jointRoom, type JointEvent, type JointLive, type JointRefusal } from '@kurda/shared';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useRealtime, useRealtimeListener, useRealtimeReconnect, useRealtimeRoom, useRealtimeState } from '../realtime/RealtimeProvider';
import { boardSession, type BoardSession, type BoardState } from './session';
import { teller, together, type Together } from './together';
import { useNewest } from '../theme/useNewest';

/**
 * A board open on a screen: what lies on it (session.ts) and what the others' hands are doing (together.ts), both over
 * the app's one connection. The connection may be down or lose a message, so the board is also asked for by itself: often
 * while there is none, seldom while there is.
 */

/** How often the board is asked for with no connection, and with one. */
const ASKS_MS = 6000;
const CHECKS_MS = 45_000;
const TIDIES_MS = 5000;

export interface OpenBoard {
  state: BoardState;
  session: BoardSession;
  here: Together;
  /** Tells the others what this hand is doing. */
  say: (live: Partial<JointLive>) => void;
}

export function useBoard(id: string, me: string, page: string | null, news: { onRefused: (why: readonly JointRefusal[]) => void; onStopped: (error: ApiError) => void }): OpenBoard {
  const { client } = useAuth();
  const realtime = useRealtime();
  const connection = useRealtimeState();
  const latest = useRef({ news, realtime });
  useNewest(latest, { news, realtime });
  const [{ session, here, own }] = useState(() => {
    const others = together();
    return {
      session: boardSession(client, id, me, { onRefused: (why) => latest.current.news.onRefused(why), onStopped: (error) => latest.current.news.onStopped(error) }),
      here: others,
      own: teller((live) => latest.current.realtime?.sendJointLive(id, live) ?? false, () => others.pages().size > 0, { page: '' }),
    };
  });
  const state = useSyncExternalStore(session.subscribe, session.get, session.get);
  const over = state.over !== null;

  // Opening the board is also what lets this connection into its room.
  const read = state.board !== null;
  const room = read && !over ? jointRoom(id) : null;
  useRealtimeRoom(room);
  useRealtimeListener((event, from) => {
    if (from !== room || room === null) return;
    const heard = event as unknown as JointEvent;
    if (heard.type !== 'joint_live') {
      session.hear(heard);
      if (heard.type === 'joint_things') here.put(heard.things.map((thing) => thing.id));
      return;
    }
    // A line's last points can come after the line itself.
    const { line, ...rest } = heard;
    here.hear(line && !session.get().board?.things.has(line.id) ? heard : rest);
    // Whoever has just come is told where this hand is.
    if (heard.hello) own.say({});
  });

  const on = useRef(page);
  useNewest(on, page);
  const greet = useCallback((): void => {
    if (on.current) own.say({ page: on.current, doing: 'look', hello: true });
  }, [own]);
  useRealtimeReconnect(() => void session.read().then(greet));
  const known = page !== null;
  useEffect(() => {
    if (known) greet();
  }, [known, greet]);
  useEffect(() => {
    if (page) own.say({ page, doing: 'look', at: undefined });
  }, [page, own]);

  const leave = useCallback((): void => {
    if (on.current) own.say({ bye: true });
    own.stop();
  }, [own]);
  useEffect(() => {
    void session.read();
    const tidy = setInterval(here.tidy, TIDIES_MS);
    return () => {
      clearInterval(tidy);
      leave();
      session.close();
    };
  }, [session, here, leave]);
  const live = connection === 'open';
  useEffect(() => {
    if (!live) here.clear();
    if (over) return undefined;
    const ask = setInterval(() => void session.read(), live ? CHECKS_MS : ASKS_MS);
    return () => clearInterval(ask);
  }, [live, over, session, here]);

  return useMemo(() => ({ state, session, here, say: own.say }), [state, session, here, own]);
}
