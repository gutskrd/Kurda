import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('../components/Fire', () => import('../test/fireProbe'));
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ART_LEAGUE_METAL, todaySceneSvg, type LeagueView, type QuestDay } from '@kurda/shared';
import { fourDayView, todayView } from '../test/today';
import { jsonResponse, renderApp } from '../test/utils';
import type { TodayView } from '../daily/today';
import { TodayCard } from './TodayCard';
import { readSeen } from './moments';

/* Home's "Today" card: the greeting, the three columns, the one next step, and the one small moment a visit plays. */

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

/** Today learned, with its Zêr already taken: nothing waits in the daily view. */
const learned = (): TodayView =>
  fourDayView({ daily: { canClaim: false, learnedToday: true, alreadyClaimedToday: true, claimableDay: 3, reward: 20, cycleDay: 3 } });

function serve({ today = learned(), day = quests(), rank = 2 }: { today?: TodayView; day?: QuestDay; rank?: number } = {}): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const { pathname } = new URL(url, 'http://api.test');
      if (pathname === '/me') return jsonResponse(200, { user: { id: 'me', username: 'me', emailVerified: true } });
      if (pathname === '/me/today') return jsonResponse(200, today);
      if (pathname === '/me/quests') return jsonResponse(200, day);
      if (pathname === '/me/league') return jsonResponse(200, league(rank));
      return jsonResponse(200, {});
    }),
  );
}

