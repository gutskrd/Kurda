import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { quizRules, type QuizQuestion, type QuizState } from '@kurda/shared';
import { jsonResponse, withBothDialects } from '../test/utils';
import { renderPlay, where } from '../play/testing';
import { forgetMpAvailability } from '../games/mpAvailability';
import { Quiz } from './Quiz';

/*
 * Şeva Pirsan on the website: the start with its one line about bigger rooms, the lobby, the host's screen and a
 * player's phone through a question and its reveal, and the podium. The fake room runs `quizRules` and answers with
 * the rules' view for the reader's seat, so the tests show what a real room would.
 */

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  forgetMpAvailability();
});

const AHEAD = new Date(Date.now() + 30 * 86_400_000).toISOString();
const ME = { id: 'me', username: 'ada', displayName: 'Ada', emailVerified: true };
type Call = { url: string; method: string; body: unknown };
type Route = unknown | ((body: unknown) => unknown);

/** A signed-in reader, and a server that answers by method and a piece of the address; `{ status, body }` answers with that status. */
function serve(routes: Record<string, Route>, user: Record<string, unknown> = ME, calls: Call[] = []): Call[] {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  const answers = withBothDialects(routes);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body: unknown = init?.body ? JSON.parse(init.body as string) : null;
      calls.push({ url, method, body });
      const key = Object.keys(answers).find((k) => {
        const [m, path] = k.includes(' ') ? k.split(' ') : ['GET', k];
        return m === method && url.includes(path!);
      });
      if (key) {
        const route = answers[key];
        const answer: unknown = typeof route === 'function' ? (route as (b: unknown) => unknown)(body) : route;
        if (answer && typeof answer === 'object' && 'status' in answer && 'body' in answer) return jsonResponse((answer as { status: number }).status, (answer as { body: unknown }).body);
        return jsonResponse(200, answer);
      }
      if (url.endsWith('/me')) return jsonResponse(200, { user });
      return jsonResponse(200, {});
    }),
  );
  return calls;
}

const offered = (group: boolean) => ({ '/mp/quiz/availability': { dialects: [{ dialect: 'kmr', group, solo: false }] } });
const PLUS_LINE = 'Rooms hosted by Hevalo+ members seat up to 50 players.';

