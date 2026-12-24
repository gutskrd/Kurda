import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { isDayWord, type DayWordId, type DayWordSound, type WordPictureId } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { useClipPlayer } from '../alphabet/useClipPlayer';
import { useAuth } from '../auth/AuthContext';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { useCourseDialect, type CourseScript } from '../learn/courseDialect';

/**
 * Where the day's words are said aloud, in both Kurdishes: one short list for all of them, asked for once a day and
 * kept on the phone, so a word speaks the moment its window opens. A word without a recording has no speaker.
 */

const KEY = 'hevalo_day_word_sounds_v1';
const FRESH_MS = 24 * 60 * 60_000;

type Sounds = ReadonlyMap<string, string>;
const idOf = (word: string, dialect: CourseScript): string => `${dialect}:${word}`;

let sounds: Sounds = new Map();
let readAt = 0;
let reading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const take = (list: readonly DayWordSound[], at: number): void => {
  sounds = new Map(list.map((s) => [idOf(s.word, s.dialect), s.url]));
  readAt = at;
  for (const listener of listeners) listener();
};

export function resetDayWordSounds(): void {
  reading = null;
  take([], 0);
}

async function read(client: ApiClient, store: DeviceStore): Promise<void> {
  if (readAt === 0) {
    try {
      const kept = JSON.parse((await store.get(KEY)) ?? 'null') as { at: number; list: DayWordSound[] } | null;
      if (kept && Array.isArray(kept.list)) take(kept.list, kept.at);
    } catch {
      // Unreadable is the same as nothing kept.
    }
  }
  if (Date.now() - readAt < FRESH_MS) return;
  const res = await client.get<{ sounds?: DayWordSound[] }>('/dictionary/day-words');
  if (!res.ok) return;
  const list = res.data.sounds ?? [];
  take(list, Date.now());
  void store.set(KEY, JSON.stringify({ at: readAt, list }));
}

export interface DayWordVoice {
  /** Says a word in one of the Kurdishes; undefined where nobody has recorded it. */
  say: (word: WordPictureId, dialect?: CourseScript) => (() => void) | undefined;
  speaking: (word: DayWordId, dialect?: CourseScript) => boolean;
}

export function useDayWordVoice(store: DeviceStore = deviceStore): DayWordVoice {
  const { client } = useAuth();
  const own = useCourseDialect();
  const { play, isPlaying, supported } = useClipPlayer();
  const known = useSyncExternalStore(subscribe, () => sounds);
  useEffect(() => {
    reading ??= read(client, store).finally(() => {
      reading = null;
    });
  }, [client, store]);

  const say = useCallback(
    (word: WordPictureId, dialect: CourseScript = own) => {
      const url = supported && isDayWord(word) ? known.get(idOf(word, dialect)) : undefined;
      return url ? () => play(url) : undefined;
    },
    [known, own, play, supported],
  );
  const speaking = useCallback((word: DayWordId, dialect: CourseScript = own) => isPlaying(known.get(idOf(word, dialect)) ?? null), [known, own, isPlaying]);
  return useMemo(() => ({ say, speaking }), [say, speaking]);
}
