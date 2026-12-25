// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refocus } from '../play/testing/navigation';
import { useFocusRead } from './focusRead';

vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));

const settle = (): Promise<void> => act(async () => undefined);

describe('reading a screen as it comes into view', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('reads on every return unless told what to keep', async () => {
    const read = vi.fn(async () => true);
    renderHook(() => useFocusRead(read));
    await settle();
    act(() => refocus());
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('keeps a good read for as long as it was told, then reads again', async () => {
    const read = vi.fn(async () => true);
    renderHook(() => useFocusRead(read, { keepFor: 60_000 }));
    await settle();
    vi.setSystemTime(Date.now() + 59_000);
    act(() => refocus());
    expect(read).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 1_000);
    act(() => refocus());
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('never keeps a read that failed, and a pull always reads', async () => {
    const read = vi.fn(async () => read.mock.calls.length > 1);
    const { result } = renderHook(() => useFocusRead(read, { keepFor: 60_000 }));
    await settle();
    act(() => refocus());
    expect(read).toHaveBeenCalledTimes(2);
    await settle();
    act(() => result.current());
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('keeps a read made for another screen that shows the same, until what it brought is gone', async () => {
    const shared = { at: 0 };
    const [home, chats] = [vi.fn(async () => true), vi.fn(async () => true)];
    renderHook(() => useFocusRead(home, { keepFor: 60_000, shared }));
    await settle();
    const { unmount } = renderHook(() => useFocusRead(chats, { keepFor: 60_000, shared }));
    await settle();
    expect(home).toHaveBeenCalledTimes(1);
    expect(chats).not.toHaveBeenCalled();
    unmount();
    shared.at = 0;
    renderHook(() => useFocusRead(chats, { keepFor: 60_000, shared }));
    expect(chats).toHaveBeenCalledTimes(1);
  });
});
