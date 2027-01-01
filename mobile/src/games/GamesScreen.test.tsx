// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
// The pull to refresh as a button: the web's control has nothing to pull.
vi.mock('../net/usePullRefresh', () => import('../net/testing/pullRefresh'));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation, refocus } from '../play/testing/navigation';
import { forgetListing, setListsUpcomingGames } from './learnGames';
import { forgetLastLetterAvailability } from '../lastletter/availability';
import { resetCourseDialect } from '../learn/courseDialect';
import { GAME_CARDS } from './gameCards';
import { joined } from '../play/joining';
import { featuredCard } from './gameCards';
import { GamesScreen } from './GamesScreen';
import { onHaptic, resetHaptics } from '../feedback/haptics';

patchReactNativeWeb({ reduceMotion: true });

const base = {
  'GET /play/invites': ok({ incoming: [], outgoing: [] }),
};

const game = (id: string, available = true) => ({ id, available, difficulties: available ? ['beginner'] : [], levels: {}, levelled: true, minimum: 6 });
const availability = (games: Array<ReturnType<typeof game>>) => ok({ dialect: 'kmr', games });

/** The list, once the answer about the learning games has arrived and been drawn. */
async function settled(client: ReturnType<typeof fakeClient>): Promise<void> {
  expect(await screen.findByTestId('ring-wordle')).toBeTruthy();
  await waitFor(() => expect(client.calls.some((c) => c.path.startsWith('/games/availability'))).toBe(true));
  await new Promise((resolve) => setTimeout(resolve, 20));
}

/** The featured game changes daily. Each test is pinned to a day when the race is featured, so the ring starts on it. */
const A_DAY_THE_RACE_IS_FEATURED = 2 * 86_400_000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(A_DAY_THE_RACE_IS_FEATURED);
  localStorage.clear();
  forgetListing();
  resetCourseDialect();
  setListsUpcomingGames(false);
  navigation.navigate.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/* Joining from an invite opens the lobby at once, and its first read waits for the accept already under way (play/joining.ts). */
describe('an invite on the Games screen', () => {
  const invite = {
    id: 'inv1',
    game: 'wordle-battle',
    lobbyId: 'b7',
    status: 'pending',
    from: { name: 'azad', avatarUrl: null },
    summary: {},
    rematch: false,
    createdAt: new Date(A_DAY_THE_RACE_IS_FEATURED - 10_000).toISOString(),
    expiresAt: new Date(A_DAY_THE_RACE_IS_FEATURED + 100_000).toISOString(),
  };

  it('opens the lobby at once, before the server has answered, and holds the lobby’s first read until it has', async () => {
    let accepted: (r: unknown) => void = () => undefined;
    const client = fakeClient({
      ...base,
      'GET /play/invites': ok({ incoming: [invite], outgoing: [] }),
      'POST /play/invites/inv1/accept': () => new Promise((resolve) => (accepted = resolve)),
    } as never);
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /azad/ }));
    // The lobby is asked for in the same breath as the accept is sent.
    expect(navigation.navigate).toHaveBeenCalledWith('WordleBattle', { id: 'b7' });
    expect(client.calls.some((c) => c.path === '/play/invites/inv1/accept')).toBe(true);
    // Somebody not in it yet would be refused the lobby: its read waits.
    let read = false;
    void joined('b7').then(() => (read = true));
    await Promise.resolve();
    expect(read).toBe(false);
    accepted(ok({ game: 'wordle-battle', lobbyId: 'b7' }));
    await joined('b7');
    expect(read).toBe(true);
  });
});

