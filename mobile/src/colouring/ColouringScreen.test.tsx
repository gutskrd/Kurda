// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { WORD_COLOURS } from '@kurda/shared';
import { FakeAudio } from '../characters/testing/audio';
import { onHaptic, resetHaptics, type HapticEvent } from '../feedback/haptics';
import { onSound, resetSounds } from '../feedback/sounds';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { ColouringScreen } from './ColouringScreen';

patchReactNativeWeb({ reduceMotion: true });

const DONE = 'POST /games/colouring/finished';
const plays = (...used: string[]) => ok({ unlimited: false, used, resetsInSec: 3600 });
/** Every colour said by a person, in both kinds of Kurdish. */
const RECORDED = ok({ clips: Object.fromEntries(WORD_COLOURS.flatMap((w) => ['kmr', 'ckb'].map((d) => [`words:colours:${d}:${w.id}`, `https://media.test/${d}-${w.id}.wav`]))) });
/** What has been played of the colours’ words, by whatever voice. */
const saidWords = (): string[] => FakeAudio.made.map((a) => a.src).filter((src) => src.includes('/audio/words/') || src.includes('media.test'));
const felt: HapticEvent[] = [];
const heard: string[] = [];

const word = (): string => screen.getByTestId('colouring-word').textContent!;
const paintOf = (kurdish: string): string => WORD_COLOURS.find((w) => w.kmr === kurdish)!.id;
const pot = (paint: string): HTMLElement => screen.getByTestId(`pot-${paint}`);
const pots = (): string[] => screen.getAllByTestId(/^pot-/).map((el) => el.getAttribute('data-testid')!.slice(4));
const asking = (): boolean => screen.queryByTestId('colouring-word') !== null;
const check = (): HTMLElement => screen.getByTestId('colouring-check');

/** Lays the page out, since jsdom measures nothing, and begins a round. */
async function begin(routes: Parameters<typeof fakeClient>[0] = {}, level = 'Easy'): Promise<ReturnType<typeof fakeClient>> {
  const client = fakeClient({ 'GET /me/daily-plays': plays(), [DONE]: ok({ finished: true }), ...routes });
  testAuth.client = client;
  renderWithProviders(<ColouringScreen onExit={() => undefined} />);
  await act(async () => {});
  fireEvent.click(screen.getByRole('radio', { name: level }));
  fireEvent.click(screen.getByTestId('colouring-start'));
  await act(async () => {});
  return client;
}

/** Pours what is asked for, or for the parts in `wrong` (counted from 0) some other colour. */
function paintAll(wrong: readonly number[] = []): number {
  let n = 0;
  for (; asking(); n++) {
    const right = paintOf(word());
    fireEvent.click(pot(wrong.includes(n) ? pots().find((p) => p !== right)! : right));
  }
  return n;
}

beforeEach(() => {
  localStorage.clear();
  felt.length = 0;
  heard.length = 0;
  FakeAudio.made = [];
  vi.stubGlobal('Audio', FakeAudio);
  onHaptic((event) => felt.push(event));
  onSound((name) => heard.push(name));
});
afterEach(() => {
  cleanup();
  resetHaptics();
  resetSounds();
  vi.unstubAllGlobals();
});

