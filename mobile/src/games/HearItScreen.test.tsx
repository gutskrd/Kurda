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

/** The player, as the screen sees it: what it was asked to play, and whether it says it failed. */
const audio = vi.hoisted(() => ({ played: [] as string[], loaded: [] as string[], error: false }));
vi.mock('../lesson/useAudio', () => ({
  canPlayAudio: () => true,
  useAudio: (url: string | undefined) => {
    if (url && !audio.loaded.includes(url)) audio.loaded.push(url);
    return {
      supported: true,
      error: audio.error,
      playing: false,
      clock: null,
      source: url ?? null,
      play: () => audio.played.push(url!),
      reload: () => undefined,
    };
  },
}));

const ahead = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('../recording/kept', async (original) => ({ ...(await original<object>()), fetchRecordings: ahead }));

import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { HearItCheck, HearItItemView, SoloSessionView } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { rememberCourseDialect, resetCourseDialect } from '../learn/courseDialect';
import { GamesScreen } from './GamesScreen';
import { HearItScreen } from './HearItScreen';

patchReactNativeWeb({ reduceMotion: true });

const ID = '00000000-0000-4000-8000-0000000000ff';
const CLIP = 'cXV1eHF1dXhxdXV4cXV1eA';

// stand-in words for the stage, never shown to a learner.
const item = (over: Partial<HearItItemView> = {}): HearItItemView => ({
  index: 0,
  stage: 'word',
  clip: CLIP,
  replays: 2,
  options: ['bar', 'dar', 'ber', 'bêr'],
  meanings: null,
  speaker: null,
  newVoice: false,
  level: 1,
  ...over,
});

const session = (items: HearItItemView[], dialect: 'kmr' | 'ckb' = 'kmr'): SoloSessionView<HearItItemView> => ({
  id: ID,
  game: 'hear-it',
  dialect,
  difficulty: 'beginner',
  items,
  states: items.map((_, i) => ({ index: i, attempts: 0, correct: false, firstTry: false, done: false })),
  maxAttempts: 2,
  finished: false,
  expiresAt: '2026-11-06T10:00:00.000Z',
});

const availability = (dialect: 'kmr' | 'ckb', available = true) =>
  ok({ dialect, games: [{ id: 'hear-it', available, difficulties: available ? ['beginner'] : [], levels: {}, levelled: false, minimum: 20 }] });

function routes(round: SoloSessionView<HearItItemView>, answers: unknown[]) {
  let n = 0;
  return fakeClient({
    [`GET /games/availability?dialect=${round.dialect}`]: availability(round.dialect),
    [`GET /games/solo/open?game=hear-it&dialect=${round.dialect}`]: ok({ id: null }),
    'POST /games/solo/sessions': ok(round),
    [`POST /games/solo/sessions/${ID}/answers`]: () => ok(answers[n++]),
  });
}

const done = (over: Record<string, unknown> = {}) => ({
  index: 0,
  attempt: 2,
  correct: true,
  firstTry: false,
  done: true,
  hint: null,
  correction: { text: 'Bar', meanings: { en: 'load' }, verdict: 'right', choice: 0, speaker: null },
  why: 'word',
  xp: 1,
  repeat: false,
  ...over,
});

beforeEach(() => {
  localStorage.clear();
  resetCourseDialect();
  navigation.navigate.mockClear();
  audio.played = [];
  audio.loaded = [];
  audio.error = false;
});
afterEach(cleanup);

async function start(): Promise<void> {
  await screen.findByText('Up to 16 XP');
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
}

