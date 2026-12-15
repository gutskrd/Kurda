/**
 * How hard an exercise is and how able a learner is, on one scale, nudged after every first answer: an Elo-style model
 * with a guessing floor for picks. An exercise starts from a guess made of its features; answers take over as they add
 * up. The server keeps the estimates; both apps only show what it decides.
 */

import type { ExerciseAsk, ExerciseType } from './lesson-player.js';

/** Abilities and difficulties stay within ±this, so one odd run of answers cannot carry an estimate away. */
export const SKILL_LIMIT = 4;

/** A learner nobody knows yet sits here, in the middle of the scale. */
export const START_ABILITY = 0;

/** An exercise counts as a hard one only once this many learners have answered it, so a guess never labels it. */
export const HARD_MIN_ANSWERS = 20;

/** …and only when this learner is less likely than this to get it right first time. */
export const HARD_BELOW = 0.5;

/** An estimate and how many answers it rests on. */
export interface Estimate {
  value: number;
  answers: number;
}

const clamp = (v: number): number => Math.max(-SKILL_LIMIT, Math.min(SKILL_LIMIT, v));

/**
 * How far one answer moves an estimate: a full step while nothing is known, shrinking as answers add up (1 / (1 + n/20)),
 * so early answers place a learner quickly and a well-answered exercise barely moves on one more.
 */
export function stepSize(answers: number): number {
  return 1 / (1 + 0.05 * Math.max(0, answers));
}

/** The chance of a right answer by luck: one in the options for a pick, none for a typed or matched answer. */
export function guessChance(type: ExerciseType, options = 0): number {
  return type === 'multiple_choice' && options > 1 ? 1 / options : 0;
}

/** The chance a learner of `ability` gets an exercise of `difficulty` right first time. */
export function successChance(ability: number, difficulty: number, guess = 0): number {
  return guess + (1 - guess) / (1 + Math.exp(difficulty - ability));
}

/**
 * Both estimates after one first answer: the learner rises and the exercise eases on a right answer, by how surprising
 * it was, and the other way on a miss.
 */
export function observeAnswer(learner: Estimate, item: Estimate, right: boolean, guess = 0): { learner: Estimate; item: Estimate } {
  const surprise = (right ? 1 : 0) - successChance(learner.value, item.value, guess);
  return {
    learner: { value: clamp(learner.value + stepSize(learner.answers) * surprise), answers: learner.answers + 1 },
    item: { value: clamp(item.value - stepSize(item.answers) * surprise), answers: item.answers + 1 },
  };
}

/** What an exercise's starting guess is made of. */
export interface ItemFeatures {
  type: ExerciseType;
  ask?: ExerciseAsk;
  /** Words to produce or recognise: the answer for a typed item, the line for a pick, the pairs for a match. */
  words: number;
  /** The unit's place on its course, from 1. */
  unit: number;
}

/** Picks and matches are easier than typing; listening and writing from memory are the hardest. */
const TYPE_BASE: Record<ExerciseType, number> = {
  multiple_choice: -1,
  match_pairs: -0.8,
  conversation: -0.6,
  speaking: 0,
  translate: 0.2,
  listening: 0.6,
  writing: 0.8,
};

/** Recognising beats producing: a picture is easiest, writing Kurdish hardest. */
const ASK_SHIFT: Partial<Record<ExerciseAsk, number>> = {
  picture: -0.3,
  'to-english': -0.2,
  'choose-kurdish': 0.2,
  missing: 0.2,
  reply: 0.3,
  'to-kurdish': 0.4,
};

/** An exercise's difficulty before anyone has answered it. */
export function seedDifficulty(f: ItemFeatures): number {
  const length = Math.min(0.8, 0.12 * Math.max(0, f.words - 2));
  const depth = Math.min(1, 0.04 * Math.max(0, f.unit - 1));
  return clamp(TYPE_BASE[f.type] + (f.ask ? (ASK_SHIFT[f.ask] ?? 0) : 0) + length + depth);
}

const wordsIn = (v: unknown): number => (typeof v === 'string' ? v.trim().split(/\s+/).filter(Boolean).length : 0);

/** The features of a stored exercise, read defensively from its payload. */
export function featuresOf(type: ExerciseType, payload: Readonly<Record<string, unknown>>, unit: number): ItemFeatures {
  const accepted = Array.isArray(payload.accepted) ? payload.accepted[0] : undefined;
  const words =
    type === 'match_pairs'
      ? Array.isArray(payload.pairs) ? payload.pairs.length : 0
      : type === 'conversation'
        ? Array.isArray(payload.lines) ? payload.lines.length : 0
        : wordsIn(accepted) || wordsIn(payload.prompt);
  const ask = typeof payload.ask === 'string' ? (payload.ask as ExerciseAsk) : undefined;
  return { type, words, unit, ...(ask ? { ask } : {}) };
}

/** How many options a stored pick offers, for its guessing floor. */
export function optionsOf(payload: Readonly<Record<string, unknown>>): number {
  return Array.isArray(payload.options) ? payload.options.length : 0;
}

/**
 * Whether to tell a learner, before they answer, that this is a hard one: only once enough learners have answered it to
 * trust its difficulty, and only when this learner is more likely than not to miss it.
 */
export function isHardOne(ability: number, item: Estimate, guess = 0): boolean {
  return item.answers >= HARD_MIN_ANSWERS && successChance(ability, item.value, guess) < HARD_BELOW;
}
