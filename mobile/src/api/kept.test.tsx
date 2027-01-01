// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { accountChanged } from '../auth/accountReset';
import { keep, kept, useKept } from './kept';

describe('what a screen last showed', () => {
  it('starts from nothing the first time and from what was shown after that', () => {
    const first = renderHook(() => useKept<string[] | null>('list', null));
    expect(first.result.current[0]).toBeNull();
    act(() => first.result.current[1](['a']));
    act(() => first.result.current[1]((was) => [...(was ?? []), 'b']));
    first.unmount();
    expect(renderHook(() => useKept<string[] | null>('list', null)).result.current[0]).toEqual(['a', 'b']);
  });

  it('keeps one page apart from another when the same screen moves on', () => {
    keep('person:1', 'Rojda');
    const page = renderHook(({ id }) => useKept<string | null>(`person:${id}`, null), { initialProps: { id: 1 } });
    page.rerender({ id: 2 });
    expect(page.result.current[0]).toBeNull();
    act(() => page.result.current[1]('Azad'));
    page.rerender({ id: 1 });
    expect(page.result.current[0]).toBe('Rojda');
  });

  it('forgets what is put back to nothing, and holds only what outlives the screen', () => {
    const page = renderHook(() => useKept<string | null>('page', null, (text) => text && text.trim()));
    act(() => page.result.current[1](' words '));
    expect(page.result.current[0]).toBe(' words ');
    expect(kept('page')).toBe('words');
    act(() => page.result.current[1](null));
    expect(kept('page')).toBeUndefined();
  });

  it('stays the same object when the same comes again, and draws nothing for it', () => {
    let drawn = 0;
    const page = renderHook(() => {
      drawn += 1;
      return useKept<{ id: string; n: number }[] | null>('same', null);
    });
    const set = page.result.current[1];
    act(() => set([{ id: 'a', n: 1 }, { id: 'b', n: 2 }]));
    const was = page.result.current[0]!;
    const before = drawn;
    act(() => set([{ id: 'a', n: 1 }, { id: 'b', n: 2 }]));
    expect(page.result.current[0]).toBe(was);
    expect(drawn - before).toBeLessThanOrEqual(1);
    act(() => set([{ id: 'a', n: 1 }, { id: 'b', n: 3 }]));
    expect(page.result.current[0]![0]).toBe(was[0]);
    expect(page.result.current[0]![1]).toEqual({ id: 'b', n: 3 });
  });

  it('tells an answer of nothing from no answer yet', () => {
    const NONE: string[] = [];
    const page = renderHook(() => useKept<string[]>('empty', NONE));
    act(() => page.result.current[1]([]));
    expect(page.result.current[0]).not.toBe(NONE);
    expect(kept('empty')).toEqual([]);
  });

  it('forgets everything when the account changes', () => {
    keep('chat:1', ['private']);
    accountChanged();
    expect(renderHook(() => useKept<string[] | null>('chat:1', null)).result.current[0]).toBeNull();
  });

  it('makes room by letting go of what was shown longest ago', () => {
    keep('oldest', 1);
    for (let i = 0; i < 60; i += 1) keep(`n${i}`, i);
    expect(renderHook(() => useKept<number | null>('oldest', null)).result.current[0]).toBeNull();
    expect(renderHook(() => useKept<number | null>('n0', null)).result.current[0]).toBe(0);
  });
});
