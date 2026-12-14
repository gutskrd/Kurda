import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { POTION_GEWHER, questRows, type DeliveredExercise, type PlayableSession, type QuestDay } from '@kurda/shared';
import { jsonResponse, renderApp } from '../test/utils';
import { onLessonSound, resetLessonSounds } from '../lib/sounds';
import { Lesson } from '../pages/Lesson';
import { ChestScreen } from '../quests/ChestScreen';
import { QuestsBody } from '../quests/QuestsBody';
import type { QuestBoard } from '../quests/useQuestDay';
import { LESSON_PATHS, PRACTICE_PATHS, SessionPlayer } from './SessionPlayer';

/*
 * A lesson's hearts on the website against a fake API: the header's hearts and what they open, a heart breaking on a
 * miss, the last one, the out-of-hearts panel with a potion and without, drinking it (once, however often pressed, and
 * failing), trying again, the light word after a miss, the results' row, and the potion in a chest and on the quests sheet.
 */

interface Call {
  method: string;
  path: string;
  search: string;
  body: unknown;
}

type Reply = unknown | ((body: unknown) => unknown);

let calls: Call[] = [];
let heard: string[] = [];
let stopHearing: () => void = () => undefined;
/** Every animation the page started: on what, with which frames. */
let animations: Array<{ el: Element; keys: Keyframe[] }> = [];

function serve(routes: Record<string, Reply>): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const { pathname: path, search } = new URL(url);
      const method = init?.method ?? 'GET';
      const raw = init?.body;
      const body = typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw;
      if (path === '/me') return jsonResponse(200, { user: { id: 'me', username: 'me', emailVerified: true } });
      calls.push({ method, path, search, body });
      const reply = routes[`${method} ${path}`];
      if (reply === undefined) return jsonResponse(404, { code: 'NOT_FOUND', message: `no route ${method} ${path}` });
      const value = typeof reply === 'function' ? (reply as (b: unknown) => unknown)(body) : reply;
      const settled = await value;
      if (settled instanceof Error) throw settled;
      return settled instanceof Response ? settled : jsonResponse(200, settled);
    }),
  );
}

const sent = (method: string, path: string): Call[] => calls.filter((c) => c.method === method && c.path === path);

const typed = (id: string, prompt: string): DeliveredExercise => ({ id, type: 'translate', prompt });
const EXERCISES = [typed('a', 'hello'), typed('b', 'water'), typed('c', 'bread'), typed('d', 'house'), typed('e', 'tea')];
const wrong = { verdict: 'wrong', accepted: false, duplicate: false, correction: 'silav' };
const right = { verdict: 'correct', accepted: true, duplicate: false };
const miss = { verdict: 'wrong', accepted: false } as const;
const hit = { verdict: 'correct', accepted: true } as const;
/** The light words after a heart-costing miss, in the order they come. */
const SLIPS = ['Mistakes are how words stick.', 'Now you’ll remember this one.', 'Every slip teaches you something.', 'Even Hevalo trips over a word now and then.'] as const;

/** A lesson resumed with its hearts spent: one right and three wrong, the fifth exercise still to come. */
const SPENT: PlayableSession = { sessionId: 's1', exercises: EXERCISES, answered: { a: hit, b: miss, c: miss, d: miss }, hearts: { left: 0, max: 3 } };

const results = (over: Record<string, unknown> = {}) => ({
  correct: 1,
  total: 1,
  accuracy: 1,
  mistakes: [],
  xpAwarded: 10,
  streak: { current: 3, longest: 5, freezes: 0, lastActiveOn: '2026-12-09' },
  firstCompletion: false,
  ...over,
});

function Where(): React.JSX.Element {
  const { pathname } = useLocation();
  return <output data-testid="where">{pathname}</output>;
}

function play(session: PlayableSession, over: Partial<Parameters<typeof SessionPlayer>[0]> = {}): { onStartedAgain: ReturnType<typeof vi.fn> } {
  const onStartedAgain = vi.fn();
  renderApp(
    <>
      <SessionPlayer
        session={session}
        kind="lesson"
        paths={LESSON_PATHS}
        dialect="kurmanji"
        exitTo="/app/learn"
        exitLabel="Back to Learn"
        onPractise={vi.fn()}
        onStartedAgain={onStartedAgain}
        {...over}
      />
      <Where />
    </>,
    ['/app/learn/lesson/l1'],
  );
  return { onStartedAgain };
}

async function answer(text: string): Promise<void> {
  await userEvent.type(await screen.findByRole('textbox'), `${text}{Enter}`);
}

