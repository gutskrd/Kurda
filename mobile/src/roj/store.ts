import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import {
  ROJ_VIDEO_MAX_SECONDS,
  orderDays,
  rojVideoDoor,
  type RojDay,
  type RojDayAnswer,
  type RojItem,
  type RojMark,
  type RojTray,
  type RojVideoDoor,
  type RojWho,
} from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { useFocusRead, type SharedRead } from '../api/focusRead';
import { useAccountGate } from '../auth/AccountGate';
import { useAuth } from '../auth/AuthContext';
import { isKnownAdult, isPlusMember, plusOfferAllowed } from '../gifts/nudges';
import { useParentalOff } from '../parental/supervision';
import { useMuted } from '../feed/quiet';
import { useHiddenByBlock } from '../social/blocks';
import type { RailFriend, SocialRailData } from '../social/rail';

/**
 * The days shared with the reader, held once for the app: the rows on Home and above the chats, the viewer and the profile
 * all show the same ones, so a Roj seen in the viewer has already set its ring when the row comes back. What the reader does
 * shows at once and the server is told after; the next read is the truth either way.
 */

const EMPTY: RojTray = { own: [], friends: [] };

interface Held {
  /** whose days these are; another account's are never shown */
  userId: string | null;
  tray: RojTray;
  /** days opened from a face that is not in the tray; one that was not there for the reader has nothing in it */
  visited: readonly RojDay[];
  /** the server has answered at least once */
  read: boolean;
  /** it has been asked, whether or not it could answer: nothing waits for the days any longer */
  asked: boolean;
  /** the reader's friends, for the ones without a day; null until they are read */
  friends: readonly RailFriend[] | null;
}

const NOTHING: Held = { userId: null, tray: EMPTY, visited: [], read: false, asked: false, friends: null };
let held: Held = NOTHING;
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

/** The rows on Home and above the chats read for each other. */
const daysRead: SharedRead = { at: 0 };
const friendsRead: SharedRead = { at: 0 };

export function resetRoj(): void {
  opened.clear();
  daysRead.at = 0;
  friendsRead.at = 0;
  set(NOTHING);
}

const withSeen = (item: RojItem): RojItem => (item.seen || !opened.has(item.id) ? item : { ...item, seen: true });

export async function readRoj(client: ApiClient, userId: string): Promise<boolean> {
  const res = await client.get<RojTray>('/roj');
  if (!res.ok) {
    set({ ...heldFor(userId), asked: true });
    return false;
  }
  const friends = (res.data.friends ?? []).map((d) => ({ ...d, items: d.items.map(withSeen) }));
  const mine = heldFor(userId);
  set({ ...mine, read: true, asked: true, tray: { own: res.data.own ?? [], friends, videos: res.data.videos }, visited: mine.visited.filter((d) => d.items.length > 0) });
  return true;
}

/** What is held for `userId`; nothing yet, where it was somebody else's. */
const heldFor = (userId: string): Held => (held.userId === userId ? held : { ...NOTHING, userId });

/** One person's day by itself, for a face that is not in the row: somebody the reader muted, or who shared with everyone. */
async function readDay(client: ApiClient, userId: string, whose: string): Promise<boolean> {
  const res = await client.get<RojDayAnswer>(`/roj/of/${whose}`);
  if (!res.ok) return false;
  const day = res.data.day ?? { user: { id: whose, username: '', displayName: null, avatarUrl: null }, items: [] };
  const mine = heldFor(userId);
  set({ ...mine, visited: [...mine.visited.filter((d) => d.user.id !== whose), { ...day, items: day.items.map(withSeen) }] });
  return true;
}

const change = (item: (i: RojItem) => RojItem): void =>
  set({ ...held, tray: { ...held.tray, own: held.tray.own.map(item), friends: held.tray.friends.map(inDay(item)) }, visited: held.visited.map(inDay(item)) });
const inDay = (item: (i: RojItem) => RojItem) => (d: RojDay): RojDay => ({ ...d, items: d.items.map(item) });

/** Somebody's Roj has been on the screen. */
export function noteSeen(client: ApiClient, id: string): void {
  if (opened.has(id)) return;
  opened.add(id);
  change((i) => (i.id === id ? { ...i, seen: true } : i));
  void client.post('/roj/seen', { ids: [id] }).then((res) => {
    // Not told: the next time it is opened tells the server.
    if (!res.ok) opened.delete(id);
  });
}

/** How much of somebody's video was watched, told as it is left. Nothing waits for it, and a lost one is not told again. */
export function noteWatched(client: ApiClient, id: string, ms: number, ended: boolean): void {
  void client.post(`/roj/${id}/watched`, { ms: Math.min(ROJ_VIDEO_MAX_SECONDS * 1000, Math.round(ms)), ended });
}

export function noteReaction(id: string, reaction: RojMark | null, reactionFace: string | null = null): void {
  change((i) => (i.id === id ? { ...i, reaction, reactionFace } : i));
}

/** Its owner thought again about who one is for. */
export function noteWho(id: string, who: RojWho): void {
  change((i) => (i.id === id ? { ...i, who } : i));
}

/** Whether a video of the reader's own was still being made ready when the days were last read. */
export const stillMaking = (id: string): boolean => held.tray.own.some((i) => i.id === id && i.making === true);

export function noteShared(userId: string, item: RojItem): void {
  const mine = heldFor(userId);
  set({ ...mine, tray: { ...mine.tray, own: [...mine.tray.own.filter((i) => i.id !== item.id), item] } });
}

