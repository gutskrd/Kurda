import { describe, expect, it } from 'vitest';
import { quizDeck, quizKinds, quizProverbCount, type QuizProverb, type QuizWord } from './deck.js';
import { QUIZ_OPTIONS, QUIZ_QUESTION_COUNTS, type QuizQuestion } from './rules.js';

// stand-in Kurdish for the fixtures, never shown to a learner
function deal(...args: Parameters<typeof quizDeck>): QuizQuestion[] {
  const dealt = quizDeck(...args);
  if (!dealt) throw new Error('no night');
  return dealt.questions;
}

describe('a night’s questions', () => {
  const WORDS: QuizWord[] = Array.from({ length: 12 }, (_, i) => ({ key: `w${i}`, ku: `peyv${i}`, meanings: { en: `meaning ${i}`, de: `Bedeutung ${i}` } }));

  it('deals the asked number of different words, each with four different meanings and its own among them', () => {
    const deck = deal(WORDS, 5, 'seed');
    expect(deck).toHaveLength(5);
    expect(new Set(deck.map((q) => q.ku)).size).toBe(5);
    for (const q of deck) {
      expect(q.options).toHaveLength(QUIZ_OPTIONS);
      expect(new Set(q.options.map((o) => o.en)).size).toBe(QUIZ_OPTIONS);
      const own = WORDS.find((w) => w.ku === q.ku)!;
      expect(q.options[q.answer]).toEqual(own.meanings);
      expect(q.words![q.answer]).toBe(own.ku);
    }
  });

  it('deals the same night from the same seed', () => {
    expect(deal(WORDS, 5, 'a')).toEqual(deal(WORDS, 5, 'a'));
  });

  it('never offers a wrong meaning that reads the same as the right one in any language', () => {
    const words: QuizWord[] = [
      ...WORDS,
      { key: 'x', ku: 'peyvx', meanings: { en: 'other', de: 'Bedeutung 0' } },
    ];
    for (const seed of ['a', 'b', 'c', 'd']) {
      for (const q of deal(words, 6, seed)) {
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
      for (const q of deal(all, 12, seed).filter((x) => x.kind !== 'odd')) {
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
      const deck = deal([...rich, ...thin], 12, seed);
      for (const q of deck.filter((d) => d.ku.startsWith('dewlemend'))) expect(q.options.every((o) => typeof o.de === 'string')).toBe(true);
    }
  });

  it('asks the words nobody in the room has met first, then those met longest ago', () => {
    const met = new Map(WORDS.slice(0, 6).map((w, i) => [w.key, 1000 + i]));
    for (const seed of ['a', 'b', 'c']) {
      const deck = deal(WORDS, 6, seed, { seenAt: met });
      expect(deck.every((q) => !WORDS.slice(0, 6).some((w) => w.ku === q.ku))).toBe(true);
    }
    // with every word met, the night is still dealt, the ones met longest ago first
    const all = new Map(WORDS.map((w, i) => [w.key, 1000 + i]));
    expect(deal(WORDS, 3, 'a', { seenAt: all }).map((q) => q.ku)).toEqual(['peyv0', 'peyv1', 'peyv2']);
  });

  it('never asks or offers a word that is its own meaning to someone in the room', () => {
    const cay: QuizWord = { key: 'c', ku: 'çay', meanings: { en: 'tea', de: 'Tee', tr: 'çay' } };
    const name: QuizWord = { key: 's', ku: 'Şahmaran', meanings: { en: 'Şahmaran (the queen of the snakes)', de: 'Şahmaran (die Königin der Schlangen)' } };
    const asked = (locales: string[]) => new Set(['a', 'b', 'c', 'd', 'e'].flatMap((seed) => deal([...WORDS.slice(0, 6), cay, name], 6, seed, { locales }).map((q) => q.ku)));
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

describe('the kinds of question', () => {
  const SORTS = ['animals', 'fruit', 'transport', 'jobs', 'weather', 'things'];
  const words: QuizWord[] = SORTS.flatMap((kind) => Array.from({ length: 8 }, (_, i) => ({ key: `${kind}${i}`, ku: `${kind}-ku${i}`, meanings: { en: `${kind} ${i}` }, kind, level: 1 + (i % 5) })));
  const proverbs: QuizProverb[] = [0, 1].map((i) => ({ key: `p${i}`, text: `Gotin ${i}.`, before: 'Gotin', word: `${i}`, after: '.', others: ['a', 'b', 'c'], meaning: { en: `Saying ${i}.` } }));

  it('take turns, opening and closing on a word’s meaning', () => {
    for (const count of QUIZ_QUESTION_COUNTS) {
      const kinds = quizKinds(count);
      expect(kinds).toHaveLength(count);
      expect([kinds[0], kinds.at(-1)]).toEqual(['meaning', 'meaning']);
      expect(new Set(kinds).size).toBe(4);
      expect(quizProverbCount(count)).toBeLessThanOrEqual(proverbs.length);
      expect(deal(words, count, 's', { proverbs }).map((q) => q.kind)).toEqual(kinds);
    }
  });

  it('open on a word most know and close on a fair one, while such words are new to the room', () => {
    const level = (q: QuizQuestion) => words.find((w) => w.ku === q.ku)!.level!;
    for (const seed of ['a', 'b', 'c', 'd']) {
      const night = deal(words, 10, seed, { proverbs });
      expect(level(night[0]!)).toBeLessThanOrEqual(2);
      expect(level(night.at(-1)!)).toBeLessThanOrEqual(3);
    }
  });

  it('make an odd one out of three words of one sort and one of a sort that cannot be mixed up with it', () => {
    const kindOf = (ku: string) => ku.split('-')[0]!;
    for (const seed of Array.from({ length: 40 }, (_, i) => `s${i}`)) {
      for (const q of deal(words, 15, seed, { proverbs }).filter((x) => x.kind === 'odd')) {
        const rest = q.words!.filter((_, i) => i !== q.answer).map(kindOf);
        const other = kindOf(q.words![q.answer]!);
        expect(new Set(rest).size).toBe(1);
        expect(other).not.toBe(rest[0]);
        expect([...rest, other]).not.toContain('things');
        // a horse carries people too, so animals and transport never meet
        expect(new Set([rest[0], other])).not.toEqual(new Set(['animals', 'transport']));
      }
    }
  });

  it('ask for a meaning instead where there is no proverb or no two sorts, and tell which words were met', () => {
    const plain = words.map(({ kind: _kind, ...w }) => w);
    const dealt = quizDeck(plain, 10, 's')!;
    expect(new Set(dealt.questions.map((q) => q.kind))).toEqual(new Set(['meaning', 'word']));
    expect(dealt.met).toHaveLength(10);
    const full = quizDeck(words, 10, 's', { proverbs })!;
    expect(full.met.filter((k) => k.startsWith('p'))).toEqual(['p0']);
    expect(new Set(full.met).size).toBe(full.met.length);
  });
});