const hearts = (): HTMLElement => screen.getByRole('button', { name: /hearts left$/ });
const live = (): string => [...document.querySelectorAll('[aria-live="polite"]')].map((el) => el.textContent).join(' | ');
const panel = (): Promise<HTMLElement> => screen.findByRole('region', { name: 'Out of hearts' });
/** The potion card, its name led by "Drink" only while it can be drunk. */
const card = (within_: HTMLElement): HTMLElement => within(within_).getByRole('button', { name: /^(Drink, )?Potion, Fills your hearts again, / });
const pill = (card_: HTMLElement): HTMLElement | null => card_.querySelector('.potion-card-drink');
/** The parts an animation moved, by name. */
const moved = (): string[] => animations.map((a) => (a.el as HTMLElement).dataset.part ?? (a.el as HTMLElement).className);

/** Under reduced motion, as the reader's system asks. */
function reduceMotion(): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}

beforeEach(() => {
  calls = [];
  heard = [];
  animations = [];
  localStorage.clear();
  // The one-time word on the hearts is seen already, unless a test asks for it.
  localStorage.setItem('hevalo_hearts_hint_seen', '1');
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  resetLessonSounds();
  stopHearing = onLessonSound((s) => heard.push(s));
  Element.prototype.animate = function (this: Element, keys: Keyframe[] | PropertyIndexedKeyframes | null) {
    animations.push({ el: this, keys: (keys ?? []) as Keyframe[] });
    return { cancel: () => undefined } as unknown as Animation;
  };
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
});

afterEach(() => {
  stopHearing();
  delete (Element.prototype as { animate?: unknown }).animate;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the hearts in the lesson’s header', () => {
  it('sit at the end of the progress row as one control, read as how many are left', async () => {
    serve({});
    play({ sessionId: 's1', exercises: EXERCISES, answered: { a: hit, b: miss }, hearts: { left: 2, max: 3 } }, { potions: 2 });
    const meter = await screen.findByRole('button', { name: '2 of 3 hearts left' });
    expect(meter.closest('.lesson-top')).not.toBeNull();
    const all = meter.querySelectorAll('.heart-art');
    expect(all).toHaveLength(3);
    // Full ones first, the lost one last.
    expect([...all].map((h) => h.classList.contains('is-full'))).toEqual([true, true, false]);
    // The row is one control: the pictures inside say nothing of their own.
    expect(meter.querySelector('.heart-row')).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows no hearts in a review, or a lesson started without them', async () => {
    serve({});
    play({ sessionId: 's1', exercises: EXERCISES, answered: {} }, { kind: 'practice', paths: PRACTICE_PATHS });
    await screen.findByRole('textbox');
    expect(screen.queryByRole('button', { name: /hearts left/ })).toBeNull();
    expect(document.querySelector('.heart-art')).toBeNull();
  });

  it('opens what the hearts are, with the learner’s potions, and closes it with Escape without leaving', async () => {
    serve({});
    play({ sessionId: 's1', exercises: EXERCISES, answered: {}, hearts: { left: 3, max: 3 } }, { potions: 2 });
    await userEvent.click(await screen.findByRole('button', { name: '3 of 3 hearts left' }));
    const dialog = screen.getByRole('dialog', { name: 'Hearts' });
    expect(within(dialog).getByText(/Each lesson starts with three hearts\. A wrong first answer costs one/)).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: 'Your potions' })).toBeInTheDocument();
    expect(within(dialog).getByText('2 left')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Hearts' })).toBeNull());
    expect(screen.getByTestId('where')).toHaveTextContent('/app/learn/lesson/l1');
  });

  it('asks for the potions when the session came without them', async () => {
    serve({ 'GET /me/potions': { potions: 1 } });
    play({ sessionId: 's1', exercises: EXERCISES, answered: {}, hearts: { left: 3, max: 3 } });
    await userEvent.click(await screen.findByRole('button', { name: '3 of 3 hearts left' }));
    expect(await within(screen.getByRole('dialog', { name: 'Hearts' })).findByText('1 left')).toBeInTheDocument();
  });

  it('says once, by the hearts, what they are, and the word goes on a press', async () => {
    localStorage.removeItem('hevalo_hearts_hint_seen');
    serve({});
    play({ sessionId: 's1', exercises: EXERCISES, answered: {}, hearts: { left: 3, max: 3 } }, { potions: 0 });
    expect(await screen.findByText('Three hearts each lesson. A wrong first answer costs one.')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('textbox'));
    expect(screen.queryByText('Three hearts each lesson. A wrong first answer costs one.')).toBeNull();
    expect(localStorage.getItem('hevalo_hearts_hint_seen')).toBe('1');
  });
});

