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
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { SentenceItemView, SentenceLadderView, SoloSessionView } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { rememberCourseDialect, resetCourseDialect } from '../learn/courseDialect';
import { GamesScreen } from './GamesScreen';
import { setListsUpcomingGames } from './learnGames';
import { BuildSentenceScreen, difficultyForStep } from './BuildSentenceScreen';

patchReactNativeWeb({ reduceMotion: true });

const ID = '00000000-0000-4000-8000-0000000000bb';

// stand-in words for the tiles, never shown to a learner.
const item = (index: number, tiles: string[]): SentenceItemView => ({ index, meaning: { en: `Meaning ${index}` }, tiles, rung: 'short', level: 1 });

const ladder = (dialect: 'kmr' | 'ckb'): SentenceLadderView & { open: string | null } => ({
  dialect,
  step: 1,
  rungs: [
    { rung: 'short', level: 1, sentences: 40, open: true },
    { rung: 'question', level: 1, sentences: 12, open: false },
    { rung: 'negation', level: 2, sentences: 9, open: false },
    { rung: 'ezafe', level: 2, sentences: 3, open: false },
    { rung: 'verb-final', level: 3, sentences: 0, open: false },
    { rung: 'two-clauses', level: 4, sentences: 0, open: false },
  ],
  open: null,
});

const session = (dialect: 'kmr' | 'ckb', tiles: string[]): SoloSessionView<SentenceItemView> => ({
  id: ID,
  game: 'build-sentence',
  dialect,
  difficulty: 'beginner',
  items: [item(0, tiles)],
  states: [{ index: 0, attempts: 0, correct: false, firstTry: false, done: false }],
  maxAttempts: 2,
  finished: false,
  expiresAt: '2026-11-06T10:00:00.000Z',
});

const availability = (dialect: 'kmr' | 'ckb', available = true) =>
  ok({ dialect, games: [{ id: 'build-sentence', available, difficulties: available ? ['beginner'] : [], levels: {}, levelled: true, minimum: 30 }] });

function routes(dialect: 'kmr' | 'ckb', tiles: string[], answers: Array<unknown>, results: unknown = {}) {
  let n = 0;
  return fakeClient({
    [`GET /games/availability?dialect=${dialect}`]: availability(dialect),
    [`GET /games/build-sentence/ladder?dialect=${dialect}`]: ok(ladder(dialect)),
    'POST /games/solo/sessions': ok(session(dialect, tiles)),
    [`POST /games/solo/sessions/${ID}/answers`]: () => ok(answers[n++]),
    [`POST /games/solo/sessions/${ID}/finish`]: ok(results),
  });
}

const doneWrong = {
  index: 0,
  attempt: 2,
  correct: false,
  firstTry: false,
  done: true,
  hint: null,
  correction: { answer: 'ez diçim malê', words: [{ word: 'ez', meanings: { en: 'I' } }, { word: 'diçim', meanings: null }, { word: 'malê', meanings: { en: 'home' } }], firstWrong: 0 },
  why: 'short',
  xp: 0,
  repeat: false,
};

beforeEach(() => {
  localStorage.clear();
  resetCourseDialect();
  setListsUpcomingGames(false);
  navigation.navigate.mockClear();
});
afterEach(cleanup);