describe('Rengok', () => {
  it('asks for one colour at a time by its Kurdish name, and is checked only once all is painted', async () => {
    const client = await begin();
    expect(pots()).toHaveLength(6);
    expect(check().getAttribute('aria-disabled')).toBe('true');
    const total = paintAll();
    expect(total).toBeGreaterThanOrEqual(3);
    expect(heard).toContain('paint');
    // Nothing has said yet whether it was right.
    expect(felt).not.toContain('correct');
    expect(client.calls.some((c) => c.path === '/games/colouring/finished')).toBe(false);
    fireEvent.click(check());
    expect(await screen.findByText(`${total} of ${total} right`)).toBeTruthy();
    expect(felt).toContain('correct');
    expect(client.calls.filter((c) => c.path === '/games/colouring/finished')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('colouring-finish'));
    expect(screen.getByTestId('colouring-end')).toBeTruthy();
    fireEvent.click(screen.getByTestId('colouring-new'));
    expect(word()).toBeTruthy();
  });

  it('gives what was wrong once more, and keeps the first score', async () => {
    const client = await begin();
    const total = paintAll([1]);
    fireEvent.click(check());
    expect(await screen.findByText(`${total - 1} of ${total} right`)).toBeTruthy();
    expect(felt).toContain('wrong');
    expect(screen.queryByTestId('colouring-finish')).toBeNull();
    fireEvent.click(screen.getByTestId('colouring-again'));
    expect(paintAll()).toBe(1);
    fireEvent.click(check());
    expect(await screen.findByText('1 of 1 right')).toBeTruthy();
    fireEvent.click(screen.getByTestId('colouring-finish'));
    expect(screen.getByText(`${total - 1} of ${total} right`)).toBeTruthy();
    expect(client.calls.filter((c) => c.path === '/games/colouring/finished')).toHaveLength(1);
  });

  it('ends after the second try, right or not', async () => {
    await begin();
    paintAll([0]);
    fireEvent.click(check());
    fireEvent.click(await screen.findByTestId('colouring-again'));
    paintAll([0]);
    fireEvent.click(check());
    expect(await screen.findByTestId('colouring-finish')).toBeTruthy();
    expect(screen.queryByTestId('colouring-again')).toBeNull();
  });

  it('only says the colour at the hardest level, until its word is asked for', async () => {
    await begin({ 'GET /alphabet/audio': RECORDED }, 'Hard');
    expect(pots()).toHaveLength(11);
    expect(screen.queryByTestId('colouring-word')).toBeNull();
    fireEvent.click(screen.getByTestId('colouring-show'));
    fireEvent.click(pot(paintOf(word())));
    expect(screen.getByTestId('colouring-show')).toBeTruthy();
  });

  it('plays only people’s recordings, and writes a colour nobody has recorded, even at the hardest level', async () => {
    await begin({ 'GET /alphabet/audio': ok({ clips: {} }) }, 'Hard');
    expect(word()).toBeTruthy();
    expect(screen.queryByTestId('colouring-show')).toBeNull();
    paintAll();
    fireEvent.click(check());
    fireEvent.click(await screen.findByTestId('colouring-finish'));
    expect(saidWords()).toEqual([]);
  });

  it('says a colour in the voice that recorded it, as its part comes up', async () => {
    await begin({ 'GET /alphabet/audio': RECORDED });
    const colour = paintOf(word());
    await waitFor(() => expect(FakeAudio.of(`https://media.test/kmr-${colour}.wav`)?.paused).toBe(false));
  });

  it('says the first colour once its recording is known, however late', async () => {
    let arrive = (): void => undefined;
    await begin({ 'GET /alphabet/audio': () => new Promise((done) => { arrive = () => done(RECORDED); }) });
    const colour = paintOf(word());
    expect(saidWords()).toEqual([]);
    await act(async () => arrive());
    await waitFor(() => expect(FakeAudio.of(`https://media.test/kmr-${colour}.wav`)?.paused).toBe(false));
  });

  it('says calmly that today’s picture is painted, before a start and after the one just painted', async () => {
    testAuth.client = fakeClient({ 'GET /me/daily-plays': plays('colouring') });
    const { unmount } = renderWithProviders(<ColouringScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('round-played')).toBeTruthy();
    expect(screen.queryByTestId('colouring-start')).toBeNull();
    unmount();
    let used: string[] = [];
    await begin({ 'GET /me/daily-plays': () => plays(...used), [DONE]: () => { used = ['colouring']; return ok({ finished: true }); } });
    paintAll();
    fireEvent.click(check());
    fireEvent.click(await screen.findByTestId('colouring-finish'));
    await waitFor(() => expect(screen.getByTestId('round-played')).toBeTruthy());
    expect(screen.queryByTestId('colouring-new')).toBeNull();
  });

  it('is played on without a connection', async () => {
    const off = fail({ kind: 'network', status: 0, code: 'OFFLINE', message: 'off' });
    await begin({ 'GET /me/daily-plays': off, [DONE]: off });
    paintAll();
    fireEvent.click(check());
    fireEvent.click(await screen.findByTestId('colouring-finish'));
    await act(async () => {});
    expect(screen.getByTestId('colouring-new')).toBeTruthy();
  });
});
