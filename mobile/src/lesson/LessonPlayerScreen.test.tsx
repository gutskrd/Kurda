// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
// The lesson's end may offer reminders (push/ReminderOffer.tsx).
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('expo-audio', () => import('../recording/testing/fakeMic'));
vi.mock('expo-file-system/legacy', () => import('../recording/testing/fakeMic'));
// The phone's recorder, as Metro picks it on iOS and Android.
vi.mock('./useRecorder', () => import('./useRecorder.native'));
// Android's back, pressed by the test (navigation/testing/hardwareBack).
vi.mock('../navigation/hardwareBack', () => import('../navigation/testing/hardwareBack'));
// What the lesson asks of the app's one celebration: a badge waits while the questions are up.
const celebration = vi.hoisted(() => ({ holds: [] as boolean[] }));
vi.mock('../badges/celebrationGate', async (actual) => {
  const real = await actual<typeof import('../badges/celebrationGate')>();
  return {
    ...real,
    useCelebrationHold: (active: boolean) => {
      celebration.holds.push(active);
      real.useCelebrationHold(active);
    },
  };
});
vi.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: vi.fn(), goBack: vi.fn(), addListener: () => () => undefined, isFocused: () => true }),
  useFocusEffect: (run: () => void | (() => void)) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useEffect } = require('react') as typeof import('react');
    useEffect(() => run(), [run]);
  },
}));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import { DENIED, mic } from '../recording/testing/fakeMic';
import type { ApiResult } from '../api/types';
import { LessonPlayerScreen, SessionPlayer } from './LessonPlayerScreen';
import { onSound, resetSounds } from '../feedback/sounds';
import { resetAutoplayPref, setAutoplay } from '../feedback/autoplayPref';
import { FakeAudio } from '../characters/testing/audio';
import { useInvitesQuieted } from '../play/quietInvites';
import type { SessionResults, SessionView } from './types';
import { pressBack, resetHardwareBack } from '../navigation/testing/hardwareBack';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  resetHardwareBack();
});

const view: SessionView = {
  sessionId: 's1',
  lessonId: 'l1',
  expiresAt: '2999-01-01T00:00:00Z',
  completed: false,
  answered: {},
  exercises: [{ id: 'mc', type: 'multiple_choice', prompt: 'Water?', options: ['av', 'nan'], position: 1 }],
};
const paths = { answers: () => '/sessions/s1/answers', retry: () => '/sessions/s1/retry', complete: () => '/sessions/s1/complete' };
const results: SessionResults = {
  correct: 1,
  total: 1,
  accuracy: 1,
  mistakes: [],
  xpAwarded: 10,
  streak: { current: 3, longest: 3, freezes: 0, lastActiveOn: '2026-10-20' },
};
const serverDown: ApiResult<never> = { ok: false, error: { kind: 'server', message: 'unavailable', status: 503 } };
const standing = { 'GET /me': ok({ user: { skipSpeaking: false } }), 'GET /me/daily-goal': ok({ completed: false }) };

/** A route answering from a list, one reply per call, repeating the last. */
function inTurn<T>(...replies: Array<ApiResult<T>>): () => ApiResult<T> {
  let i = 0;
  return () => replies[Math.min(i++, replies.length - 1)]!;
}

async function answerFirst(): Promise<void> {
  fireEvent.click(await screen.findByRole('radio', { name: 'av' }));
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
}

