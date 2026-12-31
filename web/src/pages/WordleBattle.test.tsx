import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WordleBattle } from './WordleBattle';
import { renderApp, jsonResponse } from '../test/utils';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const me = { user: { id: 'me', username: 'ada', displayName: 'Ada', email: 'a@b.com', emailVerified: true } };

const seat = (n: number, extra: Record<string, unknown> = {}) => ({
  seat: n,
  userId: `seat:${n}`,
  name: null,
  avatarUrl: null,
  isMe: false,
  isHost: false,
  gone: false,
  ...extra,
});

// The API's shape since the play layer: players by seat, and nobody else's account id.
const lobby = {
  id: 'b1',
  status: 'lobby',
  difficulty: 'medium',
  targetLength: 3,
  maxPlayers: 8,
  createdBy: 'me',
  isHost: true,
  access: 'friends',
  code: 'ABC234',
  endsAt: null,
  nextLobbyId: null,
  players: [seat(1, { userId: 'me', isMe: true, isHost: true })],
  me: { seat: 1, guesses: [], keyboard: {}, status: 'playing', solved: false, remainingAttempts: 6 },
  opponents: [],
  target: null,
};

const activeBattle = {
  ...lobby,
  status: 'active',
  players: [...lobby.players, seat(2, { name: 'Rojda' })],
  opponents: [
    { userId: 'seat:2', seat: 2, name: 'Rojda', avatarUrl: null, guessCount: 1, solved: false, status: 'playing', progress: 1, finished: false, gone: false },
  ],
};

