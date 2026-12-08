/**
 * The words migration 1751001041000 adds, checked as the games use them: Kurmancî answers the keyboard types, Soranî
 * answers in the Soranî keyboard's letters and deep enough Peyvok bands in both dialects, nothing the word filter
 * refuses, and Soranî prompts with eight partners among the Soranî game words. Read from the migration itself.
 */
import { describe, expect, it } from 'vitest';
import { wordKey } from '@kurda/shared';
import { classifyRhyme, rhymeEnding } from './rhyme.js';
import { RHYME_MIN_PROMPTS, RHYME_PARTS_OF_SPEECH } from './rhyme-words.js';
import { isWordleWord } from './word-pool.js';
import { filterByDifficulty, pickDailyWord, type Difficulty } from './wordle-daily.js';
import { filterText } from '../moderation/filter.js';

type Word = readonly [word: string, pos: string, en: string | null];

interface WordsMigration {
  KMR_TAUGHT: Word[];
  KMR_STORY: Word[];
  KMR_EVERYDAY: Word[];
  CKB_GAME: Word[];
  CKB_GUESSES: Word[];
  KMR_PROMPTS: string[];
  CKB_PROMPTS: string[];
}

interface PoolMigration {
  KMR_SEEDS: Word[];
  KMR_TAUGHT: Word[];
  KMR_EVERYDAY: Word[];
  CKB_WORDS: Word[];
}

// paths the compiler does not follow: a migration is plain JavaScript
const wordsPath = '../../migrations/1751001041000_game-words-both-dialects.js';
const poolPath = '../../migrations/1751000580000_peyvok-pool.js';
const words = (await import(/* @vite-ignore */ wordsPath)) as WordsMigration;
const earlier = (await import(/* @vite-ignore */ poolPath)) as PoolMigration;

const kmrNew = [...words.KMR_TAUGHT, ...words.KMR_STORY, ...words.KMR_EVERYDAY];
const kmrWords = [...earlier.KMR_SEEDS, ...earlier.KMR_TAUGHT, ...earlier.KMR_EVERYDAY, ...kmrNew].map(([w]) => w);
const ckbGame = [...earlier.CKB_WORDS, ...words.CKB_GAME].map(([w]) => w);
const ckbKeys = ckbGame.map((w) => wordKey('ckb', w) ?? '');

/** The parts of speech a dictionary sense may have (the `dict_senses` check). */
const SENSE_POS = new Set(['noun', 'verb', 'adjective', 'adverb', 'pronoun', 'preposition', 'conjunction', 'particle', 'numeral', 'phrase', 'other']);
/** Each Peyvok band in each dialect holds at least this many answers once the migration has run. */
const BAND_MIN = 160;
const PROMPT_PARTNERS_MIN = 8;

describe('the Kurmancî words it adds', () => {
  // a word of ten letters is never a Peyvok answer, but rhymes and chains like any other
  it('are new, each once, and lower-case Hawar words of two to ten letters', () => {
    const added = kmrNew.map(([w]) => w);
    expect(new Set(kmrWords).size).toBe(kmrWords.length);
    for (const w of added) {
      expect(isWordleWord(w), w).toBe(true);
      expect(wordKey('kmr', w), w).toBe(w);
      expect([...w].length, w).toBeGreaterThanOrEqual(2);
      expect([...w].length, w).toBeLessThanOrEqual(10);
    }
  });

  it('give the Last Letter words that begin with i and u', () => {
    expect(words.KMR_EVERYDAY.some(([w]) => w.startsWith('i'))).toBe(true);
    expect(words.KMR_EVERYDAY.some(([w]) => w.startsWith('u'))).toBe(true);
  });
});