describe('a lesson that cannot reach the server', () => {
  it('says a server hiccup is one — not that the phone is offline — and shows the verdict once a retry gets through', async () => {
    testAuth.client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': inTurn(serverDown, ok({ verdict: 'correct', accepted: true, duplicate: false })),
    });
    renderWithProviders(<SessionPlayer view={view} paths={paths} onExit={() => undefined} />);
    await answerFirst();
    const stalled = await screen.findByRole('button', { name: 'That didn’t go through. Tap to try again' });
    expect(screen.queryByText('You’re offline. Tap to try again')).toBeNull();

    fireEvent.click(stalled);
    // The verdict and its way on, not the stalled bar again.
    expect(await screen.findByRole('button', { name: 'Continue' })).toBeTruthy();
    expect(screen.queryByText('That didn’t go through. Tap to try again')).toBeNull();
  });

  it('says so when the results do not come, and adds them up again on a retry', async () => {
    testAuth.client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }),
      // Asked for while the verdict was read, then once more at Continue.
      'POST /sessions/s1/complete': inTurn(serverDown, serverDown, ok(results)),
    });
    const onExit = vi.fn();
    renderWithProviders(<SessionPlayer view={view} paths={paths} onExit={onExit} />);
    await answerFirst();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));

    // A way on and a way out, rather than "Adding it up…" forever.
    expect(await screen.findByText('Your answers are saved, but the results didn’t come through.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    // Every first answer right and nothing put off.
    expect(await screen.findByText('Perfect lesson!')).toBeTruthy();
    expect(onExit).not.toHaveBeenCalled();
  });

  it('has the results there at Continue, asked for while the last verdict is read', async () => {
    const client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }),
      'POST /sessions/s1/complete': ok(results),
    });
    testAuth.client = client;
    renderWithProviders(<SessionPlayer view={view} paths={paths} onExit={() => undefined} />);
    await answerFirst();
    const on = await screen.findByRole('button', { name: 'Continue' });
    await act(async () => void (await new Promise((done) => setTimeout(done, 30))));
    expect(screen.queryByText('Perfect lesson!')).toBeNull();
    fireEvent.click(on);
    expect(screen.getByText('Perfect lesson!')).toBeTruthy();
    expect(client.calls.filter((c) => c.path === '/sessions/s1/complete')).toHaveLength(1);
  });

  it('tries again by itself at Continue when the results did not come while the last verdict was read', async () => {
    testAuth.client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }),
      'POST /sessions/s1/complete': inTurn(serverDown, ok(results)),
    });
    renderWithProviders(<SessionPlayer view={view} paths={paths} onExit={() => undefined} />);
    await answerFirst();
    const on = await screen.findByRole('button', { name: 'Continue' });
    await act(async () => void (await new Promise((done) => setTimeout(done, 30))));
    fireEvent.click(on);
    expect(screen.queryByText('Your answers are saved, but the results didn’t come through.')).toBeNull();
    expect(await screen.findByText('Perfect lesson!')).toBeTruthy();
  });

  it('is left without a question from its last verdict on, since it counts already', async () => {
    testAuth.client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }),
      'POST /sessions/s1/complete': ok(results),
    });
    const onExit = vi.fn();
    renderWithProviders(<SessionPlayer view={view} paths={paths} onExit={onExit} />);
    await answerFirst();
    await screen.findByRole('button', { name: 'Continue' });
    fireEvent.click(screen.getByRole('button', { name: 'Quit lesson' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('can be closed while the results are still being added up', async () => {
    testAuth.client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }),
      'POST /sessions/s1/complete': () => new Promise<ApiResult<never>>(() => undefined),
    });
    const onExit = vi.fn();
    renderWithProviders(<SessionPlayer view={view} paths={paths} onExit={onExit} />);
    await answerFirst();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Adding it up…')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  // A headerless full-screen modal: while loading, the ✕ is the only way out.
  it('can be closed while it is still loading', async () => {
    testAuth.client = fakeClient({ ...standing, 'GET /lessons/l1/session?hearts=1&checks=1': () => new Promise<ApiResult<never>>(() => undefined) });
    const onExit = vi.fn();
    renderWithProviders(<LessonPlayerScreen lessonId="l1" onExit={onExit} />);
    expect(screen.getByLabelText('Loading…')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('offers to load a lesson again when it did not load', async () => {
    testAuth.client = fakeClient({ ...standing, 'GET /lessons/l1/session?hearts=1&checks=1': inTurn(serverDown, ok(view)) });
    renderWithProviders(<LessonPlayerScreen lessonId="l1" onExit={() => undefined} />);
    expect(await screen.findByText('Couldn’t load the lesson.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('radio', { name: 'av' })).toBeTruthy();
  });

  it('says that the phone is offline where that is why, and opens the lesson by itself once it is not', async () => {
    const lost: ApiResult<never> = { ok: false, error: { kind: 'network', message: 'offline' } };
    testAuth.client = fakeClient({ ...standing, 'GET /lessons/l1/session?hearts=1&checks=1': inTurn(lost, ok(view)) });
    renderWithProviders(<LessonPlayerScreen lessonId="l1" onExit={() => undefined} />);
    act(goOffline);
    expect(await screen.findByText('You’re offline')).toBeTruthy();
    expect(screen.queryByText('Couldn’t load the lesson.')).toBeNull();
    act(goOnline);
    expect(await screen.findByRole('radio', { name: 'av' })).toBeTruthy();
  });
});

describe('a session closed somewhere else', () => {
  const closedThere = fail({ code: 'SESSION_COMPLETED', status: 409 });
  const offline: ApiResult<never> = { ok: false, error: { kind: 'network', message: 'network request failed' } };
  const right = ok({ verdict: 'correct', accepted: true, duplicate: false });

  it('says it has closed when an answer is refused for it, with a way to start again and a way out', async () => {
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': closedThere });
    const onRestart = vi.fn();
    const onExit = vi.fn();
    renderWithProviders(<SessionPlayer view={view} paths={paths} onExit={onExit} onRestart={onRestart} />);
    await answerFirst();
    expect(await screen.findByText('This session has closed')).toBeTruthy();
    expect(screen.getByText('It was finished somewhere else, or left open for more than a day. What you finished stays finished.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRestart).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('drops the answers kept while offline once the server refuses them, rather than retrying them for ever', async () => {
    const client = fakeClient({ ...standing, 'POST /sessions/s1/answers': inTurn(offline, closedThere, right) });
    testAuth.client = client;
    renderWithProviders(<SessionPlayer view={view} paths={paths} onExit={() => undefined} />);
    await answerFirst();
    fireEvent.click(await screen.findByRole('button', { name: 'You’re offline. Tap to try again' }));
    expect(await screen.findByText('This session has closed')).toBeTruthy();
    // Nothing to start it again with here, so the way out is all it offers.
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(client.calls.filter((c) => c.path === '/sessions/s1/answers')).toHaveLength(2);
  });

  it('starts a lesson afresh from Try again', async () => {
    const client = fakeClient({
      ...standing,
      'GET /lessons/l1/session?hearts=1&checks=1': ok(view),
      'POST /sessions/s1/answers': inTurn(closedThere, right),
    });
    testAuth.client = client;
    renderWithProviders(<LessonPlayerScreen lessonId="l1" onExit={() => undefined} />);
    await answerFirst();
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('radio', { name: 'av' })).toBeTruthy();
    expect(screen.queryByText('This session has closed')).toBeNull();
    expect(client.calls.filter((c) => c.path === '/lessons/l1/session?hearts=1&checks=1')).toHaveLength(2);
  });
});

describe('the lesson’s name', () => {
  const map = {
    course: { id: 'c1', title: 'Kurmancî' },
    units: [
      {
        unitId: 'u1',
        title: 'At the gate',
        skills: [
          {
            skillId: 's1',
            level: 1,
            title: 'Silav',
            state: 'unlocked',
            strength: 0,
            hasGrammar: false,
            firstLessonId: 'l1',
            lessons: [{ lessonId: 'l1', position: 1, title: 'Hamo at the blue gate', completed: false }],
          },
        ],
      },
    ],
  };

  // Read from the course map beside the session and shown over the question, which stays the heading.
  it('is written over each question, from the course the lesson was opened from', async () => {
    testAuth.client = fakeClient({ ...standing, 'GET /lessons/l1/session?hearts=1&checks=1': ok(view), 'GET /courses/c1/map': ok(map) });
    renderWithProviders(<LessonPlayerScreen lessonId="l1" courseId="c1" onExit={() => undefined} />);
    expect(await screen.findByText('Hamo at the blue gate')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Choose the right answer' })).toBeTruthy();
    expect(screen.getByTestId('lesson-hills')).toBeTruthy();
  });

  it('is left out where there is no course to name it from, or the course cannot be read', async () => {
    testAuth.client = fakeClient({ ...standing, 'GET /lessons/l1/session?hearts=1&checks=1': ok(view), 'GET /courses/c1/map': serverDown });
    const shown = renderWithProviders(<LessonPlayerScreen lessonId="l1" courseId="c1" onExit={() => undefined} />);
    expect(await screen.findByRole('radio', { name: 'av' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('lesson-title')).toBeNull());
    shown.unmount();

    renderWithProviders(<SessionPlayer view={view} paths={paths} onExit={() => undefined} kind="practice" />);
    expect(await screen.findByRole('radio', { name: 'av' })).toBeTruthy();
    expect(screen.queryByTestId('lesson-title')).toBeNull();
  });
});

describe('a run of right answers', () => {
  it('is heard climbing and, from the third, named in the banner', async () => {
    resetSounds();
    const heard: string[] = [];
    const stop = onSound((f) => heard.push(f));
    try {
      const three: SessionView = {
        ...view,
        exercises: [1, 2, 3].map((n) => ({ id: `mc${n}`, type: 'multiple_choice' as const, prompt: `Water ${n}?`, options: ['av', 'nan'], position: n })),
      };
      testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }) });
      renderWithProviders(<SessionPlayer view={three} paths={paths} onExit={() => undefined} />);
      for (let n = 1; n <= 3; n++) {
        // A person answers seconds apart; here it is faster than the sounds' pacing allows.
        resetSounds();
        fireEvent.click(await screen.findByRole('radio', { name: 'av' }));
        fireEvent.click(screen.getByRole('button', { name: 'Check' }));
        await screen.findByRole('button', { name: 'Continue' });
        if (n < 3) {
          expect(screen.queryByTestId('lesson-in-a-row')).toBeNull();
          fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        }
      }
      expect(screen.getByText('3 in a row')).toBeTruthy();
      expect(heard).toEqual(['correct-1', 'correct-2', 'correct-3']);
    } finally {
      stop();
    }
  });
});

describe('the way out of a lesson', () => {
  it('is a button a finger can find, named for what it does', async () => {
    testAuth.client = fakeClient(standing);
    const onExit = vi.fn();
    renderWithProviders(<SessionPlayer view={view} paths={paths} onExit={onExit} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Quit lesson' }));
    await waitFor(() => expect(onExit).toHaveBeenCalled());
  });

  // The ✕ asks once something is answered, saying how far the lesson has come and that answers are kept; staying is the first choice.
  it('asks once something is answered, and keeping going keeps the lesson', async () => {
    testAuth.client = fakeClient(standing);
    const onExit = vi.fn();
    const resumed: SessionView = {
      ...view,
      answered: { mc: { verdict: 'correct', accepted: true } },
      exercises: [...view.exercises, { id: 'mc2', type: 'multiple_choice', prompt: 'Bread?', options: ['av', 'nan'], position: 2 }],
    };
    renderWithProviders(<SessionPlayer view={resumed} paths={paths} onExit={onExit} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Quit lesson' }));
    expect(await screen.findByText('You’ve done 1 of 2. Your answers are kept, so next time you pick up right here.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep going' }));
    expect(onExit).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'av' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Quit lesson' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Leave' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('takes Android’s back through the same question once something is answered', async () => {
    testAuth.client = fakeClient(standing);
    const onExit = vi.fn();
    const resumed: SessionView = {
      ...view,
      answered: { mc: { verdict: 'correct', accepted: true } },
      exercises: [...view.exercises, { id: 'mc2', type: 'multiple_choice', prompt: 'Bread?', options: ['av', 'nan'], position: 2 }],
    };
    renderWithProviders(<SessionPlayer view={resumed} paths={paths} onExit={onExit} />);
    await screen.findByRole('button', { name: 'Quit lesson' });
    act(() => {
      expect(pressBack()).toBe(true);
    });
    expect(await screen.findByText('Leave for now?')).toBeTruthy();
    expect(onExit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('lets Android’s back go at once before anything is answered', async () => {
    testAuth.client = fakeClient(standing);
    const onExit = vi.fn();
    renderWithProviders(<SessionPlayer view={view} paths={paths} onExit={onExit} />);
    await screen.findByRole('button', { name: 'Quit lesson' });
    act(() => {
      pressBack();
    });
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Leave for now?')).toBeNull();
  });
});

describe('a conversation', () => {
  const talk: SessionView = {
    ...view,
    exercises: [
      {
        id: 'cv',
        type: 'conversation',
        position: 1,
        speakers: [
          { name: 'Xezo', character: 'xezo' },
          { name: 'Hamo', character: 'hamo' },
        ],
        lines: [
          { speaker: 0, text: 'Tu dixwazî çi vexwî?' },
          { speaker: 1, text: 'Çayekê, spas.' },
        ],
        prompt: 'Hamo çi dixwaze?',
        options: ['Qehwe', 'Çay'],
      },
    ],
  };

  it('is answered by the option tapped, sent as its place in the options shown, and graded as multiple choice is', async () => {
    const client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': ok({ verdict: 'wrong', accepted: false, correction: 'Çay', duplicate: false }),
    });
    testAuth.client = client;
    renderWithProviders(<SessionPlayer view={talk} paths={paths} onExit={() => undefined} />);
    // the line's words are each a tap from their meaning, so the line is found by what it reads as a whole
    expect(await screen.findByText((_, el) => !!el && el.textContent === 'Çayekê, spas.' && Array.from(el.children).every((c) => c.textContent !== 'Çayekê, spas.'))).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Check' }).getAttribute('aria-disabled')).toBe('true');

    fireEvent.click(screen.getByRole('radio', { name: 'Qehwe' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByRole('button', { name: 'Continue' })).toBeTruthy();
    expect(client.calls.find((c) => c.path === '/sessions/s1/answers')?.body).toEqual({ exerciseId: 'cv', answer: { choice: 0 } });
    // The right one is marked where it was asked, and named in the banner.
    expect(screen.getByRole('radio', { name: 'Çay, Correct' })).toBeTruthy();
    expect(screen.getByText('Not quite')).toBeTruthy();
  });
});

describe('one speaking exercise after another', () => {
  const twoToSay: SessionView = {
    ...view,
    exercises: [
      { id: 'sp1', type: 'speaking', prompt: 'Silav', position: 1 },
      { id: 'mc', type: 'multiple_choice', prompt: 'Water?', options: ['av', 'nan'], position: 2 },
      { id: 'sp2', type: 'speaking', prompt: 'Spas', position: 3 },
    ],
  };

  it('starts the next afresh: a take still running when the first is skipped is stopped and deleted, not carried over', async () => {
    mic.reset();
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }) });
    renderWithProviders(<SessionPlayer view={twoToSay} paths={paths} onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Start recording' }));
    await screen.findByRole('button', { name: 'Stop recording' });
    act(() => mic.recorder!.run(2000));

    // Put off for the rest of the lesson, then brought back.
    fireEvent.click(screen.getByRole('button', { name: 'Can’t do this now' }));
    expect(await screen.findByText('No more speaking in this lesson')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await answerFirst();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Spas')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start recording' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Stop recording' })).toBeNull();
    await waitFor(() => expect(mic.deleted).toEqual(['file:///cache/Audio/take-1.m4a']));
    expect(mic.modes.at(-1)).toEqual({ allowsRecording: false, playsInSilentMode: true, interruptionMode: 'mixWithOthers' });
  });

  it('offers to put speaking off until it has been done, and again for a new take', async () => {
    mic.reset();
    testAuth.client = fakeClient(standing);
    renderWithProviders(<SessionPlayer view={twoToSay} paths={paths} onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Start recording' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Stop recording' }));
    // Too short to be a take: nothing has been said yet.
    expect(await screen.findByRole('button', { name: 'Start recording' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Can’t do this now' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Start recording' }));
    await screen.findByRole('button', { name: 'Stop recording' });
    act(() => mic.recorder!.run(2000));
    fireEvent.click(screen.getByRole('button', { name: 'Stop recording' }));
    const again = await screen.findByRole('button', { name: 'Record again' });
    expect(screen.queryByRole('button', { name: 'Can’t do this now' })).toBeNull();

    fireEvent.click(again);
    expect(await screen.findByRole('button', { name: 'Can’t do this now' })).toBeTruthy();
  });

  it('is not held up by a refused microphone: it says where things stand, and the lesson goes on to its end without speaking', async () => {
    mic.reset();
    mic.answer = DENIED;
    const client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }),
      'POST /sessions/s1/complete': ok(results),
    });
    testAuth.client = client;
    renderWithProviders(<SessionPlayer view={twoToSay} paths={paths} onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Start recording' }));
    expect(await screen.findByText(/The microphone is off for Hevalo/)).toBeTruthy();
    // No button is left waiting for an answer that will not come; speaking is put off from the footer.
    for (const button of screen.getAllByRole('button')) expect(button.getAttribute('aria-busy'), button.textContent ?? '').not.toBe('true');
    expect(screen.queryByRole('button', { name: 'Start recording' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Can’t do this now' }));

    // The next question is answered as usual, and the lesson is totalled.
    await answerFirst();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('button', { name: 'Done' })).toBeTruthy();
    // The speaking exercises were skipped, never sent as answers.
    expect(client.calls.filter((c) => c.path === '/sessions/s1/answers')).toHaveLength(1);
    expect(mic.calls).toEqual(['ask']);
  });
});

describe('a typed miss', () => {
  const typed: SessionView = {
    ...view,
    grammarMd: '## Fruit\n\n**Sêv** is apple.',
    dialect: 'kurmanji',
    exercises: [{ id: 'tr', type: 'translate', prompt: 'apple', position: 1 }],
  };

  it('is set beside the right answer, says only the marks differ, and offers the tips', async () => {
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': ok({ verdict: 'wrong', accepted: false, correction: 'sêv', duplicate: false }) });
    renderWithProviders(<SessionPlayer view={typed} paths={paths} onExit={() => undefined} />);
    fireEvent.change(await screen.findByLabelText('Your translation'), { target: { value: 'sev' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByLabelText('You wrote: sev')).toBeTruthy();
    expect(screen.getByLabelText('Right answer: sêv')).toBeTruthy();
    expect(screen.getByText('Only the marks differ: e → ê')).toBeTruthy();
    // The differing letter is marked in each, never by colour alone.
    const marked = within(screen.getByTestId('lesson-verdict')).getByText('ê');
    const look = getComputedStyle(marked);
    expect(look.textDecorationLine || look.textDecoration).toMatch(/underline/);
    // Hevalo, who said it in his bubble, reacts there, so the sheet brings in nobody else.
    expect(screen.getByTestId('prompt-scene')).toBeTruthy();
    expect(screen.queryByTestId('lesson-stand-in')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Why? Read the tips' }));
    expect(await screen.findByText('Fruit')).toBeTruthy();
  });
  it('is checked by the keyboard’s Return, with no reach for the button', async () => {
    const client = fakeClient({ ...standing, 'POST /sessions/s1/answers': ok({ verdict: 'wrong', accepted: false, correction: 'sêv', duplicate: false }) });
    testAuth.client = client;
    renderWithProviders(<SessionPlayer view={typed} paths={paths} onExit={() => undefined} />);
    const field = await screen.findByLabelText('Your translation');
    // Nothing typed, nothing sent.
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(client.calls.some((c) => c.path === '/sessions/s1/answers')).toBe(false);
    fireEvent.change(field, { target: { value: 'sev' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(await screen.findByLabelText('You wrote: sev')).toBeTruthy();
    expect(client.calls.filter((c) => c.path === '/sessions/s1/answers')).toHaveLength(1);
  });
});

describe('the verdict', () => {
  const five: SessionView = {
    ...view,
    exercises: [1, 2, 3, 4, 5].map((n) => ({ id: `mc${n}`, type: 'multiple_choice' as const, prompt: `Water ${n}?`, options: ['av', 'nan'], position: n })),
  };

  it('praises a right answer in Kurdish, names the run over the bar, and holds a run of five a moment before going on', async () => {
    const client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }),
      'POST /sessions/s1/complete': ok(results),
    });
    testAuth.client = client;
    renderWithProviders(<SessionPlayer view={five} paths={paths} onExit={() => undefined} />);
    for (let n = 1; n <= 5; n++) {
      fireEvent.click(await screen.findByRole('radio', { name: 'av' }));
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
      await screen.findByRole('button', { name: 'Continue' });
      if (n === 1) {
        expect(screen.getByText('Well done')).toBeTruthy();
        // He asked the question, so he reacts beside it and the sheet brings in nobody else.
        expect(screen.getByTestId('prompt-scene')).toBeTruthy();
        expect(screen.queryByTestId('lesson-stand-in')).toBeNull();
      }
      if (n < 5) fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    }
    // The count is over the bar, and only there.
    expect(screen.getByTestId('lesson-in-a-row').textContent).toBe('5 in a row');
    expect(screen.getAllByText(/in a row/)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    // The milestone holds the screen between exercises, and a tap moves on.
    fireEvent.click(await screen.findByRole('button', { name: '5 in a row!' }));
    expect(screen.queryByRole('button', { name: '5 in a row!' })).toBeNull();
    await waitFor(() => expect(client.calls.some((c) => c.path === '/sessions/s1/complete')).toBe(true));
  });

  it('brings Hevalo into the sheet on the first answer and at a miss where nobody else is on screen', async () => {
    const written: SessionView = {
      ...view,
      exercises: [1, 2, 3].map((n) => ({ id: `wr${n}`, type: 'writing' as const, prompt: `What do you drink ${n}?`, position: n })),
    };
    testAuth.client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': (body) =>
        (body as { exerciseId: string }).exerciseId === 'wr3'
          ? ok({ verdict: 'wrong', accepted: false, correction: 'çay', duplicate: false })
          : ok({ verdict: 'correct', accepted: true, duplicate: false }),
    });
    renderWithProviders(<SessionPlayer view={written} paths={paths} onExit={() => undefined} />);
    const there: boolean[] = [];
    for (let n = 1; n <= 3; n++) {
      fireEvent.change(await screen.findByLabelText('Your written answer'), { target: { value: 'çay' } });
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
      await screen.findByRole('button', { name: 'Continue' });
      // His head in at the window.
      there.push(screen.queryByTestId('lesson-stand-in')?.querySelector('[data-testid="hevalo-window"]') != null);
      if (n < 3) fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    }
    expect(there).toEqual([true, false, true]);
  });
});

describe('pairs answered as they are made', () => {
  const pairs: SessionView = {
    ...view,
    exercises: [
      { id: 'mp', type: 'match_pairs', lefts: ['sêv', 'nan'], rights: ['bread', 'apple'], pairOf: [1, 0], position: 1 },
      { id: 'mc', type: 'multiple_choice', prompt: 'Water?', options: ['av', 'nan'], position: 2 },
    ],
  };

  it('has no Check, and sends the pairs by itself as the last one is made', async () => {
    const client = fakeClient({ ...standing, 'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }) });
    testAuth.client = client;
    renderWithProviders(<SessionPlayer view={pairs} paths={paths} onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'sêv' }));
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'apple' }));
    // A wrong pair first: nothing is sent for it.
    fireEvent.click(screen.getByRole('button', { name: 'nan' }));
    fireEvent.click(screen.getByRole('button', { name: 'apple' }));
    expect(client.calls.filter((c) => c.path === '/sessions/s1/answers')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'bread' }));
    expect(await screen.findByRole('button', { name: 'Continue' })).toBeTruthy();
    const sent = client.calls.filter((c) => c.path === '/sessions/s1/answers');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toEqual({
      exerciseId: 'mp',
      answer: {
        matches: [
          { left: 'sêv', right: 'apple' },
          { left: 'nan', right: 'bread' },
        ],
      },
    });
  });

  it('keeps Check, and sends the pairs as made, from a server that does not say which is which', async () => {
    const client = fakeClient({ ...standing, 'POST /sessions/s1/answers': ok({ verdict: 'wrong', accepted: false, duplicate: false }) });
    testAuth.client = client;
    const free: SessionView = { ...pairs, exercises: [{ ...pairs.exercises[0]!, pairOf: undefined }, pairs.exercises[1]!] };
    renderWithProviders(<SessionPlayer view={free} paths={paths} onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'sêv' }));
    fireEvent.click(screen.getByRole('button', { name: 'bread' }));
    fireEvent.click(screen.getByRole('button', { name: 'nan' }));
    fireEvent.click(screen.getByRole('button', { name: 'apple' }));
    expect(client.calls.filter((c) => c.path === '/sessions/s1/answers')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByRole('button', { name: 'Continue' })).toBeTruthy();
    expect(client.calls.find((c) => c.path === '/sessions/s1/answers')?.body).toEqual({
      exerciseId: 'mp',
      answer: {
        matches: [
          { left: 'sêv', right: 'bread' },
          { left: 'nan', right: 'apple' },
        ],
      },
    });
  });
});

