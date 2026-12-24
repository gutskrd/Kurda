import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { orderDays, type RojDay, type RojItem, type RojMark, type RojTray } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { useFocusRead } from '../api/focusRead';
import { useAccountGate } from '../auth/AccountGate';
import { useAuth } from '../auth/AuthContext';
import { useParentalOff } from '../parental/supervision';
import { useHiddenByBlock } from '../social/blocks';

/**
 * The days shared with the reader, held once for the app: the row on Home, the viewer over it and the profile all show
 * the same ones, so a Roj seen in the viewer has already set its ring when the row comes back. What the reader does
 * shows at once and the server is told after; the next read is the truth either way.
 */

const EMPTY: RojTray = { own: [], friends: [] };

interface Held {
  /** whose days these are; another account's are never shown */
  userId: string | null;
  tray: RojTray;
  /** the server has answered at least once */
  read: boolean;
}

let held: Held = { userId: null, tray: EMPTY, read: false };
const listeners = new Set<() => void>();
const set = (next: Held): void => {
  held = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Seen here but not yet read back from the server, so a read that left before cannot light them again. */
const opened = new Set<string>();

export function resetRoj(): void {
  opened.clear();
  set({ userId: null, tray: EMPTY, read: false });
}

const withSeen = (item: RojItem): RojItem => (item.seen || !opened.has(item.id) ? item : { ...item, seen: true });

export async function readRoj(client: ApiClient, userId: string): Promise<boolean> {
  const res = await client.get<RojTray>('/roj');
  if (!res.ok) return false;
  const friends = (res.data.friends ?? []).map((d) => ({ ...d, items: d.items.map(withSeen) }));
  set({ userId, read: true, tray: { own: res.data.own ?? [], friends } });
  return true;
}

const change = (item: (i: RojItem) => RojItem): void =>
  set({ ...held, tray: { own: held.tray.own.map(item), friends: held.tray.friends.map((d) => ({ ...d, items: d.items.map(item) })) } });

/** A friend's Roj has been on the screen. */
export function noteSeen(client: ApiClient, id: string): void {
  if (opened.has(id)) return;
  opened.add(id);
  change((i) => (i.id === id ? { ...i, seen: true } : i));
  void client.post('/roj/seen', { ids: [id] }).then((res) => {
    // Not told: the next time it is opened tells the server.
    if (!res.ok) opened.delete(id);
  });
}

export function noteReaction(id: string, reaction: RojMark | null, reactionFace: string | null = null): void {
  change((i) => (i.id === id ? { ...i, reaction, reactionFace } : i));
}

export function noteShared(userId: string, item: RojItem): void {
  const mine = held.userId === userId ? held : { userId, tray: EMPTY, read: false };
  set({ ...mine, tray: { ...mine.tray, own: [...mine.tray.own.filter((i) => i.id !== item.id), item] } });
}

export function noteGone(id: string): void {
  const without = (items: RojItem[]): RojItem[] => items.filter((i) => i.id !== id);
  set({ ...held, tray: { own: without(held.tray.own), friends: held.tray.friends.map((d) => ({ ...d, items: without(d.items) })) } });
}

/** A day no longer runs once its last hour is up, even where the row has been open since. */
const live = (now: number) => (item: RojItem): boolean => Date.parse(item.expiresAt) > now;

/** The days as they stand, for `userId`: ended ones and blocked people left out, whoever has something new first. */
export function trayNow(state: Held, userId: string | null, hidden: ReadonlySet<string>, now: number = Date.now()): RojTray {
  if (!userId || state.userId !== userId) return EMPTY;
  const running = live(now);
  const friends: RojDay[] = state.tray.friends.filter((d) => !hidden.has(d.user.id)).map((d) => ({ ...d, items: d.items.filter(running) }));
  return { own: state.tray.own.filter(running), friends: orderDays(friends) };
}

export interface RojNow extends RojTray {
  read: boolean;
}

/** The days as they stand now, wherever they are shown. */
export function useRoj(): RojNow {
  const { user } = useAuth();
  const hidden = useHiddenByBlock();
  const state = useSyncExternalStore(subscribe, () => held);
  const userId = user && !user.guest ? user.id : null;
  const tray = useMemo(() => trayNow(state, userId, hidden), [state, userId, hidden]);
  return { ...tray, read: state.read && state.userId === userId };
}

/** Whether the reader has days at all: an account, in a country and under a parent's switches that allow posts. */
export function useRojOpen(): boolean {
  const { isGuest } = useAccountGate();
  const off = useParentalOff('posts');
  return !isGuest && !off;
}

/** Keeps the days read while the screen is in front; the answer reads them again (a pull, a friend added). */
export function useRojReads(): () => void {
  const { client, user } = useAuth();
  const open = useRojOpen();
  const userId = user && !user.guest ? user.id : null;
  const again = useFocusRead(
    useCallback(() => {
      if (open && userId) void readRoj(client, userId);
    }, [client, open, userId]),
  );
  useEffect(() => {
    if (!open || !userId) resetRoj();
  }, [open, userId]);
  return again;
}
