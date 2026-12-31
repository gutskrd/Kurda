import { describe, expect, it } from 'vitest';
import {
  QUIZ_HURRY_MS,
  QUIZ_LAST_TIMES,
  QUIZ_OPTIONS,
  QUIZ_POINTS,
  QUIZ_QUESTION_MS,
  QUIZ_REVEAL_MS,
  QUIZ_SEATS_FREE,
  QUIZ_SEATS_PLUS,
  quizOptions,
  quizOptionTexts,
  quizPlayerSeats,
  quizPoints,
  quizRules as R,
  type QuizQuestion,
  type QuizState,
} from './rules.js';

// stand-in Kurdish for the fixtures, never shown to a learner
const T0 = 1_700_000_000_000;
const DECK: QuizQuestion[] = [
  { ku: 'av', options: [{ en: 'bread' }, { en: 'water' }, { en: 'house' }, { en: 'tree' }], answer: 1 },
  { ku: 'nan', options: [{ en: 'bread' }, { en: 'water' }, { en: 'sun' }, { en: 'road' }], answer: 0 },
];
/** The host in seat 1 and `players` more after it. */
const seats = (players: number) => Array.from({ length: players + 1 }, (_, i) => ({ seat: i + 1, team: null, bot: null, host: i === 0 }));

function start(players = 3, deck = DECK): QuizState {
  return R.init({ dialect: 'kmr', questions: 5, deck }, seats(players), { now: T0, seed: 's' });
}

function answer(state: QuizState, seat: number, choice: number, at = T0 + 1000): QuizState {
  const r = R.apply(state, seat, { choice }, at);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}

describe('the room’s size', () => {
  it('seats eight players for a free host and fifty for a member', () => {
    expect(quizPlayerSeats(false)).toBe(QUIZ_SEATS_FREE);
    expect(quizPlayerSeats(true)).toBe(QUIZ_SEATS_PLUS);
    expect(QUIZ_SEATS_FREE).toBe(8);
    expect(QUIZ_SEATS_PLUS).toBe(50);
  });
});

describe('the start', () => {
  it('makes a host who plays along a player like the rest, with no one presenting', () => {
    const s = R.init({ dialect: 'kmr', questions: 5, deck: DECK }, seats(2).map((x) => ({ ...x, host: false })), { now: T0, seed: 's' });
    expect(s.host).toBeNull();
    expect(s.players).toEqual([1, 2, 3]);
    expect(R.viewFor(s, 1).role).toBe('player');
  });

  it('opens the first question for every player but the host, who presents', () => {
    const s = start();
    expect(s.host).toBe(1);
    expect(s.players).toEqual([2, 3, 4]);
    expect(s.phase).toBe('question');
    expect(s.endsAt - s.opensAt).toBe(QUIZ_QUESTION_MS);
    expect(R.waitingFor(s)).toEqual([2, 3, 4]);
  });

  it('is over at once, and counts for nothing, with no questions or nobody to answer them', () => {
    expect(R.finished(start(3, []))).toBe(true);
    expect(R.counted!(start(3, []))).toBe(false);
    expect(R.finished(start(0))).toBe(true);
  });
});

describe('scoring', () => {
  it('pays a right answer more the sooner it comes, and a wrong one nothing', () => {
    expect(quizPoints(0)).toBe(QUIZ_POINTS.most);
    expect(quizPoints(QUIZ_QUESTION_MS)).toBe(QUIZ_POINTS.least);
    expect(quizPoints(QUIZ_QUESTION_MS / 2)).toBe(900);
    expect(quizPoints(-5)).toBe(QUIZ_POINTS.most);
    expect(quizPoints(QUIZ_QUESTION_MS * 3)).toBe(QUIZ_POINTS.least);

    let s = start();
    s = answer(s, 2, 1, T0 + 2000);
    s = answer(s, 3, 1, T0 + 10_000);
    s = answer(s, 4, 0, T0 + 1000);
    // everyone in: the question closes at once and the right answer is shown
    expect(s.phase).toBe('reveal');
    expect(s.scores).toEqual({ '2': quizPoints(2000), '3': quizPoints(10_000), '4': 0 });
    expect(s.scores['2']!).toBeGreaterThan(s.scores['3']!);
    expect(s.right).toEqual({ '2': 1, '3': 1, '4': 0 });
  });

  it('moves on after the reveal, and ends on the last question with places that share ties', () => {
    let s = start();
    for (const seat of [2, 3, 4]) s = answer(s, seat, 1, T0 + 1000);
    expect(R.dueAt(s)).toBe(T0 + 1000 + QUIZ_REVEAL_MS);
    s = R.timeout(s, [], T0 + 1000 + QUIZ_REVEAL_MS);
    expect(s.phase).toBe('question');
    expect(s.index).toBe(1);
    const at = T0 + 1000 + QUIZ_REVEAL_MS;
    s = answer(s, 2, 0, at + 500);
    s = answer(s, 3, 0, at + 500);
    s = answer(s, 4, 2, at + 500);
    s = R.timeout(s, [], at + 500 + QUIZ_REVEAL_MS);
    expect(R.finished(s)).toBe(true);
    expect(R.counted!(s)).toBe(true);
    const places = R.places(s);
    expect(places.map((p) => [p.seat, p.place])).toEqual([
      [2, 1],
      [3, 1],
      [4, 3],
    ]);
  });
});