function signedIn(route: (url: string, init?: RequestInit) => Response | undefined): ReturnType<typeof vi.fn> {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const answer = route(url, init);
    if (answer) return answer;
    if (url.includes('/me')) return jsonResponse(200, me);
    return jsonResponse(200, {});
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

describe('WordleBattle', () => {
  it('shows the lobby with its join code on a ticket, and no link, start gated on a second player', async () => {
    signedIn((url) => (url.includes('/wordle/battles/b1') ? jsonResponse(200, lobby) : undefined));
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);

    const ticket = await screen.findByRole('group', { name: 'Join code' });
    expect(within(ticket).getByRole('button', { name: 'Copy the join code A B C 2 3 4' })).toBeInTheDocument();
    expect(within(ticket).getByRole('button', { name: 'Invite friends' })).toBeInTheDocument();
    // The invite link and its Copy link are gone: nothing on the page builds one.
    expect(screen.queryByText(/invite link/i)).toBeNull();
    expect(screen.queryByText(/\/app\/games\/peyvok-battle\?id=/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull();
    expect(await screen.findByRole('button', { name: /waiting for a second player/i })).toBeInTheDocument();
  });

  it('shows no ticket once the battle has no code, and keeps Invite friends', async () => {
    signedIn((url) => (url.includes('/wordle/battles/b1') ? jsonResponse(200, { ...lobby, code: null }) : undefined));
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);

    expect(await screen.findByRole('button', { name: 'Invite friends' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Join code' })).toBeNull();
  });

  it('submits a guess in an active battle', async () => {
    let guessBody: unknown = null;
    signedIn((url, init) => {
      if (url.includes('/wordle/battles/b1/guesses') && init?.method === 'POST') {
        guessBody = init?.body ? JSON.parse(init.body as string) : null;
        return jsonResponse(200, {
          ...activeBattle,
          me: { ...activeBattle.me, guesses: [{ guess: 'kar', letters: ['k', 'a', 'r'], feedback: ['green', 'green', 'green'] }], solved: true, status: 'won' },
        });
      }
      if (url.includes('/wordle/battles/b1')) return jsonResponse(200, activeBattle);
      return undefined;
    });
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);

    await userEvent.click(await screen.findByRole('button', { name: 'k' }));
    await userEvent.click(screen.getByRole('button', { name: 'a' }));
    await userEvent.click(screen.getByRole('button', { name: 'r' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enter' }));

    expect(guessBody).toMatchObject({ word: 'kar' });
    await waitFor(() => expect(screen.getByText(/you solved it/i)).toBeInTheDocument());
  });

  it('names a friend in the lobby, and someone it may not name by seat', async () => {
    const full = { ...lobby, players: [...lobby.players, seat(2, { name: 'Rojda' }), seat(3)] };
    signedIn((url) => (url.includes('/wordle/battles/b1') ? jsonResponse(200, full) : undefined));
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);

    const players = await screen.findByRole('list', { name: /players · 3 of 8/i });
    expect(within(players).getByText('You')).toBeInTheDocument();
    expect(within(players).getByText('Rojda')).toBeInTheDocument();
    expect(within(players).getByText('Player 3')).toBeInTheDocument();
    // The host can ask friends in, and take someone out (asked twice).
    expect(screen.getByRole('button', { name: /invite friends/i })).toBeInTheDocument();
    expect(within(players).getByRole('button', { name: 'Remove Rojda from the game' })).toBeInTheDocument();
  });

  it('removes a player by seat, never by account', async () => {
    const full = { ...lobby, players: [...lobby.players, seat(2, { name: 'Rojda' })] };
    let removed: unknown = null;
    signedIn((url, init) => {
      if (url.includes('/wordle/battles/b1/remove') && init?.method === 'POST') {
        removed = JSON.parse(init.body as string);
        return jsonResponse(200, lobby);
      }
      if (url.includes('/wordle/battles/b1')) return jsonResponse(200, full);
      return undefined;
    });
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);

    const remove = await screen.findByRole('button', { name: 'Remove Rojda from the game' });
    await userEvent.click(remove);
    // Asked twice: it cannot be taken back.
    await userEvent.click(screen.getByRole('button', { name: /^Remove Rojda from the game. Press again/ }));
    await waitFor(() => expect(removed).toEqual({ seat: 2 }));
  });

  it('gives a player who is not the host no host controls', async () => {
    const guest = {
      ...lobby,
      isHost: false,
      createdBy: 'seat:1',
      players: [seat(1, { name: 'Rojda', isHost: true }), seat(2, { userId: 'me', isMe: true })],
      me: { ...lobby.me, seat: 2 },
    };
    signedIn((url) => (url.includes('/wordle/battles/b1') ? jsonResponse(200, guest) : undefined));
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);

    expect(await screen.findByText(/waiting for the host/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /invite friends/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^remove/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Leave game' })).toBeInTheDocument();
  });

  it('tells a latecomer the battle already started, rather than showing a game they are not in', async () => {
    signedIn((url) =>
      url.includes('/wordle/battles/b1') ? jsonResponse(409, { code: 'GAME_STARTED', message: 'this battle has already started' }) : undefined,
    );
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);

    expect(await screen.findByRole('heading', { name: 'Already started' })).toBeInTheDocument();
    expect(screen.getByText('This game has already started.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New battle' })).toHaveAttribute('href', '/app/games/peyvok-battle');
  });

  it('says a battle the host called off is off', async () => {
    signedIn((url) => (url.includes('/wordle/battles/b1') ? jsonResponse(200, { ...lobby, status: 'cancelled' }) : undefined));
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);
    expect(await screen.findByRole('heading', { name: 'Game called off' })).toBeInTheDocument();
  });

  it('names the other player in the results and offers a rematch both must ask for', async () => {
    const finished = { ...activeBattle, status: 'finished', target: 'kar' };
    const results = {
      id: 'b1',
      target: 'kar',
      difficulty: 'medium',
      ranking: [
        { userId: 'me', seat: 1, name: null, avatarUrl: null, isMe: true, rank: 1, solved: true, guessCount: 2, timeMs: 1, progress: 3, xpAwarded: 20, guesses: [] },
        { userId: 'seat:2', seat: 2, name: 'Rojda', avatarUrl: null, isMe: false, rank: 2, solved: false, guessCount: 6, timeMs: null, progress: 1, xpAwarded: 5, guesses: [] },
      ],
    };
    const rematch = { kind: 'pair', offeredByMe: false, offeredByOther: false, otherDeclined: false, nextLobbyId: null, canOpenRound: false, series: null };
    let offered = false;
    signedIn((url, init) => {
      if (url.includes('/play/wordle-battle/b1/rematch')) {
        if (init?.method === 'POST') {
          offered = true;
          return jsonResponse(200, { ...rematch, offeredByMe: true });
        }
        return jsonResponse(200, rematch);
      }
      if (url.includes('/wordle/battles/b1/results')) return jsonResponse(200, results);
      if (url.includes('/wordle/battles/b1')) return jsonResponse(200, finished);
      return undefined;
    });
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);

    expect(await screen.findByText('Rojda')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Rematch' }));
    expect(offered).toBe(true);
    expect(await screen.findByText('Rematch asked. Waiting for Rojda.')).toBeInTheDocument();
  });

  it('says under the word everyone raced for what it means, in the reader’s language', async () => {
    localStorage.setItem('hevalo_locale', 'es');
    const finished = { ...activeBattle, status: 'finished', target: 'kar' };
    const results = { id: 'b1', target: 'kar', meanings: { en: 'work', es: 'trabajo' }, difficulty: 'medium', ranking: [] };
    signedIn((url) => {
      if (url.includes('/wordle/battles/b1/results')) return jsonResponse(200, results);
      if (url.includes('/wordle/battles/b1')) return jsonResponse(200, finished);
      return undefined;
    });
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);
    expect(await screen.findByText('trabajo')).toBeInTheDocument();
  });

  it('says nothing more than the word when nobody has written what it means', async () => {
    const finished = { ...activeBattle, status: 'finished', target: 'kar' };
    signedIn((url) => {
      if (url.includes('/wordle/battles/b1/results')) return jsonResponse(200, { id: 'b1', target: 'kar', meanings: {}, difficulty: 'medium', ranking: [] });
      if (url.includes('/wordle/battles/b1')) return jsonResponse(200, finished);
      return undefined;
    });
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);
    expect(await screen.findByText('The word was kar.')).toBeInTheDocument();
    expect(document.querySelector('.wg-meaning-line')).toBeNull();
  });

  it('shows no rank change after the results, nor asks for one', async () => {
    const finished = { ...activeBattle, status: 'finished', target: 'kar' };
    const asked: string[] = [];
    signedIn((url) => {
      asked.push(url);
      if (url.includes('/wordle/battles/b1/results')) return jsonResponse(200, { id: 'b1', target: 'kar', difficulty: 'medium', ranking: [] });
      if (url.includes('/wordle/battles/b1')) return jsonResponse(200, finished);
      return undefined;
    });
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);
    expect(await screen.findByText('The word was kar.')).toBeInTheDocument();
    expect(asked.some((url) => url.includes('/ranks/'))).toBe(false);
  });

  it('makes a new battle through the play layer, with its difficulty, and goes to its lobby', async () => {
    let created: unknown = null;
    signedIn((url, init) => {
      if (url.includes('/play/lobbies') && init?.method === 'POST') {
        created = JSON.parse(init.body as string);
        return jsonResponse(201, { game: 'wordle-battle', lobbyId: 'b9', invited: 0 });
      }
      if (url.includes('/friends')) return jsonResponse(200, { friends: [] });
      if (url.includes('/wordle/battles/b9')) return jsonResponse(200, { ...lobby, id: 'b9' });
      return undefined;
    });
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle']);

    await userEvent.click(await screen.findByRole('radio', { name: 'Hard' }));
    await userEvent.click(screen.getByRole('button', { name: 'Create game' }));
    await waitFor(() => expect(created).toEqual({ game: 'wordle-battle', settings: { difficulty: 'hard', access: 'friends' } }));
    // Its lobby, with the code to hand out.
    expect(await screen.findByRole('button', { name: 'Copy the join code A B C 2 3 4' })).toBeInTheDocument();
  });
});