describe('HearItScreen', () => {
  it('opens on its cover with one line, and says how it is played behind the question mark', async () => {
    testAuth.client = routes(session([item()]), []);
    renderWithProviders(<HearItScreen onExit={() => undefined} />);
    expect(await screen.findByRole('heading', { name: 'Hear It, Find It' })).toBeTruthy();
    expect(screen.getByText('Find what you heard')).toBeTruthy();
    expect(screen.queryByText(/Every clip is a person speaking/)).toBeNull();
    fireEvent.click(screen.getByTestId('game-how'));
    expect(await screen.findByText(/Every clip is a person speaking/)).toBeTruthy();
  });

  it('judges the round on the phone, each recording at its own address where it has one, all fetched ahead', async () => {
    const check = (over: Partial<HearItCheck>): HearItCheck => ({ stage: 'word', text: 'Bar', meanings: { en: 'load' }, speaker: null, answer: 0, ...over });
    const lesson = 'https://media.test/lesson-audio/abc.m4a';
    const handle = `http://api.test/games/solo/sessions/${ID}/clips/${CLIP}`;
    const client = routes({ ...session([item(), item({ index: 1 })]), checks: [check({ audio: lesson }), check({ audio: null, answer: 1 })] }, []);
    testAuth.client = client;
    renderWithProviders(<HearItScreen onExit={() => undefined} />);
    await start();
    await waitFor(() => expect(audio.played).toEqual([lesson]));
    expect(ahead).toHaveBeenCalledWith([lesson, handle], expect.any(Function));
    fireEvent.click(within(screen.getByTestId('hear-choices')).getByRole('button', { name: 'bar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(audio.played).toEqual([lesson, handle]));
    expect(client.calls.filter((c) => c.path.endsWith('/answers'))).toEqual([]);
  });

  it('plays the clip from its round’s handle, and counts the replays down', async () => {
    testAuth.client = routes(session([item()]), []);
    renderWithProviders(<HearItScreen onExit={() => undefined} />);
    await start();
    expect(await screen.findByText('Replays left: 2')).toBeTruthy();
    // Played once loaded, from an address that names only the round and the handle.
    expect(audio.played).toEqual([`http://api.test/games/solo/sessions/${ID}/clips/${CLIP}`]);
    for (const option of ['bar', 'dar', 'ber', 'bêr']) expect(audio.loaded[0]).not.toContain(option);
    fireEvent.click(await screen.findByRole('button', { name: 'Play it again' }));
    expect(screen.getByText('Replays left: 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Play it again' }));
    expect(screen.getByText('No replays left')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Play it again' }).getAttribute('aria-disabled')).toBe('true');
    expect(audio.played).toHaveLength(3);
  });

  it('shows the answer to anyone who asks for it, without calling them wrong, and goes on', async () => {
    const check = (over: Partial<HearItCheck>): HearItCheck => ({ stage: 'word', text: 'Bar', meanings: { en: 'load' }, speaker: null, answer: 0, ...over });
    const client = routes({ ...session([item(), item({ index: 1 })]), checks: [check({}), check({ answer: 1 })] }, []);
    testAuth.client = client;
    renderWithProviders(<HearItScreen onExit={() => undefined} />);
    await start();
    fireEvent.click(await screen.findByRole('button', { name: 'Show the answer' }));
    expect(await screen.findByText('load')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show the answer' })).toBeNull();
    expect(screen.queryByText(/^Not quite/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('button', { name: 'Show the answer' })).toBeTruthy();
  });

  it('strikes a wrong pick out, then shows what was said with its meaning', async () => {
    const client = routes(session([item({ speaker: 'hamo', newVoice: true })]), [
      { index: 0, attempt: 1, correct: false, firstTry: false, done: false, hint: { struck: 1, right: null }, correction: null, why: null, xp: 0, repeat: false },
      done(),
    ]);
    testAuth.client = client;
    renderWithProviders(<HearItScreen onExit={() => undefined} />);
    await start();
    expect(await screen.findByText('Hamo speaking')).toBeTruthy();
    expect(screen.getByText('A new voice')).toBeTruthy();
    const choices = screen.getByTestId('hear-choices');
    fireEvent.click(within(choices).getByRole('button', { name: 'dar' }));
    await waitFor(() => expect(client.calls.filter((c) => c.path.endsWith('/answers'))).toHaveLength(1));
    expect(client.calls.find((c) => c.path.endsWith('/answers'))!.body).toEqual({ index: 0, answer: { choice: 1 }, attempt: 1 });
    expect(await screen.findByText('Not quite. You have one more try.')).toBeTruthy();
    expect(await within(choices).findByRole('button', { name: 'dar, not this one' })).toBeTruthy();
    fireEvent.click(within(choices).getByRole('button', { name: 'bar' }));
    expect(await screen.findByLabelText('What was said: Bar')).toBeTruthy();
    // Only the right answer and the pick stay, so what was said fits beside them.
    expect(within(choices).queryByRole('button', { name: 'ber' })).toBeNull();
    expect(screen.getByText('load')).toBeTruthy();
    expect(screen.getByText('Listen as often as you like')).toBeTruthy();
    expect(screen.getByText(/differ by a single sound/)).toBeTruthy();
  });

  it('takes a typed answer, and marks the words right where they stand', async () => {
    const client = routes(session([item({ stage: 'type', options: null, replays: 1, level: 5 })]), [
      { index: 0, attempt: 1, correct: false, firstTry: false, done: false, hint: { struck: null, right: [true, false] }, correction: null, why: null, xp: 0, repeat: false },
      done({ correction: { text: 'Ez diçim malê.', meanings: { en: 'I am going home.' }, verdict: 'typo', choice: null, speaker: null }, why: 'type' }),
    ]);
    testAuth.client = client;
    renderWithProviders(<HearItScreen onExit={() => undefined} />);
    await start();
    const field = await screen.findByLabelText('What you heard', { selector: 'input' });
    fireEvent.change(field, { target: { value: 'ez diçim bajêr' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await waitFor(() => expect(client.calls.filter((c) => c.path.endsWith('/answers'))).toHaveLength(1));
    expect(client.calls.find((c) => c.path.endsWith('/answers'))!.body).toMatchObject({ answer: { text: 'ez diçim bajêr' } });
    expect(await screen.findByLabelText(/Ticked words are right/)).toBeTruthy();
    expect(screen.getAllByLabelText('Right!')).toHaveLength(1);
    expect(screen.getAllByLabelText('not right here')).toHaveLength(1);
    fireEvent.change(field, { target: { value: 'ez dicim male' } });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Accepted, but mind the marks')).toBeTruthy();
    expect(screen.getByText('I am going home.')).toBeTruthy();
  });

  it('says when a recording would not play, and gives the play back', async () => {
    audio.error = true;
    testAuth.client = routes(session([item()]), []);
    renderWithProviders(<HearItScreen onExit={() => undefined} />);
    await start();
    expect(await screen.findByText('This recording didn’t play. Try the play button again.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Play the recording' })).toBeTruthy();
  });

  it('plays in the learner’s Soranî', async () => {
    rememberCourseDialect('sorani');
    testAuth.client = routes(session([item({ options: ['ماڵ', 'باڵ', 'کاڵ', 'خاڵ'] })], 'ckb'), []);
    renderWithProviders(<HearItScreen onExit={() => undefined} />);
    await start();
    expect(within(await screen.findByTestId('hear-choices')).getByRole('button', { name: 'ماڵ' })).toBeTruthy();
  });
});

/* Hear It, Find It is an exercise of the lessons' practice, listed there and never among the games. */
describe('Hear It, Find It, as an exercise of the lessons', () => {
  it('is not among the games, even while it can be done', async () => {
    const client = fakeClient({
      'GET /play/invites': ok({ incoming: [], outgoing: [] }),
      'GET /games/availability?dialect=kmr': availability('kmr'),
    });
    testAuth.client = client;
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    // The featured game is drawn with the list, whichever game it is today.
    expect(await screen.findByTestId('game-ring')).toBeTruthy();
    await waitFor(() => expect(client.calls.some((c) => c.path.startsWith('/games/availability'))).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId('game-hear-it')).toBeNull();
    expect(screen.queryByText('Hear It, Find It')).toBeNull();
  });
});
