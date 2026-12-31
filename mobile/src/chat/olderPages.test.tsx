// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ApiResult } from '../api/types';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import { mergeOlder, useOlderPages } from './olderPages';

type M = { id: string; createdAt: string };
const at = (id: string, minute: number): M => ({ id, createdAt: `2026-03-01T10:${String(minute).padStart(2, '0')}:00.000Z` });

function thread(readBefore: (before: string) => Promise<ApiResult<{ messages: M[] }>>, refused?: (error: { code?: string }) => boolean) {
  return renderHook(() => {
    const [messages, setMessages] = useState<M[]>([at('c', 30), at('d', 40)]);
    const older = useOlderPages({ messages, setMessages, readBefore, isLastPage: (n) => n < 2, refused });
    return { messages, ...older };
  });
}

describe('older pages of a thread', () => {
  it('asks for a page once while two scroll events land together, and shows each message once', async () => {
    let answer: (res: ApiResult<{ messages: M[] }>) => void = () => undefined;
    const readBefore = vi.fn(() => new Promise<ApiResult<{ messages: M[] }>>((resolve) => (answer = resolve)));
    const { result } = thread(readBefore);
    await act(async () => {
      void result.current.loadOlder();
      void result.current.loadOlder();
    });
    expect(readBefore).toHaveBeenCalledTimes(1);
    expect(readBefore).toHaveBeenCalledWith(at('c', 30).createdAt);
    expect(result.current.loadingOlder).toBe(true);
    // The page overlaps what is held (a message sent at the same moment), which is not added again.
    await act(async () => answer({ ok: true, data: { messages: [at('a', 10), at('b', 20), at('c', 30)] } }));
    expect(result.current.messages.map((m) => m.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(result.current.loadingOlder).toBe(false);
    expect(result.current.exhausted).toBe(false);
  });

  it('asks for nothing without a connection until there is one', async () => {
    const readBefore = vi.fn(() => Promise.resolve({ ok: true as const, data: { messages: [at('a', 10)] } }));
    goOffline();
    const { result } = thread(readBefore);
    await act(() => result.current.loadOlder());
    expect(readBefore).not.toHaveBeenCalled();
    expect(result.current.olderFailed).toBe(false);
    act(() => goOnline());
    await act(() => result.current.loadOlder());
    expect(result.current.messages.map((m) => m.id)).toEqual(['a', 'c', 'd']);
  });

  it('stops at a short page, and a failed one waits for Try again', async () => {
    const readBefore = vi
      .fn<(before: string) => Promise<ApiResult<{ messages: M[] }>>>()
      .mockResolvedValueOnce({ ok: false, error: { kind: 'network', message: 'offline' } })
      .mockResolvedValueOnce({ ok: true, data: { messages: [at('b', 20)] } });
    const { result } = thread(readBefore);
    await act(async () => result.current.loadOlder());
    expect(result.current.olderFailed).toBe(true);
    // Scrolling on does not ask again; only Try again does.
    await act(async () => result.current.loadOlder());
    expect(readBefore).toHaveBeenCalledTimes(1);
    await act(async () => result.current.loadOlder(true));
    expect(result.current.olderFailed).toBe(false);
    expect(result.current.exhausted).toBe(true);
    expect(result.current.messages.map((m) => m.id)).toEqual(['b', 'c', 'd']);
    await act(async () => result.current.loadOlder());
    expect(readBefore).toHaveBeenCalledTimes(2);
  });

  it('leaves a refusal the screen handles itself without a Try again', async () => {
    const readBefore = vi.fn(async (): Promise<ApiResult<{ messages: M[] }>> => ({ ok: false, error: { kind: 'client', message: 'gone', status: 403, code: 'NOT_A_MEMBER' } }));
    const refused = vi.fn(() => true);
    const { result } = thread(readBefore, refused);
    await act(async () => result.current.loadOlder());
    expect(refused).toHaveBeenCalledWith(expect.objectContaining({ code: 'NOT_A_MEMBER' }));
    expect(result.current.olderFailed).toBe(false);
  });
});

describe('merging an older page', () => {
  it('keeps what is held as it is when the page brings nothing new', () => {
    const held = [at('c', 30)];
    expect(mergeOlder(held, [at('c', 30)])).toBe(held);
  });
});