const signIn = (): void => localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
const stats = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.today-stat:not(.is-loading)')];
const playing = (): string[] => stats().filter((t) => t.classList.contains('is-moment')).map((t) => t.className.match(/is-(streak|quests|league)/)![1]!);
const card = (): HTMLElement => screen.getByRole('region', { name: /^Good/ });
const next = async (): Promise<HTMLElement> => {
  await waitFor(() => expect(document.querySelector('.today-next:not(.is-loading)')).not.toBeNull());
  return document.querySelector<HTMLElement>('.today-next')!;
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe('the Today card on Home', () => {
  it('greets by the reader’s own hour', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 18, 8, 30));
    signIn();
    serve();
    const first = renderApp(<TodayCard />);
    expect(await screen.findByRole('heading', { name: 'Good morning' })).toBeInTheDocument();
    first.unmount();
    vi.setSystemTime(new Date(2026, 10, 18, 19, 30));
    renderApp(<TodayCard />);
    expect(await screen.findByRole('region', { name: 'Good evening' })).toBeInTheDocument();
  });

  it('shows the streak, the quests and the league as three columns in reading order, each its own press', async () => {
    signIn();
    serve();
    renderApp(<TodayCard />);
    await waitFor(() => expect(stats()).toHaveLength(3));
    expect(stats().map((t) => t.querySelector('.today-stat-number')?.textContent)).toEqual(['4', '1/3', '#2']);
    expect(stats().map((t) => t.querySelector('.today-stat-label')?.textContent)).toEqual(['day streak', 'quests', 'Kanî']);

    await userEvent.click(within(card()).getByRole('button', { name: /^4-day streak/ }));
    expect(screen.getByRole('dialog', { name: 'Streak' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(within(card()).getByRole('button', { name: /^Daily quests/ }));
    expect(screen.getByRole('dialog', { name: 'Daily quests' })).toBeInTheDocument();
    expect(within(card()).getByRole('link', { name: /^Kanî League/ })).toHaveAttribute('href', '/app/rankings');
  });

  it('stands each drawing in a glow of its own colour: the fire’s amber, the chest’s gold, the league’s metal', async () => {
    signIn();
    serve();
    renderApp(<TodayCard />);
    await waitFor(() => expect(stats()).toHaveLength(3));
    const halo = (kind: string): string | undefined =>
      document.querySelector<HTMLElement>(`.today-stat.is-${kind} .today-stat-halo`)?.style.getPropertyValue('--halo');
    expect(halo('streak')).toMatch(/^#[0-9a-f]{6}$/i);
    expect(halo('quests')).toBe('var(--gold)');
    expect(halo('league')).toBe(ART_LEAGUE_METAL.kani.mid);
    expect(document.querySelectorAll('.today-stat .today-stat-shadow')).toHaveLength(3);
  });

  it('paints the hour’s sky as its land and its light, with stars that twinkle at night', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 18, 23, 0));
    signIn();
    serve();
    renderApp(<TodayCard />);
    await screen.findByRole('heading', { name: 'Good evening' });
    const [land, light] = [...document.querySelectorAll('.today .today-scene')];
    expect(light).toHaveClass('is-light');
    expect(land!.querySelector('rect')).not.toBeNull();
    expect(light!.querySelectorAll('.today-twinkle')).toHaveLength(3);
    expect(land!.querySelector('.today-twinkle')).toBeNull();
  });

  it('turns the card to the night’s own at night on a light page, with the moon over the dark painting, and not by day', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    document.documentElement.dataset.theme = 'light';
    const cardAt = async (hours: number): Promise<{ card: HTMLElement; unmount: () => void }> => {
      vi.setSystemTime(new Date(2026, 10, 18, hours, 0));
      signIn();
      serve();
      const { unmount } = renderApp(<TodayCard />);
      return { card: await screen.findByRole('region'), unmount };
    };
    try {
      const night = await cardAt(23);
      expect(night.card).toHaveClass('scheme-night');
      // The land as a dark page paints it, under the same ids.
      const land = night.card.querySelector('.today-scene')!;
      const prefix = land.querySelector('[id]')!.id.replace(/t$/, '');
      const dark = document.createElement('div');
      dark.innerHTML = todaySceneSvg({ sky: 'night', dark: true, layer: 'land', size: 480, idPrefix: prefix });
      expect(land.innerHTML).toBe(dark.innerHTML);
      night.unmount();
      for (const hours of [14, 19]) {
        const day = await cardAt(hours);
        expect(day.card).not.toHaveClass('scheme-night');
        day.unmount();
      }
    } finally {
      delete document.documentElement.dataset.theme;
    }
  });

  it('shows nothing to a visitor and asks the server nothing', async () => {
    serve();
    const { container } = renderApp(<TodayCard />);
    await new Promise((r) => setTimeout(r, 50));
    expect(container.querySelector('.today')).toBeNull();
    expect(vi.mocked(fetch).mock.calls.some(([url]) => /\/me\/(today|quests|league)/.test(String(url)))).toBe(false);
  });

  describe('its one next step', () => {
    it('opens a waiting chest first, straight to the chest, even before the day’s Zêr', async () => {
      signIn();
      serve({ today: fourDayView(), day: quests({ claimable: true }) });
      renderApp(<TodayCard />);
      const step = await next();
      expect(step).toHaveTextContent('A chest is ready to open');
      expect(within(step).getAllByRole('button')).toHaveLength(1);
      await userEvent.click(within(step).getByRole('button', { name: 'Open chest' }));
      expect(await screen.findByRole('dialog', { name: 'Common chest' })).toBeInTheDocument();
    });

    it('offers today’s Zêr next, in the daily view', async () => {
      signIn();
      serve({ today: fourDayView() });
      renderApp(<TodayCard />);
      const step = await next();
      expect(step).toHaveTextContent('Today’s Zêr is ready to claim');
      await userEvent.click(within(step).getByRole('button', { name: 'Claim' }));
      expect(screen.getByRole('dialog', { name: 'Streak' })).toBeInTheDocument();
    });

    it('asks for the day’s lesson to keep a streak, and Continue opens the next lesson', async () => {
      signIn();
      serve({ today: todayView({ streak: { current: 3 }, daily: { member: false } }) });
      renderApp(<TodayCard />);
      const step = await next();
      expect(step).toHaveTextContent('Finish a lesson to keep your streak');
      expect(within(step).getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/app/learn/next');
    });

    it('asks for a first lesson to start a streak', async () => {
      signIn();
      serve({ today: todayView({ daily: { member: false } }) });
      renderApp(<TodayCard />);
      expect(await next()).toHaveTextContent('Finish a lesson to start a streak');
    });

    it('counts the quests still open once the day’s lesson is done', async () => {
      signIn();
      serve();
      renderApp(<TodayCard />);
      const step = await next();
      expect(step).toHaveTextContent('2 quests left for today');
      expect(within(step).getByRole('link', { name: 'Continue' })).toBeInTheDocument();
    });

    it('says the day is done, with nothing to press, when nothing is left', async () => {
      signIn();
      serve({ day: quests({ done: 3 }) });
      renderApp(<TodayCard />);
      const step = await next();
      expect(step).toHaveTextContent('All done for today');
      expect(step).toHaveClass('is-done');
      expect(within(step).queryByRole('button')).toBeNull();
      expect(within(step).queryByRole('link')).toBeNull();
    });
  });

  describe('its moments', () => {
    it('plays one a visit, a waiting chest first, and keeps the others for a later visit', async () => {
      signIn();
      // A new day for the fire, a chest ready and a place that moved: all three have news.
      localStorage.setItem('hevalo_home_seen_me', JSON.stringify({ day: '2026-11-17', week: '2026-11-16', rank: 3 }));
      serve({ day: quests({ claimable: true }), rank: 2 });
      const first = renderApp(<TodayCard />);
      await waitFor(() => expect(playing()).toEqual(['quests']));
      // The move still shows as a mark; only its rising in waits.
      const moved = within(card()).getByRole('link', { name: 'Kanî League. Place 2 of 3 · 20/150 XP. Up since your last visit' });
      expect(moved.querySelector('.today-stat-mark.is-up')).not.toBeNull();
      // The tile is marked as it renders, and the record is written just after, so the record is waited for too.
      await waitFor(() => expect(readSeen('me')).toMatchObject({ chests: ['q1'], day: '2026-11-17', rank: 2 }));
      first.unmount();

      // The next visit: the chest has glowed and the place is as it was, so the fire's new day is the news left.
      renderApp(<TodayCard />);
      await waitFor(() => expect(playing()).toEqual(['streak']));
      await waitFor(() => expect(readSeen('me').day).toBe('2026-11-18'));
      expect(document.querySelector('.today-stat-mark.is-up')).toBeNull();
    });

    it('plays nothing under reduced motion', async () => {
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} }));
      signIn();
      serve({ day: quests({ claimable: true }) });
      renderApp(<TodayCard />);
      await waitFor(() => expect(stats()).toHaveLength(3));
      await new Promise((r) => setTimeout(r, 50));
      expect(playing()).toEqual([]);
      // The chest's glow is how it looks while it waits, not a motion, so it stays.
      expect(document.querySelector('.today-stat.is-quests .today-stat-glow')).not.toBeNull();
    });
  });
});
