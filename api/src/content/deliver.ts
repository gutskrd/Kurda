import type pg from 'pg';
import type { DeliveredExercise, LessonLang } from '@kurda/shared';
import { exerciseSeed, sanitizeExercise } from './exercises.js';
import type { ExerciseType } from './repository.js';
import { promptTokens } from './prompt-tokens.js';
import { wordBanks } from './word-bank.js';
import { lessonAudioFor } from '../lessonaudio/delivery.js';
import { englishGlosses } from '../dictionary/glosses.js';
import { exerciseIn, lessonGlossary } from './lesson-i18n.js';
import { withMeanings } from './line-meanings.js';

/** What a delivered exercise carries besides who it is: everything a client is shown and played. */
export type DeliveredFields = Omit<DeliveredExercise, 'id' | 'position' | 'type' | 'dialect'>;

/** A stored exercise to deliver, and the variety of Kurdish of its course. */
export interface Deliverable {
  id: string;
  type: ExerciseType;
  payload: unknown;
  dialect?: string | null;
  /** The learner has met it in a lesson: a spoken line then comes with its meaning, to be said from memory. */
  met?: boolean;
}

/**
 * Exercises as a session's client sees them, for any session kind (lesson, practice, jump-ahead test, placement), in
 * the learner's lesson language (`exerciseIn`): answers stripped and options shuffled with the session's seed
 * (`sanitizeExercise`), studio recordings (`lessonAudioFor`), word tiles for translations and listening items
 * (`wordBanks`), and the words of prompts and conversation lines with their meanings (`promptTokens`). All exercises are
 * passed at once: tiles come from the session's other items, meanings from its pairs and the course's word list in the
 * lesson language, and recordings, dictionary lookups and the meanings of spoken lines are one statement each. The
 * dictionary's English glosses are a last resort, for words the course's list does not have.
 */
export async function deliverExercises(
  db: Pick<pg.Pool, 'query'>,
  sessionId: string,
  exercises: readonly Deliverable[],
  lang: LessonLang = 'en',
): Promise<DeliveredFields[]> {
  const payloads = await withMeanings(db, exercises);
  const items = exercises.map((ex, i) => {
    const shown = exerciseIn(lang, ex.type, payloads[i], ex.dialect);
    return { type: ex.type, payload: shown.payload, dialect: ex.dialect, seed: exerciseSeed(sessionId, ex.id), meaningLang: shown.meaningLang };
  });
  const tokens = promptTokens(items, lessonGlossary(lang));
  const [audio, glosses] = await Promise.all([lessonAudioFor(db, exercises), englishGlosses(db, tokens.lookups)]);
  const banks = wordBanks(items);
  const words = tokens.finish(glosses);
  return items.map((item, i) => {
    const bank = banks[i];
    const { prompt, lines } = words[i]!;
    return {
      ...(sanitizeExercise(item.type, item.payload, item.seed) as DeliveredFields),
      ...audio[i],
      ...(bank ? { bank } : {}),
      ...(prompt ? { promptTokens: prompt } : {}),
      ...(lines ? { lineTokens: lines } : {}),
      ...(item.meaningLang !== 'en' ? { meaningLang: item.meaningLang } : {}),
    };
  });
}