describe('the last question', () => {
  it('scores double, and says so while it is open', () => {
    let s = start(1);
    expect(R.viewFor(s, 2).times).toBe(1);
    s = R.timeout(answer(s, 2, 1, T0), [], T0 + QUIZ_REVEAL_MS);
    expect(R.viewFor(s, 2).times).toBe(QUIZ_LAST_TIMES);
    s = answer(s, 2, 0, s.opensAt);
    expect(R.viewFor(s, 2).mine).toEqual({ choice: 0, points: QUIZ_LAST_TIMES * QUIZ_POINTS.most });
    expect(s.scores['2']).toBe((1 + QUIZ_LAST_TIMES) * QUIZ_POINTS.most);
  });

  it('is an ordinary one in a night of a single question', () => {
    expect(R.viewFor(start(1, DECK.slice(0, 1)), 2).times).toBe(1);
  });
});

describe('answering', () => {
  it('takes one answer a player a question', () => {
    const s = answer(start(), 2, 1);
    const again = R.apply(s, 2, { choice: 2 }, T0 + 1500);
    expect(again).toEqual({ ok: false, reason: 'answered' });
  });

  it('refuses an answer after the question closed, and one before it opened', () => {
    const s = start();
    expect(R.apply(s, 2, { choice: 1 }, T0 + QUIZ_QUESTION_MS)).toEqual({ ok: false, reason: 'closed' });
    expect(R.apply(s, 2, { choice: 1 }, T0 - 1)).toEqual({ ok: false, reason: 'closed' });
    const shown = R.timeout(s, [2, 3, 4], T0 + QUIZ_QUESTION_MS);
    expect(shown.phase).toBe('reveal');
    expect(R.apply(shown, 2, { choice: 1 }, T0 + QUIZ_QUESTION_MS + 10)).toEqual({ ok: false, reason: 'closed' });
  });

  it('never takes an answer from the host or a watcher, nor an option that is not there', () => {
    const s = start();
    expect(R.mayMove!(s, 9)).toBe(false);
    expect(R.mayMove!(s, 2)).toBe(true);
    expect(R.mayMove!(R.drop(s, 2, T0 + 10), 2)).toBe(false);
    expect(R.apply(s, 1, { choice: 1 }, T0 + 1000)).toEqual({ ok: false, reason: 'not-playing' });
    expect(R.apply(s, 9, { choice: 1 }, T0 + 1000)).toEqual({ ok: false, reason: 'not-playing' });
    expect(R.apply(s, 2, { choice: QUIZ_OPTIONS }, T0 + 1000)).toEqual({ ok: false, reason: 'bad-choice' });
    expect(R.apply(s, 2, { choice: 1.5 }, T0 + 1000)).toEqual({ ok: false, reason: 'bad-choice' });
  });

  it('passes over an away player so the rest need not wait, yet takes their answer if they come back in time', () => {
    let s = answer(answer(start(), 2, 1), 3, 1);
    s = R.timeout(s, [4], T0 + 5000);
    expect(s.phase).toBe('reveal');
    s = R.timeout(s, [], s.endsAt);
    s = answer(s, 2, 0, s.opensAt + 100);
    s = R.timeout(s, [4], s.opensAt + 5000);
    expect(s.phase).toBe('question');
    s = answer(s, 4, 0, s.opensAt + 6000);
    expect(s.answers['4']?.choice).toBe(0);
  });
});

