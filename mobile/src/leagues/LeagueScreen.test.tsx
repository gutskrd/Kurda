// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Alert } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PEEK_POP, type LeagueView } from '@kurda/shared';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { navigation } from '../play/testing/navigation';
import { characterLayers } from '../characters/layers';
import { sameIds } from '../reports/testing/sameIds';
import { LeagueScreen } from './LeagueScreen';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
// The pull to refresh as a button: the web's control has nothing to pull.
vi.mock('../net/usePullRefresh', () => import('../net/testing/pullRefresh'));

type Button = { text: string; style?: string; onPress?: () => void };

const week = (over: Partial<LeagueView> = {}): LeagueView => ({
  mode: 'league',
  optedOut: false,
  joined: true,
  tier: 'cem',
  weekKey: '2026-W43',
  endsAt: new Date(Date.now() + 2.5 * 86_400_000).toISOString(),
  weeklyXp: 140,
  goalXp: 200,
  goalMet: false,
  safe: false,
  rank: 2,
  groupSize: 2,
  promoteCount: 1,
  demoteCount: 0,
  standings: [
    { userId: 'u1', username: 'azad', weeklyXp: 300, rank: 1, isSelf: false, tier: 'cem', zone: 'promotion' },
    { userId: 'me', username: 'rojda', weeklyXp: 140, rank: 2, isSelf: true, tier: 'cem', zone: 'stay' },
  ],
  lastWeek: null,
  recentWeeks: [],
  ...over,
});

/** The drawings on screen now. */
const drawn = (): string[] => [...document.querySelectorAll('svg[data-markup]')].map((el) => el.getAttribute('data-markup') ?? '');

afterEach(() => {
  cleanup();
  navigation.navigate.mockClear();
  vi.restoreAllMocks();
});

describe('the league page', () => {
  it('names the league, says the days left, and shows the whole ladder: behind, yours, ahead', async () => {
    testAuth.client = fakeClient({ 'GET /me/league': ok(week()) });
    renderWithProviders(<LeagueScreen onExit={() => undefined} />);
    expect(await screen.findByRole('heading', { name: 'Çem League' })).toBeTruthy();
    expect(screen.getByText('2 days left')).toBeTruthy();
    expect(screen.getByRole('img', { name: /^Dilop League.*, reached$/ })).toBeTruthy();
    expect(screen.getByRole('img', { name: /^Kanî League.*, reached$/ })).toBeTruthy();
    expect(screen.getByRole('img', { name: /^Çem League.*, your league$/ })).toBeTruthy();
    expect(screen.getAllByRole('img', { name: /, still ahead$/ })).toHaveLength(3);
    // The group, with you in it.
    expect(screen.getByText('azad')).toBeTruthy();
    expect(screen.queryByText('Your week starts with a lesson')).toBeNull();
  });

  it('opens someone’s profile from their row, and not from your own or a nameless one', async () => {
    const nameless = { userId: null, username: null, weeklyXp: 90, rank: 3, isSelf: false, tier: 'cem' as const, zone: 'stay' as const };
    testAuth.client = fakeClient({ 'GET /me/league': ok(week({ groupSize: 3, standings: [...week().standings, nameless] })) });
    renderWithProviders(<LeagueScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /^#1, azad/ }));
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u1' });
    expect(screen.queryByRole('button', { name: /^#2, / })).toBeNull();
    expect(screen.queryByRole('button', { name: /^#3, / })).toBeNull();
  });

  it('before the week’s first lesson, Hevalo rests and the lesson starts the week', async () => {
    testAuth.client = fakeClient({ 'GET /me/league': ok(week({ joined: false, weeklyXp: 0, standings: [], groupSize: 0, rank: 0 })) });
    renderWithProviders(<LeagueScreen onExit={() => undefined} />);
    expect(await screen.findByText('Your week starts with a lesson')).toBeTruthy();
    // His head through the page, not the whole of him, and asleep.
    const peek = screen.getByTestId('hevalo-peek');
    expect(within(peek).getByRole('img', { name: 'Hevalo is resting' })).toBeTruthy();
    expect(screen.getAllByRole('img', { name: /^Hevalo/ })).toHaveLength(1);
    const head = sameIds(characterLayers('hevalo', 'head'));
    expect(drawn()).toContain(head.eyes.closed);
    expect(drawn()).not.toContain(sameIds(characterLayers('hevalo', 'full')).body);
    expect(within(peek).getAllByText('z').length).toBeGreaterThan(0);
    // Past the moment a peek would cheer, he sleeps on.
    await act(() => new Promise((r) => setTimeout(r, PEEK_POP.delayMs + PEEK_POP.ms + 200)));
    expect(drawn()).toContain(head.eyes.closed);
    expect(drawn()).not.toContain(head.eyes.happy);
    // One line under him, and the way in.
    expect(screen.getByText('Your week starts with a lesson')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start a lesson' }));
    expect(navigation.popTo).toHaveBeenCalledWith('Tabs', { screen: 'Learn', params: { view: 'lessons' } });
  });

  it('leaves the leagues from a button at the end, asked once and plainly, and shows your own week after', async () => {
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    let left = false;
    const client = fakeClient({
      'GET /me/league': () => ok(left ? week({ mode: 'personal', optedOut: true, joined: false, standings: [] }) : week()),
      'PATCH /me': () => {
        left = true;
        return ok({});
      },
    });
    testAuth.client = client;
    renderWithProviders(<LeagueScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Leave weekly leagues' }));
    const [title, body, buttons] = alert.mock.calls[0] as [string, string, Button[]];
    expect(title).toBe('Leave the weekly leagues?');
    expect(body).toMatch(/join again any time/);
    // Cancel and Leave, neither one painted as the one to choose.
    expect(buttons.map((b) => [b.text, b.style])).toEqual([
      ['Cancel', 'cancel'],
      ['Leave', undefined],
    ]);
    await act(async () => buttons[1]!.onPress?.());
    expect(client.calls.find((c) => c.method === 'PATCH')).toEqual({ method: 'PATCH', path: '/me', body: { leaguesEnabled: false } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Join the leagues' })).toBeTruthy());
  });

  it('reads the week again when pulled down', async () => {
    const client = fakeClient({ 'GET /me/league': ok(week()) });
    testAuth.client = client;
    renderWithProviders(<LeagueScreen onExit={() => undefined} />);
    await screen.findByRole('heading', { name: 'Çem League' });
    const count = () => client.calls.filter((c) => c.path === '/me/league').length;
    const before = count();
    fireEvent.click(screen.getByTestId('pull-to-refresh'));
    await waitFor(() => expect(count()).toBe(before + 1));
  });
});