describe('a translation built from word tiles', () => {
  const tiled: SessionView = {
    ...view,
    dialect: 'kurmanji',
    exercises: [{ id: 'tr', type: 'translate', prompt: 'Bibore', bank: ['me', 'Excuse', 'water'], position: 1 }],
  };

  it('can be checked once a tile is on the line, and is sent as the line reads', async () => {
    const client = fakeClient({ ...standing, 'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }) });
    testAuth.client = client;
    renderWithProviders(<SessionPlayer view={tiled} paths={paths} onExit={() => undefined} />);
    expect(await screen.findByRole('heading', { name: 'Translate this' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Check' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Excuse' }));
    expect(screen.getByRole('button', { name: 'Check' }).getAttribute('aria-disabled')).not.toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'me' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByRole('button', { name: 'Continue' })).toBeTruthy();
    expect(client.calls.find((c) => c.path === '/sessions/s1/answers')?.body).toEqual({ exerciseId: 'tr', answer: { text: 'Excuse me' } });
  });
});

describe('the native recording after an answer', () => {
  const heard: SessionView = { ...view, exercises: [{ id: 'mc', type: 'multiple_choice', prompt: '“Sêv” çi ye?', options: ['apple', 'bread'], position: 1 }] };
  const right = ok({ verdict: 'correct', accepted: true, duplicate: false, modelAudioUrl: 'https://media.test/sev.mp3' });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAutoplayPref();
  });

  it('says itself a moment after the verdict', async () => {
    FakeAudio.made = [];
    vi.stubGlobal('Audio', FakeAudio);
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': right });
    renderWithProviders(<SessionPlayer view={heard} paths={paths} onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('radio', { name: 'apple' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await screen.findByRole('button', { name: 'Hear it' });
    await waitFor(() => expect(FakeAudio.of('https://media.test/sev.mp3')?.paused).toBe(false));
  });

  it('waits for a tap when the learner has turned that off', async () => {
    FakeAudio.made = [];
    vi.stubGlobal('Audio', FakeAudio);
    await setAutoplay(false);
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': right });
    renderWithProviders(<SessionPlayer view={heard} paths={paths} onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('radio', { name: 'apple' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await screen.findByRole('button', { name: 'Hear it' });
    await act(() => new Promise((done) => setTimeout(done, 500)));
    expect(FakeAudio.of('https://media.test/sev.mp3')?.paused).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Hear it' }));
    expect(FakeAudio.of('https://media.test/sev.mp3')?.paused).toBe(false);
  });
});

describe('listening', () => {
  const twoToHear: SessionView = {
    ...view,
    exercises: [
      { id: 'ls1', type: 'listening', audioUrl: 'https://media.test/silav.mp3', position: 1 },
      { id: 'mc', type: 'multiple_choice', prompt: 'Water?', options: ['av', 'nan'], position: 2 },
      { id: 'ls2', type: 'listening', audioUrl: 'https://media.test/spas.mp3', position: 3 },
    ],
  };

  afterEach(() => vi.unstubAllGlobals());

  it('plays itself, and can be put off for the rest of the lesson and brought back', async () => {
    FakeAudio.made = [];
    vi.stubGlobal('Audio', FakeAudio);
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }) });
    renderWithProviders(<SessionPlayer view={twoToHear} paths={paths} onExit={() => undefined} />);
    await waitFor(() => expect(FakeAudio.of('https://media.test/silav.mp3')?.paused).toBe(false));

    fireEvent.click(screen.getByRole('button', { name: 'Can’t listen now' }));
    expect(await screen.findByText('No more listening in this lesson')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'av' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByText('No more listening in this lesson')).toBeNull();

    await answerFirst();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(FakeAudio.of('https://media.test/spas.mp3')?.paused).toBe(false));
  });

  it('says so when its clip did not load, and fetches it again on a tap rather than slipping away', async () => {
    FakeAudio.made = [];
    vi.stubGlobal('Audio', FakeAudio);
    testAuth.client = fakeClient(standing);
    renderWithProviders(<SessionPlayer view={twoToHear} paths={paths} onExit={() => undefined} />);
    await waitFor(() => expect(FakeAudio.of('https://media.test/silav.mp3')).toBeDefined());
    act(() => FakeAudio.of('https://media.test/silav.mp3')!.fail());

    // Still the same exercise, with a word on what happened and the way past it in the footer.
    expect(await screen.findByText('The recording didn’t load.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Can’t listen now' })).toBeTruthy();
    const before = FakeAudio.made.length;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(FakeAudio.made.length).toBe(before + 1));
    expect(screen.queryByText('The recording didn’t load.')).toBeNull();
  });
});

