import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { QUOTE_MAX, type ChatQuote } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import type { FlatList } from '../theme/Scroll';
import type { RowMessage } from './MessageRow';

/** How many older pages are read, at most, on the way to a quoted message. */
const PAGES = 12;
/** How long the message found stays marked. */
const MARK_MS = 1600;
/** Tries at a row the list has not measured yet, and how long each waits for it. */
const TRIES = 10;
const WAIT_MS = 50;

/** A message of the thread as the quote of an answer to it. */
export function quoteOf(m: RowMessage & { displayName?: string | null }, name: string): ChatQuote {
  return { id: m.id, open: true, senderId: m.senderId, username: m.username ?? name, displayName: m.displayName?.trim() || name, kind: m.kind, body: m.body?.slice(0, QUOTE_MAX) ?? null, sticker: m.sticker ?? null, ...(m.voice ? { voiceMs: m.voice.ms } : null) };
}

/** Whether a message held here is gone, whatever came with an answer to it. */
export function useGone(messages: readonly RowMessage[]): (id: string) => boolean {
  const gone = useMemo(() => new Set(messages.filter((m) => m.deleted).map((m) => m.id)), [messages]);
  return useCallback((id) => gone.has(id), [gone]);
}

/**
 * Going from an answer to the message it quotes: the thread moves there and marks it for a moment. One older than what is
 * held is looked for a page at a time, and `onFar` hears when it was not found.
 */
export function useToQuoted<M extends RowMessage>({
  list,
  shown,
  loadOlder,
  loadingOlder,
  olderFailed,
  exhausted,
  onFar,
}: {
  list: RefObject<FlatList<M> | null>;
  /** The rows as the list has them. */
  shown: readonly M[];
  loadOlder: () => Promise<void>;
  loadingOlder: boolean;
  olderFailed: boolean;
  exhausted: boolean;
  /** It was not found: `gone` when the whole thread was looked through. */
  onFar: (gone: boolean) => void;
}): {
  marked: string | null;
  toQuoted: (id: string) => void;
  /** The list's `onScrollToIndexFailed`: near it first, then to it once its row is there. */
  onMissed: (info: { index: number; averageItemLength: number }) => void;
} {
  const reduce = useReducedMotion();
  const [marked, setMarked] = useState<string | null>(null);
  const [wanted, setWanted] = useState<{ id: string; pages: number } | null>(null);
  const tries = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const later = useCallback((work: () => void, ms: number): void => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      work();
    }, ms);
    timers.current.add(timer);
  }, []);
  useEffect(() => {
    const running = timers.current;
    return () => running.forEach(clearTimeout);
  }, []);

  const go = useCallback((index: number, animated: boolean) => list.current?.scrollToIndex({ index, viewPosition: 0.5, animated }), [list]);

  useEffect(() => {
    if (!wanted) return;
    const index = shown.findIndex((m) => m.id === wanted.id);
    if (index >= 0) {
      setWanted(null);
      tries.current = 0;
      go(index, !reduce);
      setMarked(wanted.id);
      later(() => setMarked((now) => (now === wanted.id ? null : now)), MARK_MS);
      return;
    }
    if (loadingOlder) return;
    if (exhausted || olderFailed || wanted.pages >= PAGES) {
      setWanted(null);
      if (!olderFailed) onFar(exhausted);
      return;
    }
    setWanted({ id: wanted.id, pages: wanted.pages + 1 });
    void loadOlder();
  }, [wanted, shown, loadingOlder, exhausted, olderFailed, loadOlder, onFar, go, later, reduce]);

  const onMissed = useCallback(
    ({ index, averageItemLength }: { index: number; averageItemLength: number }) => {
      tries.current += 1;
      if (tries.current > TRIES) return;
      list.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
      later(() => go(index, false), WAIT_MS);
    },
    [go, later, list],
  );
  return { marked, toQuoted: useCallback((id: string) => setWanted({ id, pages: 0 }), []), onMissed };
}
