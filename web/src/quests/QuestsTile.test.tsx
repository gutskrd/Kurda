import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { jsonResponse, renderApp } from '../test/utils';
import { QuestsTile } from './QuestsTile';
import type { QuestDay } from '@kurda/shared';

/* Today's quests on Home: the tile loading, loaded and failed, and the sheet it opens with a chest opened from it. */

const day: QuestDay = {
  date: '2026-10-29',
  monthDone: 3, waiting: [],
  quests: [
    { id: 'q1', kind: 'streak', target: 1, progress: 1, chest: 'common', claimable: true, claimed: false },
    { id: 'q2', kind: 'lessons', target: 3, progress: 1, chest: 'rare', claimable: false, claimed: false },
    { id: 'q3', kind: 'perfect', target: 1, progress: 0, chest: 'epic', claimable: false, claimed: false },
  ],
};

let reads = 0;

function serve(answer: () => Response | Promise<Response>): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url).pathname;
      if (path === '/me') return jsonResponse(200, { user: { id: 'me', username: 'me', emailVerified: true } });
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

/** The ring's arcs that have filled, as how far each reaches: one arc per quest, drawn only once it has begun. */
const filled = (tile: HTMLElement): number => tile.querySelectorAll('.home-tile-ring-fill').length;

describe('the quests tile on Home', () => {
  it('holds its place while the day is read, then shows how many are done, an arc for each quest and a chest waiting', async () => {
    let arrive: (r: Response) => void = () => undefined;
    serve(() => new Promise<Response>((resolve) => (arrive = resolve)));
    const { container } = renderApp(<QuestsTile />);
    expect(container.querySelector('.home-tile.is-quests.is-loading')).not.toBeNull();

    arrive(jsonResponse(200, day));
    const tile = await screen.findByRole('button', { name: 'Daily quests, 1 of 3 done, A chest to open!' });
    expect(tile).toHaveAttribute('aria-haspopup', 'dialog');
    expect(tile.querySelector('.home-tile-number')).toHaveTextContent('1/3');
    expect(tile.querySelector('.home-tile-label')).toHaveTextContent('quests');
    expect(tile.querySelectorAll('.home-tile-ring-track')).toHaveLength(3);
    // The first quest is done and the second a third of the way; the third has not begun.
    expect(filled(tile)).toBe(2);
    expect(tile.querySelectorAll('.home-tile-ring-fill.is-done')).toHaveLength(1);
    // A chest waits: it glows, and the tile is rimmed in gold.
    expect(tile.querySelector('.home-tile-glow')).not.toBeNull();
    expect(tile).toHaveClass('is-reward');
  });

  it('says how many are done when no chest is waiting, without a glow', async () => {
    serve(() => jsonResponse(200, { ...day, quests: day.quests.map((q) => ({ ...q, claimable: false, claimed: q.id === 'q1' })) }));
    renderApp(<QuestsTile />);
    const tile = await screen.findByRole('button', { name: 'Daily quests, 1 of 3 done' });
    expect(tile.querySelector('.home-tile-glow')).toBeNull();
    expect(tile).not.toHaveClass('is-reward');
  });

  it('opens the three in a sheet, with the month so far, and a chest from there', async () => {
    serve(() => jsonResponse(200, day));
    renderApp(<QuestsTile />);
    await userEvent.click(await screen.findByRole('button', { name: /Daily quests/ }));
    const sheet = screen.getByRole('dialog', { name: 'Daily quests' });
    expect(within(sheet).getByRole('progressbar', { name: 'Finish 3 lessons' })).toHaveAttribute('aria-valuetext', '1 of 3');
    expect(within(sheet).getByRole('progressbar', { name: 'Finish a lesson with no mistakes' })).toHaveAttribute('aria-valuenow', '0');
    expect(within(sheet).getByText('Quests done this month: 3')).toBeInTheDocument();

    await userEvent.click(within(sheet).getByRole('button', { name: 'Open chest' }));
    const chest = screen.getByRole('dialog', { name: 'Common chest' });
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
    renderApp(<QuestsTile />);
    const tile = await screen.findByRole('button', { name: /Daily quests/ });
    expect(tile).toHaveAccessibleName('Daily quests, 1 of 3 done, 2 chests to open!');
    await userEvent.click(tile);

    const sheet = screen.getByRole('dialog', { name: 'Daily quests' });
    const earlier = within(sheet).getByRole('region', { name: 'Earlier' });
    expect(within(earlier).getByRole('progressbar', { name: 'Finish 2 lessons' })).toHaveAttribute('aria-valuetext', '2 of 2');
    expect(within(earlier).getByText('Its chest is ready to open')).toBeInTheDocument();

    await userEvent.click(within(sheet).getByRole('button', { name: 'Open chest' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Common chest' })).getByRole('button', { name: 'Open chest' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Next chest' }));
    const second = screen.getByRole('dialog', { name: 'Rare chest' });
    await userEvent.click(within(second).getByRole('button', { name: 'Open chest' }));
    await userEvent.click(await within(second).findByRole('button', { name: 'Done' }));

    expect(within(screen.getByRole('region', { name: 'Earlier' })).getByText('Its chest is open')).toBeInTheDocument();
  });

  it('keeps its place when the day cannot be read, and reads it again on a press', async () => {
    let fail = true;
    serve(() => (fail ? jsonResponse(500, { code: 'INTERNAL', message: 'down' }) : jsonResponse(200, day)));
    renderApp(<QuestsTile />);
    const retry = await screen.findByRole('button', { name: /Try again$/ });
    expect(retry).toHaveClass('is-failed');
    fail = false;
    await userEvent.click(retry);
    expect(await screen.findByRole('button', { name: /^Daily quests/ })).toBeInTheDocument();
    expect(reads).toBe(2);
  });

  it('says there are none on a day without quests, and its sheet says so too', async () => {
    serve(() => jsonResponse(200, { ...day, quests: [] }));
    renderApp(<QuestsTile />);
    const tile = await screen.findByRole('button', { name: 'Daily quests, No quests today. Come back tomorrow.' });
    expect(tile.querySelector('.home-tile-number')).toHaveTextContent('–');
    await userEvent.click(tile);
    expect(within(screen.getByRole('dialog', { name: 'Daily quests' })).getAllByText('No quests today. Come back tomorrow.')).not.toHaveLength(0);
  });
});
