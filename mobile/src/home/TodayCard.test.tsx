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
import { TODAY_PATH, fourDayView, todayView } from '../daily/testing/today';
import type { TodayView } from '../daily/today';
import { movement } from '../leagues/LeagueStat';
import { PALETTES } from '../theme/palette';
import { TodayCard } from './TodayCard';

/* Home's "Today" card: the greeting, the three columns, the league's column, the one next step, and the one small moment a visit plays. */

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  testAuth.user.guest = undefined;
  navigation.navigate.mockReset();
});

const quests = ({ claimable = false, done = 1 }: { claimable?: boolean; done?: number } = {}): QuestDay => ({
  date: '2026-11-18',
  monthDone: 2,
  waiting: [],
  quests: [
    { id: 'q1', kind: 'streak', target: 1, progress: done >= 1 ? 1 : 0, chest: 'common', claimable, claimed: done >= 1 && !claimable },
    { id: 'q2', kind: 'lessons', target: 3, progress: done >= 2 ? 3 : 1, chest: 'rare', claimable: false, claimed: done >= 2 },
    { id: 'q3', kind: 'perfect', target: 1, progress: done >= 3 ? 1 : 0, chest: 'epic', claimable: false, claimed: done >= 3 },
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

/** Today learned, with its Zêr already taken: nothing waits in the daily view. */
const learned = (): TodayView =>
  fourDayView({ daily: { canClaim: false, learnedToday: true, alreadyClaimedToday: true, claimableDay: 3, reward: 20, cycleDay: 3 } });

function open({ today = learned(), day = quests(), week = league() }: { today?: TodayView; day?: QuestDay; week?: LeagueView } = {}) {
  const client = fakeClient({ [TODAY_PATH]: ok(today), 'GET /me/quests': ok(day), 'GET /me/league': ok(week) });
  testAuth.client = client;
  renderWithProviders(<TodayCard />);
  return client;
}

const next = async (): Promise<HTMLElement> => screen.findByTestId('today-next');

describe('the Today card on Home', () => {
  it('greets by the reader’s own hour', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 18, 8, 30));
    open();
    expect(await screen.findByRole('heading', { name: 'Good morning' })).toBeTruthy();
    cleanup();
    vi.setSystemTime(new Date(2026, 10, 18, 14, 0));
    open();
    expect(await screen.findByRole('heading', { name: 'Good afternoon' })).toBeTruthy();
  });

  it('is the night’s own card at night in either scheme, with the screen’s own by day', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
    const surface = async (hours: number): Promise<string> => {
      vi.setSystemTime(new Date(2026, 10, 18, hours, 0));
      open();
      const card = await screen.findByTestId('today-card');
      // The stored scheme is read a moment after the first frame.
      await act(async () => {
        await Promise.resolve();
      });
      const colour = getComputedStyle(card).backgroundColor;
      cleanup();
      return colour;
    };
    localStorage.setItem('kurda_theme_pref_v1', 'light');
    try {
      expect(await surface(14)).toBe(rgb(PALETTES.light.surface));
      expect(await surface(19)).toBe(rgb(PALETTES.light.surface));
      expect(await surface(23)).toBe(rgb(PALETTES.dark.surface));
    } finally {
      localStorage.removeItem('kurda_theme_pref_v1');
    }
    expect(await surface(23)).toBe(rgb(PALETTES.dark.surface));
  });

  it('greets by the name on the learner’s road once there is one', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 18, 8, 30));
    const before = testAuth.user;
    testAuth.user = { ...before, road: { name: 'Rojîn', title: null, for: 'family', level: 'some', sealedAt: '2026-11-18T07:00:00Z' } };
    try {
      open();
      expect(await screen.findByRole('heading', { name: 'Good morning, Rojîn' })).toBeTruthy();
    } finally {
      testAuth.user = before;
    }
  });

  it('lays the streak, the quests and the league out as three columns in reading order, each opening what its card did', async () => {
    open();
    const kani = await screen.findByRole('button', { name: 'Kanî League · #2. 20 / 150 XP' });
    const card = screen.getByTestId('today-card');
    const order = [...card.querySelectorAll('[data-testid]')].map((t) => t.getAttribute('data-testid')).filter((id) => /^today-stat-[a-z]+$/.test(id ?? ''));
    expect(order).toEqual(['today-stat-streak', 'today-stat-quests', 'today-stat-league']);
    expect(within(kani).getByText('#2')).toBeTruthy();
    expect(within(kani).getByText('Kanî')).toBeTruthy();
    fireEvent.click(kani);
    expect(navigation.navigate).toHaveBeenCalledWith('Rankings', { board: 'xp', span: 'week' });
    fireEvent.click(screen.getByRole('button', { name: /^Daily quests/ }));
    expect(navigation.navigate).toHaveBeenCalledWith('Quests');
  });

  it('is not there for a guest, who has no streak, quests or league', async () => {
    testAuth.user.guest = true;
    const client = open();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('today-card')).toBeNull();
    expect(client.calls).toHaveLength(0);
  });

  describe('its league column', () => {
    it('marks a safe week, and shows the week’s XP on its ring out of the leagues', async () => {
      open({ week: league({ weeklyXp: 180, goalMet: true, safe: true }) });
      expect(await screen.findByRole('button', { name: 'Kanî League · #2. Safe this week' })).toBeTruthy();
      expect(screen.getByTestId('league-stat-safe')).toBeTruthy();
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
      expect(screen.getByTestId('league-stat-up')).toBeTruthy();
      await waitFor(() => expect(JSON.parse(localStorage.getItem('home.seen.me')!)).toMatchObject({ rank: 2 }));
      act(() => refocus());
      await waitFor(() => expect(screen.queryByTestId('league-stat-up')).toBeNull());
    });

    it('compares places only within one week, and only for someone placed in a group', () => {
      expect(movement({ week: '2026-11-16', rank: 3 }, league())).toBe('up');
      expect(movement({ week: '2026-11-16', rank: 1 }, league())).toBe('down');
      expect(movement({ week: '2026-11-09', rank: 3 }, league())).toBeNull();
      expect(movement({ week: '2026-11-16', rank: 3 }, league({ joined: false }))).toBeNull();
    });
  });

  describe('its one next step', () => {
    it('sends a waiting chest to the quests, where chests are opened, before the day’s Zêr', async () => {
      open({ today: fourDayView(), day: quests({ claimable: true }) });
      const step = await next();
      expect(within(step).getByText('A chest is ready to open')).toBeTruthy();
      expect(within(step).getAllByRole('button')).toHaveLength(1);
      fireEvent.click(within(step).getByRole('button', { name: 'Open chest' }));
      expect(navigation.navigate).toHaveBeenCalledWith('Quests');
    });

    it('offers today’s Zêr next, in the daily view', async () => {
      open({ today: fourDayView() });
      const step = await next();
      expect(within(step).getByText('Today’s Zêr is ready to claim')).toBeTruthy();
      fireEvent.click(within(step).getByRole('button', { name: 'Claim' }));
      expect(await screen.findByLabelText('4 day streak')).toBeTruthy();
    });

    it('asks for the day’s lesson to keep a streak, and Continue opens the next lesson', async () => {
      open({ today: todayView({ streak: { current: 3 }, daily: { member: false } }) });
      const step = await next();
      expect(within(step).getByText('Finish a lesson to keep your streak')).toBeTruthy();
      fireEvent.click(within(step).getByRole('button', { name: 'Continue' }));
      expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
    });

    it('counts the quests still open once the day’s lesson is done', async () => {
      open();
      expect(within(await next()).getByText('2 quests left for today')).toBeTruthy();
    });

    it('says the day is done, with nothing to press, when nothing is left', async () => {
      open({ day: quests({ done: 3 }) });
      const step = await next();
      expect(within(step).getByText('All done for today')).toBeTruthy();
      expect(within(step).queryByRole('button')).toBeNull();
    });
  });

  describe('its moments', () => {
    it('plays one a visit, a waiting chest first, and the fire’s new day on a later one', async () => {
      patchReactNativeWeb({ reduceMotion: false });
      try {
        localStorage.setItem('home.seen.me', JSON.stringify({ day: '2026-11-17' }));
        open({ day: quests({ claimable: true }) });
        expect(await screen.findByTestId('quests-stat-glow-swelling')).toBeTruthy();
        expect(screen.queryByTestId('streak-stat-flicker')).toBeNull();
        await waitFor(() => expect(JSON.parse(localStorage.getItem('home.seen.me')!)).toMatchObject({ chests: ['q1'], day: '2026-11-17' }));
        // Back on Home: the chest has glowed, so the new day's fire has the visit.
        act(() => refocus());
        expect(await screen.findByTestId('streak-stat-flicker')).toBeTruthy();
        expect(screen.queryByTestId('quests-stat-glow-swelling')).toBeNull();
        await waitFor(() => expect(JSON.parse(localStorage.getItem('home.seen.me')!)).toMatchObject({ day: '2026-11-18' }));
      } finally {
        patchReactNativeWeb({ reduceMotion: true });
      }
    });

    it('plays nothing under Reduce Motion', async () => {
      localStorage.setItem('home.seen.me', JSON.stringify({ day: '2026-11-17' }));
      open({ day: quests({ claimable: true }) });
      await screen.findByRole('button', { name: /^Kanî League/ });
      await new Promise((r) => setTimeout(r, 50));
      expect(screen.queryByTestId('quests-stat-glow-swelling')).toBeNull();
      expect(screen.queryByTestId('streak-stat-flicker')).toBeNull();
      // A waiting chest still glows: that is how it looks, not a motion.
      expect(screen.getByTestId('quests-stat-glow')).toBeTruthy();
    });
  });
});
