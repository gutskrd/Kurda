// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectPage, pageIsThere, UNDER_MS, useTabToBuild } from './pageComing';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  pageIsThere();
  vi.useRealTimers();
});

const tab = (expected?: boolean) => renderHook((inFront: boolean) => useTabToBuild(inFront, expected), { initialProps: true });
const pass = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));

describe('the tab under a page that opens with the app', () => {
  it('is built with the app when nothing opens over it', () => {
    expect(tab().result.current).toBe(false);
  });

  it('is built once the page has lain over it for a moment', () => {
    expectPage();
    const { result, rerender } = tab();
    pass(10_000);
    expect(result.current).toBe(true);
    rerender(false);
    act(pageIsThere);
    pass(UNDER_MS - 1);
    expect(result.current).toBe(true);
    pass(1);
    expect(result.current).toBe(false);
  });

  it('is built at once for somebody who goes straight back to it', () => {
    expectPage();
    const { result, rerender } = tab();
    rerender(false);
    act(pageIsThere);
    rerender(true);
    expect(result.current).toBe(false);
  });

  it('is built when no page could be opened after all, and with the app where the tab itself was meant', () => {
    expectPage();
    const { result } = tab();
    act(pageIsThere);
    expect(result.current).toBe(false);
    expectPage();
    expect(tab(false).result.current).toBe(false);
  });
});
