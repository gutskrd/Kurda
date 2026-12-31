// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../net/useNetworkStatus', () => ({ useIsOnline: () => true }));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { NOTICE_MS, showNotice } from './notice';
import { BANNER_FELT_MS, NoticeToasts } from './NoticeToasts';
import { duration } from './motion';
import { onHaptic, setHapticDriver } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { resetVibrationPref, setVibration } from '../feedback/vibrationPref';
import { memoryStore } from '../keyboard/deviceStore';
import { ARRIVAL_MS } from '../notifications/ArrivalToasts';
import { announceArrival, arrivalsShown, toastsInApp } from '../notifications/arrivals';
import { navigation } from '../play/testing/navigation';

patchReactNativeWeb({ reduceMotion: true, screenReader: false });
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const shown = () => screen.queryAllByTestId('notice-toast').map((n) => n.textContent);

describe('the app’s short notices', () => {
  it('shows a notice once, however often it is raised while showing, and reads it out', () => {
    const announce = vi.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    renderWithProviders(<NoticeToasts />);
    act(() => {
      showNotice('Can’t reach Hevalo right now.');
      showNotice('Can’t reach Hevalo right now.');
    });
    expect(shown()).toEqual(['Can’t reach Hevalo right now.']);
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it('goes when tapped, with no close button of its own', () => {
    vi.useFakeTimers();
    renderWithProviders(<NoticeToasts />);
    act(() => showNotice('Not saved.'));
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    fireEvent.click(screen.getByTestId('notice-words'));
    act(() => vi.advanceTimersByTime(duration.base));
    expect(shown()).toEqual([]);
  });

  it('goes by itself after a while, and keeps at most three', () => {
    vi.useFakeTimers();
    renderWithProviders(<NoticeToasts />);
    act(() => {
      for (const text of ['one', 'two', 'three', 'four']) showNotice(text);
    });
    expect(shown()).toEqual(['two', 'three', 'four']);
    act(() => vi.advanceTimersByTime(NOTICE_MS + duration.base));
    expect(shown()).toEqual([]);
  });

  it('can show a notice again once it has gone', () => {
    vi.useFakeTimers();
    renderWithProviders(<NoticeToasts />);
    act(() => showNotice('Not saved.'));
    act(() => vi.advanceTimersByTime(NOTICE_MS + duration.base));
    act(() => showNotice('Not saved.'));
    expect(shown()).toEqual(['Not saved.']);
  });
});

describe('a notification that arrives while the app is open', () => {
  const PROMOTED = { kind: 'league_promotion', tier: 'gol' };
  const arrived = () => screen.queryAllByTestId('arrival-toast');

  it('shows as Hevalo’s own toast, with the league’s medal, over the app’s notices', () => {
    renderWithProviders(<NoticeToasts />);
    expect(arrivalsShown()).toBe(true);
    act(() => {
      showNotice('Not saved.');
      announceArrival({ id: 'p1', title: 'You moved up', body: 'Welcome to the Gol league.', data: PROMOTED });
    });
    const toast = screen.getByTestId('arrival-toast');
    expect(toast.textContent).toContain('You moved up');
    expect(screen.getByTestId('notice-picture-league')).toBeTruthy();
    // Above the notice, so neither covers the other.
    const order = screen.getAllByTestId(/^(arrival|notice)-toast$/).map((n) => n.getAttribute('data-testid'));
    expect(order).toEqual(['arrival-toast', 'notice-toast']);
  });

  it('opens what it is about when tapped, and goes', () => {
    vi.useFakeTimers();
    navigation.navigate.mockClear();
    renderWithProviders(<NoticeToasts />);
    act(() => announceArrival({ id: 'p2', title: 'You moved up', body: '', data: PROMOTED }));
    fireEvent.click(screen.getByTestId('arrival-open'));
    expect(navigation.navigate).toHaveBeenCalledWith('Rankings', { span: 'week' });
    act(() => vi.advanceTimersByTime(duration.base));
    expect(arrived()).toHaveLength(0);
  });

  it('draws the kind’s glyph where there is no picture, says when, and has no close button of its own', () => {
    renderWithProviders(<NoticeToasts />);
    act(() => announceArrival({ id: 'p3', title: 'Berfîn chose to stay connected', body: '', data: { kind: 'parental_leave', state: 'kept', teenName: 'Berfîn' } }));
    const toast = screen.getByTestId('arrival-toast');
    expect(toast.textContent).toContain('Berfîn chose to stay connected');
    expect(toast.textContent).toContain('just now');
    expect(screen.queryByTestId(/^notice-picture-/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });

  it('wears the face of who it is from', () => {
    renderWithProviders(<NoticeToasts />);
    act(() => announceArrival({ id: 'p4', title: 'Rojda', body: 'Silav!', data: { screen: 'Chat', userId: 'u-rojda', username: 'rojda' } }));
    const toast = screen.getByTestId('arrival-toast');
    expect(toast.textContent).toContain('Silav!');
    expect(screen.queryByTestId(/^notice-picture-/)).toBeNull();
  });

  it('goes by itself after a while, keeps at most three, and never shows one push twice', () => {
    vi.useFakeTimers();
    renderWithProviders(<NoticeToasts />);
    act(() => {
      for (const id of ['a', 'b', 'c', 'd', 'd']) announceArrival({ id, title: `Arrival ${id}`, body: '', data: { kind: 'league_safe' } });
    });
    expect(arrived().map((n) => n.textContent?.match(/Arrival \w/)?.[0])).toEqual(['Arrival b', 'Arrival c', 'Arrival d']);
    act(() => vi.advanceTimersByTime(ARRIVAL_MS - 1));
    expect(arrived()).toHaveLength(3);
    act(() => vi.advanceTimersByTime(1 + duration.base));
    expect(arrived()).toHaveLength(0);
  });

  it('goes when flicked down, and springs back from a nudge', () => {
    vi.useFakeTimers();
    renderWithProviders(<NoticeToasts />);
    act(() => announceArrival({ id: 'p6', title: 'You moved up', body: '', data: PROMOTED }));
    // The finger takes the card once it has moved down a little, and the pull is measured from there, a frame at a time.
    const swipe = (...ys: number[]): void => {
      const card = screen.getByTestId('arrival-toast');
      const at = (y: number) => [{ identifier: 1, clientX: 60, clientY: y, pageX: 60, pageY: y }];
      fireEvent.touchStart(card, { touches: at(80), changedTouches: at(80) });
      for (const y of ys) {
        act(() => vi.advanceTimersByTime(16));
        fireEvent.touchMove(card, { touches: at(y), changedTouches: at(y) });
      }
      fireEvent.touchEnd(card, { touches: [], changedTouches: at(ys.at(-1)!) });
      act(() => vi.advanceTimersByTime(duration.base));
    };
    swipe(90, 95);
    expect(arrived()).toHaveLength(1);
    swipe(90, 120, 150);
    expect(arrived()).toHaveLength(0);
  });

  it('stays while a finger rests on it', () => {
    vi.useFakeTimers();
    renderWithProviders(<NoticeToasts />);
    act(() => announceArrival({ id: 'p5', title: 'You moved up', body: '', data: PROMOTED }));
    const finger = [{ identifier: 1, clientX: 40, clientY: 40 }];
    fireEvent.touchStart(screen.getByTestId('arrival-toast'), { touches: finger, changedTouches: finger });
    act(() => vi.advanceTimersByTime(ARRIVAL_MS + duration.base));
    expect(arrived()).toHaveLength(1);
    fireEvent.touchEnd(screen.getByTestId('arrival-toast'), { touches: [], changedTouches: finger });
    act(() => vi.advanceTimersByTime(ARRIVAL_MS + duration.base));
    expect(arrived()).toHaveLength(0);
  });

  it('taps the hand lightly as one comes, once in a burst, and never with Vibration off', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    resetVibrationPref();
    const felt: HapticEvent[] = [];
    const restore = setHapticDriver(() => undefined);
    const stop = onHaptic((e) => felt.push(e));
    try {
      renderWithProviders(<NoticeToasts />);
      act(() => {
        announceArrival({ id: 'h1', title: 'You moved up', body: '', data: PROMOTED });
        showNotice('Not saved.');
      });
      vi.setSystemTime(100_000 + BANNER_FELT_MS - 1);
      act(() => announceArrival({ id: 'h2', title: 'You stayed', body: '', data: { kind: 'league_safe' } }));
      expect(felt).toEqual(['tap']);
      vi.setSystemTime(100_000 + BANNER_FELT_MS);
      act(() => announceArrival({ id: 'h3', title: 'You stayed again', body: '', data: { kind: 'league_safe' } }));
      expect(felt).toEqual(['tap', 'tap']);
      await setVibration(false, memoryStore());
      vi.setSystemTime(100_000 + 3 * BANNER_FELT_MS);
      act(() => announceArrival({ id: 'h4', title: 'Quietly', body: '', data: { kind: 'league_safe' } }));
      expect(felt).toEqual(['tap', 'tap']);
    } finally {
      stop();
      restore();
      resetVibrationPref();
    }
  });

  it('leaves to their own moments an invite, a gift and a badge', () => {
    expect(toastsInApp({ kind: 'play_invite' })).toBe(false);
    expect(toastsInApp({ kind: 'gift' })).toBe(false);
    expect(toastsInApp({ kind: 'badge' })).toBe(false);
    expect(toastsInApp({ kind: 'league_promotion' })).toBe(true);
    expect(toastsInApp({ kind: 'letter' })).toBe(true);
    expect(toastsInApp({})).toBe(true);
  });
});