export function noteGone(id: string): void {
  const without = (items: RojItem[]): RojItem[] => items.filter((i) => i.id !== id);
  set({ ...held, tray: { ...held.tray, own: without(held.tray.own), friends: held.tray.friends.map((d) => ({ ...d, items: without(d.items) })) } });
}

/** A day no longer runs once its last hour is up, even where the row has been open since. */
const live = (now: number) => (item: RojItem): boolean => Date.parse(item.expiresAt) > now;

/** The days as they stand, for `userId`: ended ones and blocked people left out, whoever has something new first. */
export function trayNow(state: Held, userId: string | null, hidden: ReadonlySet<string>, now: number = Date.now()): RojTray {
  if (!userId || state.userId !== userId) return EMPTY;
  const running = live(now);
  const friends: RojDay[] = state.tray.friends.filter((d) => !hidden.has(d.user.id)).map((d) => ({ ...d, items: d.items.filter(running) }));
  return { own: state.tray.own.filter(running), friends: orderDays(friends), videos: state.tray.videos };
}

/** The day held for one person, from the row or read by itself; undefined while nothing is known of it here. */
const dayIn = (state: Held, me: string | null, of: string): RojDay | undefined =>
  !me || state.userId !== me ? undefined : (state.tray.friends.find((d) => d.user.id === of) ?? state.visited.find((d) => d.user.id === of));

/** A newer day of theirs is there than the one read by itself: the next to open it reads again. */
export function dropDay(of: string): void {
  if (held.visited.some((d) => d.user.id === of)) set({ ...held, visited: held.visited.filter((d) => d.user.id !== of) });
}

/** Somebody no longer followed: their day leaves the row at once. */
export function dropPerson(of: string): void {
  set({ ...held, tray: { ...held.tray, friends: held.tray.friends.filter((d) => d.user.id !== of) }, visited: held.visited.filter((d) => d.user.id !== of) });
}

/** Reads one person's day, from the row's own read where that has not been made yet; whether it is there is `useDayOf`'s to say. */
export async function findDay(client: ApiClient, me: string, of: string, only: boolean): Promise<void> {
  if (!only && !(held.read && held.userId === me)) await readRoj(client, me);
  if (!dayIn(held, me, of)) await readDay(client, me, of);
}

export function useDayOf(of: string): RojDay | undefined {
  const { user } = useAuth();
  const me = user && !user.guest ? user.id : null;
  const day = useSyncExternalStore(subscribe, () => dayIn(held, me, of));
  return useMemo(() => day && { ...day, items: day.items.filter(live(Date.now())) }, [day]);
}

export interface RojNow extends RojTray {
  read: boolean;
  asked: boolean;
}

/** The days as they stand now, wherever they are shown. */
export function useRoj(): RojNow {
  const { user } = useAuth();
  const blocked = useHiddenByBlock();
  const muted = useMuted();
  const state = useSyncExternalStore(subscribe, () => held);
  const userId = user && !user.guest ? user.id : null;
  const tray = useMemo(() => trayNow(state, userId, new Set([...blocked, ...muted])), [state, userId, blocked, muted]);
  const theirs = state.userId === userId;
  return { ...tray, read: state.read && theirs, asked: state.asked && theirs };
}

/** What the camera offers of videos: nothing, the videos themselves, or that members can share one (shared roj-video.ts). */
export function useFilmDoor(): RojVideoDoor {
  const { user } = useAuth();
  const { videos = 'nobody' } = useRoj();
  const door = rojVideoDoor(videos, { adult: isKnownAdult(user), member: isPlusMember(user) });
  return door === 'plus' && !plusOfferAllowed(user) ? 'closed' : door;
}

/** Whether the reader has days at all: an account, in a country and under a parent's switches that allow posts. */
export function useRojOpen(): boolean {
  const { isGuest } = useAccountGate();
  const off = useParentalOff('posts');
  return !isGuest && !off;
}

/** How long the row of faces stands as read when Home comes back: what is done here changes it at once, and a new friend is told live. */
export const ROW_KEPT_MS = 60_000;

/** Keeps the days read while the screen is in front; the answer reads them again (a pull, a friend added). */
export function useRojReads(): () => void {
  const { client, user } = useAuth();
  const open = useRojOpen();
  const userId = user && !user.guest ? user.id : null;
  const again = useFocusRead(
    useCallback(async () => (open && userId ? readRoj(client, userId) : true), [client, open, userId]),
    { keepFor: ROW_KEPT_MS, shared: daysRead },
  );
  useEffect(() => {
    if (!open || !userId) resetRoj();
  }, [open, userId]);
  return again;
}

/** The reader's friends as the row shows them, null until they are read, and what reads them again. */
export function useRowFriends(): [readonly RailFriend[] | null, () => void] {
  const { client, user } = useAuth();
  const userId = user && !user.guest ? user.id : null;
  const state = useSyncExternalStore(subscribe, () => held);
  const again = useFocusRead(
    useCallback(async () => {
      if (!userId) return true;
      const res = await client.get<SocialRailData>('/me/social');
      if (res.ok) set({ ...heldFor(userId), friends: res.data.friends ?? [] });
      return res.ok;
    }, [client, userId]),
    { keepFor: ROW_KEPT_MS, shared: friendsRead },
  );
  return [userId ? (state.userId === userId ? state.friends : null) : NO_FRIENDS, again];
}
const NO_FRIENDS: readonly RailFriend[] = [];
