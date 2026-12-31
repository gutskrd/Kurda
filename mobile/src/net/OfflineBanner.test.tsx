// @vitest-environment jsdom
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { TRANSLATIONS } from '../i18n/translations';
import { pagesOpen } from '../navigation/frontPage';
import { FormError } from '../screens/auth/AuthForm';
import { ErrorRetry } from '../theme/glass';
import { NOTICE_MS, showNotice } from '../theme/notice';
import { GONE_MS, OfflineBanner, SAID_MS } from './OfflineBanner';
import { useNoteAway } from './saysOffline';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
const net = vi.hoisted(() => ({ online: true }));
vi.mock('./useNetworkStatus', () => ({ useIsOnline: () => net.online }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  net.online = true;
});

/** The style of the banner’s moving wrapper: the parent of the pill the words sit in. */
const wrapper = (): string => screen.getByText(TRANSLATIONS.en['net.offline.banner']).parentElement?.parentElement?.getAttribute('style') ?? '';

describe('the offline banner', () => {
  it('waits below its place, to rise in from there', async () => {
    patchReactNativeWeb({ reduceMotion: false });
    renderWithProviders(<OfflineBanner />);
    await waitFor(() => expect(wrapper()).toContain('translateY(24px)'));
    expect(wrapper()).toContain('opacity: 0');
  });

  it('waits in its place under Reduce Motion, so it only fades in', async () => {
    patchReactNativeWeb({ reduceMotion: true });
    renderWithProviders(<OfflineBanner />);
    await waitFor(() => expect(wrapper()).toContain('translateY(0px)'));
    expect(wrapper()).toContain('opacity: 0');
  });

  it('says nothing of a connection lost for a moment, and speaks once it stays away', () => {
    vi.useFakeTimers();
    patchReactNativeWeb({ reduceMotion: true });
    const { rerender } = renderWithProviders(<OfflineBanner />);
    const turn = (online: boolean, ms: number): void => {
      net.online = online;
      rerender(<OfflineBanner />);
      act(() => vi.advanceTimersByTime(ms));
    };
    turn(false, GONE_MS - 100);
    expect(wrapper()).toContain('opacity: 0');
    turn(true, 5000);
    expect(wrapper()).toContain('opacity: 0');
    turn(false, GONE_MS + 1000);
    expect(wrapper()).toContain('opacity: 1');
    turn(true, 1000);
    expect(wrapper()).toContain('opacity: 0');
  });

  it('stays away where the page says so itself, and is said again on a page that does not', () => {
    vi.useFakeTimers();
    patchReactNativeWeb({ reduceMotion: true });
    net.online = false;
    const page = (says: boolean) => (
      <>
        {says ? <ErrorRetry onRetry={() => undefined} /> : null}
        <OfflineBanner />
      </>
    );
    const { rerender } = renderWithProviders(page(true));
    const after = (ms: number): string => {
      act(() => vi.advanceTimersByTime(ms));
      act(() => vi.advanceTimersByTime(500));
      return wrapper();
    };
    expect(screen.getByText(TRANSLATIONS.en['net.offline.title'])).toBeTruthy();
    expect(after(GONE_MS)).toContain('opacity: 0');
    rerender(page(false));
    expect(after(500)).toContain('opacity: 1');
  });

  it('stays away while a page’s own line says that Hevalo could not be reached, not for another line', () => {
    vi.useFakeTimers();
    patchReactNativeWeb({ reduceMotion: true });
    net.online = false;
    const page = (line: string): React.JSX.Element => (
      <>
        <FormError message={line} />
        <OfflineBanner />
      </>
    );
    const { rerender } = renderWithProviders(page(TRANSLATIONS.en['error.offline']));
    const after = (ms: number): string => {
      act(() => vi.advanceTimersByTime(ms));
      act(() => vi.advanceTimersByTime(500));
      return wrapper();
    };
    expect(after(GONE_MS)).toContain('opacity: 0');
    rerender(page(TRANSLATIONS.en['error.generic']));
    expect(after(500)).toContain('opacity: 1');
  });

  it('leaves it to a notice that says the same, whichever of the two comes first', () => {
    vi.useFakeTimers();
    patchReactNativeWeb({ reduceMotion: true });
    net.online = false;
    renderWithProviders(<OfflineBanner />);
    const after = (ms: number): string => {
      act(() => vi.advanceTimersByTime(ms));
      act(() => vi.advanceTimersByTime(500));
      return wrapper();
    };
    act(() => showNotice(TRANSLATIONS.en['error.offline']));
    expect(after(GONE_MS)).toContain('opacity: 0');
    after(NOTICE_MS);
    act(() => pagesOpen(3));
    expect(after(500)).toContain('opacity: 1');
    act(() => showNotice(TRANSLATIONS.en['error.generic']));
    expect(after(200)).toContain('opacity: 1');
    act(() => showNotice(TRANSLATIONS.en['error.offline']));
    expect(after(200)).toContain('opacity: 0');
  });

  it('stays off what opens over the whole page, without being said anew once that has gone', () => {
    vi.useFakeTimers();
    patchReactNativeWeb({ reduceMotion: true });
    net.online = false;
    const Menu = (): null => {
      useNoteAway();
      return null;
    };
    const page = (menu: boolean): React.JSX.Element => (
      <>
        {menu ? <Menu /> : null}
        <OfflineBanner />
      </>
    );
    const { rerender } = renderWithProviders(page(false));
    const after = (ms: number): string => {
      act(() => vi.advanceTimersByTime(ms));
      act(() => vi.advanceTimersByTime(500));
      return wrapper();
    };
    expect(after(GONE_MS)).toContain('opacity: 1');
    rerender(page(true));
    expect(after(200)).toContain('opacity: 0');
    after(SAID_MS);
    rerender(page(false));
    expect(after(200)).toContain('opacity: 0');
  });

  it('leaves the page’s buttons free after a few seconds, and says it again on the next page', () => {
    vi.useFakeTimers();
    patchReactNativeWeb({ reduceMotion: true });
    net.online = false;
    renderWithProviders(<OfflineBanner />);
    const after = (ms: number): string => {
      act(() => vi.advanceTimersByTime(ms));
      act(() => vi.advanceTimersByTime(500));
      return wrapper();
    };
    expect(after(GONE_MS)).toContain('opacity: 1');
    expect(after(SAID_MS)).toContain('opacity: 0');
    act(() => pagesOpen(2));
    expect(after(500)).toContain('opacity: 1');
    expect(after(SAID_MS)).toContain('opacity: 0');
  });
});
