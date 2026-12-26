// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

// react-native-web drops a ScrollView's `keyboardShouldPersistTaps`, so the ScrollView is wrapped to record its props.
const seen = vi.hoisted(() => ({ scrollers: [] as Record<string, unknown>[] }));
vi.mock('react-native', async () => {
  const web = await import('react-native-web');
  const { createElement, forwardRef } = await import('react');
  const ScrollView = forwardRef<unknown, Record<string, unknown>>(function ScrollView(props, ref) {
    seen.scrollers.push(props);
    return createElement(web.ScrollView as never, { ...props, ref });
  });
  return { ...web, ScrollView };
});
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('./Pressable', () => import('../testing/reach'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { StyleSheet } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { forgetReach, reachOf } from '../testing/reach';
import { Chips } from './Chips';

// How far each chip answers inside its scroller, which once clipped their reach so a tap between chips hit neither.

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  forgetReach();
  seen.scrollers.length = 0;
});

const OPTIONS = ['all', 'unread', 'groups'] as const;
const label = (v: string) => v[0]!.toUpperCase() + v.slice(1);

/** The props the row's scroller was last drawn with. */
function scroller(): Record<string, unknown> {
  const last = seen.scrollers[seen.scrollers.length - 1];
  if (!last) throw new Error('no scroller has been drawn');
  return last;
}

/** The margins of the box that holds the row's scroller and its faded edges, found from a chip inside it. */
function outerOf(name: string): { marginTop: string; marginBottom: string } {
  const box = screen.getByRole('button', { name }).closest('[data-testid="fade-edges"]');
  if (!box) throw new Error('no faded row holds this chip');
  const style = getComputedStyle(box);
  return { marginTop: style.marginTop, marginBottom: style.marginBottom };
}

describe('how far a chip answers a finger', () => {
  it('reaches 6 up and down, to a fingertip’s 48, and half the 8pt gap to each side', () => {
    renderWithProviders(<Chips options={OPTIONS} value="all" onChange={() => undefined} labelOf={label} />);
    for (const name of ['All', 'Unread', 'Groups']) expect(reachOf(name), name).toEqual({ top: 6, bottom: 6, left: 4, right: 4 });
  });

  it('leaves the row that much room inside its scroller, and pulls the scroller back out by the same, so nothing moves', () => {
    renderWithProviders(<Chips options={OPTIONS} value="all" onChange={() => undefined} labelOf={label} />);
    const content = StyleSheet.flatten(scroller().contentContainerStyle as never) as Record<string, unknown>;
    expect(content).toMatchObject({ paddingTop: 6, paddingBottom: 6 });
    expect(outerOf('All')).toMatchObject({ marginTop: '-6px', marginBottom: '-6px' });
  });

  it('reaches only as far as the room a caller leaves it', () => {
    renderWithProviders(<Chips options={OPTIONS} value="all" onChange={() => undefined} labelOf={label} room={2} />);
    expect(reachOf('Unread')).toEqual({ top: 2, bottom: 2, left: 4, right: 4 });
    expect(outerOf('Unread')).toMatchObject({ marginTop: '-2px', marginBottom: '-2px' });
  });

  it('is chosen at the first tap while the keyboard is up', () => {
    renderWithProviders(<Chips options={OPTIONS} value="all" onChange={() => undefined} labelOf={label} />);
    expect(scroller().keyboardShouldPersistTaps).toBe('handled');
    expect(scroller().horizontal).toBe(true);
  });

  it('still chooses the chip tapped, and says the count after its word', () => {
    const onChange = vi.fn();
    renderWithProviders(<Chips options={OPTIONS} value="all" onChange={onChange} labelOf={label} countOf={(v) => (v === 'unread' ? 3 : null)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Unread, 3' }));
    expect(onChange).toHaveBeenCalledWith('unread');
    expect(reachOf('Unread, 3')).toEqual({ top: 6, bottom: 6, left: 4, right: 4 });
  });
});

describe('the chosen chip', () => {
  type Laid = Element & { __reactLayoutHandler?: (event: unknown) => void };
  const box = (x: number, width: number) => ({ nativeEvent: { layout: { x, y: 0, width, height: 36 } } });
  /** Where the scroller stands: the one element of the row that has been scrolled. */
  const scrolled = (): number => Math.max(...[...document.querySelectorAll('*')].map((el) => el.scrollLeft));
  /** The row laid out in a window of 200, each chip 90 wide; how far it then stands scrolled. */
  function laidOut(value: (typeof OPTIONS)[number]): number {
    renderWithProviders(<Chips options={OPTIONS} value={value} onChange={() => undefined} labelOf={label} />);
    act(() => {
      (scroller().onLayout as (e: unknown) => void)(box(0, 200));
      OPTIONS.forEach((one, i) => (screen.getByRole('button', { name: label(one) }) as Laid).__reactLayoutHandler?.(box(16 + i * 98, 90)));
      (scroller().onContentSizeChange as (w: number, h: number) => void)(318, 48);
    });
    return scrolled();
  }

  it('is brought into sight where it stands past the edge, and the row rests where it is in sight already', () => {
    expect(laidOut('all')).toBe(0);
    cleanup();
    // 318 long in a window of 200: the last chip is as far in as the row goes.
    expect(laidOut('groups')).toBe(118);
    cleanup();
    expect(laidOut('unread')).toBe(59);
  });
});
