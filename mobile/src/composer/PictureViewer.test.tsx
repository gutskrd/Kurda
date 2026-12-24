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

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const img = (n: number, alt: string | null = null): SlideImage => ({ url: `https://cdn.test/${n}.webp`, alt, width: 800, height: 600 });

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

  it('turns page by page with a tick for each new picture, and closes on the one last shown', () => {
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
    // The web scroller reports the scroll once more when it stops; that is settled here, never after the test.
    act(() => vi.advanceTimersByTime(150));
    expect(vi.getTimerCount()).toBe(0);
    expect(screen.getByText('3/3')).toBeTruthy();
    expect(felt).toEqual(['select']);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledWith(2);
    stop();
    Reflect.deleteProperty(document.documentElement, 'clientWidth');
  });

  it('zooms in on a double tap, with a tick, and not on a single one', () => {
    resetHaptics();
    const felt: HapticEvent[] = [];
    const stop = onHaptic((e) => felt.push(e));
    renderWithProviders(<PictureViewer images={[img(1, 'Bajar')]} start={0} onClose={() => undefined} />);
    const picture = screen.getByLabelText('Bajar');
    fireEvent.click(picture);
    expect(felt).toEqual([]);
    fireEvent.click(picture);
    expect(felt).toEqual(['select']);
    // a single picture has no counter to show
    expect(screen.queryByText('1/1')).toBeNull();
    stop();
  });

  it('shows a picture taken down as a gap, as its author sees it in the post', () => {
    renderWithProviders(
      <PictureViewer images={[{ url: null, alt: null, width: null, height: null, state: 'removed' }, img(2)]} start={0} onClose={() => undefined} />,
    );
    expect(screen.getByLabelText('Removed for breaking Hevalo’s rules. Only you can see it was here.')).toBeTruthy();
  });
});
