// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../theme/Fire', () => import('../theme/testing/fireProbe'));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { refocus } from '../play/testing/navigation';
import { TodayCard } from '../home/TodayCard';
import { TODAY_PATH, fourDayView } from './testing/today';

/* The streak’s column on Home’s Today card: the days in a row under the fire, a coin while today’s Zêr waits, opening the whole view. */

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

describe('the streak’s column', () => {
  it('shows the days in a row and says today’s Zêr, in one tap that opens the daily view', async () => {
    testAuth.client = fakeClient({ [TODAY_PATH]: ok(fourDayView()) });
    renderWithProviders(<TodayCard />);
    const stat = await screen.findByRole('button', { name: '4 days. +20 Zêr to claim today' });
    expect(within(stat).getByText('4')).toBeTruthy();
    expect(within(stat).getByText('day streak')).toBeTruthy();
    // Zêr to claim: a coin on the fire's corner.
    expect(screen.getByTestId('today-stat-streak-mark')).toBeTruthy();
    fireEvent.click(stat);
    expect(await screen.findByLabelText('4 day streak')).toBeTruthy();
  });

  it('says when today’s Zêr waits for a lesson, and when it is taken', async () => {
    testAuth.client = fakeClient({ [TODAY_PATH]: ok(fourDayView({ daily: { canClaim: false, learnedToday: false, claimableDay: 3, reward: 20, cycleDay: 2 } })) });
    renderWithProviders(<TodayCard />);
    expect(await screen.findByRole('button', { name: '4 days. +20 Zêr after today’s lesson' })).toBeTruthy();
    // Nothing to claim yet, so no coin.
    expect(screen.queryByTestId('today-stat-streak-mark')).toBeNull();
    cleanup();
    testAuth.client = fakeClient({
      [TODAY_PATH]: ok(fourDayView({ daily: { canClaim: false, learnedToday: true, alreadyClaimedToday: true, claimableDay: 3, reward: 20, cycleDay: 3 } })),
    });
    renderWithProviders(<TodayCard />);
    expect(await screen.findByRole('button', { name: '4 days. Today’s Zêr is claimed' })).toBeTruthy();
  });

  it('asks again each time Home comes back', async () => {
    const client = fakeClient({ [TODAY_PATH]: ok(fourDayView()) });
    testAuth.client = client;
    renderWithProviders(<TodayCard />);
    await screen.findByTestId('today-stat-streak');
    const asked = () => client.calls.filter((c) => c.path === '/me/today?weekStart=1').length;
    const before = asked();
    act(() => refocus());
    await waitFor(() => expect(asked()).toBe(before + 1));
  });

  it('keeps its place in the card when the view cannot be had, and asks again at a tap', async () => {
    let calls = 0;
    testAuth.client = fakeClient({ [TODAY_PATH]: () => (calls++ === 0 ? fail({ code: 'NOT_FOUND', status: 404, message: 'not found' }) : ok(fourDayView())) });
    renderWithProviders(<TodayCard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Streak. Couldn’t load this. Try again' }));
    expect(await screen.findByRole('button', { name: '4 days. +20 Zêr to claim today' })).toBeTruthy();
  });
});
