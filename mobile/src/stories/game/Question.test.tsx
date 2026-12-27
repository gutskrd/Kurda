// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryGameQuestion, StoryGameView } from '@kurda/shared';
import { fail, fakeClient, ok, testAuth } from '../../reports/testing/auth';
import { renderWithProviders } from '../../reports/testing/harness';
import { resetPrefsCache } from '../prefs';
import { NANE_GERM } from '../testing/views';
import { Question, showEnglish } from './Question';

vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../../play/testing/navigation'));

const question = (over: Partial<StoryGameQuestion> = {}): StoryGameQuestion => ({
  index: 0,
  total: 5,
  kind: 'detail',
  prompt: 'Nan çawa bû?',
  promptEn: 'How was the bread?',
  options: ['Sar', 'Germ', 'Şor', 'Şirîn'],
  translations: {},
  myChoice: null,
  ...over,
});

function gameView(over: Partial<StoryGameView> = {}, settings: Partial<StoryGameView['settings']> = {}): StoryGameView {
  return {
    id: 'g1',
    code: null,
    mode: 'duo',
    status: 'question',
    version: 4,
    serverNow: new Date().toISOString(),
    phaseEndsAt: null,
    readingSoftCapAt: null,
    readingHardCapAt: null,
    settings: {
      storyId: 's1',
      storyTitle: 'Nanê Germ',
      storySlug: 'nane-germ',
      dialect: 'kurmanci',
      level: 1,
      length: 'short',
      questionCount: 5,
      timerSeconds: 0,
      textDuring: 'hidden',
      access: 'friends',
      ...settings,
    },
    isHost: false,
    extraTime: false,
    players: [],
    activeCount: 2,
    readingDoneCount: 2,
    answeredCount: 0,
    continuedCount: 0,
    meDoneReading: true,
    meContinued: false,
    question: question(),
    reveal: null,
    results: null,
    nextGameId: null,
    ...over,
  };
}

function renderQuestion(view: StoryGameView, extra: { apply?: () => null; refresh?: () => void; announce?: (m: string) => void } = {}) {
  return renderWithProviders(
    <Question
      view={view}
      story={null}
      apply={extra.apply ?? (() => null)}
      refresh={extra.refresh ?? (() => undefined)}
      serverNow={() => Date.now()}
      announce={extra.announce ?? (() => undefined)}
      onGloss={() => undefined}
    />,
  );
}

describe('showEnglish', () => {
  it('shows English at level 1 unless this phone was told otherwise', () => {
    expect(showEnglish(null, 1)).toBe(true);
    expect(showEnglish(null, 2)).toBe(false);
    expect(showEnglish(false, 1)).toBe(false);
    expect(showEnglish(true, 3)).toBe(true);
  });
});

