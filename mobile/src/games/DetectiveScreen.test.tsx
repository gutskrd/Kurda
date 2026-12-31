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
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { detectiveStrangerSvg, detectiveSuspectSvg, type DetectiveBoardView, type DetectiveItemView, type SoloSessionView } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import type { ApiResult } from '../api/types';
import { navigation } from '../play/testing/navigation';
import { resetCourseDialect } from '../learn/courseDialect';
import { GamesScreen } from './GamesScreen';
import { forgetLastLetterAvailability } from '../lastletter/availability';
import { DetectiveScreen } from './DetectiveScreen';
import { Portrait } from './detectiveRoom';
import { PaletteScope } from '../theme/ThemeProvider';
import { DARK } from '../theme/palette';

patchReactNativeWeb({ reduceMotion: true });

/** How long a query waits: the characters' drawings are slow to build on a busy machine. */
const SLOW = { timeout: 4000 };

const ID = '00000000-0000-4000-8000-0000000000ff';
const en = (text: string) => ({ en: text });

// A stand-in case, never shown to a learner.
const board = (over: Partial<DetectiveBoardView> = {}): DetectiveBoardView => ({
  title: en('The empty jar'),
  intro: en('A jar of honey is empty in the morning.'),
  suspects: [
    { id: 'hamo', name: 'Hamo', about: en('The uncle.'), portrait: 'hamo' },
    { id: 'baran', name: 'Baran', about: en('A son.'), portrait: null },
  ],
  evidence: [
    { id: 'advice', kind: 'note', ku: 'Bi şev hingiv qedexe ye!', meanings: null, speaker: 'xezo', from: null, audio: null },
    { id: 'away', kind: 'statement', ku: 'Baran îro ne li malê ye.', meanings: null, speaker: 'hamo', from: 'hamo', audio: null },
  ],
  steps: 1,
  hintsLeft: 3,
  hintsUsed: 0,
  hints: [],
  moreHints: true,
  notebook: [],
  level: 2,
  ...over,
});

const items: DetectiveItemView[] = [
  { index: 0, kind: 'step', prompt: en('What is forbidden?'), options: [en('Apples'), en('Honey at night')] },
  { index: 1, kind: 'accuse', suspects: ['hamo', 'baran'] },
];

const session = (): SoloSessionView<DetectiveItemView, DetectiveBoardView> => ({
  id: ID,
  game: 'detective',
  dialect: 'kmr',
  difficulty: 'beginner',
  items,
  states: items.map((_, i) => ({ index: i, attempts: 0, correct: false, firstTry: false, done: false })),
  maxAttempts: 2,
  finished: false,
  expiresAt: '2026-11-06T10:00:00.000Z',
  board: board(),
});

const availability = (available = true) =>
  ok({ dialect: 'kmr', games: [{ id: 'detective', available, difficulties: available ? ['beginner'] : [], levels: {}, levelled: true, minimum: 1 }] });

const stepDone = {
  index: 0,
  attempt: 1,
  correct: true,
  firstTry: true,
  done: true,
  hint: null,
  correction: {
    kind: 'step',
    correctIndex: 1,
    entry: { step: 0, prompt: en('What is forbidden?'), answer: en('Honey at night'), evidence: ['advice'] },
    evidence: [{ id: 'advice', meanings: en('Honey at night is forbidden!') }],
    culprit: null,
    solution: null,
    walk: null,
  },
  why: 'step',
  // A case solved alone earns no XP: the server sends 0 for every answer and for the round.
  xp: 0,
  repeat: false,
};

const accused = {
  index: 1,
  attempt: 1,
  correct: true,
  firstTry: true,
  done: true,
  hint: null,
  correction: { kind: 'accuse', correctIndex: 0, entry: null, evidence: [], culprit: 'hamo', solution: en('Hamo ate the honey.'), walk: [stepDone.correction.entry] },
  why: 'accuse',
  xp: 0,
  repeat: false,
};

function routes(answers: unknown[], hints: unknown[] = [], finish: unknown = {}) {
  let a = 0;
  let h = 0;
  return fakeClient({
    'GET /games/availability?dialect=kmr': availability(),
    'GET /games/solo/open?game=detective&dialect=kmr': ok({ id: null }),
    'POST /games/solo/sessions': ok(session()),
    [`POST /games/solo/sessions/${ID}/answers`]: () => ok(answers[a++]),
    [`POST /games/solo/sessions/${ID}/hints`]: () => ok(hints[h++]),
    [`POST /games/solo/sessions/${ID}/finish`]: ok(finish),
  });
}

/** The start is ready once the difficulties have arrived: Start can be pressed. */
async function ready(): Promise<void> {
  await waitFor(() => expect(screen.getByRole('button', { name: 'Start' }).getAttribute('aria-disabled')).not.toBe('true'), SLOW);
}

beforeEach(() => {
  localStorage.clear();
  resetCourseDialect();
  navigation.navigate.mockClear();
  forgetLastLetterAvailability();
});
afterEach(cleanup);