describe('losing a heart', () => {
  it('breaks the last full heart as the verdict rises, and says how many are left', async () => {
    serve({ 'POST /sessions/s1/answers': { ...wrong, hearts: { left: 2, max: 3 } } });
    play({ sessionId: 's1', exercises: EXERCISES, answered: {}, hearts: { left: 3, max: 3 } }, { potions: 2 });
    await answer('nope');
    await screen.findByRole('region', { name: 'Feedback' });
    expect(hearts()).toHaveAccessibleName('2 of 3 hearts left');
    expect(live()).toContain('2 of 3 hearts left');
    // The third heart gives way to its two halves, which tip apart and fall, and its chips burst out.
    const third = hearts().querySelectorAll('.heart-art')[2]!;
    const inThird = animations.filter((a) => third.contains(a.el)).map((a) => (a.el as HTMLElement).dataset.part);
    expect(inThird).toEqual(expect.arrayContaining(['heart', 'left', 'right', 'shards']));
    const left = animations.find((a) => third.contains(a.el) && (a.el as HTMLElement).dataset.part === 'left')!;
    expect(String(left.keys.at(-1)!.transform)).toMatch(/rotate\(-\d+deg\)/);
    expect(left.keys.at(-1)!.opacity).toBe(0);
    // Nothing else moved: the other hearts stay as they were.
    expect(animations.every((a) => third.contains(a.el))).toBe(true);
    // The miss is heard as any miss is, and nothing more.
    expect(heard).toEqual(['wrong']);
  });

  it('crossfades the heart under reduced motion, with nothing flying apart', async () => {
    reduceMotion();
    serve({ 'POST /sessions/s1/answers': { ...wrong, hearts: { left: 2, max: 3 } } });
    play({ sessionId: 's1', exercises: EXERCISES, answered: {}, hearts: { left: 3, max: 3 } }, { potions: 2 });
    await answer('nope');
    await screen.findByRole('region', { name: 'Feedback' });
    expect(moved()).toEqual(['heart']);
    expect(animations[0]!.keys.map((k) => k.opacity)).toEqual([1, 0]);
    expect(animations[0]!.keys.some((k) => k.transform)).toBe(false);
  });

  it('keeps every heart on a right answer', async () => {
    serve({ 'POST /sessions/s1/answers': { ...right, hearts: { left: 3, max: 3 } } });
    play({ sessionId: 's1', exercises: EXERCISES, answered: {}, hearts: { left: 3, max: 3 } }, { potions: 2 });
    await answer('silav');
    await screen.findByRole('region', { name: 'Feedback' });
    expect(hearts()).toHaveAccessibleName('3 of 3 hearts left');
    expect(animations).toEqual([]);
  });

  it('says calmly that it was the last heart, keeps Continue, and then waits with what the learner got right', async () => {
    serve({
      'POST /sessions/s1/answers': (body: unknown) => ((body as { exerciseId: string }).exerciseId === 'a' ? { ...right, hearts: { left: 1, max: 3 } } : { ...wrong, hearts: { left: 0, max: 3 } }),
    });
    play({ sessionId: 's1', exercises: EXERCISES, answered: {}, hearts: { left: 1, max: 3 } }, { potions: 1 });
    await answer('silav');
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await answer('nope');
    const sheet = await screen.findByRole('region', { name: 'Feedback' });
    expect(within(sheet).getByText('silav')).toBeInTheDocument();
    expect(within(sheet).getByText('That was your last heart.')).toBeInTheDocument();
    expect(within(sheet).queryByText(SLIPS[0])).toBeNull();
    expect(live()).toContain('That was your last heart.');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Continue' }));
    const out = await panel();
    expect(within(out).getByText('You got 1 right, and every miss taught you something.')).toBeInTheDocument();
    expect(within(out).getByRole('heading', { name: 'Out of hearts' })).toHaveFocus();
    // Nothing more is asked meanwhile.
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
  });

  it('waits the same when the server says the hearts ran out (spent in another tab)', async () => {
    serve({ 'POST /sessions/s1/answers': jsonResponse(409, { code: 'OUT_OF_HEARTS', message: 'no hearts are left' }), 'GET /me/potions': { potions: 0 } });
    play({ sessionId: 's1', exercises: EXERCISES, answered: {}, hearts: { left: 2, max: 3 } }, { potions: 0 });
    await answer('silav');
    await panel();
    expect(hearts()).toHaveAccessibleName('0 of 3 hearts left');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('a look back from an earlier lesson', () => {
  it('says where it is from, and a miss keeps every heart with no light word', async () => {
    serve({ 'POST /sessions/s1/answers': { ...wrong, hearts: { left: 3, max: 3 } } });
    play({ sessionId: 's1', exercises: [{ ...typed('r', 'apple'), review: true }, ...EXERCISES], answered: {}, hearts: { left: 3, max: 3 } }, { potions: 2 });
    expect(await screen.findByText('From an earlier lesson')).toBeInTheDocument();
    await answer('nope');
    const sheet = await screen.findByRole('region', { name: 'Feedback' });
    expect(hearts()).toHaveAccessibleName('3 of 3 hearts left');
    expect(animations).toEqual([]);
    expect(within(sheet).queryByText(SLIPS[0])).toBeNull();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Continue' }));
    // The lesson's own next question carries no such label.
    await screen.findByText('hello');
    expect(screen.queryByText('From an earlier lesson')).toBeNull();
  });
});

describe('a hard one', () => {
  it('names an item most learners miss, and a right first answer to it earns a word of its own', async () => {
    serve({ 'POST /sessions/s1/answers': right });
    play({ sessionId: 's1', exercises: [{ ...typed('h', 'apple'), hard: true }, ...EXERCISES], answered: {}, hearts: { left: 3, max: 3 } }, { potions: 2 });
    expect(await screen.findByText('A hard one')).toBeInTheDocument();
    await answer('sêv');
    const sheet = await screen.findByRole('region', { name: 'Feedback' });
    expect(within(sheet).getByText('That was a hard one, and you got it.')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Continue' }));
    await screen.findByText('hello');
    expect(screen.queryByText('A hard one')).toBeNull();
  });

  it('says nothing extra after a miss, and the earlier-lesson label wins over it', async () => {
    serve({ 'POST /sessions/s1/answers': { ...wrong, hearts: { left: 2, max: 3 } } });
    play({ sessionId: 's1', exercises: [{ ...typed('h', 'apple'), hard: true, review: true }, ...EXERCISES], answered: {}, hearts: { left: 3, max: 3 } }, { potions: 2 });
    expect(await screen.findByText('From an earlier lesson')).toBeInTheDocument();
    expect(screen.queryByText('A hard one')).toBeNull();
    await answer('nope');
    const sheet = await screen.findByRole('region', { name: 'Feedback' });
    expect(within(sheet).queryByText('That was a hard one, and you got it.')).toBeNull();
  });
});

describe('the light word after a miss', () => {
  it('follows a heart-costing miss with a line of its own, a different one each time', async () => {
    serve({ 'POST /sessions/s1/answers': (body: unknown) => ({ ...wrong, hearts: { left: (body as { exerciseId: string }).exerciseId === 'a' ? 2 : 1, max: 3 } }) });
    play({ sessionId: 's1', exercises: EXERCISES, answered: {}, hearts: { left: 3, max: 3 } }, { potions: 0 });
    await answer('nope');
    let sheet = await screen.findByRole('region', { name: 'Feedback' });
    const notes = [...sheet.querySelectorAll('.lesson-note')].map((n) => n.textContent);
    expect(notes).toEqual(['You will see this one again shortly.', SLIPS[0]]);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Continue' }));
    await answer('nope');
    sheet = await screen.findByRole('region', { name: 'Feedback' });
    expect(within(sheet).getByText(SLIPS[1])).toBeInTheDocument();
    expect(within(sheet).queryByText(SLIPS[0])).toBeNull();
  });

  it('goes on from the misses a resumed lesson already had, and comes round again after the fourth', async () => {
    serve({ 'POST /sessions/s1/answers': { ...wrong, hearts: { left: 2, max: 3 } } });
    play({ sessionId: 's1', exercises: EXERCISES, answered: { b: miss, c: miss }, hearts: { left: 3, max: 3 } }, { potions: 2 });
    await answer('nope');
    expect(await screen.findByText(SLIPS[2])).toBeInTheDocument();
    cleanup();
    play({ sessionId: 's1', exercises: EXERCISES, answered: { b: miss, c: miss, d: miss, e: miss }, hearts: { left: 3, max: 3 } }, { potions: 2 });
    await answer('nope');
    expect(await screen.findByText(SLIPS[0])).toBeInTheDocument();
  });

  it('says it in a lesson without hearts too, but never on a second try or a right answer', async () => {
    serve({ 'POST /sessions/s1/answers': wrong, 'POST /sessions/s1/retry': wrong });
    play({ sessionId: 's1', exercises: [typed('a', 'hello')], answered: {} });
    await answer('nope');
    expect(await screen.findByText(SLIPS[0])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByText('Second try');
    await answer('nope again');
    const sheet = await screen.findByRole('region', { name: 'Feedback' });
    expect(within(sheet).queryByText(SLIPS[0])).toBeNull();
    expect(within(sheet).queryByText(SLIPS[1])).toBeNull();
  });
});

describe('out of hearts', () => {
  it('offers the potion first and trying again beside it, and shows again on coming back', async () => {
    serve({});
    play(SPENT, { potions: 2 });
    const out = await panel();
    expect(within(out).getByText('You got 1 right, and every miss taught you something.')).toBeInTheDocument();
    expect(within(out).getByText('Drink a potion to carry on from here, or try the lesson again from the start. Trying again is always free.')).toBeInTheDocument();
    const potion = card(out);
    expect(potion).toBeEnabled();
    expect(potion).toHaveTextContent('Potion');
    expect(potion).toHaveTextContent('Fills your hearts again');
    expect(potion).toHaveTextContent('2 left');
    // One button, with a full-width Drink across its foot whose word leads the name.
    expect(potion).toHaveAccessibleName('Drink, Potion, Fills your hearts again, 2 left');
    expect(pill(potion)).toHaveTextContent('Drink');
    expect(pill(potion)).toHaveAttribute('aria-hidden', 'true');
    expect(pill(potion)).not.toHaveClass('is-off');
    expect(within(out).getByRole('button', { name: 'Try again' })).toHaveClass('btn-secondary');
    // Three empty hearts, larger, over it all.
    expect(out.querySelectorAll('.heart-art')).toHaveLength(4);
    expect(out.querySelectorAll('.heart-row .heart-art.is-full')).toHaveLength(0);
    // Leaving is a quiet button with its way-out icon, turned for right-to-left; it keeps the session and sends nothing.
    const leave = within(out).getByRole('link', { name: 'Leave lesson' });
    expect(leave).not.toHaveClass('link-btn');
    expect(leave.querySelector('svg')).toHaveClass('flip-rtl');
    await userEvent.click(leave);
    expect(screen.getByTestId('where')).toHaveTextContent('/app/learn');
    expect(sent('POST', '/sessions/s1/potion')).toEqual([]);
    expect(sent('POST', '/sessions/s1/restart')).toEqual([]);
  });

  it('with no potion, says where they are found, dims the potion and makes trying again the way on', async () => {
    serve({});
    play(SPENT, { potions: 0 });
    const out = await panel();
    expect(within(out).getByText('No potions yet. Brass and gold quest chests hold them, and gems buy them.')).toBeInTheDocument();
    expect(card(out)).toBeDisabled();
    expect(card(out)).toHaveTextContent('None left');
    expect(card(out)).toHaveAccessibleName('Potion, Fills your hearts again, None left');
    expect(pill(card(out))).toBeNull();
    expect(within(out).getByRole('button', { name: 'Try again' })).toHaveClass('btn-primary');
  });

  it('with no potion, buys one for gems, and the card is ready to drink', async () => {
    serve({ 'POST /me/potions/buy': { potions: 1, gewher: 40 } });
    play(SPENT, { potions: 0 });
    const out = await panel();
    await userEvent.click(within(out).getByRole('button', { name: `Buy one for ${POTION_GEWHER} gems` }));
    await waitFor(() => expect(card(out)).toBeEnabled());
    expect(card(out)).toHaveAccessibleName('Drink, Potion, Fills your hearts again, 1 left');
    expect(within(out).queryByRole('button', { name: /^Buy one/ })).toBeNull();
    expect(sent('POST', '/me/potions/buy')[0]?.body).toEqual({ requestId: expect.any(String) });
  });

  it('says where more gems come from when there are too few for a potion', async () => {
    serve({ 'POST /me/potions/buy': jsonResponse(402, { code: 'INSUFFICIENT_FUNDS', message: 'not enough Gewher' }) });
    play(SPENT, { potions: 0 });
    const out = await panel();
    await userEvent.click(within(out).getByRole('button', { name: `Buy one for ${POTION_GEWHER} gems` }));
    expect(await within(out).findByText('Not enough gems yet. Quest chests, the daily reward and your garden bring more.')).toBeInTheDocument();
    expect(card(out)).toBeDisabled();
  });

  it('hides Drink while offline, keeping the card, and brings it back with the connection', async () => {
    serve({});
    play(SPENT, { potions: 2 });
    const out = await panel();
    act(() => void window.dispatchEvent(new Event('offline')));
    expect(card(out)).toHaveAccessibleName('Potion, Fills your hearts again, 2 left');
    expect(pill(card(out))).toBeNull();
    expect(card(out)).toBeEnabled();
    act(() => void window.dispatchEvent(new Event('online')));
    expect(card(out)).toHaveAccessibleName('Drink, Potion, Fills your hearts again, 2 left');
    expect(pill(card(out))).not.toBeNull();
  });

  it('says only that every miss taught something when nothing was right', async () => {
    serve({});
    play({ ...SPENT, answered: { a: miss, b: miss, c: miss } }, { potions: 1 });
    const out = await panel();
    expect(within(out).getByText('Every miss taught you something.')).toBeInTheDocument();
    expect(within(out).queryByText(/You got/)).toBeNull();
  });
});

describe('drinking the potion', () => {
  it('drinks it once however often it is pressed, fills the hearts one by one, and goes on from the same exercise', async () => {
    let answer_: (value: unknown) => void = () => undefined;
    serve({ 'POST /sessions/s1/potion': () => new Promise((resolve) => (answer_ = resolve)) });
    play(SPENT, { potions: 2 });
    const out = await panel();
    const potion = card(out);
    await userEvent.click(potion);
    // Working on it: the card says so, and another press sends nothing more.
    expect(potion).toHaveAttribute('aria-busy', 'true');
    expect(potion).toHaveClass('is-working');
    expect(potion).toHaveAccessibleName('Potion, Fills your hearts again, 2 left');
    // Drink stays, dimmed, so the card keeps its height.
    expect(pill(potion)).toHaveClass('is-off');
    await userEvent.click(potion);
    await userEvent.click(within(out).getByRole('button', { name: 'Try again' }));
    expect(sent('POST', '/sessions/s1/potion')).toHaveLength(1);
    expect(sent('POST', '/sessions/s1/potion')[0]!.body).toEqual({ left: 0 });
    expect(sent('POST', '/sessions/s1/restart')).toHaveLength(0);

    answer_({ hearts: { left: 3, max: 3 }, potions: 1 });
    // The flask is drunk where it was pressed, and the hearts fill one after another.
    await waitFor(() => expect(potion).toHaveClass('is-drinking'));
    expect(potion).toHaveTextContent('1 left');
    expect(pill(potion)).toHaveClass('is-off');
    expect(heard).toEqual(['potion']);
    const fills = animations.filter((a) => out.querySelector('.heart-row')!.contains(a.el) && (a.el as HTMLElement).dataset.part === 'heart');
    expect(fills).toHaveLength(3);
    expect(fills.map((a) => a.keys.at(-1)!.transform)).toEqual(['scale(1)', 'scale(1)', 'scale(1)']);
    expect(moved()).toEqual(expect.arrayContaining(['shine', 'cork', 'bubbles']));

    // Then the panel goes, and the exercise after the last answered comes.
    expect(await screen.findByText('tea', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Out of hearts' })).toBeNull();
    expect(hearts()).toHaveAccessibleName('3 of 3 hearts left');
    expect(sent('POST', '/sessions/s1/potion')).toHaveLength(1);
  });

  it('crossfades the flask and the hearts under reduced motion, with no movement', async () => {
    reduceMotion();
    serve({ 'POST /sessions/s1/potion': { hearts: { left: 3, max: 3 }, potions: 0 } });
    play(SPENT, { potions: 1 });
    await userEvent.click(card(await panel()));
    expect(await screen.findByText('tea', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(animations.length).toBeGreaterThan(0);
    expect(animations.every((a) => a.keys.every((k) => k.transform === undefined))).toBe(true);
  });

  it('says quietly when it did not work and shows the count the server has', async () => {
    serve({
      'POST /sessions/s1/potion': jsonResponse(409, { code: 'NO_POTION', message: 'no potion is left' }),
      'GET /me/potions': { potions: 0 },
    });
    play(SPENT, { potions: 1 });
    const out = await panel();
    await userEvent.click(card(out));
    expect(await within(out).findByText('That potion didn’t work. Tap the potion again.')).toHaveAttribute('role', 'status');
    await waitFor(() => expect(card(out)).toBeDisabled());
    expect(card(out)).toHaveTextContent('None left');
    expect(within(out).getByRole('button', { name: 'Try again' })).toHaveClass('btn-primary');
    expect(heard).toEqual([]);
  });

  it('lets a drink that never arrived be tried again', async () => {
    let tries = 0;
    serve({
      'POST /sessions/s1/potion': () => (++tries === 1 ? new TypeError('Failed to fetch') : { hearts: { left: 3, max: 3 }, potions: 0 }),
      'GET /me/potions': { potions: 1 },
    });
    play(SPENT, { potions: 1 });
    const out = await panel();
    await userEvent.click(card(out));
    expect(await within(out).findByText('That potion didn’t work. Tap the potion again.')).toBeInTheDocument();
    await waitFor(() => expect(card(out)).not.toHaveAttribute('aria-disabled'));
    expect(card(out)).toHaveAccessibleName('Drink, Potion, Fills your hearts again, 1 left');
    await userEvent.click(card(out));
    expect(await screen.findByText('tea', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(sent('POST', '/sessions/s1/potion')).toHaveLength(2);
  });

  it('finishes the lesson once the hearts are back when its last answer spent the last one', async () => {
    serve({
      'POST /sessions/s1/answers': { ...wrong, hearts: { left: 0, max: 3 } },
      'POST /sessions/s1/potion': { hearts: { left: 3, max: 3 }, potions: 0 },
      'POST /sessions/s1/retry': right,
      'POST /sessions/s1/complete': results({ correct: 0, accuracy: 0, hearts: { left: 3, max: 3 } }),
    });
    play({ sessionId: 's1', exercises: [typed('a', 'hello')], answered: {}, hearts: { left: 1, max: 3 } }, { potions: 1 });
    await answer('nope');
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await panel();
    expect(sent('POST', '/sessions/s1/complete')).toHaveLength(0);
    await userEvent.click(card(await panel()));
    // The missed exercise still comes back for its second try, and the lesson finishes after it.
    expect(await screen.findByText('Second try', {}, { timeout: 3000 })).toBeInTheDocument();
    await answer('hello');
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(sent('POST', '/sessions/s1/complete')).toHaveLength(1));
    // Every heart is back, but one was lost on the way: no all-kept moment, and the miss is counted as learned.
    const row = (await screen.findByText('One mistake, one new thing learned.')).closest('li')!;
    expect(row).not.toHaveClass('is-all');
    expect(screen.queryByText('You kept all three hearts!')).toBeNull();
  });
});

describe('starting again', () => {
  const view = (over: Record<string, unknown>) => ({
    lessonId: 'l1',
    expiresAt: '2026-12-11T00:00:00Z',
    completed: false,
    grammarMd: null,
    dialect: 'kurmanji',
    ...SPENT,
    potions: 1,
    ...over,
  });

  it('asks for hearts with a lesson, and starts it again for free with every heart, from the first exercise', async () => {
    serve({
      'GET /lessons/l1/session': view({}),
      'POST /sessions/s1/restart': view({ sessionId: 's2', answered: {}, hearts: { left: 3, max: 3 } }),
    });
    renderApp(
      <Routes>
        <Route path="/app/learn/lesson/:lessonId" element={<Lesson />} />
      </Routes>,
      ['/app/learn/lesson/l1'],
    );
    const out = await panel();
    expect(sent('GET', '/lessons/l1/session')[0]!.search).toBe('?hearts=1');
    await userEvent.click(within(out).getByRole('button', { name: 'Try again' }));
    // No question first: the lesson is simply there again, from its start, with every heart filling in.
    expect(await screen.findByText('hello')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hearts()).toHaveAccessibleName('3 of 3 hearts left');
    expect(screen.getByRole('progressbar', { name: 'Progress' })).toHaveAttribute('aria-valuenow', '0');
    const fills = animations.filter((a) => hearts().contains(a.el) && (a.el as HTMLElement).dataset.part === 'heart');
    expect(fills).toHaveLength(3);
    expect(sent('POST', '/sessions/s1/restart')).toHaveLength(1);
    expect(sent('GET', '/lessons/l1/session')).toHaveLength(1);
  });

  it('says why when the lesson could not be started again, and stays', async () => {
    serve({ 'POST /sessions/s1/restart': jsonResponse(500, { code: 'INTERNAL', message: 'boom' }) });
    const { onStartedAgain } = play(SPENT, { potions: 0 });
    const out = await panel();
    await userEvent.click(within(out).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(within(out).getByRole('status')).not.toBeEmptyDOMElement());
    expect(onStartedAgain).not.toHaveBeenCalled();
    expect(within(out).getByRole('button', { name: 'Try again' })).toBeEnabled();
  });
});

describe('the results', () => {
  async function finish(kept: { left: number; max: number } | undefined): Promise<void> {
    serve({
      'POST /sessions/s1/answers': { ...right, hearts: { left: 3, max: 3 } },
      'POST /sessions/s1/complete': results(kept ? { hearts: kept } : {}),
    });
    play({ sessionId: 's1', exercises: [typed('a', 'hello')], answered: {}, hearts: kept ? { left: 3, max: 3 } : undefined }, { potions: 0 });
    await answer('silav');
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { name: /Perfect|Lesson complete|Great/ });
  }

  it('shows the hearts the lesson kept, the rest empty', async () => {
    await finish({ left: 2, max: 3 });
    const row = screen.getByText('Hearts kept').closest('li')!;
    const shown = within(row).getByRole('img', { name: '2 of 3 hearts kept' });
    expect([...shown.querySelectorAll('.heart-art')].map((h) => h.classList.contains('is-full'))).toEqual([true, true, false]);
    expect(row).not.toHaveClass('is-all');
  });

  it('makes all three kept the lesson’s moment, the hearts filling with their shine', async () => {
    await finish({ left: 3, max: 3 });
    const row = screen.getByText('You kept all three hearts!').closest('li')!;
    expect(row).toHaveClass('is-all');
    expect(within(row).queryByText(/learned/)).toBeNull();
    expect(within(row).getByRole('img', { name: '3 of 3 hearts kept' })).toBeInTheDocument();
    const lit = animations.filter((a) => row.contains(a.el)).map((a) => (a.el as HTMLElement).dataset.part);
    expect(lit.filter((p) => p === 'shine')).toHaveLength(3);
  });

  it('counts each heart lost as something learned', async () => {
    let lost = 0;
    serve({
      'POST /sessions/s1/answers': () => ({ ...wrong, hearts: { left: 3 - ++lost, max: 3 } }),
      'POST /sessions/s1/retry': right,
      'POST /sessions/s1/complete': results({ correct: 0, accuracy: 0, hearts: { left: 1, max: 3 } }),
    });
    play({ sessionId: 's1', exercises: [typed('a', 'hello'), typed('b', 'water')], answered: {}, hearts: { left: 3, max: 3 } }, { potions: 0 });
    for (const given of ['nope', 'nope', 'hello', 'water']) {
      await answer(given);
      await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    }
    const row = (await screen.findByText('2 mistakes, 2 new things learned.')).closest('li')!;
    expect(within(row).getByText('Hearts kept')).toBeInTheDocument();
    expect(within(row).getByRole('img', { name: '1 of 3 hearts kept' })).toBeInTheDocument();
  });

  it('has no hearts row for a lesson without them, and no word of a store anywhere', async () => {
    await finish(undefined);
    expect(screen.queryByText('Hearts kept')).toBeNull();
    expect(screen.queryByText(/Hevalo\+|Buy|Shop/)).toBeNull();
  });
});

describe('the potion outside lessons', () => {
  it('lands beside the Zêr when a chest held one, with its art', async () => {
    serve({ 'POST /me/quests/q2/claim': { questId: 'q2', tier: 'rare', currency: 'zer', amount: 20, balance: 120, earnsZer: true, potion: true } });
    renderApp(<ChestScreen chests={[{ id: 'q2', chest: 'rare' }]} onOpened={vi.fn()} onClose={vi.fn()} doneLabel="Continue" />);
    const dialog = screen.getByRole('dialog', { name: 'Brass chest' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Open chest' }));
    expect(await within(dialog).findByText('+1 potion')).toBeInTheDocument();
    expect(within(dialog).getByText('+20 Zêr')).toBeInTheDocument();
    expect(dialog.querySelectorAll('.chest-tiles .chest-tile')).toHaveLength(2);
    expect(dialog.querySelector('.chest-tiles .potion-art')).not.toBeNull();
  });

  it('lands alone for a learner who earns no Zêr', async () => {
    serve({ 'POST /me/quests/q3/claim': { questId: 'q3', tier: 'epic', currency: 'zer', amount: 0, balance: 0, earnsZer: false, potion: true } });
    renderApp(<ChestScreen chests={[{ id: 'q3', chest: 'epic' }]} onOpened={vi.fn()} onClose={vi.fn()} doneLabel="Continue" />);
    const dialog = screen.getByRole('dialog', { name: 'Gold chest' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Open chest' }));
    expect(await within(dialog).findByText('+1 potion')).toBeInTheDocument();
    expect(within(dialog).queryByText(/Zêr/)).toBeNull();
    expect(dialog.querySelectorAll('.chest-tiles .chest-tile')).toHaveLength(1);
  });

  it('is counted on the daily quests, with where potions are found', async () => {
    serve({ 'GET /me/potions': { potions: 2 } });
    const day: QuestDay = {
      date: '2026-12-10',
      monthDone: 3,
      waiting: [],
      quests: [{ id: 'q1', kind: 'streak', target: 1, progress: 1, chest: 'common', claimable: false, claimed: true }],
    };
    const board: QuestBoard = { day, error: null, loading: false, reload: vi.fn(), rows: questRows(day), earlier: [], chests: [], done: 1, opened: vi.fn() };
    renderApp(<QuestsBody board={board} active onOpenChest={vi.fn()} />);
    const row = await screen.findByRole('region', { name: 'Your potions' });
    expect(within(row).getByText('2 left')).toBeInTheDocument();
    expect(within(row).getByText('Found in brass and gold quest chests, and bought with gems.')).toBeInTheDocument();
  });
});
