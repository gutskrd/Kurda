import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('../components/Fire', () => import('../test/fireProbe'));
import { screen, waitFor } from '@testing-library/react';
import type { LeagueView, QuestDay } from '@kurda/shared';
import { fourDayView } from '../test/today';
import { jsonResponse, renderApp } from '../test/utils';
import { HomeTiles } from './HomeTiles';
import { readSeen } from './moments';

/* Home's three tiles in one row, and the one small moment a visit plays among them. */

const quests = (claimable: boolean): QuestDay => ({
  date: '2026-11-18',
  monthDone: 2,
  waiting: [],
  quests: [
    { id: 'q1', kind: 'streak', target: 1, progress: 1, chest: 'common', claimable, claimed: !claimable },
    { id: 'q2', kind: 'lessons', target: 3, progress: 1, chest: 'rare', claimable: false, claimed: false },
    { id: 'q3', kind: 'perfect', target: 1, progress: 0, chest: 'epic', claimable: false, claimed: false },
  ],
});

const league = (rank: number): LeagueView => ({
  mode: 'league',
  optedOut: false,
  joined: true,
  tier: 'kani',
  weekKey: '2026-11-16',
  endsAt: '2026-11-23T00:00:00.000Z',
  weeklyXp: 20,
  goalXp: 150,
  goalMet: false,
  safe: false,
  rank,
  groupSize: 3,
  promoteCount: 1,
  demoteCount: 0,
  standings: [],
  lastWeek: null,
  recentWeeks: [],
});

function serve({ chest = false, rank = 2 }: { chest?: boolean; rank?: number } = {}): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const { pathname } = new URL(url, 'http://api.test');
      if (pathname === '/me') return jsonResponse(200, { user: { id: 'me', username: 'me', emailVerified: true } });
      if (pathname === '/me/today') return jsonResponse(200, fourDayView());
      if (pathname === '/me/quests') return jsonResponse(200, quests(chest));
      if (pathname === '/me/league') return jsonResponse(200, league(rank));
      return jsonResponse(200, {});
    }),
  );
}

const signIn = (): void => localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
const tiles = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.home-tile:not(.is-loading)')];
const playing = (): string[] => tiles().filter((t) => t.classList.contains('is-moment')).map((t) => t.className.match(/is-(streak|quests|league)/)![1]!);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe('the tiles on Home', () => {
  it('lays the streak, the quests and the league out in one row, in reading order', async () => {
    signIn();
    serve();
    renderApp(<HomeTiles />);
    await waitFor(() => expect(tiles()).toHaveLength(3));
    expect(tiles().map((t) => t.querySelector('.home-tile-number')?.textContent)).toEqual(['4', '1/3', '#2']);
    expect(tiles().map((t) => t.querySelector('.home-tile-label')?.textContent)).toEqual(['day streak', 'quests', 'Kanî']);
    expect(screen.getByRole('link', { name: /^Kanî League/ })).toHaveAttribute('href', '/app/rankings');
  });

  it('shows nothing to a visitor and asks the server nothing', async () => {
    serve();
    const { container } = renderApp(<HomeTiles />);
    await new Promise((r) => setTimeout(r, 50));
    expect(container.querySelector('.home-tiles')).toBeNull();
    expect(vi.mocked(fetch).mock.calls.some(([url]) => /\/me\/(today|quests|league)/.test(String(url)))).toBe(false);
  });

  it('plays one moment a visit, a waiting chest first, and keeps the others for a later visit', async () => {
    signIn();
    // A new day for the fire, a chest ready and a place that moved: all three have news.
    localStorage.setItem('hevalo_home_seen_me', JSON.stringify({ day: '2026-11-17', week: '2026-11-16', rank: 3 }));
    serve({ chest: true, rank: 2 });
    const first = renderApp(<HomeTiles />);
    await waitFor(() => expect(playing()).toEqual(['quests']));
    // The move still shows as a mark; only its rising in waits.
    expect(screen.getByRole('link', { name: 'Kanî League. Place 2 of 3 · 20/150 XP. Up since your last visit' }).querySelector('.home-tile-mark.is-up')).not.toBeNull();
    expect(readSeen('me')).toMatchObject({ chests: ['q1'], day: '2026-11-17', rank: 2 });
    first.unmount();

    // The next visit: the chest has glowed and the place is as it was, so the fire's new day is the news left.
    renderApp(<HomeTiles />);
    await waitFor(() => expect(playing()).toEqual(['streak']));
    expect(readSeen('me').day).toBe('2026-11-18');
    expect(document.querySelector('.home-tile-mark.is-up')).toBeNull();
  });

  it('plays nothing under reduced motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} }));
    signIn();
    serve({ chest: true });
    renderApp(<HomeTiles />);
    await waitFor(() => expect(tiles()).toHaveLength(3));
    await new Promise((r) => setTimeout(r, 50));
    expect(playing()).toEqual([]);
    // The chest's glow is how it looks while it waits, not a motion, so it stays.
    expect(document.querySelector('.home-tile.is-quests .home-tile-glow')).not.toBeNull();
  });
});
