// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryGameReveal, StoryGameView } from '@kurda/shared';
import { fakeClient, ok, testAuth } from '../../reports/testing/auth';
import { renderWithProviders } from '../../reports/testing/harness';
import { resetPrefsCache } from '../prefs';
import { NANE_GERM, gameView } from '../testing/views';
import { Reveal } from './Reveal';

vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));

const reveal = (over: Partial<StoryGameReveal> = {}): StoryGameReveal => ({
  index: 1,
  correctIndex: 1,
  explanation: 'Dayik nan dipêje, û nan germ e.',
  explanationEn: 'The bread is warm.',
  evidenceParagraph: 0,
  evidenceSentence: 1,
  translations: {},
  answeredCount: 4,
  correctCount: 3,
  myChoice: 0,
  myCorrect: false,
  ...over,
});

function revealView(over: Partial<StoryGameView> = {}): StoryGameView {
  return gameView({
    status: 'reveal',
    mode: 'group',
    activeCount: 4,
    question: { index: 1, total: 5, kind: 'detail', prompt: 'Nan çawa bû?', promptEn: 'How was the bread?', options: ['Sar', 'Germ', 'Şor', 'Şirîn'], translations: {}, myChoice: 0 },
    reveal: reveal(),
    ...over,
  });
}

describe('Reveal', () => {
  beforeEach(() => {
    localStorage.clear();
    resetPrefsCache();
  });
  afterEach(cleanup);

  it('says the verdict and the right answer once, with words as well as colour', () => {
    testAuth.client = fakeClient();
    const announce = vi.fn();
    const view = renderWithProviders(<Reveal view={revealView()} story={NANE_GERM} apply={() => null} announce={announce} />);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Not quite. The answer is: Germ');
    // Options in the story's language and tags in the app's, each read in its own voice.
    expect(screen.getByText('Germ').getAttribute('lang')).toBe('ku');
    expect(screen.getByText('Right answer')).toBeTruthy();
    expect(screen.getByText('Sar').getAttribute('lang')).toBe('ku');
    expect(screen.getByText('Your answer')).toBeTruthy();
    // A new view of the same reveal (someone continued) announces nothing again.
    view.rerender(<Reveal view={revealView({ continuedCount: 2, version: 9 })} story={NANE_GERM} apply={() => null} announce={announce} />);
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it('leaves the screen reader where it is, so the right answer is heard to the end', async () => {
    testAuth.client = fakeClient();
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    renderWithProviders(<Reveal view={revealView()} story={NANE_GERM} apply={() => null} announce={() => undefined} />);
    await new Promise((r) => setTimeout(r, 250));
    expect(focus).not.toHaveBeenCalled();
    focus.mockRestore();
  });

  it('quotes the sentence of the story that answers it, and counts who got it without naming anyone', () => {
    testAuth.client = fakeClient();
    renderWithProviders(<Reveal view={revealView()} story={NANE_GERM} apply={() => null} announce={() => undefined} />);
    expect(screen.getByText('Nan germ e.')).toBeTruthy();
    expect(screen.getByText('3 of 4 got it')).toBeTruthy();
    expect(screen.getByText('You’ll see every answer again at the end.')).toBeTruthy();
  });

  it('continues with the index it was shown, then waits for the others', async () => {
    const client = fakeClient({ 'POST /story-games/g1/continue': ok(revealView({ meContinued: true, continuedCount: 1 })) });
    testAuth.client = client;
    const apply = vi.fn(() => null);
    const view = renderWithProviders(<Reveal view={revealView()} story={NANE_GERM} apply={apply} announce={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(client.calls.find((c) => c.path === '/story-games/g1/continue')?.body).toEqual({ index: 1 }));
    expect(apply).toHaveBeenCalled();
    view.rerender(<Reveal view={revealView({ meContinued: true, continuedCount: 1 })} story={NANE_GERM} apply={apply} announce={() => undefined} />);
    expect(screen.getByText('Waiting for the others · 1 of 4 ready')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });

  it('starts the verdict on the right in Soranî, and only there, while the quote keeps the story’s side', async () => {
    testAuth.client = fakeClient();
    localStorage.setItem('kurda_locale_v1', 'ckb');
    renderWithProviders(<Reveal view={revealView()} story={NANE_GERM} apply={() => null} announce={() => undefined} />);
    await act(async () => undefined);
    expect(getComputedStyle(screen.getByRole('heading').parentElement!).flexDirection).toBe('row-reverse');
    expect(getComputedStyle(screen.getByTestId('question-steps')).flexDirection).toBe('row-reverse');
    // The bar beside the quoted sentence stands where the story starts, and this story is in Kurmancî.
    expect(getComputedStyle(screen.getByText('Nan germ e.').parentElement!.parentElement!).flexDirection).toBe('row');
    cleanup();
    localStorage.setItem('kurda_locale_v1', 'en');
    renderWithProviders(<Reveal view={revealView()} story={NANE_GERM} apply={() => null} announce={() => undefined} />);
    await act(async () => undefined);
    expect(getComputedStyle(screen.getByRole('heading').parentElement!).flexDirection).toBe('row');
  });

  it('puts the bar beside a Soranî story’s quote on the right, even in English', () => {
    testAuth.client = fakeClient();
    const view = revealView({ settings: { ...revealView().settings, dialect: 'sorani' } });
    renderWithProviders(<Reveal view={view} story={{ ...NANE_GERM, dialect: 'sorani' }} apply={() => null} announce={() => undefined} />);
    expect(getComputedStyle(screen.getByText('Nan germ e.').parentElement!.parentElement!).flexDirection).toBe('row-reverse');
  });

  it('alone, goes on with Next, and the last one leads to the results', () => {
    testAuth.client = fakeClient();
    const solo = revealView({ mode: 'solo', reveal: reveal({ myChoice: 1, myCorrect: true }) });
    const view = renderWithProviders(<Reveal view={solo} story={NANE_GERM} apply={() => null} announce={() => undefined} />);
    expect(screen.getByText('Right!')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next' })).toBeTruthy();
    expect(screen.queryByText(/got it/)).toBeNull();
    const last = revealView({
      mode: 'solo',
      question: { index: 4, total: 5, kind: 'detail', prompt: 'Kî?', promptEn: null, options: ['A', 'B'], translations: {}, myChoice: 1 },
      reveal: reveal({ index: 4, myChoice: 1, myCorrect: true }),
    });
    view.rerender(<Reveal view={last} story={NANE_GERM} apply={() => null} announce={() => undefined} />);
    expect(screen.getByRole('button', { name: 'See the results' })).toBeTruthy();
  });
});
