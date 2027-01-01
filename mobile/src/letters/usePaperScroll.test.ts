// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { act, renderHook } from '@testing-library/react';
import { Platform, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView, type View } from 'react-native';
import { usePaperScroll } from './usePaperScroll';

/** A page `seen` points high over `long` points of content. */
function pageOf(seen: number, long: number, pinsTools = false) {
  const { result, rerender } = renderHook(({ below }: { below: number }) => usePaperScroll({ pinsTools, below }), { initialProps: { below: 0 } });
  const scrollTo = vi.fn();
  const { scroll, host } = result.current;
  scroll.ref.current = { scrollTo, getInnerViewRef: () => ({}) } as unknown as ScrollView;
  const tall = (height: number) => act(() => scroll.onLayout({ nativeEvent: { layout: { height } } } as LayoutChangeEvent));
  tall(seen);
  scroll.onContentSizeChange(390, long);
  return { host, scrollTo, tall, result, under: (below: number) => rerender({ below }), scrolled: (y: number) => act(() => scroll.onScroll({ nativeEvent: { contentOffset: { y } } } as NativeSyntheticEvent<NativeScrollEvent>)), long: () => act(() => scroll.onContentSizeChange(390, long)), finger: () => scroll.onScrollBeginDrag() };
}
/** Something that lies at `top` on the page's content. */
const at = (top: number, height: number) => ({ measureLayout: (_on: View, found: (x: number, y: number, w: number, h: number) => void) => found(0, top, 300, height) }) as unknown as View;

describe('usePaperScroll', () => {
  afterEach(() => vi.restoreAllMocks());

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
    const { host, scrollTo, tall, scrolled } = pageOf(300, 900);
    scrolled(400);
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

  it('lets the tools go by where a question’s answers under the sheet need their room, and keeps them again once they don’t', () => {
    const { result, under } = pageOf(300, 900, true);
    expect(result.current.pinned).toBe(true);
    under(116);
    expect(result.current.pinned).toBe(false);
    under(0);
    expect(result.current.pinned).toBe(true);
  });

  it('stays where it is while the keyboard comes up on Android, whose scroller would show the whole sheet, until a finger moves it', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    const { host, scrollTo, tall, scrolled, finger } = pageOf(600, 1200);
    host.reveal(at(120, 40), { room: 0 });
    tall(300);
    expect(scrollTo).not.toHaveBeenCalled();
    scrolled(100);
    expect(scrollTo.mock.calls).toEqual([[{ y: 0, animated: false }]]);
    // Its own answer to that moves nothing more.
    scrolled(0);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    finger();
    scrolled(100);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('stays where it is on Android too as a row under the page closes and gives it room', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    const { host, scrollTo, tall, scrolled } = pageOf(300, 1200);
    host.reveal(at(120, 40), { room: 0 });
    tall(360);
    scrolled(100);
    expect(scrollTo.mock.calls).toEqual([[{ y: 0, animated: false }]]);
  });

  it('lets another field on the page be brought into sight as the keyboard comes up', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    const { host, scrollTo, tall, scrolled } = pageOf(600, 1200);
    host.reveal(null);
    tall(300);
    scrolled(100);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('brings something taller than the page back to its head, which its foot had scrolled away', () => {
    const { host, scrollTo, scrolled } = pageOf(300, 900, true);
    host.row?.('who')(at(0, 40));
    scrolled(250);
    // Kept at the top of the page, and measured there.
    host.row?.('tools')(at(250, 50));
    host.row?.('choices')(at(106, 72));
    // The choices of a tool taken in hand, with the sheet after them.
    host.reveal(at(106, 700), { once: true });
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 56, animated: false });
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

  it('tells how much of the sheet has gone by from under the tools, and from the top once the keyboard leaves no room to keep them', () => {
    const { host, tall, long } = pageOf(300, 900, true);
    host.row?.('tools')(at(0, 50));
    host.sheet?.(at(50, 400));
    long();
    expect(host.gone?.get()).toBe(8);
    tall(150);
    expect(host.gone?.get()).toBe(0);
  });

  it('lets a typewriter roll the page, no further than its end, and moves it for nothing else meanwhile', () => {
    const { host, scrollTo, scrolled } = pageOf(300, 900);
    scrolled(100);
    const roll = host.roll!;
    expect(roll.begin(28)).toEqual({ by: 28, end: 128 });
    // Asked for the caret while the paper is on its way, the page waits.
    host.reveal(at(700, 20));
    expect(scrollTo).not.toHaveBeenCalled();
    // The next line begins before this one has gone up.
    expect(roll.begin(28)).toEqual({ by: 28, end: 156 });
    roll.done();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 444, animated: false });
    scrolled(590);
    expect(roll.begin(28)).toEqual({ by: 10, end: 600 });
  });

  it('goes back to its head when told to, whatever was kept in sight or being rolled, and stays there', () => {
    const { host, scrollTo, tall, scrolled, result } = pageOf(300, 900);
    scrolled(200);
    host.reveal(at(420, 20));
    host.roll!.begin(28);
    scrollTo.mockClear();
    result.current.toTop();
    expect(scrollTo.mock.calls).toEqual([[{ y: 0, animated: false }]]);
    // The keyboard's coming moves it no more for what was being typed before.
    tall(200);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    host.reveal(at(420, 20));
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  it('leaves a row over the sheet as the typewriter fed it by, while the caret is in sight', () => {
    const { host, scrollTo, scrolled } = pageOf(300, 900);
    host.row?.('choices')(at(100, 72));
    scrolled(92);
    host.roll!.begin(28);
    host.roll!.done();
    host.reveal(at(300, 20));
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
