// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', async () => ({ ...(await import('../reports/testing/svg')), SvgXml: () => null }));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
const reader = vi.hoisted(() => ({ large: false }));
vi.mock('../a11y/useFontScale', async (whole) => ({ ...(await whole<typeof import('../a11y/useFontScale')>()), useLargeText: () => reader.large }));
// The server's word that a game moved on: a test says it by calling every listener, as the connection would.
const events = vi.hoisted(() => ({ listeners: [] as Array<(ev: unknown) => void> }));
vi.mock('../realtime/useUserEvents', () => ({
  useUserEvents: (listener: (ev: unknown) => void) => {
    events.listeners.push(listener);
  },
}));
vi.mock('../realtime/RealtimeProvider', () => ({
  useRealtimeState: () => 'open',
  useRealtimeReconnect: () => undefined,
  useRealtime: () => null,
  useRealtimeListener: () => undefined,
}));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import {
  whoAmITableRules as R,
  type GameDifficulty,
  type WhoAmIAnswerCount,
  type WhoAmIDeal,
  type WhoAmIFactValue,
  type WhoAmIIdentity,
  type WhoAmITableMove,
  type WhoAmITableState,
} from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { fadeOut } from '../testing/sheets';
import { rememberCourseDialect, resetCourseDialect } from '../learn/courseDialect';
import { forgetMpAvailability } from '../games/mpAvailability';
import { WhoAmIScreen } from './WhoAmIScreen';

/**
 * Ez kî me? on the phone: the start with its two ways (one phone first, friends online second) and what each is offered
 * on, and the room with friends played through the real shared rules from the asker's side (suggested questions first,
 * no words to pick from until they say they know) and the answerer's (the four answers and how the card scores each), a
 * table of two as an older app made it, and reporting a wrong answer. Every board a test reads is one the server would
 * send that seat.
 */

patchReactNativeWeb({ reduceMotion: true });

beforeEach(() => {
  localStorage.clear();
  resetCourseDialect();
  testAuth.user = { ...testAuth.user, guest: false };
});
afterEach(() => {
  cleanup();
  reader.large = false;
  forgetMpAvailability();
  events.listeners.length = 0;
});

// stand-in words for the cards and the questions, never shown to a learner.
const animal = (id: string, word: string, facts: Record<string, WhoAmIFactValue>): WhoAmIIdentity => ({
  id,
  key: `w:${id}`,
  level: 1,
  word,
  meanings: { en: id },
  category: 'animal',
  facts: { alive: true, animal: true, ...facts },
});
const CAT = animal('cat', 'pisîk', { 'can-fly': false, 'four-legs': true });
const BIRD = animal('bird', 'çûk', { 'can-fly': true, 'four-legs': false });
const HORSE = animal('horse', 'hesp', { 'can-fly': false, 'four-legs': true });
const QUESTIONS: WhoAmIDeal['questions'] = [
  { id: 'fly', ku: 'Ew dikare bifire?', meanings: { en: 'Can it fly?' }, fact: 'can-fly' },
  { id: 'legs', ku: 'Çar lingên wê hene?', meanings: { en: 'Does it walk on four legs?' }, fact: 'four-legs' },
];
// A question every animal answers the same way: once the card says it is an animal there is nothing to learn, so it is
// never suggested.
const ALIVE: WhoAmIDeal['questions'][number] = { id: 'alive', ku: 'Ew zindî ye?', meanings: { en: 'Is it alive?' }, fact: 'alive' };
// A question the bird's card answers "could be": at home with one family, out in the sky for another.
const HOME: WhoAmIDeal['questions'][number] = { id: 'home', ku: 'Ew li malê tê dîtin?', meanings: { en: 'Do you find it at home?' }, fact: 'at-home' };
/** A card dealt among two others that are nobody else's card, as the server deals a table. */
const deal = (identity: WhoAmIIdentity, others: WhoAmIIdentity[], questions = QUESTIONS): WhoAmIDeal => ({
  identity,
  candidates: [others[0]!, identity, others[1]!].map(({ id, word, meanings, category }) => ({ id, word, meanings, category })),
  questions,
});
const DEALS = [
  deal(CAT, [animal('dog', 'kûçik', {}), animal('cow', 'çêlek', {})]),
  deal(BIRD, [animal('fish', 'masî', {}), animal('duck', 'werdek', {})]),
  deal(HORSE, [animal('donkey', 'ker', {}), animal('camel', 'hêştir', {})]),
];
const NAMES = ['Azad', 'Rojda', 'Baran'];

/**
 * A table of three behind a fake server: seat 1 wears the cat, seat 2 the bird, seat 3 the horse. The reader sits on
 * `me` and moves through the rules as the server would; the others move by `other`. Four answers are offered unless
 * `answers` says two, as at a table an older app made.
 */
