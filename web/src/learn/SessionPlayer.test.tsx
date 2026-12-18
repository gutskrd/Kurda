import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import type { DeliveredExercise, PlayableSession } from '@kurda/shared';
import { renderApp, jsonResponse } from '../test/utils';
import { LESSON_PATHS, PRACTICE_PATHS, SessionPlayer, type SessionPaths } from './SessionPlayer';
import { PATTERNS, resetHaptics } from '../lib/haptics';
import { soundPlayer } from '../lib/sound';

// What the lesson player asks of the site's one celebration: a badge waits while the questions are up.
// Results' own moments hold too, so only the player's calls are kept.
const celebration = vi.hoisted(() => ({ holds: [] as boolean[] }));
vi.mock('../ranks/Celebration', async (actual) => {
  const real = await actual<typeof import('../ranks/Celebration')>();
  return {
    ...real,
    useCelebrationHold: (active: boolean) => {
      if (/SessionPlayer\.tsx/.test(new Error().stack ?? '')) celebration.holds.push(active);
      real.useCelebrationHold(active);
    },
  };
});

/*
 * The lesson player against a fake API scripted per exercise: each exercise type, feedback, retries through /retry, a
 * resumed lesson and the results; what is checked is what the player sends and shows.
 */

interface Call {
  method: string;
  path: string;
  body: unknown;
  headers: Record<string, string>;
}

type Reply = unknown | ((body: unknown) => unknown);

let calls: Call[] = [];
let played: Array<{ src: string; rate: number }> = [];

function serve(routes: Record<string, Reply>, fallback: (call: Call) => Response | null = () => null): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url).pathname;
      const method = init?.method ?? 'GET';
      const raw = init?.body;
      const body = typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw;
      const call = { method, path, body, headers: (init?.headers ?? {}) as Record<string, string> };
      if (path !== '/me') calls.push(call);
      const own = fallback(call);
      if (own) return own;
      if (path === '/me') return jsonResponse(200, { user: { id: 'me', username: 'me', emailVerified: true } });
      const reply = routes[`${method} ${path}`];
      if (reply === undefined) return jsonResponse(404, { code: 'NOT_FOUND', message: `no route ${method} ${path}` });
      if (reply instanceof Response) return reply;
      return jsonResponse(200, typeof reply === 'function' ? (reply as (b: unknown) => unknown)(body) : reply);
    }),
  );
}

/** What the player sent for one exercise, to /answers or /retry. */
const sent = (kind: 'answers' | 'retry', id?: string): Call[] =>
  calls.filter((c) => c.method === 'POST' && c.path.endsWith(`/${kind}`) && (!id || (c.body as { exerciseId?: string }).exerciseId === id));

const right = { verdict: 'correct', accepted: true, duplicate: false };

const results = (over: Record<string, unknown> = {}) => ({
  correct: 3,
  total: 4,
  accuracy: 0.75,
  mistakes: [],
  xpAwarded: 15,
  streak: { current: 3, longest: 5, freezes: 0, lastActiveOn: '2026-10-07' },
  firstCompletion: true,
  ...over,
});

function play(
  session: PlayableSession,
  over: Partial<Parameters<typeof SessionPlayer>[0]> = {},
): { onPractise: ReturnType<typeof vi.fn>; onRestart: ReturnType<typeof vi.fn> } {
  const onPractise = vi.fn();
  const onRestart = vi.fn();
  renderApp(
    <>
      <SessionPlayer
        session={session}
        kind="lesson"
        paths={LESSON_PATHS}
        dialect="kurmanji"
        exitTo="/app/learn"
        exitLabel="Back to Learn"
        onPractise={onPractise}
        onRestart={onRestart}
        {...over}
      />
      <Where />
    </>,
    ['/app/learn/lesson/l1'],
  );
  return { onPractise, onRestart };
}

/** Where the router is, so a test can see where the player sent the learner. */
function Where(): React.JSX.Element {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
}

const typed = (id: string, prompt: string, type: DeliveredExercise['type'] = 'translate'): DeliveredExercise => ({ id, type, prompt });

async function answerTyped(text: string): Promise<void> {
  const field = await screen.findByRole('textbox');
  await userEvent.type(field, `${text}{Enter}`);
}

/** The verdict, as the feedback panel shows it (the live region says it too). */
async function verdict(text: string): Promise<HTMLElement> {
  const panel = await screen.findByRole('region', { name: 'Feedback' });
  return within(panel).getByText(text);
}

async function next(): Promise<void> {
  await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
}

/** Check, in the action bar at the foot of the lesson, once there is something to check. */
async function check(): Promise<void> {
  const button = await screen.findByRole('button', { name: 'Check' });
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
}