describe('the results', () => {
  const missed: SessionView = {
    ...view,
    lessonId: 'l1',
    exercises: [
      { id: 'mc', type: 'multiple_choice', prompt: 'Water?', options: ['av', 'nan'], position: 1 },
      { id: 'mc2', type: 'multiple_choice', prompt: 'Bread?', options: ['av', 'nan'], position: 2 },
    ],
  };
  /** A skill of one lesson, as the course map lists it. */
  const skillOf = (skillId: string, title: string, state: string, lesson: { lessonId: string; title: string; completed: boolean }) => ({
    skillId,
    level: 1,
    title,
    state,
    strength: 0,
    hasGrammar: false,
    firstLessonId: lesson.lessonId,
    lessons: [{ ...lesson, position: 1 }],
  });
  const map = {
    course: { id: 'c1', title: 'Kurmancî' },
    units: [
      {
        unitId: 'u1',
        title: 'Basics',
        skills: [
          skillOf('s1', 'Silav', 'completed', { lessonId: 'l1', title: 'Silav', completed: true }),
          skillOf('s2', 'Malbat', 'unlocked', { lessonId: 'l2', title: 'Dê û bav', completed: false }),
        ],
      },
    ],
  };
  const finished: SessionResults = {
    ...results,
    correct: 1,
    total: 2,
    accuracy: 0.5,
    mistakes: [{ exerciseId: 'mc2', verdict: 'wrong', prompt: 'Bread?', correction: 'nan' }],
    streak: { current: 4, longest: 4, freezes: 0, lastActiveOn: '2026-10-28', daysLearned: 12, freezeProgress: 2, sessionsPerFreeze: 5 },
  };

  /** Answers every turn, including a miss's second try. */
  async function finish(turns: number): Promise<void> {
    for (let n = 0; n < turns; n++) {
      fireEvent.click(await screen.findByRole('radio', { name: 'av' }));
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    }
  }

  // The mistakes can be practised at once, and the next lesson leads while today's goal is unmet.
  it('offers the next lesson and practising the mistakes, and passes the kept streak on the way', async () => {
    testAuth.client = fakeClient({
      'GET /me': inTurn(
        ok({ user: { skipSpeaking: false, streak: { current: 3, lastActiveOn: '2026-10-27' } } }),
        ok({ user: { skipSpeaking: false, streak: { current: 4, lastActiveOn: '2026-10-28' } } }),
      ),
      'GET /me/daily-goal': inTurn(ok({ completed: false, earnedXp: 4, goal: 20 }), ok({ completed: false, earnedXp: 19, goal: 20 })),
      'POST /sessions/s1/answers': (body) =>
        ok(
          (body as { exerciseId: string }).exerciseId === 'mc'
            ? { verdict: 'correct', accepted: true, duplicate: false }
            : { verdict: 'wrong', accepted: false, correction: 'nan', duplicate: false },
        ),
      'POST /sessions/s1/retry': ok({ verdict: 'wrong', accepted: false, correction: 'nan' }),
      'POST /sessions/s1/complete': ok(finished),
      'GET /courses/c1/map': ok(map),
    });
    const onNext = vi.fn();
    const onPractise = vi.fn();
    renderWithProviders(
      <SessionPlayer view={missed} paths={paths} onExit={() => undefined} courseId="c1" onNext={onNext} onPractise={onPractise} onPath={() => undefined} />,
    );
    await finish(3);
    expect(await screen.findByText('Lesson finished')).toBeTruthy();
    expect(screen.getByLabelText('Right first time: 50%, Good practice, 1 of 2')).toBeTruthy();
    // This sitting, timed from the first exercise shown: three answers in seconds is quick.
    expect(screen.getByLabelText(/^Quick: 0 min \d+ s$/)).toBeTruthy();
    // The results arrive whole: today's goal and the next lesson are there from the first frame, nothing moving after.
    expect(screen.getByText('19 of 20 XP today')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next lesson' })).toBeTruthy();
    // Practising stands with the mistakes, over the foot's ways on.
    const practise = screen.getByRole('button', { name: 'Practise these now' });
    expect(practise.compareDocumentPosition(screen.getByRole('button', { name: 'Back to your path' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Today kept the streak, so its moment comes first, then the chosen way on.
    fireEvent.click(screen.getByRole('button', { name: 'Practise these now' }));
    expect(await screen.findByRole('heading', { name: '4 day streak' })).toBeTruthy();
    expect(screen.getByLabelText('2 of 5 sessions to your next freeze')).toBeTruthy();
    expect(onPractise).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onPractise).toHaveBeenCalledWith(['mc2']);
    expect(onNext).not.toHaveBeenCalled();
  });

  it('leads with Done once today’s goal is met, the next lesson still there for whoever wants it', async () => {
    testAuth.client = fakeClient({
      'GET /me': ok({ user: { skipSpeaking: false, streak: { current: 4, lastActiveOn: '2026-10-28' } } }),
      'GET /me/daily-goal': inTurn(ok({ completed: false, earnedXp: 12, goal: 20 }), ok({ completed: true, earnedXp: 27, goal: 20 })),
      'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }),
      'POST /sessions/s1/complete': ok({ ...finished, correct: 2, accuracy: 1, mistakes: [] }),
      'GET /courses/c1/map': ok(map),
    });
    const onNext = vi.fn();
    const onExit = vi.fn();
    renderWithProviders(<SessionPlayer view={missed} paths={paths} onExit={onExit} courseId="c1" onNext={onNext} onPractise={() => undefined} onPath={() => undefined} />);
    await finish(2);
    expect(await screen.findByText('Perfect lesson!')).toBeTruthy();
    // The goal row already says the goal is done, so the line under it does not say it again.
    expect(await screen.findByText('A good place to stop, or keep going.')).toBeTruthy();
    expect(screen.getAllByText(/Today’s goal is done/)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Practise these now' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Next lesson' }));
    expect(onNext).toHaveBeenCalledWith('l2');
    expect(onExit).not.toHaveBeenCalled();
  });

  it('keeps a badge back until the lesson is left, its results too', async () => {
    testAuth.client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }),
      'POST /sessions/s1/complete': ok({ ...finished, correct: 2, accuracy: 1, mistakes: [] }),
    });
    celebration.holds.length = 0;
    renderWithProviders(<SessionPlayer view={missed} paths={paths} onExit={() => undefined} />);
    expect(celebration.holds.at(-1)).toBe(true);
    await finish(2);
    expect(await screen.findByText('Perfect lesson!')).toBeTruthy();
    expect(celebration.holds).not.toContain(false);
  });

  it('ends a guest’s lesson on the offer to save their progress, which opens the account form', async () => {
    const account = testAuth.user;
    testAuth.user = { ...account, id: 'guest-1', guest: true };
    globalThis.localStorage?.removeItem('hevalo_save_offer_v1:guest-1');
    testAuth.client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }),
      'POST /sessions/s1/complete': ok({ ...finished, correct: 2, accuracy: 1, mistakes: [] }),
    });
    const onSaveProgress = vi.fn();
    const onExit = vi.fn();
    try {
      renderWithProviders(<SessionPlayer view={missed} paths={paths} onExit={onExit} onSaveProgress={onSaveProgress} />);
      await finish(2);
      const done = await screen.findByRole('button', { name: 'Done' });
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
      fireEvent.click(done);
      expect(await screen.findByRole('heading', { name: 'Keep what you’ve learned' })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Save my progress' }));
      expect(onSaveProgress).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
      expect(onExit).toHaveBeenCalledTimes(1);
    } finally {
      testAuth.user = account;
    }
  });

  it('never asks the league for a child’s profile, which races in none', async () => {
    const account = testAuth.user;
    testAuth.user = { ...account, kind: 'child' };
    const client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }),
      'POST /sessions/s1/complete': ok({ ...finished, correct: 2, accuracy: 1, mistakes: [] }),
    });
    testAuth.client = client;
    try {
      renderWithProviders(<SessionPlayer view={missed} paths={paths} onExit={() => undefined} />);
      await finish(2);
      await screen.findByRole('button', { name: 'Done' });
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
      expect(client.calls.filter((c) => c.path === '/me/daily-goal').length).toBeGreaterThan(1);
      expect(client.calls.some((c) => c.path === '/me/league')).toBe(false);
    } finally {
      testAuth.user = account;
    }
  });
});