describe('Şeva Pirsan, the start', () => {
  it('says how a night goes, makes a room in the variety and length chosen, and leaves its size to the server', async () => {
    const calls = serve({ ...offered(true), 'POST /play/lobbies': { game: 'quiz', lobbyId: 'q9', invited: 0 } });
    renderPlay(<Quiz />, { route: '/app/games/quiz' });
    expect(await screen.findByText('The host puts the quiz on a screen everyone can see.')).toBeInTheDocument();
    expect(screen.getByText('After the last question, the top three take the podium.')).toBeInTheDocument();
    const length = await screen.findByRole('radiogroup', { name: 'Questions' });
    expect(within(length).getByRole('radio', { name: '10 questions' })).toBeChecked();
    await userEvent.click(within(length).getByRole('radio', { name: '15 questions' }));
    await userEvent.click(screen.getByRole('button', { name: 'Create game' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST' && c.url.endsWith('/play/lobbies'))?.body).toEqual({ game: 'quiz', settings: { dialect: 'kmr', questions: 15, access: 'friends', hostPlays: false } }),
    );
    await waitFor(() => expect(where()).toBe('/app/games/quiz?id=q9'));
  });

  it('tells a known adult who is not a member, once and calmly, that members’ rooms seat fifty', async () => {
    serve(offered(true), { ...ME, knownAdult: true });
    renderPlay(<Quiz />, { route: '/app/games/quiz' });
    const line = await screen.findByText(PLUS_LINE, { exact: false });
    expect(within(line).getByRole('link', { name: 'About Hevalo+' })).toHaveAttribute('href', '/app/plus?from=host');
    expect(screen.getAllByText(PLUS_LINE, { exact: false })).toHaveLength(1);
  });

  it('says nothing of membership to a member, or to anyone not known to be an adult', async () => {
    for (const user of [{ ...ME, knownAdult: true, premiumUntil: AHEAD }, { ...ME, knownAdult: false }, ME]) {
      serve(offered(true), user);
      const page = renderPlay(<Quiz />, { route: '/app/games/quiz' });
      await screen.findByRole('button', { name: 'Create game' });
      expect(screen.queryByText(PLUS_LINE, { exact: false })).toBeNull();
      expect(document.querySelector('a[href^="/app/plus"]')).toBeNull();
      page.unmount();
      vi.unstubAllGlobals();
      forgetMpAvailability();
    }
  });

  it('is not offered without enough approved words, and makes no room', async () => {
    serve(offered(false));
    renderPlay(<Quiz />, { route: '/app/games/quiz' });
    expect(await screen.findByText('Şeva Pirsan isn’t available in Kurmancî or Soranî yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create game' })).toBeNull();
  });
});

// ---------- a room ----------

// stand-in Kurdish for the fixtures, never shown to a learner
const DECK: QuizQuestion[] = [
  { ku: 'av', options: [{ en: 'bread' }, { en: 'water' }, { en: 'house' }, { en: 'tree' }], answer: 1 },
  { ku: 'nan', options: [{ en: 'bread' }, { en: 'water' }, { en: 'sun' }, { en: 'road' }], answer: 0 },
];
const SIDES = { words: ['nan', 'av', 'mal', 'dar'], options: [{ en: 'bread' }, { en: 'water' }, { en: 'house' }, { en: 'tree' }] };
const KINDS: Record<'word' | 'odd' | 'proverb', QuizQuestion> = {
  word: { kind: 'word', ku: 'av', ...SIDES, answer: 1 },
  odd: { kind: 'odd', ku: 'av', ...SIDES, answer: 1 },
  proverb: { kind: 'proverb', ku: 'Av û nan.', words: ['nan', 'dar', 'mal', 'roj'], options: [], answer: 0, line: { before: 'Av û', after: '.', meaning: { en: 'Water and bread.' } } },
};
const seat = (n: number, extra: Record<string, unknown> = {}) => ({ seat: n, userId: `seat:${n}`, name: null, avatarUrl: null, isMe: false, isHost: false, gone: false, away: false, team: null, bot: null, ...extra });

/**
 * A room under way: the host in seat 1 and Rojda, Baran and Dilan answering in seats 2 to 4. The reader sits in `mine`;
 * `play` answers for anyone, the page's own answers arrive through the route, and `tick` runs the room's clock on to
 * its next deadline, as the server's timers would.
 */
function room(mine: number, opts: { status?: 'lobby' | 'active'; maxPlayers?: number; user?: Record<string, unknown>; deck?: QuizQuestion[] } = {}) {
  let shift = 0;
  const now = () => Date.now() + shift;
  let state: QuizState = quizRules.init(
    { dialect: 'kmr', questions: 5, deck: opts.deck ?? DECK },
    [1, 2, 3, 4].map((n) => ({ seat: n, team: null, bot: null, host: n === 1 })),
    { now: now(), seed: 'a-seed' },
  );
  let version = 1;
  const names: Record<number, string> = { 1: 'Ada', 2: 'Rojda', 3: 'Baran', 4: 'Dilan' };
  const view = () => {
    const done = quizRules.finished(state);
    const lobby = opts.status === 'lobby';
    return {
      id: 'r1',
      game: 'quiz',
      mode: 'group',
      status: lobby ? 'lobby' : done ? 'finished' : 'active',
      version,
      serverNow: new Date(now()).toISOString(),
      dialect: 'kmr',
      settings: { dialect: 'kmr', questions: 5 },
      access: 'friends',
      code: lobby ? 'ABC234' : null,
      rated: { rated: false, counts: null, friendlyReason: null, damped: false },
      minPlayers: 2,
      maxPlayers: opts.maxPlayers ?? 9,
      teams: 0,
      isHost: mine === 1,
      hostPlays: false,
      canControl: mine === 1,
      createdBy: mine === 1 ? 'me' : 'seat:1',
      nextLobbyId: null,
      players: [1, 2, 3, 4].map((n) => seat(n, n === mine ? { userId: 'me', isMe: true, isHost: n === 1 } : { name: names[n], isHost: n === 1 })),
      me: { seat: mine, team: null },
      startedAt: lobby ? null : new Date().toISOString(),
      finishedAt: done ? new Date().toISOString() : null,
      results: done ? quizRules.places(state).map((p) => ({ seat: p.seat, place: p.place, score: p.score, xpAwarded: 0 })) : null,
      board: lobby ? null : quizRules.viewFor(state, mine),
    };
  };
  const play = (by: number, choice: number) => {
    const res = quizRules.apply(state, by, { choice }, now());
    if (!res.ok) throw new Error(`the rules refused seat ${by}: ${res.reason}`);
    state = res.state;
    version += 1;
  };
  const calls = serve(
    {
      'POST /mp/quiz/r1/moves': (body: unknown) => {
        const res = quizRules.apply(state, mine, body as { choice: number }, now());
        if (!res.ok) return { status: 409, body: { code: 'MOVE_REFUSED', message: 'that answer is not open now', details: { reason: res.reason } } };
        state = res.state;
        version += 1;
        return { view: view(), outcome: res.outcome };
      },
      '/mp/quiz/r1': () => view(),
    },
    opts.user ?? ME,
  );
  return {
    play,
    moves: () => calls.filter((c) => c.method === 'POST' && c.url.endsWith('/moves')).map((c) => c.body),
    /** the open question's clock run out, or the reveal over and the next question open */
    tick: () => {
      shift = Math.max(shift, state.endsAt - Date.now());
      state = quizRules.timeout(state, [], now());
      version += 1;
    },
  };
}

/** The room on the page, and a way to tell it the room has moved. */
function open() {
  const { realtime } = renderPlay(<Quiz />, { route: '/app/games/quiz?id=r1' });
  return () => act(() => realtime.emit({ type: 'play_changed', game: 'quiz', lobbyId: 'r1' }));
}

describe('Şeva Pirsan, waiting to start', () => {
  it('says how many a free host’s room seats, and tells that host the one line about bigger rooms', async () => {
    room(1, { status: 'lobby', user: { ...ME, knownAdult: true } });
    open();
    expect(await screen.findByText(/5 questions · Up to 8 players/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'About Hevalo+' })).toHaveAttribute('href', '/app/plus?from=host');
  });

  it('says nothing of membership in a member’s room of fifty, nor to a player who is not the host', async () => {
    room(1, { status: 'lobby', maxPlayers: 51, user: { ...ME, knownAdult: true, premiumUntil: AHEAD } });
    const first = renderPlay(<Quiz />, { route: '/app/games/quiz?id=r1' });
    expect(await screen.findByText(/Up to 50 players/)).toBeInTheDocument();
    expect(screen.queryByText(PLUS_LINE, { exact: false })).toBeNull();
    first.unmount();
    vi.unstubAllGlobals();

    room(2, { status: 'lobby', user: { ...ME, knownAdult: true } });
    open();
    expect(await screen.findByText(/Up to 8 players/)).toBeInTheDocument();
    expect(screen.queryByText(PLUS_LINE, { exact: false })).toBeNull();
  });
});

