// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryGameResults, StoryGameView } from '@kurda/shared';
import { navigation } from '../../play/testing/navigation';
import { fakeClient, ok, testAuth } from '../../reports/testing/auth';
import { renderWithProviders } from '../../reports/testing/harness';
import { resetPrefsCache } from '../prefs';
import { NANE_GERM, gameView, player, standing } from '../testing/views';
import { Results } from './Results';

vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../../play/testing/navigation'));

const review: StoryGameResults['review'] = [
  { index: 0, kind: 'gist', prompt: 'Çîrok li ser çi ye?', promptEn: null, options: ['Nan', 'Av'], correctIndex: 0, myChoice: 0, explanation: null, explanationEn: null, evidenceParagraph: null, evidenceSentence: null, translations: {} },
  { index: 1, kind: 'detail', prompt: 'Nan çawa bû?', promptEn: null, options: ['Sar', 'Germ'], correctIndex: 1, myChoice: 0, explanation: null, explanationEn: null, evidenceParagraph: 0, evidenceSentence: 1, translations: {} },
];

function finished(results: Partial<StoryGameResults>, over: Partial<StoryGameView> = {}): StoryGameView {
  return gameView(
    {
      status: 'finished',
      results: {
      storySlug: 'nane-germ',
        standings: [],
        me: { place: 1, score: 400, correct: 4, answered: 5, total: 5, xp: 12, learningCounted: true },
        review,
        ...results,
      },
      ...over,
    },
    { questionCount: 5 },
  );
}

function renderResults(view: StoryGameView, onOpenGame = vi.fn(), onRead = vi.fn(), onBack = vi.fn()) {
  return renderWithProviders(<Results view={view} story={NANE_GERM} onOpenGame={onOpenGame} onRead={onRead} onBack={onBack} onExit={() => undefined} />);
}

/** The questions again, behind the marks. */
const goOver = () => fireEvent.click(screen.getByRole('button', { name: 'Go over the questions' }));

