// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// screen readers are told which is chosen and which language each is in, as on the web
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('expo-audio', () => import('../recording/testing/fakeMic'));
vi.mock('expo-file-system/legacy', () => import('../recording/testing/fakeMic'));
vi.mock('./useRecorder', () => import('./useRecorder.native'));
vi.mock('../navigation/hardwareBack', () => import('../navigation/testing/hardwareBack'));
vi.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: vi.fn(), goBack: vi.fn(), addListener: () => () => undefined, isFocused: () => true }),
  useFocusEffect: (run: () => void | (() => void)) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useEffect } = require('react') as typeof import('react');
    useEffect(() => run(), [run]);
  },
}));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { FakeAudio } from '../characters/testing/audio';
import { resetHardwareBack } from '../navigation/testing/hardwareBack';
import { LessonPlayerScreen, SessionPlayer } from './LessonPlayerScreen';
import { LessonLanguageList, asksForLessonLang } from './LessonLanguage';
import { LESSON_LANGS } from '@kurda/shared';
import type { Exercise, SessionView } from './types';

// Lessons in the learner's own language on the phone: the question before a first lesson, the Settings choice, and
// meanings set in their own direction.

const user = { ...testAuth.user };
beforeEach(() => {
  patchReactNativeWeb({ reduceMotion: true });
  FakeAudio.made = [];
  vi.stubGlobal('Audio', FakeAudio);
  testAuth.user = { ...user };
  testAuth.refreshUser = vi.fn(async () => undefined);
});
afterEach(() => {
  cleanup();
  resetHardwareBack();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const view: SessionView = { sessionId: 's1', lessonId: 'l1', expiresAt: '2999-01-01T00:00:00Z', completed: false, answered: {}, exercises: [], dialect: 'kurmanji' };
const standing = { 'GET /me': ok({ user: { skipSpeaking: false } }), 'GET /me/daily-goal': ok({ completed: false }) };
const direction = (el: Element): string => getComputedStyle(el).direction;

describe('the question before a first lesson', () => {
  it('is asked only when the server says the account has no lesson language', () => {
    expect(asksForLessonLang({ lessonLang: null })).toBe(true);
    expect(asksForLessonLang({ lessonLang: 'ckb' })).toBe(false);
    expect(asksForLessonLang({})).toBe(false);
    expect(asksForLessonLang(null)).toBe(false);
  });

  it('lists the lesson languages in their own names, starts on the phone’s language, and saves the one chosen before the lesson loads', async () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ locale: 'de-AT' } as Intl.ResolvedDateTimeFormatOptions);
    testAuth.user = { ...user, lessonLang: null };
    const client = fakeClient({ 'PATCH /me': ok({ user: {} }) });
    testAuth.client = client;
    renderWithProviders(<LessonPlayerScreen lessonId="l1" onExit={() => undefined} />);
    expect(await screen.findByTestId('lesson-lang-sheet')).toBeTruthy();
    const names = ['English', 'Deutsch', 'Nederlands', 'Français', 'Español', 'Türkçe', 'العربية', 'فارسی', 'کوردی (سۆرانی)'];
    for (const name of names) expect(screen.getByRole('radio', { name })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Deutsch' }).getAttribute('aria-checked')).toBe('true');
    expect(direction(screen.getByText('العربية'))).toBe('rtl');
    expect(direction(screen.getByText('فارسی'))).toBe('rtl');
    expect(screen.getByRole('radio', { name: 'العربية' }).getAttribute('lang')).toBe('ar');
    // the lesson waits for the answer
    expect(client.calls.some((c) => c.path.startsWith('/lessons/'))).toBe(false);

    fireEvent.click(screen.getByTestId('lesson-lang-ar'));
    expect(screen.getByRole('radio', { name: 'العربية' }).getAttribute('aria-checked')).toBe('true');
    await act(async () => {
      fireEvent.click(screen.getByTestId('lesson-lang-start'));
    });
    expect(client.calls.filter((c) => c.method === 'PATCH')).toEqual([{ method: 'PATCH', path: '/me', body: { lessonLocale: 'ar' } }]);
    expect(testAuth.refreshUser).toHaveBeenCalled();
  });

  it('opens the lesson at once for an account that has one', async () => {
    testAuth.user = { ...user, lessonLang: 'tr' };
    const client = fakeClient({ 'GET /lessons/l1/session?hearts=1&checks=1': ok(view) });
    testAuth.client = client;
    renderWithProviders(<LessonPlayerScreen lessonId="l1" onExit={() => undefined} />);
    await act(async () => undefined);
    expect(screen.queryByTestId('lesson-lang-sheet')).toBeNull();
    expect(client.calls.some((c) => c.path === '/lessons/l1/session?hearts=1&checks=1')).toBe(true);
  });
});