describe('DetectiveScreen', () => {
  it('keeps a Start pressed before the levels are read, and begins as soon as they are', async () => {
    let answer: (levels: ApiResult<unknown>) => void = () => undefined;
    const client = fakeClient({
      'GET /games/availability?dialect=kmr': () => new Promise((resolve) => (answer = resolve)),
      'GET /games/solo/open?game=detective&dialect=kmr': ok({ id: null }),
      'POST /games/solo/sessions': ok(session()),
    });
    testAuth.client = client;
    renderWithProviders(<DetectiveScreen onExit={() => undefined} />);
    const starts = () => client.calls.filter((c) => c.method === 'POST' && c.path === '/games/solo/sessions');
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getByRole('button', { name: 'Start' }).getAttribute('aria-busy')).toBe('true');
    expect(starts()).toHaveLength(0);
    await act(async () => answer(availability()));
    expect(await screen.findByText('The empty jar', {}, { timeout: 15000 })).toBeTruthy();
    expect(starts().map((c) => c.body)).toEqual([{ game: 'detective', dialect: 'kmr', difficulty: 'beginner', checks: true }]);
  });

  it('asks again rather than beginning when the levels could not be read', async () => {
    let answer: (levels: ApiResult<unknown>) => void = () => undefined;
    const client = fakeClient({
      'GET /games/availability?dialect=kmr': () => new Promise((resolve) => (answer = resolve)),
      'GET /games/solo/open?game=detective&dialect=kmr': ok({ id: null }),
    });
    testAuth.client = client;
    renderWithProviders(<DetectiveScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await act(async () => answer(fail({ kind: 'network' })));
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await act(async () => answer(availability()));
    expect((await screen.findByRole('button', { name: 'Start' })).getAttribute('aria-busy')).not.toBe('true');
    expect(client.calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('lays out the board with the evidence in its Kurdish only, and has a card’s meaning for a hint that costs nothing but itself', async () => {
    const client = routes([], [{ board: board({ hintsLeft: 2, hintsUsed: 1, evidence: board().evidence.map((e) => (e.id === 'away' ? { ...e, meanings: en('Baran is not at home today.') } : e)) }) }]);
    testAuth.client = client;
    renderWithProviders(<DetectiveScreen onExit={() => undefined} />);
    await ready();
    // Before the case: hints are few, and nothing says one costs XP or that the case pays any.
    expect(screen.queryByText(/XP/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }));
    expect(await screen.findByText(/a case has only a few\.$/)).toBeTruthy();
    expect(screen.queryByText(/XP/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText('The empty jar', {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getAllByText('Meaning not found yet')).toHaveLength(2);
    expect(screen.getByText('Baran îro ne li malê ye.')).toBeTruthy();
    // How many are left is the whole price of a hint.
    expect(screen.getByText('Hints left: 3')).toBeTruthy();
    // The question stands at the foot with the way to its answers, which stay closed until they are asked for.
    expect(within(screen.getByTestId('detective-ask')).getByRole('button', { name: 'Answer' })).toBeTruthy();
    expect(screen.queryByTestId('detective-options')).toBeNull();
    expect(screen.getByText('Baran îro ne li malê ye.').compareDocumentPosition(screen.getByTestId('detective-notebook')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('A case has only a few hints, so use them where they help most.')).toBeTruthy();
    expect(screen.queryByText(/XP/)).toBeNull();
    const away = screen.getByTestId('evidence-away');
    fireEvent.click(within(away).getByRole('button', { name: 'Translate it (hint)' }));
    await waitFor(() => expect(client.calls.filter((c) => c.path.endsWith('/hints'))).toHaveLength(1));
    expect(client.calls.find((c) => c.path.endsWith('/hints'))!.body).toEqual({ evidence: 'away' });
    expect(await within(away).findByText('Baran is not at home today.', {}, SLOW)).toBeTruthy();
    expect(screen.getByText('Hints left: 2')).toBeTruthy();
  }, 20000);

  it('draws an animal suspect as the animal against the daylit wall, and an icon it cannot draw as a stranger holding their initial', () => {
    renderWithProviders(
      <>
        <Portrait suspect={{ id: 'mes', name: 'Mêşên hingiv', portrait: null, icon: 'bees' }} size={50} />
        <Portrait suspect={{ id: 'ejder', name: 'Ejder', portrait: null, icon: 'dragon' as never }} size={50} />
      </>,
    );
    // the lineup wall is light in both schemes, so the evening test screen still draws the animal for daylight
    const bees = screen.getByTestId('dt-icon-bees');
    expect(bees.querySelector('svg')!.getAttribute('data-markup')).toBe(detectiveSuspectSvg({ icon: 'bees', dark: false, size: 44, idPrefix: 'dt-mes' }));
    expect(within(bees).queryByText('M')).toBeNull();
    expect(screen.queryByTestId('dt-icon-dragon')).toBeNull();
    const stranger = screen.getByTestId('dt-stranger-ejder');
    expect(stranger.querySelector('svg')!.getAttribute('data-markup')).toBe(detectiveStrangerSvg({ seed: 'ejder', size: 50, idPrefix: 'dt-ejder-s' }));
    expect(within(stranger).getByText('E')).toBeTruthy();
  });

  it('lets the player mark each suspect while reading, a mark tapped again taken off, and sends none of it', async () => {
    const client = routes([], [{ board: board() }]);
    testAuth.client = client;
    renderWithProviders(<DetectiveScreen onExit={() => undefined} />);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText('The empty jar', {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText('As you read, mark what you think of each suspect.')).toBeTruthy();
    const hamo = screen.getByLabelText('Your mark for Hamo');
    const baran = screen.getByLabelText('Your mark for Baran');
    fireEvent.click(within(hamo).getByRole('radio', { name: 'Suspicious' }));
    expect(within(hamo).getByRole('radio', { name: 'Suspicious' }).getAttribute('aria-checked')).toBe('true');
    // One suspect’s mark is not the other’s.
    expect(within(baran).getByRole('radio', { name: 'Suspicious' }).getAttribute('aria-checked')).toBe('false');
    fireEvent.click(within(baran).getByRole('radio', { name: 'Not sure' }));
    fireEvent.click(within(hamo).getByRole('radio', { name: 'Suspicious' }));
    expect(within(hamo).getByRole('radio', { name: 'Suspicious' }).getAttribute('aria-checked')).toBe('false');
    expect(within(baran).getByRole('radio', { name: 'Not sure' }).getAttribute('aria-checked')).toBe('true');
    // The notebook is the player’s own: nothing is sent when a mark is set.
    expect(client.calls.filter((c) => c.method !== 'GET' && !c.path.endsWith('/sessions'))).toHaveLength(0);
  }, 20000);

  it('notes a deduction, then solves the case: the day counts, one quiet line says where XP comes from, and none is shown', async () => {
    const client = routes([stepDone, accused], [], { correct: 2, total: 2, firstTry: 2, xp: 0, learningCounted: true, needed: 1, items: [], streak: 2 });
    testAuth.client = client;
    renderWithProviders(<DetectiveScreen onExit={() => undefined} />);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Answer' }, { timeout: 15000 }));
    const options = await screen.findByTestId('detective-options', {}, SLOW);
    fireEvent.click(within(options).getByRole('button', { name: 'Honey at night' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText('Right on the first try!', {}, SLOW)).toBeTruthy();
    expect(client.calls.find((c) => c.path.endsWith('/answers'))!.body).toEqual({ index: 0, answer: { choice: 1 }, attempt: 1 });
    expect(await within(screen.getByTestId('evidence-advice')).findByText('Honey at night is forbidden!', {}, SLOW)).toBeTruthy();
    expect(within(screen.getByTestId('detective-notebook')).getByText('Honey at night')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    // The answer sheet of the question before may still be fading as the last one is asked.
    fireEvent.click(within(await screen.findByTestId('detective-ask', {}, SLOW)).getByRole('button', { name: 'Accuse' }));
    const suspects = await screen.findByTestId('detective-accused', {}, SLOW);
    fireEvent.click(within(suspects).getByRole('button', { name: 'Hamo' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Accuse' }).at(-1)!);
    expect(await screen.findByText('It was Hamo.', {}, SLOW)).toBeTruthy();
    expect(screen.getByText('Hamo ate the honey.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'See how it went' }));
    expect(await screen.findByText('2 of 2 right', {}, SLOW)).toBeTruthy();
    expect(screen.getByText('Today counts for your streak.')).toBeTruthy();
    expect(screen.getByText('In games, XP comes from playing with friends.')).toBeTruthy();
    // No XP earned, none taken for hints, and no figure at all.
    expect(screen.queryByText(/\d+ XP/)).toBeNull();
    expect(screen.queryByText(/cost/)).toBeNull();
  }, 20000);

  it('writes the verdict in the paper’s ink when the app is dark, so it reads on the cream card', async () => {
    testAuth.client = routes([stepDone]);
    renderWithProviders(
      <PaletteScope palettes={{ light: DARK, dark: DARK }} scheme="dark">
        <DetectiveScreen onExit={() => undefined} />
      </PaletteScope>,
    );
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Answer' }, { timeout: 15000 }));
    const options = await screen.findByTestId('detective-options', {}, SLOW);
    fireEvent.click(within(options).getByRole('button', { name: 'Honey at night' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    const verdict = await screen.findByText('Right on the first try!', {}, SLOW);
    expect(getComputedStyle(verdict).color).toBe('rgb(42, 36, 30)');
  }, 20000);
});

describe('the games list', () => {
  it('adds Detektîf once a case can be played, one tap to open', async () => {
    testAuth.client = fakeClient({
      'GET /play/invites': ok({ incoming: [], outgoing: [] }),
      'GET /games/availability?dialect=kmr': availability(),
    });
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    // On the ring, and its Play under it once turned to the front.
    fireEvent.click(await screen.findByTestId('pick-detective', {}, SLOW));
    const card = await screen.findByTestId('game-detective');
    expect(card.getAttribute('aria-label')).toBe('Detektîf, Play');
    fireEvent.click(card);
    expect(navigation.navigate).toHaveBeenCalledWith('Detective');
  });
});
