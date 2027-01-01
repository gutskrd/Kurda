import { costsHeart, feedbackKind, type ExerciseType, type Feedback } from '@kurda/shared';
import type { TranslationKey } from '../i18n/translations';

/**
 * The lesson player's rules live in @kurda/shared (lesson-player.ts), so phone and website play lessons the same
 * way: three hearts in a real lesson, missed items asked again a few exercises later, and resumable lessons. This adds the phone's
 * words.
 */
export {
  RUN_SHOWN_FROM,
  VERDICT_TIMING,
  currentExercise,
  initPlayer,
  isReask,
  lastVerdict,
  nextRun,
  progress,
  reduce,
  runMilestone,
  type Feedback,
  type PlayerAction,
  type PlayerState,
  type PlayerStatus,
  type PutAway,
  type PutAwayType,
} from '@kurda/shared';

/**
 * The feedback banner's headline, which must be true of the answer (`feedbackKind`). A strict spelling item grades
 * a slip (e for ê) as an unaccepted typo, since the letter is what it tests. A spoken answer is the learner's own to
 * judge, so its headline is what they said of it.
 */
export function feedbackTitle(feedback: Feedback): TranslationKey {
  switch (feedbackKind(feedback)) {
    case 'spokenGood':
      return 'lesson.speak.wellSaid';
    case 'spokenClose':
      return 'lesson.speak.rateClose';
    case 'spokenRetry':
      return 'lesson.speak.rateRetry';
    case 'notYet':
      return 'lesson.notQuite';
    case 'almost':
      return 'lesson.almostTypo';
    case 'almostStrict':
      return 'lesson.almostStrict';
    case 'correct':
      return 'lesson.correct';
  }
}

/**
 * The haptic for a verdict: crisp for right, a gentle double for wrong (never the error buzz, since a miss is part
 * of learning). A spoken answer is the learner's own rating, so it gets neither.
 */
export function answerFeel(type: ExerciseType | undefined, accepted: boolean): 'correct' | 'wrong' | null {
  if (type === 'speaking') return null;
  return accepted ? 'correct' : 'wrong';
}

/** What a costly miss says under the verdict, in turn, so two misses in a row never say the same thing. */
export const MISS_LINES: readonly TranslationKey[] = ['lesson.missFun.stick', 'lesson.missFun.remember', 'lesson.missFun.teaches', 'lesson.missFun.hevalo'];

/**
 * The light line under a wrong first answer that costs a heart (or would, in a lesson without hearts), picked by how
 * many such misses this session has had counting this one. The first says only that the question comes back. Second
 * tries and speaking are free, so they get none, and the last heart's own line stands alone.
 */
export function missLine(feedback: Feedback | null, misses: number, lastHeart: boolean): TranslationKey | null {
  if (!feedback || lastHeart || feedback.reask || !feedback.exerciseType || !costsHeart(feedback.exerciseType, feedback.accepted, feedback.review)) return null;
  if (misses <= 1 && feedback.comesBack) return 'lesson.comesBack';
  return MISS_LINES[Math.max(0, misses - 2) % MISS_LINES.length] ?? null;
}
