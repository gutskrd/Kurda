// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
const clips = vi.hoisted(() => ({ play: vi.fn() }));
vi.mock('../alphabet/useClipPlayer', () => ({ useClipPlayer: () => ({ supported: true, play: clips.play, isPlaying: () => false, clockFor: () => null }) }));
const felt = vi.hoisted(() => ({ verdict: vi.fn() }));
vi.mock('../feedback/verdict', () => ({ feelVerdict: felt.verdict }));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { NO_LAYERS, dayWord, dayWordChoices, dayWordKurdish, wordPictureName, type DayWordId, type MetDayWord, type RojItem } from '@kurda/shared';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { deviceStore } from '../keyboard/deviceStore';
import { navigation } from '../play/testing/navigation';
import { readRoj, resetRoj } from '../roj/store';
import { DayWordCard } from './DayWordCard';
import { MyWordsScreen, wallOf } from './MyWordsScreen';
import { resetDayWordSounds } from './sound';
import { resetDayWords } from './store';

patchReactNativeWeb({ reduceMotion: true });
const TODAY = '2026-12-24';
const word = dayWord(TODAY);
const me = testAuth.user;
const met = (id: DayWordId, over: Partial<MetDayWord> = {}): MetDayWord => ({ word: id, metOn: '2026-12-10', known: 0, askedOn: null, ...over });
const URL = 'https://sound.test/today.mp3';

beforeEach(async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date(`${TODAY}T09:00:00`) });
  navigation.navigate.mockReset();
  clips.play.mockReset();
  felt.verdict.mockReset();
  resetDayWords();
  resetDayWordSounds();
  resetRoj();
  await deviceStore.remove('hevalo_day_words_v1');
  await deviceStore.remove('hevalo_day_word_sounds_v1');
});
afterEach(() => {
  cleanup();
  testAuth.user = me;
  vi.useRealTimers();
});

function serve(words: MetDayWord[] = [], sounds: unknown[] = [{ word, dialect: 'kmr', url: URL }], more: Record<string, unknown> = {}) {
  const client = fakeClient({ 'GET /me/day-words': ok({ words }), 'POST /me/day-words': ok({ words }), 'GET /dictionary/day-words': ok({ sounds }), ...more } as Parameters<typeof fakeClient>[0]);
  testAuth.client = client;
  return client;
}
const told = (client: ReturnType<typeof serve>): unknown[] => client.calls.filter((c) => c.method === 'POST' && c.path === '/me/day-words').map((c) => c.body);
const shut = (): Promise<HTMLElement> => screen.findByRole('button', { name: 'Open the window' });