function tableServer(me: number, deals: WhoAmIDeal[] = DEALS, difficulty: GameDifficulty = 'beginner', answers: WhoAmIAnswerCount = 4) {
  let state: WhoAmITableState = R.init(
    { dialect: 'kmr', minutes: 10, difficulty, answers, deals: deals.map((d, i) => ({ seat: i + 1, deal: d })) },
    deals.map((_, i) => ({ seat: i + 1, team: null, bot: null })),
    { now: Date.now(), seed: 'r' },
  );
  let version = 1;
  const view = () => {
    version += 1;
    const finished = R.finished(state);
    return {
      id: 'r1',
      game: 'who-am-i',
      mode: 'group',
      status: finished ? 'finished' : 'active',
      version,
      serverNow: new Date().toISOString(),
      dialect: 'kmr',
      settings: { dialect: 'kmr', minutes: 10, difficulty, answers },
      access: 'friends',
      code: null,
      rated: { rated: false, counts: null, friendlyReason: null, damped: false },
      minPlayers: 2,
      maxPlayers: 6,
      teams: 0,
      isHost: me === 1,
      canControl: me === 1,
      createdBy: me === 1 ? 'me' : 'seat:1',
      nextLobbyId: null,
      players: deals.map((_, i) => ({
        seat: i + 1,
        userId: i + 1 === me ? 'me' : `seat:${i + 1}`,
        name: NAMES[i]!,
        avatarUrl: null,
        isMe: i + 1 === me,
        isHost: i === 0,
        gone: false,
        away: false,
        team: null,
        bot: null,
      })),
      me: { seat: me, team: null },
      startedAt: new Date().toISOString(),
      finishedAt: finished ? new Date().toISOString() : null,
      results: finished ? R.places(state).map((p) => ({ seat: p.seat, place: p.place, score: p.score, xpAwarded: null })) : null,
      board: R.viewFor(state, me),
    };
  };
  const client = fakeClient({
    'GET /play/invites': ok({ incoming: [], outgoing: [] }),
    'GET /play/who-am-i/r1/rematch': fail({ status: 404 }),
    'GET /mp/who-am-i/r1': () => ok(view()),
    'POST /mp/who-am-i/r1/moves': (body) => {
      const applied = R.apply(state, me, body as WhoAmITableMove, Date.now());
      if (!applied.ok) return fail({ status: 409, code: 'MOVE_REFUSED', details: { reason: applied.reason } });
      state = applied.state;
      return ok({ view: view(), outcome: applied.outcome });
    },
    'POST /games/who-am-i/report': ok({ counted: true }),
  });
  /** The server says the game moved on, and the room reads it again. */
  const told = async (): Promise<void> => {
    await act(async () => {
      for (const listener of [...events.listeners]) listener({ type: 'play_changed', game: 'who-am-i', lobbyId: 'r1' });
    });
  };
  return {
    client,
    /** Somebody else at the table moves. */
    async other(seat: number, move: WhoAmITableMove): Promise<void> {
      const applied = R.apply(state, seat, move, Date.now());
      if (!applied.ok) throw new Error(applied.reason);
      state = applied.state;
      await told();
    },
    /** A seat's time to answer runs out. */
    async late(seat: number): Promise<void> {
      state = R.timeout(state, [seat], Date.now());
      await told();
    },
    moves: () => client.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/moves')).map((c) => c.body),
    /** What the reader said looks wrong about a card. */
    reports: () => client.calls.filter((c) => c.method === 'POST' && c.path === '/games/who-am-i/report').map((c) => c.body),
  };
}

const table = (): HTMLElement => screen.getByLabelText('The table');
const press = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};
/** The reader says they know who they are, which opens the tiles, and guesses one of them. */
const guess = (word: string): void => {
  press('I know who I am!');
  fireEvent.click(screen.getByRole('radio', { name: word }));
  press('Guess');
};

const offered = (difficulties: string[] = ['beginner'], group = true, dialect: 'kmr' | 'ckb' = 'kmr') => ({
  [`GET /games/who-am-i/couch?dialect=${dialect}`]: ok({ dialect, difficulties }),
  'GET /mp/who-am-i/availability': ok({ dialects: [{ dialect, group, solo: false, difficulties: group ? ['beginner'] : [] }] }),
});

