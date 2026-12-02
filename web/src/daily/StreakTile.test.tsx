import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('../components/Fire', () => import('../test/fireProbe'));
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fourDayView } from '../test/today';
import { jsonResponse, renderApp } from '../test/utils';
import { StreakTile } from './StreakTile';
import type { TodayView } from './today';

/* The streak’s tile on Home: the days in a row under the fire, a coin while today’s Zêr waits, opening the whole view. */

const signIn = (): void => localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));

function api(view: TodayView | null): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const { pathname } = new URL(url, 'http://api.test');
      if (pathname.endsWith('/me/today')) return view ? jsonResponse(200, view) : jsonResponse(500, { code: 'INTERNAL', message: 'down' });
      if (pathname === '/me') return jsonResponse(200, { user: { id: 'me', username: 'me', emailVerified: true } });
      return jsonResponse(200, {});
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe('the streak tile', () => {
  it('shows the days in a row and says today’s Zêr, in one press that opens the daily view', async () => {
    signIn();
    api(fourDayView());
    renderApp(<StreakTile />);
    const tile = await screen.findByRole('button', { name: '4-day streak. +20 Zêr to claim today' });
    expect(tile).toHaveAttribute('aria-haspopup', 'dialog');
    expect(tile.querySelector('.home-tile-number')).toHaveTextContent('4');
    expect(tile.querySelector('.home-tile-label')).toHaveTextContent('day streak');
    // Zêr to claim is a reward waiting: a coin on the fire and a gold rim.
    expect(tile.querySelector('.home-tile-mark.is-coin')).not.toBeNull();
    expect(tile).toHaveClass('is-reward');
    await userEvent.click(tile);
    const sheet = screen.getByRole('dialog', { name: 'Streak' });
    expect(within(sheet).getByRole('heading', { name: '4-day streak' })).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Claim' })).toBeInTheDocument();
  });

  it('uses the one-day form for a single day', async () => {
    signIn();
    api(fourDayView({ streak: { current: 1 } }));
    renderApp(<StreakTile />);
    const tile = await screen.findByRole('button', { name: /^1-day streak/ });
    expect(tile.querySelector('.home-tile-number')).toHaveTextContent('1');
  });

  it('has no coin while today’s Zêr waits for a lesson or is taken', async () => {
    signIn();
    api(fourDayView({ daily: { canClaim: false, learnedToday: false, claimableDay: 3, reward: 20, cycleDay: 2 } }));
    renderApp(<StreakTile />);
    const tile = await screen.findByRole('button', { name: '4-day streak. +20 Zêr after today’s lesson' });
    expect(tile.querySelector('.home-tile-mark')).toBeNull();
    expect(tile).not.toHaveClass('is-reward');
  });

  it('keeps its place when the view cannot be had, and reads it again on a press', async () => {
    signIn();
    api(null);
    renderApp(<StreakTile />);
    const tile = await screen.findByRole('button', { name: 'Streak. Couldn’t load. Try again' });
    expect(tile).toHaveClass('is-failed');
    api(fourDayView());
    await userEvent.click(tile);
    expect(await screen.findByRole('button', { name: '4-day streak. +20 Zêr to claim today' })).toBeInTheDocument();
  });
});