/* A battle says how long is left, tells the truth about who won, and counts guesses as people do. */
describe('WordleBattle, while it runs and once it is over', () => {
  it('shows the battle’s clock from what the server says is left, and warns in the last minute', async () => {
    signedIn((url) => (url.includes('/wordle/battles/b1') ? jsonResponse(200, { ...activeBattle, remainingMs: 9 * 60_000 + 42_000 }) : undefined));
    const first = renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);
    const clock = await screen.findByRole('timer', { name: 'Time left' });
    expect(clock).toHaveTextContent(/^9:4[12]$/);
    expect(clock).not.toHaveClass('is-low');
    first.unmount();

    signedIn((url) => (url.includes('/wordle/battles/b1') ? jsonResponse(200, { ...activeBattle, remainingMs: 45_000 }) : undefined));
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);
    expect(await screen.findByRole('timer', { name: 'Time left' })).toHaveClass('is-low');
  });

  it('says one guess as one, and keeps the letters found for the bar and a screen reader', async () => {
    const battle = { ...activeBattle, me: { ...activeBattle.me, guesses: [{ guess: 'mal', letters: ['m', 'a', 'l'], feedback: ['gray', 'green', 'gray'] }] } };
    signedIn((url) => (url.includes('/wordle/battles/b1') ? jsonResponse(200, battle) : undefined));
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);
    expect(await screen.findAllByText('1 guess')).toHaveLength(2);
    expect(screen.queryByText(/1 guesses/)).toBeNull();
    expect(screen.getByText('1/3 letters')).toHaveClass('sr-only');
  });

  it('never tells a player who did not find the word that they won', async () => {
    const results = {
      id: 'b1',
      target: 'kar',
      difficulty: 'medium',
      ranking: [
        { userId: 'me', seat: 1, name: null, avatarUrl: null, isMe: true, rank: 1, solved: false, guessCount: 6, progress: 2, xpAwarded: 10 },
        { userId: 'seat:2', seat: 2, name: 'Rojda', avatarUrl: null, isMe: false, rank: 2, solved: false, guessCount: 6, progress: 1, xpAwarded: 5 },
      ],
    };
    signedIn((url) => {
      if (url.includes('/wordle/battles/b1/results')) return jsonResponse(200, results);
      if (url.includes('/wordle/battles/b1')) return jsonResponse(200, { ...activeBattle, status: 'finished', target: 'kar' });
      return undefined;
    });
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);
    expect(await screen.findByRole('heading', { name: 'Nobody found the word. You came closest!' })).toBeInTheDocument();
    expect(screen.queryByText('You won!')).toBeNull();
    // Each name whole, with its score under it.
    expect(screen.getByText('Rojda').closest('.rank-row')).toHaveClass('is-stacked');
  });

  it('calls a first place somebody else has too a draw, not a win and not the closest', async () => {
    const results = {
      id: 'b1',
      target: 'kar',
      difficulty: 'medium',
      ranking: [
        { userId: 'me', seat: 1, name: null, avatarUrl: null, isMe: true, rank: 1, solved: false, guessCount: 1, progress: 0, xpAwarded: 10 },
        { userId: 'seat:2', seat: 2, name: 'Rojda', avatarUrl: null, isMe: false, rank: 1, solved: false, guessCount: 1, progress: 0, xpAwarded: 10 },
      ],
    };
    signedIn((url) => {
      if (url.includes('/wordle/battles/b1/results')) return jsonResponse(200, results);
      if (url.includes('/wordle/battles/b1')) return jsonResponse(200, { ...activeBattle, status: 'finished', target: 'kar' });
      return undefined;
    });
    renderApp(<WordleBattle />, ['/app/games/peyvok-battle?id=b1']);
    expect(await screen.findByRole('heading', { name: 'It’s a draw!' })).toBeInTheDocument();
    expect(screen.queryByText(/came closest/)).toBeNull();
  });
});
