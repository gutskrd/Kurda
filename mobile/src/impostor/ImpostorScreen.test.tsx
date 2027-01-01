// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeClient, fail, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { resetCourseDialect } from '../learn/courseDialect';
import { forgetPartyOffers } from '../party/offer';
import { forgetImpostorCategories } from './categories';
import { ImpostorScreen } from './ImpostorScreen';

/**
 * Xapînok on the phone, phase by phase: the start where it is offered and where not, the lobby, a clue turn, the
 * impostor's card without the word, the vote, the caught impostor's guess, the reveal and why an impostor got away, and
 * the start in the learner's own Kurdish.
 */

vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../realtime/useUserEvents', () => ({ useUserEvents: () => undefined }));
vi.mock('../realtime/RealtimeProvider', () => ({
  useRealtimeState: () => 'open',
  useRealtimeReconnect: () => undefined,
  useRealtime: () => null,
  useRealtimeListener: () => undefined,
}));

// Stand-in Kurdish for the fixtures, never shown to a learner.
const seat = (n: number, extra: Record<string, unknown> = {}) => ({
  seat: n,
  userId: `seat:${n}`,
  name: null,
  avatarUrl: null,
  isMe: false,
  isHost: false,
  gone: false,
  away: false,
  team: null,
  bot: null,
  ...extra,
});
const rated = { rated: false, counts: null, friendlyReason: null, damped: false };
const players = [seat(1, { userId: 'me', isMe: true, isHost: true }), seat(2, { name: 'Rojda' }), seat(3, { name: 'Baran' }), seat(4)];
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();

function room(over: Record<string, unknown> = {}) {
  return {
    id: 'g1',
    game: 'impostor',
    mode: 'group',
    status: 'lobby',
    version: 1,
    serverNow: new Date().toISOString(),
    dialect: 'kmr',
    settings: { dialect: 'kmr', difficulty: 'beginner', clueSeconds: 30 },
    access: 'friends',
    code: 'IMP234',
    rated,
    minPlayers: 3,
    maxPlayers: 8,
    teams: 0,
    isHost: true,
    canControl: true,
    createdBy: 'me',
    nextLobbyId: null,
    players: [seat(1, { userId: 'me', isMe: true, isHost: true })],
    me: { seat: 1, team: null },
    startedAt: null,
    finishedAt: null,
    results: null,
    board: null,
    ...over,
  };
}

function board(over: Record<string, unknown> = {}) {
  return {
    dialect: 'kmr',
    phase: 'clues',
    rounds: 2,
    hint: { ku: 'heywan', meanings: { en: 'animal' } },
    hand: { role: 'player', word: 'pisîk', meanings: { en: 'cat' } },
    order: [1, 2, 3, 4],
    turn: { seat: 1, round: 1, n: 2, startedAt: iso(-5_000), endsAt: iso(25_000) },
    clues: [{ round: 1, seat: 4, text: 'nerm' }],
    vote: null,
    accused: null,
    guess: null,
    reveal: null,
    seats: [1, 2, 3, 4].map((s) => ({ seat: s, left: false, score: null })),
    yourTurn: true,
    yourVote: false,
    yourGuess: false,
    endedBy: null,
    ...over,
  };
}

const active = (b: Record<string, unknown> = {}, over: Record<string, unknown> = {}) => room({ status: 'active', code: null, players, board: board(b), ...over });
const quiet = { 'GET /play/invites': ok({ incoming: [], outgoing: [] }) };
const offered = (kmr: boolean) => ({
  'GET /games/availability?dialect=kmr': ok({ dialect: 'kmr', games: [{ id: 'impostor', available: kmr, difficulties: kmr ? ['beginner'] : [], levels: {}, levelled: true, minimum: 12 }] }),
  'GET /games/availability?dialect=ckb': ok({ dialect: 'ckb', games: [] }),
});

