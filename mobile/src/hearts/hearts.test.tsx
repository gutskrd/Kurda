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
vi.mock('../navigation/hardwareBack', () => import('../navigation/testing/hardwareBack'));
vi.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: vi.fn(), goBack: vi.fn(), addListener: () => () => undefined, isFocused: () => true }),
  useFocusEffect: (run: () => void | (() => void)) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useEffect } = require('react') as typeof import('react');
    useEffect(() => run(), [run]);
  },
}));
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { POTION_GEWHER } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import type { ApiResult } from '../api/types';
import { SessionPlayer } from '../lesson/LessonPlayerScreen';
import type { SessionPaths } from '../lesson/transport';
import type { SessionView } from '../lesson/types';
import { onSound, resetSounds } from '../feedback/sounds';
import { onHaptic, resetHaptics, type HapticEvent } from '../feedback/haptics';
import { pressBack, resetHardwareBack } from '../navigation/testing/hardwareBack';

patchReactNativeWeb({ reduceMotion: true });
// The one-time word by the hearts is seen once per phone; each test but its own starts with it seen.
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('hevalo:hearts:hinted', '1');
});
afterEach(() => {
  cleanup();
  resetHardwareBack();
});

const paths: SessionPaths = {
  answers: (id) => `/sessions/${id}/answers`,
  retry: (id) => `/sessions/${id}/retry`,
  complete: (id) => `/sessions/${id}/complete`,
  potion: (id) => `/sessions/${id}/potion`,
  restart: (id) => `/sessions/${id}/restart`,
};
const standing = { 'GET /me': ok({ user: { skipSpeaking: false } }), 'GET /me/daily-goal': ok({ completed: false }) };

/** Greeted right earlier in the session, then water and bread still to come. */
const lesson = (over: Partial<SessionView> = {}): SessionView => ({
  sessionId: 's1',
  lessonId: 'l1',
  expiresAt: '2999-01-01T00:00:00Z',
  completed: false,
  answered: { hi: { verdict: 'correct', accepted: true } },
  exercises: [
    { id: 'hi', type: 'multiple_choice', prompt: 'Hello?', options: ['silav', 'nan'], position: 1 },
    { id: 'mc', type: 'multiple_choice', prompt: 'Water?', options: ['av', 'nan'], position: 2 },
    { id: 'mc2', type: 'multiple_choice', prompt: 'Bread?', options: ['av', 'nan'], position: 3 },
  ],
  hearts: { left: 1, max: 3 },
  potions: 2,
  ...over,
});
const lastMiss = ok({ verdict: 'wrong', accepted: false, correction: 'av', duplicate: false, hearts: { left: 0, max: 3 } });

function play(view: SessionView, onExit = vi.fn()) {
  renderWithProviders(<SessionPlayer view={view} paths={paths} onExit={onExit} />);
  return onExit;
}

/** Misses the water with the last heart and goes on to the sheet that follows. */
async function runOut(): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole('radio', { name: 'nan' }));
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(await screen.findByText('That was your last heart.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  return screen.findByTestId('lesson-out');
}

describe('the hearts in the lesson’s bar', () => {
  it('are one button named by how many are left, opening what hearts are and the potions held', async () => {
    testAuth.client = fakeClient(standing);
    play(lesson({ hearts: { left: 2, max: 3 } }));
    const hearts = await screen.findByRole('button', { name: '2 of 3 hearts left' });
    expect(screen.getAllByTestId(/^lesson-heart-\d-full$/)).toHaveLength(2);
    expect(screen.getByTestId('lesson-heart-2-empty')).toBeTruthy();
    fireEvent.click(hearts);
    const sheet = await screen.findByTestId('lesson-hearts-sheet');
    expect(
      within(sheet).getByText(
        'Each lesson starts with three hearts. A wrong first answer costs one; second tries and speaking never do. If they run out, drink a potion or try again for free.',
      ),
    ).toBeTruthy();
    expect(within(sheet).getByLabelText('Your potions, 2')).toBeTruthy();
  });

  it('are not there in a session played without them', async () => {
    testAuth.client = fakeClient(standing);
    play(lesson({ hearts: undefined, potions: undefined }));
    expect(await screen.findByText('Water?')).toBeTruthy();
    expect(screen.queryByTestId('lesson-hearts')).toBeNull();
  });

  it('say what they are with the first one that goes, once per phone, and not over the question as a lesson opens', async () => {
    const said = 'Three hearts each lesson. A wrong first answer costs one.';
    localStorage.clear();
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': ok({ verdict: 'wrong', accepted: false, correction: 'av', duplicate: false, hearts: { left: 2, max: 3 } }) });
    play(lesson({ hearts: { left: 3, max: 3 } }));
    expect(await screen.findByText('Water?')).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(said)).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'nan' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText(said)).toBeTruthy();
    cleanup();
    play(lesson({ hearts: { left: 2, max: 3 } }));
    expect(await screen.findByText('Water?')).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(said)).toBeNull();
  });
});

