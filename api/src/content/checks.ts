/**
 * What lets an app judge a session's exercises itself: each one's check (`answerCheckIn`) and the recording heard once it
 * is answered. A downloaded lesson carries them, and so does a session whose app asks for them (`checks=1`), so the
 * learner never waits on a connection between two exercises. The answers are sent together afterwards and graded again
 * here (content/given.ts); what the app decided is never trusted.
 */
import type pg from 'pg';
import { z } from 'zod';
import type { JudgedExercise, LessonLang } from '@kurda/shared';
import { modelAudiosAfterAnswer } from '../lessonaudio/delivery.js';
import type { Deliverable } from './deliver.js';
import { exerciseSeed } from './exercises.js';
import { answerCheckIn } from './lesson-i18n.js';

export type Checks = Pick<JudgedExercise, 'check' | 'afterAnswer'>;

/** `checks=1` in a session's query: the app judges the answers itself. */
export const checksQuery = z.object({ checks: z.literal('1').optional() });

/** The checks of a session's exercises in their order; `sessionId` seeds the option order, as it did when they were delivered. */
export async function checksFor(db: Pick<pg.Pool, 'query'>, sessionId: string, exercises: readonly Deliverable[], lang: LessonLang): Promise<Checks[]> {
  const heard = await modelAudiosAfterAnswer(db, exercises);
  return exercises.map((ex, i) => {
    const { modelAudioUrl, modelAudioVoice } = heard[i]!;
    return {
      check: answerCheckIn(lang, ex.type, ex.payload, exerciseSeed(sessionId, ex.id), ex.dialect),
      ...(modelAudioUrl ? { afterAnswer: { modelAudioUrl, ...(modelAudioVoice ? { modelAudioVoice } : {}) } } : {}),
    };
  });
}