describe('Question', () => {
  beforeEach(() => {
    localStorage.clear();
    resetPrefsCache();
  });
  afterEach(cleanup);

  it('shows where the game is in words and as a line of one step per question, the ones so far lit', () => {
    testAuth.client = fakeClient();
    renderQuestion(gameView({ mode: 'solo', question: question({ index: 1 }) }));
    expect(screen.getByRole('heading', { name: 'Question 2 of 5' })).toBeTruthy();
    const steps = screen.getByTestId('question-steps');
    expect(steps.children).toHaveLength(5);
    const lit = [...steps.children].map((c) => (c as HTMLElement).style.backgroundColor);
    // The two done share one colour, the three to come another.
    expect(new Set(lit.slice(0, 2)).size).toBe(1);
    expect(new Set(lit.slice(2)).size).toBe(1);
    expect(lit[0]).not.toBe(lit[2]);
  });

  it('starts the head, the steps and the time left on the right in Soranî, and only there', async () => {
    testAuth.client = fakeClient();
    const timed = () => gameView({ phaseEndsAt: new Date(Date.now() + 45_000).toISOString() }, { timerSeconds: 60 });
    localStorage.setItem('kurda_locale_v1', 'ckb');
    renderQuestion(timed());
    await act(async () => undefined);
    const heading = screen.getByRole('heading');
    expect(getComputedStyle(heading.parentElement!).flexDirection).toBe('row-reverse');
    expect(getComputedStyle(heading).textAlign).toBe('right');
    expect(getComputedStyle(screen.getByTestId('question-steps')).flexDirection).toBe('row-reverse');
    // The bar of time left hangs from the right edge, so it shrinks towards where a reader starts.
    expect(getComputedStyle(screen.getByRole('progressbar').firstElementChild!).alignSelf).toBe('flex-end');
    // An option keeps the story’s own direction, whatever the app’s: this one is in Kurmancî.
    expect(getComputedStyle(screen.getByText('Sar').parentElement!.parentElement!).flexDirection).toBe('row');
    cleanup();
    localStorage.setItem('kurda_locale_v1', 'en');
    renderQuestion(timed());
    await act(async () => undefined);
    expect(getComputedStyle(screen.getByRole('heading').parentElement!).flexDirection).toBe('row');
    expect(getComputedStyle(screen.getByTestId('question-steps')).flexDirection).toBe('row');
    expect(getComputedStyle(screen.getByRole('progressbar').firstElementChild!).alignSelf).not.toBe('flex-end');
  });

  it('heads the question with where it is, and numbers every option', () => {
    testAuth.client = fakeClient();
    renderQuestion(gameView());
    expect(screen.getByRole('heading', { name: 'Question 1 of 5' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^\d\. / }).map((b) => b.getAttribute('aria-label'))).toEqual([
      '1. Sar',
      '2. Germ',
      '3. Şor',
      '4. Şirîn',
    ]);
    // An option is read in the story's language, not the app's.
    expect(screen.getByRole('button', { name: '2. Germ' }).getAttribute('lang')).toBe('ku');
  });

  it('sends the choice, says it is locked, and then says only how many have answered', async () => {
    const answered = gameView({ answeredCount: 1, question: question({ myChoice: 1 }) });
    const client = fakeClient({ 'POST /story-games/g1/answers': ok(answered) });
    testAuth.client = client;
    const apply = vi.fn(() => null);
    const announce = vi.fn();
    const view = renderQuestion(gameView(), { apply, announce });
    fireEvent.click(screen.getByRole('button', { name: '2. Germ' }));
    await waitFor(() => expect(apply).toHaveBeenCalledWith({ ok: true, data: answered }));
    expect(client.calls[0]?.body).toEqual({ index: 0, choice: 1 });
    expect(announce).toHaveBeenCalledWith('Answer locked');

    view.rerender(
      <Question view={answered} story={null} apply={apply} refresh={() => undefined} serverNow={() => Date.now()} announce={announce} onGloss={() => undefined} />,
    );
    expect(screen.getByText('Answer locked · 1 of 2 answered')).toBeTruthy();
    expect(screen.getByRole('button', { name: '2. Germ' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('button', { name: '1. Sar' }).getAttribute('aria-disabled')).toBe('true');
  });

  it('fetches the game again when the answer had arrived after all', async () => {
    testAuth.client = fakeClient({ 'POST /story-games/g1/answers': fail({ code: 'ALREADY_ANSWERED', status: 409 }) });
    const refresh = vi.fn();
    renderQuestion(gameView(), { refresh });
    fireEvent.click(screen.getByRole('button', { name: '3. Şor' }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(screen.queryByText(/didn’t count/)).toBeNull();
  });

  it('tells the player plainly when an answer came too late', async () => {
    testAuth.client = fakeClient({ 'POST /story-games/g1/answers': fail({ code: 'TOO_LATE', status: 409 }) });
    const announce = vi.fn();
    renderQuestion(gameView(), { announce });
    fireEvent.click(screen.getByRole('button', { name: '1. Sar' }));
    expect(await screen.findByText('Time ran out before your answer arrived, so it didn’t count.')).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('Time ran out before your answer arrived, so it didn’t count.');
  });

  it('lands nothing of an answer on the question after it, when the game moved on while it travelled', async () => {
    let reply: (res: unknown) => void = () => undefined;
    testAuth.client = fakeClient({
      'POST /story-games/g1/answers': () => new Promise((resolve) => (reply = resolve as (res: unknown) => void)),
    });
    const announce = vi.fn();
    const apply = vi.fn(() => null);
    const view = renderQuestion(gameView({ phaseEndsAt: new Date(Date.now() + 30_000).toISOString() }, { timerSeconds: 30 }), { announce, apply });
    fireEvent.click(screen.getByRole('button', { name: '1. Sar' }));
    expect(screen.getByText('Sending…')).toBeTruthy();
    const next = gameView(
      { phaseEndsAt: new Date(Date.now() + 30_000).toISOString(), question: question({ index: 1, prompt: 'Kê nan pijand?', options: ['Dayik', 'Bav', 'Zarok', 'Cîran'] }) },
      { timerSeconds: 30 },
    );
    view.rerender(
      <Question view={next} story={null} apply={apply} refresh={() => undefined} serverNow={() => Date.now()} announce={announce} onGloss={() => undefined} />,
    );
    expect(screen.getByRole('heading', { name: 'Question 2 of 5' })).toBeTruthy();
    await act(async () => reply(fail({ code: 'TOO_LATE', status: 409 })));
    expect(screen.queryByText('Time ran out before your answer arrived, so it didn’t count.')).toBeNull();
    expect(announce).not.toHaveBeenCalledWith('Time ran out before your answer arrived, so it didn’t count.');
    expect(screen.getByRole('button', { name: '1. Dayik' }).getAttribute('aria-selected')).not.toBe('true');
    expect(apply).not.toHaveBeenCalled();
  });

  it('keeps a refused choice so it can be sent again with one tap', async () => {
    let tries = 0;
    const client = fakeClient({
      'POST /story-games/g1/answers': () => {
        tries += 1;
        return tries === 1 ? fail({ code: 'FORBIDDEN', status: 403, message: 'Not allowed' }) : ok(gameView({ question: question({ myChoice: 3 }) }));
      },
    });
    testAuth.client = client;
    const apply = vi.fn(() => null);
    renderQuestion(gameView(), { apply });
    fireEvent.click(screen.getByRole('button', { name: '4. Şirîn' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Send my answer again' }));
    await waitFor(() => expect(apply).toHaveBeenCalled());
    expect(client.calls.map((c) => c.body)).toEqual([
      { index: 0, choice: 3 },
      { index: 0, choice: 3 },
    ]);
  });

  it('shows English under the prompt at level 1, and remembers when it is hidden', async () => {
    testAuth.client = fakeClient();
    renderQuestion(gameView());
    expect(screen.getByText('How was the bread?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hide English' }));
    await waitFor(() => expect(screen.queryByText('How was the bread?')).toBeNull());
    expect(JSON.parse(localStorage.getItem('hevalo_stories_prefs_v1') ?? '{}')).toMatchObject({ englishUnder: false });
    cleanup();
    renderQuestion(gameView({}, { level: 3 }));
    // The phone's setting hides it, whatever the level.
    expect(screen.getByRole('button', { name: 'Show in English' })).toBeTruthy();
  });

  it('shows the question and its options in the reader’s own language where the story has them', async () => {
    localStorage.setItem('kurda_locale_v1', 'de');
    testAuth.client = fakeClient();
    const translations = { de: { prompt: 'Wie war das Brot?', options: ['Kalt', 'Warm', 'Salzig', 'Süß'] } };
    renderQuestion(gameView({ question: question({ translations }) }));
    expect(await screen.findByText('Wie war das Brot?')).toBeTruthy();
    expect(screen.getByText('Warm')).toBeTruthy();
    expect(screen.queryByText('How was the bread?')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Übersetzung ausblenden' }));
    await waitFor(() => expect(screen.queryByText('Wie war das Brot?')).toBeNull());
  });

  it('times a timed question with a bar, and says ten seconds once', async () => {
    testAuth.client = fakeClient();
    const announce = vi.fn();
    const base = gameView({ phaseEndsAt: new Date(Date.now() + 45_000).toISOString() }, { timerSeconds: 60 });
    const view = renderQuestion(base, { announce });
    expect(screen.getByRole('progressbar', { name: '45 seconds left' })).toBeTruthy();
    const late = { ...base, phaseEndsAt: new Date(Date.now() + 8_000).toISOString() };
    const again = () =>
      view.rerender(
        <Question view={late} story={null} apply={() => null} refresh={() => undefined} serverNow={() => Date.now()} announce={announce} onGloss={() => undefined} />,
      );
    again();
    await act(async () => undefined);
    again();
    expect(announce.mock.calls.filter(([m]) => m === '10 seconds left')).toHaveLength(1);
  });

  it('keeps the time left in sight while the story is open over a timed question', () => {
    testAuth.client = fakeClient();
    renderWithProviders(
      <Question
        view={gameView({ phaseEndsAt: new Date(Date.now() + 45_000).toISOString() }, { timerSeconds: 60, textDuring: 'visible' })}
        story={NANE_GERM}
        apply={() => null}
        refresh={() => undefined}
        serverNow={() => Date.now()}
        announce={() => undefined}
        onGloss={() => undefined}
      />,
    );
    expect(screen.queryByText('45 seconds left')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Story' }));
    expect(screen.getByText('45 seconds left')).toBeTruthy();
    expect(screen.getAllByRole('progressbar', { name: '45 seconds left' })).toHaveLength(2);
  });

  it('shows no clock on an untimed question, only that it closes soon at the very end', () => {
    testAuth.client = fakeClient();
    renderQuestion(gameView({ phaseEndsAt: new Date(Date.now() + 20_000).toISOString() }));
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByText('This question closes soon.')).toBeTruthy();
  });

  it('gives the host of an untimed game a way to reveal the answer', async () => {
    const client = fakeClient({ 'POST /story-games/g1/advance': ok(gameView({ status: 'reveal' })) });
    testAuth.client = client;
    const apply = vi.fn(() => null);
    renderQuestion(gameView({ isHost: true }), { apply });
    fireEvent.click(screen.getByRole('button', { name: 'Show the answer now' }));
    await waitFor(() => expect(apply).toHaveBeenCalled());
    expect(client.calls[0]?.body).toEqual({ from: { status: 'question', index: 0 } });
  });
});
