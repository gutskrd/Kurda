import { describe, expect, it } from 'vitest';
import {
  QUIZ_OPTIONS,
  QUIZ_POINTS,
  QUIZ_QUESTION_MS,
  QUIZ_REVEAL_MS,
  QUIZ_SEATS_FREE,
  QUIZ_SEATS_PLUS,
  quizDeck,
  quizOptionTexts,
  quizPlayerSeats,
  quizPoints,
  quizRules as R,
  type QuizQuestion,
  type QuizState,
  type QuizWord,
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
    expect(quizPoints(QUIZ_QUESTION_MS / 2)).toBe(750);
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
    expect(R.mayMove!(s, 1)).toBe(false);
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

describe('the deck', () => {
  const WORDS: QuizWord[] = Array.from({ length: 12 }, (_, i) => ({ key: `w${i}`, ku: `peyv${i}`, meanings: { en: `meaning ${i}`, de: `Bedeutung ${i}` } }));

  it('deals the asked number of different words, each with four different meanings and its own among them', () => {
    const deck = quizDeck(WORDS, 5, 'seed')!;
    expect(deck).toHaveLength(5);
    expect(new Set(deck.map((q) => q.ku)).size).toBe(5);
    for (const q of deck) {
      expect(q.options).toHaveLength(QUIZ_OPTIONS);
      expect(new Set(q.options.map((o) => o.en)).size).toBe(QUIZ_OPTIONS);
      const own = WORDS.find((w) => w.ku === q.ku)!;
      expect(q.options[q.answer]).toEqual(own.meanings);
    }
  });

  it('deals the same night from the same seed', () => {
    expect(quizDeck(WORDS, 5, 'a')).toEqual(quizDeck(WORDS, 5, 'a'));
  });

  it('never offers a wrong meaning that reads the same as the right one in any language', () => {
    const words: QuizWord[] = [
      ...WORDS,
      { key: 'x', ku: 'peyvx', meanings: { en: 'other', de: 'Bedeutung 0' } },
    ];
    for (const seed of ['a', 'b', 'c', 'd']) {
      for (const q of quizDeck(words, 6, seed)!) {
        const right = q.options[q.answer]!;
        for (const [i, o] of q.options.entries()) if (i !== q.answer) expect(o.de === right.de || o.en === right.en).toBe(false);
      }
    }
  });

  it('draws wrong options of the same sort as the word: its category first, then verbs for a verb', () => {
    const fruit = ['apple', 'pear', 'plum', 'cherry', 'grape'].map((en, i) => ({ key: `f${i}`, ku: `fêkî${i}`, meanings: { en }, kind: 'food' }));
    const tools = ['hammer', 'saw', 'nail', 'rope', 'spade'].map((en, i) => ({ key: `t${i}`, ku: `amûr${i}`, meanings: { en }, kind: 'tools' }));
    const verbs = ['to run', 'to eat', 'to sleep', 'to write', 'to read'].map((en, i) => ({ key: `v${i}`, ku: `kar${i}`, meanings: { en } }));
    const plain = ['Tuesday', 'green', 'quickly', 'often', 'never'].map((en, i) => ({ key: `p${i}`, ku: `din${i}`, meanings: { en } }));
    const all: QuizWord[] = [...fruit, ...tools, ...verbs, ...plain];
    for (const seed of ['a', 'b', 'c']) {
      for (const q of quizDeck(all, 12, seed)!) {
        const own = all.find((w) => w.ku === q.ku)!;
        const sorts = q.options.filter((_, i) => i !== q.answer).map((o) => all.find((w) => w.meanings.en === o.en)!);
        if (own.kind) expect(sorts.every((w) => w.kind === own.kind)).toBe(true);
        else if ((own.meanings.en ?? '').startsWith('to ')) expect(sorts.every((w) => (w.meanings.en ?? '').startsWith('to '))).toBe(true);
        else expect(sorts.some((w) => (w.meanings.en ?? '').startsWith('to '))).toBe(false);
      }
    }
  });

  it('prefers wrong options given in every language the word is, so all four can be read in one', () => {
    const rich: QuizWord[] = Array.from({ length: 4 }, (_, i) => ({ key: `r${i}`, ku: `dewlemend${i}`, meanings: { en: `rich ${i}`, de: `reich ${i}`, tr: `zengin ${i}` } }));
    const thin: QuizWord[] = Array.from({ length: 8 }, (_, i) => ({ key: `t${i}`, ku: `tenik${i}`, meanings: { en: `thin ${i}` } }));
    for (const seed of ['a', 'b', 'c', 'd']) {
      const deck = quizDeck([...rich, ...thin], 12, seed)!;
      for (const q of deck.filter((d) => d.ku.startsWith('dewlemend'))) expect(q.options.every((o) => typeof o.de === 'string')).toBe(true);
    }
  });

  it('asks the words nobody in the room has met first, then those met longest ago', () => {
    const met = new Map(WORDS.slice(0, 6).map((w, i) => [w.key, 1000 + i]));
    for (const seed of ['a', 'b', 'c']) {
      const deck = quizDeck(WORDS, 6, seed, met)!;
      expect(deck.every((q) => !WORDS.slice(0, 6).some((w) => w.ku === q.ku))).toBe(true);
    }
    // with every word met, the night is still dealt, the ones met longest ago first
    const all = new Map(WORDS.map((w, i) => [w.key, 1000 + i]));
    expect(quizDeck(WORDS, 3, 'a', all)!.map((q) => q.ku)).toEqual(['peyv0', 'peyv1', 'peyv2']);
  });

  it('never asks or offers a word that is its own meaning to someone in the room', () => {
    const cay: QuizWord = { key: 'c', ku: 'çay', meanings: { en: 'tea', de: 'Tee', tr: 'çay' } };
    const name: QuizWord = { key: 's', ku: 'Şahmaran', meanings: { en: 'Şahmaran (the queen of the snakes)', de: 'Şahmaran (die Königin der Schlangen)' } };
    const asked = (locales: string[]) => new Set(['a', 'b', 'c', 'd', 'e'].flatMap((seed) => quizDeck([...WORDS.slice(0, 6), cay, name], 6, seed, new Map(), locales)!.map((q) => q.ku)));
    expect(asked(['en']).has('çay')).toBe(true);
    expect(asked(['en', 'tr']).has('çay')).toBe(false);
    expect(asked(['en']).has('Şahmaran')).toBe(false);
  });

  it('gives up when the approved words cannot make the night', () => {
    expect(quizDeck(WORDS.slice(0, 3), 1, 's')).toBeNull();
    expect(quizDeck(WORDS, 20, 's')).toBeNull();
    expect(quizDeck(WORDS.map((w) => ({ ...w, meanings: {} })), 1, 's')).toBeNull();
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