describe('the Soranî words it adds', () => {
  it('are each once, as the Soranî keyboard writes them, three to nine letters long', () => {
    expect(new Set(ckbKeys).size).toBe(ckbKeys.length);
    for (const [w] of words.CKB_GAME) {
      const key = wordKey('ckb', w) ?? '';
      expect(key, w).not.toBe('');
      expect([...key].length, w).toBeGreaterThanOrEqual(3);
      expect([...key].length, w).toBeLessThanOrEqual(9);
    }
  });

  it('keep the guesses apart from the answers, each in Soranî letters', () => {
    const game = new Set(ckbKeys);
    const guesses = words.CKB_GUESSES.map(([w]) => wordKey('ckb', w));
    for (const [i, key] of guesses.entries()) {
      expect(key, words.CKB_GUESSES[i]![0]).not.toBeNull();
      expect(game.has(key!), words.CKB_GUESSES[i]![0]).toBe(false);
    }
    expect(new Set(guesses).size).toBe(guesses.length);
  });

  it('open the Last Letter on the Soranî letters it had no words for', () => {
    const firsts = new Set(ckbKeys.map((k) => [...k][0]));
    for (const letter of ['ا', 'ف', 'ل', 'ع', 'ح']) {
      expect(firsts.has(letter) || ckbKeys.some((k) => k.startsWith(`ئ${letter}`)), letter).toBe(true);
    }
  });
});

describe('every word it adds', () => {
  it('has a part of speech a sense may have; an answer’s is one a rhyme takes, with a short meaning', () => {
    for (const [w, pos, en] of [...kmrNew, ...words.CKB_GAME]) {
      expect(RHYME_PARTS_OF_SPEECH.has(pos), `${w}: ${pos}`).toBe(true);
      expect((en ?? '').trim(), w).not.toBe('');
      expect(en!.length, w).toBeLessThanOrEqual(60);
    }
    for (const [w, pos, en] of words.CKB_GUESSES) {
      expect(SENSE_POS.has(pos), `${w}: ${pos}`).toBe(true);
      if (en !== null) expect(en.trim(), w).not.toBe('');
    }
  });

  it('is nothing the word filter refuses, in either dialect', () => {
    const all = [...kmrNew, ...words.CKB_GAME, ...words.CKB_GUESSES].map(([w]) => w);
    expect(all.filter((w) => filterText(w).flagged)).toEqual([]);
  });
});

describe('Peyvok in both dialects', () => {
  it.each(['easy', 'medium', 'hard'] as Difficulty[])('has enough answers in the %s band of each dialect', (band) => {
    expect(filterByDifficulty(kmrWords, band).length).toBeGreaterThanOrEqual(BAND_MIN);
    expect(filterByDifficulty(ckbKeys, band, 'ckb').length).toBeGreaterThanOrEqual(BAND_MIN);
  });

  it('sets the same Soranî daily word for everyone, and a different one the next day', () => {
    const medium = filterByDifficulty(ckbKeys, 'medium', 'ckb');
    expect(pickDailyWord(medium, 400, 'medium')).toBe(pickDailyWord([...medium], 400, 'medium'));
    expect(pickDailyWord(medium, 400, 'medium')).not.toBe(pickDailyWord(medium, 401, 'medium'));
    expect([...pickDailyWord(medium, 400, 'medium')!].length).toBe(5);
  });
});

describe('the rhyme prompts it adds', () => {
  it('are each once, more than a dialect needs, over many more endings', () => {
    for (const prompts of [words.KMR_PROMPTS, words.CKB_PROMPTS]) {
      expect(new Set(prompts).size).toBe(prompts.length);
      expect(prompts.length).toBeGreaterThanOrEqual(RHYME_MIN_PROMPTS * 5);
    }
    expect(new Set(words.KMR_PROMPTS.map((p) => rhymeEnding(p, 'kurmanci'))).size).toBeGreaterThanOrEqual(20);
    expect(new Set(words.CKB_PROMPTS.map((p) => rhymeEnding(p, 'sorani'))).size).toBeGreaterThanOrEqual(20);
  });

  it('are Soranî game words, each with eight perfect partners by the last two letters', () => {
    for (const p of words.CKB_PROMPTS) {
      expect(ckbGame, p).toContain(p);
      const partners = ckbGame.filter((w) => w !== p && classifyRhyme(p, w, 'sorani') === 'perfect');
      expect(partners.length, p).toBeGreaterThanOrEqual(PROMPT_PARTNERS_MIN);
    }
  });

  it('are Kurmancî words the keyboard types, none the filter refuses', () => {
    for (const p of words.KMR_PROMPTS) {
      expect(isWordleWord(p) && wordKey('kmr', p) === p, p).toBe(true);
      expect(filterText(p).flagged, p).toBe(false);
    }
  });
});
