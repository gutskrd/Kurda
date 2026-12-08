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
import { detectiveSuspectSvg, type DetectiveBoardView, type DetectiveItemView, type SoloSessionView } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { resetCourseDialect } from '../learn/courseDialect';
import { GamesView } from '../learn/GamesView';
import { forgetLastLetterAvailability } from '../lastletter/availability';
import { DetectiveScreen, Portrait } from './DetectiveScreen';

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
  it('lays out the board with the evidence in its Kurdish only, and has a card’s meaning for a hint that costs nothing but itself', async () => {
    const client = routes([], [{ board: board({ hintsLeft: 2, hintsUsed: 1, evidence: board().evidence.map((e) => (e.id === 'away' ? { ...e, meanings: en('Baran is not at home today.') } : e)) }) }]);
    testAuth.client = client;
    renderWithProviders(<DetectiveScreen onExit={() => undefined} />);
    await ready();
    // Before the case: hints are few, and nothing says one costs XP or that the case pays any.
    expect(screen.getByText(/Hints help, but a case has only a few\.$/)).toBeTruthy();
    expect(screen.queryByText(/XP/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText('The empty jar', {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getAllByText('Meaning not found yet')).toHaveLength(2);
    expect(screen.getByText('Baran îro ne li malê ye.')).toBeTruthy();
    // How many are left is the whole price of a hint.
    expect(screen.getByText('Hints left: 3')).toBeTruthy();
    // the question is asked above the board and answered under the evidence
    const ask = screen.getByTestId('detective-ask');
    expect(within(ask).getByText('Read the case file, then answer just under it.')).toBeTruthy();
    expect(ask.compareDocumentPosition(screen.getByText('Baran îro ne li malê ye.')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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

  it('draws an animal suspect as the animal, and an icon it cannot draw as a person with an initial', () => {
    renderWithProviders(
      <>
        <Portrait suspect={{ id: 'mes', name: 'Mêş', portrait: null, icon: 'bees' }} size={50} />
        <Portrait suspect={{ id: 'ejder', name: 'Ejder', portrait: null, icon: 'dragon' as never }} size={50} />
      </>,
    );
    // the test screen is in its evening scheme
    const bees = screen.getByTestId('dt-icon-bees');
    expect(bees.querySelector('svg')!.getAttribute('data-markup')).toBe(detectiveSuspectSvg({ icon: 'bees', dark: true, size: 44, idPrefix: 'dt-mes-dark' }));
    expect(within(bees).queryByText('M')).toBeNull();
    expect(screen.queryByTestId('dt-icon-dragon')).toBeNull();
    expect(screen.getByText('E')).toBeTruthy();
  });

  it('holds Start back once today’s free case is played, and says when the next comes', async () => {
    testAuth.client = fakeClient({
      'GET /games/availability?dialect=kmr': availability(),
      'GET /games/solo/open?game=detective&dialect=kmr': ok({ id: null }),
      'GET /me/daily-plays': ok({ unlimited: false, used: ['detective'], resetsInSec: 4 * 3600 }),
    });
    renderWithProviders(<DetectiveScreen onExit={() => undefined} />);
    expect(await screen.findByText(/^You’ve played today’s free round of this game\. Play again in 4h/, undefined, SLOW)).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Start' }).getAttribute('aria-disabled')).toBe('true'), SLOW);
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
    const options = await screen.findByTestId('detective-options', {}, { timeout: 15000 });
    fireEvent.click(within(options).getByRole('button', { name: 'Honey at night' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText('Written in your notebook.', {}, SLOW)).toBeTruthy();
    expect(client.calls.find((c) => c.path.endsWith('/answers'))!.body).toEqual({ index: 0, answer: { choice: 1 }, attempt: 1 });
    expect(await within(screen.getByTestId('evidence-advice')).findByText('Honey at night is forbidden!', {}, SLOW)).toBeTruthy();
    expect(within(screen.getByTestId('detective-notebook')).getByText('Honey at night')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    const suspects = await screen.findByTestId('detective-accused', {}, SLOW);
    fireEvent.click(within(suspects).getByRole('button', { name: 'Hamo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Accuse' }));
    expect(await screen.findByText('It was Hamo.', {}, SLOW)).toBeTruthy();
    expect(screen.getByText('Hamo ate the honey.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'See how it went' }));
    expect(await screen.findByText('2 of 2 right', {}, SLOW)).toBeTruthy();
    expect(screen.getByText('Today counts for your streak.')).toBeTruthy();
    expect(screen.getByText('Played alone, a game earns no XP. Play online with friends to earn it.')).toBeTruthy();
    // No XP earned, none taken for hints, and no figure at all.
    expect(screen.queryByText(/\d+ XP/)).toBeNull();
    expect(screen.queryByText(/cost/)).toBeNull();
  }, 20000);
});

describe('the games list', () => {
  it('adds Detektîf once a case can be played, one tap to open', async () => {
    testAuth.client = fakeClient({
      'GET /play/invites': ok({ incoming: [], outgoing: [] }),
      'GET /games/availability?dialect=kmr': availability(),
    });
    renderWithProviders(<GamesView />);
    const card = await screen.findByTestId('game-detective', {}, SLOW);
    // The game is on the shelf or, on the day it is featured, the featured game's Play: named either way.
    expect(card.getAttribute('aria-label')).toMatch(/^Detektîf, (Play|Solo\. Solve a case from Kurdish evidence, then name who did it\.)$/);
    fireEvent.click(card);
    expect(navigation.navigate).toHaveBeenCalledWith('Detective');
  });
});
