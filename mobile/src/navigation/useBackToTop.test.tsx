// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, renderHook } from '@testing-library/react';
import { navigation, tapTab } from '../play/testing/navigation';
import { useBackToTop } from './useBackToTop';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type Page = Parameters<typeof useBackToTop>[0]['current'];

function tapped(page: Page): void {
  renderHook(() => useBackToTop({ current: page }));
  act(tapTab);
}

describe('a tap on the tab that is open', () => {
  it('takes every kind of page back to its top', () => {
    const own = { scrollToTop: vi.fn() };
    const scroller = { scrollTo: vi.fn() };
    const list = { scrollToOffset: vi.fn() };
    const inSections = { getScrollResponder: () => scroller };
    tapped(own);
    expect(own.scrollToTop).toHaveBeenCalledTimes(1);
    tapped(scroller);
    expect(scroller.scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: true });
    tapped(list);
    expect(list.scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: true });
    scroller.scrollTo.mockClear();
    cleanup();
    tapped(inSections);
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
  });

  it('leaves a page where it was when the tap only comes to its tab', () => {
    vi.spyOn(navigation, 'isFocused').mockReturnValue(false);
    const list = { scrollToOffset: vi.fn() };
    tapped(list);
    expect(list.scrollToOffset).not.toHaveBeenCalled();
  });

  it('does nothing while a page has no list yet, or once it is gone', () => {
    expect(() => tapped(null)).not.toThrow();
    const list = { scrollToOffset: vi.fn() };
    tapped(list);
    cleanup();
    tapTab();
    expect(list.scrollToOffset).toHaveBeenCalledTimes(1);
  });
});
