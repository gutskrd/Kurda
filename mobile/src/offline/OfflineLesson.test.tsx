// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('expo-audio', () => import('../recording/testing/fakeMic'));
vi.mock('expo-file-system/legacy', () => import('../recording/testing/fakeMic'));
vi.mock('../lesson/useRecorder', () => import('../lesson/useRecorder.native'));
vi.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: vi.fn(), goBack: vi.fn(), addListener: () => () => undefined, isFocused: () => true }),
  useFocusEffect: (run: () => void | (() => void)) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useEffect } = require('react') as typeof import('react');
    useEffect(() => run(), [run]);
  },
}));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { JudgedExercise, OfflineUnit } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import type { ApiResult } from '../api/types';
import { LessonPlayerScreen } from '../lesson/LessonPlayerScreen';
import { OfflineContext, type KeptUnit, type OfflineValue } from './OfflineContext';
import type { FinishedAttempt } from './outbox';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  goOnline();
});

const noNetwork: ApiResult<never> = { ok: false, error: { kind: 'network', message: 'offline' } };
const away = { 'GET /me': noNetwork, 'GET /me/daily-goal': noNetwork, 'GET /lessons/l1/session?hearts=1&checks=1': noNetwork };

const water: JudgedExercise = {
  id: 'mc',
  type: 'multiple_choice',
  prompt: 'Water?',
  options: ['av', 'nan'],
  position: 1,
  check: { type: 'multiple_choice', correct: 0, correction: 'av' },
};
const bread: JudgedExercise = {
  id: 'mc2',
  type: 'multiple_choice',
  prompt: 'Bread?',
  options: ['av', 'nan'],
  position: 2,
  check: { type: 'multiple_choice', correct: 1, correction: 'nan' },
};

const pack = (exercises: JudgedExercise[]): OfflineUnit => ({
  downloadId: 'd1',
  unitId: 'u1',
  courseId: 'c1',
  title: 'Food',
  dialect: 'kurmanji',
  lessonLang: 'en',
  downloadedAt: '2026-11-20T10:00:00.000Z',
  bytes: 1000,
  audio: [],
  lessons: [{ lessonId: 'l1', title: 'Water and bread', grammarMd: null, exercises }],
});

const kept: KeptUnit = {
  unitId: 'u1',
  courseId: 'c1',
  downloadId: 'd1',
  title: 'Food',
  lessons: [{ lessonId: 'l1', title: 'Water and bread' }],
  bytes: 1000,
  downloadedAt: '2026-11-20T10:00:00.000Z',
  packLength: 100,
  whole: true,
};

function offline(over: Partial<OfflineValue> = {}): OfflineValue {
  return {
    supported: true,
    online: false,
    member: true,
    units: [kept],
    waiting: 0,
    stateOf: () => ({ kind: 'kept', unit: kept }),
    unitOf: (lessonId) => (lessonId === 'l1' ? kept : null),
    prepare: vi.fn(),
    download: vi.fn(),
    resume: vi.fn(),
    remove: vi.fn(),
    load: vi.fn(async () => pack([water])),
    finish: vi.fn(async () => undefined),
    ...over,
  };
}

function play(value: OfflineValue, onExit = vi.fn()) {
  renderWithProviders(
    <OfflineContext.Provider value={value}>
      <LessonPlayerScreen lessonId="l1" courseId="c1" onExit={onExit} />
    </OfflineContext.Provider>,
  );
  return value;
}

async function choose(option: string): Promise<void> {
  fireEvent.click(await screen.findByRole('radio', { name: option }));
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
}

