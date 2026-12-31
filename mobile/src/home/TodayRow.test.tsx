// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import { navigation, refocus } from '../play/testing/navigation';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { TODAY_PATH, fourDayView, todayView } from '../daily/testing/today';
import type { TodayView } from '../daily/today';
import { forgetOpening, readOpening } from '../api/opening';
import type { ApiResult } from '../api/types';
import { APP_VERSION } from '../feedback/appInfo';
import { onSnack, type Snack } from '../theme/snack';
import { TodayDaySheet, TodayRow, useHomeDay } from './TodayRow';

/* Home's day: the slim row on today's page, and the one sheet it opens. */

patchReactNativeWeb({ reduceMotion: true });
const before = testAuth.user;
// The row warns of a streak at risk late in the evening, so each test starts at midday unless it sets its own hour.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 18, 12, 0));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  forgetOpening();
  testAuth.user = before;
  navigation.navigate.mockReset();
  goOnline();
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

const league: LeagueView = {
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
};

/** Today learned, with its Zêr already taken: nothing waits in the daily view. */
const learned = (): TodayView =>
  fourDayView({ daily: { canClaim: false, learnedToday: true, alreadyClaimedToday: true, claimableDay: 3, reward: 20, cycleDay: 3 } });

/** A day still to learn for someone on a three-day streak, with no Zêr in the daily view. */
const waiting = (): TodayView =>
  todayView({
    days: { 6: { learned: true }, 7: { learned: true }, 8: { learned: true } },
    streak: { current: 3, longest: 3, daysLearned: 3, lastActiveOn: '2026-11-17' },
    daily: { member: false },
  });

/** Home's own wiring, without the posts: the row and the sheet. */
function Home(): React.JSX.Element {
  const day = useHomeDay();
  return (
    <>
      {day ? <TodayRow day={day} /> : null}
      {day ? <TodayDaySheet day={day} /> : null}
    </>
  );
}

function open({ today = learned(), day = quests(), more = {} }: { today?: TodayView; day?: QuestDay; more?: Parameters<typeof fakeClient>[0] } = {}) {
  const client = fakeClient({ [TODAY_PATH]: ok(today), 'GET /me/quests': ok(day), 'GET /me/league': ok(league), ...more });
  testAuth.client = client;
  renderWithProviders(<Home />);
  return client;
}

const adult = (over: Partial<typeof before> = {}): void => {
  testAuth.user = { ...before, knownAdult: true, ...over };
};

