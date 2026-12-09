import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('../components/Fire', () => import('../test/fireProbe'));
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TodayCard } from '../home/TodayCard';
import { fourDayView } from '../test/today';
import { jsonResponse, renderApp } from '../test/utils';
import type { TodayView } from './today';

/* The streak’s column on Home’s Today card: the days in a row under the fire, a coin while today’s Zêr waits, opening the whole view. */

const signIn = (): void => localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));

function api(view: () => TodayView | null): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const { pathname } = new URL(url, 'http://api.test');
      if (pathname.endsWith('/me/today')) {
        const answer = view();
        return answer ? jsonResponse(200, answer) : jsonResponse(500, { code: 'INTERNAL', message: 'down' });
      }
      if (pathname === '/me') return jsonResponse(200, { user: { id: 'me', username: 'me', emailVerified: true } });
      return jsonResponse(200, {});
    }),
  );
}

const column = (): HTMLElement => document.querySelector<HTMLElement>('.today-stat.is-streak:not(.is-loading)')!;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe('the streak’s column', () => {
  it('shows the days in a row and says today’s Zêr, in one press that opens the daily view', async () => {
    signIn();
    api(() => fourDayView());
    renderApp(<TodayCard />);
    const stat = await screen.findByRole('button', { name: '4-day streak. +20 Zêr to claim today' });
    expect(stat).toHaveAttribute('aria-haspopup', 'dialog');
    expect(stat.querySelector('.today-stat-number')).toHaveTextContent('4');
    expect(stat.querySelector('.today-stat-label')).toHaveTextContent('day streak');
    // Zêr to claim is a reward waiting: a coin on the fire.
    expect(stat.querySelector('.today-stat-mark.is-coin')).not.toBeNull();
    await userEvent.click(stat);
    const sheet = screen.getByRole('dialog', { name: 'Streak' });
    expect(within(sheet).getByRole('heading', { name: '4-day streak' })).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Claim' })).toBeInTheDocument();
  });

  it('uses the one-day form for a single day', async () => {
    signIn();
    api(() => fourDayView({ streak: { current: 1 } }));
    renderApp(<TodayCard />);
    const stat = await screen.findByRole('button', { name: /^1-day streak/ });
    expect(stat.querySelector('.today-stat-number')).toHaveTextContent('1');
  });

  it('has no coin while today’s Zêr waits for a lesson', async () => {
    signIn();
    api(() => fourDayView({ daily: { canClaim: false, learnedToday: false, claimableDay: 3, reward: 20, cycleDay: 2 } }));
    renderApp(<TodayCard />);
    const stat = await screen.findByRole('button', { name: '4-day streak. +20 Zêr after today’s lesson' });
    expect(stat.querySelector('.today-stat-mark')).toBeNull();
  });

  it('keeps its place when the view cannot be had, and reads it again on a press', async () => {
    signIn();
    let answer: TodayView | null = null;
    api(() => answer);
    renderApp(<TodayCard />);
    const stat = await screen.findByRole('button', { name: 'Streak. Couldn’t load this. Try again' });
    expect(column()).toHaveClass('is-failed');
    answer = fourDayView();
    await userEvent.click(stat);
    expect(await screen.findByRole('button', { name: '4-day streak. +20 Zêr to claim today' })).toBeInTheDocument();
  });
});
