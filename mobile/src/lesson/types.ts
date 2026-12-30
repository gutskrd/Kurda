/** Lesson-player contract, mirroring the server payloads. */
import type { ChapterDone, DeliveredExercise, GardenLesson, GradeResult, Hearts, JudgedExercise, LessonLang, QuestStep, RecentDay, RecordedAnswer, Verdict } from '@kurda/shared';

export type { ExerciseType, MatchPair, SelfRating, Verdict } from '@kurda/shared';

/** An exercise as delivered to the client: answer keys stripped, with its check apart where the app judges the answers itself (judged.ts). */
export type Exercise = DeliveredExercise & Partial<Pick<JudgedExercise, 'check' | 'afterAnswer'>>;

/** A first answer judged on this phone and not sent yet: `at` is the phone's time when it was given. */
export interface Unsent {
  exerciseId: string;
  answer: unknown;
  at: number;
}

export interface SessionView {
  sessionId: string;
  lessonId: string;
  expiresAt: string;
  completed: boolean;
  exercises: Exercise[];
  answered: Record<string, RecordedAnswer>;
  /** Markdown grammar note for this lesson's skill, if any, in `lessonLang`. */
  grammarMd?: string | null;
  /** The language the lesson explains itself in; absent on a practice session and from an older server. */
  lessonLang?: LessonLang;
  /** The course's variety of Kurdish; absent on a practice session. */
  dialect?: string | null;
  /** A lesson's hearts, for a session started with them (`?hearts=1`); absent for practice and older sessions. */
  hearts?: Hearts;
  /** First answers judged on this phone that the server does not have yet, which `answered` holds too (judged.ts `withUnsent`). */
  unsent?: readonly Unsent[];
  /** How many potions the learner holds, sent beside a session with hearts so running out can offer one at once. */
  potions?: number;
}

/** An answer as `/answers` grades it. */
export interface AnswerResult extends GradeResult {
  duplicate: boolean;
}

/** A second try at a missed item, as `/retry` grades it; never recorded. */
export type RetryResult = Omit<GradeResult, 'duplicate'>;

export interface Streak {
  current: number;
  longest: number;
  freezes: number;
  lastActiveOn: string | null;
  /** Total days learned, which never goes down (api/src/streaks/service.ts `StreakSummary`). */
  daysLearned?: number;
  /** Finished sessions towards the next freeze, out of `sessionsPerFreeze`. */
  freezeProgress?: number;
  sessionsPerFreeze?: number;
  /** The learner's today (YYYY-MM-DD, their timezone), to lay out the week; absent on an older server. */
  today?: string;
  /** Days in the learner's last 14 with learning or a freeze; absent on an older server. */
  recent?: RecentDay[];
}

export interface SessionResults {
  correct: number;
  total: number;
  accuracy: number;
  /** What was missed, with the question and its right answer (lesson results and reviews alike). */
  mistakes?: Array<{ exerciseId: string; verdict: Verdict; prompt?: string; correction?: string }>;
  xpAwarded: number;
  streak: Streak;
  /** A lesson's results only: whether this was the learner's first finish of it, so its new words are new to them. */
  firstCompletion?: boolean;
  /** A jump-ahead test's outcome. */
  jump?: JumpOutcome;
  /** Today's quests this session moved, before and after; absent when none moved or on an older server. */
  quests?: QuestStep[];
  /** Whether the session woke the learner's garden for the day, and keepsakes it set down there; absent when neither. */
  garden?: GardenLesson;
  /** The chapter this lesson's first finish closed; absent while it goes on. */
  chapter?: ChapterDone;
  /** A lesson's name in Kurdish and its chapter, counted from 0, for its card; absent on an older server. */
  place?: { unit: number; title: string };
  /** The hearts a lesson with them ended with. */
  hearts?: Hearts;
}

/** A jump-ahead test's outcome, as the server decided it (api/src/jump/settle.ts). */
export interface JumpOutcome {
  unitId: string;
  passed: boolean;
  /** Right the first time, of every item asked. */
  correct: number;
  total: number;
  mistakesAllowed: number;
}