describe('the day’s row on Home', () => {
  it('is not there for a guest, who has no streak or quests, and asks nothing', async () => {
    testAuth.user = { ...before, guest: true };
    const client = open();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('today-row')).toBeNull();
    expect(screen.queryByTestId('today-row-loading')).toBeNull();
    expect(client.calls).toHaveLength(0);
  });

  it('stands at once on what earlier today showed, until the day is read', async () => {
    adult();
    const seen = { at: Date.now(), parts: { day: waiting(), quests: quests() } };
    localStorage.setItem('hevalo_opening_v1', JSON.stringify({ userId: before.id, app: APP_VERSION, seen }));
    await readOpening(before.id);
    let answer: (res: ApiResult<TodayView>) => void = () => undefined;
    open({ more: { [TODAY_PATH]: () => new Promise((done) => (answer = done)) } });
    await screen.findByTestId('today-row-todo');
    await act(async () => answer(ok(learned())));
    await waitFor(() => expect(screen.queryByTestId('today-row-todo')).toBeNull());
  });

  it('holds its height while the day loads, then shows the streak, the quests as a ring with a count and the one step', async () => {
    adult();
    open({ today: waiting() });
    expect(screen.getByTestId('today-row-loading')).toBeTruthy();
    const row = await screen.findByTestId('today-row-todo');
    const order = [...row.querySelectorAll('[data-testid]')].map((t) => t.getAttribute('data-testid')).filter((id) => /^today-row-[a-z]+$/.test(id ?? ''));
    expect(order).toEqual(['today-row-streak', 'today-row-quests', 'today-row-step']);
    expect(screen.getByRole('button', { name: '3 days' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Daily quests, 1 of 3 done' }).textContent).toContain('1/3');
    fireEvent.click(within(row).getByRole('button', { name: 'Continue' }));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
  });

  it('shows someone new only the first lesson’s card, with no numbers yet', async () => {
    adult();
    open({ today: todayView({ daily: { member: false } }), day: quests({ done: 0 }) });
    const card = await screen.findByTestId('first-lesson');
    expect(within(card).getByText('Your first Kurdish lesson')).toBeTruthy();
    expect(within(card).getByText('Lesson 1')).toBeTruthy();
    expect(screen.queryByTestId('today-row-streak')).toBeNull();
    fireEvent.click(within(card).getByRole('button', { name: 'Start lesson' }));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
  });

  it('puts the first lesson’s card away with its ✕, and Undo brings it back', async () => {
    adult();
    const snacks: Snack[] = [];
    const stop = onSnack((s) => snacks.push(s));
    open({ today: todayView({ daily: { member: false } }), day: quests({ done: 0 }) });
    const card = await screen.findByTestId('first-lesson');
    fireEvent.click(within(card).getByRole('button', { name: 'Hide' }));
    await waitFor(() => expect(screen.queryByTestId('first-lesson')).toBeNull());
    expect(snacks.at(-1)?.text).toBe('Hidden. Your first lesson always waits in Learn.');
    act(() => snacks.at(-1)?.action?.onPress());
    expect(await screen.findByTestId('first-lesson')).toBeTruthy();
    stop();
  });

  it('tints an adult’s streak late in the evening, and never a young learner’s', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 18, 21, 0));
    adult();
    open({ today: waiting() });
    expect(await screen.findByTestId('today-row-late')).toBeTruthy();
    cleanup();
    testAuth.user = before;
    open({ today: waiting() });
    expect(await screen.findByTestId('today-row-todo')).toBeTruthy();
  });

  it('shows anyone not given a day count this week’s learned days as dots, never the number', async () => {
    open({ today: waiting() });
    const week = await screen.findByRole('button', { name: '2 days learned this week' });
    expect(week.getAttribute('data-testid')).toBe('today-row-week');
    expect(screen.queryByTestId('today-row-streak')).toBeNull();
    expect(screen.queryByText('3')).toBeNull();
    cleanup();
    // The server has the last word on who sees a count.
    open({ today: { ...waiting(), dailyStreak: true } });
    expect(await screen.findByRole('button', { name: '3 days' })).toBeTruthy();
  });

  it('sends a waiting chest straight to its opening, before today’s Zêr', async () => {
    adult();
    open({ today: fourDayView(), day: quests({ claimable: true }) });
    const step = await screen.findByTestId('today-row-step');
    expect(step.textContent).toBe('Open chest');
    fireEvent.click(step);
    expect(navigation.navigate).toHaveBeenCalledWith('Quests', { chest: true });
  });

  it('offers today’s Zêr next, claimed in the day’s sheet', async () => {
    adult();
    open({ today: fourDayView() });
    fireEvent.click(await screen.findByRole('button', { name: 'Claim' }));
    const sheet = await screen.findByTestId('today-sheet');
    expect(within(sheet).getByText('Day 3 reward: +20 Zêr')).toBeTruthy();
    expect(within(sheet).getByTestId('today-scene')).toBeTruthy();
  });

  it('is felt as the app’s light tick at a press', async () => {
    adult();
    const felt: HapticEvent[] = [];
    resetHaptics();
    const stop = onHaptic((e) => felt.push(e));
    try {
      open({ today: waiting() });
      fireEvent.click(await screen.findByRole('button', { name: '3 days' }));
      await waitFor(() => expect(felt).toContain('press'));
      expect(felt.filter((e) => e === 'press')).toHaveLength(1);
    } finally {
      stop();
    }
  });

  it('says when the day could not be read, asks again at a tap, and still offers the lesson', async () => {
    adult();
    let answer: ApiResult<TodayView> = fail({ kind: 'network', status: 0 });
    const client = open({ more: { [TODAY_PATH]: () => answer } });
    const retry = await screen.findByRole('button', { name: /Try again/ });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
    answer = ok(waiting());
    fireEvent.click(retry);
    expect(await screen.findByTestId('today-row-todo')).toBeTruthy();
    expect(client.calls.filter((c) => c.path === '/me/today?weekStart=1')).toHaveLength(2);
  });

  it('leaves the word to the page under it without a connection, and comes back by itself with it', async () => {
    adult();
    let answer: ApiResult<TodayView> = fail({ kind: 'network', status: 0 });
    goOffline();
    open({ more: { [TODAY_PATH]: () => answer } });
    await waitFor(() => expect(screen.queryByTestId('today-row-loading')).toBeNull());
    expect(screen.queryByRole('button', { name: /Try again/ })).toBeNull();
    answer = ok(waiting());
    act(goOnline);
    expect(await screen.findByTestId('today-row-todo')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Try again/ })).toBeNull();
  });

  it('keeps what it showed for this device, so the next visit moves on from there', async () => {
    adult();
    open();
    await screen.findByTestId('today-row-learned');
    await waitFor(() => expect(JSON.parse(localStorage.getItem('home.day.me')!)).toMatchObject({ streak: 4, bars: { q1: 1, q2: 1 / 3, q3: 0 } }));
  });

  it('asks for the day again each time Home comes back', async () => {
    adult();
    const client = open({ today: waiting() });
    await screen.findByTestId('today-row-todo');
    act(() => refocus());
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/me/today?weekStart=1')).toHaveLength(2));
  });
});

