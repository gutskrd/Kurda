import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WelcomeBackView } from '@kurda/shared';
import { renderApp, jsonResponse } from '../test/utils';
import { todayView } from '../test/today';
import { SnackBar } from '../components/SnackBar';
import type { TodayView } from '../daily/today';
import { WelcomeBackCard, useWelcomeBack } from './WelcomeBack';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const signIn = () => localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));

const road = { name: 'Rê', title: null, dialect: 'kmr', for: 'family', level: 'new', when: null, sealedAt: '2026-06-02T10:00:00.000Z' };

const welcome = (over: Partial<WelcomeBackView> = {}): WelcomeBackView => ({
  daysMissed: 7,
  tier: 'warm',
  since: '2026-11-10',
  warmup: 6,
  built: null,
  memories: null,
  ...over,
});

/** Answers /me with a signed-in learner, /me/welcome-back with `back`, and counts the welcome-back reads. */
function serve(back: WelcomeBackView | null, user: Record<string, unknown> = {}) {
  const reads: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/me/welcome-back')) {
        reads.push(url);
        return jsonResponse(200, { welcome: back });
      }
      if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'me', road, ...user } });
      return jsonResponse(200, {});
    }),
  );
  return reads;
}

function Home({ view, onRepair = () => {} }: { view: TodayView; onRepair?: () => void }): React.JSX.Element {
  const { back, putAway } = useWelcomeBack(view);
  return (
    <>
      {back ? <WelcomeBackCard back={back} view={view} onPutAway={putAway} onRepair={onRepair} /> : <p>no card</p>}
      <SnackBar />
    </>
  );
}

const away = (lastLearnedOn: string, over: Parameters<typeof todayView>[0] = {}): TodayView => ({ ...todayView(over), lastLearnedOn });

describe('Welcome back', () => {
  it('greets a week away with the warm-up first and the lesson beside it', async () => {
    signIn();
    serve(welcome());
    renderApp(<Home view={away('2026-11-10')} />, ['/app']);

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.getByText('It’s been 7 days')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Warm up' })).toHaveAttribute('href', '/app/learn/review?mode=warmup');
    expect(screen.getByRole('link', { name: 'Go to my lesson' })).toHaveAttribute('href', '/app/learn/next');
    // A week away is too soon to ask about the plan again.
    expect(screen.queryByRole('link', { name: 'Pick a time to learn' })).not.toBeInTheDocument();
  });

  it('asks nothing for two days away, nor once the learner has learned today', async () => {
    signIn();
    const reads = serve(welcome());
    const { unmount } = renderApp(<Home view={away('2026-11-15')} />, ['/app']);
    await screen.findByText('no card');
    unmount();
    renderApp(<Home view={away('2026-11-01', { days: { 9: { learned: true, lessons: 1 } } })} />, ['/app']);
    await screen.findByText('no card');
    await new Promise((r) => setTimeout(r, 50));
    expect(reads).toEqual([]);
  });

  it('shows what was built from a week away, and offers to pick a learning time', async () => {
    signIn();
    serve(welcome({ daysMissed: 12, tier: 'built', since: '2026-11-05', warmup: 8, built: { daysLearned: 23, longestStreak: 9, lessons: 14, garden: 0 } }));
    renderApp(<Home view={away('2026-11-05')} />, ['/app']);

    expect(await screen.findByText('Days learned')).toBeInTheDocument();
    expect(screen.getByText('23')).toBeInTheDocument();
    expect(screen.getByText('14')).toBeInTheDocument();
    expect(screen.getByText('Best streak')).toBeInTheDocument();
    // An empty garden is not counted as an achievement.
    expect(screen.queryByText('In your garden')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pick a time to learn' })).toHaveAttribute('href', '/app/learn');
  });

  it('remembers where a long-gone learner began, and their first story', async () => {
    signIn();
    serve(
      welcome({
        daysMissed: 45,
        tier: 'memories',
        since: '2026-10-03',
        warmup: 10,
        built: { daysLearned: 23, longestStreak: 9, lessons: 2, garden: 4 },
        memories: { startedOn: '2026-06-02', firstLesson: 'Greetings', firstStory: 'The fox and the stork' },
      }),
      { road: { ...road, when: 'evening' } },
    );
    renderApp(<Home view={away('2026-10-03')} />, ['/app']);

    expect(await screen.findByRole('heading', { name: 'Good to see you again' })).toBeInTheDocument();
    expect(screen.getByText(/You began on June 2(, 2026)? with “Greetings”\./)).toBeInTheDocument();
    expect(screen.getByText(/The first story you read to the end was “The fox and the stork”\./)).toBeInTheDocument();
    expect(screen.getByText('In your garden')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Change when you learn' })).toBeInTheDocument();
  });

  it('goes straight to the lesson when there is nothing to warm up with', async () => {
    signIn();
    serve(welcome({ warmup: 0 }));
    renderApp(<Home view={away('2026-11-10')} />, ['/app']);

    expect(await screen.findByRole('link', { name: 'Go to my lesson' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Warm up' })).not.toBeInTheDocument();
  });

  it('points a streak that can still be won back at the day sheet', async () => {
    signIn();
    serve(welcome({ daysMissed: 3, since: '2026-11-14' }));
    const onRepair = vi.fn();
    const view = away('2026-11-14', { streak: { repair: { days: 12, free: false, sessions: 0, sessionsNeeded: 3, until: '2026-11-20T23:59:59.000Z' } } });
    renderApp(<Home view={{ ...view, dailyStreak: true }} onRepair={onRepair} />, ['/app']);

    expect(await screen.findByText(/Your 12-day streak can still be won back\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'See how' }));
    expect(onRepair).toHaveBeenCalledOnce();
  });

  it('puts the card away for this absence, with Undo', async () => {
    signIn();
    serve(welcome());
    renderApp(<Home view={away('2026-11-10')} />, ['/app']);

    await userEvent.click(await screen.findByRole('button', { name: 'Put away' }));
    expect(await screen.findByText('Put away until your next time back.')).toBeInTheDocument();
    expect(screen.getByText('no card')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument());
  });
});