describe('going on without waiting for a clock', () => {
  const done = (state: QuizState, seat: number, at: number): QuizState => {
    const r = R.apply(state, seat, { done: state.phase === 'reveal' ? 'reveal' : 'question', index: state.index }, at);
    if (!r.ok) throw new Error(r.reason);
    return r.state;
  };
  const revealed = (): QuizState => answer(answer(answer(start(), 2, 1), 3, 1), 4, 0);

  it('brings the next question once every player is ready, and soon once half of them are', () => {
    let s = revealed();
    expect(R.viewFor(s, 2).ready).toEqual({ done: 0, of: 3, mine: false });
    const at = T0 + 2000;
    s = done(s, 2, at);
    expect(R.viewFor(s, 2).ready).toEqual({ done: 1, of: 3, mine: true });
    expect(s.endsAt).toBe(T0 + 1000 + QUIZ_REVEAL_MS);
    // the same press twice is one
    expect(done(s, 2, at)).toBe(s);
    s = done(s, 3, at);
    expect(s).toMatchObject({ phase: 'reveal', endsAt: at + QUIZ_HURRY_MS });
    s = done(s, 4, at + 100);
    expect(s).toMatchObject({ phase: 'question', index: 1, opensAt: at + 100 });
    expect(R.viewFor(s, 2).ready).toBeNull();
  });

  it('waits for nobody who has gone, or was passed over while away', () => {
    let s = R.timeout(answer(answer(start(), 2, 1), 3, 1), [4], T0 + 5000);
    expect(R.viewFor(s, 1).ready).toMatchObject({ of: 2 });
    s = done(s, 2, T0 + 6000);
    expect(R.drop(s, 3, T0 + 6500)).toMatchObject({ phase: 'question', index: 1 });
  });

  it('lets the host close the question and bring the next, and nobody else close one', () => {
    let s = answer(start(), 2, 1);
    expect(done(s, 3, T0 + 1500)).toBe(s);
    s = done(s, 1, T0 + 2000);
    expect(s).toMatchObject({ phase: 'reveal', scores: { 2: expect.any(Number) } });
    s = done(s, 1, T0 + 3000);
    expect(s).toMatchObject({ phase: 'question', index: 1 });
    // pressed just as somebody else brought this question: it must not close it
    const late = R.apply(s, 1, { done: 'reveal', index: 0 }, T0 + 3010);
    expect(late.ok && late.state).toBe(s);
    expect(R.apply(revealed(), 9, { done: 'reveal', index: 0 }, T0 + 3010)).toEqual({ ok: false, reason: 'not-playing' });
  });

  it('reads a night saved before anybody could be ready', () => {
    const old = revealed();
    delete old.ready;
    expect(R.viewFor(old, 2).ready).toEqual({ done: 0, of: 3, mine: false });
    expect(done(done(done(old, 2, T0 + 2000), 3, T0 + 2000), 4, T0 + 2000).index).toBe(1);
  });
});

describe('leaving', () => {
  it('runs on when the host leaves, and ends uncounted when every player has gone', () => {
    let s = R.drop(start(), 1, T0 + 100);
    expect(s.phase).toBe('question');
    s = R.drop(s, 2, T0 + 200);
    s = R.drop(s, 3, T0 + 300);
    expect(R.finished(s)).toBe(false);
    s = R.drop(s, 4, T0 + 400);
    expect(R.finished(s)).toBe(true);
    expect(R.counted!(s)).toBe(false);
  });

  it('closes the question once everyone left has answered', () => {
    let s = answer(answer(start(), 2, 1), 3, 1);
    s = R.drop(s, 4, T0 + 1500);
    expect(s.phase).toBe('reveal');
  });
});

