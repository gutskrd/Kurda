/**
 * The reading position, sent at most every ten seconds while it changes and once on leaving (`flush`), with
 * `finished` the first time the end is reached (the server keeps that for good).
 */
import { useCallback, useEffect, useRef } from 'react';
import type { StoryMe } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { saveProgress, type ProgressInput } from './api';

/** The most often a reading position is sent to the server; it is also sent on leaving the text. */
const PROGRESS_EVERY_MS = 10_000;

export function useReadingProgress(
  client: ApiClient,
  storyId: string | null,
  /** The reader's record as the server keeps it after a save, with the telling it was written for. */
  onSaved: (storyId: string, me: StoryMe) => void,
): { note: (next: ProgressInput) => void; flush: () => void } {
  const pending = useRef<ProgressInput | null>(null);
  const lastSent = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const next = pending.current;
    if (!next || !storyId) return;
    pending.current = null;
    lastSent.current = Date.now();
    void saveProgress(client, storyId, next).then((res) => {
      if (res.ok) onSaved(storyId, res.data.me);
    });
  }, [client, storyId, onSaved]);
  const note = useCallback(
    (next: ProgressInput): void => {
      const was = pending.current;
      if (was && was.paragraph === next.paragraph && was.finished === next.finished) return;
      pending.current = next;
      if (timer.current) return;
      const wait = Math.max(0, lastSent.current + PROGRESS_EVERY_MS - Date.now());
      timer.current = setTimeout(flush, wait);
    },
    [flush],
  );
  useEffect(() => () => flush(), [flush]);
  return { note, flush };
}
