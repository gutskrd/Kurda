// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import type { ScrollView } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CommentThread } from './useCommentThread';
import { useSeenWhenSent } from './useSeenWhenSent';

const motion = vi.hoisted(() => ({ reduced: false }));
vi.mock('../a11y/useReducedMotion', () => ({ useReducedMotion: () => motion.reduced }));

afterEach(() => {
  cleanup();
  motion.reduced = false;
});

type Row = { id: string; pending?: boolean };
const threadOf = (top: Row[] | null) => ({ state: { top } }) as unknown as CommentThread;

function page(rows: Row[] | null, at?: number) {
  const scrollTo = vi.fn();
  const scroll = { current: { scrollTo } as unknown as ScrollView };
  const start = at === undefined ? undefined : { current: at };
  const hook = renderHook(({ top }: { top: Row[] | null }) => useSeenWhenSent(threadOf(top), scroll, start), { initialProps: { top: rows } });
  return { scrollTo, show: (top: Row[]) => hook.rerender({ top }) };
}

describe('a comment you just sent', () => {
  it('is brought into view once, at the start of the thread', () => {
    const { scrollTo, show } = page(null, 640);
    show([{ id: 'a' }]);
    expect(scrollTo).not.toHaveBeenCalled();
    show([{ id: 'mine', pending: true }, { id: 'a' }]);
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ y: 640, animated: true });
    // Drawn again while on its way, and then again once it has arrived.
    show([{ id: 'mine', pending: true }, { id: 'a' }]);
    show([{ id: 'saved' }, { id: 'a' }]);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    show([{ id: 'next', pending: true }, { id: 'saved' }, { id: 'a' }]);
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  it('takes a list of nothing but comments to its top, at once under Reduce Motion', () => {
    motion.reduced = true;
    const { scrollTo, show } = page([]);
    show([{ id: 'mine', pending: true }]);
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ y: 0, animated: false });
  });

  it('leaves the page where it is when somebody else’s comment comes in', () => {
    const { scrollTo, show } = page([{ id: 'a' }], 640);
    show([{ id: 'b' }, { id: 'a' }]);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
