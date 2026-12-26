import { useEffect, useRef, type RefObject } from 'react';
import { useReducedMotion } from '../a11y/useReducedMotion';
import type { ScrollView } from '../theme/Scroll';
import type { CommentThread } from './useCommentThread';

/**
 * Brings a comment you just sent into view: a new one lands on top of the thread, which can lie below a tall post.
 * `at` is where the thread starts in `scroll`, its top when left out. A reply lands beside what it answers.
 */
export function useSeenWhenSent(thread: CommentThread, scroll: RefObject<ScrollView | null>, at?: RefObject<number>): void {
  const reduced = useReducedMotion();
  const newest = thread.state.top?.[0];
  const sent = newest?.pending ? newest.id : null;
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (!sent || shown.current === sent) return;
    shown.current = sent;
    scroll.current?.scrollTo({ y: at?.current ?? 0, animated: !reduced });
  }, [sent, scroll, at, reduced]);
}
