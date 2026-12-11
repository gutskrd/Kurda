// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { DailyZer } from './DailyZer';

/** A claim that does not go through, and the gems a member claims beside the Zêr. */

patchReactNativeWeb();
afterEach(cleanup);

const daily = { canClaim: true, claimableDay: 1, reward: 5, schedule: [5, 10, 10, 15, 15, 20, 50], alreadyClaimedToday: false, cycleDay: 0, learnedToday: true, member: false };

describe('claiming the day', () => {
  it('says the claim did not reach Hevalo and keeps the button, so the day can still be claimed', async () => {
    testAuth.client = fakeClient({ 'POST /rewards/daily/claim': fail({ kind: 'network', status: undefined }) });
    const onClaimed = vi.fn();
    renderWithProviders(<DailyZer daily={daily} onClaimed={onClaimed} />);
    fireEvent.click(screen.getByTestId('daily-claim'));
    expect(await screen.findByText('Can’t reach Hevalo right now. Check your connection and try again.')).toBeTruthy();
    expect(screen.getByTestId('daily-claim')).toBeTruthy();
    expect(onClaimed).not.toHaveBeenCalled();
  });

  it('hands a refused claim back to the view, which asks again what is needed', async () => {
    testAuth.client = fakeClient({ 'POST /rewards/daily/claim': fail({ code: 'NOT_LEARNED_TODAY' }) });
    const onClaimed = vi.fn();
    renderWithProviders(<DailyZer daily={daily} onClaimed={onClaimed} />);
    fireEvent.click(screen.getByTestId('daily-claim'));
    await waitFor(() => expect(onClaimed).toHaveBeenCalledWith(daily));
    expect(screen.queryByTestId('daily-claim-failed')).toBeNull();
  });
});

describe('a member’s day', () => {
  it('pays the garden’s gems beside the Zêr, said together before and after the claim', async () => {
    const both = { ...daily, member: true, reward: 20, gewher: 15, gewherSchedule: [10, 10, 15, 15, 20, 20, 50] };
    const claim = { claimed: true, cycleDay: 1, reward: 20, balance: 120, gewher: 15, gewherBalance: 65, member: true };
    testAuth.client = fakeClient({ 'POST /rewards/daily/claim': ok(claim) });
    renderWithProviders(<DailyZer daily={both} onClaimed={() => undefined} />);
    expect(screen.getByRole('heading', { name: 'Daily Zêr' })).toBeTruthy();
    expect(screen.getByText('Day 1 reward: +20 Zêr and +15 gems')).toBeTruthy();
    fireEvent.click(screen.getByTestId('daily-claim'));
    expect(await screen.findByText('+20 Zêr and +15 gems claimed!')).toBeTruthy();
  });
});
