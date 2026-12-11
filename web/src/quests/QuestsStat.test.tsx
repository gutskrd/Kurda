import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../components/Fire', () => import('../test/fireProbe'));
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TodayCard } from '../home/TodayCard';
import { fourDayView } from '../test/today';
import { jsonResponse, renderApp } from '../test/utils';
import type { QuestDay } from '@kurda/shared';

/* Today's quests on Home: the column loading, loaded and failed, and the sheet it opens with a chest opened from it. */

const day: QuestDay = {
  date: '2026-10-29',
  monthDone: 3,
  waiting: [],
  quests: [
    { id: 'q1', kind: 'streak', target: 1, progress: 1, chest: 'common', claimable: true, claimed: false },
    { id: 'q2', kind: 'lessons', target: 3, progress: 1, chest: 'rare', claimable: false, claimed: false },
    { id: 'q3', kind: 'perfect', target: 1, progress: 0, chest: 'epic', claimable: false, claimed: false },
  ],
};

let reads = 0;

/** The quests as `answer` says, beside a day that loads and a league that does not, so only the quests are in question. */
function serve(answer: () => Response | Promise<Response>): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url).pathname;
      if (path === '/me') return jsonResponse(200, { user: { id: 'me', username: 'me', emailVerified: true } });
      if (path === '/me/today') return jsonResponse(200, fourDayView());
      if (path === '/me/quests') {
        reads += 1;
        return answer();
      }
      const claim = path.match(/^\/me\/quests\/([^/]+)\/claim$/);
      if (claim && init?.method === 'POST') return jsonResponse(200, { questId: claim[1], tier: 'common', currency: 'zer', amount: 10, balance: 90, earnsZer: true });
      return jsonResponse(404, { code: 'NOT_FOUND', message: 'no route' });
    }),
  );
}

