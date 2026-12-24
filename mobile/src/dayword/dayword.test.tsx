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
import { MyWordsScreen, cardsOf } from './MyWordsScreen';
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
/** What this phone already holds of someone's words. */
const holds = (words: MetDayWord[], over: object = {}): Promise<void> =>
  deviceStore.set('hevalo_day_words_v1', JSON.stringify({ userId: me!.id, met: words, openedOn: null, news: { met: [], asked: [] }, ...over }));
const KURDISH = dayWordKurdish(word, 'kmr');
const MEANING = wordPictureName(word, 'en');

describe('the day’s word on Home', () => {
  it('stands there at a glance: the thing, its name and its meaning, and counts as met without a tap', async () => {
    const client = serve();
    renderWithProviders(<DayWordCard />);
    expect(await screen.findByText(KURDISH)).toBeTruthy();
    expect(screen.getByText(MEANING)).toBeTruthy();
    expect(clips.play).not.toHaveBeenCalled();
    await waitFor(() => expect(told(client)).toEqual([{ met: [{ word, on: TODAY }], asked: [] }]));
  });

  it('says the word from its speaker, and a tap on the thing says it and opens it large', async () => {
    serve();
    renderWithProviders(<DayWordCard />);
    fireEvent.click(await screen.findByTestId('day-word-say'));
    expect(clips.play).toHaveBeenCalledExactlyOnceWith(URL);
    expect(screen.queryByTestId('my-word-sheet')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `${KURDISH}, ${MEANING}` }));
    expect(clips.play).toHaveBeenCalledTimes(2);
    expect(within(await screen.findByTestId('my-word-sheet')).getByLabelText(`Soranî: ${dayWordKurdish(word, 'ckb')}`)).toBeTruthy();
  });

  it('is told to the server once a day, and stands there with no connection too', async () => {
    const client = serve();
    const first = renderWithProviders(<DayWordCard />);
    await waitFor(() => expect(told(client)).toHaveLength(1));
    first.unmount();
    resetDayWords();
    const offline = fakeClient({});
    testAuth.client = offline;
    renderWithProviders(<DayWordCard />);
    expect(await screen.findByText(KURDISH)).toBeTruthy();
    await act(async () => undefined);
    expect(offline.calls.some((c) => c.method === 'POST' && JSON.stringify(c.body).includes(`"${word}"`) && c.path === '/me/day-words')).toBe(false);
  });

  it('has no speaker where nobody has recorded the word', async () => {
    serve([], []);
    renderWithProviders(<DayWordCard />);
    fireEvent.click(await screen.findByTestId('day-word-thing'));
    expect(screen.queryByTestId('day-word-say')).toBeNull();
    expect(clips.play).not.toHaveBeenCalled();
  });

  it('asks about an earlier word first, takes one answer, and then shows today’s word in its place', async () => {
    const words = [met('cat', { metOn: '2026-12-11' }), met('bread')];
    await holds(words);
    const client = serve(words, [], { 'POST /me/day-words': ok({ words: [words[0], met('bread', { known: 1, askedOn: TODAY })] }) });
    renderWithProviders(<DayWordCard />);
    const asking = await screen.findByTestId('day-word-asking');
    expect(within(asking).getByText('nan')).toBeTruthy();
    expect(screen.queryByText(KURDISH)).toBeNull();
    const choices = dayWordChoices('bread', TODAY, words);
    expect(within(asking).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(choices.map((c) => wordPictureName(c, 'en')));
    fireEvent.click(screen.getByTestId('day-word-choice-bread'));
    expect(felt.verdict).toHaveBeenCalledExactlyOnceWith(true);
    expect(screen.getByTestId('day-word-right')).toBeTruthy();
    fireEvent.click(screen.getByTestId(`day-word-choice-${choices.find((c) => c !== 'bread')}`));
    await waitFor(() => expect(told(client)).toEqual([{ met: [], asked: [{ word: 'bread', right: true, on: TODAY }] }]));
    await act(async () => vi.advanceTimersByTimeAsync(1600));
    expect(await screen.findByText(KURDISH)).toBeTruthy();
    expect(screen.queryByTestId('day-word-asking')).toBeNull();
    await waitFor(() => expect(told(client).at(-1)).toEqual({ met: [{ word, on: TODAY }], asked: [] }));
  });

  it('never swaps today’s word for a question once it is in front of someone, as on a new phone whose words arrive late', async () => {
    const client = serve([met('bread')], [], { 'POST /me/day-words': ok({ words: [met(word, { metOn: TODAY }), met('bread')] }) });
    renderWithProviders(<DayWordCard />);
    await screen.findByText(KURDISH);
    await waitFor(() => expect(told(client)).toHaveLength(1));
    expect(await screen.findByText('2')).toBeTruthy();
    expect(screen.queryByTestId('day-word-asking')).toBeNull();
  });

  it('shows the right thing when another was tapped, without telling anyone off', async () => {
    await holds([met('bread')]);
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
    fireEvent.click(await screen.findByRole('button', { name: 'Take a photo' }));
    expect(navigation.navigate).not.toHaveBeenCalledWith('RojMake', expect.anything());
  });

  it('leaves a child the word and its sound, without the camera', async () => {
    serve();
    testAuth.user = { ...me, kind: 'child' };
    renderWithProviders(<DayWordCard />);
    await screen.findByText(KURDISH);
    expect(await screen.findByTestId('day-word-say')).toBeTruthy();
    expect(screen.queryByTestId('day-word-find')).toBeNull();
  });
});

describe('My words', () => {
  it('gives every word met a card and leaves the rest of the last row waiting', () => {
    expect(cardsOf([met('bread'), met('cat')]).map((p) => p.key)).toEqual(['bread', 'cat', 'empty-2']);
    expect(cardsOf([met('bread'), met('cat'), met('key')])).toHaveLength(3);
  });

  it('counts today’s word as met there too, and opens a word large with both Kurdishes and the day it was met', async () => {
    const client = serve([met('bread', { askedOn: '2026-12-23', known: 1 })], [{ word: 'bread', dialect: 'ckb', url: URL }]);
    renderWithProviders(<MyWordsScreen onExit={() => undefined} />);
    expect(await screen.findByTestId(`my-word-${word}`)).toBeTruthy();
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

describe('a word that has left the list', () => {
  it('is neither shown nor handed in, so the news behind it still gets through', async () => {
    const gone = 'hand' as DayWordId;
    const asked = { word: 'bread' as DayWordId, right: true, on: '2026-12-23' };
    await holds([met(gone), met('bread')], { openedOn: TODAY, news: { met: [{ word: gone, on: '2026-12-22' }], asked: [{ ...asked, word: gone }, asked] } });
    const client = serve([met('bread', { known: 1, askedOn: '2026-12-23' })]);
    renderWithProviders(<MyWordsScreen onExit={() => undefined} />);
    await waitFor(() => expect(told(client)).toEqual([{ met: [], asked: [asked] }]));
    expect(screen.queryByTestId(`my-word-${gone}`)).toBeNull();
  });
});
