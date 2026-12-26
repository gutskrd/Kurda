// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView, View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { usePaperScroll } from './usePaperScroll';

/** A page `seen` points high over `long` points of content. */
function pageOf(seen: number, long: number, pinsTools = false) {
  const { result } = renderHook(() => usePaperScroll({ pinsTools }));
  const scrollTo = vi.fn();
  const { scroll, host } = result.current;
  scroll.ref.current = { scrollTo, getInnerViewRef: () => ({}) } as unknown as ScrollView;
  const tall = (height: number) => act(() => scroll.onLayout({ nativeEvent: { layout: { height } } } as LayoutChangeEvent));
  tall(seen);
  scroll.onContentSizeChange(390, long);
  return { host, scrollTo, tall, result, scrolled: (y: number) => act(() => scroll.onScroll({ nativeEvent: { contentOffset: { y } } } as NativeSyntheticEvent<NativeScrollEvent>)), long: () => act(() => scroll.onContentSizeChange(390, long)) };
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

  it('leaves no row over the sheet cut by the top edge', () => {
    const { host, scrollTo } = pageOf(300, 900);
    host.row?.('who')(at(0, 40));
    host.row?.('tools')(at(56, 50));
    host.row?.('choices')(at(114, 72));
    // Twenty points would do for the caret; the row of who writes goes by whole.
    host.reveal(at(200, 110), { room: 10 });
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 44, animated: false });
    // And so do the tools where they are not kept, never past the caret itself.
    host.reveal(at(200, 180), { room: 0 });
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 110, animated: false });
    host.reveal(at(200, 250), { room: 0 });
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 190, animated: false });
  });

  it('brings a row half gone back where there is room for it, and lets it go where there is not', () => {
    const { host, scrollTo, scrolled } = pageOf(300, 900);
    host.row?.('choices')(at(100, 72));
    scrolled(120);
    host.reveal(at(200, 100), { room: 10 });
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 100, animated: false });
    scrolled(120);
    host.reveal(at(200, 200), { room: 10 });
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 176, animated: false });
  });

  it('keeps the tools at the top with the writing under them, where there is height for both', () => {
    const { host, scrollTo, tall, result, scrolled, long } = pageOf(300, 900, true);
    host.row?.('tools')(at(56, 50));
    long();
    expect(result.current).toMatchObject({ pinned: true, stuck: false });
    // The caret stops under the tools, not under the edge.
    host.reveal(at(200, 400), { room: 0 });
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 150, animated: false });
    scrolled(150);
    expect(result.current.stuck).toBe(true);
    scrolled(20);
    expect(result.current.stuck).toBe(false);
    tall(150);
    expect(result.current.pinned).toBe(false);
  });
});