describe('what each one sees', () => {
  it('hides the right answer and the others’ choices until the question closes', () => {
    const s = answer(start(), 2, 1);
    const host = R.viewFor(s, 1);
    expect(host.role).toBe('host');
    expect(host.question?.ku).toBe('av');
    expect(host.answer).toBeNull();
    expect(host.tally).toBeNull();
    expect(host.mine).toBeNull();
    expect(host.answered).toBe(1);
    expect(host.players).toBe(3);
    const other = R.viewFor(s, 3);
    expect(other.role).toBe('player');
    expect(other.mine).toEqual({ choice: null, points: null });
    expect(JSON.stringify(other)).not.toContain('"choice":1');
    expect(R.viewFor(s, 2).mine).toEqual({ choice: 1, points: null });
    expect(R.viewFor(s, null).role).toBe('watcher');
  });

  it('shows the right answer, how many chose each option and the scores once it closes', () => {
    let s = answer(answer(start(), 2, 1, T0), 3, 0);
    s = answer(s, 4, 1, T0 + QUIZ_QUESTION_MS - 1);
    const v = R.viewFor(s, 2);
    expect(v.phase).toBe('reveal');
    expect(v.answer).toBe(1);
    expect(v.tally).toEqual([1, 2, 0, 0]);
    expect(v.mine).toEqual({ choice: 1, points: QUIZ_POINTS.most });
    expect(v.standings.map((x) => x.seat)).toEqual([2, 4, 3]);
  });
});

describe('the kinds of question', () => {
  const sides = { words: ['nan', 'av', 'mal', 'dar'], options: [{ en: 'bread', de: 'Brot' }, { en: 'water', de: 'Wasser' }, { en: 'house', de: 'Haus' }, { en: 'tree', de: 'Baum' }] };
  const open = (q: QuizQuestion) => R.viewFor(start(1, [q, ...DECK]), 2).question!;
  const closed = (q: QuizQuestion) => R.viewFor(R.timeout(start(1, [q, ...DECK]), [2], T0 + 1000), 2).question!;

  it('never says a word’s meaning, or a meaning’s word, before the question closes', () => {
    const meaning: QuizQuestion = { kind: 'meaning', ku: 'av', ...sides, answer: 1 };
    expect(open(meaning)).toMatchObject({ kind: 'meaning', ku: 'av', meaning: null, words: null, options: sides.options });
    expect(quizOptions(open(meaning), 'de')[1]).toEqual({ text: 'Wasser', kurdish: false, other: null });
    expect(quizOptions(closed(meaning), 'de')[0]).toEqual({ text: 'Brot', kurdish: false, other: 'nan' });

    const word: QuizQuestion = { ...meaning, kind: 'word' };
    expect(open(word)).toMatchObject({ kind: 'word', ku: null, meaning: { en: 'water' }, words: sides.words, options: null });
    expect(quizOptions(open(word), 'en')[1]).toEqual({ text: 'av', kurdish: true, other: null });
    expect(quizOptions(closed(word), 'en')[3]).toEqual({ text: 'dar', kurdish: true, other: 'tree' });
  });

  it('gives an odd one out no hint, and says what all four mean once it closes', () => {
    const odd: QuizQuestion = { kind: 'odd', ku: 'av', ...sides, answer: 1 };
    expect(open(odd)).toMatchObject({ kind: 'odd', ku: null, meaning: null, options: null, words: sides.words });
    expect(closed(odd)).toMatchObject({ ku: 'av', meaning: { en: 'water' }, options: sides.options });
  });

  it('shows a proverb round its gap, and the whole of it with what it says once it closes', () => {
    const q: QuizQuestion = { kind: 'proverb', ku: 'Av û nan.', words: ['nan', 'dar', 'mal', 'roj'], options: [], answer: 0, line: { before: 'Av û', after: '.', meaning: { en: 'Water and bread.' } } };
    expect(open(q)).toMatchObject({ ku: null, meaning: null, line: { before: 'Av û', after: '.' }, options: null });
    expect(JSON.stringify(open(q))).not.toContain('Water');
    expect(closed(q)).toMatchObject({ ku: 'Av û nan.', meaning: { en: 'Water and bread.' } });
    expect(quizOptions(closed(q), 'en')[0]).toEqual({ text: 'nan', kurdish: true, other: null });
  });
});

describe('the options as one reader sees them', () => {
  const options = [{ en: 'apple', de: 'Apfel' }, { en: 'pear', de: 'Birne' }, { en: 'plum' }, { en: 'cherry', de: 'Kirsche' }];

  it('shows all four in the reader’s language where every option has it, and all four in English otherwise', () => {
    expect(quizOptionTexts(options.map((o) => ({ ...o, de: o.de ?? 'Pflaume' })), 'de')).toEqual(['Apfel', 'Birne', 'Pflaume', 'Kirsche']);
    expect(quizOptionTexts(options, 'de')).toEqual(['apple', 'pear', 'plum', 'cherry']);
    expect(quizOptionTexts(options, 'en')).toEqual(['apple', 'pear', 'plum', 'cherry']);
  });
});
