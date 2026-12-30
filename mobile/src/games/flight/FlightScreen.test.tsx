// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../../reports/testing/netinfo'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../../play/testing/navigation'));
const felt: string[] = [];
const undrawn: string[] = [];
vi.mock('../../errors/crashReporting', () => ({ reportUndrawnFlight: (why: string) => undrawn.push(why) }));
vi.mock('../../feedback/haptics', async (actual) => ({ ...(await actual<object>()), haptic: (event: string) => felt.push(event) }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { FlightConfig, FlightQuestionView, SoloSessionView } from '@kurda/shared';
import { mayLoad, pageEnds, pageFails, pageHeard, pageSays, pageShown, pageSource } from '../../auth/challenge/testing/webview';
import { fakeClient, ok, testAuth } from '../../reports/testing/auth';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { resetCourseDialect } from '../../learn/courseDialect';
import { setSounds } from '../../feedback/soundPref';
import { FlightScreen } from './FlightScreen';
import { FLIGHT_KEPT } from './host';

patchReactNativeWeb({ reduceMotion: true });

const ID = '00000000-0000-4000-8000-0000000000aa';

const items: FlightQuestionView[] = [{ ask: 'word', golden: false, answer: 0, meanings: { en: 'sun' }, options: ['roj', 'av', 'dar', 'ba'] }];

const session: SoloSessionView<FlightQuestionView> = {
  id: ID,
  game: 'cloud-flight',
  dialect: 'kmr',
  difficulty: 'beginner',
  items,
  states: items.map((_, i) => ({ index: i, attempts: 0, correct: false, firstTry: false, done: false })),
  maxAttempts: 2,
  finished: false,
  expiresAt: '2026-12-17T10:00:00.000Z',
};

function routes() {
  return fakeClient({
    'GET /games/availability?dialect=kmr': ok({
      dialect: 'kmr',
      games: [{ id: 'cloud-flight', available: true, difficulties: ['beginner'], levels: {}, levelled: true, minimum: 1 }],
    }),
    'GET /letters/bird': ok({ bird: 4 }),
    'POST /games/solo/sessions': ok(session),
    [`POST /games/solo/sessions/${ID}/finish`]: ok({ learningCounted: true, streak: 3, firstTry: 1, needed: 1 }),
  });
}

/** The page has said it is ready and been given its config. */
async function flying(): Promise<FlightConfig> {
  await waitFor(() => expect(pageShown()).not.toBeNull());
  act(() => pageSays({ type: 'ready' }));
  await waitFor(() => expect(pageHeard().some((m) => (m as { type: string }).type === 'config')).toBe(true));
  return (pageHeard().find((m) => (m as { type: string }).type === 'config') as { config: FlightConfig }).config;
}

/** The newest reply the page was sent, once there is one for `id`. */
async function replyTo(id: number): Promise<unknown> {
  await waitFor(() => expect(pageHeard().some((m) => (m as { id?: number }).id === id)).toBe(true));
  return (pageHeard().find((m) => (m as { id?: number }).id === id) as { reply: unknown }).reply;
}

beforeEach(() => {
  localStorage.clear();
  resetCourseDialect();
  felt.length = 0;
});
afterEach(cleanup);

describe('FlightScreen', () => {
  it('opens the page it carries, in the screen’s scheme, and gives it the words, the learner’s bird and what the phone kept', async () => {
    localStorage.setItem(FLIGHT_KEPT, JSON.stringify({ best: { streak: 6, stars: 2, score: 900 }, muted: true }));
    testAuth.client = routes();
    renderWithProviders(<FlightScreen onExit={() => undefined} />);
    expect(screen.getByRole('progressbar')).toBeTruthy();
    const config = await flying();
    expect(pageSource()).toEqual({ html: expect.stringMatching(/^<html data-theme="(dark|light)" lang="en">/), baseUrl: 'https://hevalo.app/flight' });
    expect(config.texts.title).toBe('Kevok');
    expect(config.bird).toBe(4);
    expect(config.difficulties).toEqual(['beginner']);
    expect(config.saved.best).toEqual({ streak: 6, stars: 2, score: 900 });
    expect(config.saved.muted).toBe(true);
    expect(config.dialectName).toBe('Kurmancî');
    await waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull());
  });

  it('plays a round on the server for the page, and keeps its bests, haptics and way out on the phone', async () => {
    const client = routes();
    testAuth.client = client;
    const onExit = vi.fn();
    renderWithProviders(<FlightScreen onExit={onExit} />);
    await flying();

    act(() => pageSays({ type: 'start', id: 1, difficulty: 'beginner' }));
    expect(await replyTo(1)).toEqual({
      ok: true,
      data: { questions: [{ prompt: 'sun', promptKurdish: false, options: ['roj', 'av', 'dar', 'ba'], optionsKurdish: true, golden: false, ask: 'word' }] },
    });
    expect(client.calls.find((c) => c.path === '/games/solo/sessions')?.body).toEqual({ game: 'cloud-flight', dialect: 'kmr', difficulty: 'beginner', locale: 'en' });

    act(() => pageSays({ type: 'answer', id: 2, index: 0, choice: 0 }));
    expect(await replyTo(2)).toEqual({ ok: true, data: { correct: true, firstTry: true, done: true, answer: 0 } });
    act(() => pageSays({ type: 'finish', id: 3 }));
    expect(await replyTo(3)).toEqual({ ok: true, data: { counted: true, streak: 3, firstTry: 1, needed: 1 } });
    // a round is two requests: dealt, and sent back whole
    expect(client.calls.filter((c) => c.path.startsWith('/games/solo/')).map((c) => c.body)).toEqual([
      { game: 'cloud-flight', dialect: 'kmr', difficulty: 'beginner', locale: 'en' },
      { tries: [{ index: 0, answer: { choice: 0 } }] },
    ]);

    act(() => pageSays({ type: 'haptic', kind: 'golden' }));
    expect(felt).toEqual(['celebrate']);
    act(() => pageSays({ type: 'undrawn', why: 'too slow: 210 ms a picture' }));
    expect(undrawn).toEqual(['too slow: 210 ms a picture']);
    act(() => pageSays({ type: 'save', saved: { best: { streak: 9, stars: 3, score: 1200 }, goals: { day: 20261217, done: ['loop'] }, muted: false } }));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(FLIGHT_KEPT) ?? 'null')?.best.streak).toBe(9));
    act(() => pageSays({ type: 'exit' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('opens silent while Settings has sounds off, without keeping that as the page’s own choice', async () => {
    setSounds(false);
    testAuth.client = routes();
    renderWithProviders(<FlightScreen onExit={() => undefined} />);
    const { saved } = await flying();
    expect(saved.muted).toBe(true);
    act(() => pageSays({ type: 'save', saved: { ...saved, best: { streak: 2, stars: 1, score: 100 } } }));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(FLIGHT_KEPT) ?? 'null')).toMatchObject({ best: { streak: 2 }, muted: false }));
    setSounds(true);
  });

  it('listens only to its own page, and only to messages in shape', async () => {
    const client = routes();
    testAuth.client = client;
    const onExit = vi.fn();
    renderWithProviders(<FlightScreen onExit={onExit} />);
    await flying();
    act(() => pageSays({ type: 'exit' }, 'https://elsewhere.example/flight'));
    act(() => pageSays({ type: 'start', id: 0, difficulty: 'beginner' }));
    act(() => pageSays({ type: 'answer', id: 1, index: 0, choice: 'all' }));
    await new Promise((r) => setTimeout(r, 20));
    expect(onExit).not.toHaveBeenCalled();
    expect(client.calls.some((c) => c.method === 'POST')).toBe(false);
    expect(mayLoad('https://hevalo.app/flight')).toBe(true);
    expect(mayLoad('https://hevalo.app/app/games/flight')).toBe(false);
    expect(mayLoad('https://elsewhere.example/')).toBe(false);
  });

  it('hears its page on Android, which names the sender by its site alone', async () => {
    testAuth.client = routes();
    renderWithProviders(<FlightScreen onExit={() => undefined} />);
    await waitFor(() => expect(pageShown()).not.toBeNull());
    expect(screen.queryByTestId('flight-waiting')).not.toBeNull();
    act(() => pageSays({ type: 'ready' }, 'https://hevalo.app'));
    await waitFor(() => expect(screen.queryByTestId('flight-waiting')).toBeNull());
  });

  it('offers another try and a way back when the page cannot load', async () => {
    testAuth.client = routes();
    const onExit = vi.fn();
    renderWithProviders(<FlightScreen onExit={onExit} />);
    await waitFor(() => expect(pageShown()).not.toBeNull());
    act(() => pageFails());
    const retry = await screen.findByRole('button', { name: 'Try again' });
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onExit).toHaveBeenCalledTimes(1);
    fireEvent.click(retry);
    await flying();
  });

  it.each(['android', 'ios'] as const)('offers another try when the phone ends the page in the middle of a flight (%s)', async (on) => {
    testAuth.client = routes();
    renderWithProviders(<FlightScreen onExit={() => undefined} />);
    await flying();
    act(() => pageEnds(on));
    expect(undrawn.at(-1)).toBe('the page was ended');
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByTestId('flight-waiting')).toBeTruthy());
    act(() => pageSays({ type: 'ready' }));
    await waitFor(() => expect(screen.queryByTestId('flight-waiting')).toBeNull());
  });
});
