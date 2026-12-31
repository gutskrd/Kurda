import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('../components/Fire', () => import('../test/fireProbe'));
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BREAK_YEAR_DAYS, type StreakHolds } from '@kurda/shared';
import { jsonResponse, renderApp } from '../test/utils';
import { fourDayView } from '../test/today';
import { DailySheet } from './DailySheet';
import { useToday, type TodayView } from './today';

/* The rest day and breaks: shown in the week, chosen and planned in their own step of the day sheet. */

const NONE: StreakHolds = { rest: null, nextRest: null, break: null, breakDaysLeft: BREAK_YEAR_DAYS };

interface Sent {
  method: string;
  path: string;
  body: unknown;
}

/**
 * A fetch answering the daily view with `holds`, and each change with what `answer` returns for it; a change that
 * went through is what the daily view says from then on, as on the server.
 */
function api(holds: StreakHolds | undefined, answer: (sent: Sent) => Response = () => jsonResponse(200, { holds: NONE })): Sent[] {
  const sent: Sent[] = [];
  let current = holds;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const { pathname } = new URL(url, 'http://api.test');
      const call = { method: init?.method ?? 'GET', path: pathname, body: init?.body ? JSON.parse(String(init.body)) : undefined };
      sent.push(call);
      if (pathname.endsWith('/me/today')) return jsonResponse(200, { ...fourDayView(), holds: current } satisfies TodayView);
      if (pathname.includes('/me/streak/')) {
        const res = answer(call);
        if (res.ok) current = ((await res.clone().json()) as { holds: StreakHolds }).holds;
        return res;
      }
      return jsonResponse(200, {});
    }),
  );
  return sent;
}

function Opened(): React.JSX.Element {
  const today = useToday();
  return <DailySheet open today={today} onClose={() => undefined} />;
}

async function openStep(): Promise<HTMLElement> {
  renderApp(<Opened />);
  const sheet = await screen.findByRole('dialog', { name: 'Streak' });
  await userEvent.click(await within(sheet).findByRole('button', { name: /Rest day and breaks/ }));
  await within(sheet).findByRole('heading', { name: 'Rest day and breaks' });
  return sheet;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe('rest days and breaks', () => {
  it('shows the rest days to come in the week, and what is set on the row', async () => {
    // Wednesday the 18th; Saturdays rest
    api({ rest: { weekday: 6, from: '2026-11-01' }, nextRest: '2026-11-21', break: null, breakDaysLeft: BREAK_YEAR_DAYS });
    renderApp(<Opened />);
    const sheet = await screen.findByRole('dialog', { name: 'Streak' });
    const week = within(await within(sheet).findByRole('list', { name: 'This week' })).getAllByRole('listitem');
    expect(week[5]).toHaveAccessibleName('Saturday: rest day');
    expect(week[5]).toHaveClass('is-rest');
    expect(week[4]).toHaveAccessibleName('Friday: still to come');
    expect(within(sheet).getByRole('button', { name: /Rest day and breaks/ })).toHaveTextContent('Next rest day: Saturday, November 21');
  });

  it('leaves the row out for a server that does not know rest days', async () => {
    api(undefined);
    renderApp(<Opened />);
    const sheet = await screen.findByRole('dialog', { name: 'Streak' });
    await within(sheet).findByRole('list', { name: 'This week' });
    expect(within(sheet).queryByRole('button', { name: /Rest day and breaks/ })).toBeNull();
  });

  it('chooses a weekly rest day and says when the next one is', async () => {
    const sent = api(NONE, () => jsonResponse(200, { holds: { ...NONE, rest: { weekday: 0, from: '2026-11-19' }, nextRest: '2026-11-22' } }));
    const sheet = await openStep();
    expect(within(sheet).getByRole('button', { name: 'None' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Sunday' }));
    expect(await within(sheet).findByText('Your next rest day is Sunday, November 22.')).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Sunday' })).toHaveAttribute('aria-pressed', 'true');
    expect(sent.filter((s) => s.method === 'PUT')).toEqual([{ method: 'PUT', path: '/me/streak/rest-day', body: { weekday: 0 } }]);
  });

  it('plans a break picked on the calendar, first day then last, and offers to cancel it', async () => {
    const planned: StreakHolds = { ...NONE, break: { from: '2026-11-20', until: '2026-11-22' }, breakDaysLeft: BREAK_YEAR_DAYS - 3 };
    const sent = api(NONE, (call) => jsonResponse(200, { holds: call.method === 'POST' ? planned : NONE }));
    const sheet = await openStep();
    expect(within(sheet).getByText('Tap the first day of your break.', { selector: '.rest-pick' })).toBeInTheDocument();
    // today and the days gone cannot begin a break
    expect(within(sheet).getByRole('button', { name: 'Wednesday, November 18' })).toBeDisabled();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Friday, November 20' }));
    expect(within(sheet).getByText('Now tap the last day.')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Sunday, November 22' }));
    expect(within(sheet).getByText('3 days, Nov 20 to Nov 22')).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Saturday, November 21' })).toHaveClass('is-inside');

    await userEvent.click(within(sheet).getByRole('button', { name: 'Plan break' }));
    expect(await within(sheet).findByText('Break planned from Friday, November 20 to Sunday, November 22.')).toBeInTheDocument();
    expect(sent.find((s) => s.method === 'POST')).toEqual({ method: 'POST', path: '/me/streak/break', body: { from: '2026-11-20', until: '2026-11-22' } });

    await userEvent.click(within(sheet).getByRole('button', { name: 'Cancel break' }));
    await waitFor(() => expect(sent.some((s) => s.method === 'DELETE' && s.path === '/me/streak/break')).toBe(true));
    expect(await within(sheet).findByText('Tap the first day of your break.', { selector: '.rest-pick' })).toBeInTheDocument();
  });

  it('says why the server refused a break, in the reader’s words', async () => {
    api(NONE, () => jsonResponse(409, { code: 'BREAK_REFUSED', message: 'no', details: { reason: 'year' } }));
    const sheet = await openStep();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Friday, November 20' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Plan break' }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('That’s more break days than you have left this year.');
  });
});
