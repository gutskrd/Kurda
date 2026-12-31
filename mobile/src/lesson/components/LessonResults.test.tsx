// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// The web build until a test says otherwise; only a phone has notifications to ask about.
const device = vi.hoisted(() => ({ os: 'web' }));
vi.mock('react-native', async () => {
  // react-native-web ships no types.
  const rn = (await import('react-native-web')) as unknown as Record<string, object> & { Platform: object };
  return {
    ...rn,
    Platform: {
      ...rn.Platform,
      get OS() {
        return device.os;
      },
    },
  };
});
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../../reports/testing/netinfo'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
// A badge earned meanwhile waits on the celebration (badges/BadgeCelebrationHost.tsx).
vi.mock('@react-navigation/native', () => import('../../play/testing/navigation'));
vi.mock('../../navigation/hardwareBack', () => import('../../navigation/testing/hardwareBack'));
import type { ComponentProps } from 'react';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { Share } from 'react-native';
import { WORD_PICTURES } from '@kurda/shared';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../../reports/testing/auth';
import { notificationsStub } from '../../reports/testing/stubs';
import { deviceStore } from '../../keyboard/deviceStore';
import { OFFER_KEY } from '../../push/permission';
import { characterLayers } from '../../characters/layers';
import { sameIds } from '../../reports/testing/sameIds';
import { FakeAudio } from '../../characters/testing/audio';
import { NO_MOMENTS } from '../moments';
import type { Exercise, SessionResults } from '../types';
import { LessonResults } from './LessonResults';
import { pressBack, resetHardwareBack } from '../../navigation/testing/hardwareBack';
import { onGameFinished, type GameFinish } from '../../feedback/gameFinished';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  resetHardwareBack();
});

const results: SessionResults = {
  correct: 9,
  total: 11,
  accuracy: 0.82,
  mistakes: [],
  xpAwarded: 33,
  streak: { current: 6, longest: 9, freezes: 0, lastActiveOn: '2026-10-29', today: '2026-10-29', recent: [{ date: '2026-10-29', kind: 'learned' }] },
};

const show = (over: Partial<ComponentProps<typeof LessonResults>> = {}) =>
  renderWithProviders(<LessonResults results={results} exercises={[]} sitting={{ ms: 112_400, answers: 13 }} onDone={() => undefined} {...over} />);

