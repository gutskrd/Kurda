// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { onNotice } from '../theme/notice';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import type { ApiResult } from '../api/types';
import type { SavedWord } from '../dictionary/types';
import { navigation, refocus } from '../play/testing/navigation';
import { DictionaryScreen } from './DictionaryScreen';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const word = (entryId: string, headword: string, definitionEn: string): SavedWord => ({
  entryId,
  headword,
  pos: 'noun',
  definitionEn,
  definitionKu: null,
  savedAt: '2026-10-01T10:00:00Z',
});
const SAVED = [word('e1', 'mal', 'house'), word('e2', 'av', 'water'), word('e3', 'nan', 'bread')];

// The saved words as listed, top to bottom.
const headwords = () => screen.getAllByRole('button', { name: /^Remove / }).map((b) => b.getAttribute('aria-label')?.replace('Remove ', ''));

describe('the saved words', () => {
  it('takes a word off the list once the server has let it go', async () => {
    testAuth.client = fakeClient({ 'GET /me/saved-words': ok({ words: SAVED }), 'DELETE /dictionary/entries/e2/save': ok({ saved: false }) });
    renderWithProviders(<DictionaryScreen onBack={() => undefined} />);
    await screen.findByText('av');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove av' }));
    });
    expect(headwords()).toEqual(['mal', 'nan']);
  });

  // Otherwise the word would vanish and come back on the next visit, since the server kept it.
  it('puts the word back in its place and says why when the server did not let it go', async () => {
    const offline: ApiResult<never> = { ok: false, error: { kind: 'network', message: 'Network request failed' } };
    testAuth.client = fakeClient({ 'GET /me/saved-words': ok({ words: SAVED }), 'DELETE /dictionary/entries/e2/save': offline });
    const notices: string[] = [];
    const stop = onNotice((text) => notices.push(text));
    renderWithProviders(<DictionaryScreen onBack={() => undefined} />);
    await screen.findByText('av');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove av' }));
    });
    expect(headwords()).toEqual(['mal', 'av', 'nan']);
    expect(notices).toEqual(['Can’t reach Hevalo right now. Check your connection and try again.']);
    stop();
  });
});

describe('a word’s own page', () => {
  it('opens from a saved word, a result and today’s word, and the saved words are read again on the way back', async () => {
    const client = fakeClient({
      'GET /me/saved-words': ok({ words: SAVED }),
      'GET /dictionary/word-of-day': ok({ word: { entryId: 'e9', headword: 'baran', pos: 'noun', definitionEn: 'rain', definitionKu: null } }),
      'GET /dictionary/search?q=ba': ok({ query: 'ba', fuzzy: false, results: [{ entryId: 'e7', headword: 'ba', dialect: 'kurmanji', pos: 'noun', definitionEn: 'wind', definitionKu: null, matchType: 'exact' }] }),
    });
    testAuth.client = client;
    renderWithProviders(<DictionaryScreen onBack={() => undefined} />);
    fireEvent.click(await screen.findByText('mal'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('DictionaryWord', { entryId: 'e1' });
    fireEvent.click(await screen.findByText('baran'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('DictionaryWord', { entryId: 'e9' });
    const reads = (): number => client.calls.filter((c) => c.path === '/me/saved-words').length;
    expect(reads()).toBe(1);
    act(refocus);
    await waitFor(() => expect(reads()).toBe(2));
    fireEvent.change(screen.getByLabelText('Dictionary search'), { target: { value: 'ba' } });
    fireEvent.click(await screen.findByText('wind', { exact: false }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('DictionaryWord', { entryId: 'e7' });
  });
});

describe('a search', () => {
  it('says nothing was found only once the answer for what was typed has come', async () => {
    let answer: (res: ApiResult<unknown>) => void = () => undefined;
    const client = fakeClient({
      'GET /me/saved-words': ok({ words: [] }),
      'GET /dictionary/search?q=zzz': () => new Promise<ApiResult<unknown>>((done) => (answer = done)),
    });
    testAuth.client = client;
    renderWithProviders(<DictionaryScreen onBack={() => undefined} />);
    fireEvent.change(screen.getByLabelText('Dictionary search'), { target: { value: 'zzz' } });
    // Typed, then asked: neither is an answer yet.
    expect(screen.queryByText('No results for “zzz”.')).toBeNull();
    await waitFor(() => expect(client.calls.some((c) => c.path === '/dictionary/search?q=zzz')).toBe(true));
    expect(screen.queryByText('No results for “zzz”.')).toBeNull();
    await act(async () => answer(ok({ query: 'zzz', fuzzy: false, results: [] })));
    expect(await screen.findByText('No results for “zzz”.')).toBeTruthy();
  });
});

describe('before a search', () => {
  it('is never a blank page: it points a beginner to the alphabet and shows today’s word', async () => {
    testAuth.client = fakeClient({
      'GET /me/saved-words': ok({ words: [] }),
      'GET /dictionary/word-of-day': ok({ word: { entryId: 'e9', headword: 'baran', pos: 'noun', definitionEn: 'rain', definitionKu: null } }),
    });
    renderWithProviders(<DictionaryScreen onBack={() => undefined} />);
    expect(await screen.findByText('baran')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'New to the letters? Start with the alphabet' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Alphabet');
  });
});
