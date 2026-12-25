// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LeagueStandingRow, LeagueView, LeagueZone } from '@kurda/shared';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { navigation } from '../play/testing/navigation';
import { RankingsScreen } from './RankingsScreen';
import { reachEnd } from '../testing/lists';
import { accountChanged } from '../auth/accountReset';
import { hostActions, type SheetAction } from '../theme/actionSheet';
import { SpanSwitch } from './Stage';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));

/**
 * Rankings: this week in the reader's own league, or this season and all time against everyone; the first three on the
 * podium, everybody after them a card, your place pinned until a page reaches it, and the tables' states.
 */

const member = (rank: number, username: string, weeklyXp: number, zone: LeagueZone): LeagueStandingRow => ({
  userId: `u${rank}`,
  username,
  avatarUrl: null,
  weeklyXp,
  rank,
  isSelf: false,
  tier: 'cem',
  zone,
});

const week = (over: Partial<LeagueView> = {}): LeagueView => ({
  mode: 'league',
  optedOut: false,
  joined: true,
  tier: 'cem',
  weekKey: '2026-W45',
  endsAt: new Date(Date.now() + 2.5 * 86_400_000).toISOString(),
  weeklyXp: 140,
  goalXp: 200,
  goalMet: false,
  safe: false,
  rank: 2,
  groupSize: 20,
  promoteCount: 5,
  demoteCount: 3,
  standings: [
    member(1, 'baran', 300, 'promotion'),
    { userId: 'me', username: 'rojda', avatarUrl: null, weeklyXp: 140, rank: 2, isSelf: true, tier: 'cem', zone: 'promotion' },
    member(3, 'azad', 120, 'promotion'),
    member(4, 'narin', 90, 'promotion'),
    member(5, 'zelal', 60, 'stay'),
    { ...member(6, 'x', 20, 'demotion'), userId: null, username: null },
  ],
  lastWeek: null,
  recentWeeks: [],
  ...over,
});

const entry = (i: number, username: string, score: number, rank = i) => ({ userId: `p${i}`, username, score, rank, avatarUrl: null });
const page = (type: string, offset: number, scope = 'global') => `GET /leaderboards/${type}?scope=${scope}&limit=25&offset=${offset}`;

const XP = { type: 'weekly_xp', scope: 'global', top: [entry(1, 'baran', 300)], total: 1, me: null };
const ALL_TIME = { type: 'all_time_xp', scope: 'global', top: [entry(1, 'nazdar', 48_000), entry(2, 'baran', 12_500)], total: 2, me: null, depth: 1000 };
/** Four people, two tied for second and the reader fourth, on a board that stops at four. */
const SEASON = {
  type: 'season_xp',
  scope: 'global',
  top: [entry(1, 'dilan', 900), entry(2, 'azad', 500), entry(3, 'rojin', 500, 2), { userId: 'me', username: 'rojda', score: 100, rank: 4, avatarUrl: null }],
  total: 4,
  me: { rank: 4, score: 100 },
  depth: 4,
};
const FIRST = {
  type: 'season_xp',
  scope: 'global',
  top: Array.from({ length: 25 }, (_, i) => entry(i + 1, `xp${i + 1}`, 1000 - i)),
  total: 26,
  me: { rank: null, score: 35 },
  depth: 1000,
};
const REST = { ...FIRST, top: [entry(26, 'xp26', 40)] };

/** Turns to whose table is shown, as a tap on it in the menu the pill opens. */
function compareWith(label: string): SheetAction[] {
  const actions: SheetAction[] = [];
  const stop = hostActions((request) => actions.push(...request.actions));
  fireEvent.click(screen.getByTestId('rankings-table'));
  act(() => actions.find((a) => a.label === label)!.onPress());
  stop();
  return actions;
}

const asked = (client: ReturnType<typeof fakeClient>) => client.calls.map((c) => `${c.method} ${c.path}`);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  // What a board showed is kept for the next time it is opened.
  act(() => accountChanged());
  navigation.navigate.mockClear();
  vi.restoreAllMocks();
});