describe('Results', () => {
  beforeEach(() => {
    localStorage.clear();
    resetPrefsCache();
  });
  afterEach(cleanup);

  it('puts you first in a duo, without places, and adds the two scores together', () => {
    testAuth.client = fakeClient({ 'GET /play/stories/g1/rematch': ok({ kind: 'pair', offeredByMe: false, offeredByOther: false, otherDeclined: false, nextLobbyId: null, canOpenRound: false, series: null }) });
    renderResults(
      finished({
        standings: [standing({ seat: 2, name: 'Rojda', correct: 5, place: 1 }), standing({ seat: 1, isMe: true, correct: 4, place: 2 })],
      }),
    );
    const rows = screen.getAllByText(/^(You|Rojda)$/).map((n) => n.parentElement!.textContent);
    expect(rows).toEqual([expect.stringMatching(/You4\/5$/), expect.stringMatching(/Rojda5\/5$/)]);
    expect(screen.getByText('Together: 9 of 10')).toBeTruthy();
    expect(screen.queryByText(/place/)).toBeNull();
  });

  it('says what the game earned, and how to make a day count when it did not', () => {
    testAuth.client = fakeClient();
    const view = renderResults(finished({}, { mode: 'solo' }));
    expect(screen.getByText('4 of 5 right')).toBeTruthy();
    expect(screen.getByText('+12 XP')).toBeTruthy();
    expect(screen.getByText('Today counts for your streak.')).toBeTruthy();
    view.rerender(
      <Results
        view={finished({ me: { place: 1, score: 100, correct: 1, answered: 2, total: 5, xp: 3, learningCounted: false } }, { mode: 'solo' })}
        story={NANE_GERM}
        onOpenGame={() => undefined}
        onRead={() => undefined}
        onBack={() => undefined}
        onExit={() => undefined}
      />,
    );
    expect(screen.getByText('Answer at least half the questions in one day to count a day of learning.')).toBeTruthy();
  });

  it('leads back to the story the game was on, or on to another story', () => {
    testAuth.client = fakeClient();
    const onRead = vi.fn();
    const onBack = vi.fn();
    renderResults(finished({ storySlug: 'bajar' }, { mode: 'solo' }), vi.fn(), onRead, onBack);
    const actions = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);
    // The story first, then the same questions again or another story.
    expect(actions.slice(-3)).toEqual(['Back to the story', 'Check again', 'Another story']);
    fireEvent.click(screen.getByRole('button', { name: 'Back to the story' }));
    expect(onRead).toHaveBeenCalledWith('bajar');
    fireEvent.click(screen.getByRole('button', { name: 'Another story' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('says a repeat on the same day paid a quarter, from the reader’s record of the story', async () => {
    testAuth.client = fakeClient({ 'GET /stories/nane-germ': ok({ ...NANE_GERM, me: { bookmarked: false, paragraph: 0, share: 1, finishedAt: '2026-11-04T09:00:00.000Z', bestCorrect: 4, total: 5, attemptsToday: 2 } }) });
    renderResults(finished({ me: { place: 1, score: 400, correct: 4, answered: 5, total: 5, xp: 3, learningCounted: true } }, { mode: 'solo' }));
    expect(await screen.findByText('A repeat check earns a quarter of the XP.')).toBeTruthy();
    expect(screen.getByText('+3 XP')).toBeTruthy();
  });

  it('says why a check that counted earned no XP, and nothing of the kind on a first check', async () => {
    testAuth.client = fakeClient({ 'GET /stories/nane-germ': ok({ ...NANE_GERM, me: { bookmarked: false, paragraph: 0, share: 1, finishedAt: null, bestCorrect: 4, total: 5, attemptsToday: 3 } }) });
    const view = renderResults(finished({ me: { place: 1, score: 400, correct: 4, answered: 5, total: 5, xp: 0, learningCounted: true } }, { mode: 'solo' }));
    expect(screen.getByText('This story has given all its XP for today.')).toBeTruthy();
    view.unmount();
    testAuth.client = fakeClient({ 'GET /stories/nane-germ': ok({ ...NANE_GERM, me: { bookmarked: false, paragraph: 0, share: 1, finishedAt: null, bestCorrect: 4, total: 5, attemptsToday: 1 } }) });
    renderResults(finished({}, { mode: 'solo' }));
    await waitFor(() => expect((testAuth.client as ReturnType<typeof fakeClient>).calls.some((c) => c.path === '/stories/nane-germ')).toBe(true));
    expect(screen.queryByText('A repeat check earns a quarter of the XP.')).toBeNull();
    expect(screen.queryByText(/earned none/)).toBeNull();
  });

  it('goes over the missed questions first, with the sentence that answers them', () => {
    testAuth.client = fakeClient();
    renderResults(finished({}, { mode: 'solo' }));
    expect(screen.queryByText('Nan çawa bû?')).toBeNull();
    goOver();
    const missed = screen.getByText('Nan çawa bû?');
    const got = screen.getByText('Çîrok li ser çi ye?');
    // In document order, the missed one comes first.
    expect(missed.compareDocumentPosition(got) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('“Nan germ e.”')).toBeTruthy();
  });

  it('shows the English under a reviewed question and its explanation where the questions showed it', () => {
    testAuth.client = fakeClient();
    const withEnglish: StoryGameResults['review'] = [
      { ...review[1]!, promptEn: 'How was the bread?', explanation: 'Nan germ bû.', explanationEn: 'The bread was warm.' },
    ];
    const view = renderResults(finished({ review: withEnglish }, { mode: 'solo' }));
    goOver();
    // At level 1 it shows, read in English.
    expect(screen.getByText('How was the bread?').getAttribute('lang')).toBe('en');
    expect(screen.getByText('The bread was warm.')).toBeTruthy();
    view.unmount();
    renderWithProviders(
      <Results
        view={gameView({ status: 'finished', mode: 'solo', results: { storySlug: 'nane-germ', standings: [], me: null, review: withEnglish } }, { questionCount: 5, level: 3 })}
        story={NANE_GERM}
        onOpenGame={() => undefined}
        onRead={() => undefined}
        onBack={() => undefined}
        onExit={() => undefined}
      />,
    );
    goOver();
    expect(screen.getByText('Nan çawa bû?')).toBeTruthy();
    expect(screen.queryByText('How was the bread?')).toBeNull();
    expect(screen.queryByText('The bread was warm.')).toBeNull();
  });

  it('alone, plays the same story again with the same settings, straight to the questions', async () => {
    const client = fakeClient({ 'POST /story-games': ok(gameView({ id: 'g2', mode: 'solo', status: 'question' })) });
    testAuth.client = client;
    const onOpenGame = vi.fn();
    renderResults(finished({}, { mode: 'solo' }), onOpenGame);
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(onOpenGame).toHaveBeenCalledWith('g2'));
    expect(client.calls.find((c) => c.path === '/story-games')?.body).toMatchObject({
      mode: 'solo',
      storyId: 's1',
      questionCount: 5,
      timerSeconds: 0,
      textDuring: 'visible',
      skipReading: true,
    });
  });

  it('with three, lists everyone by seat and tells only you your place', () => {
    testAuth.client = fakeClient({ 'GET /play/stories/g1/rematch': ok({ kind: 'round', offeredByMe: false, offeredByOther: false, otherDeclined: false, nextLobbyId: null, canOpenRound: false, series: null }) });
    renderResults(
      finished(
        {
          standings: [
            standing({ seat: 3, name: 'Azad', correct: 5, place: 1 }),
            standing({ seat: 1, isMe: true, correct: 4, place: 2 }),
            standing({ seat: 2, name: null, correct: 2, place: 3 }),
          ],
        },
        { mode: 'group' },
      ),
    );
    const names = screen.getAllByText(/^(You|Azad|Player 2)$/).map((n) => n.textContent);
    expect(names).toEqual(['You', 'Player 2', 'Azad']);
    expect(screen.getByText('4/5 · place 2')).toBeTruthy();
    expect(within(screen.getByText('Azad').parentElement!).queryByText(/place/)).toBeNull();
  });

  it('starts each standing and each reviewed question on the right in Soranî, and only there', async () => {
    const rematch = ok({ kind: 'round', offeredByMe: false, offeredByOther: false, otherDeclined: false, nextLobbyId: null, canOpenRound: false, series: null });
    const standings = [
      standing({ seat: 3, name: 'Azad', correct: 5, place: 1 }),
      standing({ seat: 1, isMe: true, correct: 4, place: 2 }),
      standing({ seat: 2, correct: 2, place: 3 }),
    ];
    const three = () => finished({ standings }, { mode: 'group' });
    testAuth.client = fakeClient({ 'GET /play/stories/g1/rematch': rematch });
    localStorage.setItem('kurda_locale_v1', 'ckb');
    renderResults(three());
    await act(async () => undefined);
    const name = screen.getByText('Azad');
    expect(getComputedStyle(name.parentElement!).flexDirection).toBe('row-reverse');
    expect(getComputedStyle(name).textAlign).toBe('right');
    // Where a reviewed question was in the game, above the question in its own Kurmancî.
    fireEvent.click(screen.getByTestId('story-review-open'));
    const prompt = screen.getByText('Nan çawa bû?');
    expect(getComputedStyle(prompt.previousElementSibling!).textAlign).toBe('right');
    expect(getComputedStyle(prompt).textAlign).toBe('left');
    cleanup();
    localStorage.setItem('kurda_locale_v1', 'en');
    renderResults(three());
    await act(async () => undefined);
    expect(getComputedStyle(screen.getByText('Azad').parentElement!).flexDirection).toBe('row');
    goOver();
    expect(getComputedStyle(screen.getByText('Nan çawa bû?').previousElementSibling!).textAlign).not.toBe('right');
  });

  it('reports anyone else by seat, whoever left before the end last and without a score', async () => {
    const client = fakeClient({
      'POST /reports': ok({
        report: { id: 'r1', targetType: 'game_player', category: 'harassment', status: 'open', targetLabel: null, createdAt: '2026-10-13T10:00:00.000Z', closedAt: null, canAppeal: false, caseId: 'c1' },
        deduped: false,
      }),
    });
    testAuth.client = client;
    renderResults(
      finished(
        { standings: [standing({ seat: 1, isMe: true, correct: 4 }), standing({ seat: 3, name: 'Rojda', correct: 3, place: 2 })] },
        {
          players: [
            player({ seat: 1, isMe: true }),
            player({ seat: 3, name: 'Rojda' }),
            player({ seat: 2, gone: true }),
          ],
        },
      ),
    );
    // Never a flag for yourself.
    const flags = screen.getAllByRole('button', { name: /^Report / }).map((b) => b.getAttribute('aria-label'));
    expect(flags).toEqual(['Report Rojda', 'Report Player 2']);
    fireEvent.click(screen.getByRole('button', { name: 'Report Rojda' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Report', {
      id: expect.any(String),
      ask: { target: { type: 'game_player', game: 'stories', gameId: 'g1', seat: 3 }, name: 'Rojda' },
    });
  });
});