describe('the games list', () => {
  /* Games reloads on pull to refresh, as Lessons and Stories do, so a fresh invite does not wait for a tab change. */
  it('reads the invites again when pulled down, and shows an invite that has come since', async () => {
    let incoming: unknown[] = [];
    const client = fakeClient({ ...base, 'GET /play/invites': () => ok({ incoming, outgoing: [] }) } as never);
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    await settled(client);
    const count = (path: string) => client.calls.filter((call) => call.path === path).length;
    const before = count('/play/invites');
    expect(screen.queryByRole('button', { name: /azad/ })).toBeNull();
    incoming = [
      {
        id: 'inv2',
        game: 'wordle-battle',
        lobbyId: 'b8',
        status: 'pending',
        from: { name: 'azad', avatarUrl: null },
        summary: {},
        rematch: false,
        createdAt: new Date(A_DAY_THE_RACE_IS_FEATURED - 10_000).toISOString(),
        expiresAt: new Date(A_DAY_THE_RACE_IS_FEATURED + 100_000).toISOString(),
      },
    ];
    fireEvent.click(screen.getByTestId('pull-to-refresh'));
    expect(await screen.findByRole('button', { name: /azad/ })).toBeTruthy();
    expect(count('/play/invites')).toBe(before + 1);
    expect(count('/ranks/me')).toBe(0);
  });

  it('adds a learning game as a stamp like the others once it can be played, one tap to open', async () => {
    testAuth.client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': availability([game('memory-thief')]) });
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('ring-memory-thief')).toBeTruthy();
    // Turned to the front from the row of covers, its one way in is under the ring.
    fireEvent.click(screen.getByTestId('pick-memory-thief'));
    const play = await screen.findByTestId('game-memory-thief');
    expect(play.getAttribute('aria-label')).toBe('Dizê Bîrê, Play');
    fireEvent.click(play);
    expect(navigation.navigate).toHaveBeenCalledWith('MemoryThief');
    expect(screen.getByTestId('ring-wordle')).toBeTruthy();
  });

  it('says the learning games could not be read, and asks again on coming back and when pulled down', async () => {
    let reachable = false;
    const offline = fail({ kind: 'network', status: undefined });
    const client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': () => (reachable ? availability([game('memory-thief')]) : offline) });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    const said = 'Couldn’t load this';
    expect(await screen.findByText(said)).toBeTruthy();
    const asked = () => client.calls.filter((c) => c.path === '/games/availability?dialect=kmr').length;
    const before = asked();
    refocus();
    await waitFor(() => expect(asked()).toBe(before + 1));
    reachable = true;
    fireEvent.click(screen.getByTestId('pull-to-refresh'));
    expect(await screen.findByTestId('ring-memory-thief')).toBeTruthy();
    expect(screen.queryByText(said)).toBeNull();
  });

  it('leaves it out while there is not enough approved content: the phone lists what can be played', async () => {
    const client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': availability([game('memory-thief', false)]) });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    await settled(client);
    expect(screen.queryByTestId('ring-memory-thief')).toBeNull();
    expect(screen.queryByTestId('game-memory-thief')).toBeNull();
  });

  it('can show it as coming soon instead, and does not open it', async () => {
    setListsUpcomingGames(true);
    const client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': availability([game('memory-thief', false)]) });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('ring-wordle')).toBeTruthy();
    // Named under the stamps, and nothing to press.
    const card = await screen.findByTestId('game-memory-thief');
    expect(card.getAttribute('aria-label')).toBe('Dizê Bîrê, Coming soon');
    expect(card.getAttribute('role')).not.toBe('button');
    fireEvent.click(card);
    expect(navigation.navigate).not.toHaveBeenCalledWith('MemoryThief');
  });

  it('lists Tîpa Dawî where its dictionary can check words in the learner’s Kurdish, and only there', async () => {
    forgetLastLetterAvailability();
    testAuth.client = fakeClient({
      ...base,
      'GET /games/availability?dialect=kmr': availability([game('memory-thief')]),
      'GET /mp/last-letter/availability': ok({ dialects: [{ dialect: 'kmr', group: true, solo: false }] }),
    });
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('pick-last-letter'));
    fireEvent.click(await screen.findByTestId('game-last-letter'));
    expect(navigation.navigate).toHaveBeenCalledWith('LastLetter');
    cleanup();
    navigation.navigate.mockClear();
    forgetLastLetterAvailability();
    testAuth.client = fakeClient({
      ...base,
      'GET /games/availability?dialect=kmr': availability([game('memory-thief')]),
      'GET /mp/last-letter/availability': ok({ dialects: [{ dialect: 'kmr', group: false, solo: false }] }),
    });
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('ring-memory-thief')).toBeTruthy();
    expect(screen.queryByTestId('ring-last-letter')).toBeNull();
  });

  it('lists a guest’s games without asking where The Last Letter is played, since the server keeps that to accounts', async () => {
    forgetLastLetterAvailability();
    const before = testAuth.user;
    testAuth.user = { ...before, guest: true };
    try {
      const client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': availability([game('memory-thief')]) });
      testAuth.client = client;
      renderWithProviders(<GamesScreen onExit={() => undefined} />);
      expect(await screen.findByTestId('ring-memory-thief')).toBeTruthy();
      expect(screen.queryByTestId('ring-last-letter')).toBeNull();
      expect(client.calls.some((c) => c.path.startsWith('/mp/'))).toBe(false);
    } finally {
      testAuth.user = before;
    }
  });

  /*
   * Retired games (Don't Say the Word!, Kurdish Bluff, The Village, What Would You Say?) get no card, whatever
   * the server says and even with coming-soon cards on.
   */
  it('has no card for a game that was retired, whatever the server says of it', async () => {
    setListsUpcomingGames(true);
    const client = fakeClient({
      ...base,
      'GET /games/availability?dialect=kmr': availability([game('memory-thief'), game('dont-say'), game('bluff'), game('kingdom'), game('what-would-you-say')]),
    });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    await settled(client);
    expect(screen.getByTestId('ring-memory-thief')).toBeTruthy();
    for (const id of ['dont-say', 'bluff', 'kingdom', 'what-would-you-say']) {
      expect(screen.queryByTestId(`ring-${id}`), id).toBeNull();
      expect(screen.queryByTestId(`game-${id}`), id).toBeNull();
    }
    for (const name of ['Don’t Say the Word!', 'Kurdish Bluff', 'The Village', 'What Would You Say?']) expect(screen.queryByText(name), name).toBeNull();
    expect(GAME_CARDS.flatMap((c) => c.ways.map((w) => w.key))).toEqual(['wordle', 'battle', 'rhyme', 'rhymeMatch', 'race', 'colouring']);
  });

  it('calls a game by its Kurmancî name and says what the name means under it; Peyvok means only itself', async () => {
    const client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': availability([]) });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    await settled(client);
    // Each stamp says both on its face; the front one’s back names it again over what it is.
    expect(screen.getAllByText('Typing race')).toHaveLength(1);
    expect(screen.getAllByText('Rhyming words')).toHaveLength(1);
    expect(screen.getAllByText('Pêşbaziya Nivîsandinê')).toHaveLength(2);
    expect(screen.queryByText('Typing Race')).toBeNull();
    // Peyvok means only itself; its stamp is drawn a moment later, being on the far side of the ring.
    expect(await screen.findAllByText('Peyvok')).toHaveLength(1);
  });

  it('gives Peyvok one stamp, and offers playing alone and playing a friend under the ring once it is in front', async () => {
    const client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': availability([]) });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    await settled(client);
    // One stamp for the game, not one for each way to play it, and its ways offered only while it is in front.
    expect(screen.getAllByTestId(/^ring-/).map((el) => el.getAttribute('data-testid'))).toEqual(['ring-wordle', 'ring-rhyme', 'ring-race', 'ring-colouring']);
    expect(screen.queryByText('Pêşbaziya Peyvan')).toBeNull();
    expect(screen.queryByTestId('game-wordle')).toBeNull();
    // A side stamp pressed comes round to the front.
    fireEvent.click(screen.getByTestId('ring-wordle'));
    const solo = await screen.findByTestId('game-wordle');
    expect(solo.getAttribute('aria-label')).toBe('Peyvok, Solo');
    expect(screen.getByTestId('game-battle').getAttribute('aria-label')).toBe('Peyvok, With friends');
    expect(screen.queryByTestId('game-race')).toBeNull();
    // Its back says what the game is and who it is played with.
    expect(screen.getByText('Guess the Kurdish word in six tries.')).toBeTruthy();
    expect(screen.getAllByText('Solo or with friends').length).toBeGreaterThan(0);
    fireEvent.click(solo);
    expect(navigation.navigate).toHaveBeenCalledWith('Wordle');
    fireEvent.click(screen.getByTestId('game-battle'));
    expect(navigation.navigate).toHaveBeenCalledWith('WordleBattle');
  });

  it('gives Ez kî me? one stamp, which offers this phone and friends, each opening its screen on that way', async () => {
    const client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': availability([game('who-am-i'), game('impostor')]) });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    await settled(client);
    // One stamp for the game, no way to play it alone, and its ways offered once it is in front.
    expect(await screen.findByTestId('ring-who-am-i')).toBeTruthy();
    expect(screen.queryByTestId('game-who-am-i')).toBeNull();
    expect(screen.queryByTestId('game-who-am-i-phone')).toBeNull();
    fireEvent.click(screen.getByTestId('pick-who-am-i'));
    const phone = await screen.findByTestId('game-who-am-i-phone');
    expect(phone.getAttribute('aria-label')).toBe('Ez kî me?, On this phone');
    fireEvent.click(phone);
    expect(navigation.navigate).toHaveBeenCalledWith('WhoAmI', { way: 'phone' });
    const friends = await screen.findByTestId('game-who-am-i-friends');
    expect(friends.getAttribute('aria-label')).toBe('Ez kî me?, With friends');
    fireEvent.click(friends);
    expect(navigation.navigate).toHaveBeenCalledWith('WhoAmI', { way: 'friends' });
    // Xapînok's own screen asks how to play: it has the one way in.
    fireEvent.click(screen.getByTestId('pick-impostor'));
    fireEvent.click(await screen.findByTestId('game-impostor'));
    expect(navigation.navigate).toHaveBeenCalledWith('Impostor');
  });

  it('stands still on today’s game while the learning games arrive, with no tick for a turn nobody made', async () => {
    // A day when today’s game is the first of the three built-in ones, and the fourth once the learning games have come.
    vi.setSystemTime(3 * 86_400_000);
    const felt: string[] = [];
    resetHaptics();
    const stop = onHaptic((event) => felt.push(event));
    const client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': availability([game('memory-thief'), game('impostor')]) });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('ring-memory-thief')).toBeTruthy();
    await settled(client);
    stop();
    expect(felt).not.toContain('select');
    // The stamp in front is today’s, as the word over the ring says.
    const picked = screen.getAllByTestId(/^pick-/).find((el) => el.getAttribute('aria-selected') === 'true');
    expect(picked).toBeTruthy();
    expect(screen.getByText('Featured').getAttribute('aria-hidden')).not.toBe('true');
  });

  it('knocks lightly once as the front stamp turns over, as the website’s press does', async () => {
    const client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': availability([]) });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    await settled(client);
    const front = screen.getAllByTestId(/^pick-/).find((el) => el.getAttribute('aria-selected') === 'true')!;
    const key = front.getAttribute('data-testid')!.slice('pick-'.length);
    const felt: string[] = [];
    resetHaptics();
    const stop = onHaptic((event) => felt.push(event));
    fireEvent.click(screen.getByTestId(`ring-${key}`));
    stop();
    expect(felt).toEqual(['tap']);
  });

  it('starts the ring on today’s game, a different one each day, and says so while it is in front', async () => {
    const client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': availability([]) });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    await settled(client);
    expect(screen.getAllByText('Featured')).toHaveLength(1);
    expect(screen.getByTestId('game-ring').getAttribute('aria-valuetext') ?? screen.getByTestId('game-ring').getAttribute('aria-label')).toBeTruthy();
    fireEvent.click(screen.getByTestId('game-race'));
    expect(navigation.navigate).toHaveBeenCalledWith('Race');

    const card = (key: string): Parameters<typeof featuredCard>[0][number] => ({ key, emblem: 'peyvok', name: 'games.wordle.name', line: 'games.card.wordle', ways: [], mode: 'solo' });
    const cards = [card('a'), { ...card('b'), soon: true }, card('c')];
    expect([0, 1, 2].map((day) => featuredCard(cards, day * 86_400_000)!.key)).toEqual(['a', 'c', 'a']);
    expect(featuredCard([{ ...card('b'), soon: true }], 0)).toBeNull();
  });

  /** Each game is a stamp, pressed to open the game or offered its ways, with no filter to use. */
  it('lists every game whoever it is played with, with no filter to work', async () => {
    const client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': availability([game('memory-thief'), game('impostor')]) });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    await settled(client);
    expect(await screen.findByTestId('ring-impostor')).toBeTruthy();
    expect(screen.queryByTestId('games-filter-all')).toBeNull();
    expect(screen.queryByTestId('games-filter-friends')).toBeNull();
    // Every game is listed whoever it is played with.
    for (const id of ['ring-impostor', 'ring-memory-thief']) expect(screen.getByTestId(id)).toBeTruthy();
  });

  // Build a Sentence and Hear It, Find It are practice (practice/exercises.ts), listed with the lessons.
  it('does not list the lessons’ two exercises, ready or coming soon', async () => {
    setListsUpcomingGames(true);
    const client = fakeClient({
      ...base,
      'GET /games/availability?dialect=kmr': availability([game('memory-thief'), game('build-sentence'), game('hear-it', false)]),
    });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    await settled(client);
    expect(screen.queryByTestId('ring-build-sentence')).toBeNull();
    expect(screen.queryByTestId('game-hear-it')).toBeNull();
  });
});

