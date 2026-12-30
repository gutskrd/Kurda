/**
 * First answers recorded, for a lesson or a practice session alike: one the moment it is given, or all that an app
 * judged itself and sent together. However many come, they are kept in one statement, scheduled for review in two
 * and rated in two, inside one transaction.
 */
import type pg from 'pg';
import { z } from 'zod';
import { GIVEN_AGO_MAX_MS, GIVEN_MAX, type GivenAnswer, type Verdict } from '@kurda/shared';
import { lowerUuid } from '../http/ids.js';
import { rateFirstAnswers, type RatingExercise } from '../review/difficulty.js';
import { feedsReview, type ReviewService } from '../review/service.js';
import { qualityFromVerdict } from '../review/sm2.js';
import type { ExerciseType } from './repository.js';

/** What an app sends of the answers it judged itself; each answer's shape depends on its exercise and is graded here. */
export const givenAnswers = z
  .array(z.object({ exerciseId: lowerUuid(), answer: z.unknown(), ago: z.number().int().min(0).max(GIVEN_AGO_MAX_MS) }))
  .max(GIVEN_MAX) satisfies z.ZodType<GivenAnswer[]>;

/** The body of a finish: the answers not sent yet, if the app judged them; nothing from an app that sent each as it was given. */
export const finishBody = z.object({ answers: givenAnswers.optional() }).nullish();

/** A graded first answer to record. */
export interface GradedAnswer {
  exerciseId: string;
  type: ExerciseType;
  verdict: Verdict;
  accepted: boolean;
  /** milliseconds since it was given */
  ago: number;
  /** the exercise as the difficulty model rates it; null outside a course */
  rating: RatingExercise | null;
}

const TABLES = {
  lesson: { answers: 'session_answers', sessions: 'lesson_sessions', began: 'started_at' },
  practice: { answers: 'practice_answers', sessions: 'practice_sessions', began: 'created_at' },
} as const;

/**
 * Records first answers and the session's count of right ones; an exercise already answered keeps its first answer. Each
 * is dated when it was given, never before its session began. Returns the exercises whose answer was kept.
 */
async function record(db: Pick<pg.Pool, 'query'>, kind: keyof typeof TABLES, sessionId: string, graded: readonly GradedAnswer[]): Promise<Set<string>> {
  const { answers, sessions, began } = TABLES[kind];
  const kept = await db.query<{ exercise_id: string }>(
    `WITH ins AS (
       INSERT INTO ${answers} (session_id, exercise_id, verdict, accepted, answered_at)
       SELECT s.id, g.exercise_id, g.verdict, g.accepted, GREATEST(s.${began}, now() - g.ago * interval '1 millisecond')
         FROM ${sessions} s, unnest($2::uuid[], $3::text[], $4::boolean[], $5::float8[]) AS g(exercise_id, verdict, accepted, ago)
        WHERE s.id = $1
       ON CONFLICT (session_id, exercise_id) DO NOTHING
       RETURNING exercise_id, accepted
     ), counted AS (
       UPDATE ${sessions} SET correct_count = correct_count + (SELECT count(*) FROM ins WHERE accepted)
        WHERE id = $1 AND EXISTS (SELECT 1 FROM ins WHERE accepted)
     )
     SELECT exercise_id FROM ins`,
    [sessionId, graded.map((g) => g.exerciseId), graded.map((g) => g.verdict), graded.map((g) => g.accepted), graded.map((g) => g.ago)],
  );
  return new Set(kept.rows.map((r) => r.exercise_id));
}

/**
 * Keeps a session's graded first answers and what they teach the app: when each item comes up for review (`schedules`;
 * a test of unlearned things schedules nothing), how able the learner is and how hard the item. A self-rated spoken
 * answer teaches neither (`feedsReview`). Returns the exercises whose answer was kept.
 */
export async function keepAnswers(
  pool: pg.Pool,
  reviews: ReviewService,
  to: { kind: keyof typeof TABLES; sessionId: string; userId: string; schedules: boolean },
  graded: readonly GradedAnswer[],
): Promise<ReadonlySet<string>> {
  // nothing else to write with them, and one statement is its own transaction
  if (!graded.some((g) => feedsReview(g.type))) return record(pool, to.kind, to.sessionId, graded);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const kept = await record(client, to.kind, to.sessionId, graded);
    const learnt = graded.filter((g) => kept.has(g.exerciseId) && feedsReview(g.type));
    if (to.schedules) {
      const outcomes = learnt.map((g) => ({ itemId: g.exerciseId, quality: qualityFromVerdict(g.verdict, g.accepted) }));
      await reviews.recordMany(to.userId, outcomes, new Date(), client);
    }
    await rateFirstAnswers(client, to.userId, learnt.flatMap((g) => (g.rating ? [{ ex: g.rating, right: g.accepted }] : [])));
    await client.query('COMMIT');
    return kept;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
