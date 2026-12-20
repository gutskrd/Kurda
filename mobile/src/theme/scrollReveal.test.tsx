// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';
import { useScrollReveal } from './scrollReveal';
import { spacing } from './tokens';

/** A page 700 high with 80 kept clear at its foot, scrolled to `offset`. */
function page(offset: number) {
  const scrollTo = vi.fn();
  const scroller = { current: { scrollTo } as unknown as ScrollView };
  const { result } = renderHook(() => useScrollReveal(scroller, 80, false));
  result.current.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } } } as LayoutChangeEvent);
  result.current.onScroll({ nativeEvent: { contentOffset: { x: 0, y: offset } } } as NativeSyntheticEvent<NativeScrollEvent>);
  return { reveal: result.current.reveal, scrollTo };
}

describe('useScrollReveal', () => {
  it('scrolls just far enough to show a verdict that grew under the edge', () => {
    const { reveal, scrollTo } = page(100);
    reveal(900);
    expect(scrollTo).toHaveBeenCalledWith({ y: 900 + spacing.md - (700 - 80), animated: true });
  });

  it('leaves the page alone when the verdict already shows', () => {
    const { reveal, scrollTo } = page(400);
    reveal(900);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
