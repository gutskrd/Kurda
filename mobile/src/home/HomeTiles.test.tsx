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
import type { LeagueView, QuestDay } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation, refocus } from '../play/testing/navigation';
import { TODAY_PATH, fourDayView } from '../daily/testing/today';
import { movement } from '../leagues/LeagueTile';
import { HomeTiles } from './HomeTiles';

/* Home's three tiles in one row, the league's tile, and the one small moment a visit plays among them. */

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  localStorage.clear();
  testAuth.user.guest = undefined;
  navigation.navigate.mockReset();
});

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

const league = (over: Partial<LeagueView> = {}): LeagueView => ({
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
  rank: 2,
  groupSize: 3,
  promoteCount: 1,
  demoteCount: 0,
  standings: [],
  lastWeek: null,
  recentWeeks: [],
  ...over,
});

function open({ chest = false, week = league() }: { chest?: boolean; week?: LeagueView } = {}) {
  const client = fakeClient({ [TODAY_PATH]: ok(fourDayView()), 'GET /me/quests': ok(quests(chest)), 'GET /me/league': ok(week) });
  testAuth.client = client;
  renderWithProviders(<HomeTiles />);
  return client;
}

describe('the tiles on Home', () => {
  it('lays the streak, the quests and the league out in one row, in reading order, each opening what its card did', async () => {
    open();
    const league = await screen.findByRole('button', { name: 'Kanî League · #2. 20 / 150 XP' });
    const row = screen.getByTestId('home-tiles');
    const order = [...row.querySelectorAll('[data-testid]')].map((t) => t.getAttribute('data-testid')).filter((id) => /^home-tile-[a-z]+$/.test(id ?? ''));
    expect(order).toEqual([
      'home-tile-streak',
      'home-tile-quests',
      'home-tile-league',
    ]);
    expect(within(league).getByText('#2')).toBeTruthy();
    expect(within(league).getByText('Kanî')).toBeTruthy();
    fireEvent.click(league);
    expect(navigation.navigate).toHaveBeenCalledWith('Rankings', { board: 'xp', span: 'week' });
  });

  it('is not there for a guest, who has no streak, quests or league', async () => {
    testAuth.user.guest = true;
    const client = open();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('home-tiles')).toBeNull();
    expect(client.calls).toHaveLength(0);
  });

  it('marks a safe week, and shows the week’s XP on its ring out of the leagues', async () => {
    open({ week: league({ weeklyXp: 180, goalMet: true, safe: true }) });
    expect(await screen.findByRole('button', { name: 'Kanî League · #2. Safe this week ✓' })).toBeTruthy();
    expect(screen.getByTestId('league-tile-safe')).toBeTruthy();
    cleanup();
    open({ week: league({ mode: 'personal', optedOut: true, joined: false, tier: null, weeklyXp: 60 }) });
    const personal = await screen.findByRole('button', { name: 'Your week. 60 / 150 XP' });
    expect(within(personal).getByText('60')).toBeTruthy();
    expect(within(personal).getByText('XP')).toBeTruthy();
  });

  it('shows an arrow when the place moved since the last visit in the same week, and not on the next', async () => {
    localStorage.setItem('home.seen.me', JSON.stringify({ week: '2026-11-16', rank: 3 }));
    open();
    expect(await screen.findByRole('button', { name: 'Kanî League · #2. 20 / 150 XP. Up since your last visit' })).toBeTruthy();
    expect(screen.getByTestId('league-tile-up')).toBeTruthy();
    await waitFor(() => expect(JSON.parse(localStorage.getItem('home.seen.me')!)).toMatchObject({ rank: 2 }));
    act(() => refocus());
    await waitFor(() => expect(screen.queryByTestId('league-tile-up')).toBeNull());
  });

  it('compares places only within one week, and only for someone placed in a group', () => {
    expect(movement({ week: '2026-11-16', rank: 3 }, league())).toBe('up');
    expect(movement({ week: '2026-11-16', rank: 1 }, league())).toBe('down');
    expect(movement({ week: '2026-11-09', rank: 3 }, league())).toBeNull();
    expect(movement({ week: '2026-11-16', rank: 3 }, league({ joined: false }))).toBeNull();
  });

  it('plays one moment a visit, a waiting chest first, and the fire’s new day on a later one', async () => {
    patchReactNativeWeb({ reduceMotion: false });
    try {
      localStorage.setItem('home.seen.me', JSON.stringify({ day: '2026-11-17' }));
      open({ chest: true });
      expect(await screen.findByTestId('quests-tile-glow-swelling')).toBeTruthy();
      expect(screen.queryByTestId('streak-tile-flicker')).toBeNull();
      await waitFor(() => expect(JSON.parse(localStorage.getItem('home.seen.me')!)).toMatchObject({ chests: ['q1'], day: '2026-11-17' }));
      // Back on Home: the chest has glowed, so the new day's fire has the visit.
      act(() => refocus());
      expect(await screen.findByTestId('streak-tile-flicker')).toBeTruthy();
      expect(screen.queryByTestId('quests-tile-glow-swelling')).toBeNull();
      await waitFor(() => expect(JSON.parse(localStorage.getItem('home.seen.me')!)).toMatchObject({ day: '2026-11-18' }));
    } finally {
      patchReactNativeWeb({ reduceMotion: true });
    }
  });

  it('plays nothing under Reduce Motion', async () => {
    localStorage.setItem('home.seen.me', JSON.stringify({ day: '2026-11-17' }));
    open({ chest: true });
    await screen.findByRole('button', { name: /^Kanî League/ });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId('quests-tile-glow-swelling')).toBeNull();
    expect(screen.queryByTestId('streak-tile-flicker')).toBeNull();
    // A waiting chest still glows: that is how it looks, not a motion.
    expect(screen.getByTestId('quests-tile-glow')).toBeTruthy();
  });
});
