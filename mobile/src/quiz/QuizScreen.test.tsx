// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { quizRules, type QuizQuestion, type QuizState } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED } from '../checkout/checkout';
import { forgetMpAvailability } from '../games/mpAvailability';
import { navigation } from '../play/testing/navigation';
import { fakeClient, fail, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { ChildCodeGamesScreen } from '../family/ChildCodeGamesScreen';
import { QuizScreen } from './QuizScreen';

/**
 * Şeva Pirsan on the phone: the start and its one line about bigger rooms, the lobby, the host's screen and a player's
 * phone before and after a question closes, the podium, and a child joining a night by its code. Each room is
 * built by `quizRules` and seen from the reader's seat, so the tests show what a real room would.
 */

const reader = vi.hoisted(() => ({ large: false }));
vi.mock('../a11y/useFontScale', async (whole) => ({ ...(await whole<typeof import('../a11y/useFontScale')>()), useLargeText: () => reader.large }));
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

const ME = { ...testAuth.user };
const AHEAD = '2099-01-01T00:00:00.000Z';
const PLUS_LINE = 'Rooms hosted by Hevalo+ members seat up to 50 players.';
const quiet = { 'GET /play/invites': ok({ incoming: [], outgoing: [] }) };
const offered = (group: boolean) => ({ 'GET /mp/quiz/availability': ok({ dialects: [{ dialect: 'kmr', group, solo: false }] }) });

/** The screen where the checkout may sell (a known adult's phone), or not. */
function withCheckout(ui: React.ReactElement, open = true): React.ReactElement {
  const api = {
    buy: vi.fn(),
    restore: vi.fn(),
    manage: vi.fn(),
    dismiss: vi.fn(),
    refreshMembership: vi.fn(),
    retry: vi.fn(),
    redeemCode: vi.fn(),
    wake: vi.fn(),
    state: { ...CLOSED, availability: open ? ('open' as const) : ('age' as const) },
  } as unknown as CheckoutApi;
  return <CheckoutContextProvider value={api}>{ui}</CheckoutContextProvider>;
}

// Stand-in Kurdish for the fixtures, never shown to a learner.
const DECK: QuizQuestion[] = [
  { ku: 'av', options: [{ en: 'bread' }, { en: 'water' }, { en: 'house' }, { en: 'tree' }], answer: 1 },
  { ku: 'nan', options: [{ en: 'bread' }, { en: 'water' }, { en: 'sun' }, { en: 'road' }], answer: 0 },
];
const SIDES = { words: ['nan', 'av', 'mal', 'dar'], options: [{ en: 'bread' }, { en: 'water' }, { en: 'house' }, { en: 'tree' }] };
const WORD: QuizQuestion = { kind: 'word', ku: 'av', ...SIDES, answer: 1 };
const PROVERB: QuizQuestion = {
  kind: 'proverb',
  ku: 'Av û nan.',
  words: ['nan', 'dar', 'mal', 'roj'],
  options: [],
  answer: 0,
  line: { before: 'Av û', after: '.', meaning: { en: 'Water and bread.' } },
};
const seat = (n: number, extra: Record<string, unknown> = {}) => ({ seat: n, userId: `seat:${n}`, name: null, avatarUrl: null, isMe: false, isHost: false, gone: false, away: false, team: null, bot: null, ...extra });
const NAMES: Record<number, string> = { 1: 'Ada', 2: 'Rojda', 3: 'Baran', 4: 'Dilan' };

/** Answers the open question as `round` says (seat → choice), a second after it opened. */
function answer(state: QuizState, round: Record<number, number>): QuizState {
  for (const [s, choice] of Object.entries(round)) {
    const res = quizRules.apply(state, Number(s), { choice }, state.opensAt + 1000);
    if (!res.ok) throw new Error(res.reason);
    state = res.state;
  }
  return state;
}

/** A night of two questions, the host in seat 1 and three players, with the first question answered as `round` says. */
function night(round: Record<number, number> = {}, deck = DECK): QuizState {
  const state = quizRules.init({ dialect: 'kmr', questions: 5, deck }, [1, 2, 3, 4].map((n) => ({ seat: n, team: null, bot: null, host: n === 1 })), { now: Date.now(), seed: 's' });
  return answer(state, round);
}

/** Runs the room's clock on to the next deadline, as the server's timers would. */
const tick = (state: QuizState): QuizState => quizRules.timeout(state, [], state.endsAt);

/** The room as `mine` sees it. */
function view(state: QuizState | null, mine: number, over: Record<string, unknown> = {}) {
  const done = state !== null && quizRules.finished(state);
  return {
    id: 'r1',
    game: 'quiz',
    mode: 'group',
    status: state === null ? 'lobby' : done ? 'finished' : 'active',
    version: 1,
    serverNow: new Date(state ? state.opensAt + 1000 : Date.now()).toISOString(),
    dialect: 'kmr',
    settings: { dialect: 'kmr', questions: 5 },
    access: 'friends',
    code: state === null ? 'ABC234' : null,
    rated: { rated: false, counts: null, friendlyReason: null, damped: false },
    minPlayers: 2,
    maxPlayers: 9,
    teams: 0,
    isHost: mine === 1,
    hostPlays: false,
    canControl: mine === 1,
    createdBy: mine === 1 ? 'me' : 'seat:1',
    nextLobbyId: null,
    players: [1, 2, 3, 4].map((n) => seat(n, n === mine ? { userId: 'me', isMe: true, isHost: n === 1 } : { name: NAMES[n], isHost: n === 1 })),
    me: { seat: mine, team: null },
    startedAt: state === null ? null : new Date().toISOString(),
    finishedAt: done ? new Date().toISOString() : null,
    results: done ? quizRules.places(state).map((p) => ({ seat: p.seat, place: p.place, score: p.score, xpAwarded: 0 })) : null,
    board: state === null ? null : quizRules.viewFor(state, mine),
    ...over,
  };
}

beforeEach(() => {
  testAuth.user = { ...ME };
  navigation.navigate.mockClear();
});

afterEach(() => {
  reader.large = false;
  cleanup();
  forgetMpAvailability();
  testAuth.user = { ...ME };
});

describe('QuizScreen, the start', () => {
  it('says how a night goes and opens the host’s sheet, and tells a known adult who is not a member the one line about bigger rooms', async () => {
    testAuth.user = { ...ME, knownAdult: true };
    testAuth.client = fakeClient({ ...quiet, ...offered(true) });
    renderWithProviders(withCheckout(<QuizScreen onExit={() => undefined} />));
    expect(await screen.findByText(PLUS_LINE)).toBeTruthy();
    expect(screen.queryByText('The host puts the quiz on a screen everyone can see.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }));
    expect(await screen.findByText('The host puts the quiz on a screen everyone can see.')).toBeTruthy();
    expect(screen.getByText('After the last question, the top three take the podium.')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'About Hevalo+' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Plus', { from: 'host' });
    expect(screen.getAllByText(PLUS_LINE)).toHaveLength(1);
  });

  it('says nothing of membership to a member, to anyone not known to be an adult, or where nothing is sold', async () => {
    const cases: Array<[Record<string, unknown>, boolean]> = [
      [{ knownAdult: true, premiumUntil: AHEAD }, true],
      [{ knownAdult: false }, true],
      [{ knownAdult: true }, false],
    ];
    for (const [user, open] of cases) {
      testAuth.user = { ...ME, ...user };
      testAuth.client = fakeClient({ ...quiet, ...offered(true) });
      renderWithProviders(withCheckout(<QuizScreen onExit={() => undefined} />, open));
      await waitFor(() => expect(screen.getByTestId('quiz-host').getAttribute('aria-busy')).not.toBe('true'));
      expect(screen.queryByText(PLUS_LINE)).toBeNull();
      cleanup();
      forgetMpAvailability();
    }
  });

  it('is not offered without enough approved words', async () => {
    testAuth.client = fakeClient({ ...quiet, ...offered(false) });
    renderWithProviders(<QuizScreen onExit={() => undefined} />);
    expect(await screen.findByText('Şeva Pirsan isn’t available in Kurmancî or Soranî yet.')).toBeTruthy();
    expect(screen.queryByTestId('quiz-host')).toBeNull();
  });

  it('tells a night it could not ask about from one that is not offered, and asks again on Try again', async () => {
    let reachable = false;
    const offline = fail({ kind: 'network', status: undefined });
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/quiz/availability': () => (reachable ? offered(true)['GET /mp/quiz/availability'] : offline) });
    renderWithProviders(<QuizScreen onExit={() => undefined} />);
    expect(await screen.findByText('Couldn’t load this')).toBeTruthy();
    expect(screen.queryByText('Şeva Pirsan isn’t available in Kurmancî or Soranî yet.')).toBeNull();
    reachable = true;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('quiz-host')).toBeTruthy();
  });
});

describe('QuizScreen, waiting to start', () => {
  it('says how many a free host’s room seats, and tells that host the line about bigger rooms', async () => {
    testAuth.user = { ...ME, knownAdult: true };
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/quiz/r1': ok(view(null, 1)) });
    renderWithProviders(withCheckout(<QuizScreen id="r1" onExit={() => undefined} />));
    expect(await screen.findByText('Kurmancî · 5 questions · Up to 8 players')).toBeTruthy();
    expect(screen.getByTestId('quiz-plus-seats')).toBeTruthy();
  });

  it('says nothing of membership to a player who is not the host, nor in a room of fifty', async () => {
    testAuth.user = { ...ME, knownAdult: true };
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/quiz/r1': ok(view(null, 2)) });
    renderWithProviders(withCheckout(<QuizScreen id="r1" onExit={() => undefined} />));
    expect(await screen.findByText('Kurmancî · 5 questions · Up to 8 players')).toBeTruthy();
    expect(screen.queryByTestId('quiz-plus-seats')).toBeNull();
    cleanup();
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/quiz/r1': ok(view(null, 1, { maxPlayers: 51 })) });
    renderWithProviders(withCheckout(<QuizScreen id="r1" onExit={() => undefined} />));
    expect(await screen.findByText('Kurmancî · 5 questions · Up to 50 players')).toBeTruthy();
    expect(screen.queryByTestId('quiz-plus-seats')).toBeNull();
  });
});

/** A room that plays: each move the reader makes goes to the rules, and the view that comes back is theirs. */
function playing(start: QuizState, mine: number) {
  let state = start;
  let version = 1;
  const client = fakeClient({
    ...quiet,
    'GET /mp/quiz/r1': () => ok(view(state, mine, { version })),
    'POST /mp/quiz/r1/moves': (body) => {
      const res = quizRules.apply(state, mine, body as Parameters<typeof quizRules.apply>[2], state.opensAt + 1000);
      if (!res.ok) return fail({ status: 409, code: 'MOVE_REFUSED' });
      state = res.state;
      return ok({ view: view(state, mine, { version: ++version }), outcome: res.outcome });
    },
  });
  testAuth.client = client;
  renderWithProviders(<QuizScreen id="r1" onExit={() => undefined} />);
  return { moves: () => client.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/moves')).map((c) => c.body) };
}

describe('QuizScreen, nobody waits for the clock', () => {
  it('lets the host show the answer early and bring the next question', async () => {
    const room = playing(night({ 2: 1 }), 1);
    fireEvent.click(await screen.findByRole('button', { name: 'Show the answer now' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
    expect(await screen.findByText('nan')).toBeTruthy();
    expect(room.moves()).toEqual([
      { done: 'question', index: 0 },
      { done: 'reveal', index: 0 },
    ]);
  });

  it('gives every player a Next of their own, and says who is still reading', async () => {
    const room = playing(night({ 2: 1, 3: 1, 4: 0 }), 2);
    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Waiting for the others · 1 of 3 ready')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    // closing a question early is the host's alone
    expect(screen.queryByRole('button', { name: 'Show the answer now' })).toBeNull();
    expect(room.moves()).toEqual([{ done: 'reveal', index: 0 }]);
  });
});

describe('QuizScreen, the host’s screen', () => {
  it('shows the word, its four meanings and who has answered, and no right answer until the question closes', async () => {
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/quiz/r1': ok(view(night({ 2: 1 }), 1)) });
    renderWithProviders(<QuizScreen id="r1" onExit={() => undefined} />);
    expect(await screen.findByText('You’re hosting: show this screen to the room.')).toBeTruthy();
    expect(screen.getByText('Question 1 of 2')).toBeTruthy();
    expect(screen.getByText('av')).toBeTruthy();
    for (const meaning of ['bread', 'water', 'house', 'tree']) expect(screen.getByText(meaning)).toBeTruthy();
    expect(screen.getByText('1 of 3 have answered')).toBeTruthy();
    // the host never answers
    expect(screen.queryByTestId('quiz-choice-1')).toBeNull();
    expect(screen.getByTestId('quiz-option-1').getAttribute('aria-label')).toBe('water');
  });

  it('marks the right meaning once everyone has answered, with how many chose each, and ranks the scores', async () => {
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/quiz/r1': ok(view(night({ 2: 1, 3: 1, 4: 0 }), 1)) });
    renderWithProviders(<QuizScreen id="r1" onExit={() => undefined} />);
    await screen.findByText('Scores');
    expect(screen.getByTestId('quiz-option-1').getAttribute('aria-label')).toBe('water, Right answer, 2');
    expect(screen.getByTestId('quiz-option-0').getAttribute('aria-label')).toBe('bread, 1');
    expect(screen.queryByText(/have answered/)).toBeNull();
    const names = ['Rojda', 'Baran', 'Dilan'].map((n) => screen.getByText(n));
    expect(names[0]!.compareDocumentPosition(names[2]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('QuizScreen, a player’s phone', () => {
  it('takes one answer from four keys and waits for the others', async () => {
    let state = night();
    const client = fakeClient({
      ...quiet,
      'GET /mp/quiz/r1': () => ok(view(state, 2)),
      'POST /mp/quiz/r1/moves': (body) => {
        const res = quizRules.apply(state, 2, body as { choice: number }, state.opensAt + 1000);
        if (!res.ok) return fail({ status: 409, code: 'MOVE_REFUSED' });
        state = res.state;
        return ok({ view: view(state, 2, { version: 2 }), outcome: res.outcome });
      },
    });
    testAuth.client = client;
    renderWithProviders(<QuizScreen id="r1" onExit={() => undefined} />);
    expect(await screen.findByText('Pick the meaning')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'water' }));
    expect(await screen.findByText('Answer sent. Waiting for the others.')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'water' }).getAttribute('aria-checked')).toBe('true');
    expect(client.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/moves')).map((c) => c.body)).toEqual([{ choice: 1 }]);
    for (const label of ['bread', 'water', 'house', 'tree']) expect(screen.getByRole('radio', { name: label }).getAttribute('aria-disabled')).toBe('true');
  });

  it('leaves the question its room in large letters: who has answered is told once this answer is given', async () => {
    let state = night();
    const room = {
      ...quiet,
      'GET /mp/quiz/r1': () => ok(view(state, 2)),
      'POST /mp/quiz/r1/moves': (body: unknown) => {
        const res = quizRules.apply(state, 2, body as { choice: number }, state.opensAt + 1000);
        if (!res.ok) return fail({ status: 409, code: 'MOVE_REFUSED' });
        state = res.state;
        return ok({ view: view(state, 2, { version: 2 }), outcome: res.outcome });
      },
    };
    testAuth.client = fakeClient(room);
    reader.large = true;
    renderWithProviders(<QuizScreen id="r1" onExit={() => undefined} />);
    expect(await screen.findByText('Pick the meaning')).toBeTruthy();
    expect(screen.queryByText(/have answered/)).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'water' }));
    expect(await screen.findByText(/1 of \d+ have answered/)).toBeTruthy();
  });

  it('says what a right answer scored, a wrong one, and a question missed', async () => {
    const shown = [
      [night({ 2: 1, 3: 1, 4: 0 }), 2, /^Right! \+\d+ points$/],
      [night({ 2: 1, 3: 1, 4: 0 }), 4, /^Not this time\.$/],
      [tick(night({ 2: 1, 3: 1 })), 4, /^No answer this time\.$/],
    ] as const;
    for (const [state, mine, said] of shown) {
      testAuth.client = fakeClient({ ...quiet, 'GET /mp/quiz/r1': ok(view(state, mine)) });
      renderWithProviders(<QuizScreen id="r1" onExit={() => undefined} />);
      expect(await screen.findByText(said)).toBeTruthy();
      // the right meaning is said on its key, and the reader's own choice stays checked
      expect(screen.getByRole('radio', { name: 'water, Right answer' }).getAttribute('aria-checked')).toBe(mine === 2 ? 'true' : 'false');
      cleanup();
    }
  });
});

describe('QuizScreen, the kinds of question', () => {
  const show = (state: QuizState) => {
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/quiz/r1': ok(view(state, 2)) });
    renderWithProviders(<QuizScreen id="r1" onExit={() => undefined} />);
  };

  it('asks for the Kurdish word of a meaning, and says both sides of all four once it closes', async () => {
    show(night({}, [WORD, ...DECK]));
    expect(await screen.findByText('Pick the Kurdish word')).toBeTruthy();
    expect(screen.getByText('water')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'av' })).toBeTruthy();
    cleanup();
    show(night({ 2: 0, 3: 1, 4: 1 }, [WORD, ...DECK]));
    expect(await screen.findByRole('radio', { name: 'av, water, Right answer' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'nan, bread' }).getAttribute('aria-checked')).toBe('true');
  });

  it('asks which of four does not belong without giving any of them away', async () => {
    show(night({}, [{ ...WORD, kind: 'odd' }, ...DECK]));
    expect(await screen.findByText('Which one doesn’t belong?')).toBeTruthy();
    expect(screen.queryByText('water')).toBeNull();
  });

  it('leaves a gap in a proverb, then fills it and says what the proverb means', async () => {
    show(night({}, [PROVERB, ...DECK]));
    expect(await screen.findByText('Which word finishes this proverb?')).toBeTruthy();
    expect(screen.getByText('…')).toBeTruthy();
    expect(screen.queryByText('Water and bread.')).toBeNull();
    cleanup();
    show(night({ 2: 0, 3: 1, 4: 1 }, [PROVERB, ...DECK]));
    expect(await screen.findByText('Water and bread.')).toBeTruthy();
    expect(screen.queryByText('…')).toBeNull();
  });

  it('says when the last question counts double', async () => {
    show(tick(tick(night())));
    expect(await screen.findByText('Last question: double points')).toBeTruthy();
  });
});

describe('QuizScreen, the end', () => {
  it('stands the first three on the podium, the first in the middle', async () => {
    // I am right twice, Dilan once and Baran never
    const state = tick(answer(tick(night({ 2: 1, 3: 2, 4: 0 })), { 2: 0, 3: 2, 4: 0 }));
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/quiz/r1': ok(view(state, 2)) });
    renderWithProviders(<QuizScreen id="r1" onExit={() => undefined} />);
    const first = await screen.findByTestId('quiz-step-1');
    expect(first.textContent).toContain('You');
    // the reader won, which the headline says, so the podium names no one again
    expect(screen.getAllByText('You won!')).toHaveLength(1);
    expect(screen.getByTestId('quiz-step-2').textContent).toContain('Dilan');
    expect(screen.getByTestId('quiz-step-3').textContent).toContain('Baran');
    // second, first and third from the start of the row
    expect(screen.getByTestId('quiz-step-2').compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(first.compareDocumentPosition(screen.getByTestId('quiz-step-3')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keeps each standing’s name, score and XP on one line, the score under the name and the flag beside them', async () => {
    const state = tick(answer(tick(night({ 2: 1, 3: 2, 4: 0 })), { 2: 0, 3: 2, 4: 0 }));
    const results = quizRules.places(state).map((p) => ({ seat: p.seat, place: p.place, score: p.score, xpAwarded: 60 - 15 * (p.place - 1) }));
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/quiz/r1': ok(view(state, 2, { results })) });
    renderWithProviders(<QuizScreen id="r1" onExit={() => undefined} />);
    const row = await screen.findByTestId('result-3');
    const who = screen.getByTestId('result-3-who');
    expect(getComputedStyle(who).flexDirection).toBe('column');
    const [name, score] = Array.from(who.children) as [HTMLElement, HTMLElement];
    expect(name.textContent).toBe('Baran');
    expect(score.textContent).toMatch(/^Points: \d+$/);
    const xp = Array.from(row.children).find((el) => /XP$/.test(el.textContent ?? '')) as HTMLElement;
    expect(xp.textContent).toMatch(/^\+\d+ XP$/);
    for (const line of [name, score, xp]) expect(getComputedStyle(line).whiteSpace).toBe('nowrap');
    // the XP and the flag stand beside the name and score, not under them
    expect(who.contains(xp)).toBe(false);
    const flag = screen.getByRole('button', { name: /Baran/ });
    expect(row.contains(flag) && !who.contains(flag)).toBe(true);
    // my own row has no flag but keeps its room, so every XP stands in one column
    const mine = screen.getByTestId('result-2');
    expect(mine.lastElementChild?.textContent).toBe('');
    expect(getComputedStyle(mine.lastElementChild as HTMLElement).width).toBe(`${MIN_TOUCH_TARGET}px`);
    expect(getComputedStyle(flag).width).toBe(`${MIN_TOUCH_TARGET}px`);
  });

  it('says nobody won a night nobody answered', async () => {
    let state = night();
    while (!quizRules.finished(state)) state = tick(state);
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/quiz/r1': ok(view(state, 2)) });
    renderWithProviders(<QuizScreen id="r1" onExit={() => undefined} />);
    expect(await screen.findByRole('heading', { name: 'Game over' })).toBeTruthy();
    expect(screen.queryByText('You won!')).toBeNull();
  });

  it('calls two in front a draw, once for them and once for whoever watches', async () => {
    // Dilan and I are right both times, Baran never
    const state = tick(answer(tick(night({ 2: 1, 3: 1, 4: 0 })), { 2: 0, 3: 0, 4: 2 }));
    const results = [2, 3, 4].map((seat) => ({ seat, place: seat === 4 ? 3 : 1, score: seat === 4 ? 0 : 900, xpAwarded: null }));
    for (const seat of [2, 4]) {
      testAuth.client = fakeClient({ ...quiet, 'GET /mp/quiz/r1': ok(view(state, seat, { results })) });
      const { unmount } = renderWithProviders(<QuizScreen id="r1" onExit={() => undefined} />);
      expect(await screen.findAllByText('It’s a draw!')).toHaveLength(1);
      expect(screen.queryByText('You won!')).toBeNull();
      expect(screen.queryByTestId('verdict-trophy')).toBeNull();
      unmount();
    }
  });

  it('names the winner to everyone else at the table', async () => {
    const state = tick(answer(tick(night({ 2: 1, 3: 2, 4: 0 })), { 2: 0, 3: 2, 4: 0 }));
    testAuth.client = fakeClient({ ...quiet, 'GET /mp/quiz/r1': ok(view(state, 4)) });
    renderWithProviders(<QuizScreen id="r1" onExit={() => undefined} />);
    expect(await screen.findByText(/^\S.* wins!$/)).toBeTruthy();
    expect(screen.queryByText('You won!')).toBeNull();
  });
});

describe('a child at a quiz night (Play with a code)', () => {
  it('joins a night by its code and answers through the child’s own routes', async () => {
    testAuth.user = { ...ME, kind: 'child', child: { parentName: 'Ada', returnable: true, remindersAllowed: false } };
    let state = night();
    const client = fakeClient({
      'GET /me/code-games': ok({ allowed: false }),
      'POST /me/code-games/join': ok({ game: 'quiz', lobbyId: 'r1' }),
      'GET /me/code-games/mp/r1': () => ok(view(state, 2)),
      'POST /me/code-games/mp/r1/moves': (body) => {
        const res = quizRules.apply(state, 2, body as { choice: number }, state.opensAt + 1000);
        if (!res.ok) return fail({ status: 409, code: 'MOVE_REFUSED' });
        state = res.state;
        return ok({ view: view(state, 2, { version: 2 }), outcome: res.outcome });
      },
    });
    testAuth.client = client;
    renderWithProviders(<ChildCodeGamesScreen onExit={() => undefined} />);
    fireEvent.change(screen.getByLabelText('Game code'), { target: { value: 'abc 234' } });
    fireEvent.click(screen.getByTestId('child-code-games-join'));
    await waitFor(() => expect(client.calls.find((c) => c.path === '/me/code-games/join')?.body).toEqual({ code: 'ABC234' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'water' }));
    expect(await screen.findByText('Answer sent. Waiting for the others.')).toBeTruthy();
    // nothing of the grown-ups’ games: no roster, invite or report, and never their routes
    expect(client.calls.every((c) => c.path.startsWith('/me/code-games'))).toBe(true);
    expect(screen.queryByText('Invite friends')).toBeNull();
  });

  it('shows the places with no report flag or rematch, and Join another game', async () => {
    testAuth.user = { ...ME, kind: 'child', child: { parentName: 'Ada', returnable: true, remindersAllowed: false } };
    const state = tick(answer(tick(night({ 2: 1, 3: 2, 4: 0 })), { 2: 0, 3: 2, 4: 0 }));
    const client = fakeClient({
      'GET /me/code-games': ok({ allowed: false }),
      'POST /me/code-games/join': ok({ game: 'quiz', lobbyId: 'r1' }),
      'GET /me/code-games/mp/r1': ok(view(state, 2)),
    });
    testAuth.client = client;
    renderWithProviders(<ChildCodeGamesScreen onExit={() => undefined} />);
    fireEvent.change(screen.getByLabelText('Game code'), { target: { value: 'ABC234' } });
    fireEvent.click(screen.getByTestId('child-code-games-join'));
    const another = await screen.findByRole('button', { name: 'Join another game' });
    // the places are there, Baran’s among them, with no report flag and no rematch
    expect(screen.getByTestId('result-3')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Baran/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Rematch|Play again|Next round/ })).toBeNull();
    fireEvent.click(another);
    expect(await screen.findByLabelText('Game code')).toBeTruthy();
    expect(client.calls.every((c) => c.path.startsWith('/me/code-games'))).toBe(true);
  });
});