beforeEach(() => {
  reads = 0;
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** The ring's arcs that have filled: one arc per quest, drawn only once it has begun. */
const filled = (stat: HTMLElement): number => stat.querySelectorAll('.today-stat-ring-fill').length;
const column = (): HTMLElement | null => document.querySelector<HTMLElement>('.today-stat.is-quests');

describe('the quests’ column on Home', () => {
  it('holds its place while the day is read, then shows how many are done, an arc for each quest and a chest waiting', async () => {
    // Every read waits until the day arrives, and one made after it is answered at once, so the answer reaches the
    // column whenever it asks, however often.
    let arrived = false;
    const waiting: Array<(r: Response) => void> = [];
    serve(() => (arrived ? jsonResponse(200, day) : new Promise<Response>((resolve) => waiting.push(resolve))));
    renderApp(<TodayCard />);
    await waitFor(() => expect(column()).toHaveClass('is-loading'));

    arrived = true;
    for (const resolve of waiting.splice(0)) resolve(jsonResponse(200, day));
    const stat = await screen.findByRole('button', { name: 'Daily quests, 1 of 3 done, A chest to open!' });
    expect(stat).toHaveAttribute('aria-haspopup', 'dialog');
    expect(stat.querySelector('.today-stat-number')).toHaveTextContent('1/3');
    expect(stat.querySelector('.today-stat-label')).toHaveTextContent('quests');
    expect(stat.querySelectorAll('.today-stat-ring-track')).toHaveLength(3);
    // The first quest is done and the second a third of the way; the third has not begun.
    expect(filled(stat)).toBe(2);
    expect(stat.querySelectorAll('.today-stat-ring-fill.is-done')).toHaveLength(1);
    // A chest waits, so it glows.
    expect(stat.querySelector('.today-stat-glow')).not.toBeNull();
  });

  it('says how many are done when no chest is waiting, without a glow', async () => {
    serve(() => jsonResponse(200, { ...day, quests: day.quests.map((q) => ({ ...q, claimable: false, claimed: q.id === 'q1' })) }));
    renderApp(<TodayCard />);
    const stat = await screen.findByRole('button', { name: 'Daily quests, 1 of 3 done' });
    expect(stat.querySelector('.today-stat-glow')).toBeNull();
  });

  it('opens the three in a sheet, with the month so far, and a chest from there', async () => {
    serve(() => jsonResponse(200, day));
    renderApp(<TodayCard />);
    await userEvent.click(await screen.findByRole('button', { name: /^Daily quests/ }));
    const sheet = screen.getByRole('dialog', { name: 'Daily quests' });
    expect(within(sheet).getByRole('progressbar', { name: 'Finish 3 lessons' })).toHaveAttribute('aria-valuetext', '1 of 3');
    expect(within(sheet).getByRole('progressbar', { name: 'Finish a lesson with no mistakes' })).toHaveAttribute('aria-valuenow', '0');
    expect(within(sheet).getByText('Quests done this month: 3')).toBeInTheDocument();

    await userEvent.click(within(sheet).getByRole('button', { name: 'Open chest' }));
    const chest = await screen.findByRole('dialog', { name: 'Oak chest' });
    await userEvent.click(within(chest).getByRole('button', { name: 'Open chest' }));
    expect(await within(chest).findByText('+10 Zêr')).toBeInTheDocument();
    await userEvent.click(within(chest).getByRole('button', { name: 'Done' }));

    // Back in the sheet, nothing is waiting any more.
    const again = screen.getByRole('dialog', { name: 'Daily quests' });
    expect(within(again).getByText('Its chest is open')).toBeInTheDocument();
    expect(within(again).queryByRole('button', { name: 'Open chest' })).not.toBeInTheDocument();
  });

  it('counts the chests still waiting from earlier days, lists them under today, and opens them after the one of today', async () => {
    serve(() =>
      jsonResponse(200, { ...day, waiting: [{ id: 'old', kind: 'lessons', target: 2, progress: 2, chest: 'rare', claimable: true, claimed: false }] }),
    );
    renderApp(<TodayCard />);
    const stat = await screen.findByRole('button', { name: /^Daily quests/ });
    expect(stat).toHaveAccessibleName('Daily quests, 1 of 3 done, 2 chests to open!');
    await userEvent.click(stat);

    const sheet = screen.getByRole('dialog', { name: 'Daily quests' });
    const earlier = within(sheet).getByRole('region', { name: 'Earlier' });
    expect(within(earlier).getByRole('progressbar', { name: 'Finish 2 lessons' })).toHaveAttribute('aria-valuetext', '2 of 2');
    expect(within(earlier).getByText('Its chest is ready to open')).toBeInTheDocument();

    await userEvent.click(within(sheet).getByRole('button', { name: 'Open chest' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Oak chest' })).getByRole('button', { name: 'Open chest' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Next chest' }));
    const second = screen.getByRole('dialog', { name: 'Brass chest' });
    await userEvent.click(within(second).getByRole('button', { name: 'Open chest' }));
    await userEvent.click(await within(second).findByRole('button', { name: 'Done' }));

    expect(within(screen.getByRole('region', { name: 'Earlier' })).getByText('Its chest is open')).toBeInTheDocument();
  });

  it('keeps its place when the day cannot be read, and reads it again on a press', async () => {
    let fail = true;
    serve(() => (fail ? jsonResponse(500, { code: 'INTERNAL', message: 'down' }) : jsonResponse(200, day)));
    renderApp(<TodayCard />);
    await waitFor(() => expect(column()).toHaveClass('is-failed'));
    fail = false;
    await userEvent.click(column()!);
    expect(await screen.findByRole('button', { name: /^Daily quests/ })).toBeInTheDocument();
    expect(reads).toBe(2);
  });

  it('says there are none on a day without quests, and its sheet says so too', async () => {
    serve(() => jsonResponse(200, { ...day, quests: [] }));
    renderApp(<TodayCard />);
    const stat = await screen.findByRole('button', { name: 'Daily quests, No quests today. Come back tomorrow.' });
    expect(stat.querySelector('.today-stat-number')).toHaveTextContent('–');
    await userEvent.click(stat);
    expect(within(screen.getByRole('dialog', { name: 'Daily quests' })).getAllByText('No quests today. Come back tomorrow.')).not.toHaveLength(0);
  });
});