describe('a finished day', () => {
  it('stays on Home with its fire lit and nothing left to press but its sheet', async () => {
    adult();
    open({ day: quests({ done: 3 }) });
    const row = await screen.findByTestId('today-row-done');
    expect(within(row).queryByTestId('today-row-step')).toBeNull();
    fireEvent.click(within(row).getByRole('button', { name: '4 days. Today’s lesson is done' }));
    expect(await screen.findByTestId('today-sheet')).toBeTruthy();
  });
});

describe('the day’s sheet', () => {
  it('opens at today’s quests from their ring, with the chest to open and the week’s league for an adult in the leagues', async () => {
    adult();
    open({ today: fourDayView(), day: quests({ claimable: true }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Daily quests, 1 of 3 done' }));
    const sheet = await screen.findByTestId('today-sheet');
    expect(within(sheet).getByTestId('today-sheet-quests')).toBeTruthy();
    const kani = await within(sheet).findByTestId('today-sheet-league');
    fireEvent.click(kani);
    expect(navigation.navigate).toHaveBeenCalledWith('Rankings', { span: 'week' });
    fireEvent.click(within(within(sheet).getByTestId('today-sheet-quests')).getByRole('button', { name: 'Open chest' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Quests', { chest: true });
  });

  it('leaves the league out for a young learner', async () => {
    open({ today: waiting() });
    fireEvent.click(await screen.findByRole('button', { name: '2 days learned this week' }));
    const sheet = await screen.findByTestId('today-sheet');
    expect(within(sheet).getByTestId('daily-week-head')).toBeTruthy();
    await new Promise((r) => setTimeout(r, 20));
    expect(within(sheet).queryByTestId('today-sheet-league')).toBeNull();
  });

  it('hides the row from Home, keeping its fire, and puts it back if the account says no', async () => {
    adult();
    let allow = true;
    // The account read again says what was saved.
    vi.mocked(testAuth.refreshUser).mockImplementationOnce(async () => {
      testAuth.user = { ...testAuth.user, homeToday: false };
    });
    const client = open({ today: waiting(), more: { 'PATCH /me': () => (allow ? ok({}) : fail({ status: 500, kind: 'server' })) } });
    fireEvent.click(await screen.findByRole('button', { name: '3 days' }));
    const sheet = await screen.findByTestId('today-sheet');
    expect(within(sheet).getByText('The fire at the top of Home stays and opens this.')).toBeTruthy();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Hide on Home' }));
    expect(screen.queryByTestId('today-row-todo')).toBeNull();
    expect(screen.getByTestId('today-fire')).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'PATCH')).toEqual({ method: 'PATCH', path: '/me', body: { homeToday: false } });
    await waitFor(() => expect(testAuth.refreshUser).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 10));
    expect(screen.queryByTestId('today-row-todo')).toBeNull();
    allow = false;
    fireEvent.click(within(sheet).getByRole('button', { name: 'Show on Home' }));
    expect(screen.getByTestId('today-row-todo')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('today-row-todo')).toBeNull());
  });

  it('is not on Home when the account keeps it hidden, and its fire opens the sheet', async () => {
    adult({ homeToday: false });
    open({ today: waiting() });
    fireEvent.click(await screen.findByRole('button', { name: '3 days. Today' }));
    expect(await screen.findByTestId('today-sheet')).toBeTruthy();
    expect(screen.queryByTestId('today-row-todo')).toBeNull();
  });

  it('keeps the fire for someone new who took the row off Home, as the switch promises', async () => {
    adult({ homeToday: false });
    open({ today: todayView({ daily: { member: false } }), day: quests({ done: 0 }) });
    expect(await screen.findByTestId('today-fire')).toBeTruthy();
    expect(screen.queryByTestId('first-lesson')).toBeNull();
  });
});

describe('welcome back on Home', () => {
  const back = (over: Record<string, unknown> = {}) => ({ daysMissed: 7, tier: 'warm', since: '2026-11-10', warmup: 6, built: null, memories: null, ...over });
  /** Someone on a three-day streak a week ago, with nothing learned today. */
  const away = (lastLearnedOn: string, over: Partial<TodayView> = {}): TodayView => ({ ...waiting(), lastLearnedOn, ...over });
  const road = { name: 'Rê', title: null, dialect: 'kmr' as const, for: 'family' as const, level: 'new' as const, when: null, sealedAt: '2026-06-02T10:00:00.000Z' };

  it('greets a week away over the row, with the warm-up first and the row’s own button held back', async () => {
    adult();
    const client = open({ today: away('2026-11-10'), more: { 'GET /me/welcome-back': ok({ welcome: back() }) } });
    const card = await screen.findByTestId('welcome-back');
    expect(within(card).getByText('Welcome back')).toBeTruthy();
    expect(within(card).getByText('It’s been 7 days')).toBeTruthy();
    expect(screen.queryByTestId('today-row-step')).toBeNull();
    fireEvent.click(within(card).getByRole('button', { name: 'Warm up' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Practice', { mode: 'warmup' });
    fireEvent.click(within(card).getByRole('button', { name: 'Go to my lesson' }));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
    expect(client.calls.filter((c) => c.path === '/me/welcome-back')).toHaveLength(1);
  });

  it('asks nothing for two days away', async () => {
    adult();
    const client = open({ today: away('2026-11-15'), more: { 'GET /me/welcome-back': ok({ welcome: back() }) } });
    await screen.findByTestId('today-row-todo');
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('welcome-back')).toBeNull();
    expect(client.calls.some((c) => c.path === '/me/welcome-back')).toBe(false);
  });

  it('shows what was built and where it began, and opens the road from a long time away', async () => {
    adult({ road: { ...road, when: 'dinner' } });
    const welcome = back({
      daysMissed: 45,
      tier: 'memories',
      since: '2026-10-03',
      warmup: 10,
      built: { daysLearned: 23, longestStreak: 9, lessons: 14, garden: 0 },
      memories: { startedOn: '2026-06-02', firstLesson: 'Greetings', firstStory: null },
    });
    open({ today: away('2026-10-03'), more: { 'GET /me/welcome-back': ok({ welcome }) } });
    const card = await screen.findByTestId('welcome-back');
    expect(within(card).getByText('Good to see you again')).toBeTruthy();
    expect(within(card).getByText(/You began on June 2(, 2026)? with “Greetings”\./)).toBeTruthy();
    expect(within(card).getByLabelText('Days learned: 23')).toBeTruthy();
    expect(within(card).getByLabelText('Lessons done: 14')).toBeTruthy();
    expect(within(card).queryByText('In your garden')).toBeNull();
    fireEvent.click(within(card).getByRole('button', { name: 'Change when you learn' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Learn', { view: 'lessons', editRoad: true });
  });

  it('puts the card away for this absence, with Undo', async () => {
    adult();
    const snacks: Snack[] = [];
    const stop = onSnack((s) => snacks.push(s));
    open({ today: away('2026-11-10'), more: { 'GET /me/welcome-back': ok({ welcome: back() }) } });
    fireEvent.click(await screen.findByRole('button', { name: 'Put away' }));
    await waitFor(() => expect(screen.queryByTestId('welcome-back')).toBeNull());
    expect(screen.getByTestId('today-row-step')).toBeTruthy();
    expect(snacks.at(-1)?.text).toBe('Put away until your next time back.');
    act(() => snacks.at(-1)?.action?.onPress());
    expect(await screen.findByTestId('welcome-back')).toBeTruthy();
    stop();
  });

  it('points a streak that can still be won back at the day’s sheet', async () => {
    adult();
    const repair = { days: 12, free: false, sessions: 0, sessionsNeeded: 3, until: '2026-11-20T23:59:59.000Z' };
    const today = away('2026-11-14', { dailyStreak: true, streak: { ...waiting().streak, current: 0, repair } });
    open({ today, more: { 'GET /me/welcome-back': ok({ welcome: back({ daysMissed: 3, since: '2026-11-14' }) }) } });
    const card = await screen.findByTestId('welcome-back');
    expect(within(card).getByText('Your 12-day streak can still be won back.')).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: 'See how' }));
    expect(await screen.findByTestId('today-sheet')).toBeTruthy();
  });
});

describe('last week on Home', () => {
  const RECAP = 'GET /me/week-recap?weekStart=1';
  const extras = (over: Record<string, unknown> = {}) => ({
    weekOf: '2026-11-09',
    stories: 2,
    savedWords: 0,
    planted: 0,
    lessonsBefore: 6,
    lessonsAfter: 9,
    league: null,
    ...over,
  });
  const promoted = {
    weekKey: '2026-11-09',
    mode: 'league',
    tier: 'dilop',
    tierAfter: 'kani',
    outcome: 'promoted',
    rank: 3,
    groupSize: 30,
    weeklyXp: 65,
    goalXp: 0,
    goalMet: false,
    trophy: false,
    zer: 0,
  };

  /** Wednesday, nothing learned yet, after a week learned on Tuesday, Wednesday and Sunday. */
  const lastWeekView = (): TodayView =>
    todayView({
      days: {
        1: { learned: true, lessons: 1, xp: 20 },
        2: { learned: true, lessons: 1, xp: 15 },
        6: { learned: true, lessons: 1, practice: 1, xp: 30 },
        7: { learned: true, lessons: 1, xp: 20 },
        8: { learned: true, lessons: 1, xp: 20 },
      },
      streak: { current: 3, longest: 9, daysLearned: 20, lastActiveOn: '2026-11-17' },
      daily: { member: false },
    });

  it('looks back on a week learned on three days, over the row, with the league’s word', async () => {
    adult();
    const client = open({ today: lastWeekView(), more: { [RECAP]: ok({ recap: extras({ league: promoted }) }) } });
    const card = await screen.findByTestId('week-recap');
    expect(within(card).getByText('A good week')).toBeTruthy();
    expect(within(card).getAllByTestId('week-recap-learned')).toHaveLength(3);
    expect(within(card).getByLabelText('You learned on 3 of 7 days.')).toBeTruthy();
    expect(within(card).getByLabelText('Lessons done: 3')).toBeTruthy();
    expect(within(card).getByLabelText('XP earned: 65')).toBeTruthy();
    expect(within(card).getByLabelText('Stories read: 2')).toBeTruthy();
    expect(within(card).getByText(/Place 3 of 30\./)).toBeTruthy();
    // It only looks back: the day's row under it keeps its own button.
    expect(screen.getByTestId('today-row-step')).toBeTruthy();
    expect(client.calls.filter((c) => c.path.startsWith('/me/week-recap'))).toHaveLength(1);
  });

  it('comes with the row and never pushes it down: the row waits for it a moment, and a card that takes longer stays away', async () => {
    adult();
    let answer = (): void => {};
    const asked = (() => new Promise((go) => (answer = () => go(ok({ recap: extras() }))))) as never;
    const client = open({ today: lastWeekView(), more: { [RECAP]: asked } });
    await waitFor(() => expect(client.calls.some((c) => c.path.startsWith('/me/week-recap'))).toBe(true));
    expect(screen.queryByTestId('today-row-step')).toBeNull();
    expect(screen.getByTestId('today-row-loading')).toBeTruthy();
    expect(await screen.findByTestId('today-row-step')).toBeTruthy();
    await act(async () => answer());
    expect(screen.queryByTestId('week-recap')).toBeNull();
  });

  it('waits while a return after a gap is greeted, and asks nothing', async () => {
    adult();
    const streak = { current: 0, longest: 3, daysLearned: 5, lastActiveOn: '2026-11-11' };
    const today = { ...todayView({ days: { 2: { learned: true, lessons: 1 } }, streak, daily: { member: false } }), lastLearnedOn: '2026-11-11' };
    const client = open({ today, more: { [RECAP]: ok({ recap: extras() }) } });
    await waitFor(() => expect(screen.queryByTestId('today-row-loading')).toBeNull());
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('week-recap')).toBeNull();
    expect(client.calls.some((c) => c.path.startsWith('/me/week-recap'))).toBe(false);
  });

  it('puts the card away until next week with a tap felt, and Undo brings it back', async () => {
    adult();
    const felt: HapticEvent[] = [];
    resetHaptics();
    const stop = onHaptic((e) => felt.push(e));
    const snacks: Snack[] = [];
    const stopSnacks = onSnack((s) => snacks.push(s));
    try {
      const client = open({ today: lastWeekView(), more: { [RECAP]: ok({ recap: extras() }) } });
      fireEvent.click(await screen.findByRole('button', { name: 'Put away' }));
      await waitFor(() => expect(screen.queryByTestId('week-recap')).toBeNull());
      expect(felt).toContain('tap');
      expect(snacks.at(-1)?.text).toBe('Put away until next week.');
      act(() => snacks.at(-1)?.action?.onPress());
      expect(await screen.findByTestId('week-recap')).toBeTruthy();
      // The answer already held is shown again without asking twice.
      expect(client.calls.filter((c) => c.path.startsWith('/me/week-recap'))).toHaveLength(1);
    } finally {
      stop();
      stopSnacks();
    }
  });
});
