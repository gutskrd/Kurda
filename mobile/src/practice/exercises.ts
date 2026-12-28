/**
 * The lesson exercises that are solo-kit rounds: Build a Kurdish Sentence and Hear It, Find It. They are listed
 * as practice, in the practice hub and Learn's Lessons half, never among the games (the shared registry's
 * `place: 'lessons'`). This holds which have a phone screen and the words each uses. One is
 * offered only when available in the learner's Kurdish (GET /games/availability, as the games list reads it), so
 * an exercise without enough approved content is not shown. Pure: the screens fetch availability themselves.
 */
import { lessonExercises, type GamesAvailability, type LearnGameId } from '@kurda/shared';
import type { TranslationKey } from '../i18n/translations';

/** The screens the exercises open on (root stack routes). */
export type ExerciseRoute = 'BuildSentence' | 'HearIt';

export interface PhoneExercise {
  /** Its name in a list's keys and test ids. */
  key: 'sentence' | 'hear';
  route: ExerciseRoute;
  /** The name its own screen has, so a row and what it opens say the same. */
  title: TranslationKey;
  /** One short line, what you do in it. */
  detail: TranslationKey;
}

const PHONE_EXERCISES: Partial<Record<LearnGameId, PhoneExercise>> = {
  'build-sentence': { key: 'sentence', route: 'BuildSentence', title: 'games.sentence.name', detail: 'learn.tools.sentenceHint' },
  'hear-it': { key: 'hear', route: 'HearIt', title: 'games.hear.name', detail: 'learn.tools.hearHint' },
};

const PLAYABLE = Object.keys(PHONE_EXERCISES) as LearnGameId[];

/** The exercises an availability answer offers, in registry order; none before it arrives. */
export function exercisesOf(availability: GamesAvailability | null | undefined): PhoneExercise[] {
  return lessonExercises(availability, PLAYABLE).flatMap((g) => {
    const mine = PHONE_EXERCISES[g.id];
    return mine ? [mine] : [];
  });
}
