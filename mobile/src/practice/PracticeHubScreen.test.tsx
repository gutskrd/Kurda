// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
/** Whether the phone is set to large letters. */
const reader = vi.hoisted(() => ({ large: false }));
vi.mock('../a11y/useFontScale', async (whole) => ({ ...(await whole<typeof import('../a11y/useFontScale')>()), useLargeText: () => reader.large }));
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('expo-audio', () => import('../recording/testing/fakeMic'));
vi.mock('expo-file-system/legacy', () => import('../recording/testing/fakeMic'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { Linking } from 'react-native';
import type { PracticeHub } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { DENIED, mic } from '../recording/testing/fakeMic';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { PracticeHubScreen } from './PracticeHubScreen';

const nothing: PracticeHub = { due: 0, available: 0, mistakes: 0, listen: false, speak: false, words: false, skipSpeaking: false, units: [] };
const learned: PracticeHub = {
  due: 8,
  available: 30,
  mistakes: 3,
  listen: true,
  speak: true,
  words: true,
  skipSpeaking: false,
  units: [
    { unitId: 'u2', title: 'Food', number: 2, tone: 'saffron' },
    { unitId: 'u1', title: 'Greetings', number: 1, tone: 'meadow' },
  ],
};

let felt: HapticEvent[] = [];
let stopFeeling: () => void = () => undefined;
let openSettings = vi.fn(async () => undefined);

beforeEach(() => {
  patchReactNativeWeb({ reduceMotion: true });
  mic.reset();
  vi.clearAllMocks();
  openSettings = vi.fn(async () => undefined);
  Linking.openSettings = openSettings;
  resetHaptics();
  felt = [];
  stopFeeling = onHaptic((e) => felt.push(e));
});
afterEach(() => {
  stopFeeling();
  reader.large = false;
  cleanup();
});

/** What GET /games/availability says of the lessons' two exercises, and of a game, in Kurmancî. */
const availability = (sentence: boolean, hear: boolean) =>
  ok({
    dialect: 'kmr',
    games: [
      { id: 'build-sentence', available: sentence, difficulties: sentence ? ['beginner'] : [] },
      { id: 'hear-it', available: hear, difficulties: hear ? ['beginner'] : [] },
      { id: 'memory-thief', available: true, difficulties: ['beginner'] },
    ],
  });

function open(hub: PracticeHub, games?: ReturnType<typeof availability>) {
  testAuth.client = fakeClient({ 'GET /practice/hub': ok(hub), ...(games ? { 'GET /games/availability?dialect=kmr': games } : {}) });
  renderWithProviders(<PracticeHubScreen onExit={() => undefined} />);
}

const row = (name: RegExp) => screen.getByRole('button', { name });

describe('the practice hub', () => {
  it('puts the words due at the top, with how many, and starts a review from there', async () => {
    open(learned);
    const hero = await screen.findByTestId('practice-hero');
    expect(within(hero).getByText('8 words due')).toBeTruthy();
    // The button says what a session pays: half of a fresh lesson, in the server's own numbers.
    expect(within(hero).getByText('+5–10 XP')).toBeTruthy();
    fireEvent.click(within(hero).getByRole('button', { name: 'Start, 8 words due, +5–10 XP' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Practice', { mode: 'review' });
  });

  it('gives the words the whole card in large letters, where Hamo stands beside them otherwise', async () => {
    open(learned);
    expect(await screen.findByTestId('practice-hamo')).toBeTruthy();
    cleanup();
    reader.large = true;
    open(learned);
    await screen.findByText('8 words due');
    expect(screen.queryByTestId('practice-hamo')).toBeNull();
  });

  it('offers the unit finished last when nothing is due', async () => {
    open({ ...learned, due: 0 });
    const hero = await screen.findByTestId('practice-hero');
    expect(within(hero).getByText('Chapter 2 review')).toBeTruthy();
    fireEvent.click(within(hero).getByRole('button', { name: 'Start, Food, +5–10 XP' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Practice', { mode: 'unit', unitId: 'u2' });
  });

  it('starts each kind of practice from its row, with a tick', async () => {
    open(learned);
    fireEvent.click(await screen.findByRole('button', { name: 'Mistakes, 3 to put right' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Practice', { mode: 'mistakes' });
    expect(felt).toContain('select');
    fireEvent.click(row(/^Words, /));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Practice', { mode: 'words' });
    fireEvent.click(row(/^Listen, /));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Practice', { mode: 'listen' });
    fireEvent.click(row(/^Speak, /));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Practice', { mode: 'speak' });
  });

  it('picks a unit to review from a sheet of the units finished', async () => {
    open(learned);
    fireEvent.click(await screen.findByRole('button', { name: 'Review a chapter, 2 chapters finished' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Chapter 1, Greetings' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Practice', { mode: 'unit', unitId: 'u1' });
  });

  it('shows every kind with nothing in it, dimmed, saying why', async () => {
    open(nothing);
    const hero = await screen.findByTestId('practice-hero');
    expect(within(hero).getByText('Practice starts with a lesson')).toBeTruthy();
    for (const name of [
      'Mistakes, No mistakes to put right',
      'Words, Finish a lesson to practise its words',
      'Listen, Finish a lesson with listening first',
      'Speak, Finish a lesson with speaking first',
      'Review a chapter, Finish a chapter to review it here',
    ]) {
      const button = screen.getByRole('button', { name });
      expect(button.getAttribute('aria-disabled')).toBe('true');
      fireEvent.click(button);
    }
    expect(navigation.navigate).not.toHaveBeenCalled();
    // The way to the lessons pays nothing of its own, so it promises nothing.
    expect(within(hero).queryByText('+5–10 XP')).toBeNull();
    fireEvent.click(within(hero).getByRole('button', { name: 'Go to lessons' }));
    expect(navigation.popTo).toHaveBeenCalledWith('Tabs', { screen: 'Learn', params: { view: 'lessons' } });
  });

  /*
   * Build a Sentence and Hear It, Find It are listed beside their nearest kind while available in the learner's
   * Kurdish, and open their own screens.
   */
  it('lists the two exercises that have a screen of their own, and opens each from its row', async () => {
    open(learned, availability(true, true));
    const sentence = await screen.findByRole('button', { name: 'Build a Sentence, Put the words in order' });
    const hear = screen.getByRole('button', { name: 'Hear It, Find It, Find what you heard' });
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? '');
    const at = (start: string) => names.findIndex((n) => n.startsWith(start));
    expect(at('Words, ')).toBeLessThan(at('Build a Sentence, '));
    expect(at('Build a Sentence, ')).toBeLessThan(at('Listen, '));
    expect(at('Listen, ')).toBeLessThan(at('Hear It, Find It, '));
    expect(at('Hear It, Find It, ')).toBeLessThan(at('Speak, '));
    fireEvent.click(sentence);
    expect(navigation.navigate).toHaveBeenLastCalledWith('BuildSentence');
    expect(felt).toContain('select');
    fireEvent.click(hear);
    expect(navigation.navigate).toHaveBeenLastCalledWith('HearIt');
    // A game is never listed among the practice.
    expect(screen.queryByText('Dizê Bîrê')).toBeNull();
  });

  it('leaves out an exercise that cannot be done yet, and both when the answer cannot be had', async () => {
    open(learned, availability(false, true));
    expect(await screen.findByRole('button', { name: /^Hear It, Find It, / })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Build a Sentence/ })).toBeNull();
    cleanup();
    // No answer about the exercises: the hub stands as it always did, with its five kinds.
    open(learned);
    expect(await screen.findByRole('button', { name: 'Mistakes, 3 to put right' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Hear It, Find It/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Build a Sentence/ })).toBeNull();
  });

  it('keeps speaking off when the learner turned it off', async () => {
    open({ ...learned, skipSpeaking: true });
    const speak = await screen.findByRole('button', { name: 'Speak, Speaking is turned off for your lessons' });
    expect(speak.getAttribute('aria-disabled')).toBe('true');
  });

  it('sends speaking to Settings when the microphone was refused for good', async () => {
    mic.answer = DENIED;
    open(learned);
    fireEvent.click(await screen.findByRole('button', { name: 'Speak, The microphone is off for Hevalo: turn it on in Settings' }));
    expect(openSettings).toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('opens before the phone has said whether the microphone may be used', async () => {
    mic.later = new Promise(() => undefined);
    open(learned);
    expect(await screen.findByRole('button', { name: /^Speak/ })).toBeTruthy();
  });

  it('shows no placeholder for an answer that comes quickly', async () => {
    // The wait of the test before ends a moment after its last block has gone, by the real clock.
    await new Promise((done) => setTimeout(done));
    vi.useFakeTimers();
    try {
      testAuth.client = fakeClient({ 'GET /practice/hub': () => new Promise(() => undefined) });
      renderWithProviders(<PracticeHubScreen onExit={() => undefined} />);
      expect(screen.getByLabelText('Loading…')).toBeTruthy();
      // Each placeholder block waits before it shows (theme/Skeleton), so a quick answer never flashes grey.
      const blocks = screen.getAllByTestId('skeleton');
      expect(blocks.every((b) => b.style.opacity === '0')).toBe(true);
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(blocks.every((b) => b.style.opacity === '1')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