describe('a downloaded lesson with no connection', () => {
  it('plays from the phone, grades each answer here, and keeps the finished lesson to send', async () => {
    const client = fakeClient(away);
    testAuth.client = client;
    const value = play(offline());
    expect(await screen.findByText('Water?')).toBeTruthy();
    await choose('av');

    expect(await screen.findByText('Lesson done')).toBeTruthy();
    expect(screen.getByText('1 of 1 right')).toBeTruthy();
    expect(screen.getByText('Saved on this phone. Your XP, streak and the rest are added once you’re back online.')).toBeTruthy();
    expect(value.finish).toHaveBeenCalledTimes(1);
    const sent = vi.mocked(value.finish).mock.calls[0]![0] as FinishedAttempt;
    expect(sent).toMatchObject({ downloadId: 'd1', lessonId: 'l1', answers: [{ exerciseId: 'mc', answer: { choice: 0 } }] });
    // Nothing is asked of the server: the lesson never waits on a connection it does not have.
    expect(client.calls.some((c) => c.path.startsWith('/lessons/') || c.path.startsWith('/sessions/'))).toBe(false);
  });

  it('says a wrong answer is wrong, as the lesson online would', async () => {
    testAuth.client = fakeClient(away);
    const value = play(offline());
    fireEvent.click(await screen.findByRole('radio', { name: 'nan' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText('Not quite')).toBeTruthy();
    expect(screen.queryByText('Correct')).toBeNull();
    expect(value.finish).not.toHaveBeenCalled();
  });

  it('picks up where it was left, under the same attempt, so it is counted once', async () => {
    testAuth.client = fakeClient(away);
    const first = play(offline({ load: vi.fn(async () => pack([water, bread])) }));
    await choose('av');
    expect(await screen.findByText('Bread?')).toBeTruthy();
    cleanup();

    const again = play(offline({ load: vi.fn(async () => pack([water, bread])) }));
    expect(await screen.findByText('Bread?')).toBeTruthy();
    expect(screen.queryByText('Water?')).toBeNull();
    await choose('nan');
    expect(await screen.findByText('2 of 2 right')).toBeTruthy();
    const sent = vi.mocked(again.finish).mock.calls[0]![0] as FinishedAttempt;
    expect(sent.answers.map((a) => a.exerciseId)).toEqual(['mc', 'mc2']);
    expect(first.finish).not.toHaveBeenCalled();
  });

  it('says so when the download on the phone is damaged', async () => {
    testAuth.client = fakeClient(away);
    play(offline({ load: vi.fn(async () => null) }));
    expect(await screen.findByText('This download is damaged. Download the chapter again once you’re online.')).toBeTruthy();
  });

  it('turns to the phone’s copy when the server cannot be reached though the phone thought it was online', async () => {
    const client = fakeClient(away);
    testAuth.client = client;
    play(offline({ online: true }));
    expect(await screen.findByText('Water?')).toBeTruthy();
    expect(client.calls.some((c) => c.path === '/lessons/l1/session?hearts=1&checks=1')).toBe(true);
  });
});

describe('hearts in a downloaded lesson', () => {
  const four = ['a', 'b', 'c', 'd'].map(
    (id, i): JudgedExercise => ({
      id,
      type: 'multiple_choice',
      prompt: `Water ${id}?`,
      options: ['av', 'nan'],
      position: i + 1,
      check: { type: 'multiple_choice', correct: 0, correction: 'av' },
    }),
  );
  const saved = (): { attemptId: string; answers: unknown[] } => JSON.parse(localStorage.getItem('hevalo:offline:play:d1:l1') ?? 'null');

  it('counts them on this phone, and sends the finished lesson as played with them', async () => {
    testAuth.client = fakeClient(away);
    const value = play(offline());
    expect(await screen.findByRole('button', { name: '3 of 3 hearts left' })).toBeTruthy();
    await choose('av');
    expect(await screen.findByText('Lesson done')).toBeTruthy();
    expect(vi.mocked(value.finish).mock.calls[0]![0]).toMatchObject({ hearts: true });
  });

  it('out of them, says a potion needs a connection, and tries again as a new attempt with the old answers let go', async () => {
    const client = fakeClient(away);
    testAuth.client = client;
    const value = play(offline({ load: vi.fn(async () => pack(four)) }));
    // Each first answer wrong: the third costs the last heart, and the lesson waits on the sheet.
    for (const shown of ['Water a?', 'Water b?', 'Water c?']) {
      expect(await screen.findByText(shown)).toBeTruthy();
      await choose('nan');
    }
    expect(await screen.findByText('Out of hearts')).toBeTruthy();
    expect(screen.getAllByText('Potions need a connection.').length).toBeGreaterThan(0);
    const potion = screen.getByTestId('out-potion');
    expect(potion.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(potion);
    const before = saved();
    expect(before.answers).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Water a?')).toBeTruthy();
    expect(await screen.findByRole('button', { name: '3 of 3 hearts left' })).toBeTruthy();
    await waitFor(() => expect(saved().attemptId).not.toBe(before.attemptId));
    for (const shown of ['Water a?', 'Water b?', 'Water c?', 'Water d?']) {
      expect(await screen.findByText(shown)).toBeTruthy();
      await choose('av');
    }
    expect(await screen.findByText('4 of 4 right')).toBeTruthy();
    const sent = vi.mocked(value.finish).mock.calls[0]![0] as FinishedAttempt;
    expect(sent.attemptId).not.toBe(before.attemptId);
    expect(sent).toMatchObject({ hearts: true });
    expect(sent.answers.map((x) => x.answer)).toEqual([{ choice: 0 }, { choice: 0 }, { choice: 0 }, { choice: 0 }]);
    expect(value.finish).toHaveBeenCalledTimes(1);
    expect(client.calls.some((c) => c.path.includes('/potion') || c.path.includes('/restart') || c.path === '/me/potions')).toBe(false);
  });

  it('leaves them out of a download made in a learner’s first week, so any number of mistakes still finishes', async () => {
    testAuth.client = fakeClient(away);
    const value = play(offline({ load: vi.fn(async () => ({ ...pack(four), hearts: false })) }));
    for (const shown of ['Water a?', 'Water b?', 'Water c?', 'Water d?']) {
      expect(await screen.findByText(shown)).toBeTruthy();
      await choose('nan');
    }
    // The missed ones come round again, and right second tries finish the lesson.
    for (let i = 0; i < 8; i += 1) {
      const next = await screen.findByText(/^(Lesson done|One more try)/);
      if (next.textContent === 'Lesson done') break;
      await choose('av');
    }
    expect(await screen.findByText('Lesson done')).toBeTruthy();
    expect(screen.queryByText('Out of hearts')).toBeNull();
    expect(screen.queryByRole('button', { name: /hearts left/ })).toBeNull();
    const sent = vi.mocked(value.finish).mock.calls[0]![0] as FinishedAttempt;
    expect(sent.hearts).toBeUndefined();
    expect(sent.answers).toHaveLength(4);
  });
});

describe('a lesson that is not downloaded, with no connection', () => {
  it('says it needs a connection rather than that something failed', async () => {
    goOffline();
    testAuth.client = fakeClient(away);
    play(offline({ unitOf: () => null }));
    expect(await screen.findByText('You’re offline')).toBeTruthy();
    expect(screen.getByText('This lesson needs a connection. Try again once you’re online.')).toBeTruthy();
  });
});

describe('a downloaded lesson while online', () => {
  it('is played from the server, which counts it at once', async () => {
    testAuth.client = fakeClient({
      'GET /me': ok({ user: { skipSpeaking: false } }),
      'GET /me/daily-goal': ok({ completed: false }),
      'GET /courses/c1/map': noNetwork,
      'GET /lessons/l1/session?hearts=1&checks=1': ok({
        sessionId: 's1',
        lessonId: 'l1',
        expiresAt: '2999-01-01T00:00:00Z',
        completed: false,
        answered: {},
        exercises: [{ id: 'mc', type: 'multiple_choice', prompt: 'Water?', options: ['av', 'nan'], position: 1 }],
      }),
    });
    const value = play(offline({ online: true }));
    expect(await screen.findByText('Water?')).toBeTruthy();
    await waitFor(() => expect(value.load).not.toHaveBeenCalled());
  });
});