/* The first open waits for the learning games’ list: a skeleton holds the ring’s place, and later opens start on the list kept on the phone. */
describe('the Games screen while its list is on its way', () => {
  const KEPT = 'hevalo_games_listing_v1';

  it('holds the ring’s place with blank stamps, then shows the games where they stood', async () => {
    let answer: (r: unknown) => void = () => undefined;
    const client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': () => new Promise((resolve) => (answer = resolve)) } as never);
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    const loading = await screen.findByTestId('game-ring-loading');
    expect(loading.getAttribute('aria-label')).toBe('Loading…');
    expect(screen.queryByTestId('ring-wordle')).toBeNull();
    await waitFor(() => expect(client.calls.some((c) => c.path.startsWith('/games/availability'))).toBe(true));
    answer(availability([game('memory-thief')]));
    expect(await screen.findByTestId('ring-memory-thief')).toBeTruthy();
    expect(screen.getByTestId('ring-wordle')).toBeTruthy();
    expect(screen.queryByTestId('game-ring-loading')).toBeNull();
  });

  it('opens on the list kept from the last answer at once, while it asks again', async () => {
    localStorage.setItem(KEPT, JSON.stringify({ 'kmr:member': [{ id: 'memory-thief', available: true }, { id: 'last-letter', available: false }] }));
    testAuth.client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': () => new Promise(() => undefined) } as never);
    // No placeholder is built for the moment the phone takes to say so, seen or not.
    const held = vi.fn();
    const watch = new MutationObserver((all) => all.forEach((m) => m.addedNodes.forEach((n) => n instanceof Element && n.querySelector('[data-testid=game-ring-loading]') && held())));
    watch.observe(document.body, { childList: true, subtree: true });
    const first = renderWithProviders(<GamesScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('ring-memory-thief')).toBeTruthy();
    watch.disconnect();
    expect(held).not.toHaveBeenCalled();
    first.unmount();
    // Opened again, it stands at once.
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    expect(screen.getByTestId('ring-memory-thief')).toBeTruthy();
  });

  it('keeps each answer for next time, for this Kurdish and this kind of account', async () => {
    const client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': availability([game('memory-thief'), game('impostor', false)]) });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    await settled(client);
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(KEPT) ?? '{}')['kmr:member']).toEqual([
        { id: 'memory-thief', available: true },
        { id: 'impostor', available: false },
        { id: 'last-letter', available: false },
      ]),
    );
  });

  it('ignores a kept list it cannot read and waits for the answer instead', async () => {
    localStorage.setItem(KEPT, '{"kmr:member":[{"id":7}]}');
    let answer: (r: unknown) => void = () => undefined;
    testAuth.client = fakeClient({ ...base, 'GET /games/availability?dialect=kmr': () => new Promise((resolve) => (answer = resolve)) } as never);
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('game-ring-loading')).toBeTruthy();
    answer(availability([]));
    expect(await screen.findByTestId('ring-wordle')).toBeTruthy();
  });
});
