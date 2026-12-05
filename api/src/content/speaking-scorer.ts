import { SELF_RATINGS, selfRatingGrade, type SelfRating } from '@kurda/shared';
import type { Verdict } from './exercises.js';

/**
 * Pronunciation scoring seam: grading a spoken answer sits behind this interface so a real acoustic model could drop in
 * without touching grading code. With no Kurdish pronunciation model available, the learner judges: they record, play
 * it back beside the native model, and rate it.
 */

/** How the learner judged their recording: "Sounded right / Close / Try again". */
export { SELF_RATINGS, type SelfRating };

export interface PronunciationInput {
  /** the target phrase the learner was asked to say */
  reference: string;
  /** the learner's own judgement, absent from clients older than self-rating */
  selfRating?: SelfRating;
}

export interface PronunciationScore {
  verdict: Verdict;
  accepted: boolean;
}

export interface PronunciationScorer {
  score(input: PronunciationInput): PronunciationScore;
}

/**
 * Maps the learner's self-rating to a verdict (@kurda/shared `selfRatingGrade`, which grading and the phone's offline
 * lessons use): good → correct, close → typo (accepted with a nudge), retry → wrong, no rating → typo.
 *
 * None of this is evidence the server can check, which is why speaking answers never move the spaced-review schedule.
 */
export class SelfRatingScorer implements PronunciationScorer {
  score(input: PronunciationInput): PronunciationScore {
    return selfRatingGrade(input.selfRating);
  }
}

/** The scorer a pronunciation model would replace; grading reads the self-rating the same way (`selfRatingGrade`). */
export const defaultScorer: PronunciationScorer = new SelfRatingScorer();
