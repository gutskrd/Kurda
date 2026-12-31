// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// The pull to refresh as a button: the web's RefreshControl draws nothing to pull.
vi.mock('react-native', async () => {
  const rn = (await import('../play/testing/native')) as unknown as Record<string, unknown>;
  const { createElement, Fragment } = await import('react');
  const RefreshControl = ({ onRefresh, children }: { onRefresh: () => void; children?: React.ReactNode }) =>
    createElement(Fragment, null, createElement('button', { 'aria-label': 'Pull to refresh', onClick: onRefresh }), children);
  return { ...rn, RefreshControl };
});
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
// The reminder banner reads the phone's answer (push/ReminderNudge.tsx).
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import { backFromPage, navigation, refocus } from '../play/testing/navigation';
import { TAB_REUSE_MS } from '../navigation/tabFocusLoad';
import { LearnScreen } from './LearnScreen';
import { NEIGHBOURS_AFTER_MS } from '../theme/SwipePager';
import { TodayDaySheet, TodayRow, useHomeDay } from '../home/TodayRow';
import { TODAY_PATH, fourDayView, todayView } from '../daily/testing/today';
import { LEARN_VIEW_KEY } from './useLearnView';
import { onHaptic } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { keptKey } from '../streak/kept';
import { watchNotices } from '../testing/notices';
import { noteRoadSealed, takeRoadSealed } from '../road/sealMoment';
import type { DailyGoalStatus, GoalOption } from '@kurda/shared';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  // The featured game changes daily: on this day it is the race, so Peyvok's card is a regular card.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(2 * 86_400_000);
  localStorage.clear();
  navigation.navigate.mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const MAP = {
  course: { id: 'c1', title: 'Kurmancî' },
  units: [
    {
      unitId: 'u1',
      title: 'Unit 1',
      skills: [
        { skillId: 's1', level: 1, title: 'Silav', state: 'completed', strength: 100, hasGrammar: false, firstLessonId: 'l1' },
        { skillId: 's2', level: 1, title: 'Malbat', state: 'unlocked', strength: 0, hasGrammar: false, firstLessonId: 'l2' },
        { skillId: 's3', level: 1, title: 'Hejmar', state: 'locked', strength: 0, hasGrammar: false, firstLessonId: null },
      ],
    },
  ],
};

const STREAK = { current: 6, longest: 9, freezes: 0, lastActiveOn: null, daysLearned: 31 };

const NANE_GERM = {
  id: 's1',
  slug: 'nane-germ',
  title: 'Nanê Germ',
  summary: 'Dayik nan dipêje.',
  dialect: 'kurmanci',
  language: 'ku',
  level: 1,
  cefr: 'A1',
  length: 'short',
  wordCount: 80,
  readingMinutes: 2,
  fullyNarrated: false,
  audioCoverage: 'none',
  category: 'everyday',
  tradition: 'original',
  author: null,
  featured: true,
  cover: null,
  publishedAt: '2026-10-01T00:00:00.000Z',
};
const LIBRARY = {
  featured: [NANE_GERM],
  recent: [NANE_GERM],
  continue: [],
  bookmarks: [],
  categories: [{ slug: 'everyday', name: { en: 'Everyday life' }, position: 7, count: 1 }],
  total: 1,
  me: { finished: 0, total: 1, averageScore: null },
};

/** Home's day beside Learn: its row and the sheet the row opens. */
function HomeDay(): React.JSX.Element | null {
  const day = useHomeDay();
  if (!day) return null;
  return (
    <>
      <TodayRow day={day} />
      <TodayDaySheet day={day} />
    </>
  );
}

