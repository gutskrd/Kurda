import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { afterAsking, dayWord, dayWordToAsk, isDayWord, type DayWordId, type MetDayWord } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { useFocusRead } from '../api/focusRead';
import { useAuth } from '../auth/AuthContext';
import { localDay } from '../garden/visits';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

/**
 * The day's word and the ones someone has met, held once for the app. The word itself is worked out on the phone
 * (shared/day-word.ts), so its card is there at once and with no connection. What was met and asked is kept on the
 * phone and handed to the server when it can be reached, so the words follow the account to another phone.
 */

const KEY = 'hevalo_day_words_v1';
/** As much news as the server takes at once. */
const NEWS_MOST = 31;

interface News {
  met: Array<{ word: DayWordId; on: string }>;
  asked: Array<{ word: DayWordId; right: boolean; on: string }>;
}

interface Held {
  userId: string | null;
  /** what this phone keeps has been read */
  ready: boolean;
  met: readonly MetDayWord[];
  /** the last day whose word was met here */
  openedOn: string | null;
  /** not yet taken by the server */
  news: News;
}

const NO_NEWS: News = { met: [], asked: [] };
const EMPTY: Held = { userId: null, ready: false, met: [], openedOn: null, news: NO_NEWS };

let held: Held = EMPTY;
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

/** Whose words are being handed in right now. */
let talking: string | null = null;

export function resetDayWords(): void {
  talking = null;
  set(EMPTY);
}

/** A list with what the server has not heard yet put back on top. */
function withNews(met: readonly MetDayWord[], news: News): MetDayWord[] {
  const words = new Map(met.map((m) => [m.word, m]));
  for (const { word, on } of news.met) if (!words.has(word)) words.set(word, { word, metOn: on, known: 0, askedOn: null });
  for (const { word, right, on } of news.asked) {
    const had = words.get(word);
    if (had && (had.askedOn === null || had.askedOn < on)) words.set(word, afterAsking(had, right, on));
  }
  return [...words.values()].sort((a, b) => b.metOn.localeCompare(a.metOn));
}

const isMetWord = (m: Partial<MetDayWord> | null): m is MetDayWord => !!m && isDayWord(m.word) && typeof m.metOn === 'string' && typeof m.known === 'number';

/** What this phone kept for one account; anything unreadable counts as nothing. */
function parse(raw: string | null, userId: string): Pick<Held, 'met' | 'openedOn' | 'news'> {
  const nothing = { met: [], openedOn: null, news: NO_NEWS };
  try {
    const kept = JSON.parse(raw ?? 'null') as (Partial<Held> & { userId?: string }) | null;
    if (kept?.userId !== userId) return nothing;
    // News of a word that has since left the list would be refused, and hold up all the news behind it.
    const still = (line: { word: unknown }): boolean => isDayWord(line.word);
    return {
      met: (kept.met ?? []).filter(isMetWord),
      openedOn: kept.openedOn ?? null,
      news: { met: (kept.news?.met ?? []).filter(still), asked: (kept.news?.asked ?? []).filter(still) },
    };
  } catch {
    return nothing;
  }
}

function keep(next: Held, store: DeviceStore): void {
  set(next);
  const { userId, met, openedOn, news } = next;
  void store.set(KEY, JSON.stringify({ userId, met, openedOn, news }));
}

async function load(userId: string, store: DeviceStore): Promise<void> {
  if (held.userId === userId) return;
  set({ ...EMPTY, userId });
  const kept = parse(await store.get(KEY), userId);
  if (held.userId === userId && !held.ready) set({ userId, ready: true, ...kept });
}

/** Hands in the news and takes the list back; what was added meanwhile is handed in straight after. */
async function talk(client: ApiClient, userId: string, store: DeviceStore): Promise<void> {
  if (talking === userId || held.userId !== userId || !held.ready) return;
  talking = userId;
  const sent: News = { met: held.news.met.slice(0, NEWS_MOST), asked: held.news.asked.slice(0, NEWS_MOST) };
  const tell = sent.met.length + sent.asked.length > 0;
  const res = await (tell ? client.post<{ words?: MetDayWord[] }>('/me/day-words', sent) : client.get<{ words?: MetDayWord[] }>('/me/day-words'));
  if (talking === userId) talking = null;
  if (!res.ok || held.userId !== userId) return;
  const news: News = { met: held.news.met.filter((m) => !sent.met.includes(m)), asked: held.news.asked.filter((a) => !sent.asked.includes(a)) };
  keep({ ...held, news, met: withNews((res.data.words ?? []).filter(isMetWord), news) }, store);
  if (news.met.length + news.asked.length > 0) await talk(client, userId, store);
}

/** The calendar day here, kept right over midnight and after the app was away. */
export function useToday(): string {
  const [today, setToday] = useState(() => localDay());
  useEffect(() => {
    const look = (): void => setToday(localDay());
    const timer = setInterval(look, 60_000);
    const back = AppState.addEventListener('change', (state) => {
      if (state === 'active') look();
    });
    return () => {
      clearInterval(timer);
      back.remove();
    };
  }, []);
  return today;
}

export interface DayWords {
  /** False until this phone has said what it keeps, so no question is asked twice. */
  ready: boolean;
  today: string;
  word: DayWordId;
  /** Today's word is already among the words met. */
  isMet: boolean;
  /** An earlier word to ask about before today's, or none. */
  ask: DayWordId | null;
  /** Every word met, the latest first. */
  met: readonly MetDayWord[];
  meet: () => void;
  answer: (word: DayWordId, right: boolean) => void;
}

export function useDayWords(store: DeviceStore = deviceStore): DayWords {
  const { client, user } = useAuth();
  const userId = user?.id ?? null;
  const today = useToday();
  const now = useSyncExternalStore(subscribe, () => held);
  const mine = userId !== null && now.userId === userId ? now : EMPTY;

  useFocusRead(
    useCallback(() => {
      if (!userId) return;
      void load(userId, store).then(() => talk(client, userId, store));
    }, [client, userId, store]),
  );

  const word = dayWord(today);
  const isMet = mine.openedOn === today || mine.met.some((m) => m.word === word && m.metOn === today);
  const ask = useMemo(() => (isMet ? null : dayWordToAsk(mine.met, today)), [isMet, mine.met, today]);

  const meet = useCallback(() => {
    if (!userId || held.userId !== userId || held.openedOn === today) return;
    const known = held.met.some((m) => m.word === word);
    const news = known ? held.news : { ...held.news, met: [...held.news.met, { word, on: today }] };
    keep({ ...held, openedOn: today, news, met: withNews(held.met, news) }, store);
    void talk(client, userId, store);
  }, [client, userId, today, word, store]);

  const answer = useCallback(
    (asked: DayWordId, right: boolean) => {
      if (!userId || held.userId !== userId) return;
      const news = { ...held.news, asked: [...held.news.asked, { word: asked, right, on: today }] };
      keep({ ...held, news, met: withNews(held.met, news) }, store);
      void talk(client, userId, store);
    },
    [client, userId, today, store],
  );

  return { ready: mine.ready, today, word, isMet, ask, met: mine.met, meet, answer };
}

/** Counts today's word as met once it stands in front of someone, which is after an earlier word has had its question. */
export function useMeetToday({ ready, ask, isMet, meet }: DayWords, waiting = false): void {
  useEffect(() => {
    if (ready && !waiting && !ask && !isMet) meet();
  }, [ready, waiting, ask, isMet, meet]);
}