describe('BuildSentenceScreen', () => {
  it('opens on its cover, with the learner on their own step and the difficulty they can play', async () => {
    testAuth.client = routes('kmr', ['a', 'b'], []);
    renderWithProviders(<BuildSentenceScreen onExit={() => undefined} />);
    expect(await screen.findByLabelText('The ladder: 1/6, Short sentences')).toBeTruthy();
    // Its name once, as the page's heading, not again in the bar above it.
    expect(screen.getAllByText('Build a Sentence')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Build a Sentence' })).toBeTruthy();
    expect(screen.getByText('Put the words in order')).toBeTruthy();
    expect(await screen.findByText('Up to 16 XP')).toBeTruthy();
    // Only the levels that can be played are offered.
    expect(screen.queryByRole('radio', { name: 'Hard' })).toBeNull();
  });

  it('lays tiles, nudges after a wrong try, then corrects with every word’s meaning', async () => {
    const client = routes('kmr', ['malê', 'ez', 'diçim'], [
      { index: 0, attempt: 1, correct: false, firstTry: false, done: false, hint: { firstWrong: 0 }, correction: null, why: null, xp: 0, repeat: false },
      doneWrong,
    ]);
    testAuth.client = client;
    renderWithProviders(<BuildSentenceScreen onExit={() => undefined} />);
    // Once a difficulty can be played.
    await screen.findByText('Up to 16 XP');
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText('Meaning 0')).toBeTruthy();

    const tray = screen.getByTestId('sentence-tray');
    fireEvent.click(within(tray).getByRole('button', { name: 'malê' }));
    fireEvent.click(within(tray).getByRole('button', { name: 'ez' }));
    const line = screen.getByTestId('sentence-line');
    expect(within(line).getAllByRole('button').map((b) => b.textContent)).toEqual(['malê', 'ez']);

    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await waitFor(() => expect(client.calls.filter((c) => c.path.endsWith('/answers'))).toHaveLength(1));
    expect(client.calls.find((c) => c.path.endsWith('/answers'))!.body).toEqual({ index: 0, answer: { order: [0, 1] }, attempt: 1 });
    expect(await screen.findByText('Not quite. You have one more try.')).toBeTruthy();
    expect(await screen.findByText('Look again from the marked word.')).toBeTruthy();
    expect(within(line).getByRole('button', { name: 'malê, First word out of place' })).toBeTruthy();

    // Sending the same line again is not a second try: it has to change first.
    expect(screen.getByRole('button', { name: 'Try again' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(within(line).getByRole('button', { name: 'malê, First word out of place' }));
    fireEvent.click(within(tray).getByRole('button', { name: 'malê' }));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Here is the answer.')).toBeTruthy();
    expect(client.calls.filter((c) => c.path.endsWith('/answers'))[1]!.body).toEqual({ index: 0, answer: { order: [1, 0] }, attempt: 2 });
    expect(screen.getByText('home')).toBeTruthy();
    // A word with no meaning listed says so to a screen reader, and draws no dash under itself.
    expect(screen.getByLabelText(/, No meaning listed$/)).toBeTruthy();
    expect(screen.queryByText('—')).toBeNull();
    expect(screen.getByText(/the verb comes at the end/)).toBeTruthy();
  });

  it('says honestly when a round paid nothing, and why', async () => {
    testAuth.client = routes('kmr', ['a', 'b'], [{ ...doneWrong, attempt: 1 }], {
      correct: 0,
      total: 1,
      firstTry: 0,
      xp: 0,
      learningCounted: false,
      needed: 1,
      items: [{ index: 0, correct: false, firstTry: false, xp: 0, repeat: false }],
      streak: null,
    });
    renderWithProviders(<BuildSentenceScreen onExit={() => undefined} />);
    // Once a difficulty can be played.
    await screen.findByText('Up to 16 XP');
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(within(await screen.findByTestId('sentence-tray')).getByRole('button', { name: 'a' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    fireEvent.click(await screen.findByRole('button', { name: 'See how it went' }));
    expect(await screen.findByText('0 of 1 right')).toBeTruthy();
    expect(screen.getByText('Get at least 1 right on the first try to earn XP and count today. This time: 0.')).toBeTruthy();
    // An exercise of the lessons pays as a lesson does, so the played-alone line is not shown.
    expect(screen.queryByText('Played alone, a game earns no XP. Play online with friends to earn it.')).toBeNull();
  });

  it('judges the round on the phone: no request a try, and a finish the connection lost is sent again with every try', async () => {
    let online = false;
    const done = { correct: 1, total: 1, firstTry: 0, xp: 1, learningCounted: false, needed: 1, items: [{ index: 0, correct: true, firstTry: false, xp: 1, repeat: false }], streak: null };
    const client = fakeClient({
      'GET /games/availability?dialect=kmr': availability('kmr'),
      'GET /games/build-sentence/ladder?dialect=kmr': ok(ladder('kmr')),
      'POST /games/solo/sessions': ok({
        ...session('kmr', ['malê', 'ez']),
        checks: [{ ku: 'Ez malê', tiles: ['malê', 'ez'], orders: ['ez malê'], accepted: ['ez malê'], rung: 'short', glosses: [{ en: 'I' }, { en: 'home' }] }],
      }),
      [`POST /games/solo/sessions/${ID}/finish`]: () => (online ? ok(done) : fail({ kind: 'network', message: 'offline' })),
    });
    testAuth.client = client;
    const { unmount } = renderWithProviders(<BuildSentenceScreen onExit={() => undefined} />);
    await screen.findByText('Up to 16 XP');
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const tray = await screen.findByTestId('sentence-tray');
    for (const word of ['malê', 'ez']) fireEvent.click(within(tray).getByRole('button', { name: word }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    const line = screen.getByTestId('sentence-line');
    fireEvent.click(await within(line).findByRole('button', { name: 'malê, First word out of place' }));
    fireEvent.click(within(line).getByRole('button', { name: /^ez/ }));
    for (const word of ['ez', 'malê']) fireEvent.click(within(tray).getByRole('button', { name: word }));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    fireEvent.click(await screen.findByRole('button', { name: 'See how it went' }));
    const lost = /Can’t reach Hevalo right now/;
    expect(await screen.findByText(lost)).toBeTruthy();

    online = true;
    fireEvent.click(screen.getByRole('button', { name: 'See how it went' }));
    expect(await screen.findByText('1 of 1 right')).toBeTruthy();
    expect(screen.queryByText(lost)).toBeNull();
    // Asked for while the last verdict was read, then at each tap.
    const sent = client.calls.filter((c) => c.path.startsWith(`/games/solo/sessions/${ID}`));
    const tries = [{ index: 0, attempt: 1, answer: { order: [0, 1] } }, { index: 0, attempt: 2, answer: { order: [1, 0] } }];
    expect(sent.map((c) => [c.path.split('/').at(-1), c.body])).toEqual(Array(3).fill(['finish', { tries }]));
    unmount();
    expect(client.calls.filter((c) => c.method === 'PUT')).toEqual([]);
  });

  it('says why a round of sentences known lately earns nothing, and only then', async () => {
    const known = (xp: number) => ({ correct: 1, total: 1, firstTry: 1, xp, learningCounted: true, needed: 1, items: [{ index: 0, correct: true, firstTry: true, xp, repeat: true }], streak: 3 });
    const why = 'You answered these right recently, so no XP this time';
    for (const xp of [0, 2]) {
      testAuth.client = routes('kmr', ['a', 'b'], [{ ...doneWrong, attempt: 1, correct: true, firstTry: true }], known(xp));
      const { unmount } = renderWithProviders(<BuildSentenceScreen onExit={() => undefined} />);
      await screen.findByText('Up to 16 XP');
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
      fireEvent.click(within(await screen.findByTestId('sentence-tray')).getByRole('button', { name: 'a' }));
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
      fireEvent.click(await screen.findByRole('button', { name: 'See how it went' }));
      await screen.findByText('1 of 1 right');
      expect([screen.queryByText(why) !== null, screen.queryByText(`+${xp} XP`) !== null]).toEqual([xp === 0, xp > 0]);
      unmount();
    }
  });

  it('plays in the learner’s Soranî, the line filling from the right', async () => {
    rememberCourseDialect('sorani');
    testAuth.client = routes('ckb', ['ماڵ', 'من'], []);
    renderWithProviders(<BuildSentenceScreen onExit={() => undefined} />);
    // Once a difficulty can be played.
    await screen.findByText('Up to 16 XP');
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const tray = await screen.findByTestId('sentence-tray');
    expect(getComputedStyle(tray).flexDirection).toBe('row-reverse');
  });

  it('suggests the difficulty that holds the learner’s rung', () => {
    expect(difficultyForStep(1)).toBe('beginner');
    expect(difficultyForStep(5)).toBe('intermediate');
    expect(difficultyForStep(6)).toBe('advanced');
  });
});

/*
 * Build a Sentence is an exercise of the lessons' practice: nothing on the way calls it a game, and leaving it goes
 * back to wherever it was opened from.
 */
describe('Build a Sentence, as an exercise of the lessons', () => {
  const finished = { correct: 0, total: 1, firstTry: 0, xp: 0, learningCounted: false, needed: 1, items: [{ index: 0, correct: false, firstTry: false, xp: 0, repeat: false }], streak: null };

  it('offers another round and Done when a round ends, in practice’s words rather than a game’s', async () => {
    const onExit = vi.fn();
    testAuth.client = routes('kmr', ['a', 'b'], [{ ...doneWrong, attempt: 1 }], finished);
    renderWithProviders(<BuildSentenceScreen onExit={onExit} />);
    await screen.findByText('Up to 16 XP');
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(within(await screen.findByTestId('sentence-tray')).getByRole('button', { name: 'a' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    fireEvent.click(await screen.findByRole('button', { name: 'See how it went' }));
    expect(await screen.findByRole('button', { name: 'Another round' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Play again' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back to games' })).toBeNull();
    // Done leaves the exercise, back to where the learner opened it (practice/exercises.ts).
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('is not among the games, even while it can be done', async () => {
    const client = fakeClient({
      'GET /play/invites': ok({ incoming: [], outgoing: [] }),
      'GET /games/availability?dialect=kmr': availability('kmr'),
    });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    // The game put forward is drawn with the list, whichever game it is today.
    expect(await screen.findByTestId('game-ring')).toBeTruthy();
    await waitFor(() => expect(client.calls.some((c) => c.path.startsWith('/games/availability'))).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId('game-build-sentence')).toBeNull();
    expect(screen.queryByText('Build a Sentence')).toBeNull();
  });
});