function client(
  streak: Record<string, unknown> = STREAK,
  due: { due: number; available: number; open: string | null } = { due: 8, available: 20, open: null },
  more: Parameters<typeof fakeClient>[0] = {},
) {
  testAuth.client = fakeClient({
    'GET /courses': ok({ courses: [{ id: 'c1', slug: 'kmr', title: 'Kurmancî', dialect: 'kmr' }] }),
    'GET /courses/c1/map': ok(MAP),
    'GET /me/daily-goal': ok({ goal: 20, effectiveGoal: 20, earnedXp: 12, progress: 0.6, completed: false }),
    'GET /me': ok({ user: { streak } }),
    [TODAY_PATH]: ok(todayView({ streak })),
    'GET /me/wallet': ok({ balances: { zer: 1240 } }),
    'GET /practice/due': ok(due),
    // The library asks for one variety; with nothing chosen and an English interface that is Kurmancî.
    'GET /stories/library?dialect=kurmanci': ok(LIBRARY),
    'GET /story-games/active': ok({ games: [] }),
    'GET /play/invites': ok({ incoming: [], outgoing: [] }),
    ...more,
  });
}

const lessonsTab = () => screen.getByRole('button', { name: 'Lessons' });
const storiesTab = () => screen.getByRole('button', { name: 'Stories' });

/** What GET /games/availability says of the lessons' two exercises, and of a game. */
const exercises = (sentence: boolean, hear: boolean) =>
  ok({
    dialect: 'kmr',
    games: [
      { id: 'build-sentence', available: sentence, difficulties: sentence ? ['beginner'] : [] },
      { id: 'hear-it', available: hear, difficulties: hear ? ['beginner'] : [] },
      { id: 'memory-thief', available: true, difficulties: ['beginner'] },
    ],
  });