describe('the start', () => {
  it('offers the game on this phone first and with friends after it, and no way to play alone', async () => {
    testAuth.client = fakeClient(offered());
    renderWithProviders(<WhoAmIScreen onExit={() => undefined} />);
    const friends = await screen.findByRole('button', { name: 'Invite friends' });
    await waitFor(() => expect(friends.getAttribute('aria-disabled')).not.toBe('true'));
    const phone = screen.getByRole('button', { name: 'Play on this phone' });
    expect(phone.compareDocumentPosition(friends) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
    // What the game is, and how many may play each way, waits behind one button.
    expect(screen.queryByText('Pass one phone round the room. 2 to 6 players.')).toBeNull();
    press('How to play');
    expect(
      await screen.findByText('There is a card on your forehead that only your friends can read. Ask yes-or-no questions in Kurdish to find out who you are.'),
    ).toBeTruthy();
    expect(screen.getByText('Pass one phone round the room. 2 to 6 players.')).toBeTruthy();
    expect(screen.getByText('Everyone on their own screen. 2 to 6 players.')).toBeTruthy();
  });

  it('offers only the way that can be played: one phone where its cards are, friends where the room is', async () => {
    testAuth.client = fakeClient(offered([], true));
    renderWithProviders(<WhoAmIScreen onExit={() => undefined} />);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Play on this phone' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Invite friends' })).toBeTruthy();
    cleanup();
    forgetMpAvailability();

    testAuth.client = fakeClient(offered(['beginner'], false));
    renderWithProviders(<WhoAmIScreen onExit={() => undefined} />);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Invite friends' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Play on this phone' })).toBeTruthy();
  });

  it('says so plainly where the learner’s Kurdish has neither, asking in that Kurdish', async () => {
    rememberCourseDialect('sorani');
    const client = fakeClient(offered([], false, 'ckb'));
    testAuth.client = client;
    renderWithProviders(<WhoAmIScreen onExit={() => undefined} />);
    expect(await screen.findByText('Ez kî me? isn’t offered in Soranî yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Play on this phone' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Invite friends' })).toBeNull();
    expect(client.calls.map((c) => c.path)).toContain('/games/who-am-i/couch?dialect=ckb');
  });

  it('opens the game for one phone from its card, and comes back to the start', async () => {
    testAuth.client = fakeClient(offered());
    renderWithProviders(<WhoAmIScreen onExit={() => undefined} />);
    press(await screen.findByRole('button', { name: 'Play on this phone' }).then(() => 'Play on this phone'));
    expect(await screen.findByRole('button', { name: 'Deal the cards' })).toBeTruthy();
    expect(screen.getByLabelText('Player 1')).toBeTruthy();
    press('Back');
    expect(await screen.findByRole('button', { name: 'Play on this phone' })).toBeTruthy();
  });

  it('opens straight on the way a card on the Games page asked for', async () => {
    testAuth.client = fakeClient(offered());
    renderWithProviders(<WhoAmIScreen way="phone" onExit={() => undefined} />);
    expect(await screen.findByRole('button', { name: 'Deal the cards' })).toBeTruthy();
    cleanup();
    forgetMpAvailability();

    // With friends: the invite sheet, asking only for a difficulty and the longest the game may run.
    const client = fakeClient({
      ...offered(),
      'GET /friends?limit=500': ok({
        total: 1,
        friends: [{ userId: 'u-rojda', username: 'rojda', displayName: 'Rojda', avatarUrl: null, online: false, lastSeenAt: null }],
      }),
      'GET /play/invites': ok({ incoming: [], outgoing: [] }),
      'GET /story-games/options': ok({ canHostOpen: false }),
      'POST /play/lobbies': ok({ game: 'who-am-i', lobbyId: 'r9', invited: 1 }),
    });
    testAuth.client = client;
    renderWithProviders(<WhoAmIScreen way="friends" onExit={() => undefined} />);
    const limit = await screen.findByRole('radiogroup', { name: 'Time limit' });
    expect(within(limit).getAllByRole('radio').map((r) => r.textContent)).toEqual(['5 min', '10 min', '15 min']);
    expect(within(limit).getByRole('radio', { name: '10 min' }).getAttribute('aria-checked')).toBe('true');

    // A table this app makes offers the friends all four answers.
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Rojda' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create the game' }).getAttribute('aria-disabled')).not.toBe('true'));
    press('Create the game');
    await waitFor(() => expect(client.calls.some((c) => c.path === '/play/lobbies')).toBe(true));
    expect((client.calls.find((c) => c.path === '/play/lobbies')?.body as { settings: unknown }).settings).toEqual({
      dialect: 'kmr',
      difficulty: 'beginner',
      minutes: 10,
      answers: 4,
      access: 'friends',
      hostPlays: true,
    });
  });

  it('lets a guest play on one phone, and asks nothing about games with friends on their behalf', async () => {
    testAuth.user = { ...testAuth.user, guest: true };
    const client = fakeClient(offered());
    testAuth.client = client;
    renderWithProviders(<WhoAmIScreen onExit={() => undefined} />);
    expect(await screen.findByRole('button', { name: 'Play on this phone' })).toBeTruthy();
    // The way with friends is still on the start: pressing it offers the account it needs.
    expect(screen.getByRole('button', { name: 'Invite friends' })).toBeTruthy();
    expect(client.calls.some((c) => c.path.startsWith('/mp/'))).toBe(false);
  });
});

