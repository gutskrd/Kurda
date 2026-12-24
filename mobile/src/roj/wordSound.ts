import { useCallback, useRef } from 'react';
import { dayWordKurdish, type WordPictureId } from '@kurda/shared';
import { useClipPlayer } from '../alphabet/useClipPlayer';
import { useAuth } from '../auth/AuthContext';
import type { Entry, SearchResult } from '../dictionary/types';
import { useCourseDialect } from '../learn/courseDialect';

/** The recording of each word, once found; null where the dictionary has none. */
const found = new Map<string, string | null>();

/**
 * Says a day's word aloud in the reader's own Kurdish, from the dictionary's recording of it, which is looked up the
 * first time it is asked for. Nothing to call where there is no word.
 */
export function useWordSound(id: WordPictureId | null): (() => void) | undefined {
  const { client } = useAuth();
  const dialect = useCourseDialect();
  const { play } = useClipPlayer();
  const asking = useRef(false);

  const say = useCallback(async () => {
    if (!id || asking.current) return;
    const word = dayWordKurdish(id, dialect);
    const key = `${dialect}:${word}`;
    if (!found.has(key)) {
      asking.current = true;
      const res = await client.get<SearchResult>(`/dictionary/search?q=${encodeURIComponent(word)}`);
      const hit = res.ok ? res.data.results.find((h) => h.headword.toLowerCase() === word.toLowerCase()) : undefined;
      const entry = hit ? await client.get<Entry>(`/dictionary/entries/${hit.entryId}`) : null;
      asking.current = false;
      if (!res.ok || (entry && !entry.ok)) return;
      found.set(key, entry?.ok ? (entry.data.audio[0]?.url ?? null) : null);
    }
    const url = found.get(key);
    if (url) play(url);
  }, [client, dialect, id, play]);

  return id ? () => void say() : undefined;
}