describe('Learn', () => {
  /* Lessons is the road alone: the course's name over it, and no practice, exercise or extras around it. */
  it('opens on Lessons, the course as a road under its name', async () => {
    client(STREAK, undefined, { 'GET /games/availability?dialect=kmr': exercises(true, true) });
    renderWithProviders(<LearnScreen />);
    expect(lessonsTab().getAttribute('aria-selected')).toBe('true');
    expect(storiesTab().getAttribute('aria-selected')).toBe('false');
    // The games have their own place in the garden.
    expect(screen.queryByRole('button', { name: 'Games' })).toBeNull();
    expect(await screen.findByRole('heading', { name: 'Kurmancî' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Chapter 1 trophy, not earned yet' })).toBeTruthy();
    for (const gone of [/^Practice,/, /^Build a Sentence/, /^Hear It, Find It/, /^Continue$/]) expect(screen.queryByRole('button', { name: gone })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'More for today' })).toBeNull();
  });

  it('opens on the road as it last stood where there is no connection, and reads it anew once there is one', async () => {
    client();
    const { unmount } = renderWithProviders(<LearnScreen />);
    expect(await screen.findByRole('heading', { name: 'Kurmancî' })).toBeTruthy();
    await waitFor(() => expect(localStorage.getItem('hevalo_road_last_v1')).toContain('Kurmancî'));
    unmount();

    goOffline();
    const reads = vi.fn(() => fail({ kind: 'network', message: 'offline' }));
    client(STREAK, undefined, { 'GET /courses': reads, 'GET /practice/due': reads });
    renderWithProviders(<LearnScreen />);
    expect(await screen.findByRole('button', { name: 'Chapter 1 trophy, not earned yet' })).toBeTruthy();
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('You’re offline')).toBeNull();
    act(() => goOnline());
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(4));
    expect(screen.getByRole('button', { name: 'Chapter 1 trophy, not earned yet' })).toBeTruthy();
  });

  /* The letters and first words, and the dictionary, are two buttons in one pill at the top, under the bell. */
  it('names the path in the app’s own words, which the server has in English only', async () => {
    client(STREAK, undefined, {
      'GET /courses': ok({ courses: [{ id: 'c1', slug: 'kurmanji-road', title: 'The Kurmanji Path', dialect: 'kurmanji' }] }),
    });
    renderWithProviders(<LearnScreen />);
    expect(await screen.findByRole('heading', { name: 'The Kurmancî Path' })).toBeTruthy();
  });

  it('opens the letters and the dictionary from the two buttons at the top', async () => {
    client();
    renderWithProviders(<LearnScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Letters and words' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Words');
    fireEvent.click(screen.getByRole('button', { name: 'Dictionary' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Dictionary');
  });

  /* The garden's gems and the Zêr stand side by side on the bar's one line, each a way to the shop. */
  it('shows the garden’s gems beside the Zêr, and none where an older server sends no gems', async () => {
    client(STREAK, undefined, { 'GET /me/wallet': ok({ balances: { zer: 1240, gewher: 350 } }) });
    renderWithProviders(<LearnScreen />);
    fireEvent.click(await screen.findByRole('button', { name: '350 gems. Open the shop' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Shop');
    expect(screen.getByTestId('learn-bar-gems').textContent).toBe('350');
    expect(screen.getByRole('button', { name: '1,240 Zêr. Open the shop' }).textContent).toBe('1.2K');
    cleanup();
    client();
    renderWithProviders(<LearnScreen />);
    expect(await screen.findByRole('button', { name: '1,240 Zêr. Open the shop' })).toBeTruthy();
    expect(screen.queryByTestId('learn-bar-gems')).toBeNull();
    expect(screen.queryByText(/gems/)).toBeNull();
  });

  /* Only a member earns Zêr, so someone who is not one and holds none sees the gems alone; a member always sees both. */
  it('leaves the Zêr out for someone who holds none and cannot earn it', async () => {
    client(STREAK, undefined, { 'GET /me/wallet': ok({ balances: { zer: 0, gewher: 350 } }) });
    renderWithProviders(<LearnScreen />);
    expect(await screen.findByRole('button', { name: '350 gems. Open the shop' })).toBeTruthy();
    expect(screen.queryByTestId('learn-bar-zer')).toBeNull();
    cleanup();
    client(STREAK, undefined, { 'GET /me/wallet': ok({ balances: { zer: 0, gewher: 350 } }), 'GET /me': ok({ user: { streak: STREAK, premium: true } }) });
    renderWithProviders(<LearnScreen />);
    expect(await screen.findByRole('button', { name: '0 Zêr. Open the shop' })).toBeTruthy();
  });

  /* Learn's corner shows today's status at a glance (streak, daily goal, Zêr), and each opens more. */
  it('says how today is going in the top corner, and opens each onto more', async () => {
    client();
    renderWithProviders(<LearnScreen />);
    const streak = await screen.findByRole('button', { name: 'Streak: 6 days' });
    expect(screen.getByRole('button', { name: '12 of 20 XP today' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '1,240 Zêr. Open the shop' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Shop');

    // The daily view: the run with its fire, and the longest one, which never goes down.
    fireEvent.click(streak);
    expect(await screen.findByLabelText('6 day streak')).toBeTruthy();
    expect(screen.getByLabelText('Longest streak: 9')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' }).at(-1)!);

    // The day's goal, where it can be changed.
    fireEvent.click(screen.getByRole('button', { name: '12 of 20 XP today' }));
    expect(await screen.findByText('Goal: 20 XP')).toBeTruthy();
  });

  it('says in the corner when today’s goal is done', async () => {
    client(STREAK, undefined, { 'GET /me/daily-goal': ok({ goal: 20, effectiveGoal: 20, earnedXp: 24, progress: 1, completed: true }) });
    renderWithProviders(<LearnScreen />);
    expect(await screen.findByRole('button', { name: 'Today’s goal is done' })).toBeTruthy();
  });

  it('changes the day’s goal at once, sends only the last of quick choices, and puts it back when refused', async () => {
    const said = watchNotices();
    const answers: ((r: unknown) => void)[] = [];
    client(STREAK, undefined, { 'PUT /me/daily-goal': () => new Promise((resolve) => answers.push(resolve)) } as never);
    renderWithProviders(<LearnScreen />);
    fireEvent.click(await screen.findByRole('button', { name: '12 of 20 XP today' }));
    const goal = (xp: number) => screen.getByRole('radio', { name: `${xp} XP a day` });
    fireEvent.click(await screen.findByRole('radio', { name: '30 XP a day' }));
    fireEvent.click(goal(50));
    expect(goal(50).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Goal: 50 XP')).toBeTruthy();
    const calls = () => (testAuth.client as unknown as { calls: { method: string; body: unknown }[] }).calls;
    const puts = () => calls().filter((c) => c.method === 'PUT').map((c) => c.body);
    expect(puts()).toEqual([{ goal: 30 }]);
    await act(async () => answers[0]!(ok({ goal: 30, effectiveGoal: 30, earnedXp: 12, progress: 0.4, completed: false })));
    expect(puts()).toEqual([{ goal: 30 }, { goal: 50 }]);
    await act(async () => answers[1]!({ ok: false, error: { kind: 'server', status: 500, message: 'no' } }));
    // Back to what the server holds now: the first choice, which it took.
    expect(goal(30).getAttribute('aria-checked')).toBe('true');
    expect(said).toHaveBeenCalledWith('Something went wrong on our end. Please try again shortly.');
  });

  /* Review is a stop on the road; one left part-way is carried on there, in its own session. */
  it('carries on a review left part-way from the road, and starts one when none was left', async () => {
    client(STREAK, { due: 8, available: 20, open: 'p9' });
    renderWithProviders(<LearnScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Review, words ready: 8' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue review' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Practice', { sessionId: 'p9' });

    cleanup();
    client();
    renderWithProviders(<LearnScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Review, words ready: 8' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start review' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Practice');
  });

  /* Stories is the library, and this switch is the only way to a story. */
  it('offers Lessons and Stories in that order, and shows the library under Stories', async () => {
    client();
    renderWithProviders(<LearnScreen />);
    expect(lessonsTab().compareDocumentPosition(storiesTab()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(storiesTab());
    expect(storiesTab().getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByRole('heading', { name: 'Featured' })).toBeTruthy();
    // Not yet begun, it stands once on the Featured shelf, on its plinth; its Read button opens the story.
    fireEvent.click(within(screen.getByTestId('story-shelf-featured')).getByRole('button', { name: 'Nanê Germ, Read' }));
    expect(navigation.navigate).toHaveBeenCalledWith('StoryReader', { slug: 'nane-germ' });
    await waitFor(() => expect(localStorage.getItem(LEARN_VIEW_KEY)).toBe('stories'));

    // The next time Learn opens, it opens where it was left.
    cleanup();
    renderWithProviders(<LearnScreen />);
    await waitFor(() => expect(storiesTab().getAttribute('aria-selected')).toBe('true'));
  });

  it('asks for the stories only once they are turned to, and from then on has them ready beside the lessons', async () => {
    const asked = () => (testAuth.client as ReturnType<typeof fakeClient>).calls.filter((c) => c.path.startsWith('/stories/library')).length;
    const beside = () => act(() => new Promise((go) => setTimeout(go, NEIGHBOURS_AFTER_MS + 50)));
    client();
    renderWithProviders(<LearnScreen />);
    await beside();
    expect(asked()).toBe(0);
    fireEvent.click(storiesTab());
    await waitFor(() => expect(asked()).toBe(1));
    fireEvent.click(lessonsTab());
    await waitFor(() => expect(localStorage.getItem(LEARN_VIEW_KEY)).toBe('lessons'));

    cleanup();
    client();
    renderWithProviders(<LearnScreen />);
    expect(lessonsTab().getAttribute('aria-selected')).toBe('true');
    await beside();
    expect(asked()).toBe(1);
  });

  it('opens on the lessons where the games were the last choice, from when Learn held them', async () => {
    client();
    localStorage.setItem(LEARN_VIEW_KEY, 'games');
    renderWithProviders(<LearnScreen />);
    expect(await screen.findByRole('heading', { name: 'Kurmancî' })).toBeTruthy();
    expect(lessonsTab().getAttribute('aria-selected')).toBe('true');
  });

  it('goes back to the lessons from the daily view’s Go to Learn, closing it', async () => {
    client(STREAK, undefined, { [TODAY_PATH]: ok(todayView({ streak: STREAK, daily: { canClaim: false, learnedToday: false, claimableDay: 3, reward: 20, cycleDay: 2 } })) });
    renderWithProviders(<LearnScreen />);
    fireEvent.click(storiesTab());
    fireEvent.click(await screen.findByRole('button', { name: 'Streak: 6 days' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Go to Learn' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Go to Learn' })).toBeNull());
    expect(lessonsTab().getAttribute('aria-selected')).toBe('true');
  });

  /* A link opens its view without that becoming the remembered choice: following a link is not choosing. */
  it('opens on the view a link asked for, and lets the link go once it is shown', async () => {
    client();
    const shown = vi.fn();
    renderWithProviders(<LearnScreen view="stories" onViewShown={shown} />);
    expect(storiesTab().getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByRole('heading', { name: 'Featured' })).toBeTruthy();
    expect(shown).toHaveBeenCalled();
    expect(localStorage.getItem(LEARN_VIEW_KEY)).toBeNull();
  });

  /*
   * A freeze spent overnight is announced once on the next visit: what happened, the freezes held, how the next
   * is earned, and the next lesson.
   */
  it('says once that a freeze kept the streak, with the next lesson one tap away', async () => {
    const kept = { ...STREAK, maxFreezes: 1, lastActiveOn: '2026-10-27', freezeUsedOn: '2026-10-27', freezeProgress: 3, sessionsPerFreeze: 5 };
    client(kept);
    const felt: HapticEvent[] = [];
    const stop = onHaptic((event) => felt.push(event));
    const announce = vi.spyOn(AccessibilityInfo, 'announceForAccessibility');
    renderWithProviders(<LearnScreen />);
    const title = 'Your 6-day streak was kept by a freeze';
    expect(await screen.findByRole('heading', { name: title }, { timeout: 3000 })).toBeTruthy();
    expect(screen.getByLabelText('Freezes: 0 of 1')).toBeTruthy();
    expect(screen.getByText('2 more lessons earn another freeze.')).toBeTruthy();
    expect(felt).toEqual(['celebrate']);
    expect(announce).toHaveBeenCalledWith(title);
    expect(localStorage.getItem(keptKey('me'))).toBe('2026-10-27');

    fireEvent.click(screen.getByRole('button', { name: 'Start a lesson' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Lesson', { lessonId: 'l2', courseId: 'c1' });
    stop();

    // The same kept day is not said again.
    cleanup();
    renderWithProviders(<LearnScreen />);
    await screen.findByRole('button', { name: 'Chapter 1 trophy, not earned yet' });
    await act(async () => new Promise((resolve) => setTimeout(resolve, 1600)));
    expect(screen.queryByRole('heading', { name: title })).toBeNull();
    }, 15_000);

  it('closes on Not now, and says nothing when no freeze was spent', async () => {
    client({ ...STREAK, lastActiveOn: '2026-10-27', freezeUsedOn: '2026-10-27', freezeProgress: 4, sessionsPerFreeze: 5 });
    renderWithProviders(<LearnScreen />);
    expect(await screen.findByText('One more lesson earns another freeze.', {}, { timeout: 3000 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(screen.queryByText('One more lesson earns another freeze.')).toBeNull());
    expect(navigation.navigate).not.toHaveBeenCalled();

    cleanup();
    localStorage.clear();
    client();
    renderWithProviders(<LearnScreen />);
    await screen.findByRole('button', { name: 'Chapter 1 trophy, not earned yet' });
    await act(async () => new Promise((resolve) => setTimeout(resolve, 1600)));
    expect(screen.queryByRole('button', { name: 'Start a lesson' })).toBeNull();
  }, 15_000);

  it('reads the course and the streak again when pulled down', async () => {
    client();
    renderWithProviders(<LearnScreen />);
    await screen.findByRole('button', { name: 'Chapter 1 trophy, not earned yet' });
    await screen.findByRole('button', { name: 'Streak: 6 days' });
    const count = (path: string) => (testAuth.client as ReturnType<typeof fakeClient>).calls.filter((c) => c.path === path).length;
    const before = { map: count('/courses/c1/map'), me: count('/me') };
    fireEvent.click(screen.getByRole('button', { name: 'Pull to refresh' }));
    await waitFor(() => expect(count('/courses/c1/map')).toBe(before.map + 1));
    await waitFor(() => expect(count('/me')).toBe(before.me + 1));
  });

  /* A tab switch keeps what was just read; a page closed over the tabs (a lesson) or half a minute gone reads it again. */
  it('keeps the course and the bar over a quick tab switch, and reads them again back from a lesson', async () => {
    client();
    renderWithProviders(<LearnScreen />);
    await screen.findByRole('button', { name: 'Chapter 1 trophy, not earned yet' });
    await screen.findByRole('button', { name: 'Streak: 6 days' });
    const paths = ['/courses', '/courses/c1/map', '/practice/due', '/me', '/me/daily-goal', '/me/wallet'];
    const asked = () => paths.map((path) => (testAuth.client as ReturnType<typeof fakeClient>).calls.filter((c) => c.path === path).length);
    const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    await settle();
    const first = asked();
    expect(first).toEqual([1, 1, 1, 1, 1, 1]);

    act(() => refocus());
    await settle();
    expect(asked()).toEqual(first);

    act(() => backFromPage());
    await waitFor(() => expect(asked()).toEqual([2, 2, 2, 2, 2, 2]));
    await settle();

    vi.setSystemTime(Date.now() + TAB_REUSE_MS);
    act(() => refocus());
    await waitFor(() => expect(asked()).toEqual([3, 3, 3, 3, 3, 3]));
  });

  it('shows the goal a road sealed as Learn opens has set, on its card and in the corner, though the bar read the old one', async () => {
    const before = testAuth.user;
    testAuth.user = { ...before, road: { name: 'Rojîn', title: null, dialect: 'kmr', for: 'family', level: 'some', when: null, sealedAt: '2026-12-04T10:00:00Z' } };
    let goal: GoalOption = 20;
    const status = (): DailyGoalStatus => ({ goal, effectiveGoal: goal, earnedXp: 0, progress: 0, completed: false });
    try {
      client(STREAK, undefined, { 'GET /me/daily-goal': () => ok(status()) });
      renderWithProviders(<LearnScreen />);
      expect((await screen.findByTestId('learn-road')).textContent).toContain('Two lessons a day');
      expect(screen.getByRole('button', { name: '0 of 20 XP today' })).toBeTruthy();
      // The kept road is sealed to the new account, and its goal with it.
      goal = 30;
      await act(async () => noteRoadSealed(status()));
      await waitFor(() => expect(screen.getByTestId('learn-road').textContent).toContain('Three lessons a day'));
      expect(await screen.findByRole('button', { name: '0 of 30 XP today' })).toBeTruthy();
    } finally {
      testAuth.user = before;
      takeRoadSealed();
    }
  });

  it('shows the Zêr a daily reward claimed on Home brings, in the corner at once', async () => {
    let zer = 1240;
    client(STREAK, undefined, {
      'GET /me/wallet': () => ok({ balances: { zer } }),
      [TODAY_PATH]: ok(fourDayView({ daily: { canClaim: true, learnedToday: true, claimableDay: 3, reward: 15, cycleDay: 2 } })),
      'POST /rewards/daily/claim': () => {
        zer += 15;
        return ok({ reward: 15, cycleDay: 3 });
      },
    });
    renderWithProviders(
      <>
        <LearnScreen />
        <HomeDay />
      </>,
    );
    expect(await screen.findByRole('button', { name: '1,240 Zêr. Open the shop' })).toBeTruthy();
    // Home's row offers the Zêr as its one step, and its Claim opens the day's sheet with the daily view's own.
    fireEvent.click(await screen.findByTestId('today-row-step'));
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Claim' })).toHaveLength(2));
    fireEvent.click(screen.getAllByRole('button', { name: 'Claim' }).at(-1)!);
    expect(await screen.findByRole('button', { name: '1,255 Zêr. Open the shop' })).toBeTruthy();
  });
});
