import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LeagueView } from '@kurda/shared';
import { renderApp, jsonResponse } from '../test/utils';
import { LeagueStat, movement } from './LeagueStat';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const view = (over: Partial<LeagueView> = {}): LeagueView => ({
  mode: 'league',
  optedOut: false,
  joined: true,
  tier: 'cem',
  weekKey: '2026-10-12',
  endsAt: '2026-10-19T00:00:00.000Z',
  weeklyXp: 120,
  goalXp: 150,
  goalMet: false,
  safe: false,
  rank: 4,
  groupSize: 18,
  promoteCount: 4,
  demoteCount: 2,
  standings: [],
  lastWeek: null,
  recentWeeks: [],
  ...over,
});

function signIn(body: unknown, status = 200): void {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.includes('/me/league') ? jsonResponse(status, body) : jsonResponse(200, { user: { id: 'me', username: 'rojda', emailVerified: true } }),
    ),
  );
}

const number = (tile: HTMLElement): string | null | undefined => tile.querySelector('.today-stat-number')?.textContent;
const label = (tile: HTMLElement): string | null | undefined => tile.querySelector('.today-stat-label')?.textContent;

describe('the league’s column', () => {
  it('shows the place over the league’s name, says the week in full, and goes to the rankings', async () => {
    signIn(view());
    renderApp(<LeagueStat />);
    const tile = await screen.findByRole('link', { name: 'Çem League. Place 4 of 18 · 120/150 XP' });
    expect(tile).toHaveAttribute('href', '/app/rankings');
    expect(number(tile)).toBe('#4');
    expect(label(tile)).toBe('Çem');
    expect(tile.querySelector('.art-league.is-cem')).not.toBeNull();
    expect(tile.querySelector('.today-stat-mark')).toBeNull();
  });

  it('marks the emblem once the week is safe', async () => {
    signIn(view({ weeklyXp: 180, goalMet: true, safe: true }));
    renderApp(<LeagueStat />);
    const tile = await screen.findByRole('link', { name: 'Çem League. Safe this week' });
    expect(tile.querySelector('.today-stat-mark.is-safe')).not.toBeNull();
  });

  it('shows an arrow when the place moved since the last visit in the same week, and remembers the new place', async () => {
    localStorage.setItem('hevalo_home_seen_me', JSON.stringify({ week: '2026-10-12', rank: 2 }));
    signIn(view());
    renderApp(<LeagueStat />);
    const tile = await screen.findByRole('link', { name: 'Çem League. Place 4 of 18 · 120/150 XP. Down since your last visit' });
    expect(tile.querySelector('.today-stat-mark.is-down')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem('hevalo_home_seen_me')!)).toMatchObject({ week: '2026-10-12', rank: 4 });
  });

  it('compares places only within one week, and only for someone placed in a group', () => {
    expect(movement({ week: '2026-10-12', rank: 6 }, view())).toBe('up');
    expect(movement({ week: '2026-10-12', rank: 3 }, view())).toBe('down');
    expect(movement({ week: '2026-10-12', rank: 4 }, view())).toBeNull();
    expect(movement({ week: '2026-10-05', rank: 9 }, view())).toBeNull();
    expect(movement({}, view())).toBeNull();
    expect(movement({ week: '2026-10-12', rank: 6 }, view({ joined: false }))).toBeNull();
  });

  it('has no place yet for someone not in a group this week', async () => {
    signIn(view({ joined: false, weeklyXp: 0 }));
    renderApp(<LeagueStat />);
    const tile = await screen.findByRole('link', { name: 'Çem League. Learn something this week to join your group.' });
    expect(number(tile)).toBe('–');
    expect(label(tile)).toBe('Çem');
  });

  it('is the week’s XP on its goal ring in personal mode, with no league named', async () => {
    signIn(view({ mode: 'personal', optedOut: true, joined: false, tier: null, weeklyXp: 60 }));
    renderApp(<LeagueStat />);
    const tile = await screen.findByRole('link', { name: 'Your week. 60 of 150 XP this week' });
    expect(number(tile)).toBe('60');
    expect(label(tile)).toBe('XP');
    expect(screen.queryByText(/League/)).not.toBeInTheDocument();
  });

  it('keeps its place when the league cannot be read, and asks again on a press', async () => {
    signIn({ code: 'INTERNAL', message: 'down' }, 500);
    renderApp(<LeagueStat />);
    const retry = await screen.findByRole('button', { name: 'Weekly league. Couldn’t load this. Try again' });
    signIn(view());
    await userEvent.click(retry);
    expect(await screen.findByRole('link', { name: /^Çem League/ })).toBeInTheDocument();
  });
});
