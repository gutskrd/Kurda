/** What follows a lesson's last answer, alike on both apps: the line under the title, the sitting's time and pace, Hevalo's words on a kept streak, and the moments after the results. */

import { normalizeKurdish } from './kurdish-text.js';
import { resultsGrade } from './lesson-moments.js';

/** What the results' title says: a perfect lesson, a great one (first-time right often enough that the grade is not `practice`), or done. */
export type ResultsOutcome = 'perfect' | 'great' | 'done';

export function resultsOutcome({ perfect, accuracy }: { perfect: boolean; accuracy: number }): ResultsOutcome {
  if (perfect) return 'perfect';
  return resultsGrade(accuracy) === 'practice' ? 'done' : 'great';
}

/**
 * The line under the results' title: how many new words a lesson brought in, on the learner's first finish of it (a
 * replay's words are not new, and a review brings none in); otherwise, after a perfect session, that every answer was
 * right the first time; otherwise none, since the cards already say how it went.
 */
export type ResultsLine = { line: 'newWords'; count: number } | { line: 'perfect' } | null;

export function resultsLine({
  lesson,
  firstCompletion,
  outcome,
  exercises,
}: {
  lesson: boolean;
  firstCompletion: boolean;
  outcome: ResultsOutcome;
  exercises: readonly { newWords?: readonly { ku: string }[] }[];
}): ResultsLine {
  if (lesson && firstCompletion) {
    // A word brought in by two items is still one word.
    const words = new Set(exercises.flatMap((ex) => (ex.newWords ?? []).map((w) => normalizeKurdish(w.ku).toLowerCase())));
    if (words.size > 0) return { line: 'newWords', count: words.size };
  }
  return outcome === 'perfect' ? { line: 'perfect' } : null;
}

/** A sitting's time as minutes and whole seconds, for an m:ss clock. */
export function sittingClock(ms: number): { minutes: number; seconds: number } {
  const total = Math.max(0, Math.floor(ms / 1000));
  return { minutes: Math.floor(total / 60), seconds: total % 60 };
}

/** A sitting is quick at no more than this per answer on average, over at least a few answers. */
export const QUICK_PACE = { msPerAnswer: 10_000, minAnswers: 3 } as const;

/** Whether the time card calls the sitting quick, or simply says how long it took; never slow, since a learner's own pace is not marked down. */
export function sittingPace(ms: number, answers: number): 'quick' | 'steady' {
  return answers >= QUICK_PACE.minAnswers && ms <= answers * QUICK_PACE.msPerAnswer ? 'quick' : 'steady';
}

/**
 * The day a streak was kept, for Hevalo's words: the first day of a run (`start`), the first again after missed days by
 * someone who learned before (`comeback`), the longest run yet (`best`), or any other day (`ordinary`). Only what the
 * server said decides; a comeback is never guessed.
 */
export type StreakMood = 'start' | 'comeback' | 'best' | 'ordinary';

export function streakMood(streak: { current: number; longest: number; daysLearned?: number }): StreakMood {
  if (streak.current <= 1) return (streak.daysLearned ?? 0) > 1 || streak.longest > 1 ? 'comeback' : 'start';
  return streak.current >= streak.longest ? 'best' : 'ordinary';
}

/** Hevalo's line: the mood and which of its two lines, so two days running are not told the same thing. */
export function streakSpeech(streak: { current: number; longest: number; daysLearned?: number }): { mood: StreakMood; line: 0 | 1 } {
  return { mood: streakMood(streak), line: Math.abs(streak.current) % 2 === 0 ? 0 : 1 };
}

/** The chapter a lesson's first finish closed: its place in its course counted from one, its Kurdish name, and whether that finished the whole road. */
export interface ChapterDone {
  id: string;
  number: number;
  title: string;
  road: boolean;
}

/**
 * What follows the results as pages of their own, in order, each shown once: the chapter (or the road) this lesson finished, the
 * streak's moment when this lesson kept it, then one question at most: a guest's offer to keep what they learned with
 * an account (`saveDue`), or else the screen before the phone asks about notifications (`remindersDue`).
 *
 * Never more than two, so nobody taps through page after page to get on: a question that finds no room stays due and
 * comes with a later lesson. Chests wait among the results and open no page by themselves.
 */
export type AfterResults = 'chapter' | 'streak' | 'save' | 'reminders';
const MOST_AFTER_RESULTS = 2;

export function afterResults({
  chapterDone = false,
  streakKept,
  saveDue = false,
  remindersDue = false,
}: {
  chapterDone?: boolean;
  streakKept: boolean;
  saveDue?: boolean;
  remindersDue?: boolean;
}): AfterResults[] {
  const pages: AfterResults[] = [];
  if (chapterDone) pages.push('chapter');
  if (streakKept) pages.push('streak');
  if (saveDue) pages.push('save');
  else if (remindersDue) pages.push('reminders');
  return pages.slice(0, MOST_AFTER_RESULTS);
}
