import { describe, expect, it } from 'vitest';
import {
  HARD_MIN_ANSWERS,
  SKILL_LIMIT,
  featuresOf,
  guessChance,
  isHardOne,
  observeAnswer,
  optionsOf,
  seedDifficulty,
  stepSize,
  successChance,
  type Estimate,
} from './difficulty.js';

describe('successChance', () => {
  it('is even when ability meets difficulty, and rises with ability', () => {
    expect(successChance(0, 0)).toBeCloseTo(0.5);
    expect(successChance(1, 0)).toBeGreaterThan(0.7);
    expect(successChance(-1, 0)).toBeLessThan(0.3);
  });

  it('never falls below the chance of guessing a pick', () => {
    expect(successChance(-SKILL_LIMIT, SKILL_LIMIT, 1 / 3)).toBeGreaterThan(1 / 3);
    expect(successChance(0, 0, 1 / 3)).toBeCloseTo(2 / 3);
  });
});

describe('guessChance', () => {
  it('is one in the options for a pick and none for anything typed or matched', () => {
    expect(guessChance('multiple_choice', 3)).toBeCloseTo(1 / 3);
    expect(guessChance('multiple_choice', 0)).toBe(0);
    expect(guessChance('translate', 3)).toBe(0);
    expect(guessChance('match_pairs')).toBe(0);
  });
});

describe('observe', () => {
  const fresh: Estimate = { value: 0, answers: 0 };

  it('raises the learner and eases the exercise on a right answer, and the other way on a miss', () => {
    const right = observeAnswer(fresh, fresh, true);
    expect(right.learner.value).toBeCloseTo(0.5);
    expect(right.item.value).toBeCloseTo(-0.5);
    const miss = observeAnswer(fresh, fresh, false);
    expect(miss.learner.value).toBeCloseTo(-0.5);
    expect(miss.item.value).toBeCloseTo(0.5);
    expect([right.learner.answers, right.item.answers]).toEqual([1, 1]);
  });

  it('moves little on an answer it expected, and much on a surprise', () => {
    const easy: Estimate = { value: -3, answers: 0 };
    expect(observeAnswer(fresh, easy, true).learner.value).toBeLessThan(0.05);
    expect(observeAnswer(fresh, easy, false).learner.value).toBeLessThan(-0.9);
  });

  it('counts a lucky pick for less than a typed answer', () => {
    expect(observeAnswer(fresh, fresh, true, 1 / 3).learner.value).toBeLessThan(observeAnswer(fresh, fresh, true).learner.value);
  });

  it('settles a well-answered exercise and keeps every estimate in range', () => {
    expect(stepSize(0)).toBe(1);
    expect(stepSize(180)).toBeCloseTo(0.1);
    const settled = observeAnswer(fresh, { value: 1, answers: 180 }, true);
    expect(Math.abs(settled.item.value - 1)).toBeLessThan(0.1);
    let learner = fresh;
    for (let i = 0; i < 200; i += 1) learner = observeAnswer(learner, { value: SKILL_LIMIT, answers: 0 }, true).learner;
    expect(learner.value).toBeLessThanOrEqual(SKILL_LIMIT);
  });

  it('finds a learner’s level from their answers', () => {
    // A learner who gets about four in five of a middling exercise right ends up above it.
    let learner = fresh;
    const item: Estimate = { value: 0, answers: 500 };
    for (let i = 0; i < 60; i += 1) learner = observeAnswer(learner, item, i % 5 !== 0).learner;
    expect(learner.value).toBeGreaterThan(0.8);
    expect(learner.value).toBeLessThan(2);
  });
});

describe('seedDifficulty', () => {
  it('ranks a picture pick under a translation into Kurdish under writing a long line', () => {
    const picture = seedDifficulty({ type: 'multiple_choice', ask: 'picture', words: 1, unit: 1 });
    const toKurdish = seedDifficulty({ type: 'translate', ask: 'to-kurdish', words: 3, unit: 1 });
    const writing = seedDifficulty({ type: 'writing', ask: 'to-kurdish', words: 8, unit: 1 });
    expect(picture).toBeLessThan(toKurdish);
    expect(toKurdish).toBeLessThan(writing);
  });

  it('grows a little further along the course, and stays in range', () => {
    expect(seedDifficulty({ type: 'translate', words: 3, unit: 20 })).toBeGreaterThan(seedDifficulty({ type: 'translate', words: 3, unit: 1 }));
    expect(seedDifficulty({ type: 'writing', ask: 'to-kurdish', words: 200, unit: 500 })).toBeLessThanOrEqual(SKILL_LIMIT);
  });
});

describe('featuresOf', () => {
  it('reads the answer for a typed item, the line for a pick and the pairs for a match', () => {
    expect(featuresOf('translate', { ask: 'to-kurdish', prompt: 'I’m eating the apple.', accepted: ['Ez sêvê dixwim.'] }, 2)).toEqual({
      type: 'translate',
      ask: 'to-kurdish',
      words: 3,
      unit: 2,
    });
    expect(featuresOf('multiple_choice', { ask: 'meaning', prompt: 'Silav!', options: ['Hello!', 'Bye!'] }, 1).words).toBe(1);
    expect(featuresOf('match_pairs', { pairs: [{}, {}, {}, {}] }, 1).words).toBe(4);
    expect(featuresOf('listening', {}, 1)).toEqual({ type: 'listening', words: 0, unit: 1 });
    expect(optionsOf({ options: ['a', 'b', 'c'] })).toBe(3);
    expect(optionsOf({})).toBe(0);
  });
});

describe('isHardOne', () => {
  it('says so only of an exercise enough learners answered that this learner will likely miss', () => {
    const hard: Estimate = { value: 1.5, answers: HARD_MIN_ANSWERS };
    expect(isHardOne(0, hard)).toBe(true);
    expect(isHardOne(2, hard)).toBe(false);
    expect(isHardOne(0, { ...hard, answers: HARD_MIN_ANSWERS - 1 })).toBe(false);
    // a pick with three options is never less than a third likely, so it needs a wider gap
    expect(isHardOne(0, { value: 1, answers: 50 }, 1 / 3)).toBe(false);
    expect(isHardOne(0, { value: 2, answers: 50 }, 1 / 3)).toBe(true);
  });
});