describe('the room, for the one asking', () => {
  it('shows whose turn it is against the clock, everyone’s card but the reader’s own, and asks the question that was picked', async () => {
    const server = tableServer(1);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    expect(await screen.findByRole('heading', { name: 'Your turn' })).toBeTruthy();
    expect(screen.getByRole('timer', { name: /^Time left: \d+ s$/ })).toBeTruthy();
    // And the game's own clock, the longest it may run.
    // The game’s own ten minutes are only spoken of in their last one.
    expect(screen.queryByText(/^Game time left/)).toBeNull();

    // The others' cards are on their foreheads, word and meaning; the reader's own is the hidden mark.
    expect(within(table()).getByLabelText('Rojda, çûk, bird, Points: 0, Questions: 0')).toBeTruthy();
    expect(within(table()).getByLabelText('Baran, hesp, horse, Points: 0, Questions: 0')).toBeTruthy();
    expect(within(table()).getByLabelText('You, The card on your forehead, An animal, Points: 0, Questions: 0, Turn now')).toBeTruthy();
    expect(within(table()).queryByText('pisîk')).toBeNull();
    // Nothing lists who the reader might be while questions are asked: no tiles, and their own word nowhere.
    expect(screen.queryByText('pisîk')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Guess' })).toBeNull();
    expect(screen.getByRole('button', { name: 'I know who I am!' })).toBeTruthy();

    // A beginner sees each question's meaning under it with nothing to tap first; Ask asks it.
    expect(screen.getByText('Can it fly?')).toBeTruthy();
    expect(screen.getByText('Does it walk on four legs?')).toBeTruthy();
    expect(screen.queryByText('Tap a question to see what it means.')).toBeNull();
    // An own question is for a room that sits together, so it is never offered or sent online.
    expect(screen.queryByRole('button', { name: 'Ask my own question' })).toBeNull();
    press('Ask: Ew dikare bifire?');
    expect(await screen.findByText('Your friends are answering.')).toBeTruthy();
    expect(server.moves()).toEqual([{ kind: 'ask', question: 'fly' }]);
    expect(screen.getByText('Your question')).toBeTruthy();
    expect(screen.getByText('Nobody has answered yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'I know who I am!' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Guess' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Skip my turn' })).toBeNull();
    // Nor need they wait for a slow friend: the card answers once the friends have had a moment.
    press('Show the answer now');
    await waitFor(() => expect(server.moves()).toEqual([{ kind: 'ask', question: 'fly' }, { kind: 'enough' }]));
    await waitFor(() => expect(screen.getByTestId('who-am-i-enough').getAttribute('aria-busy')).toBe('true'));
  });

  it('chooses the next question while the others play, and asks it by itself when the turn comes', async () => {
    const server = tableServer(1);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    press(await screen.findByRole('button', { name: 'Skip my turn' }).then(() => 'Skip my turn'));
    await screen.findByRole('heading', { name: 'Rojda is choosing a question.' });
    // Chosen, taken back, and another chosen: nothing is sent yet.
    press('Ask next: Ew dikare bifire?');
    press('Ask next: Ew dikare bifire?');
    press('Ask next: Çar lingên wê hene?');
    await server.other(2, { kind: 'pass' });
    await screen.findByRole('heading', { name: 'Baran is choosing a question.' });
    expect(server.moves()).toEqual([{ kind: 'pass' }]);
    await server.other(3, { kind: 'pass' });
    expect(await screen.findByText('Your friends are answering.')).toBeTruthy();
    expect(server.moves()).toEqual([{ kind: 'pass' }, { kind: 'ask', question: 'legs' }]);
  });

  it('may guess while somebody else is on turn', async () => {
    const server = tableServer(2);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    await screen.findByRole('heading', { name: 'Azad is choosing a question.' });
    guess('masî');
    expect(await screen.findByText('No, you are not masî.')).toBeTruthy();
    fadeOut('who-am-i-tiles');
    guess('çûk');
    expect(await screen.findByRole('heading', { name: 'You are çûk!' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Azad is choosing a question.' })).toBeTruthy();
  });

  it('lists no words until the reader says they know who they are, opens the tiles in a sheet, and closes them again', async () => {
    const server = tableServer(1);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    await screen.findByRole('heading', { name: 'Your turn' });
    expect(screen.queryByText('You are one of these')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();

    press('I know who I am!');
    const tiles = screen.getByRole('radiogroup', { name: 'You are one of these' });
    expect(within(tiles).getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['kûçik', 'pisîk', 'çêlek']);
    expect(screen.getByRole('button', { name: 'Guess' })).toBeTruthy();

    // Put away again, and the server has been told nothing.
    fireEvent.click(within(screen.getByTestId('who-am-i-tiles')).getAllByRole('button', { name: 'Close' }).at(-1)!);
    fadeOut('who-am-i-tiles');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByText('You are one of these')).toBeNull();
    expect(screen.getByRole('button', { name: 'I know who I am!' })).toBeTruthy();
    expect(server.moves()).toEqual([]);

    // Left open while a question is asked instead, they close again once the card has answered.
    press('I know who I am!');
    press('Ask: Ew dikare bifire?');
    await screen.findByText('Nobody has answered yet.');
    fadeOut('who-am-i-tiles');
    expect(screen.queryByRole('radio')).toBeNull();
    await server.other(2, { kind: 'answer', yes: false });
    await server.other(3, { kind: 'answer', yes: false });
    await screen.findByLabelText('The card says: Na');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByText('pisîk')).toBeNull();

    // Asked for there too, the guess is a tile sent to the server.
    guess('pisîk');
    expect(await screen.findByRole('heading', { name: 'You are pisîk!' })).toBeTruthy();
    expect(server.moves()).toEqual([
      { kind: 'ask', question: 'fly' },
      { kind: 'guess', tile: 'cat' },
    ]);
  });

  it('lists the suggested questions first, then the rest, and asks as it always did', async () => {
    // The deal puts a never-suggested question first, so the order on screen is the suggestions', not the deal's.
    const server = tableServer(1, [deal(CAT, [animal('dog', 'kûçik', {}), animal('cow', 'çêlek', {})], [ALIVE, ...QUESTIONS]), DEALS[1]!, DEALS[2]!]);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    await screen.findByRole('heading', { name: 'Your turn' });
    const asks = (): Array<string | null> => screen.getAllByRole('button', { name: /^Ask:/ }).map((b) => b.getAttribute('aria-label'));
    expect(asks()).toEqual(['Ask: Ew dikare bifire?', 'Ask: Çar lingên wê hene?', 'Ask: Ew zindî ye?']);

    // The Ask button and the move are what they were.
    press('Ask: Ew dikare bifire?');
    await screen.findByText('Nobody has answered yet.');
    expect(server.moves()).toEqual([{ kind: 'ask', question: 'fly' }]);
    await server.other(2, { kind: 'answer', yes: false });
    await server.other(3, { kind: 'answer', yes: false });
    await screen.findByLabelText('The card says: Na');
    // Round the table and back: the one still worth asking is suggested; the answered and the foregone ones are the
    // rest.
    await screen.findByRole('heading', { name: 'Rojda is choosing a question.' });
    await server.other(2, { kind: 'pass' });
    await server.other(3, { kind: 'pass' });
    await screen.findByRole('heading', { name: 'Your turn' });
    expect(asks()).toEqual(['Ask: Çar lingên wê hene?', 'Ask: Ew zindî ye?']);
  });

  it('keeps the tap that says what a question means above beginner', async () => {
    const server = tableServer(1, DEALS, 'intermediate');
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    await screen.findByRole('heading', { name: 'Your turn' });
    expect(screen.getByText('Tap a question to see what it means.')).toBeTruthy();
    expect(screen.queryByText('Can it fly?')).toBeNull();
    press('Ew dikare bifire?');
    expect(await screen.findByText('Can it fly?')).toBeTruthy();
  });

  it('says who has answered and never what, then the card’s own verdict with each friend marked, and takes the guess', async () => {
    const server = tableServer(1);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    press(await screen.findByRole('button', { name: 'Ask: Ew dikare bifire?' }).then(() => 'Ask: Ew dikare bifire?'));
    await screen.findByText('Nobody has answered yet.');

    await server.other(2, { kind: 'answer', yes: false });
    expect(await screen.findByText('Answered so far: Rojda')).toBeTruthy();
    expect(within(table()).getByLabelText(/^Rojda, .*, Answered$/)).toBeTruthy();
    expect(within(table()).getByLabelText(/^Baran, .*, Answering…$/)).toBeTruthy();
    expect(screen.queryByLabelText(/^The card says/)).toBeNull();

    // The cat does not fly, whatever the table said: Rojda was right and Baran was not.
    await server.other(3, { kind: 'answer', yes: true });
    expect(await screen.findByLabelText('The card says: Na')).toBeTruthy();
    expect(screen.getByLabelText('Rojda: Na, Right')).toBeTruthy();
    expect(screen.getByLabelText('Baran: Erê, Wrong')).toBeTruthy();
    // The next one is already asking, and the reader's own answer stands at the top of their page.
    expect(screen.getByRole('heading', { name: 'Rojda is choosing a question.' })).toBeTruthy();
    // What a guess is worth stands with the words to guess from, not among the questions.
    expect(screen.queryByText(/Points if you guess now/)).toBeNull();
    press('I know who I am!');
    expect(screen.getByText('Points if you guess now: 9 · Guesses left: 2')).toBeTruthy();
    expect(within(table()).queryByText('pisîk')).toBeNull();

    // A wrong tile is said; the card stays on the forehead, and the tiles are put away.
    guess('kûçik');
    expect(await screen.findByText('No, you are not kûçik.')).toBeTruthy();
    expect(screen.getByText(/Guesses left: 1/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Rojda is choosing a question.' })).toBeTruthy();
    fadeOut('who-am-i-tiles');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByText('pisîk')).toBeNull();

    // Round the table and back: the wrong tile is crossed out, and the right one takes the card off the forehead.
    await server.other(2, { kind: 'pass' });
    await server.other(3, { kind: 'pass' });
    await screen.findByRole('heading', { name: 'Your turn' });
    press('I know who I am!');
    expect(screen.getByRole('radio', { name: 'kûçik, Not this one' })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'pisîk' }));
    press('Guess');
    expect(await screen.findByRole('heading', { name: 'You are pisîk!' })).toBeTruthy();
    expect(screen.getByText('Keep answering for the others.')).toBeTruthy();
    expect(within(table()).getByLabelText('You, pisîk, cat, Points: 6, Questions: 1, Got it')).toBeTruthy();
    expect(server.moves()).toEqual([
      { kind: 'ask', question: 'fly' },
      { kind: 'guess', tile: 'dog' },
      { kind: 'guess', tile: 'cat' },
    ]);
  });

  it('passes the turn on, and on a turn that has to be a guess opens the tiles by itself, with no pass', async () => {
    const server = tableServer(1, [deal(CAT, [animal('dog', 'kûçik', {}), animal('cow', 'çêlek', {})], QUESTIONS.slice(0, 1)), DEALS[1]!, DEALS[2]!]);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    press(await screen.findByRole('button', { name: 'Skip my turn' }).then(() => 'Skip my turn'));
    expect(await screen.findByRole('heading', { name: 'Rojda is choosing a question.' })).toBeTruthy();
    expect(screen.getByText('Rojda is choosing a question.')).toBeTruthy();
    expect(server.moves()).toEqual([{ kind: 'pass' }]);
    // Not the reader's turn: their list is there to choose from for the next one.
    expect(screen.getByRole('heading', { name: 'Your questions' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Ask:/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Ask next:/ })).toBeTruthy();

    await server.other(2, { kind: 'pass' });
    await server.other(3, { kind: 'pass' });
    press(await screen.findByRole('button', { name: 'Ask: Ew dikare bifire?' }).then(() => 'Ask: Ew dikare bifire?'));
    await screen.findByText('Nobody has answered yet.');
    await server.other(2, { kind: 'answer', yes: false });
    await server.other(3, { kind: 'answer', yes: false });
    await screen.findByRole('heading', { name: 'Rojda is choosing a question.' });
    await server.other(2, { kind: 'pass' });
    await server.other(3, { kind: 'pass' });
    expect(await screen.findByText('You have asked every question. Now you have to guess.')).toBeTruthy();
    // This turn can only be a guess, so the tiles open unasked. Put away, one button brings them back.
    expect(screen.getByRole('radiogroup', { name: 'You are one of these' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Guess' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Skip my turn' })).toBeNull();
    fireEvent.click(within(screen.getByTestId('who-am-i-tiles')).getAllByRole('button', { name: 'Close' }).at(-1)!);
    fadeOut('who-am-i-tiles');
    expect(screen.queryByRole('radio')).toBeNull();
    press('I know who I am!');
    expect(screen.getByRole('radiogroup', { name: 'You are one of these' })).toBeTruthy();
  });
});

describe('the room, for one answering', () => {
  it('says once who asks in large letters, so the question itself stands over the answers', async () => {
    reader.large = true;
    const server = tableServer(2);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    await screen.findByRole('heading', { name: 'Azad is choosing a question.' });
    await server.other(1, { kind: 'ask', question: 'fly' });
    expect(await screen.findByText('Answer Azad’s question.')).toBeTruthy();
    expect(screen.queryByText('Azad asks about their card:')).toBeNull();
    expect(screen.getAllByText('Can it fly?').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Azad’s card: pisîk, cat')).toBeTruthy();
  });

  it('puts the question and the asker’s card in front, takes one of four answers once, and never shows the reader their own card', async () => {
    const server = tableServer(2);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    expect(await screen.findByRole('heading', { name: 'Azad is choosing a question.' })).toBeTruthy();
    expect(screen.getByText('Azad is choosing a question.')).toBeTruthy();
    // Waiting, the reader has their own list to choose their next question from, and no words to pick from unasked.
    expect(screen.getByRole('heading', { name: 'Your questions' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Ask:/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'I know who I am!' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Guess' })).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();

    await server.other(1, { kind: 'ask', question: 'fly' });
    expect(await screen.findByText('Answer Azad’s question.')).toBeTruthy();
    expect(screen.getByText('Azad asks about their card:')).toBeTruthy();
    expect(screen.getByLabelText('Azad’s card: pisîk, cat')).toBeTruthy();
    // A beginner reads what the question means under it, with nothing to tap.
    expect(screen.queryByRole('button', { name: 'Ew dikare bifire?' })).toBeNull();
    expect(screen.getAllByText('Can it fly?').length).toBeGreaterThan(0);
    // The reader's own card is the hidden mark, and their word is nowhere on the screen.
    expect(within(table()).getByLabelText(/^You, The card on your forehead, An animal, /)).toBeTruthy();
    expect(screen.queryByText('çûk')).toBeNull();

    // Four keys in the dialect's own words: yes, could be and no, then not sure; the two in between say what they mean.
    const keys = ['Erê', 'Dibe, could be', 'Na', 'Nizanim, not sure'];
    for (const key of keys) expect(screen.getByRole('button', { name: key })).toBeTruthy();
    expect(screen.getByText('could be')).toBeTruthy();
    expect(screen.getByText('not sure')).toBeTruthy();
    press('Na');
    expect(await screen.findByText('You said: Na')).toBeTruthy();
    expect(screen.getByText('Answered. Waiting for the others.')).toBeTruthy();
    expect(server.moves()).toEqual([{ kind: 'answer', says: 'no' }]);
    for (const key of keys) expect(screen.queryByRole('button', { name: key })).toBeNull();
    // Nothing of the card's own answer until everyone has had their say.
    expect(screen.queryByLabelText(/^The card says/)).toBeNull();

    // Baran's time runs out: the card answers, and the reader's right answer is a point.
    await server.late(3);
    expect(await screen.findByLabelText('The card says: Na')).toBeTruthy();
    expect(screen.getByLabelText('You: Na, Right')).toBeTruthy();
    expect(screen.getByLabelText('Baran: Did not answer')).toBeTruthy();
    expect(within(table()).getByLabelText(/^You, The card on your forehead, An animal, Points: 1, /)).toBeTruthy();

    // The turn has come round: the last question stays on the table while the reader chooses theirs.
    expect(await screen.findByRole('heading', { name: 'Your turn' })).toBeTruthy();
    expect(screen.getByLabelText('The card says: Na')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ask: Ew dikare bifire?' })).toBeTruthy();
    expect(screen.queryByText('çûk')).toBeNull();
  });

  it('says so when a move comes too late to be taken', async () => {
    const server = tableServer(2);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    await screen.findByRole('heading', { name: 'Azad is choosing a question.' });
    await server.other(1, { kind: 'ask', question: 'fly' });
    await screen.findByText('Answer Azad’s question.');
    // The clock ran out on the server a moment before the thumb came down.
    (testAuth.client.post as ReturnType<typeof vi.fn>).mockResolvedValueOnce(fail({ status: 409, code: 'MOVE_REFUSED' }));
    press('Erê');
    expect(await screen.findByText('That isn’t open right now.')).toBeTruthy();
  });

  it('keeps a player whose card is done answering for the others, their card on their own forehead', async () => {
    const server = tableServer(2);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    await screen.findByRole('heading', { name: 'Azad is choosing a question.' });
    await server.other(1, { kind: 'pass' });
    await screen.findByRole('heading', { name: 'Your turn' });
    guess('çûk');
    expect(await screen.findByRole('heading', { name: 'You are çûk!' })).toBeTruthy();
    expect(within(table()).getByLabelText('You, çûk, bird, Points: 10, Questions: 0, Got it')).toBeTruthy();
    // No list and no tiles any more, and still a say in the others' questions.
    fadeOut('who-am-i-tiles');
    expect(screen.queryByRole('radio', { name: 'çûk' })).toBeNull();
    await server.other(3, { kind: 'ask', question: 'legs' });
    expect(await screen.findByLabelText('Baran’s card: hesp, horse')).toBeTruthy();
    press('Erê');
    expect(await screen.findByText('You said: Erê')).toBeTruthy();
  });

  it('calls “could be” right on a card that says it, says what that means, and calls it close on a plain yes or no', async () => {
    // Rojda's bird is at home with one family and out in the sky for another, so her card says "could be".
    const questions = [...QUESTIONS, HOME];
    const bird = animal('bird', 'çûk', { 'can-fly': true, 'four-legs': false, 'at-home': 'sometimes' });
    const server = tableServer(1, [
      deal(CAT, [animal('dog', 'kûçik', {}), animal('cow', 'çêlek', {})], questions),
      deal(bird, [animal('fish', 'masî', {}), animal('duck', 'werdek', {})], questions),
      deal(HORSE, [animal('donkey', 'ker', {}), animal('camel', 'hêştir', {})], questions),
    ]);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    press(await screen.findByRole('button', { name: 'Skip my turn' }).then(() => 'Skip my turn'));
    await screen.findByRole('heading', { name: 'Rojda is choosing a question.' });
    await server.other(2, { kind: 'ask', question: 'home' });
    press(await screen.findByRole('button', { name: 'Dibe, could be' }).then(() => 'Dibe, could be'));
    expect(await screen.findByText('You said: Dibe')).toBeTruthy();
    expect(server.moves()[1]).toEqual({ kind: 'answer', says: 'sometimes' });
    // Baran, on an app from before the four answers, says no: on a "could be" card that is right as well.
    await server.other(3, { kind: 'answer', yes: false });
    expect(await screen.findByLabelText('The card says: Dibe')).toBeTruthy();
    expect(screen.getByText('Sometimes yes, sometimes no.')).toBeTruthy();
    expect(screen.getByLabelText('You: Dibe, Right')).toBeTruthy();
    expect(screen.getByLabelText('Baran: Na, Right')).toBeTruthy();
    expect(within(table()).getByLabelText(/^You, The card on your forehead, An animal, Points: 1, /)).toBeTruthy();

    // Baran's horse plainly does not fly: "could be" is close to that, scores nothing, and nobody is told it was wrong.
    await server.other(3, { kind: 'ask', question: 'fly' });
    press(await screen.findByRole('button', { name: 'Dibe, could be' }).then(() => 'Dibe, could be'));
    await screen.findByText('You said: Dibe');
    await server.other(2, { kind: 'answer', says: 'no' });
    expect(await screen.findByLabelText('The card says: Na')).toBeTruthy();
    expect(screen.queryByText('Sometimes yes, sometimes no.')).toBeNull();
    expect(screen.getByLabelText('You: Dibe, Close')).toBeTruthy();
    expect(screen.getByLabelText('Rojda: Na, Right')).toBeTruthy();
    expect(screen.queryByText('Wrong')).toBeNull();
    expect(within(table()).getByLabelText(/^You, The card on your forehead, An animal, Points: 1, /)).toBeTruthy();
  });

  it('takes “not sure” as an answer that scores nothing, costs nothing and is never called wrong', async () => {
    const server = tableServer(1);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    press(await screen.findByRole('button', { name: 'Skip my turn' }).then(() => 'Skip my turn'));
    await screen.findByRole('heading', { name: 'Rojda is choosing a question.' });
    await server.other(2, { kind: 'ask', question: 'fly' });
    press(await screen.findByRole('button', { name: 'Nizanim, not sure' }).then(() => 'Nizanim, not sure'));
    expect(await screen.findByText('You said: Nizanim')).toBeTruthy();
    expect(server.moves()[1]).toEqual({ kind: 'answer', says: 'unsure' });
    await server.other(3, { kind: 'answer', says: 'yes' });
    expect(await screen.findByLabelText('The card says: Erê')).toBeTruthy();
    expect(screen.getByLabelText('You: Nizanim, Not sure')).toBeTruthy();
    expect(screen.getByLabelText('Baran: Erê, Right')).toBeTruthy();
    expect(screen.queryByText('Wrong')).toBeNull();
    expect(within(table()).getByLabelText(/^You, The card on your forehead, An animal, Points: 0, /)).toBeTruthy();
    expect(within(table()).getByLabelText(/^Baran, hesp, horse, Points: 1, /)).toBeTruthy();
  });

  it('offers yes and no alone at a table made for two answers, as an older app made it', async () => {
    const server = tableServer(1, DEALS, 'beginner', 2);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    press(await screen.findByRole('button', { name: 'Skip my turn' }).then(() => 'Skip my turn'));
    await screen.findByRole('heading', { name: 'Rojda is choosing a question.' });
    await server.other(2, { kind: 'ask', question: 'fly' });
    expect(await screen.findByRole('button', { name: 'Erê' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Na' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dibe, could be' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Nizanim, not sure' })).toBeNull();
    // The scoring note says nothing of answers the table does not offer.
    press('How it scores');
    expect(await screen.findByText(/^Every right answer you give/)).toBeTruthy();
    expect(screen.queryByText('“Not sure” scores nothing and costs nothing.')).toBeNull();
    expect(screen.queryByText(/^When the card says “could be”/)).toBeNull();
    press('Erê');
    await waitFor(() => expect(server.moves()[1]).toEqual({ kind: 'answer', says: 'yes' }));
  });

  it('lets a reader who saw the card say its answer looks wrong, once, and never asks the player who could not see it', async () => {
    const server = tableServer(1);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    press(await screen.findByRole('button', { name: 'Skip my turn' }).then(() => 'Skip my turn'));
    await screen.findByRole('heading', { name: 'Rojda is choosing a question.' });
    await server.other(2, { kind: 'ask', question: 'fly' });
    press(await screen.findByRole('button', { name: 'Erê' }).then(() => 'Erê'));
    await screen.findByText('You said: Erê');
    await server.other(3, { kind: 'answer', says: 'yes' });
    await screen.findByLabelText('The card says: Erê');
    press('Is this answer wrong?');
    fireEvent.click(await screen.findByLabelText('The question doesn’t fit this card'));
    press('Send report');
    expect(await screen.findByText('Thanks! We’ll take a look at this card.')).toBeTruthy();
    // The game, whose card, which question and what is wrong, and nothing else.
    expect(server.reports()).toEqual([{ game: 'r1', seat: 2, question: 'fly', should: 'misfit' }]);
    expect(screen.queryByRole('button', { name: 'Is this answer wrong?' })).toBeNull();

    // The verdict stays on the table while Baran chooses: still thanked, and not offered again.
    await screen.findByRole('heading', { name: 'Baran is choosing a question.' });
    expect(screen.getByLabelText('The card says: Erê')).toBeTruthy();
    expect(screen.getByText('Thanks! We’ll take a look at this card.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Is this answer wrong?' })).toBeNull();

    // My own question: I cannot see my card, so I am not asked whether its answer is wrong.
    await server.other(3, { kind: 'pass' });
    press(await screen.findByRole('button', { name: 'Ask: Ew dikare bifire?' }).then(() => 'Ask: Ew dikare bifire?'));
    await screen.findByText('Nobody has answered yet.');
    await server.other(2, { kind: 'answer', says: 'no' });
    await server.other(3, { kind: 'answer', says: 'no' });
    expect(await screen.findByLabelText('The card says: Na')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Is this answer wrong?' })).toBeNull();
    expect(server.reports()).toHaveLength(1);
  });
});

describe('the end of a game with friends', () => {
  it('turns every card over, says why the game ended, and lists the points', async () => {
    const server = tableServer(1);
    testAuth.client = server.client;
    renderWithProviders(<WhoAmIScreen id="r1" onExit={() => undefined} />);
    await screen.findByRole('heading', { name: 'Your turn' });
    guess('pisîk');
    await screen.findByRole('heading', { name: 'You are pisîk!' });
    await server.other(2, { kind: 'guess', tile: 'bird' });
    await server.other(3, { kind: 'guess', tile: 'horse' });
    expect(await screen.findByRole('heading', { name: 'Who everyone was' })).toBeTruthy();
    expect(within(table()).getByLabelText('You, pisîk, cat, Points: 10, Questions: 0, Got it')).toBeTruthy();
    expect(within(table()).getByLabelText('Rojda, çûk, bird, Points: 10, Questions: 0, Got it')).toBeTruthy();
    expect(within(table()).getByLabelText('Baran, hesp, horse, Points: 10, Questions: 0, Got it')).toBeTruthy();
    expect(screen.getByText('Nobody is left guessing.')).toBeTruthy();
    expect(screen.getAllByText('Points: 10')).toHaveLength(3);
    await waitFor(() => expect(screen.queryByRole('timer')).toBeNull());
  });
});