describe('a lesson opened again', () => {
  const resumed: SessionView = {
    ...view,
    sessionId: 'resume1',
    answered: { mc: { verdict: 'wrong', accepted: false } },
    exercises: [
      { id: 'mc', type: 'multiple_choice', prompt: 'Water?', options: ['av', 'nan'], position: 1 },
      { id: 'mc2', type: 'multiple_choice', prompt: 'Bread?', options: ['av', 'nan'], position: 2 },
    ],
  };

  it('does not ask a second try again that was asked before the app was closed', async () => {
    localStorage.setItem('hevalo:reasked:resume1', JSON.stringify(['mc']));
    testAuth.client = fakeClient({
      ...standing,
      'GET /lessons/l1/session?hearts=1&checks=1': ok(resumed),
      'POST /sessions/resume1/answers': ok({ verdict: 'correct', accepted: true, duplicate: false }),
      'POST /sessions/resume1/complete': ok(results),
    });
    renderWithProviders(<LessonPlayerScreen lessonId="l1" onExit={() => undefined} />);
    expect(await screen.findByText('Bread?')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'nan' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    // Finished, with "Water?" not asked a second time.
    expect(await screen.findByRole('button', { name: 'Done' })).toBeTruthy();
    expect(screen.queryByText('Water?')).toBeNull();
    await waitFor(() => expect(localStorage.getItem('hevalo:reasked:resume1')).toBeNull());
  });
});

describe('a lesson this phone judges', () => {
  const two: SessionView = {
    ...view,
    sessionId: 'judged1',
    exercises: [
      { id: 'mc', type: 'multiple_choice', prompt: 'Water?', options: ['av', 'nan'], position: 1, check: { type: 'multiple_choice', correct: 0, correction: 'av' } },
      { id: 'mc2', type: 'multiple_choice', prompt: 'Bread?', options: ['av', 'nan'], position: 2, check: { type: 'multiple_choice', correct: 1, correction: 'nan' } },
    ],
  };
  const judgedPaths = { answers: () => '/sessions/judged1/answers', retry: () => '/sessions/judged1/retry', complete: () => '/sessions/judged1/complete' };
  const asked = (client: ReturnType<typeof fakeClient>, path: string) => client.calls.filter((c) => c.path === path);
  afterEach(() => localStorage.clear());

  it('shows each verdict without asking the server, and sends the answers with the finish, as the last verdict shows', async () => {
    const client = fakeClient({ ...standing, 'POST /sessions/judged1/complete': ok({ ...results, correct: 2, total: 2 }) });
    testAuth.client = client;
    renderWithProviders(<SessionPlayer view={two} paths={judgedPaths} onExit={() => undefined} />);
    await answerFirst();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Bread?')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'nan' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    const on = await screen.findByRole('button', { name: 'Continue' });
    await waitFor(() => expect(asked(client, '/sessions/judged1/complete')).toHaveLength(1));

    fireEvent.click(on);
    expect(await screen.findByText('Perfect lesson!')).toBeTruthy();
    expect(client.calls.filter((c) => c.path.startsWith('/sessions/'))).toHaveLength(1);
    expect(asked(client, '/sessions/judged1/complete')[0]!.body).toEqual({
      answers: [expect.objectContaining({ exerciseId: 'mc' }), expect.objectContaining({ exerciseId: 'mc2' })],
    });
    expect(asked(client, '/sessions/judged1/answers')).toEqual([]);
  });

  it('sends what was answered as the learner is asked whether to leave, and only once', async () => {
    const client = fakeClient({ ...standing, 'PUT /sessions/judged1/answers': ok({ kept: 1 }) });
    testAuth.client = client;
    const onExit = vi.fn();
    const shown = renderWithProviders(<SessionPlayer view={two} paths={judgedPaths} onExit={onExit} />);
    await answerFirst();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Quit lesson' }));
    await waitFor(() => expect(asked(client, '/sessions/judged1/answers')).toHaveLength(1));
    fireEvent.click(await screen.findByRole('button', { name: 'Leave' }));
    expect(onExit).toHaveBeenCalledTimes(1);
    shown.unmount();
    await act(async () => undefined);
    expect(asked(client, '/sessions/judged1/answers')).toHaveLength(1);
  });

  it('goes on after an answer the server never got', async () => {
    localStorage.setItem('hevalo:unsent:judged1', JSON.stringify([{ exerciseId: 'mc', answer: { choice: 0 }, at: Date.now() }]));
    testAuth.client = fakeClient({ ...standing, 'GET /lessons/l1/session?hearts=1&checks=1': ok(two) });
    renderWithProviders(<LessonPlayerScreen lessonId="l1" onExit={() => undefined} />);
    // The first question was answered on this phone, though the server does not know it yet.
    expect(await screen.findByText('Bread?')).toBeTruthy();
    expect(screen.queryByText('Water?')).toBeNull();
  });

  it('brings the results by itself once the connection is back', async () => {
    const unreached: ApiResult<never> = { ok: false, error: { kind: 'network', message: 'offline' } };
    let reached = false;
    const client = fakeClient({ ...standing, 'POST /sessions/judged1/complete': () => (reached ? ok(results) : unreached) });
    testAuth.client = client;
    renderWithProviders(<SessionPlayer view={{ ...two, exercises: [two.exercises[0]!] }} paths={judgedPaths} onExit={() => undefined} />);
    act(goOffline);
    await answerFirst();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Your answers are saved, but the results didn’t come through.')).toBeTruthy();
    const before = asked(client, '/sessions/judged1/complete').length;
    reached = true;
    act(goOnline);
    expect(await screen.findByText('Perfect lesson!')).toBeTruthy();
    const sent = asked(client, '/sessions/judged1/complete').map((c) => c.body);
    expect(sent).toHaveLength(before + 1);
    for (const body of sent) expect(body).toEqual({ answers: [expect.objectContaining({ exerciseId: 'mc' })] });
  });

  it('sends the lesson once the connection is back while its last verdict is still read', async () => {
    let reached = false;
    const client = fakeClient({ ...standing, 'POST /sessions/judged1/complete': () => (reached ? ok(results) : { ok: false, error: { kind: 'network', message: 'offline' } }) });
    testAuth.client = client;
    renderWithProviders(<SessionPlayer view={{ ...two, exercises: [two.exercises[0]!] }} paths={judgedPaths} onExit={() => undefined} />);
    act(goOffline);
    await answerFirst();
    const on = await screen.findByRole('button', { name: 'Continue' });
    await waitFor(() => expect(asked(client, '/sessions/judged1/complete')).toHaveLength(1));
    await act(async () => undefined);
    reached = true;
    act(goOnline);
    await waitFor(() => expect(asked(client, '/sessions/judged1/complete')).toHaveLength(2));
    fireEvent.click(on);
    expect(await screen.findByText('Perfect lesson!')).toBeTruthy();
    expect(asked(client, '/sessions/judged1/complete')).toHaveLength(2);
  });

  it('says the lesson is over when it was finished somewhere else', async () => {
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/judged1/complete': fail({ kind: 'client', code: 'SESSION_EXPIRED', message: 'expired', status: 410 }) });
    const onRestart = vi.fn();
    renderWithProviders(<SessionPlayer view={{ ...two, exercises: [two.exercises[0]!] }} paths={judgedPaths} onExit={() => undefined} onRestart={onRestart} />);
    await answerFirst();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('This session has closed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRestart).toHaveBeenCalledTimes(1);
  });
});

describe('an invite to play', () => {
  function Banner(): React.JSX.Element {
    return <>{useInvitesQuieted() ? 'invite waits' : 'invite shows'}</>;
  }

  it('waits while a lesson is open, and shows once it is closed', async () => {
    testAuth.client = fakeClient(standing);
    const { rerender } = renderWithProviders(
      <>
        <SessionPlayer view={view} paths={paths} onExit={() => undefined} />
        <Banner />
      </>,
    );
    expect(await screen.findByText('invite waits')).toBeTruthy();
    rerender(<Banner />);
    expect(await screen.findByText('invite shows')).toBeTruthy();
  });
});