describe('Şeva Pirsan, the host’s screen', () => {
  it('shows the word, its four meanings and who has answered, then the right one with how many chose each, and the scores', async () => {
    const r = room(1);
    const changed = open();
    expect(await screen.findByText('You’re hosting: show this screen to the room.')).toBeInTheDocument();
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(screen.getByText('av')).toHaveAttribute('lang', 'ku');
    for (const meaning of ['bread', 'water', 'house', 'tree']) expect(screen.getByText(meaning)).toBeInTheDocument();
    expect(screen.getByText('0 of 3 have answered')).toBeInTheDocument();
    // the host never answers, and nothing on the page says which meaning is right yet
    expect(screen.queryByRole('button', { name: 'water' })).toBeNull();
    expect(document.querySelector('.quiz-option.is-right')).toBeNull();

    r.play(2, 1);
    changed();
    expect(await screen.findByText('1 of 3 have answered')).toBeInTheDocument();
    expect(document.querySelector('.quiz-option.is-right')).toBeNull();

    r.play(3, 1);
    r.play(4, 0);
    changed();
    await waitFor(() => expect(document.querySelector('.quiz-option.is-right')).toHaveTextContent('water, Right answer'));
    expect(document.querySelector('.quiz-option.is-right .quiz-option-tally')).toHaveTextContent('2');
    const scores = screen.getByRole('list', { name: 'Scores' });
    expect(within(scores).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('Rojda'),
      expect.stringContaining('Baran'),
      expect.stringContaining('Dilan'),
    ]);
  });
});