describe('the results cards', () => {
  it('show the XP, the share right first time under its kind word, and how long the sitting took, each read as one card', async () => {
    show();
    expect(await screen.findByLabelText('XP earned: +33')).toBeTruthy();
    expect(screen.getByLabelText('Right first time: 82%, Solid, 9 of 11')).toBeTruthy();
    // Under ten seconds an answer counts as quick.
    expect(screen.getByLabelText('Quick: 1 min 52 s')).toBeTruthy();
    expect(await screen.findByText('33')).toBeTruthy();
    expect(screen.getByText('82%')).toBeTruthy();
    expect(screen.getByText('1:52')).toBeTruthy();
    // Once, in its band: the unseen copies its words are measured from are hidden from everyone.
    expect(screen.getByText('Solid', { ignore: '[aria-hidden="true"] *' })).toBeTruthy();
  });

  it('show the finished chapter on the way out, before anything else, and once', async () => {
    const onDone = vi.fn();
    show({ onDone, results: { ...results, chapter: { id: 'c1', number: 1, title: 'Silav', road: false } }, moments: { ...NO_MOMENTS, streakKept: true } });
    fireEvent.click(await screen.findByRole('button', { name: 'Done' }));
    expect(await screen.findByTestId('lesson-chapter')).toBeTruthy();
    fireEvent.click(screen.getByTestId('lesson-chapter-continue'));
    expect(screen.queryByTestId('lesson-chapter')).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('write a short sitting as m:ss, and call a steady one simply Time', async () => {
    show({ sitting: { ms: 7_400, answers: 1 } });
    expect(await screen.findByLabelText('Time: 0 min 7 s')).toBeTruthy();
    expect(await screen.findByText('0:07')).toBeTruthy();
  });

  it('leave the right-first-time card out when every exercise was skipped, rather than show 0%', async () => {
    show({ results: { ...results, correct: 0, total: 0, accuracy: 0 }, skipped: 4 });
    expect(await screen.findByLabelText('XP earned: +33')).toBeTruthy();
    expect(screen.queryByText('0%')).toBeNull();
    expect(screen.queryByText('Good practice')).toBeNull();
    expect(screen.getByText('You skipped 4 exercises this time. They don’t count towards your score.')).toBeTruthy();
  });

  it('leave the time out when the sitting was not measured', async () => {
    show({ sitting: null });
    expect(await screen.findByLabelText('XP earned: +33')).toBeTruthy();
    expect(screen.queryByText('Time')).toBeNull();
    expect(screen.queryByText('Quick')).toBeNull();
  });

  it('are in their final numbers at once under Reduce Motion', async () => {
    show({ sitting: { ms: 600_000, answers: 20 } });
    expect(await screen.findByText('10:00')).toBeTruthy();
    expect(screen.getByText('33')).toBeTruthy();
    expect(screen.queryByText('0:00')).toBeNull();
  });
});

describe('the garden', () => {
  it('tells what the learning day the lesson counted brings to the garden in its first week', async () => {
    show({ results: { ...results, garden: { woke: true, keepsakes: [], days: 6 } } });
    expect((await screen.findByTestId('lesson-garden-new-0')).textContent).toBe('You can now drag things to move them.');
    expect(screen.getByTestId('lesson-garden-new-1').textContent).toBe('You can now put things away in the shed.');
  });

  it('shows a child the gems the lesson paid, and nobody else a row of none', async () => {
    show({ results: { ...results, garden: { woke: false, keepsakes: [], gewher: 10 } } });
    expect((await screen.findByTestId('lesson-gems')).textContent).toBe('+10 gems');
    cleanup();
    show({ results: { ...results, garden: { woke: true, keepsakes: [] } } });
    expect(await screen.findByLabelText('XP earned: +33')).toBeTruthy();
    expect(screen.queryByTestId('lesson-gems')).toBeNull();
  });

  it('says what the oven and the mill have ready with the lesson', async () => {
    show({ results: { ...results, garden: { woke: true, keepsakes: [], made: ['bread', 'flour'] } } });
    expect((await screen.findByTestId('lesson-made-bread')).textContent).toBe('Nan is ready in your garden.');
    expect(screen.getByTestId('lesson-made-flour').textContent).toBe('Ard is ready in your garden.');
  });

  it('greets the animal the lesson brought', async () => {
    show({ results: { ...results, garden: { woke: false, keepsakes: [], came: 'hare' } } });
    expect((await screen.findByTestId('lesson-came-hare')).textContent).toBe('A hare came to visit!');
  });

  it('says a pigeon brought a postcard', async () => {
    show({ results: { ...results, garden: { woke: false, keepsakes: [], card: 'cranes' } } });
    expect((await screen.findByTestId('lesson-card')).textContent).toBe('The pigeon brought you a postcard!');
  });

  it('says any keepsake the lesson set down in the learner’s garden, and never water, which the well brings', async () => {
    show({ results: { ...results, garden: { woke: true, keepsakes: ['sunStone'] } } });
    expect((await screen.findByTestId('lesson-keepsake-sunStone')).textContent).toBe('A keepsake came to your garden: Kevirê Rojê.');
    expect(screen.queryByText(/water/i)).toBeNull();
    expect(screen.queryByText(/rain/i)).toBeNull();
    cleanup();
    // A replay, or a server without gardens: the results say nothing about it.
    show();
    await screen.findByRole('button', { name: /Continue|Next lesson|Done|Back to your path/ });
    expect(screen.queryByText(/keepsake/)).toBeNull();
  });
});

describe('the hearts kept', () => {
  const asked: Exercise[] = [
    { id: 'm1', type: 'multiple_choice', ask: 'meaning', prompt: 'Silav!', options: ['Hello!', 'No!'] },
    { id: 's1', type: 'speaking', prompt: 'Silav', modelAudioUrl: 'https://media.test/silav.wav' },
  ];
  const missed = (id: string) => ({ exerciseId: id, verdict: 'wrong' as const, correction: 'Hello!' });
  let finished: GameFinish[] = [];
  let stop: () => void = () => undefined;
  beforeEach(() => {
    finished = [];
    stop = onGameFinished((f) => finished.push(f));
  });
  afterEach(() => stop());

  it('says how many hearts a lesson kept, and that the miss taught something, read as one row, and reports nothing for it', async () => {
    show({ lesson: { id: 'l1', title: 'Greetings' }, exercises: asked, results: { ...results, hearts: { left: 2, max: 3 }, mistakes: [missed('m1')] } });
    expect(await screen.findByLabelText('Hearts kept: 2 of 3 hearts left. One mistake, one new thing learned.')).toBeTruthy();
    expect(screen.getByTestId('lesson-hearts-learned').textContent).toBe('One mistake, one new thing learned.');
    expect(screen.getByTestId('lesson-hearts-kept')).toBeTruthy();
    expect(screen.getAllByTestId(/^kept-heart-\d-full$/)).toHaveLength(2);
    expect(screen.getByTestId('kept-heart-2-empty')).toBeTruthy();
    expect(finished).toEqual([]);
  });

  it('makes keeping all three the lesson’s moment, and reports it once for the store prompt alone', async () => {
    // A missed speaking exercise never costs a heart, so it leaves the lesson flawless.
    const view = show({ lesson: { id: 'l1', title: 'Greetings' }, exercises: asked, results: { ...results, hearts: { left: 3, max: 3 }, mistakes: [missed('s1')] } });
    expect(await screen.findByText('You kept all three hearts!')).toBeTruthy();
    expect(screen.getByTestId('lesson-hearts-kept-all')).toBeTruthy();
    expect(screen.queryByTestId('lesson-hearts-learned')).toBeNull();
    expect(finished).toEqual([{ moment: 'won', lesson: true }]);
    view.rerender(<LessonResults results={{ ...results, hearts: { left: 3, max: 3 } }} exercises={asked} onDone={() => undefined} />);
    expect(finished).toHaveLength(1);
  });

  it('is no flawless lesson when a potion filled the hearts a miss had cost', async () => {
    show({ lesson: { id: 'l1', title: 'Greetings' }, exercises: asked, results: { ...results, hearts: { left: 3, max: 3 }, mistakes: [missed('m1')] } });
    expect(await screen.findByLabelText('Hearts kept: 3 of 3 hearts left. One mistake, one new thing learned.')).toBeTruthy();
    expect(screen.queryByText('You kept all three hearts!')).toBeNull();
    expect(finished).toEqual([]);
  });

  it('counts every heart lost as something learned, those a potion filled again too', async () => {
    // Two misses cost two hearts, a potion filled them, and a third miss cost one more.
    show({ lesson: { id: 'l1', title: 'Greetings' }, exercises: asked, results: { ...results, hearts: { left: 2, max: 3 }, mistakes: [missed('m1'), missed('m9'), missed('m8')] } });
    expect(await screen.findByText('3 mistakes, 3 new things learned.')).toBeTruthy();
    cleanup();
    // Hearts missing with no mistake listed still count.
    show({ lesson: { id: 'l1', title: 'Greetings' }, exercises: asked, results: { ...results, hearts: { left: 1, max: 3 }, mistakes: [] } });
    expect(await screen.findByText('2 mistakes, 2 new things learned.')).toBeTruthy();
  });

  it('leaves the row out of a session played without hearts', async () => {
    show();
    await screen.findByRole('button', { name: /Continue|Next lesson|Done|Back to your path/ });
    expect(screen.queryByTestId('lesson-hearts-kept')).toBeNull();
    expect(screen.queryByTestId('lesson-hearts-kept-all')).toBeNull();
    expect(finished).toEqual([]);
  });
});

describe('the title', () => {
  const words: Exercise[] = [
    { id: 'a', type: 'translate', newWords: [{ ku: 'silav', en: 'hello' }, { ku: 'spas', en: 'thank you' }] },
    { id: 'b', type: 'multiple_choice', newWords: [{ ku: 'Silav', en: 'hi' }] },
    { id: 'c', type: 'translate' },
  ];

  it('says how it went', async () => {
    show({ moments: { ...NO_MOMENTS, perfect: true }, results: { ...results, accuracy: 1, correct: 11 } });
    expect(await screen.findByRole('heading', { name: 'Perfect lesson!' })).toBeTruthy();
    expect(screen.getByText('Every answer right the first time.')).toBeTruthy();
    cleanup();

    show();
    expect(await screen.findByRole('heading', { name: 'Great work!' })).toBeTruthy();
    cleanup();

    // A lesson that went badly is still a lesson done.
    show({ lesson: { id: 'l1', title: null }, results: { ...results, accuracy: 0.5, correct: 5 } });
    expect(await screen.findByRole('heading', { name: 'Lesson finished' })).toBeTruthy();
    cleanup();

    // Practice finishes as the review it was.
    show({ results: { ...results, accuracy: 0.5, correct: 5 } });
    expect(await screen.findByRole('heading', { name: 'Review finished' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Lesson finished' })).toBeNull();
  });

  it('says under it how many new words a first finish brought in, each counted once, as the website does', async () => {
    show({ lesson: { id: 'l1', title: null }, exercises: words, moments: { ...NO_MOMENTS, perfect: true }, results: { ...results, accuracy: 1, correct: 11, firstCompletion: true } });
    expect(await screen.findByRole('heading', { name: 'Perfect lesson!' })).toBeTruthy();
    expect(screen.getByText('2 new words in this lesson.')).toBeTruthy();
    expect(screen.queryByText('Every answer right the first time.')).toBeNull();
    cleanup();

    show({ lesson: { id: 'l1', title: null }, exercises: [words[1]!], results: { ...results, firstCompletion: true } });
    expect(await screen.findByText('One new word in this lesson.')).toBeTruthy();
  });

  it('calls nothing new on a replay or a review, and leaves the line out when there is nothing to say', async () => {
    show({ lesson: { id: 'l1', title: null }, exercises: words, results: { ...results, firstCompletion: false } });
    expect(await screen.findByRole('heading', { name: 'Great work!' })).toBeTruthy();
    expect(screen.queryByText(/new word/)).toBeNull();
    expect(screen.queryByText('Every answer right the first time.')).toBeNull();
    cleanup();

    show({ exercises: words, results: { ...results, firstCompletion: true } });
    expect(await screen.findByRole('heading', { name: 'Great work!' })).toBeTruthy();
    expect(screen.queryByText(/new word/)).toBeNull();
  });
});

describe('Hevalo', () => {
  it('puts his head in at the window over the results, his head and neck and never the whole deer', async () => {
    show();
    expect(await screen.findByTestId('hevalo-window')).toBeTruthy();
    const drawn = [...document.querySelectorAll('svg[data-markup]')].map((el) => el.getAttribute('data-markup'));
    expect(drawn).toContain(sameIds(characterLayers('hevalo', 'head')).body);
    expect(drawn).not.toContain(sameIds(characterLayers('hevalo', 'full')).body);
  });
});

describe('the way on', () => {
  const moved = { id: 'q:xp', kind: 'xp', target: 40, chest: 'rare', from: 0, to: 33, claimable: false } as const;
  const finished = { id: 'q:streak', kind: 'streak', target: 1, chest: 'common', from: 0, to: 1, claimable: true } as const;

  it('passes the streak’s moment once on the way to the next lesson, and a quest that only moved opens no page', async () => {
    const onNext = vi.fn();
    show({
      moments: { ...NO_MOMENTS, streakKept: true },
      results: { ...results, quests: [moved] },
      next: { lessonId: 'l2', title: 'Malbat' },
      onNext,
    });
    const next = await screen.findByRole('button', { name: 'Next lesson' });
    expect(screen.queryByTestId('lesson-chest')).toBeNull();
    fireEvent.click(next);

    // The streak on its card (the flame screen is for growth days, and day six is not one).
    expect(await screen.findByRole('heading', { name: '6 day streak' })).toBeTruthy();
    expect(screen.queryByTestId('lesson-streak-flame')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onNext).toHaveBeenCalledWith('l2');
  });

  it('keeps the chest of a quest it finished among the results, to open there and come back to them', async () => {
    testAuth.client = fakeClient({
      'POST /me/quests/q%3Astreak/claim': ok({ questId: 'q:streak', tier: 'common', currency: 'zer', amount: 12, balance: 52, earnsZer: true }),
    });
    const onDone = vi.fn();
    show({ results: { ...results, quests: [moved, finished] }, onDone });
    expect(await screen.findByText('Quest complete!')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open chest' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open the chest' }));
    expect(await screen.findByRole('heading', { name: '+12 Zêr' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('Chest opened')).toBeTruthy();
    expect(screen.queryByTestId('quest-chest')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open chest' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('goes straight on past a chest nobody opened', async () => {
    const onDone = vi.fn();
    show({ results: { ...results, quests: [finished] }, onDone });
    expect(await screen.findByRole('button', { name: 'Open chest' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('closes a shut chest by the phone’s back, and stays on the results', async () => {
    const onDone = vi.fn();
    show({ results: { ...results, quests: [finished] }, onDone });
    fireEvent.click(await screen.findByRole('button', { name: 'Open chest' }));
    expect(await screen.findByTestId('quest-chest')).toBeTruthy();
    act(() => void pressBack());
    expect(screen.queryByTestId('quest-chest')).toBeNull();
    expect(screen.getByRole('button', { name: 'Open chest' })).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('leaves by the phone’s back as Done does, by way of the streak’s moment', async () => {
    const onDone = vi.fn();
    show({ moments: { ...NO_MOMENTS, streakKept: true }, onDone });
    await screen.findByRole('button', { name: 'Done' });
    act(() => void pressBack());
    expect(await screen.findByRole('heading', { name: '6 day streak' })).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    act(() => void pressBack());
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('never shows a child a quest’s chest, since a child’s profile has none to open', async () => {
    const who = testAuth.user;
    testAuth.user = { ...who, kind: 'child' };
    try {
      show({ results: { ...results, quests: [finished] } });
      expect(await screen.findByRole('button', { name: 'Done' })).toBeTruthy();
      expect(screen.queryByTestId('lesson-chest')).toBeNull();
    } finally {
      testAuth.user = who;
    }
  });

  it('goes straight on when the lesson kept no streak', async () => {
    const onNext = vi.fn();
    show({ next: { lessonId: 'l2', title: 'Malbat' }, onNext });
    fireEvent.click(await screen.findByRole('button', { name: 'Next lesson' }));
    expect(onNext).toHaveBeenCalledWith('l2');
    expect(screen.queryByTestId('lesson-streak-flame')).toBeNull();
  });

  // The screen before the notification question is the last moment, with one button, never a card among the results.
  describe('by way of the phone’s question about notifications', () => {
    const TITLE = 'Notifications from Hevalo';
    /** Lets the results' requests settle: the phone's answer, the record, the account's age. */
    const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

    beforeEach(async () => {
      device.os = 'ios';
      // The phone remembers the screen was shown and would not show it again that week.
      await deviceStore.remove(OFFER_KEY);
      notificationsStub.permission = { status: 'undetermined', granted: false, canAskAgain: true };
      notificationsStub.afterRequest = { status: 'granted', granted: true, canAskAgain: true };
      notificationsStub.requests = 0;
      notificationsStub.failRequest = false;
      notificationsStub.prompt = null;
      testAuth.client = fakeClient({ 'GET /me': ok({ user: { minor: false } }) });
    });
    afterEach(() => {
      device.os = 'web';
      testAuth.client = fakeClient();
    });

    it('comes last, after the streak, and the way on is taken when the phone is answered no', async () => {
      notificationsStub.afterRequest = { status: 'denied', granted: false, canAskAgain: false };
      const onNext = vi.fn();
      show({
        offerReminders: true,
        moments: { ...NO_MOMENTS, streakKept: true },
        next: { lessonId: 'l2', title: 'Malbat' },
        onNext,
      });
      // The results say nothing about it: no card, no "Allow", no "Not now" beside the ways on.
      const next = await screen.findByRole('button', { name: 'Next lesson' });
      await settle();
      expect(screen.queryByText(TITLE)).toBeNull();
      expect(screen.queryByRole('button', { name: /allow|not now/i })).toBeNull();

      fireEvent.click(next);
      expect(await screen.findByRole('heading', { name: '6 day streak' })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

      // The screen before the phone's question: one button, and nothing asked until it is pressed.
      expect(await screen.findByRole('heading', { name: TITLE })).toBeTruthy();
      expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Continue']);
      expect(notificationsStub.requests).toBe(0);
      expect(onNext).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
      await settle();
      expect(notificationsStub.requests).toBe(1);
      expect(onNext).toHaveBeenCalledTimes(1);
      expect(onNext).toHaveBeenCalledWith('l2');
    });

    it('is the one moment on the way when the lesson kept no streak, and goes on when the phone is answered yes', async () => {
      const onDone = vi.fn();
      show({ offerReminders: true, onDone });
      const done = await screen.findByRole('button', { name: 'Done' });
      await settle();
      fireEvent.click(done);
      expect(await screen.findByRole('heading', { name: TITLE })).toBeTruthy();
      expect(onDone).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
      await settle();
      expect(notificationsStub.requests).toBe(1);
      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it('does not follow practice, nor a lesson on a phone that has already answered', async () => {
      const practice = vi.fn();
      show({ onDone: practice });
      const done = await screen.findByRole('button', { name: 'Done' });
      await settle();
      fireEvent.click(done);
      expect(practice).toHaveBeenCalledTimes(1);
      expect(screen.queryByText(TITLE)).toBeNull();
      cleanup();

      notificationsStub.permission = { status: 'denied', granted: false, canAskAgain: false };
      const answered = vi.fn();
      show({ offerReminders: true, onDone: answered });
      const again = await screen.findByRole('button', { name: 'Done' });
      await settle();
      fireEvent.click(again);
      expect(answered).toHaveBeenCalledTimes(1);
      expect(screen.queryByText(TITLE)).toBeNull();
      expect(notificationsStub.requests).toBe(0);
    });

    it('keeps nobody waiting to find out: a way on taken before the phone has said goes straight on', async () => {
      // The account's age is still loading.
      testAuth.client = fakeClient({ 'GET /me': () => new Promise(() => undefined) });
      const onDone = vi.fn();
      show({ offerReminders: true, onDone });
      fireEvent.click(await screen.findByRole('button', { name: 'Done' }));
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(screen.queryByText(TITLE)).toBeNull();
    });
  });
});

// A guest's lesson ends on the offer to keep it with an account on the days it is due, after the lesson's own moments.
describe('a guest’s offer to save their progress', () => {
  const TITLE = 'Keep what you’ve learned';
  const account = testAuth.user;
  const lesson = { id: 'l1', title: 'Silav' };
  /** Lets the phone say whether this guest has seen the offer. */
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

  beforeEach(async () => {
    testAuth.user = { ...account, id: 'g1', guest: true };
    await deviceStore.remove('hevalo_save_offer_v1:g1');
  });
  afterEach(() => {
    testAuth.user = account;
  });

  it('follows the streak’s moment, offers the account form, and goes on quietly from Not now', async () => {
    const onSave = vi.fn();
    const onDone = vi.fn();
    show({ lesson, moments: { ...NO_MOMENTS, streakKept: true }, onSave, onDone });
    const done = await screen.findByRole('button', { name: 'Done' });
    await settle();
    // Nothing of it among the results themselves.
    expect(screen.queryByText(TITLE)).toBeNull();
    fireEvent.click(done);
    expect(await screen.findByRole('heading', { name: '6 day streak' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('heading', { name: TITLE })).toBeTruthy();
    // What is at stake, by name.
    expect(screen.getByText('Your 6-day streak and everything you’ve learned live only on this phone. A free account keeps them safe.')).toBeTruthy();
    expect(screen.getByText('Keep your progress on every device')).toBeTruthy();
    expect(screen.getByText('Play and chat with friends')).toBeTruthy();
    // Two ways on and nothing to buy.
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Save my progress', 'Not now']);
    expect(screen.queryByText(/Hevalo\+/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Save my progress' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('comes back on a later learning day, three times at most and never twice in a day, and the phone’s back is Not now', async () => {
    vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
    try {
      /** Finishes a lesson on the given day and says whether the offer followed it. */
      const finish = async (day: string): Promise<boolean> => {
        vi.setSystemTime(new Date(`${day}T18:00:00`));
        const onDone = vi.fn();
        show({ lesson, onSave: () => undefined, onDone });
        const done = await screen.findByRole('button', { name: 'Done' });
        await settle();
        fireEvent.click(done);
        await settle();
        const offered = screen.queryByRole('heading', { name: TITLE }) !== null;
        if (offered) act(() => void pressBack());
        expect(onDone).toHaveBeenCalledTimes(1);
        cleanup();
        return offered;
      };
      const days = ['2026-11-02', '2026-11-02', '2026-11-03', '2026-11-05', '2026-11-05', '2026-11-06'];
      const offered: boolean[] = [];
      for (const day of days) offered.push(await finish(day));
      expect(offered).toEqual([true, false, true, true, false, false]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the first offer’s own words before there is a streak to name', async () => {
    show({ lesson, results: { ...results, streak: { ...results.streak, current: 1 } }, onSave: () => undefined });
    const done = await screen.findByRole('button', { name: 'Done' });
    await settle();
    fireEvent.click(done);
    expect(await screen.findByText('Make a free account and this lesson and your streak come with you. It takes a minute.')).toBeTruthy();
  });

  it('never follows an account’s lesson, practice, or a lesson with no way to the form', async () => {
    const cases: Array<{ guest: boolean; over: Partial<ComponentProps<typeof LessonResults>> }> = [
      { guest: false, over: { lesson, onSave: () => undefined } },
      { guest: true, over: { lesson: null, onSave: () => undefined } },
      { guest: true, over: { lesson } },
    ];
    for (const { guest, over } of cases) {
      testAuth.user = { ...account, id: 'g1', guest };
      const onDone = vi.fn();
      show({ ...over, onDone });
      const done = await screen.findByRole('button', { name: 'Done' });
      await settle();
      fireEvent.click(done);
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(screen.queryByText(TITLE)).toBeNull();
      cleanup();
    }
  });
});

describe('the mistakes', () => {
  // An answer is isolated from its line, so it keeps its own direction within text of the other direction.
  const isolated = (answer: string): string => `\u2068${answer}\u2069`;

  // The server names a picture by its catalogue id, which is not always what it shows ("ewe" is a sheep).
  it('name a missed picture by what it shows', async () => {
    const [id, picture] = Object.entries(WORD_PICTURES).find(([key, p]) => key !== p.en)!;
    show({
      results: { ...results, mistakes: [{ exerciseId: 'p1', verdict: 'wrong', prompt: picture.ku, correction: id }, { exerciseId: 'm1', verdict: 'wrong', prompt: 'Silav!', correction: 'Hello!' }] },
      exercises: [
        { id: 'p1', type: 'multiple_choice', ask: 'picture', prompt: picture.ku, options: [id, 'apple'] },
        { id: 'm1', type: 'multiple_choice', ask: 'meaning', prompt: 'Silav!', options: ['Hello!', 'No!'] },
      ],
    });
    expect(await screen.findByText(isolated(picture.en))).toBeTruthy();
    expect(screen.queryByText(isolated(id))).toBeNull();
    expect(screen.getByText(isolated('Hello!'))).toBeTruthy();
  });

  // A listening item asks with a sound and no words, so its answer needs the clip beside it.
  it('put a missed listening clip beside its answer, to be heard again', async () => {
    FakeAudio.made = [];
    vi.stubGlobal('Audio', FakeAudio);
    try {
      const clip = 'https://media.test/birci.mp3';
      show({
        results: { ...results, mistakes: [{ exerciseId: 'l1', verdict: 'wrong', correction: 'Tu birçî yî?' }, { exerciseId: 'm1', verdict: 'wrong', prompt: 'Silav!', correction: 'Hello!' }] },
        exercises: [
          { id: 'l1', type: 'listening', ask: 'hear', audioUrl: clip, bank: ['Tu', 'birçî', 'yî?', 'germ'] },
          { id: 'm1', type: 'multiple_choice', ask: 'meaning', prompt: 'Silav!', options: ['Hello!', 'No!'] },
        ],
      });
      expect(await screen.findByText(isolated('Tu birçî yî?'))).toBeTruthy();
      // One clip, beside the listening answer and not the one asked in words.
      const hear = screen.getAllByRole('button', { name: 'Play audio' });
      expect(hear).toHaveLength(1);
      fireEvent.click(hear[0]!);
      expect(FakeAudio.of(clip)?.paused).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// The lesson's name, an apple at the end of the line, and the lesson's address, with nothing about who shares; reviews have none.
describe('sharing the lesson', () => {
  const asked = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'].map((id) => ({ id, type: 'multiple_choice' as const }));
  // Six asked, the third missed the first time.
  const went: SessionResults = { ...results, correct: 5, total: 6, accuracy: 5 / 6, mistakes: [{ exerciseId: 'e3', verdict: 'wrong' }] };
  const lesson = { id: 'l1', title: 'Hello!' };
  const sheet = () => vi.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
  const said = (share: ReturnType<typeof sheet>): string => (share.mock.calls[0]?.[0] as { message: string } | undefined)?.message ?? '';

  afterEach(() => vi.restoreAllMocks());

  it('shares the lesson by its name, with the lesson’s own address under it', async () => {
    const share = sheet();
    show({ results: went, exercises: asked, lesson });
    fireEvent.click(await screen.findByRole('button', { name: 'Share' }));
    expect(share).toHaveBeenCalledTimes(1);
    expect(share.mock.calls[0]?.[0]).toEqual({ message: 'Look, I just finished “Hello!” in Kurdish! Come learn with me on Hevalo 🍎\nhttps://hevalo.app/win/lesson?l=en' });
  });

  it('stands in the corner of the page, once, and leaves the foot to the ways on', async () => {
    show({ results: went, exercises: asked, lesson, next: { lessonId: 'l2', title: 'Malbat' }, onNext: () => undefined, onPath: () => undefined });
    const share = await screen.findByRole('button', { name: 'Share' });
    expect(screen.getAllByRole('button', { name: 'Share' })).toHaveLength(1);
    const back = screen.getByRole('button', { name: 'Back to your path' });
    const onward = screen.getByRole('button', { name: 'Next lesson' });
    expect(back.parentElement).toBe(onward.parentElement);
    expect(onward.parentElement!.contains(share)).toBe(false);
    expect(share.compareDocumentPosition(onward) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Nothing comes after the way on in the bar.
    expect(onward.parentElement!.lastElementChild).toBe(onward);
  });

  it('shares nothing that says whose lesson it was', async () => {
    const share = sheet();
    show({ results: went, exercises: asked, lesson });
    fireEvent.click(await screen.findByRole('button', { name: 'Share' }));
    const text = said(share);
    expect(text.length).toBeGreaterThan(0);
    const who = testAuth.user;
    for (const theirs of [who.username, who.email, '/users/', '/profile', '@']) expect(text, theirs).not.toContain(theirs);
    // One address: the page of a finished lesson, which is about nobody.
    expect(text.match(/https?:\/\/\S+/g)).toEqual(['https://hevalo.app/win/lesson?l=en']);
  });

  it('says a Kurdish lesson when it has no name to give, and nothing of how the lesson went', async () => {
    const share = sheet();
    show({ results: { ...went, correct: 4, total: 5, accuracy: 0.8 }, exercises: asked, skipped: 1, lesson: { id: 'l1', title: null } });
    fireEvent.click(await screen.findByRole('button', { name: 'Share' }));
    expect(said(share)).toBe('Look, I just finished a Kurdish lesson! Come learn with me on Hevalo 🍎\nhttps://hevalo.app/win/lesson?l=en');
  });

  it('is no way on: sharing opens neither the streak’s moment nor anything after it', async () => {
    sheet();
    const onDone = vi.fn();
    show({ results: went, exercises: asked, lesson, moments: { ...NO_MOMENTS, streakKept: true }, onDone });
    fireEvent.click(await screen.findByRole('button', { name: 'Share' }));
    expect(screen.queryByTestId('lesson-streak-day')).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
    // The results remain, with their way on.
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
  });

  it('offers no Share on a review: practice is not a lesson finished', async () => {
    show({ results: went, exercises: asked });
    await screen.findByRole('button', { name: 'Done' });
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
  });
});
