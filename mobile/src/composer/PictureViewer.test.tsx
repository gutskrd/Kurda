// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { PictureViewer } from './PictureViewer';
import type { SlideImage } from './PostPictures';
import { doubleTap, drag, pinch, screenSize } from '../testing/finger';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const img = (n: number, alt: string | null = null): SlideImage => ({ url: `https://cdn.test/${n}.webp`, alt, width: 800, height: 600 });

const wait = (ms: number): Promise<void> => new Promise((go) => setTimeout(go, ms));

/** Where a picture stands on the screen, and how large. */
function placeOf(picture: HTMLElement): { x: number; y: number; scale: number } {
  const said = (picture.firstElementChild as HTMLElement).style.transform;
  const n = (name: string): number => Number(new RegExp(`${name}\\((-?[\\d.e-]+)`).exec(said)?.[1] ?? NaN) + 0;
  return { x: n('translateX'), y: n('translateY'), scale: n('scale') };
}

describe('a post’s pictures full screen', () => {
  it('opens on the picture chosen, with where it is and what it shows, and closes back to it', () => {
    const onClose = vi.fn();
    renderWithProviders(<PictureViewer images={[img(1, 'Bajar'), img(2, 'Çiya li ber sibê'), img(3)]} start={1} onClose={onClose} />);
    expect(screen.getByText('2/3')).toBeTruthy();
    expect(screen.getByText('Çiya li ber sibê')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledWith(1);
  });

  it('says whose picture it is beside it', () => {
    renderWithProviders(<PictureViewer images={[img(1)]} start={0} by={{ name: 'Rojda' }} onClose={() => undefined} />);
    expect(screen.getByTestId('picture-viewer-by').textContent).toContain('Rojda');
  });

  it('turns page by page with a tick for each new picture, and closes on the one last shown', async () => {
    vi.useFakeTimers();
    resetHaptics();
    const felt: HapticEvent[] = [];
    const stop = onHaptic((e) => felt.push(e));
    const onClose = vi.fn();
    // a phone 390pt wide, each page the whole of it
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 390 });
    window.dispatchEvent(new Event('resize'));
    renderWithProviders(<PictureViewer images={[img(1), img(2), img(3)]} start={0} onClose={onClose} />);
    const page = screen.getByLabelText('Picture 1 of 3');
    const pager = page.closest('[class*="overflowX"]') as HTMLElement;
    Object.defineProperty(pager, 'scrollLeft', { configurable: true, value: 390 * 2 });
    fireEvent.scroll(pager);
    // The web scroller reports the scroll once more when it stops, and lays out its pages after that; both are settled here, never after the test.
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(vi.getTimerCount()).toBe(0);
    expect(screen.getByText('3/3')).toBeTruthy();
    expect(felt).toEqual(['select']);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledWith(2);
    stop();
    Reflect.deleteProperty(document.documentElement, 'clientWidth');
  });

  it('zooms in where a double tap lands, with a tick, and back out on the next, and not on a single one', async () => {
    const plain = screenSize();
    resetHaptics();
    const felt: HapticEvent[] = [];
    const stop = onHaptic((e) => felt.push(e));
    renderWithProviders(<PictureViewer images={[img(1, 'Bajar')]} start={0} onClose={() => undefined} />);
    const picture = screen.getByLabelText('Bajar');
    fireEvent.mouseDown(picture, { clientX: 100, clientY: 400 });
    fireEvent.mouseUp(picture, { clientX: 100, clientY: 400 });
    expect(felt).toEqual([]);
    expect(placeOf(picture)).toEqual({ x: 0, y: 0, scale: 1 });
    await wait(320);
    await doubleTap(picture, [100, 400]);
    expect(felt).toEqual(['select']);
    // The point tapped, 95 left of the middle, is still under the finger.
    const at = placeOf(picture);
    expect(at.scale).toBe(2.5);
    expect(-95 * at.scale + at.x).toBeCloseTo(-95);
    await wait(320);
    await doubleTap(picture, [100, 400]);
    expect(placeOf(picture)).toEqual({ x: 0, y: 0, scale: 1 });
    // a single picture has no counter to show
    expect(screen.queryByText('1/1')).toBeNull();
    stop();
    plain();
  });

  it('is enlarged between two fingers, moved about by one, and never past its edges', async () => {
    const plain = screenSize();
    renderWithProviders(<PictureViewer images={[img(1, 'Bajar'), img(2)]} start={0} onClose={() => undefined} />);
    const picture = screen.getByLabelText('Bajar');
    await pinch(picture, 100, 200);
    expect(placeOf(picture).scale).toBeCloseTo(2);
    await drag(picture, [60, 0]);
    expect(placeOf(picture).x).toBeGreaterThan(40);
    await drag(picture, [900, 0]);
    expect(placeOf(picture).x).toBeCloseTo(195);
    // Let go of at more than its limit, it comes back to it.
    await pinch(picture, 40, 390);
    expect(placeOf(picture).scale).toBe(4);
    await pinch(picture, 390, 20);
    expect(placeOf(picture)).toEqual({ x: 0, y: 0, scale: 1 });
    plain();
  });

  it('goes away when it is pulled down, and comes back when let go of early', async () => {
    const plain = screenSize();
    const onClose = vi.fn();
    renderWithProviders(<PictureViewer images={[img(1), img(2, 'Bajar')]} start={1} onClose={onClose} />);
    const picture = screen.getByLabelText('Bajar');
    await drag(picture, [10, 100]);
    expect(onClose).not.toHaveBeenCalled();
    expect(placeOf(picture)).toEqual({ x: 0, y: 0, scale: 1 });
    await drag(picture, [10, 560]);
    expect(onClose).toHaveBeenCalledWith(1);
    plain();
  });

  it('shows a picture taken down as a gap, as its author sees it in the post', () => {
    renderWithProviders(
      <PictureViewer images={[{ url: null, alt: null, width: null, height: null, state: 'removed' }, img(2)]} start={0} onClose={() => undefined} />,
    );
    expect(screen.getByLabelText('Removed for breaking Hevalo’s rules. Only you can see it was here.')).toBeTruthy();
  });
});