describe('Şeva Pirsan, a player’s phone', () => {
  it('takes one answer from four keys, waits for the others, then says it was right and what it scored', async () => {
    const r = room(2);
    const changed = open();
    const keys = await screen.findByRole('group', { name: 'Pick the meaning' });
    expect(within(keys).getAllByRole('button').map((b) => b.textContent)).toEqual(['bread', 'water', 'house', 'tree']);
    await userEvent.click(within(keys).getByRole('button', { name: 'water' }));
    await waitFor(() => expect(r.moves()).toEqual([{ choice: 1 }]));
    expect(await screen.findByText('Answer sent. Waiting for the others.')).toBeInTheDocument();
    expect(within(keys).getByRole('button', { name: 'water' })).toHaveAttribute('aria-pressed', 'true');
    for (const b of within(keys).getAllByRole('button')) expect(b).toBeDisabled();

    r.play(3, 0);
    r.play(4, 0);
    changed();
    expect(await screen.findByText(/^Right! \+\d+ points$/)).toBeInTheDocument();
    // the right meaning is said on its key as well as shown
    expect(within(keys).getByRole('button', { name: /^water\W+Right answer$/ })).toHaveClass('is-right');
  });

  it('says so when the answer was wrong, and when none was given in time', async () => {
    const r = room(3);
    const changed = open();
    await userEvent.click(within(await screen.findByRole('group', { name: 'Pick the meaning' })).getByRole('button', { name: 'tree' }));
    r.play(2, 1);
    r.play(4, 1);
    changed();
    expect(await screen.findByText('Not this time.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^water\W+Right answer$/ })).toHaveClass('is-right');
    // the wrong pick turns red once the answer is shown
    expect(screen.getByRole('button', { name: 'tree' })).toHaveClass('is-wrong');
    expect(screen.getByText('Not this time.')).toHaveClass('is-wrong');

    r.tick();
    changed();
    expect(await screen.findByText('Question 2 of 2')).toBeInTheDocument();
    expect(screen.getByText('Pick the meaning')).toBeInTheDocument();
    r.play(2, 0);
    r.play(4, 0);
    r.tick();
    changed();
    expect(await screen.findByText('No answer this time.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^bread\W+Right answer$/ })).toHaveClass('is-right');
  });
});

describe('Şeva Pirsan, the kinds of question', () => {
  it('asks for the Kurdish word of a meaning, and shows what all four mean once it closes', async () => {
    const r = room(2, { deck: [KINDS.word, ...DECK] });
    const changed = open();
    const keys = await screen.findByRole('group', { name: 'Pick the Kurdish word' });
    expect(screen.getByText('water')).toBeInTheDocument();
    expect(within(keys).getAllByRole('button').map((b) => b.textContent)).toEqual(['nan', 'av', 'mal', 'dar']);
    expect(within(keys).getByText('av')).toHaveAttribute('lang', 'ku');
    await userEvent.click(within(keys).getByRole('button', { name: 'nan' }));
    r.play(3, 1);
    r.play(4, 1);
    changed();
    await waitFor(() => expect(within(keys).getByRole('button', { name: /^av\W+water\W+Right answer$/ })).toHaveClass('is-right'));
    expect(within(keys).getByRole('button', { name: /^nan\W+bread$/ })).toHaveClass('is-wrong');
  });

  it('asks which of four does not belong without giving any of them away', async () => {
    room(2, { deck: [KINDS.odd, ...DECK] });
    open();
    const keys = await screen.findByRole('group', { name: 'Which one doesn’t belong?' });
    expect(within(keys).getAllByRole('button')).toHaveLength(4);
    expect(screen.queryByText('water')).toBeNull();
  });

  it('leaves a gap in a proverb, then fills it and says what the proverb means', async () => {
    const r = room(2, { deck: [KINDS.proverb, ...DECK] });
    const changed = open();
    const keys = await screen.findByRole('group', { name: 'Which word finishes this proverb?' });
    expect(screen.getByRole('img', { name: 'blank' })).toHaveTextContent('…');
    await userEvent.click(within(keys).getByRole('button', { name: 'nan' }));
    r.play(3, 1);
    r.play(4, 1);
    changed();
    expect(await screen.findByText('Water and bread.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'nan' })).toHaveTextContent('nan');
  });

  it('says when the last question counts double', async () => {
    const r = room(2);
    const changed = open();
    await screen.findByRole('group', { name: 'Pick the meaning' });
    expect(screen.queryByText('Last question: double points')).toBeNull();
    r.tick();
    r.tick();
    changed();
    expect(await screen.findByText('Last question: double points')).toBeInTheDocument();
  });
});

describe('Şeva Pirsan, the end', () => {
  it('puts the first three on the podium, the first standing in the middle', async () => {
    const r = room(2);
    const changed = open();
    await screen.findByRole('group', { name: 'Pick the meaning' });
    // I am right twice, Dilan once and Baran never
    r.play(2, 1);
    r.play(3, 2);
    r.play(4, 0);
    r.tick();
    r.play(2, 0);
    r.play(3, 2);
    r.play(4, 0);
    r.tick();
    changed();
    const podium = await screen.findByRole('region', { name: 'Podium' });
    const steps = within(podium).getAllByRole('listitem');
    expect(steps.map((s) => s.querySelector('.quiz-step-name')?.textContent)).toEqual(['You', 'Dilan', 'Baran']);
    expect(steps[0]).toHaveClass('is-place-1');
    // the reader won, which the headline says, so the podium names no one again
    expect(screen.getByRole('heading', { name: 'You won!' })).toBeInTheDocument();
    expect(podium.querySelector('.quiz-winner')).toBeNull();
  });
});