describe('ImpostorScreen', () => {
  afterEach(() => {
    cleanup();
    forgetPartyOffers();
    forgetImpostorCategories();
    resetCourseDialect();
  });

  it('says plainly where it is not offered, and explains the game where it is', async () => {
    testAuth.client = fakeClient({ ...quiet, ...offered(false) });
    renderWithProviders(<ImpostorScreen onExit={() => undefined} />);
    expect(await screen.findByText('Xapînok isn’t offered in Kurmancî or Soranî yet.')).toBeTruthy();
    cleanup();
    forgetPartyOffers();
    testAuth.client = fakeClient({ ...quiet, ...offered(true) });
    renderWithProviders(<ImpostorScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'How to play' }));
    // the seats each way of playing takes
    expect(await screen.findByText('Party game · 3 to 8 online · up to 10 on one phone')).toBeTruthy();
    expect(screen.getByText('Vote for the impostor. A tie still catches them if they’re among the most voted. Once caught, they get one guess at the word.')).toBeTruthy();
  });

  it('shows the lobby with its settings, and Start waiting for a third player', async () => {
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/impostor/g1': ok(room({ players: [seat(1, { userId: 'me', isMe: true, isHost: true }), seat(2, { name: 'Rojda' })] })) });
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    expect(await screen.findByText('Kurmancî · Easy · 30 s')).toBeTruthy();
    expect(screen.getByText('Waiting for more players…')).toBeTruthy();
  });

  it('names the category the host chose to everyone waiting in the lobby', async () => {
    testAuth.client = fakeClient({
      ...quiet,
      'GET /mp/impostor/g1': ok(room({ settings: { dialect: 'kmr', difficulty: 'beginner', clueSeconds: 60, category: 'animals' } })),
      'GET /games/impostor/couch?dialect=kmr': ok({
        dialect: 'kmr',
        difficulties: [{ difficulty: 'beginner', cards: 16, categories: [{ slug: 'animals', ku: 'heywan', meanings: { en: 'animal' }, cards: 8 }] }],
      }),
    });
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    expect(await screen.findByText('Kurmancî · Easy · heywan · 60 s')).toBeTruthy();
  });

  it('puts the speaker in the light, shows your card and the clues, and checks your clue before sending it', async () => {
    const client = fakeClient({
      ...quiet,
      'GET /mp/impostor/g1': ok(active()),
      'POST /mp/impostor/g1/moves': ok({ view: active({ yourTurn: false, turn: { seat: 2, round: 1, n: 3, startedAt: iso(0), endsAt: iso(30_000) } }), outcome: { kind: 'clue' } }),
    });
    testAuth.client = client;
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    expect(await screen.findByText('Your turn: give a clue')).toBeTruthy();
    expect(screen.getByText('pisîk')).toBeTruthy();
    expect(screen.getByText('cat')).toBeTruthy();
    expect(screen.getByLabelText('You, speaking')).toBeTruthy();
    expect(screen.getAllByText('nerm')).toHaveLength(1);
    expect(screen.getByRole('timer', { name: /seconds left/ })).toBeTruthy();

    const input = screen.getByLabelText('Your clue');
    fireEvent.change(input, { target: { value: 'pisîka me' } });
    expect(await screen.findByText('That says the word. Try another clue')).toBeTruthy();
    fireEvent.change(input, { target: { value: 'şîr vedixwe' } });
    act(() => input.focus());
    fireEvent.click(screen.getByRole('button', { name: 'Give the clue' }));
    await waitFor(() => expect(client.calls.find((c) => c.method === 'POST' && c.path.endsWith('/moves'))?.body).toEqual({ clue: 'şîr vedixwe' }));
    expect(await screen.findByText('Rojda is giving a clue…')).toBeTruthy();
    // The clue is given: the keyboard leaves the table to be looked at.
    expect(document.activeElement).not.toBe(input);
    expect(screen.getByLabelText('Your clue')).toBe(input);
  });

  it('says the chat pipeline’s refusal of a clue in the reader’s words', async () => {
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/impostor/g1': ok(active()), 'POST /mp/impostor/g1/moves': fail({ status: 422, code: 'TEXT_NOT_ALLOWED' }) });
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    fireEvent.change(await screen.findByLabelText('Your clue'), { target: { value: 'gelek germ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Give the clue' }));
    expect(await screen.findByText('That can’t be said here. Try other words.')).toBeTruthy();
  });

  it('says why a clue with contact details was refused', async () => {
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/impostor/g1': ok(active()), 'POST /mp/impostor/g1/moves': fail({ status: 422, code: 'GAME_CONTACT' }) });
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    fireEvent.change(await screen.findByLabelText('Your clue'), { target: { value: 'gelek germ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Give the clue' }));
    expect(await screen.findByText('Phone numbers, email addresses, links and usernames from other apps can’t be used in games.')).toBeTruthy();
  });

  it('tells the impostor what they are, with the category and never the word', async () => {
    testAuth.client = fakeClient({
      ...quiet,
      'GET /mp/impostor/g1': ok(active({ hand: { role: 'impostor' }, yourTurn: false, turn: { seat: 3, round: 1, n: 2, startedAt: iso(0), endsAt: iso(30_000) } })),
    });
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    expect(await screen.findByText('You’re the impostor')).toBeTruthy();
    expect(screen.getByText('heywan')).toBeTruthy();
    expect(screen.queryByText('pisîk')).toBeNull();
    // Not their turn: a clue can be written ahead, and neither sent nor skipped yet.
    fireEvent.change(screen.getByLabelText('Your clue'), { target: { value: 'biçûk' } });
    expect(screen.getByRole('button', { name: 'Give the clue' }).getAttribute('aria-disabled')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Skip my turn' })).toBeNull();
  });

  it('skips a turn no clue comes to mind for, and puts the box away once the last clue is given', async () => {
    const given = [1, 2].map((round) => ({ round, seat: 1, text: null }));
    const client = fakeClient({
      ...quiet,
      'GET /mp/impostor/g1': ok(active({})),
      'POST /mp/impostor/g1/moves': ok({ view: active({ yourTurn: false, clues: given, turn: { seat: 3, round: 2, n: 6, startedAt: iso(0), endsAt: iso(30_000) } }), outcome: { kind: 'skip' } }),
    });
    testAuth.client = client;
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Skip my turn' }));
    await waitFor(() => expect(client.calls.find((c) => c.path === '/mp/impostor/g1/moves')?.body).toEqual({ skip: true }));
    await waitFor(() => expect(screen.queryByLabelText('Your clue')).toBeNull());
  });

  it('votes for anyone but yourself, and says who has voted', async () => {
    const voting = { phase: 'vote', turn: null, yourTurn: false, yourVote: true, vote: { startedAt: iso(-1_000), endsAt: iso(40_000), voted: [3], mine: null } };
    const client = fakeClient({
      ...quiet,
      'GET /mp/impostor/g1': ok(active(voting)),
      'POST /mp/impostor/g1/moves': ok({ view: active({ ...voting, yourVote: false, vote: { ...voting.vote, voted: [3, 1], mine: 2 } }), outcome: { kind: 'vote', seat: 2 } }),
    });
    testAuth.client = client;
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    expect(await screen.findByText('1 of 4 have voted')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Vote for You' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Vote for Rojda' }));
    await waitFor(() => expect(client.calls.find((c) => c.method === 'POST' && c.path.endsWith('/moves'))?.body).toEqual({ vote: 2 }));
    expect(await screen.findByText('You voted for Rojda')).toBeTruthy();
  });

  it('lets a player who cannot tell say so: a vote for nobody, that still counts as theirs', async () => {
    const voting = { phase: 'vote', turn: null, yourTurn: false, yourVote: true, vote: { startedAt: iso(-1_000), endsAt: iso(40_000), voted: [], mine: null } };
    const client = fakeClient({
      ...quiet,
      'GET /mp/impostor/g1': ok(active(voting)),
      'POST /mp/impostor/g1/moves': ok({ view: active({ ...voting, yourVote: false, vote: { ...voting.vote, voted: [1], mine: 0 } }), outcome: { kind: 'vote', seat: 0 } }),
    });
    testAuth.client = client;
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'I’m not sure' }));
    await waitFor(() => expect(client.calls.find((c) => c.method === 'POST' && c.path.endsWith('/moves'))?.body).toEqual({ vote: 0 }));
    expect(await screen.findByText('You said you’re not sure')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Vote for/ })).toBeNull();
  });

  it('lays each player’s clues under their face, and says who gave none', async () => {
    testAuth.client = fakeClient({
      ...quiet,
      'GET /mp/impostor/g1': ok(active({ clues: [{ round: 1, seat: 2, text: 'nerm' }, { round: 1, seat: 3, text: null }, { round: 2, seat: 2, text: 'spî' }] })),
    });
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    expect(await screen.findByLabelText('Rojda, nerm, spî')).toBeTruthy();
    expect(screen.getByLabelText('Baran, no clue')).toBeTruthy();
    expect(screen.queryByText('Votes')).toBeNull();
  });

  it('lets the caught impostor guess from four words', async () => {
    const guessing = active({
      phase: 'guess',
      turn: null,
      yourTurn: false,
      hand: { role: 'impostor' },
      accused: { seat: 1, votes: 3 },
      guess: { seat: 1, startedAt: iso(-1_000), endsAt: iso(20_000), options: ['kûçik', 'pisîk', 'hesp', 'mişk'] },
      yourGuess: true,
    });
    const client = fakeClient({ ...quiet, 'GET /mp/impostor/g1': ok(guessing), 'POST /mp/impostor/g1/moves': ok({ view: guessing, outcome: { kind: 'guess', right: false } }) });
    testAuth.client = client;
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    expect(await screen.findByText('You were caught!')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'mişk' }));
    await waitFor(() => expect(client.calls.find((c) => c.method === 'POST' && c.path.endsWith('/moves'))?.body).toEqual({ guess: 3 }));
  });

  it('turns every card over at the reveal: the word, the impostor, the votes and the clues', async () => {
    testAuth.client = fakeClient({
      ...quiet,
      'GET /mp/impostor/g1': ok(
        room({
          status: 'finished',
          code: null,
          players,
          results: [
            { seat: 1, place: 1, score: 3, xpAwarded: 60 },
            { seat: 3, place: 2, score: 0, xpAwarded: 15 },
            { seat: 2, place: 2, score: 0, xpAwarded: 15 },
          ],
          board: board({
            phase: 'reveal',
            turn: null,
            yourTurn: false,
            endedBy: 'escaped',
            clues: [{ round: 1, seat: 2, text: 'nerm' }],
            reveal: { impostor: 2, word: 'pisîk', meanings: { en: 'cat' }, caught: false, guessed: null, guessedRight: false, votes: [{ seat: 1, for: 3 }] },
          }),
        }),
      ),
    });
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    expect(await screen.findByLabelText('The impostor was Rojda')).toBeTruthy();
    expect(screen.getByLabelText('The word was pisîk, cat')).toBeTruthy();
    expect(screen.getByText('The impostor slipped away.')).toBeTruthy();
    // One row a player: the clues, and who voted for them. The viewer's own vote reads with their name, as everyone else's does.
    expect(screen.getByLabelText('Rojda, Impostor, Points: 0, nerm')).toBeTruthy();
    expect(screen.getByLabelText('Baran, Points: 0, no clue, rojda voted for Baran')).toBeTruthy();
    expect(screen.getByText('Points: 3')).toBeTruthy();
  });

  it('says why the impostor got away: the table voted out someone else, or the votes were tied', async () => {
    const escaped = (accused: { seat: number; votes: number } | null, escape: string, votes: Array<{ seat: number; for: number | null }>) =>
      ok(
        room({
          status: 'finished',
          code: null,
          players,
          results: [1, 2, 3, 4].map((s) => ({ seat: s, place: s === 2 ? 1 : 2, score: s === 2 ? 3 : 0, xpAwarded: 15 })),
          board: board({
            phase: 'reveal',
            turn: null,
            yourTurn: false,
            endedBy: 'escaped',
            accused,
            reveal: { impostor: 2, word: 'pisîk', meanings: { en: 'cat' }, caught: false, guessed: null, guessedRight: false, votes, escape },
          }),
        }),
      );
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/impostor/g1': escaped({ seat: 3, votes: 2 }, 'wrong-out', [{ seat: 1, for: 3 }, { seat: 2, for: 3 }, { seat: 3, for: 0 }, { seat: 4, for: null }]) });
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    expect(await screen.findByText('The players voted out Baran, but they weren’t the impostor.')).toBeTruthy();
    // Why they got away is the one line; that they did is the headline.
    expect(screen.queryByText('The impostor slipped away.')).toBeNull();
    // A vote of "not sure" is said as one, and a vote never cast as that.
    expect(screen.getByLabelText('Baran wasn’t sure, Player 4 didn’t vote')).toBeTruthy();
    cleanup();

    testAuth.client = fakeClient({ ...quiet, 'GET /mp/impostor/g1': escaped(null, 'tie', [{ seat: 1, for: 3 }, { seat: 3, for: 1 }]) });
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    expect(await screen.findByText('The votes were tied.')).toBeTruthy();
    // the table hears it in its own headline, even without a first place
    expect(screen.getByRole('heading', { name: 'The impostor got away.' })).toBeTruthy();
  });

  it('tells the impostor they fooled the table', async () => {
    testAuth.client = fakeClient({
      ...quiet,
      'GET /mp/impostor/g1': ok(
        room({
          status: 'finished',
          code: null,
          players,
          results: [1, 2, 3, 4].map((s) => ({ seat: s, place: s === 1 ? 1 : 2, score: s === 1 ? 3 : 0, xpAwarded: 15 })),
          board: board({
            phase: 'reveal',
            turn: null,
            yourTurn: false,
            endedBy: 'escaped',
            accused: null,
            reveal: { impostor: 1, word: 'pisîk', meanings: { en: 'cat' }, caught: false, guessed: null, guessedRight: false, votes: [], escape: 'no-votes' },
          }),
        }),
      ),
    });
    renderWithProviders(<ImpostorScreen id="g1" onExit={() => undefined} />);
    expect(await screen.findByRole('heading', { name: 'You fooled them!' })).toBeTruthy();
  });
});
