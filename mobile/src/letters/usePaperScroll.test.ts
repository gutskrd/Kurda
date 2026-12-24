// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import type { LayoutChangeEvent, ScrollView, View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { usePaperScroll } from './usePaperScroll';

/** A page `seen` points high over `long` points of content. */
function pageOf(seen: number, long: number) {
  const { result } = renderHook(() => usePaperScroll());
  const scrollTo = vi.fn();
  const { scroll, host } = result.current;
  scroll.ref.current = { scrollTo } as unknown as ScrollView;
  (scroll.innerViewRef as { current: View }).current = {} as View;
  const tall = (height: number) => act(() => scroll.onLayout({ nativeEvent: { layout: { height } } } as LayoutChangeEvent));
  tall(seen);
  scroll.onContentSizeChange(390, long);
  return { host, scrollTo, tall };
}
/** Something that lies at `top` on the page's content. */
const at = (top: number, height: number) => ({ measureLayout: (_on: View, found: (x: number, y: number, w: number, h: number) => void) => found(0, top, 300, height) }) as unknown as View;

describe('usePaperScroll', () => {
  it('brings something tall to the top of the page once, however often it is asked in one moment', () => {
    const { host, scrollTo } = pageOf(300, 900);
    host.reveal(at(75, 600), { once: true });
    host.reveal(at(75, 600), { once: true });
    expect(scrollTo.mock.calls.map(([to]) => to.y)).toEqual([75, 75]);
  });

  it('scrolls no further than the foot of what is asked for, with room under it, and leaves alone what shows already', () => {
    const { host, scrollTo } = pageOf(300, 900);
    host.reveal(at(20, 100));
    expect(scrollTo).not.toHaveBeenCalled();
    host.reveal(at(280, 40), { room: 10 });
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 30, animated: false });
  });

  it('goes back up to something above, and keeps what is being typed in sight as the keyboard takes room', () => {
    const { host, scrollTo, tall } = pageOf(300, 900);
    host.by(400);
    host.reveal(at(200, 40));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 176, animated: false });
    host.reveal(at(400, 40), { room: 0 });
    scrollTo.mockClear();
    tall(200);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 240, animated: false });
    host.reveal(null);
    scrollTo.mockClear();
    tall(150);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