describe('the choice in Settings', () => {
  it('offers every lesson language and saves the one chosen to the account', async () => {
    testAuth.user = { ...user, lessonLang: 'en' };
    const client = fakeClient({ 'PATCH /me': ok({ user: {} }) });
    testAuth.client = client;
    renderWithProviders(<LessonLanguageList />);
    expect(screen.getAllByRole('radio')).toHaveLength(LESSON_LANGS.length);
    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: 'Türkçe' }));
    });
    expect(client.calls).toEqual([{ method: 'PATCH', path: '/me', body: { lessonLocale: 'tr' } }]);
    expect(screen.getByText('Your lessons are now explained in Türkçe.')).toBeTruthy();
  });
});

describe('meanings in the learner’s language', () => {
  const paths = { answers: () => '/sessions/s1/answers', retry: () => '/sessions/s1/retry', complete: () => '/sessions/s1/complete' };
  const play = (exercises: Exercise[], routes: Parameters<typeof fakeClient>[0] = {}) => {
    testAuth.client = fakeClient({ ...standing, ...routes });
    return renderWithProviders(<SessionPlayer view={{ ...view, exercises }} paths={paths} onExit={() => undefined} />);
  };

  it('types a to-English answer in Arabic right to left, and compares it in Arabic once graded', async () => {
    play([{ id: 't1', type: 'translate', ask: 'to-english', prompt: 'Ez sêvê dixwim.', meaningLang: 'ar' }], {
      'POST /sessions/s1/answers': ok({ verdict: 'wrong', accepted: false, correction: 'أنا آكل التفاحة.', duplicate: false }),
    });
    const field = await screen.findByPlaceholderText('Type your translation…');
    expect(direction(field)).toBe('rtl');
    fireEvent.change(field, { target: { value: 'أنا آكل الخبز' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    });
    const [yours, right] = await screen.findAllByTestId('lesson-compared');
    expect(direction(yours!)).toBe('rtl');
    expect(direction(right!)).toBe('rtl');
    expect(right!.textContent).toBe('أنا آكل التفاحة.');
    expect(right!.getAttribute('lang')).toBe('ar');
  });

  it('sets a German meaning question’s options as German, left to right', async () => {
    play([{ id: 'm1', type: 'multiple_choice', ask: 'meaning', prompt: 'Silav!', meaningLang: 'de', options: ['Hallo!', 'Tschüss!'] }]);
    expect(direction(await screen.findByText('Hallo!'))).toBe('ltr');
  });

  it('shows a conversation’s translation in Soranî right to left', async () => {
    play([
      {
        id: 'c1',
        type: 'conversation',
        meaningLang: 'ckb',
        speakers: [{ name: 'Hamo', character: 'hamo' }, { name: 'Xezo', character: 'xezo' }],
        lines: [{ speaker: 0, text: 'Silav!', en: 'سڵاو!' }, { speaker: 1, text: 'Spas!', en: 'سوپاس!' }],
        prompt: 'Hamo çi dibêje?',
        options: ['Silav', 'Spas'],
      },
    ]);
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Show translation' }));
    });
    expect(direction(screen.getByText('سڵاو!'))).toBe('rtl');
  });
});