beforeEach(() => {
  calls = [];
  played = [];
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    played.push({ src: this.src, rate: this.playbackRate });
    return Promise.resolve();
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('multiple choice, feedback, a miss asked again, and the results', () => {
  const mc: DeliveredExercise = {
    id: 'mc',
    type: 'multiple_choice',
    prompt: '“Roj baş” tê çi wateyê?',
    options: ['Good night', 'Good day', 'Goodbye'],
  };
  const session: PlayableSession = {
    sessionId: 's1',
    exercises: [mc, typed('t1', 'apple'), typed('t2', 'water'), typed('t3', 'bread')],
    answered: {},
  };

  it('chooses with a key and checks with Enter, says “not yet” in words, and asks the miss again three exercises on — through /retry', async () => {
    serve({
      'POST /sessions/s1/answers': (body: unknown) =>
        (body as { exerciseId: string }).exerciseId === 'mc'
          ? { verdict: 'wrong', accepted: false, correction: 'Good day', modelAudioUrl: 'https://cdn.test/rojbas.mp3', duplicate: false }
          : right,
      'POST /sessions/s1/retry': { verdict: 'correct', accepted: true },
      'POST /sessions/s1/complete': results({
        mistakes: [{ exerciseId: 'mc', verdict: 'wrong', prompt: '“Roj baş” tê çi wateyê?', correction: 'Good day' }],
      }),
    });
    const { onPractise } = play(session);

    expect(await screen.findByText('Choose the answer')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progress' })).toHaveAttribute('aria-valuenow', '0');
    // Check waits for an answer, and a key only chooses one: nothing is sent until it is checked.
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
    await userEvent.keyboard('1');
    expect(screen.getByRole('button', { name: /Good night/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Check' })).toBeEnabled();
    expect(sent('answers')).toHaveLength(0);
    await userEvent.keyboard('{Enter}');

    const feedback = await screen.findByRole('region', { name: 'Feedback' });
    expect(within(feedback).getByText('Not yet')).toBeInTheDocument();
    // The right option is marked where it stands, so the sheet does not say it again.
    expect(within(feedback).queryByText('Good day')).toBeNull();
    expect(within(feedback).getByText('You will see this one again shortly.')).toBeInTheDocument();
    // The chosen option and the right one are told apart by more than colour.
    expect(screen.getByText('your answer')).toBeInTheDocument();
    expect(screen.getByText('right answer')).toBeInTheDocument();
    // The verdict is announced, and the focus is on Continue, where Check was.
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('Not yet The answer: Good day');
    expect(within(feedback).getByRole('button', { name: 'Continue' })).toHaveFocus();
    expect(sent('answers', 'mc')[0]!.body).toEqual({ exerciseId: 'mc', answer: { choice: 0 } });

    // The native recording plays by itself a moment after the verdict, and can be heard again.
    await waitFor(() => expect(played.at(-1)).toEqual({ src: 'https://cdn.test/rojbas.mp3', rate: 1 }));
    played = [];
    await userEvent.click(within(feedback).getByRole('button', { name: 'Hear it' }));
    expect(played.at(-1)).toEqual({ src: 'https://cdn.test/rojbas.mp3', rate: 1 });

    // Enter goes on from the page as well as from Continue (the button just pressed would take it itself).
    (document.activeElement as HTMLElement).blur();
    await userEvent.keyboard('{Enter}');
    for (const word of ['sêv', 'av', 'nan']) {
      await answerTyped(word);
      await next();
    }

    // The miss comes back, marked as a second try, and goes to /retry.
    expect(await screen.findByText('Second try')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Good day/ }));
    await check();
    const second = await screen.findByRole('region', { name: 'Feedback' });
    // Right, praised in Kurdish, and four right in a row now: the run is shown, though not yet named.
    expect(within(second).getByText('Gelek baş!')).toBeInTheDocument();
    expect(within(second).getByText('4 in a row')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progress' })).toHaveClass('is-run');
    expect(within(second).getByText('A second try is practice: it does not change your score.')).toBeInTheDocument();
    expect(sent('retry', 'mc')).toHaveLength(1);
    expect(sent('answers', 'mc')).toHaveLength(1);
    await next();

    // The results: XP, first-try accuracy with a kind word, the time, and the mistake with its answer.
    expect(await screen.findByRole('heading', { name: 'Great work!' })).toBeInTheDocument();
    // The lesson's own header has gone: the results have the screen.
    expect(screen.queryByRole('progressbar', { name: 'Progress' })).not.toBeInTheDocument();
    expect(screen.getByText('Solid')).toBeInTheDocument();
    // The cards count up as the results arrive, and are read out as the numbers they end on.
    expect(screen.getByText(/^\+15 XP\. 75% right first time \(3 of 4\): Solid\. Time: \d+ min \d+ s\.$/)).toBeInTheDocument();
    expect(await screen.findByText('+15', undefined, { timeout: 3000 })).toBeInTheDocument();
    const mistakes = screen.getByRole('heading', { name: 'To go over' }).closest('details')!;
    expect(mistakes).toHaveAttribute('open');
    expect(within(mistakes).getByText('“Roj baş” tê çi wateyê?')).toBeInTheDocument();
    expect(within(mistakes).getByText('Good day')).toBeInTheDocument();
    expect(calls.filter((c) => c.path === '/sessions/s1/complete')).toHaveLength(1);

    // In the bar, where Check was: no next lesson known here, so practising the mistakes leads.
    await userEvent.click(screen.getByRole('button', { name: 'Practise these now' }));
    expect(onPractise).toHaveBeenCalledWith(['mc']);
  });

  it('plays an option’s recording from a small button beside it, without answering', async () => {
    serve({});
    play({
      sessionId: 's1',
      exercises: [{ id: 'mc', type: 'multiple_choice', prompt: 'Water?', options: ['av', 'nan'], audio: { av: 'https://cdn.test/av.mp3' } }],
      answered: {},
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Hear “av”' }));
    expect(played.at(-1)?.src).toBe('https://cdn.test/av.mp3');
    // Only the option that has a recording has a button.
    expect(screen.queryByRole('button', { name: 'Hear “nan”' })).not.toBeInTheDocument();
    expect(sent('answers')).toHaveLength(0);
  });

  it('a miss never ends the lesson: every answer wrong still runs to the results', async () => {
    serve({
      'POST /sessions/s1/answers': { verdict: 'wrong', accepted: false, correction: 'x', duplicate: false },
      'POST /sessions/s1/retry': { verdict: 'wrong', accepted: false, correction: 'x' },
      'POST /sessions/s1/complete': results({ correct: 0, accuracy: 0 }),
    });
    play({ sessionId: 's1', exercises: [typed('a', 'one'), typed('b', 'two')], answered: {} });
    // Two first asks and two second tries, then the end.
    for (let i = 0; i < 4; i++) {
      await answerTyped('no');
      await next();
    }
    expect(await screen.findByRole('heading', { name: 'Lesson finished' })).toBeInTheDocument();
    expect(sent('answers')).toHaveLength(2);
    expect(sent('retry')).toHaveLength(2);
  });
});

describe('a typed answer', () => {
  it('puts a Kurdish letter at the caret and sets the answer above the right one, marking what differs', async () => {
    serve({
      'POST /sessions/s1/answers': { verdict: 'typo', accepted: true, correction: 'sêv', duplicate: false },
      'POST /sessions/s1/complete': results(),
    });
    play({ sessionId: 's1', exercises: [typed('t', 'apple')], answered: {} });

    const field = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Your answer in Kurdish' });
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute('lang', 'ku');
    await userEvent.type(field, 'sv');
    field.setSelectionRange(1, 1);
    await userEvent.click(screen.getByRole('button', { name: 'Type ê' }));
    expect(field).toHaveValue('sêv');
    expect(field).toHaveFocus();
    expect(field.selectionStart).toBe(2);

    // What was sent is a different spelling, so the panel has something to mark.
    await userEvent.clear(field);
    await userEvent.type(field, 'sev{Enter}');
    const feedback = await screen.findByRole('region', { name: 'Feedback' });
    expect(within(feedback).getByText('Almost. It counts, but check the letters')).toBeInTheDocument();
    const marks = [...feedback.querySelectorAll('mark')].map((m) => m.textContent);
    expect(marks).toEqual(['e', 'ê']);
    expect(within(feedback).getByText('You wrote').nextElementSibling).toHaveTextContent('sev');
    expect(within(feedback).getByText('Right answer').nextElementSibling).toHaveTextContent('sêv');
    expect(sent('answers')[0]!.body).toEqual({ exerciseId: 't', answer: { text: 'sev' } });
  });

  it('offers the Soranî letters, right to left, in a Soranî course', async () => {
    serve({});
    play({ sessionId: 's1', exercises: [typed('t', 'house')], answered: {} }, { dialect: 'sorani' });
    const field = await screen.findByRole('textbox');
    expect(field).toHaveAttribute('lang', 'ckb');
    expect(field).toHaveAttribute('dir', 'rtl');
    expect(screen.getByRole('button', { name: 'Type ڕ' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Type ê' })).not.toBeInTheDocument();
  });
});

describe('listening', () => {
  const clip = 'https://cdn.test/av.mp3';

  it('plays the recording, slower on request, and is graded on what was typed', async () => {
    serve({ 'POST /sessions/s1/answers': right, 'POST /sessions/s1/complete': results() });
    play({ sessionId: 's1', exercises: [{ id: 'l', type: 'listening', audioUrl: clip }], answered: {} });

    expect(await screen.findByText('Type what you hear')).toBeInTheDocument();
    await waitFor(() => expect(played).toContainEqual({ src: clip, rate: 1 }));
    await userEvent.click(screen.getByRole('button', { name: 'Slower (0.75×)' }));
    expect(played.at(-1)).toEqual({ src: clip, rate: 0.75 });
    await answerTyped('av');
    // A right answer is praised in Kurdish, with what the word means beside it.
    expect(await verdict('Aferîn!')).toHaveAttribute('lang', 'ku');
    expect(await verdict('Well done')).toBeInTheDocument();
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('Correct Aferîn!');
    expect(sent('answers')[0]!.body).toEqual({ exerciseId: 'l', answer: { text: 'av' } });
  });

  it('puts listening off for the rest of the lesson, and puts it back on Undo', async () => {
    serve({ 'POST /sessions/s1/answers': right, 'POST /sessions/s1/complete': results() });
    const exercises: DeliveredExercise[] = [{ id: 'l1', type: 'listening', audioUrl: clip }, typed('t', 'apple'), { id: 'l2', type: 'listening', audioUrl: clip }];
    play({ sessionId: 's1', exercises, answered: {} });

    await userEvent.click(await screen.findByRole('button', { name: 'Can’t listen now' }));
    // Said as it happens, with the way to have it back.
    expect((await screen.findByText('No more listening in this lesson')).closest('[role="status"]')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByText('No more listening in this lesson')).not.toBeInTheDocument();
    await answerTyped('sêv');
    await next();
    // The second listening item is back.
    expect(await screen.findByText('Type what you hear')).toBeInTheDocument();
  });

  it('“Can’t listen now” moves on without an answer, a mistake or a second try', async () => {
    serve({ 'POST /sessions/s1/answers': right, 'POST /sessions/s1/complete': results() });
    play({ sessionId: 's1', exercises: [{ id: 'l', type: 'listening', audioUrl: clip }, typed('t', 'apple')], answered: {} });

    await userEvent.click(await screen.findByRole('button', { name: 'Can’t listen now' }));
    expect(await screen.findByText('Write this in Kurdish')).toBeInTheDocument();
    await answerTyped('sêv');
    await next();
    await screen.findByRole('heading', { name: 'Great work!' });
    expect(sent('answers').map((c) => (c.body as { exerciseId: string }).exerciseId)).toEqual(['t']);
    expect(sent('retry')).toHaveLength(0);
    // Not a mistake, and out of the score: the results say so beside it.
    expect(screen.getByText('You skipped one exercise this time. It doesn’t count towards your score.')).toBeInTheDocument();
    expect(screen.getByText('No mistakes this time.')).toBeInTheDocument();
  });

  it('is put off by itself when it has no recording to play', async () => {
    serve({});
    play({ sessionId: 's1', exercises: [{ id: 'l', type: 'listening' }, typed('t', 'apple')], answered: {} });
    expect(await screen.findByText('Write this in Kurdish')).toBeInTheDocument();
    expect(screen.queryByText('Type what you hear')).not.toBeInTheDocument();
    expect(sent('answers')).toHaveLength(0);
  });
});

describe('speaking', () => {
  class FakeRecorder {
    static isTypeSupported = (): boolean => true;
    state = 'inactive';
    mimeType: string;
    ondataavailable: ((e: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    constructor(_stream: unknown, options?: { mimeType?: string }) {
      this.mimeType = options?.mimeType ?? 'audio/webm';
    }
    start(): void {
      this.state = 'recording';
    }
    stop(): void {
      this.state = 'inactive';
      this.ondataavailable?.({ data: new Blob([new Uint8Array(4000)], { type: this.mimeType }) });
      this.onstop?.();
    }
  }

  let now = 1_000_000;
  const speaking: DeliveredExercise = { id: 'sp', type: 'speaking', prompt: 'Say “Silav”', modelAudioUrl: 'https://cdn.test/silav.mp3' };

  function microphone(getUserMedia: () => Promise<unknown>): void {
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    URL.createObjectURL = vi.fn(() => 'blob:take');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(Date, 'now').mockImplementation(() => now);
  }

  afterEach(() => {
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
  });

  it('records after a tap, plays both voices and sends only the learner’s own rating', async () => {
    const track = { stop: vi.fn() };
    microphone(async () => ({ getTracks: () => [track] }));
    serve({
      'POST /sessions/s1/answers': { verdict: 'typo', accepted: true, correction: 'Silav', duplicate: false },
    });
    play({ sessionId: 's1', exercises: [speaking], answered: {} });

    expect(await screen.findByText('Say it aloud')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Hear a native speaker' }));
    expect(played.at(-1)?.src).toBe('https://cdn.test/silav.mp3');

    await userEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(await screen.findByText('Recording… say it, then press Stop.')).toBeInTheDocument();
    now += 2000;
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));

    // The microphone is handed back, and the take stays in the browser.
    expect(track.stop).toHaveBeenCalled();
    expect(await screen.findByText('How did it sound to you?')).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/media/uploads')).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: 'Hear yourself' }));
    expect(played.at(-1)?.src).toBe('blob:take');

    // A rating is chosen, and can be changed, until Check sends it.
    await userEvent.click(screen.getByRole('button', { name: 'Sounded right' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('button', { name: 'Close' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Sounded right' })).toHaveAttribute('aria-pressed', 'false');
    expect(sent('answers')).toHaveLength(0);
    await check();
    expect(await verdict('You said it was close')).toBeInTheDocument();
    expect(sent('answers')[0]!.body).toEqual({ exerciseId: 'sp', answer: { selfRating: 'close' } });
  });

  it('keeps the keyboard focus on the next step: Stop, then “Hear yourself”, then the feedback', async () => {
    microphone(async () => ({ getTracks: () => [] }));
    serve(
      { 'POST /sessions/s1/answers': { verdict: 'correct', accepted: true, correction: 'Silav', duplicate: false } },
    );
    play({ sessionId: 's1', exercises: [speaking], answered: {} });

    // Keys only: every button pressed here goes away when pressed.
    (await screen.findByRole('button', { name: 'Record' })).focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Stop' })).toHaveFocus());
    now += 2000;
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Hear yourself' })).toHaveFocus());
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Hear a native speaker' })).toHaveFocus();
    await userEvent.tab();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Sounded right' })).toHaveFocus();
    // Enter chooses it, and Enter on the rating chosen checks it.
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'Sounded right' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.keyboard('{Enter}');
    expect(await verdict('You said it sounded right')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveFocus();
  });

  it('gives the focus back to Record when a take is turned away', async () => {
    microphone(async () => ({ getTracks: () => [] }));
    serve({});
    play({ sessionId: 's1', exercises: [speaking], answered: {} });
    (await screen.findByRole('button', { name: 'Record' })).focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Stop' })).toHaveFocus());
    now += 200;
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByText('That was very short. Record the whole phrase.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Record' })).toHaveFocus());
  });

  it('turns away a slipped tap before spending an upload', async () => {
    microphone(async () => ({ getTracks: () => [] }));
    serve({});
    play({ sessionId: 's1', exercises: [speaking], answered: {} });
    await userEvent.click(await screen.findByRole('button', { name: 'Record' }));
    now += 200;
    await userEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(await screen.findByText('That was very short. Record the whole phrase.')).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/media/uploads')).toBe(false);
  });

  it('says plainly when the microphone is refused, and can be skipped', async () => {
    microphone(async () => {
      throw new DOMException('denied', 'NotAllowedError');
    });
    serve({ 'POST /sessions/s1/answers': right });
    play({ sessionId: 's1', exercises: [speaking, typed('t', 'apple')], answered: {} });
    await userEvent.click(await screen.findByRole('button', { name: 'Record' }));
    // Where things stand and where that is changed, without telling anybody to allow anything.
    const said = await screen.findByRole('alert');
    expect(said).toHaveTextContent('The microphone is off for Hevalo. You can turn it on from the icon in your browser’s address bar');
    expect(said.textContent).not.toMatch(/allow/i);
    // Nothing is left waiting: the microphone can be tried again, or the exercise put off.
    expect(screen.getByRole('button', { name: 'Try the microphone again' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Can’t speak now' }));
    expect(await screen.findByText('Write this in Kurdish')).toBeInTheDocument();
    expect(sent('answers')).toHaveLength(0);
  });

  it('says so when the recorder will not start, hands the microphone back, and is not left waiting for it', async () => {
    const track = { stop: vi.fn() };
    microphone(async () => ({ getTracks: () => [track] }));
    vi.stubGlobal(
      'MediaRecorder',
      class extends FakeRecorder {
        override start(): void {
          throw new DOMException('cannot start', 'NotSupportedError');
        }
      },
    );
    serve({});
    play({ sessionId: 's1', exercises: [speaking, typed('t', 'apple')], answered: {} });
    await userEvent.click(await screen.findByRole('button', { name: 'Record' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The recording did not start. Try again, or skip this one.');
    expect(screen.queryByText('Waiting for the microphone…')).not.toBeInTheDocument();
    expect(track.stop).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Try the microphone again' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Can’t speak now' }));
    expect(await screen.findByText('Write this in Kurdish')).toBeInTheDocument();
  });
});

describe('match pairs', () => {
  it('pairs a Kurdish card with its meaning, numbers the pair on both, plays the card, and sends the pairs', async () => {
    serve({ 'POST /sessions/s1/answers': right });
    play({
      sessionId: 's1',
      exercises: [{ id: 'm', type: 'match_pairs', lefts: ['sêv', 'av'], rights: ['water', 'apple'], audio: { sêv: 'https://cdn.test/sev.mp3' } }],
      answered: {},
    });

    const check = await screen.findByRole('button', { name: 'Check' });
    expect(check).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'sêv' }));
    expect(played.at(-1)?.src).toBe('https://cdn.test/sev.mp3');
    expect(screen.getByRole('button', { name: 'sêv' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'apple' }));
    expect(screen.getByRole('button', { name: /sêv.*paired with apple/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /apple.*paired with sêv/ })).toBeInTheDocument();
    // A Kurdish card is marked as Kurdish for a screen reader.
    expect(screen.getByText('sêv')).toHaveAttribute('lang', 'ku');

    await userEvent.click(screen.getByRole('button', { name: 'av' }));
    await userEvent.click(screen.getByRole('button', { name: 'water' }));
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await verdict('Aferîn!')).toBeInTheDocument();
    expect(sent('answers')[0]!.body).toEqual({
      exerciseId: 'm',
      answer: {
        matches: [
          { left: 'sêv', right: 'apple' },
          { left: 'av', right: 'water' },
        ],
      },
    });
  });
});

describe('a conversation', () => {
  const clip = (n: number): string => `https://cdn.test/line${n}.m4a`;
  const talk: DeliveredExercise = {
    id: 'c',
    type: 'conversation',
    title: 'Li kafeyê',
    speakers: [
      { name: 'Xezo', character: 'xezo' },
      { name: 'Hamo', character: 'hamo' },
    ],
    lines: [
      { speaker: 0, text: 'Silav! Tu çawa yî?', en: 'Hello! How are you?' },
      { speaker: 1, text: 'Ez baş im, spas.', en: 'I am well, thanks.' },
      { speaker: 0, text: 'Tu çi vedixwî?' },
      { speaker: 1, text: 'Çayekê, ji kerema xwe.', en: 'A tea, please.' },
    ],
    prompt: 'What does Hamo want to drink?',
    options: ['Coffee', 'Tea', 'Water'],
    // The third line is not recorded yet, and the first was saved under the deer's voice by mistake.
    lineAudio: [clip(0), clip(1), null, clip(3)],
    lineVoices: [{ speaker: 'hevalo' }, { speaker: 'hamo' }, null, null],
  };

  async function lines(): Promise<HTMLElement[]> {
    return within(await screen.findByRole('list', { name: 'The conversation' })).getAllByRole('listitem');
  }

  /** The player reports each clip as playing, as a browser does, so whatever follows it — the stage, the buttons — can. */
  function sounding(): void {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
      played.push({ src: this.src, rate: this.playbackRate });
      this.dispatchEvent(new Event('playing'));
      return Promise.resolve();
    });
  }

  const ended = (): void => {
    act(() => void soundPlayer()!.dispatchEvent(new Event('ended')));
  };

  it('shows the lines in order as bubbles: who says each, in Kurdish, the first speaker on one side and the other across', async () => {
    serve({});
    play({ sessionId: 's1', exercises: [talk], answered: {} });

    expect(await screen.findByRole('heading', { name: 'Listen to the conversation, then answer' })).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Li kafeyê' })).toHaveAttribute('lang', 'ku');
    const items = await lines();
    expect(items.map((li) => li.textContent)).toEqual([
      'Xezo: Silav! Tu çawa yî?',
      'Hamo: Ez baş im, spas.',
      'Xezo: Tu çi vedixwî?',
      'Hamo: Çayekê, ji kerema xwe.',
    ]);
    expect(items.map((li) => li.classList.contains('is-end'))).toEqual([false, true, false, true]);
    // each line is its words, every one a tap from its meaning, in the course's Kurdish
    expect(within(items[1]!).getByText((_, el) => el?.classList.contains('lesson-line-text') === true && el.textContent === 'Ez baş im, spas.')).toHaveAttribute('lang', 'ku');
    expect(within(items[1]!).getByRole('button', { name: 'spas' })).toBeInTheDocument();
    // A small button for each recorded line, and none for the one not recorded yet.
    expect(within(items[0]!).getByRole('button', { name: 'Hear line 1 (Xezo)' })).toBeInTheDocument();
    expect(within(items[2]!).queryByRole('button', { name: /^Hear line/ })).not.toBeInTheDocument();
    // Then the question, and its answers.
    expect(screen.getByText('What does Hamo want to drink?')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Answers' })).getAllByRole('button')).toHaveLength(3);
  });

  it('shows each line’s English on request, and hides it again', async () => {
    serve({});
    play({ sessionId: 's1', exercises: [talk], answered: {} });
    await lines();
    expect(screen.queryByText('Hello! How are you?')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Show translation' }));
    expect(screen.getByText('Hello! How are you?')).toHaveAttribute('lang', 'en');
    expect(screen.getByText('A tea, please.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Hide translation' }));
    expect(screen.queryByText('Hello! How are you?')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show translation' })).toBeInTheDocument();
  });

  it('stands the two of them together, looking at each other, the first speaker on the start side', async () => {
    serve({});
    play({ sessionId: 's1', exercises: [talk], answered: {} });
    await lines();
    const stage = screen.getByTestId('conversation-stage');
    // Decorative: the bubbles say who says what.
    expect(stage).toHaveAttribute('aria-hidden', 'true');
    const figures = [...stage.querySelectorAll<HTMLElement>('.speaking-character')];
    expect(figures.map((f) => f.getAttribute('data-speaker'))).toEqual(['xezo', 'hamo']);
    // Xezo on the left looks right, at him; Hamo on the right looks left, at her.
    const iris = (f: HTMLElement): string => f.querySelector<SVGGElement>('[data-iris="left"]')!.style.transform;
    expect(iris(figures[0]!)).toMatch(/^translate\(2\.\d+px, 0px\)$/);
    expect(iris(figures[1]!)).toMatch(/^translate\(-2\.\d+px, 0px\)$/);
    const left = (f: HTMLElement): number => parseFloat(f.parentElement!.style.left);
    expect(left(figures[0]!)).toBeLessThan(left(figures[1]!));
    // Nobody speaks before a line is heard.
    expect(stage.querySelector('[data-saying]')).toBeNull();
  });

  it('offers neither play nor translation when no line is recorded or translated, and still shows the two of them', async () => {
    serve({});
    const plain = { ...talk, lines: talk.lines!.map(({ speaker, text }) => ({ speaker, text })) };
    delete plain.lineAudio;
    delete plain.lineVoices;
    play({ sessionId: 's1', exercises: [plain], answered: {} });
    expect(await lines()).toHaveLength(4);
    expect(screen.queryByRole('button', { name: /^(Play the first line|Next line|Start again)$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show translation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Hear line/ })).not.toBeInTheDocument();
    expect([...document.querySelectorAll('.conversation-stage .speaking-character')].map((f) => f.getAttribute('data-speaker'))).toEqual(['xezo', 'hamo']);
  });

  it('shows the learner’s own lines as theirs, under “You” and with nothing to hear, while Hamo alone stands on the stage', async () => {
    serve({});
    const withYou: DeliveredExercise = {
      ...talk,
      speakers: [
        { name: 'Hamo', character: 'hamo' },
        { name: 'Tu', character: null, learner: true },
      ],
      lines: [
        { speaker: 0, text: 'Bi xêr hatî!' },
        { speaker: 1, text: 'Bi xêr bimînî!' },
      ],
      lineAudio: [clip(0), null],
      lineVoices: [{ speaker: 'hamo' }, null],
    };
    play({ sessionId: 's1', exercises: [withYou], answered: {} });
    const items = await lines();
    expect(items.map((li) => li.textContent)).toEqual(['Hamo: Bi xêr hatî!', 'You: Bi xêr bimînî!']);
    expect(items[1]).toHaveClass('is-you', 'is-end');
    // The learner's name is in their own language, their line in Kurdish.
    expect(within(items[1]!).getByText('You')).not.toHaveAttribute('lang');
    expect(within(items[1]!).getByText((_, el) => el?.classList.contains('lesson-line-text') === true && el.textContent === 'Bi xêr bimînî!')).toHaveAttribute('lang', 'ku');
    expect(within(items[1]!).queryByRole('button', { name: /^Hear line/ })).not.toBeInTheDocument();
    expect([...document.querySelectorAll('.conversation-stage .speaking-character')].map((f) => f.getAttribute('data-speaker'))).toEqual(['hamo']);
  });

  it('answers as multiple choice does: the option’s place as shown, chosen by tap or by key, checked, marked once graded', async () => {
    serve({ 'POST /sessions/s1/answers': { verdict: 'wrong', accepted: false, correction: 'Tea', duplicate: false } });
    play({ sessionId: 's1', exercises: [talk], answered: {} });
    await lines();
    await userEvent.click(screen.getByRole('button', { name: /Coffee/ }));
    await check();

    expect(await verdict('Not yet')).toBeInTheDocument();
    expect(sent('answers')).toHaveLength(1);
    expect(sent('answers')[0]!.body).toEqual({ exerciseId: 'c', answer: { choice: 0 } });
    expect(screen.getByRole('button', { name: /Coffee/ })).toHaveClass('is-wrong');
    expect(screen.getByRole('button', { name: /Tea.*right answer/ })).toHaveClass('is-right');
    for (const option of within(screen.getByRole('group', { name: 'Answers' })).getAllByRole('button')) expect(option).toBeDisabled();
  });

  it('takes an answer from the keyboard', async () => {
    serve({ 'POST /sessions/s1/answers': right });
    play({ sessionId: 's1', exercises: [talk], answered: {} });
    await lines();
    await userEvent.keyboard('2');
    await userEvent.keyboard('{Enter}');
    expect(await verdict('Aferîn!')).toBeInTheDocument();
    expect(sent('answers')[0]!.body).toEqual({ exerciseId: 'c', answer: { choice: 1 } });
  });

  it('plays the first line by itself, then one more line per tap, passing over the one not recorded, each said by its own character', async () => {
    sounding();
    serve({});
    play({ sessionId: 's1', exercises: [talk], answered: {} });
    const items = await lines();
    const current = (): number[] => items.flatMap((li, i) => (li.getAttribute('aria-current') === 'true' ? [i] : []));
    const speaker = (): string | null | undefined => document.querySelector('.conversation-stage [data-saying] .speaking-character')?.getAttribute('data-speaker');

    await waitFor(() => expect(played.map((p) => p.src)).toEqual([clip(0)]));
    expect(current()).toEqual([0]);
    expect(items[0]).toHaveClass('is-heard');
    // Her own line, said by her though the recording was saved under the deer's voice: he is not even on the stage.
    expect(speaker()).toBe('xezo');
    expect(document.querySelector('.speaking-character[data-speaker="hevalo"]')).toBeNull();
    expect(within(items[0]!).getByRole('button', { name: 'Hear line 1 (Xezo)' })).toHaveClass('is-on');

    // The first line ends and nothing follows it until the learner asks.
    ended();
    expect(played.map((p) => p.src)).toEqual([clip(0)]);
    expect(current()).toEqual([0]);
    await userEvent.click(screen.getByRole('button', { name: 'Next line' }));
    expect(current()).toEqual([1]);
    expect(speaker()).toBe('hamo');
    ended();
    // The third line has no recording: on to the fourth, Hamo's, which was saved with no voice at all.
    await userEvent.click(screen.getByRole('button', { name: 'Next line' }));
    expect(current()).toEqual([3]);
    expect(speaker()).toBe('hamo');
    ended();
    expect(played.map((p) => p.src)).toEqual([clip(0), clip(1), clip(3)]);

    // After the last line, the button starts again from the first.
    await userEvent.click(screen.getByRole('button', { name: 'Start again' }));
    expect(current()).toEqual([0]);
    expect(played.map((p) => p.src)).toEqual([clip(0), clip(1), clip(3), clip(0)]);
    expect(screen.getByRole('button', { name: 'Next line' })).toBeInTheDocument();
  });

  it('waits for the learner to say their own line, then plays the answer to it', async () => {
    sounding();
    serve({});
    const turns: DeliveredExercise = {
      ...talk,
      speakers: [
        { name: 'Hamo', character: 'hamo' },
        { name: 'Tu', character: null, learner: true },
      ],
      lines: [
        { speaker: 0, text: 'Bi xêr hatî!' },
        { speaker: 1, text: 'Xêra Xwedê li we bê!' },
        { speaker: 0, text: 'Tu çawa yî?' },
        { speaker: 1, text: 'Ez baş im, spas.' },
      ],
      lineAudio: [clip(0), null, clip(2), null],
      lineVoices: [{ speaker: 'hamo' }, null, { speaker: 'hamo' }, null],
    };
    play({ sessionId: 's1', exercises: [turns], answered: {} });
    const items = await lines();
    const current = (): number[] => items.flatMap((li, i) => (li.getAttribute('aria-current') === 'true' ? [i] : []));

    await waitFor(() => expect(played.map((p) => p.src)).toEqual([clip(0)]));
    ended();
    // The learner's turn: their line waits for them, and Hamo says nothing more until they have said it.
    expect(items[1]).toHaveClass('is-turn');
    expect(played).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'I said it' }));
    expect(played.map((p) => p.src)).toEqual([clip(0), clip(2)]);
    expect(current()).toEqual([2]);
    expect(items[1]).not.toHaveClass('is-turn');
    ended();

    expect(items[3]).toHaveClass('is-turn');
    await userEvent.click(screen.getByRole('button', { name: 'I said it' }));
    expect(current()).toEqual([3]);
    expect(played).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Start again' }));
    expect(played.map((p) => p.src)).toEqual([clip(0), clip(2), clip(0)]);
  });

  it('waits for a tap when lines do not play by themselves, and goes on from a line played by its own button', async () => {
    localStorage.setItem('hevalo_autoplay_audio', 'off');
    sounding();
    serve({});
    play({ sessionId: 's1', exercises: [talk], answered: {} });
    const items = await lines();
    const current = (): number[] => items.flatMap((li, i) => (li.getAttribute('aria-current') === 'true' ? [i] : []));
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(played).toEqual([]);
    expect(current()).toEqual([]);

    await userEvent.click(screen.getByRole('button', { name: 'Play the first line' }));
    expect(current()).toEqual([0]);
    ended();
    await userEvent.click(within(items[3]!).getByRole('button', { name: 'Hear line 4 (Hamo)' }));
    expect(current()).toEqual([3]);
    ended();
    expect(played.map((p) => p.src)).toEqual([clip(0), clip(3)]);
    await userEvent.click(screen.getByRole('button', { name: 'Start again' }));
    expect(current()).toEqual([0]);
    localStorage.removeItem('hevalo_autoplay_audio');
  });
});

describe('the action bar and the verdict sheet', () => {
  const six = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => typed(id, `word ${id}`));
  // His head and neck in at the window.
  const hevalo = (): Element | null => document.querySelector('.lesson-feedback-face .hevalo-window [data-speaker="hevalo"][data-crop="head"]');

  it('names a run at a milestone, warms the bar through it, and has Hevalo cheer it and think a miss over', async () => {
    serve({
      'POST /sessions/s1/answers': (body: unknown) =>
        (body as { exerciseId: string }).exerciseId === 'f' ? { verdict: 'wrong', accepted: false, correction: 'sêv', duplicate: false } : right,
    });
    play({ sessionId: 's1', exercises: six, answered: {} });

    // The first answer of the lesson: Hevalo is there for it.
    await answerTyped('x');
    await screen.findByRole('region', { name: 'Feedback' });
    expect(hevalo()).not.toBeNull();
    await next();
    // Not on every right answer, so his cheer keeps its worth.
    await answerTyped('x');
    await screen.findByRole('region', { name: 'Feedback' });
    expect(hevalo()).toBeNull();
    expect(screen.queryByText(/in a row/)).not.toBeInTheDocument();
    await next();
    // From three, the run is shown, and the bar warms.
    await answerTyped('x');
    expect(await screen.findByText('3 in a row')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progress' })).toHaveClass('is-run');
    await next();
    await answerTyped('x');
    await next();
    // Five: named, and cheered.
    await answerTyped('x');
    const sheet = await screen.findByRole('region', { name: 'Feedback' });
    expect(within(sheet).getByText('5 in a row!')).toBeInTheDocument();
    expect(within(sheet).getByText('5 in a row')).toHaveClass('is-milestone');
    expect(hevalo()).not.toBeNull();
    await next();
    // A miss starts again, and Hevalo is curious, never sad.
    await answerTyped('sev');
    await verdict('Not yet');
    expect(hevalo()).not.toBeNull();
    expect(screen.queryByText(/in a row/)).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progress' })).not.toHaveClass('is-run');
  });

  it('says what kind of slip a typed miss was, and offers the Tips that explain it', async () => {
    serve({ 'POST /sessions/s1/answers': { verdict: 'wrong', accepted: false, correction: 'sêv', duplicate: false } });
    play({ sessionId: 's1', exercises: [typed('t', 'apple')], answered: {} }, { grammarMd: '# Sêv' });
    await answerTyped('sev');
    const sheet = await screen.findByRole('region', { name: 'Feedback' });
    expect(within(sheet).getByText(/^Only the marks differ: .*e → ê/)).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Why? Read the tips' }));
    expect(screen.getByRole('dialog', { name: 'Tips' })).toBeInTheDocument();
  });

  it('plays the Kurdish by itself after the verdict only while the setting is on', async () => {
    localStorage.setItem('hevalo_autoplay_audio', 'off');
    serve({ 'POST /sessions/s1/answers': { ...right, modelAudioUrl: 'https://cdn.test/sev.mp3' } });
    play({ sessionId: 's1', exercises: [typed('t', 'apple')], answered: {} });
    await answerTyped('sêv');
    await screen.findByRole('region', { name: 'Feedback' });
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(played).toEqual([]);
    localStorage.removeItem('hevalo_autoplay_audio');
  });

  it('picks match cards from the keyboard: a number for the Kurdish, Shift and a number for the meaning', async () => {
    serve({ 'POST /sessions/s1/answers': right });
    play({ sessionId: 's1', exercises: [{ id: 'm', type: 'match_pairs', lefts: ['sêv', 'av'], rights: ['water', 'apple'] }], answered: {} });
    await screen.findByText('Match the pairs');
    await userEvent.keyboard('1');
    expect(screen.getByRole('button', { name: 'sêv' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.keyboard('{Shift>}2{/Shift}');
    expect(screen.getByRole('button', { name: /sêv.*paired with apple/ })).toBeInTheDocument();
    await userEvent.keyboard('2{Shift>}1{/Shift}');
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('region', { name: 'Feedback' });
    expect(sent('answers')[0]!.body).toEqual({
      exerciseId: 'm',
      answer: {
        matches: [
          { left: 'sêv', right: 'apple' },
          { left: 'av', right: 'water' },
        ],
      },
    });
  });

  it('says once on a device that answers are saved, and leaves on Escape as the ✕ does', async () => {
    localStorage.removeItem('hevalo_saved_note_seen');
    serve({});
    const first = renderApp(
      <>
        <SessionPlayer session={{ sessionId: 's1', exercises: [typed('t', 'apple')], answered: {} }} kind="lesson" paths={LESSON_PATHS} exitTo="/app/learn/course/c1" exitLabel="Back" onPractise={vi.fn()} />
        <Where />
      </>,
      ['/app/learn/lesson/l1'],
    );
    expect(await screen.findByText(/Every answer is saved as you give it/)).toBeInTheDocument();
    (document.activeElement as HTMLElement).blur();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByTestId('where')).toHaveTextContent('/app/learn/course/c1');
    first.unmount();

    play({ sessionId: 's2', exercises: [typed('t', 'apple')], answered: {} });
    await screen.findByText('Write this in Kurdish');
    expect(screen.queryByText(/Every answer is saved as you give it/)).not.toBeInTheDocument();
  });
});

describe('the results', () => {
  /** Where things stand before the lesson, then after it: /me, today's goal and the league, read twice. */
  function standing(before: { xp: number; rank: number; weekly: number }, after: { xp: number; rank: number; weekly: number }, goal = 20) {
    let me = 0;
    let goals = 0;
    let leagues = 0;
    return (call: Call): Response | null => {
      if (call.path === '/me') {
        const first = me++ === 0;
        return jsonResponse(200, {
          user: { id: 'me', username: 'me', emailVerified: true, level: { level: 4 }, streak: { current: first ? 7 : 8, lastActiveOn: first ? '2026-10-27' : '2026-10-28' } },
        });
      }
      if (call.path === '/me/daily-goal') {
        const xp = goals++ === 0 ? before.xp : after.xp;
        return jsonResponse(200, { goal, effectiveGoal: goal, earnedXp: xp, progress: Math.min(1, xp / goal), completed: xp >= goal });
      }
      if (call.path === '/me/league') {
        const s = leagues++ === 0 ? before : after;
        return jsonResponse(200, { mode: 'league', optedOut: false, joined: true, tier: 'kani', rank: s.rank, weeklyXp: s.weekly });
      }
      if (call.path === '/courses/c1/map') {
        return jsonResponse(200, {
          course: { id: 'c1', title: 'Kurmancî' },
          units: [
            {
              unitId: 'u1',
              title: 'Basics',
              skills: [
                {
                  skillId: 's1',
                  level: 1,
                  title: 'Greetings',
                  state: 'unlocked',
                  strength: 0,
                  hasGrammar: false,
                  firstLessonId: 'l1',
                  lessons: [
                    { lessonId: 'l1', position: 1, title: 'Silav', completed: true },
                    { lessonId: 'l2', position: 2, title: 'Rojbaş', completed: false },
                  ],
                },
              ],
            },
          ],
        });
      }
      return null;
    };
  }
  const perfect = results({ correct: 1, total: 1, accuracy: 1, mistakes: [], xpAwarded: 15 });

  it('keeps a badge back while the questions are up and lets it through once the results show', async () => {
    serve({ 'POST /sessions/s1/answers': right, 'POST /sessions/s1/complete': perfect }, standing({ xp: 0, rank: 6, weekly: 120 }, { xp: 15, rank: 4, weekly: 135 }));
    celebration.holds.length = 0;
    play({ sessionId: 's1', exercises: [typed('t', 'apple')], answered: {} }, { courseId: 'c1', lessonId: 'l1' });
    await waitFor(() => expect(celebration.holds.at(-1)).toBe(true));
    await answerTyped('sêv');
    await next();
    expect(await screen.findByRole('heading', { name: 'Perfect lesson!' })).toBeInTheDocument();
    expect(celebration.holds.at(-1)).toBe(false);
  });

  it('calls a perfect lesson so, moves the goal and the league on, and leads with the next lesson while the goal is still to meet', async () => {
    serve(
      { 'POST /sessions/s1/answers': right, 'POST /sessions/s1/complete': { ...perfect, streak: { current: 8, longest: 9, lastActiveOn: '2026-10-27' } } },
      standing({ xp: 0, rank: 6, weekly: 120 }, { xp: 15, rank: 4, weekly: 135 }),
    );
    play({ sessionId: 's1', exercises: [typed('t', 'apple')], answered: {} }, { courseId: 'c1', lessonId: 'l1' });
    await answerTyped('sêv');
    await next();

    expect(await screen.findByRole('heading', { name: 'Perfect lesson!' })).toBeInTheDocument();
    expect(screen.getByText(/^\+15 XP\. 100% right first time \(1 of 1\): Excellent\./)).toBeInTheDocument();
    expect(await screen.findByText('15 of 20 XP today')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Today’s goal' })).toHaveAttribute('aria-valuenow', '75');
    expect(screen.getByText('+15 XP this week · #4 in Kanî League')).toBeInTheDocument();
    expect(screen.getByText('Up to #4')).toBeInTheDocument();
    // The next lesson in the course leads, with the way back to the path beside it.
    expect(screen.queryByText('Today’s goal is done. A good place to stop, or keep going.')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to your path' })).toHaveAttribute('href', '/app/learn');
    await userEvent.click(await screen.findByRole('button', { name: 'Next lesson' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/app/learn/lesson/l2?course=c1');
  });

  it('says the goal is done and this is a good place to stop, and opens the day the streak was kept on a tap', async () => {
    serve(
      {
        'POST /sessions/s1/answers': right,
        'POST /sessions/s1/complete': {
          ...perfect,
          streak: { current: 8, longest: 9, freezes: 0, lastActiveOn: '2026-10-28', daysLearned: 41, freezeProgress: 3, sessionsPerFreeze: 5 },
        },
      },
      standing({ xp: 10, rank: 4, weekly: 120 }, { xp: 25, rank: 4, weekly: 135 }),
    );
    play({ sessionId: 's1', exercises: [typed('t', 'apple')], answered: {} }, { courseId: 'c1', lessonId: 'l1' });
    await answerTyped('sêv');
    await next();

    expect(await screen.findByRole('heading', { name: 'Perfect lesson!' })).toBeInTheDocument();
    expect(await screen.findByText('Today’s goal is done')).toBeInTheDocument();
    // No rank gained, so no "Up to"; the league row is still there.
    expect(screen.getByText('+15 XP this week · #4 in Kanî League')).toBeInTheDocument();
    expect(screen.queryByText(/^Up to/)).not.toBeInTheDocument();

    // The streak was kept today: Continue, never by itself, to its card.
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: '8-day streak' })).toBeInTheDocument();
    expect(await screen.findByText('Another day of learning done. See you again tomorrow!')).toBeInTheDocument();
    expect(screen.getByText('3 of 5 sessions to your next freeze')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/app/learn/lesson/l1');
    // And then: Done leads, the next lesson beside it.
    expect(screen.getByText('Today’s goal is done. A good place to stop, or keep going.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Next lesson' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
  });

  it('shows no league to a learner who is not racing in one', async () => {
    serve({ 'POST /sessions/s1/answers': right, 'POST /sessions/s1/complete': perfect }, (call) =>
      call.path === '/me/league' ? jsonResponse(200, { mode: 'personal', optedOut: true, joined: false, tier: 'kani', rank: 3, weeklyXp: 40 }) : null,
    );
    play({ sessionId: 's1', exercises: [typed('t', 'apple')], answered: {} });
    await answerTyped('sêv');
    await next();
    await screen.findByRole('heading', { name: 'Perfect lesson!' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText(/XP this week/)).not.toBeInTheDocument();
  });
});

describe('leaving and coming back', () => {
  const exercises = ['a', 'b', 'c', 'd', 'e'].map((id) => typed(id, `word ${id}`));

  it('picks up at the first unanswered exercise, with an earlier miss still to come back', async () => {
    serve({ 'POST /sessions/s9/answers': right, 'POST /sessions/s9/retry': right });
    play({ sessionId: 's9', exercises, answered: { a: { verdict: 'correct', accepted: true }, b: { verdict: 'wrong', accepted: false } } });

    expect(await screen.findByText('word c')).toBeInTheDocument();
    for (let i = 0; i < 3; i++) {
      await answerTyped('x');
      await next();
    }
    expect(await screen.findByText('Second try')).toBeInTheDocument();
    expect(screen.getByText('word b')).toBeInTheDocument();
  });

  it('does not ask a second time what this tab already asked again', async () => {
    sessionStorage.setItem('hevalo:reasked:s9', JSON.stringify(['b']));
    serve({ 'POST /sessions/s9/answers': right, 'POST /sessions/s9/complete': results() });
    play({ sessionId: 's9', exercises, answered: { a: { verdict: 'correct', accepted: true }, b: { verdict: 'wrong', accepted: false } } });
    for (const id of ['c', 'd', 'e']) {
      expect(await screen.findByText(`word ${id}`)).toBeInTheDocument();
      await answerTyped('x');
      await next();
    }
    expect(await screen.findByRole('heading', { name: 'Great work!' })).toBeInTheDocument();
    expect(sent('retry')).toHaveLength(0);
  });
});

describe('when the server says no', () => {
  it('offers to send the same answer again after a network failure', async () => {
    let fail = true;
    serve({}, (call) => {
      if (call.path !== '/sessions/s1/answers') return null;
      if (fail) {
        fail = false;
        throw new TypeError('network down');
      }
      return jsonResponse(200, right);
    });
    play({ sessionId: 's1', exercises: [typed('t', 'apple')], answered: {} });
    await answerTyped('sêv');
    const alert = await screen.findByRole('alert');
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await verdict('Aferîn!')).toBeInTheDocument();
    expect(sent('answers').map((c) => c.body)).toEqual([
      { exerciseId: 't', answer: { text: 'sêv' } },
      { exerciseId: 't', answer: { text: 'sêv' } },
    ]);
  });

  it('says a session has closed and offers a fresh one', async () => {
    serve({
      'POST /sessions/s1/answers': jsonResponse(409, { code: 'SESSION_EXPIRED', message: 'session has expired' }),
    });
    const { onRestart } = play({ sessionId: 's1', exercises: [typed('t', 'apple')], answered: {} });
    await answerTyped('sêv');
    expect(await screen.findByText('This session has closed')).toBeInTheDocument();
    expect(screen.getByText(/left open for more than a day/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRestart).toHaveBeenCalled();
  });

  it('says a closed review was finished, not that it lapsed: a review never does', async () => {
    serve({
      'POST /practice/sessions/p1/answers': jsonResponse(409, { code: 'PRACTICE_SESSION_COMPLETED', message: 'session already completed' }),
    });
    play({ sessionId: 'p1', exercises: [typed('t', 'apple')] }, { kind: 'practice', paths: PRACTICE_PATHS });
    await answerTyped('sêv');
    expect(await screen.findByText('This session has closed')).toBeInTheDocument();
    expect(screen.getByText(/^It was finished somewhere else\./)).toBeInTheDocument();
    expect(screen.queryByText(/more than a day/)).not.toBeInTheDocument();
  });

  it('lets a second try go when the server will not grade it', async () => {
    serve({
      'POST /sessions/s1/answers': { verdict: 'wrong', accepted: false, correction: 'sêv', duplicate: false },
      'POST /sessions/s1/retry': jsonResponse(409, { code: 'EXERCISE_NOT_ANSWERED', message: 'no' }),
      'POST /sessions/s1/complete': results(),
    });
    play({ sessionId: 's1', exercises: [typed('t', 'apple')], answered: {} });
    await answerTyped('nan');
    await next();
    expect(await screen.findByText('Second try')).toBeInTheDocument();
    await answerTyped('sêv');
    expect(await screen.findByRole('heading', { name: 'Great work!' })).toBeInTheDocument();
  });
});

describe('a review', () => {
  it('plays in the same player against the practice endpoints, and ends with its misses', async () => {
    serve({
      'POST /practice/sessions/p1/answers': { verdict: 'wrong', accepted: false, correction: 'sêv', duplicate: false },
      'POST /practice/sessions/p1/retry': right,
      'POST /practice/sessions/p1/complete': results({
        correct: 0,
        total: 1,
        accuracy: 0,
        xpAwarded: 3,
        firstCompletion: undefined,
        mistakes: [{ exerciseId: 't', verdict: 'wrong', prompt: 'apple', correction: 'sêv' }],
      }),
    });
    const paths: SessionPaths = PRACTICE_PATHS;
    play({ sessionId: 'p1', exercises: [typed('t', 'apple')] }, { kind: 'practice', paths, dialect: undefined });
    await answerTyped('nan');
    await next();
    await answerTyped('sêv');
    await next();
    expect(await screen.findByRole('heading', { name: 'Review finished' })).toBeInTheDocument();
    expect(screen.getByText('sêv')).toHaveAttribute('lang', 'ku');
    expect(sent('retry')).toHaveLength(1);
    expect(calls.some((c) => c.path === '/practice/sessions/p1/complete')).toBe(true);
  });

  it('marks a Soranî item’s answer as Soranî in the results, whatever the others are', async () => {
    serve({
      'POST /practice/sessions/p1/answers': { verdict: 'wrong', accepted: false, correction: 'ماڵ', duplicate: false },
      'POST /practice/sessions/p1/retry': right,
      'POST /practice/sessions/p1/complete': results({
        correct: 0,
        total: 1,
        accuracy: 0,
        firstCompletion: undefined,
        mistakes: [{ exerciseId: 't', verdict: 'wrong', prompt: 'house', correction: 'ماڵ' }],
      }),
    });
    play(
      { sessionId: 'p1', exercises: [{ ...typed('t', 'house'), dialect: 'sorani' }] },
      { kind: 'practice', paths: PRACTICE_PATHS, dialect: undefined },
    );
    await answerTyped('x');
    await next();
    await answerTyped('ماڵ');
    await next();
    await screen.findByRole('heading', { name: 'Review finished' });
    const answer = within(screen.getByRole('heading', { name: 'To go over' }).closest('details')!).getByText('ماڵ');
    expect(answer).toHaveAttribute('lang', 'ckb');
    expect(answer).toHaveAttribute('dir', 'rtl');
    expect(sent('retry')).toHaveLength(1);
    expect(calls.some((c) => c.path === '/practice/sessions/p1/complete')).toBe(true);
  });
});

describe('Tips', () => {
  it('opens the skill’s grammar note over the lesson, drawn as elements and not as markup', async () => {
    serve({});
    play(
      { sessionId: 's1', exercises: [typed('t', 'apple')], answered: {} },
      { grammarMd: '# Silavkirin\n\n- **Silav** — hello\n\nSay it to anyone.\n\nسڵاو بۆ هەمووان.\n\n<img src=x onerror=alert(1)>' },
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Tips' }));
    const dialog = screen.getByRole('dialog', { name: 'Tips' });
    // One level under the dialog's own "Tips" heading.
    expect(within(dialog).getByRole('heading', { level: 3, name: 'Silavkirin' })).toBeInTheDocument();
    expect(within(dialog).getByText('Silav').tagName).toBe('STRONG');
    expect(dialog.querySelector('img')).toBeNull();
    // Each line finds its own direction: a Soranî line after an English one is not set left to right.
    expect(within(dialog).getByText('Say it to anyone.').closest('p')).toHaveAttribute('dir', 'auto');
    expect(within(dialog).getByText('سڵاو بۆ هەمووان.').closest('p')).toHaveAttribute('dir', 'auto');
    expect(dialog.querySelector('.grammar-note')).not.toHaveAttribute('dir');
    await act(async () => {
      await userEvent.keyboard('{Escape}');
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('takes no answer, and goes on from no feedback, from a key pressed while the Tips are open', async () => {
    serve({ 'POST /sessions/s1/answers': right });
    play(
      { sessionId: 's1', exercises: [{ id: 'mc', type: 'multiple_choice', options: ['a', 'b'] }, typed('t', 'apple')], answered: {} },
      { grammarMd: '# Silavkirin' },
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Tips' }));
    await userEvent.keyboard('1');
    expect(sent('answers')).toHaveLength(0);
    await act(async () => {
      await userEvent.keyboard('{Escape}');
    });

    await userEvent.keyboard('2');
    await check();
    await screen.findByRole('region', { name: 'Feedback' });
    await userEvent.click(screen.getByRole('button', { name: 'Tips' }));
    await userEvent.keyboard('{Enter}');
    // Still on the feedback behind the dialog.
    expect(screen.getByRole('region', { name: 'Feedback' })).toBeInTheDocument();
    expect(screen.queryByText('apple')).not.toBeInTheDocument();
  });
});

describe('how it feels on a touch screen', () => {
  it('buzzes crisp for a right answer, a gentle double for a wrong one, once at the end — and shows each on the answer', async () => {
    const vibrate = vi.fn((_pattern: VibratePattern) => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)', media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
    resetHaptics();
    serve({
      'POST /sessions/s1/answers': (body: unknown) =>
        (body as { exerciseId: string }).exerciseId === 'mc' ? right : { verdict: 'wrong', accepted: false, correction: 'sêv', duplicate: false },
      'POST /sessions/s1/retry': { verdict: 'wrong', accepted: false, correction: 'sêv' },
      'POST /sessions/s1/complete': results({ correct: 1, total: 2, accuracy: 0.5 }),
    });
    play({ sessionId: 's1', exercises: [{ id: 'mc', type: 'multiple_choice', options: ['av', 'nan'] }, typed('t', 'apple')], answered: {} });

    await userEvent.click(await screen.findByRole('button', { name: /av/ }));
    await check();
    await verdict('Aferîn!');
    // The buzz is paced to the answer's reveal, so it can land a moment after the words.
    await waitFor(() => expect(vibrate).toHaveBeenLastCalledWith(PATTERNS.correct));
    // The option chosen is the one that answers back (styles/motion.css).
    expect(screen.getByRole('button', { name: /av/ })).toHaveClass('is-right', 'is-chosen');
    await next();

    // A fast run can answer within the pacer's 60 ms, which would swallow the second buzz, so start from a still phone.
    resetHaptics();
    await answerTyped('sev');
    await screen.findByRole('region', { name: 'Feedback' });
    await waitFor(() => expect(vibrate).toHaveBeenLastCalledWith(PATTERNS.wrong));
    expect(screen.getByRole('textbox')).toHaveClass('is-wrong');
    await next();

    // The miss asked again, missed again; then the end, celebrated once.
    resetHaptics();
    await answerTyped('sev');
    await screen.findByRole('region', { name: 'Feedback' });
    await next();
    expect(await screen.findByRole('heading', { name: 'Lesson finished' })).toBeInTheDocument();
    await waitFor(() => expect(vibrate).toHaveBeenLastCalledWith(PATTERNS.celebrate));
    expect(vibrate.mock.calls.filter(([p]) => p === PATTERNS.celebrate)).toHaveLength(1);
    delete (navigator as { vibrate?: unknown }).vibrate;
  });
});