describe('this week in the league', () => {
  it('opens on the group: the league by name, how to move up, the days left, three on the podium and the rest on cards', async () => {
    const client = fakeClient({ 'GET /me/league': ok(week()) });
    testAuth.client = client;
    renderWithProviders(<RankingsScreen onExit={() => undefined} />);
    expect(await screen.findByText('Çem League')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'This week' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('button', { name: 'Who to compare with: My league' })).toBeTruthy();
    expect(screen.getByText('The top 5 with 200 XP or more move up.')).toBeTruthy();
    expect(screen.getByText('2 days left')).toBeTruthy();

    const podium = within(screen.getByTestId('rankings-podium'));
    expect(podium.getByLabelText('#1, baran, 300 XP, Moving up')).toBeTruthy();
    expect(podium.getByLabelText('#2, You, 140 XP, Moving up')).toBeTruthy();
    expect(podium.getByLabelText('#3, azad, 120 XP, Moving up')).toBeTruthy();
    expect(podium.queryByLabelText(/narin/)).toBeNull();
    // Everybody after them once, with the lines the group is crossed at.
    expect(screen.getByLabelText('#4, narin, 90 XP, Moving up')).toBeTruthy();
    expect(screen.getByLabelText('#5, zelal, 60 XP')).toBeTruthy();
    expect(screen.getByLabelText('Moving up')).toBeTruthy();
    expect(screen.getByLabelText('Moving down')).toBeTruthy();
    // The group arrives whole; no board is asked for, and you stand on the podium rather than at the foot.
    expect(asked(client).filter((path) => path.includes('leaderboards'))).toEqual([]);
    expect(screen.queryByTestId('rankings-pinned')).toBeNull();
  });

  it('opens the whole league from its emblem, and a profile from the podium or a card but not from a nameless one', async () => {
    testAuth.client = fakeClient({ 'GET /me/league': ok(week()) });
    renderWithProviders(<RankingsScreen onExit={() => undefined} />);
    await screen.findByText('Çem League');
    fireEvent.click(screen.getByRole('button', { name: /^Çem League/ }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('LeagueTable');
    fireEvent.click(screen.getByRole('button', { name: /^#1, baran/ }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('UserProfile', { userId: 'u1' });
    fireEvent.click(screen.getByRole('button', { name: /^#5, zelal/ }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('UserProfile', { userId: 'u5' });
    expect(screen.queryByRole('button', { name: /^#6, / })).toBeNull();
    expect(screen.queryByRole('button', { name: /^#2, / })).toBeNull();
  });

  it('before the week’s first lesson says so, with the way to it and the steps empty', async () => {
    testAuth.client = fakeClient({ 'GET /me/league': ok(week({ joined: false, weeklyXp: 0, rank: 0, groupSize: 0, standings: [] })) });
    renderWithProviders(<RankingsScreen onExit={() => undefined} />);
    expect(await screen.findByText('Your week starts with a lesson')).toBeTruthy();
    expect(screen.queryByText(/move up/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start a lesson' }));
    expect(navigation.popTo).toHaveBeenCalledWith('Tabs', { screen: 'Learn', params: { view: 'lessons' } });
  });

  it('says when the league cannot be read, and brings it on Try again', async () => {
    let up = false;
    testAuth.client = fakeClient({ 'GET /me/league': () => (up ? ok(week()) : fail({ status: 500, kind: 'server' })) });
    renderWithProviders(<RankingsScreen onExit={() => undefined} />);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    up = true;
    fireEvent.click(retry);
    expect(await screen.findByLabelText('#1, baran, 300 XP, Moving up')).toBeTruthy();
  });

  it('compares someone out of the leagues with everyone, and leads to their own week', async () => {
    testAuth.client = fakeClient({ 'GET /me/league': ok(week({ mode: 'personal', optedOut: true, standings: [] })), [page('weekly_xp', 0)]: ok(XP) });
    renderWithProviders(<RankingsScreen onExit={() => undefined} />);
    expect(await screen.findByLabelText('#1, baran, 300 XP')).toBeTruthy();
    expect(screen.queryByText('Çem League')).toBeNull();
    expect(compareWith('Global').map((a) => a.label)).toEqual(['Friends', 'Global', 'My country']);
    const card = screen.getByTestId('league-card');
    expect(within(card).getByText('140 / 200 XP')).toBeTruthy();
    fireEvent.click(card);
    expect(navigation.navigate).toHaveBeenLastCalledWith('LeagueTable');
  });
});

describe('the boards', () => {
  it('turns to all time against everyone, without the week’s league, and back to it', async () => {
    const client = fakeClient({ 'GET /me/league': ok(week()), [page('all_time_xp', 0)]: ok(ALL_TIME) });
    testAuth.client = client;
    renderWithProviders(<RankingsScreen onExit={() => undefined} />);
    await screen.findByText('Çem League');
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }));
    expect(await screen.findByLabelText('#1, nazdar, 48,000 XP')).toBeTruthy();
    expect(asked(client)).toContain(page('all_time_xp', 0));
    expect(screen.queryByText('Çem League')).toBeNull();
    expect(screen.getByRole('button', { name: 'Who to compare with: Global' })).toBeTruthy();
    // The league is this week’s, so it comes back with the week.
    fireEvent.click(screen.getByRole('radio', { name: 'This week' }));
    expect(await screen.findByText('Çem League')).toBeTruthy();
  });

  it('turns to this season: its dates, its own board, a tie on steps of one height and you where you are', async () => {
    const client = fakeClient({ 'GET /me/league': ok(week()), [page('season_xp', 0)]: ok(SEASON) });
    testAuth.client = client;
    renderWithProviders(<RankingsScreen onExit={() => undefined} />);
    await screen.findByText('Çem League');
    expect(screen.queryByTestId('rankings-season')).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'This season' }));
    const podium = within(screen.getByTestId('rankings-podium'));
    expect(await podium.findByLabelText('#1, dilan, 900 XP')).toBeTruthy();
    expect(asked(client)).toContain(page('season_xp', 0));
    expect(screen.getByTestId('rankings-season')).toBeTruthy();
    // The tie shares second, and the place after it is fourth.
    expect(podium.getByLabelText('#2, azad, 500 XP')).toBeTruthy();
    expect(podium.getByLabelText('#2, rojin, 500 XP')).toBeTruthy();
    expect(podium.getAllByText('2')).toHaveLength(2);
    // You are on this page, so you are picked out where you are rather than pinned below it too.
    expect(screen.getAllByLabelText('#4, You, 100 XP')).toHaveLength(1);
    expect(screen.queryByTestId('rankings-pinned')).toBeNull();
    // The board stops at its depth and reached it, and says so.
    expect(screen.getByText('The top 4, from most to least.')).toBeTruthy();
  });

  it('shows a board seen before at once, while it is brought up to date', async () => {
    let score = 900;
    testAuth.client = fakeClient({
      'GET /me/league': ok(week()),
      [page('season_xp', 0)]: () => ok({ ...SEASON, top: [entry(1, 'dilan', score)], total: 1 }),
      [page('all_time_xp', 0)]: ok(ALL_TIME),
    });
    renderWithProviders(<RankingsScreen span="season" onExit={() => undefined} />);
    expect(await screen.findByLabelText('#1, dilan, 900 XP')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }));
    expect(await screen.findByLabelText('#1, nazdar, 48,000 XP')).toBeTruthy();
    score = 920;
    fireEvent.click(screen.getByRole('radio', { name: 'This season' }));
    expect(screen.getByLabelText('#1, dilan, 900 XP')).toBeTruthy();
    expect(await screen.findByLabelText('#1, dilan, 920 XP')).toBeTruthy();
  });

  it('asks for a country before comparing within it, with the way to say one', async () => {
    testAuth.client = fakeClient({ 'GET /me/league': ok(week()), [page('season_xp', 0)]: ok(SEASON), [page('season_xp', 0, 'country')]: ok({ ...SEASON, scope: 'country', top: [], total: 0, me: null, country: null }) });
    renderWithProviders(<RankingsScreen span="season" onExit={() => undefined} />);
    await screen.findByLabelText('#1, dilan, 900 XP');
    compareWith('My country');
    expect(await screen.findByText('No country set')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('EditProfile');
  });

  it('opens where a link says', async () => {
    const client = fakeClient({ 'GET /me/league': ok(week()), [page('season_xp', 0)]: ok(SEASON) });
    testAuth.client = client;
    renderWithProviders(<RankingsScreen span="season" onExit={() => undefined} />);
    expect(await screen.findByLabelText('#1, dilan, 900 XP')).toBeTruthy();
    expect(asked(client)).not.toContain(page('weekly_xp', 0));
  });

  it('compares you with your friends when asked, and keeps to them as the time turns', async () => {
    const nobody = { ...XP, scope: 'friends', top: [], total: 0 };
    const client = fakeClient({
      'GET /me/league': ok(week()),
      [page('weekly_xp', 0, 'friends')]: ok(nobody),
      [page('all_time_xp', 0, 'friends')]: ok({ ...ALL_TIME, scope: 'friends' }),
    });
    testAuth.client = client;
    renderWithProviders(<RankingsScreen onExit={() => undefined} />);
    await screen.findByText('Çem League');
    expect(compareWith('Friends').map((a) => [a.label, a.checked])).toEqual([
      ['My league', true],
      ['Friends', false],
      ['Global', false],
      ['My country', false],
    ]);
    expect(await screen.findByText('No ranked friends yet')).toBeTruthy();
    expect(asked(client)).toContain(page('weekly_xp', 0, 'friends'));
    fireEvent.click(screen.getByRole('button', { name: 'Find friends' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Search');
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }));
    expect(await screen.findByLabelText('#1, nazdar, 48,000 XP')).toBeTruthy();
    expect(asked(client)).toContain(page('all_time_xp', 0, 'friends'));
  });
});

describe('a board read a page at a time', () => {
  it('pins your own XP below a page that does not reach you, and brings the next page as its end nears', async () => {
    const client = fakeClient({ 'GET /me/league': ok(week()), [page('season_xp', 0)]: ok(FIRST), [page('season_xp', 25)]: ok(REST) });
    testAuth.client = client;
    renderWithProviders(<RankingsScreen span="season" onExit={() => undefined} />);

    // Below the cut of a board of a thousand: your XP, a dash for the place, and why.
    expect(await screen.findByLabelText('You, 35 XP, Not in the top 1,000 yet.')).toBeTruthy();
    expect(within(screen.getByTestId('rankings-pinned')).getByText('Not in the top 1,000 yet.')).toBeTruthy();
    expect(screen.getByLabelText('#2, xp2, 999 XP')).toBeTruthy();
    expect(asked(client)).not.toContain(page('season_xp', 25));

    await reachEnd('rankings-list', () => asked(client).includes(page('season_xp', 25)));
    // The page is added to the one shown, not put in its place, and nothing more is asked for.
    expect(await screen.findByLabelText('#26, xp26, 40 XP')).toBeTruthy();
    expect(screen.getByLabelText('#2, xp2, 999 XP')).toBeTruthy();
    expect(asked(client).filter((path) => path.includes('season_xp'))).toHaveLength(2);
  });

  it('says when a page did not come, and brings it on Try again', async () => {
    let up = false;
    testAuth.client = fakeClient({
      'GET /me/league': ok(week()),
      [page('season_xp', 0)]: ok(FIRST),
      [page('season_xp', 25)]: () => (up ? ok(REST) : fail({ status: 500, kind: 'server' })),
    });
    renderWithProviders(<RankingsScreen span="season" onExit={() => undefined} />);
    await screen.findByLabelText('#2, xp2, 999 XP');
    await reachEnd('rankings-list', () => screen.queryByTestId('page-failed') !== null);
    up = true;
    fireEvent.click(screen.getByTestId('page-retry'));
    expect(await screen.findByLabelText('#26, xp26, 40 XP')).toBeTruthy();
  });

  it('says when nobody is on it, and offers to try again when it cannot be read', async () => {
    let up = false;
    testAuth.client = fakeClient({
      'GET /me/league': ok(week()),
      [page('season_xp', 0)]: () => (up ? ok({ ...SEASON, top: [], total: 0, me: null }) : fail({ status: 500, kind: 'server' })),
    });
    renderWithProviders(<RankingsScreen span="season" onExit={() => undefined} />);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    up = true;
    fireEvent.click(retry);
    expect(await screen.findByText('No rankings yet')).toBeTruthy();
    expect(screen.getByText('Once learners start earning XP, the rankings will fill up here.')).toBeTruthy();
  });
});

describe('the time XP is counted over', () => {
  it('is one choice of three, read out as a group, with the chosen one checked', () => {
    const onChange = vi.fn();
    renderWithProviders(<SpanSwitch value="season" onChange={onChange} />);
    expect(screen.getByRole('radiogroup', { name: 'Period' })).toBeTruthy();
    expect(screen.getAllByRole('radio').map((r) => [r.getAttribute('aria-label'), r.getAttribute('aria-checked')])).toEqual([
      ['This week', 'false'],
      ['This season', 'true'],
      ['All time', 'false'],
    ]);
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }));
    expect(onChange).toHaveBeenCalledWith('all');
  });

  // A long name in a third of a 360-point phone takes a second line, never an ellipsis.
  it('lets a long name take a second line rather than cutting it short', () => {
    renderWithProviders(<SpanSwitch value="week" onChange={() => undefined} />);
    for (const name of ['This week', 'This season', 'All time']) {
      const label = within(screen.getByRole('radio', { name })).getByText(name);
      expect(getComputedStyle(label).whiteSpace).not.toBe('nowrap');
      expect(getComputedStyle(label).textAlign).toBe('center');
    }
  });

  it('names the season’s first and last day, and how long it still runs', async () => {
    testAuth.client = fakeClient({ 'GET /me/league': ok(week()), [page('season_xp', 0)]: ok(SEASON) });
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-25T12:00:00Z') });
    for (const [day, left] of [
      ['2026-12-25', '9 days left'],
      ['2027-01-02', '1 day left'],
      ['2027-01-03', 'Last day'],
    ] as const) {
      vi.setSystemTime(new Date(`${day}T12:00:00Z`));
      const { unmount } = renderWithProviders(<RankingsScreen span="season" onExit={() => undefined} />);
      expect((await screen.findByTestId('rankings-season')).textContent).toBe('October 5 – January 3');
      expect(screen.getByText(left)).toBeTruthy();
      unmount();
    }
  });
});