describe('the day’s word on Home', () => {
  it('stands behind a shut window that says nothing of it, and opens at a tap: the word, its meaning, its sound', async () => {
    const client = serve();
    renderWithProviders(<DayWordCard />);
    await shut();
    expect(screen.queryByText(dayWordKurdish(word, 'kmr'))).toBeNull();
    await waitFor(() => expect(client.calls.some((c) => c.path === '/dictionary/day-words')).toBe(true));
    await act(async () => undefined);
    fireEvent.click(await shut());
    expect(await screen.findByText(dayWordKurdish(word, 'kmr'))).toBeTruthy();
    expect(screen.getByText(wordPictureName(word, 'en'))).toBeTruthy();
    expect(clips.play).toHaveBeenCalledWith(URL);
    await waitFor(() => expect(told(client)).toEqual([{ met: [{ word, on: TODAY }], asked: [] }]));
  });

  it('is still open when Home comes back later that day, also with no connection', async () => {
    serve();
    const first = renderWithProviders(<DayWordCard />);
    fireEvent.click(await shut());
    await screen.findByText(dayWordKurdish(word, 'kmr'));
    await act(async () => undefined);
    first.unmount();
    resetDayWords();
    testAuth.client = fakeClient({});
    renderWithProviders(<DayWordCard />);
    expect(await screen.findByText(dayWordKurdish(word, 'kmr'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open the window' })).toBeNull();
  });

  it('has no speaker where nobody has recorded the word', async () => {
    serve([], []);
    renderWithProviders(<DayWordCard />);
    fireEvent.click(await shut());
    await screen.findByText(dayWordKurdish(word, 'kmr'));
    expect(screen.queryByTestId('day-word-say')).toBeNull();
    expect(clips.play).not.toHaveBeenCalled();
  });

  it('asks about an earlier word first, takes one answer, and then shows today’s window', async () => {
    const words = [met('cat', { metOn: '2026-12-11' }), met('bread')];
    const client = serve(words, [], { 'POST /me/day-words': ok({ words: [words[0], met('bread', { known: 1, askedOn: TODAY })] }) });
    renderWithProviders(<DayWordCard />);
    const asking = await screen.findByTestId('day-word-asking');
    expect(within(asking).getByText('nan')).toBeTruthy();
    const choices = dayWordChoices('bread', TODAY, words);
    expect(within(asking).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(choices.map((c) => wordPictureName(c, 'en')));
    fireEvent.click(screen.getByTestId('day-word-choice-bread'));
    expect(felt.verdict).toHaveBeenCalledExactlyOnceWith(true);
    expect(screen.getByTestId('day-word-right')).toBeTruthy();
    fireEvent.click(screen.getByTestId(`day-word-choice-${choices.find((c) => c !== 'bread')}`));
    await waitFor(() => expect(told(client)).toEqual([{ met: [], asked: [{ word: 'bread', right: true, on: TODAY }] }]));
    await act(async () => vi.advanceTimersByTimeAsync(1600));
    await shut();
    expect(screen.queryByTestId('day-word-asking')).toBeNull();
  });

  it('shows the right window when another was tapped, without telling anyone off', async () => {
    const client = serve([met('bread')]);
    renderWithProviders(<DayWordCard />);
    await screen.findByTestId('day-word-asking');
    const wrong = dayWordChoices('bread', TODAY, [met('bread')]).find((c) => c !== 'bread')!;
    fireEvent.click(screen.getByTestId(`day-word-choice-${wrong}`));
    expect(within(screen.getByTestId('day-word-choice-bread')).getByTestId('day-word-right')).toBeTruthy();
    expect(felt.verdict).not.toHaveBeenCalled();
    await waitFor(() => expect(told(client)).toEqual([{ met: [], asked: [{ word: 'bread', right: false, on: TODAY }] }]));
  });

  it('leads to the camera with the word in hand, or to your day once it is there', async () => {
    serve();
    renderWithProviders(<DayWordCard />);
    fireEvent.click(await shut());
    fireEvent.click(await screen.findByRole('button', { name: 'Take a photo' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('RojMake', { word });
    const item: RojItem = {
      id: 'r1', kind: 'words', picture: null, face: null, ground: 'meadow', card: null, layers: { ...NO_LAYERS, word: { id: word, x: 500, y: 500 } },
      createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3_600_000).toISOString(), seen: true, reaction: null,
    };
    const friend = { user: { id: 'f1', username: 'azad', displayName: 'Azad', avatarUrl: null }, items: [{ ...item, id: 'r2' }] };
    await act(async () => void (await readRoj(fakeClient({ 'GET /roj': ok({ own: [item], friends: [friend] }) }) as never, testAuth.user!.id)));
    fireEvent.click(await screen.findByRole('button', { name: 'Found' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Roj', { userId: testAuth.user!.id, itemId: 'r1' });
    fireEvent.click(screen.getByRole('button', { name: 'Azad found it' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Roj', { userId: 'f1', itemId: 'r2' });
  });
});

describe('who may look for the word', () => {
  it('sends a guest to make an account first', async () => {
    serve();
    testAuth.user = { ...me, guest: true };
    renderWithProviders(<DayWordCard />);
    fireEvent.click(await shut());
    fireEvent.click(await screen.findByRole('button', { name: 'Take a photo' }));
    expect(navigation.navigate).not.toHaveBeenCalledWith('RojMake', expect.anything());
  });

  it('leaves a child the window and the word, without the camera', async () => {
    serve();
    testAuth.user = { ...me, kind: 'child' };
    renderWithProviders(<DayWordCard />);
    fireEvent.click(await shut());
    await screen.findByText(dayWordKurdish(word, 'kmr'));
    expect(screen.queryByTestId('day-word-find')).toBeNull();
  });
});

describe('My words', () => {
  it('puts today’s shut window first, then what was met, then shut ones to the end of the row', () => {
    const list = [met('bread'), met('cat')];
    expect(wallOf(list, word).map((p) => p.key)).toEqual([word, 'bread', 'cat', 'shut-0', 'shut-1', 'shut-2']);
    expect(wallOf([met('bread')], null).map((p) => p.key)).toEqual(['bread', 'shut-0', 'shut-1']);
  });

  it('opens today’s window there too, and a word large with both Kurdishes and the day it was met', async () => {
    const client = serve([met('bread', { askedOn: '2026-12-23', known: 1 })], [{ word: 'bread', dialect: 'ckb', url: URL }]);
    renderWithProviders(<MyWordsScreen onExit={() => undefined} />);
    await screen.findByTestId('my-word-bread');
    fireEvent.click(await shut());
    await waitFor(() => expect(told(client)).toHaveLength(1));
    fireEvent.click(await screen.findByTestId('my-word-bread'));
    const sheet = await screen.findByTestId('my-word-sheet');
    expect(within(sheet).getByLabelText('Kurmancî: nan')).toBeTruthy();
    expect(within(sheet).getByLabelText(`Soranî: ${dayWordKurdish('bread', 'ckb')}`)).toBeTruthy();
    expect(within(sheet).getByText(`${wordPictureName('bread', 'en')} · December 10`)).toBeTruthy();
    expect(within(sheet).queryByTestId('my-word-say-kmr')).toBeNull();
    fireEvent.click(within(sheet).getByTestId('my-word-say-ckb'));
    expect(clips.play).toHaveBeenCalledWith(URL);
  });
});
