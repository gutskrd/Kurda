import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WeekRecapExtras } from '@kurda/shared';
import { renderApp, jsonResponse } from '../test/utils';
import { todayView } from '../test/today';
import { SnackBar } from '../components/SnackBar';
import type { TodayView } from '../daily/today';
import { WeekRecapCard, useWeekRecap } from './WeekRecap';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const signIn = () => localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));

const extras = (over: Partial<WeekRecapExtras> = {}): WeekRecapExtras => ({
  weekOf: '2026-11-09',
  stories: 0,
  savedWords: 0,
  planted: 0,
  lessonsBefore: 6,
  lessonsAfter: 9,
  league: null,
  ...over,
});

/** Answers /me with a signed-in learner and /me/week-recap with `recap`, and counts the recap reads. */
function serve(recap: WeekRecapExtras | null) {
  const reads: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/me/week-recap')) {
        reads.push(url);
        return jsonResponse(200, { recap });
      }
      if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'me' } });
      return jsonResponse(200, {});
    }),
  );
  return reads;
}

function Home({ view, held = false }: { view: TodayView; held?: boolean }): React.JSX.Element {
  const { recap, putAway } = useWeekRecap(view, held);
  return (
    <>
      {recap ? <WeekRecapCard recap={recap} onPutAway={putAway} /> : <p>no card</p>}
      <SnackBar />
    </>
  );
}

/** Wednesday of a new week, after a week learned on Monday, Tuesday, Thursday and Friday, with a freeze on Wednesday. */
const lastWeek = (over: Parameters<typeof todayView>[0] = {}): TodayView =>
  todayView({
    days: {
      0: { learned: true, lessons: 1, xp: 20 },
      1: { learned: true, lessons: 1, practice: 1, xp: 30 },
      2: { frozen: true },
      3: { learned: true, xp: 15, practice: 1 },
      4: { learned: true, lessons: 1, xp: 25 },
    },
    ...over,
  });

describe('Week recap', () => {
  it('looks back on last week: the days, what was done and the league’s word', async () => {
    signIn();
    const reads = serve(
      extras({
        stories: 2,
        savedWords: 5,
        league: {
          weekKey: '2026-11-09',
          mode: 'league',
          tier: 'dilop',
          tierAfter: 'kani',
          outcome: 'promoted',
          rank: 3,
          groupSize: 30,
          weeklyXp: 90,
          goalXp: 0,
          goalMet: false,
          trophy: false,
          zer: 0,
        },
      }),
    );
    renderApp(<Home view={lastWeek()} />, ['/app']);

    expect(await screen.findByRole('heading', { name: 'A good week' })).toBeInTheDocument();
    expect(reads).toHaveLength(1);
    expect(reads[0]).toContain('/me/week-recap?weekStart=1');
    expect(screen.getByRole('list', { name: 'You learned on 4 of 7 days.' })).toBeInTheDocument();
    // Four numbers at most, in a fixed order: lessons, XP, stories, practice. Saved words wait for a quieter week.
    expect(screen.getAllByRole('term').map((el) => el.textContent)).toEqual(['Lessons done', 'XP earned', 'Stories read', 'Practice sessions']);
    expect(screen.getAllByRole('definition').map((el) => el.textContent)).toEqual(['3', '90', '2', '2']);
    expect(screen.getByText(/Place 3 of 30\./)).toBeInTheDocument();
    // Six lessons before and nine after crosses no milestone.
    expect(screen.queryByText(/lessons on your road/)).not.toBeInTheDocument();
  });

  it('marks the tenth lesson and a first week', async () => {
    signIn();
    serve(extras({ lessonsBefore: 0, lessonsAfter: 10 }));
    renderApp(<Home view={lastWeek()} />, ['/app']);

    expect(await screen.findByRole('heading', { name: 'Your first week of Kurdish' })).toBeInTheDocument();
    expect(screen.getByText('That makes 10 lessons on your road.')).toBeInTheDocument();
  });

  it('gives one quiet day a gentle word rather than a score', async () => {
    signIn();
    serve(extras({ lessonsBefore: 4, lessonsAfter: 5 }));
    renderApp(<Home view={todayView({ days: { 5: { learned: true, lessons: 1, xp: 20 } } })} />, ['/app']);

    expect(await screen.findByRole('heading', { name: 'Every lesson counts' })).toBeInTheDocument();
    expect(screen.getByText('A few minutes on more days helps the words stay.')).toBeInTheDocument();
  });

  it('asks nothing after an empty week, late in the week, or while Home greets someone first', async () => {
    signIn();
    const reads = serve(extras());
    const { unmount } = renderApp(<Home view={todayView()} />, ['/app']);
    await screen.findByText('no card');
    unmount();
    // Thursday is the fourth day of a Monday week: the look back has had its days.
    const thursday = { ...lastWeek(), today: '2026-11-19' };
    const late = renderApp(<Home view={thursday} />, ['/app']);
    await screen.findByText('no card');
    late.unmount();
    renderApp(<Home view={lastWeek()} held />, ['/app']);
    await screen.findByText('no card');
    await new Promise((r) => setTimeout(r, 50));
    expect(reads).toEqual([]);
  });

  it('shows nothing when the answer is for another week', async () => {
    signIn();
    const reads = serve(extras({ weekOf: '2026-11-02' }));
    renderApp(<Home view={lastWeek()} />, ['/app']);
    await waitFor(() => expect(reads).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText('no card')).toBeInTheDocument();
  });

  it('puts the card away until next week, with Undo', async () => {
    signIn();
    serve(extras());
    const { unmount } = renderApp(<Home view={lastWeek()} />, ['/app']);

    await userEvent.click(await screen.findByRole('button', { name: 'Put away' }));
    expect(await screen.findByText('Put away until next week.')).toBeInTheDocument();
    expect(screen.getByText('no card')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'A good week' })).toBeInTheDocument());

    await userEvent.click(screen.getByRole('button', { name: 'Put away' }));
    unmount();
    renderApp(<Home view={lastWeek()} />, ['/app']);
    await screen.findByText('no card');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByText('no card')).toBeInTheDocument();
  });
});
