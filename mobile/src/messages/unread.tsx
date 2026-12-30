import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { ChatUnread } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useRealtimeListener, useRealtimeReconnect } from '../realtime/RealtimeProvider';
import { onBackFromBackground } from '../net/backFromBackground';
import { isChatOpen } from '../chat/openChat';
import { useUnseenGifts } from '../shop/useUnseenGifts';
import type { FreshFollowers } from '../social/NewFollowers';
import { messagesUnread } from './list';

/** What is waiting, by where it waits. */
export interface UnreadCounts {
  /** Unread direct messages, summed over every conversation. */
  chats: number;
  /** Unread group messages, summed over every group. */
  groups: number;
  /** New followers not looked at yet. */
  followers: number;
  /** People who asked to follow a private account and wait. */
  requests: number;
  /** Notifications not yet opened (Activity, beside the conversations on Messages). */
  notifications: number;
  /** Gifts not yet unwrapped (the dot on Profile). */
  gifts: number;
}

interface UnreadValue {
  counts: UnreadCounts;
  /** The number on the Messages tab, notifications included. */
  messages: number;
  /** Ask the server again; `soon` is a nudge that may be folded into one already on its way. */
  refresh: (opts?: { soon?: boolean }) => void;
  /**
   * A screen that has just loaded the same lists says what it found, so nothing is asked twice; or, as a function of
   * the counts now, how a change made there moves them before the server has it (followers looked at, a chat opened).
   */
  report: (patch: Partial<Counted> | ((now: Counted) => Partial<Counted>)) => void;
}

/** The counts this provider reads itself; the gift count is the shop badge's own. */
type Counted = Omit<UnreadCounts, 'gifts'>;

const EMPTY: UnreadCounts = { chats: 0, groups: 0, followers: 0, requests: 0, notifications: 0, gifts: 0 };

const UnreadContext = createContext<UnreadValue>({
  counts: EMPTY,
  messages: 0,
  refresh: () => undefined,
  report: () => undefined,
});

/** The unread messages in a list of conversations' counts. */
const sum = (list: readonly { unread: number }[] | undefined): number => (list ?? []).reduce((n, c) => n + Math.max(0, c.unread), 0);

/** How long a nudge waits before refetching, so a burst of events becomes one round of requests. */
const SETTLE_MS = 600;
/** A nudge within this long of the last answer is ignored: the counts are fresh. */
const FRESH_MS = 15_000;
/** How long the counts wait for the realtime connection, which asks for them as it opens, before asking anyway. */
export const OPEN_WAIT_MS = 3_000;

/**
 * The tab shell's badge counts: unread direct messages, unread group messages, new followers and unopened
 * notifications. Read on realtime reconnect, when a direct message or gift arrives on your channel, and when a
 * screen reports it has read something. When the shell appears and on returning from the background
 * (net/backFromBackground.ts) they are read once, as the connection opens, or after OPEN_WAIT_MS without one. No
 * polling timer.
 *
 * The gift count is the shop badge's own (useUnseenGifts), so the two agree. A guest's counts are zero without
 * asking, since all three routes refuse guests.
 */
export function UnreadProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { client, user, isGuest } = useAuth();
  const signedIn = Boolean(user) && !isGuest;
  const gifts = useUnseenGifts();
  const [counts, setCounts] = useState<Counted>(EMPTY);
  const lastAnswer = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chatsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Set while the counts wait for the connection to open; a read as it opens also covers anything sent before.
  const awaitingOpen = useRef(false);

  // A message moves the chats' counts alone.
  const loadChats = useCallback(() => {
    if (!signedIn) return;
    void client.get<ChatUnread>('/chat/unread').then((chat) => {
      if (chat.ok) setCounts((prev) => ({ ...prev, chats: sum(chat.data.direct), groups: sum(chat.data.groups) }));
    });
  }, [client, signedIn]);

  const load = useCallback(() => {
    awaitingOpen.current = false;
    if (!signedIn) return;
    void Promise.all([
      // the counts alone, not the conversation list Messages reads for itself
      client.get<ChatUnread>('/chat/unread'),
      client.get<FreshFollowers>('/me/followers/new'),
      client.get<{ count: number }>('/me/notifications/unread-count'),
    ]).then(([chat, fresh, notifications]) => {
      lastAnswer.current = Date.now();
      setCounts((prev) => ({
        chats: chat.ok ? sum(chat.data.direct) : prev.chats,
        groups: chat.ok ? sum(chat.data.groups) : prev.groups,
        followers: fresh.ok ? fresh.data.total : prev.followers,
        requests: fresh.ok ? (fresh.data.asked?.total ?? 0) : prev.requests,
        notifications: notifications.ok ? notifications.data.count : prev.notifications,
      }));
    });
  }, [client, signedIn]);

  const schedule = useCallback(
    (ms: number) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(load, ms);
    },
    [load],
  );

  const refresh = useCallback(
    (opts?: { soon?: boolean }) => {
      // A nudge is answered by a recent read, or by the one coming when the connection opens.
      if (opts?.soon && (awaitingOpen.current || Date.now() - lastAnswer.current < FRESH_MS)) return;
      schedule(SETTLE_MS);
    },
    [schedule],
  );

  const awaitOpen = useCallback(() => {
    awaitingOpen.current = true;
    schedule(OPEN_WAIT_MS);
  }, [schedule]);

  const report = useCallback<UnreadValue['report']>((patch) => {
    setCounts((prev) => ({ ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) }));
  }, []);

  useEffect(() => {
    if (!signedIn) {
      setCounts(EMPTY);
      return;
    }
    awaitOpen();
    const stopListening = onBackFromBackground(AppState, awaitOpen);
    return () => {
      stopListening();
      awaitingOpen.current = false;
      if (timer.current) clearTimeout(timer.current);
      if (chatsTimer.current) clearTimeout(chatsTimer.current);
    };
  }, [signedIn, awaitOpen]);

  // The read that was waiting goes at once; a later reconnect is settled like any nudge.
  useRealtimeReconnect(() => {
    if (awaitingOpen.current) schedule(0);
    else refresh();
  });
  useRealtimeListener(
    useCallback(
      (event, room) => {
        // A direct message arriving or unsent on your own channel; receipts, typing and reactions change no count.
        if (!room.startsWith('user:') || (event.type !== 'dm' && event.type !== 'dm_unsent')) return;
        // In the chat on screen it is read as it arrives, so it never counts.
        if (typeof event.from === 'string' && isChatOpen({ kind: 'dm', userId: event.from })) return;
        if (chatsTimer.current) clearTimeout(chatsTimer.current);
        chatsTimer.current = setTimeout(loadChats, SETTLE_MS);
      },
      [loadChats],
    ),
  );

  const value = useMemo<UnreadValue>(() => {
    const all = { ...counts, gifts };
    return {
      counts: all,
      messages: messagesUnread({ chats: [all.chats], groups: [all.groups], followers: all.followers + all.requests, notifications: all.notifications }),
      refresh,
      report,
    };
  }, [counts, gifts, refresh, report]);

  return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>;
}

export function useUnread(): UnreadValue {
  return useContext(UnreadContext);
}
