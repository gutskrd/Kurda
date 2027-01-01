// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('../feedback/gameFinished', () => ({ reportGameFinished: vi.fn(), leftResults: vi.fn() }));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { reportGameFinished } from '../feedback/gameFinished';
import { rememberCourseDialect, resetCourseDialect } from '../learn/courseDialect';
import { RhymeTrainingScreen } from './RhymeTrainingScreen';

patchReactNativeWeb({ reduceMotion: true });

const round = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  prompt: 'dar',
  windowMs: 60_000,
  remainingMs: 60_000,
  score: 0,
  accepted: 0,
  status: 'active',
  // A round of training is played alone, so the server pays nothing for it.
  xpAwarded: 0,
  ...over,
});

beforeEach(() => vi.mocked(reportGameFinished).mockClear());
afterEach(cleanup);

describe('RhymeTrainingScreen', () => {
  it('reports a round ended early with "End round" as given up, so no rating box follows', async () => {
    testAuth.client = fakeClient({
      'POST /rhyme/training': ok(round()),
      'POST /rhyme/training/r1/end': ok({ game: round({ status: 'ended', remainingMs: 0 }) }),
    });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'End round' }));
    await waitFor(() => expect(reportGameFinished).toHaveBeenCalledWith({ moment: 'other', gaveUp: true }));
  });

  it('reports a round that ran out of time as finished', async () => {
    testAuth.client = fakeClient({
      'POST /rhyme/training': ok(round({ remainingMs: 1000 })),
      'POST /rhyme/training/r1/end': ok({ game: round({ status: 'ended', remainingMs: 0, score: 3, accepted: 1 }) }),
    });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    await waitFor(() => expect(reportGameFinished).toHaveBeenCalledWith({ moment: 'other', gaveUp: false }), { timeout: 3000 });
  });

  it('ends a round on its score, with one quiet line about XP and no XP figure', async () => {
    testAuth.client = fakeClient({
      'POST /rhyme/training': ok(round()),
      'POST /rhyme/training/r1/end': ok({ game: round({ status: 'ended', remainingMs: 0, score: 7, accepted: 3 }) }),
    });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'End round' }));
    // Over, whether the clock ran out or the round was ended early.
    expect(await screen.findByTestId('game-end')).toBeTruthy();
    expect(screen.getByText('7 pts · 3 found')).toBeTruthy();
    expect(screen.getByText('In games, XP comes from playing with friends.')).toBeTruthy();
    // Nothing earned is shown, not even a zero.
    expect(screen.queryByText(/\+\d+ XP/)).toBeNull();
  });

  it('plays towards the player’s own best, says the moment it falls, and reports it', async () => {
    testAuth.client = fakeClient({
      'POST /rhyme/training': ok(round({ best: 3200, score: 2900, accepted: 3 })),
      'POST /rhyme/training/r1/guesses': ok({ game: round({ best: 3200, score: 3500, accepted: 4 }), result: { accepted: true, quality: 'perfect', points: 600, normalized: 'kar' } }),
      'POST /rhyme/training/r1/end': ok({ game: round({ best: 3200, status: 'ended', remainingMs: 0, score: 3500, accepted: 4 }) }),
    });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    expect(await screen.findByLabelText(/Goal: 3200$/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Your rhyme'), { target: { value: 'kar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByLabelText(/Personal best!$/)).toBeTruthy();
    expect(screen.queryByLabelText(/Goal/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'End round' }));
    expect(await screen.findByTestId('game-end')).toBeTruthy();
    expect(screen.getByText('Personal best!')).toBeTruthy();
    expect(reportGameFinished).toHaveBeenCalledWith({ moment: 'personal_best', gaveUp: true });
  });

  it('gives a rhyme with its meaning and no points while nothing is typed, until there is none left', async () => {
    let left = 1;
    testAuth.client = fakeClient({
      'POST /rhyme/training': ok(round()),
      'POST /rhyme/training/r1/hint': () => ok({ game: round(), hint: left-- > 0 ? { word: 'kar', meanings: { en: 'work' } } : null }),
    });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    const field = await screen.findByLabelText('Your rhyme');
    fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
    expect(await screen.findByLabelText('kar, work')).toBeTruthy();
    // A letter typed, the button adds the word again.
    fireEvent.change(field, { target: { value: 'b' } });
    expect(screen.queryByRole('button', { name: 'Hint' })).toBeNull();
    fireEvent.change(field, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
    expect(await screen.findByRole('button', { name: 'Add' })).toBeTruthy();
  });

  it('leaves what was said of the last word behind when the round ends', async () => {
    testAuth.client = fakeClient({
      'POST /rhyme/training': ok(round({})),
      'POST /rhyme/training/r1/guesses': ok({ game: round({}), result: { accepted: false, reason: 'not-a-word', quality: null, points: 0, normalized: 'xx' } }),
      'POST /rhyme/training/r1/end': ok({ game: round({ status: 'ended', remainingMs: 0 }) }),
    });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    fireEvent.change(await screen.findByLabelText('Your rhyme'), { target: { value: 'xx' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('Not a word in the dictionary.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'End round' }));
    expect(await screen.findByTestId('game-end')).toBeTruthy();
    expect(screen.queryByText('Not a word in the dictionary.')).toBeNull();
  });

  it('gives a first round the next thousand to reach, and says the best a lower round left standing', async () => {
    testAuth.client = fakeClient({
      'POST /rhyme/training': ok(round({ best: null })),
      'POST /rhyme/training/r1/end': ok({ game: round({ best: 4100, status: 'ended', remainingMs: 0, score: 1200, accepted: 1 }) }),
    });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    expect(await screen.findByLabelText(/Goal: 1000$/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'End round' }));
    expect(await screen.findByText('Your best: 4100')).toBeTruthy();
    expect(screen.queryByText('Personal best!')).toBeNull();
  });

  it('keeps the rhymes found on the screen once the round is over, and says the score in words, not as pts', async () => {
    testAuth.client = fakeClient({
      'POST /rhyme/training': ok(round()),
      'POST /rhyme/training/r1/guesses': ok({ game: round({ score: 5, accepted: 1 }), result: { accepted: true, quality: 'perfect', points: 5, normalized: 'kar' } }),
      'POST /rhyme/training/r1/end': ok({ game: round({ status: 'ended', remainingMs: 0, score: 5, accepted: 1 }) }),
    });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    expect(await screen.findByLabelText('You, 0')).toBeTruthy();
    // The field says what it is for, to a screen reader too.
    const field = screen.getByLabelText('Your rhyme');
    fireEvent.change(field, { target: { value: 'kar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('kar')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'End round' }));
    expect(await screen.findByTestId('game-end')).toBeTruthy();
    expect(screen.getByText('kar')).toBeTruthy();
    expect(screen.getByLabelText('Rhymes you found')).toBeTruthy();
  });
});

/*
 * A variety without enough curated prompts is left out of the choice, and a choice of one is not shown; the
 * screen opens on the learner's own variety when rounds are offered there.
 */
describe('Rhyme training, in the varieties it is offered in', () => {
  const availability = (sorani: boolean) =>
    ok({ dialects: { kurmanci: { prompts: 150, available: true }, sorani: { prompts: sorani ? 80 : 0, available: sorani } }, minimum: 40 });

  afterEach(() => {
    resetCourseDialect();
    localStorage.clear();
  });

  it('leaves a variety with no rounds yet out of the choice, so nothing reads “coming soon”', async () => {
    const client = fakeClient({ 'GET /rhyme/availability': availability(false), 'POST /rhyme/training': ok(round()) });
    testAuth.client = client;
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);

    // A choice of one is no choice: once the server has answered, there is nothing to pick.
    await waitFor(() => expect(screen.queryByRole('radio', { name: /Soranî/ })).toBeNull());
    expect(screen.queryByRole('radio', { name: 'Kurmancî' })).toBeNull();
    expect(screen.queryByText(/Coming soon/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    await waitFor(() => expect(client.calls.find((c) => c.path === '/rhyme/training')?.body).toEqual({ dialect: 'kurmanci' }));
  });

  it('drops a pick made before the server said that variety has no rounds', async () => {
    let answer: (value: ReturnType<typeof availability>) => void = () => undefined;
    const client = fakeClient({ 'GET /rhyme/availability': () => new Promise((resolve) => (answer = resolve)), 'POST /rhyme/training': ok(round()) });
    testAuth.client = client;
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Soranî' }));
    await act(async () => answer(availability(false)));
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    await waitFor(() => expect(client.calls.find((c) => c.path === '/rhyme/training')?.body).toEqual({ dialect: 'kurmanci' }));
  });

  it('opens on the variety a Soranî learner is learning once rounds are offered in it, and on Kurmancî before', async () => {
    rememberCourseDialect('sorani');
    testAuth.client = fakeClient({ 'GET /rhyme/availability': availability(false) });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    await waitFor(() => expect(screen.queryByRole('radio', { name: 'Soranî' })).toBeNull());
    expect(screen.getByRole('button', { name: /^Start/ })).toBeTruthy();
    cleanup();

    const sorani = round({ dialect: 'sorani', prompt: 'باران' });
    const client = fakeClient({ 'GET /rhyme/availability': availability(true), 'POST /rhyme/training': ok(sorani) });
    testAuth.client = client;
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    expect(screen.getByRole('radio', { name: 'Soranî' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    // The round is the Soranî one, and its word reads right to left on an English screen.
    const prompt = await screen.findByText('باران');
    expect(client.calls.find((c) => c.path === '/rhyme/training')?.body).toEqual({ dialect: 'sorani' });
    expect(getComputedStyle(prompt).direction).toBe('rtl');
    expect(screen.queryByText(/Coming soon/)).toBeNull();
  });

  it('offers both, as before, when the server cannot say', async () => {
    testAuth.client = fakeClient({ 'GET /rhyme/availability': { ok: false, error: { kind: 'server', message: 'x', status: 500 } } });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Soranî' }));
    expect(screen.getByRole('button', { name: /^Start/ })).toBeTruthy();
    expect(screen.queryByText(/Coming soon/)).toBeNull();
  });
});

describe('Rhyme training, once a round is over', () => {
  const baran = (over: Record<string, unknown> = {}) => round({ prompt: 'baran', dialect: 'kurmanci', ...over });
  const missed = [
    { word: 'nan', meanings: { en: 'bread', fr: 'pain' } },
    { word: 'jiyan', meanings: {} },
  ];

  afterEach(() => localStorage.removeItem('kurda_locale_v1'));

  it('lists the rhymes the round missed, each with what it means in the reader’s language', async () => {
    localStorage.setItem('kurda_locale_v1', 'fr');
    testAuth.client = fakeClient({
      'POST /rhyme/training': ok(baran()),
      'POST /rhyme/training/r1/end': ok({ game: baran({ status: 'ended', remainingMs: 0, missed }) }),
    });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Commencer/ }));
    // Nothing of what was missed while the clock runs.
    await screen.findByText('baran');
    expect(screen.queryByText('nan')).toBeNull();

    fireEvent.click(await screen.findByRole('button', { name: 'Terminer la manche' }));
    const list = await screen.findByTestId('missed-rhymes');
    expect(within(list).getByRole('heading', { name: 'Les rimes qui t’ont échappé' })).toBeTruthy();
    expect(within(list).getByText('nan')).toBeTruthy();
    expect(within(list).getByText('pain')).toBeTruthy();
    // A word nobody has written a meaning for is still a rhyme worth knowing.
    expect(within(list).getByText('jiyan')).toBeTruthy();
  });

  it('shows no list when there is nothing the round missed', async () => {
    testAuth.client = fakeClient({
      'POST /rhyme/training': ok(baran()),
      'POST /rhyme/training/r1/end': ok({ game: baran({ status: 'ended', remainingMs: 0, missed: [] }) }),
    });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'End round' }));
    expect(await screen.findByTestId('game-end')).toBeTruthy();
    expect(screen.queryByText('Rhymes you missed')).toBeNull();
  });

  it('turns away a word whose ending does all the rhyming, in general words', async () => {
    // Malan is mal with an ending: only the ending rhymes with baran.
    testAuth.client = fakeClient({
      'POST /rhyme/training': ok(baran()),
      'POST /rhyme/training/r1/guesses': ok({ game: baran(), result: { accepted: false, quality: 'none', points: 0, normalized: 'malan', reason: 'inflected' } }),
    });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    fireEvent.change(await screen.findByLabelText('Your rhyme'), { target: { value: 'malan' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('Not accepted. Try another.')).toBeTruthy();
  });
});

/* The clock runs, so no word may wait for the one before it. */
describe('Words sent quickly one after another', () => {
  type Answer = ReturnType<typeof ok>;
  const counted = (word: string, score: number) => ok({ game: round({ score, accepted: score / 100 }), result: { accepted: true, quality: 'perfect', points: 100, normalized: word } });

  /** A round whose words are answered only when the test says so. */
  async function begin() {
    const open: Array<(answer: Answer) => void> = [];
    const client = fakeClient({
      'POST /rhyme/training': ok(round()),
      'POST /rhyme/training/r1/guesses': () => new Promise<Answer>((done) => open.push(done)),
      'POST /rhyme/training/r1/end': ok({ game: round({ status: 'ended', remainingMs: 0, score: 100, accepted: 1 }) }),
    });
    testAuth.client = client;
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    const field = (await screen.findByLabelText('Your rhyme')) as HTMLInputElement;
    const send = (word: string) => {
      fireEvent.change(field, { target: { value: word } });
      fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    };
    const asked = () => client.calls.filter((c) => c.path.startsWith('/rhyme/training/r1/')).map((c) => (c.body as { word?: string } | undefined)?.word ?? c.path.split('/').at(-1));
    const answer = (got: Answer) => act(async () => open.shift()!(got));
    return { field, send, asked, answer };
  }

  it('leave the field free and switched on, and are judged in the order they were sent', async () => {
    const { field, send, asked, answer } = await begin();
    send('kar');
    expect(field.value).toBe('');
    expect(field.readOnly || field.disabled).toBe(false);
    // Add stays until the word is judged, rather than a hint coming and going after each.
    expect(screen.queryByRole('button', { name: 'Hint' })).toBeNull();
    send('bihar');
    await waitFor(() => expect(asked()).toEqual(['kar']));
    await answer(counted('kar', 100));
    await waitFor(() => expect(asked()).toEqual(['kar', 'bihar']));
    fireEvent.change(field, { target: { value: 'ne' } });
    await answer(counted('bihar', 200));
    // What is being typed stays as it is.
    expect(field.value).toBe('ne');
    expect(await screen.findByLabelText(/^bihar/)).toBeTruthy();
    fireEvent.change(field, { target: { value: '' } });
    expect(screen.getByRole('button', { name: 'Hint' })).toBeTruthy();
  });

  it('name the one that did not count while the next is typed, and leave that one alone', async () => {
    const { field, send, answer, asked } = await begin();
    send('kur');
    await waitFor(() => expect(asked()).toEqual(['kur']));
    fireEvent.change(field, { target: { value: 'ka' } });
    await answer(ok({ game: round(), result: { accepted: false, quality: 'none', points: 0, normalized: 'kur', reason: 'no-rhyme' } }));
    expect(field.value).toBe('ka');
    const told = '⁨kur⁩: That doesn’t rhyme. Try another.';
    expect(screen.getByText(told)).toBeTruthy();
    fireEvent.change(field, { target: { value: 'kar' } });
    expect(screen.getByText(told)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.queryByText(told)).toBeNull();
  });

  it('all count before the round is ended', async () => {
    const { send, asked, answer } = await begin();
    send('kar');
    await waitFor(() => expect(asked()).toEqual(['kar']));
    fireEvent.click(screen.getByRole('button', { name: 'End round' }));
    await act(async () => undefined);
    expect(asked()).toEqual(['kar']);
    await answer(counted('kar', 100));
    expect(await screen.findByTestId('game-end')).toBeTruthy();
    expect(asked()).toEqual(['kar', 'end']);
  });
});

/* The word to rhyme with says what it means and the ending to match, and the letters a phone keyboard lacks are keys. */
describe('Rhyme training while a round runs', () => {
  it('says what the prompt means and the ending a rhyme shares', async () => {
    testAuth.client = fakeClient({ 'POST /rhyme/training': ok(round({ promptMeanings: { en: 'tree, wood' }, promptEnding: 'ar' })) });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    expect(await screen.findByText('tree, wood')).toBeTruthy();
    expect(screen.getByLabelText(/Find words that end in “⁨ar⁩”\.$/)).toBeTruthy();
  });

  it('keeps a refused word in the field, chosen whole, so the next try replaces it', async () => {
    testAuth.client = fakeClient({
      'POST /rhyme/training': ok(round()),
      'POST /rhyme/training/r1/guesses': ok({ game: round(), result: { accepted: false, quality: 'none', points: 0, normalized: 'kur', reason: 'no-rhyme' } }),
    });
    renderWithProviders(<RhymeTrainingScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    const field = (await screen.findByLabelText('Your rhyme')) as HTMLInputElement;
    fireEvent.change(field, { target: { value: 'kur' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('That doesn’t rhyme. Try another.')).toBeTruthy();
    expect(field.value).toBe('kur');
    await waitFor(() => expect([field.selectionStart, field.selectionEnd]).toEqual([0, 3]));
  });
});