describe('a miss that costs a heart', () => {
  const FUN = ['Mistakes are how words stick.', 'Now you’ll remember this one.', 'Every slip teaches you something.', 'Even Hevalo trips over a word now and then.'];
  const funShown = () => FUN.filter((line) => screen.queryByText(line) !== null);
  /** Every first answer wrong, a heart gone with each while the lesson has them. */
  const allWrong = (hearts: boolean) => {
    let left = 3;
    return () => ok({ verdict: 'wrong', accepted: false, correction: 'av', duplicate: false, ...(hearts ? { hearts: { left: --left, max: 3 } } : {}) });
  };
  const miss = async (prompt: string) => {
    expect(await screen.findByText(prompt)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'nan' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await screen.findByRole('button', { name: 'Continue' });
  };

  it('says one line under the verdict: that the question comes back, then a light word, never the same twice in a row', async () => {
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': allWrong(true) });
    play(lesson({ hearts: { left: 3, max: 3 } }));
    await miss('Water?');
    expect(screen.getByText('This one will come back in a moment.')).toBeTruthy();
    expect(funShown()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await miss('Bread?');
    expect(funShown()).toEqual(['Mistakes are how words stick.']);
    expect(screen.queryByText('This one will come back in a moment.')).toBeNull();
  });

  it('says what hearts are under the first miss that costs one on this phone, and never again', async () => {
    localStorage.removeItem('hevalo:hearts:hinted');
    const about = 'Three hearts each lesson. A wrong first answer costs one.';
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': allWrong(true) });
    play(lesson({ hearts: { left: 3, max: 3 } }));
    await miss('Water?');
    expect(within(screen.getByTestId('lesson-verdict')).getByText(about)).toBeTruthy();
    expect(screen.queryByText('This one will come back in a moment.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await miss('Bread?');
    expect(screen.queryByText(about)).toBeNull();
    expect(localStorage.getItem('hevalo:hearts:hinted')).toBe('1');
  });

  it('says only that it was the last heart when the miss spends it', async () => {
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': lastMiss });
    play(lesson());
    await miss('Water?');
    expect(screen.getByText('That was your last heart.')).toBeTruthy();
    expect(funShown()).toEqual([]);
  });

  it('says the same in a lesson played without hearts, but not after a second try', async () => {
    let answers = 0;
    const client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': () =>
        ++answers === 1
          ? ok({ verdict: 'wrong', accepted: false, correction: 'av', duplicate: false })
          : ok({ verdict: 'correct', accepted: true, duplicate: false }),
      'POST /sessions/s1/retry': ok({ verdict: 'wrong', accepted: false, correction: 'av' }),
    });
    testAuth.client = client;
    play(lesson({ hearts: undefined, potions: undefined }));
    await miss('Water?');
    expect(screen.getByText('This one will come back in a moment.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Bread?')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'av' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    // The water comes back once; missing it again costs nothing, so nothing light is said.
    await miss('Water?');
    expect(client.calls.filter((c) => c.path === '/sessions/s1/retry')).toHaveLength(1);
    expect(funShown()).toEqual([]);
  });
});

describe('out of hearts', () => {
  it('says what was got right, then offers the potion held, and waits there rather than going on', async () => {
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': lastMiss });
    play(lesson());
    const sheet = await runOut();
    expect(within(sheet).getByText('You got 1 right, and every miss taught you something.')).toBeTruthy();
    expect(within(sheet).getByText('Out of hearts')).toBeTruthy();
    expect(within(sheet).getAllByTestId(/^out-heart-\d-empty$/)).toHaveLength(3);
    const potion = within(sheet).getByRole('button', { name: 'Drink, Potion, Fills your hearts again, 2 left' });
    expect(potion.getAttribute('aria-disabled')).not.toBe('true');
    expect(within(sheet).getByRole('button', { name: 'Try again' })).toBeTruthy();
    // The next exercise waits behind the sheet.
    expect(screen.queryByText('Bread?')).toBeNull();
  });

  it('says every miss taught something when none was right', async () => {
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': lastMiss });
    play(lesson({ answered: {} }));
    const sheet = await runOut();
    expect(within(sheet).getByText('Every miss taught you something.')).toBeTruthy();
    expect(within(sheet).queryByText(/right, and every miss/)).toBeNull();
  });

  it('keeps Leave lesson apart and quiet below Try again, with its way-out mark', async () => {
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': lastMiss });
    play(lesson());
    const sheet = await runOut();
    const again = within(sheet).getByRole('button', { name: 'Try again' });
    const leave = within(sheet).getByTestId('out-leave');
    expect(leave.textContent).toBe('Leave lesson');
    expect(leave.querySelector('svg')).toBeTruthy();
    // Below Try again in the sheet's order, and a separate control rather than part of it.
    expect(again.compareDocumentPosition(leave) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(again.contains(leave)).toBe(false);
  });

  it('with no potion, says where they are found and leads with Try again', async () => {
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': lastMiss });
    play(lesson({ potions: 0 }));
    const sheet = await runOut();
    expect(within(sheet).getByText('Found in brass and gold quest chests, and bought with gems.')).toBeTruthy();
    const potion = within(sheet).getByTestId('out-potion');
    expect(potion.getAttribute('aria-disabled')).toBe('true');
    expect(within(sheet).getByText('None left')).toBeTruthy();
    fireEvent.click(potion);
    expect(testAuth.client.post).not.toHaveBeenCalledWith('/sessions/s1/potion', expect.anything());
  });

  it('with no potion, buys one for gems, and the card is ready to drink', async () => {
    const client = fakeClient({ ...standing, 'POST /sessions/s1/answers': lastMiss, 'POST /me/potions/buy': ok({ potions: 1, gewher: 40 }) });
    testAuth.client = client;
    play(lesson({ potions: 0 }));
    const sheet = await runOut();
    fireEvent.click(within(sheet).getByRole('button', { name: `Buy one for ${POTION_GEWHER} gems` }));
    expect(await within(sheet).findByRole('button', { name: 'Drink, Potion, Fills your hearts again, 1 left' })).toBeTruthy();
    expect(within(sheet).queryByTestId('out-buy')).toBeNull();
    expect(client.post).toHaveBeenCalledWith('/me/potions/buy', { requestId: expect.any(String) });
  });

  it('says where more gems come from when there are too few for a potion', async () => {
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': lastMiss, 'POST /me/potions/buy': fail({ code: 'INSUFFICIENT_FUNDS', status: 402 }) });
    play(lesson({ potions: 0 }));
    const sheet = await runOut();
    fireEvent.click(within(sheet).getByRole('button', { name: `Buy one for ${POTION_GEWHER} gems` }));
    expect(await within(sheet).findByText('Not enough gems yet. Quest chests, the daily reward and your garden bring more.')).toBeTruthy();
    expect(within(sheet).getByTestId('out-potion').getAttribute('aria-disabled')).toBe('true');
  });

  it('reads the potions held when the session did not bring them', async () => {
    const client = fakeClient({ ...standing, 'POST /sessions/s1/answers': lastMiss, 'GET /me/potions': ok({ potions: 3 }) });
    testAuth.client = client;
    play(lesson({ potions: undefined }));
    const sheet = await runOut();
    expect(await within(sheet).findByRole('button', { name: 'Drink, Potion, Fills your hearts again, 3 left' })).toBeTruthy();
  });

  it('comes when the server says the hearts ran out, though the phone counted one left', async () => {
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': fail({ code: 'OUT_OF_HEARTS', status: 409 }) });
    play(lesson({ hearts: { left: 2, max: 3 } }));
    fireEvent.click(await screen.findByRole('radio', { name: 'nan' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByTestId('lesson-out')).toBeTruthy();
    expect(screen.getByRole('button', { name: '0 of 3 hearts left' })).toBeTruthy();
  });

  it('leaves the lesson from Leave lesson and from the phone’s back', async () => {
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': lastMiss });
    const onExit = play(lesson());
    const sheet = await runOut();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Leave lesson' }));
    expect(onExit).toHaveBeenCalledTimes(1);
    pressBack();
    expect(onExit).toHaveBeenCalledTimes(2);
  });
});

describe('drinking a potion', () => {
  it('sends one request however often it is tapped, fills the hearts with the potion’s chime, and goes on from there', async () => {
    resetSounds();
    const heard: string[] = [];
    const felt: HapticEvent[] = [];
    const stopSound = onSound((f) => heard.push(f));
    const stopHaptic = onHaptic((e) => felt.push(e));
    try {
      let answer: (r: ApiResult<unknown>) => void = () => undefined;
      const client = fakeClient({
        ...standing,
        'POST /sessions/s1/answers': lastMiss,
        'POST /sessions/s1/potion': () => new Promise<ApiResult<unknown>>((r) => (answer = r)),
      });
      testAuth.client = client;
      play(lesson());
      const sheet = await runOut();
      // A person reads the sheet before drinking, so the taps and chimes that brought them here no longer count against its own.
      resetHaptics();
      resetSounds();
      const potion = within(sheet).getByTestId('out-potion');
      fireEvent.click(potion);
      fireEvent.click(potion);
      fireEvent.click(potion);
      const drinks = client.calls.filter((c) => c.path === '/sessions/s1/potion');
      expect(drinks).toEqual([{ method: 'POST', path: '/sessions/s1/potion', body: { left: 0 } }]);

      answer(ok({ hearts: { left: 3, max: 3 }, potions: 1 }));
      expect(await screen.findByTestId('out-flask-drinking')).toBeTruthy();
      await waitFor(() => expect(heard).toContain('potion'));
      expect(await screen.findByText('Bread?', {}, { timeout: 3000 })).toBeTruthy();
      expect(screen.getByRole('button', { name: '3 of 3 hearts left' })).toBeTruthy();
      expect(felt.filter((e) => e === 'tap')).toHaveLength(3);
      expect(felt).toContain('correct');
      expect(client.calls.filter((c) => c.path === '/sessions/s1/potion')).toHaveLength(1);
    } finally {
      stopSound();
      stopHaptic();
    }
  });

  it('says quietly when it did not work, and can be tried again', async () => {
    const client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': lastMiss,
      'POST /sessions/s1/potion': fail({ code: 'NO_POTION', status: 409 }),
      'GET /me/potions': ok({ potions: 2 }),
    });
    testAuth.client = client;
    play(lesson());
    const sheet = await runOut();
    fireEvent.click(within(sheet).getByTestId('out-potion'));
    expect(await within(sheet).findByText('That potion didn’t work. Tap the potion again.')).toBeTruthy();
    // The note asks for the potion again, so the only Try again on the sheet is the button that starts over.
    expect(within(sheet).getAllByText(/Try again/)).toHaveLength(1);
    fireEvent.click(within(sheet).getByTestId('out-potion'));
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/sessions/s1/potion')).toHaveLength(2));
    expect(screen.queryByText('Bread?')).toBeNull();
  });
});

describe('trying again', () => {
  it('plays a fresh session from its start with every heart', async () => {
    const fresh = lesson({ sessionId: 's2', answered: {}, hearts: { left: 3, max: 3 }, potions: 2 });
    const client = fakeClient({
      ...standing,
      'POST /sessions/s1/answers': lastMiss,
      'POST /sessions/s1/restart': ok(fresh),
      'POST /sessions/s2/answers': ok({ verdict: 'correct', accepted: true, duplicate: false, hearts: { left: 3, max: 3 } }),
    });
    testAuth.client = client;
    play(lesson());
    const sheet = await runOut();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Try again' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Hello?')).toBeTruthy();
    expect(screen.getByRole('button', { name: '3 of 3 hearts left' })).toBeTruthy();
    expect(client.calls.filter((c) => c.path === '/sessions/s1/restart')).toHaveLength(1);
    fireEvent.click(screen.getByRole('radio', { name: 'silav' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await waitFor(() => expect(client.calls.some((c) => c.path === '/sessions/s2/answers')).toBe(true));
  });

  it('says so when the fresh session does not come, and stays on the sheet', async () => {
    testAuth.client = fakeClient({ ...standing, 'POST /sessions/s1/answers': lastMiss, 'POST /sessions/s1/restart': { ok: false, error: { kind: 'network', message: 'offline' } } });
    play(lesson());
    const sheet = await runOut();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(within(sheet).queryAllByText(/offline|connection/i).length).toBeGreaterThan(0));
    expect(screen.getByTestId('lesson-out')).toBeTruthy();
  });
});
