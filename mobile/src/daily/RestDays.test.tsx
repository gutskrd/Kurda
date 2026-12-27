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
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { BREAK_YEAR_DAYS, type StreakHolds } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { DailySheet } from './DailySheet';
import { TODAY_PATH, fourDayView } from './testing/today';
import { useToday } from './today';

/* The rest day and breaks on the phone, as on the website: shown in the week, chosen and planned in their own step of the day sheet. */

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  localStorage.removeItem('kurda_locale_v1');
});

const NONE: StreakHolds = { rest: null, nextRest: null, break: null, breakDaysLeft: BREAK_YEAR_DAYS };

function Opened(): React.JSX.Element {
  const today = useToday();
  return <DailySheet visible today={today} onClose={() => undefined} />;
}

/** Opens the sheet on a view with `holds`; a change that went through is what the view says from then on, as on the server. */
type Routes = NonNullable<Parameters<typeof fakeClient>[0]>;

async function open(holds: StreakHolds | undefined, routes: Routes = {}) {
  let current = holds;
  const change = (route: Routes[string] | undefined) => async (body: unknown) => {
    const res = typeof route === 'function' ? await route(body) : (route ?? ok({ holds: NONE }));
    if (res.ok) current = (res.data as { holds: StreakHolds }).holds;
    return res;
  };
  const client = fakeClient({
    [TODAY_PATH]: () => ok({ ...fourDayView(), holds: current }),
    'PUT /me/streak/rest-day': change(routes['PUT /me/streak/rest-day']),
    'POST /me/streak/break': change(routes['POST /me/streak/break']),
    'DELETE /me/streak/break': change(routes['DELETE /me/streak/break']),
  });
  testAuth.client = client;
  renderWithProviders(<Opened />);
  await screen.findByTestId('daily-week');
  return client;
}

async function openStep(): Promise<HTMLElement> {
  fireEvent.click(await screen.findByTestId('daily-rest-row'));
  return screen.findByTestId('daily-rest-step');
}

describe('rest days and breaks on the phone', () => {
  it('shows the rest days to come in the week, and what is set on the row', async () => {
    // Wednesday the 18th; Saturdays rest
    await open({ rest: { weekday: 6, from: '2026-11-01' }, nextRest: '2026-11-21', break: null, breakDaysLeft: BREAK_YEAR_DAYS });
    const week = screen.getByTestId('daily-week');
    expect(within(week).getAllByTestId('day-rest')).toHaveLength(1);
    expect(week.getAttribute('aria-label')).toBe('This week: 3 of 7 days learned, 1 set aside for rest');
    expect(screen.getByTestId('daily-rest-row').getAttribute('aria-label')).toBe('Rest day and breaks. Next rest day: Saturday, November 21');
  });

  it('leaves the row out for a server that does not know rest days', async () => {
    await open(undefined);
    expect(screen.queryByTestId('daily-rest-row')).toBeNull();
  });

  it('chooses a weekly rest day, felt once, and says when the next one is', async () => {
    const felt: HapticEvent[] = [];
    resetHaptics();
    const stop = onHaptic((e) => felt.push(e));
    const client = await open(NONE, {
      'PUT /me/streak/rest-day': ok({ holds: { ...NONE, rest: { weekday: 0, from: '2026-11-19' }, nextRest: '2026-11-22' } }),
    });
    await openStep();
    expect(screen.getByRole('heading', { name: 'Rest day and breaks' })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Sunday' }));
    expect(await screen.findByText('Your next rest day is Sunday, November 22.')).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'PUT')?.body).toEqual({ weekday: 0 });
    // the press opens the step
    expect(felt).toEqual(['press', 'select']);
    stop();
  });

  it('plans a break picked on the calendar, first day then last, and can cancel it', async () => {
    const planned = { ...NONE, break: { from: '2026-11-20', until: '2026-11-22' }, breakDaysLeft: BREAK_YEAR_DAYS - 3 };
    const client = await open(NONE, { 'POST /me/streak/break': ok({ holds: planned }), 'DELETE /me/streak/break': ok({ holds: NONE }) });
    await openStep();
    expect(screen.getByTestId('rest-month').textContent).toBe('November 2026');
    // today and the days before cannot start a break
    expect(screen.getByTestId('rest-cal-2026-11-18').getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByTestId('rest-pick').textContent).toBe('Tap the first day of your break.');
    fireEvent.click(screen.getByTestId('rest-cal-2026-11-20'));
    expect(screen.getByTestId('rest-pick').textContent).toBe('Now tap the last day.');
    fireEvent.click(screen.getByTestId('rest-cal-2026-11-22'));
    expect(screen.getByTestId('rest-pick').textContent).toBe('3 days, Nov 20 to Nov 22');
    fireEvent.click(screen.getByTestId('rest-plan'));
    expect(await screen.findByText('Break planned from Friday, November 20 to Sunday, November 22.')).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'POST')?.body).toEqual({ from: '2026-11-20', until: '2026-11-22' });
    fireEvent.click(screen.getByTestId('rest-break-end'));
    await waitFor(() => expect(client.calls.some((c) => c.method === 'DELETE' && c.path === '/me/streak/break')).toBe(true));
    expect(await screen.findByText('Tap the first day of your break.')).toBeTruthy();
  });

  it('says why the server refused a break', async () => {
    await open(NONE, { 'POST /me/streak/break': fail({ status: 409, code: 'BREAK_REFUSED', details: { reason: 'overlap' } }) });
    await openStep();
    fireEvent.click(screen.getByTestId('rest-cal-2026-11-20'));
    fireEvent.click(screen.getByTestId('rest-plan'));
    expect((await screen.findByTestId('rest-problem')).textContent).toBe('You already have a break planned.');
  });
});
