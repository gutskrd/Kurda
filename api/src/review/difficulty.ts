import type pg from 'pg';
import { featuresOf, guessChance, HARD_MIN_ANSWERS, isHardOne, observeAnswer, optionsOf, seedDifficulty, START_ABILITY } from '@kurda/shared';
import type { ExerciseType } from '../content/repository.js';

/**
 * The difficulty model's store (shared difficulty.ts): every graded first answer nudges the learner's ability in the
 * exercise's course and the exercise's difficulty, inside the answer's own transaction. The same answers that feed
 * review scheduling feed this, so a self-rated spoken answer never does.
 */

type Executor = Pick<pg.Pool, 'query'>;

/** An exercise as the difficulty model rates it: what it asks, and its course and unit for the starting guess. */
export interface RatingExercise {
  id: string;
  type: ExerciseType;
  payload: unknown;
  courseId: string;
  unit: number;
}

const payloadOf = (payload: unknown): Record<string, unknown> => (payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {});

/** What `rateFirstAnswers` needs of exercises, for a caller that has not read it already; one outside a course is left out. */
export async function exercisesForRating(db: Executor, exerciseIds: readonly string[]): Promise<Map<string, RatingExercise>> {
  if (exerciseIds.length === 0) return new Map();
  const found = await db.query<RatingExercise>(
    `SELECT e.id, e.type, e.payload, u.course_id AS "courseId", u.position AS unit
       FROM exercises e JOIN lessons l ON l.id = e.lesson_id JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id
      WHERE e.id = ANY($1::uuid[])`,
    [exerciseIds],
  );
  return new Map(found.rows.map((ex) => [ex.id, ex]));
}

/**
 * Rates first answers, in the order given, in two statements a course: every row made or locked, then every row moved.
 * The learner's row is always locked first, then the exercises' by course and id, so two learners' transactions never
 * wait on each other's exercises. An exercise is rated once a call.
 */
export async function rateFirstAnswers(db: Executor, userId: string, answers: ReadonlyArray<{ ex: RatingExercise; right: boolean }>): Promise<void> {
  const courses = [...new Set(answers.map((a) => a.ex.courseId))].sort();
  for (const courseId of courses) await rateInCourse(db, userId, courseId, answers.filter((a) => a.ex.courseId === courseId));
}

async function rateInCourse(db: Executor, userId: string, courseId: string, answers: ReadonlyArray<{ ex: RatingExercise; right: boolean }>): Promise<void> {
  // A no-op update on conflict locks an existing row and hands back what it holds.
  const held = await db.query<{ ability: number; learner_answers: number; id: string; difficulty: number; item_answers: number }>(
    `WITH learner AS (
       INSERT INTO learner_ability (user_id, course_id, ability) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, course_id) DO UPDATE SET answers = learner_ability.answers
       RETURNING ability, answers
     ), item AS (
       INSERT INTO exercise_difficulty (exercise_id, difficulty)
       SELECT g.id, g.difficulty FROM learner, unnest($4::uuid[], $5::real[]) AS g(id, difficulty) ORDER BY g.id
       ON CONFLICT (exercise_id) DO UPDATE SET answers = exercise_difficulty.answers
       RETURNING exercise_id, difficulty, answers
     )
     SELECT learner.ability, learner.answers AS learner_answers, item.exercise_id AS id, item.difficulty, item.answers AS item_answers FROM learner, item`,
    [userId, courseId, START_ABILITY, answers.map((a) => a.ex.id), answers.map(({ ex }) => seedDifficulty(featuresOf(ex.type, payloadOf(ex.payload), ex.unit)))],
  );
  const items = new Map(held.rows.map((r) => [r.id, r]));
  let learner = { value: held.rows[0]!.ability, answers: held.rows[0]!.learner_answers };
  const moved = answers.map(({ ex, right }) => {
    const item = items.get(ex.id)!;
    const next = observeAnswer(learner, { value: item.difficulty, answers: item.item_answers }, right, guessChance(ex.type, optionsOf(payloadOf(ex.payload))));
    learner = next.learner;
    return { id: ex.id, right, ...next.item };
  });
  await db.query(
    `WITH learner AS (
       UPDATE learner_ability SET ability = $3, answers = $4, updated_at = now() WHERE user_id = $1 AND course_id = $2
     )
     UPDATE exercise_difficulty d SET difficulty = g.difficulty, answers = g.answers, right_first = d.right_first + g.right_first, updated_at = now()
       FROM unnest($5::uuid[], $6::real[], $7::int[], $8::int[]) AS g(id, difficulty, answers, right_first)
      WHERE d.exercise_id = g.id`,
    [userId, courseId, learner.value, learner.answers, moved.map((m) => m.id), moved.map((m) => m.value), moved.map((m) => m.answers), moved.map((m) => (m.right ? 1 : 0))],
  );
}

/** What a session read knows of an exercise's record and the learner, for `isHardFor`; nulls where nothing is known yet. */
export interface Rated {
  type: ExerciseType;
  payload: unknown;
  difficulty: number | null;
  /** First answers behind `difficulty`. */
  rated: number | null;
  ability: number | null;
}

/** Whether this learner will likely miss the exercise, by what enough learners' answers show (`isHardOne`). */
export function isHardFor(ex: Rated): boolean {
  if (ex.difficulty === null || ex.rated === null) return false;
  return isHardOne(ex.ability ?? START_ABILITY, { value: ex.difficulty, answers: ex.rated }, guessChance(ex.type, optionsOf(payloadOf(ex.payload))));
}

/** How one exercise has gone for learners, for the lesson editor. */
export interface ExerciseRecord {
  position: number;
  type: ExerciseType;
  /** First answers given to it. */
  answers: number;
  rightFirst: number;
  /** The share of the course's judged exercises it is harder than; null until it has enough answers to judge. */
  harderThan: number | null;
}

/**
 * How a lesson's exercises have gone, by position. A version nobody has answered yet (a draft, a fresh publish) shows the
 * newest answered version of the same lesson, named by `version`, so an author sees what the last one taught them.
 */
export async function lessonRecord(db: Executor, lessonId: string): Promise<{ version: number | null; exercises: ExerciseRecord[] }> {
  const res = await db.query<{ version: number; position: number; type: ExerciseType; answers: number; right_first: number; harder_than: number | null }>(
    `WITH target AS (
       SELECT l.id, l.skill_id, l.position, u.course_id
         FROM lessons l JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id
        WHERE l.id = $1
     ), source AS (
       SELECT l.id, l.version FROM lessons l JOIN target t ON l.skill_id = t.skill_id AND l.position = t.position
        WHERE EXISTS (SELECT 1 FROM exercises e JOIN exercise_difficulty d ON d.exercise_id = e.id WHERE e.lesson_id = l.id)
        ORDER BY (l.id = t.id) DESC, l.version DESC
        LIMIT 1
     ), judged AS (
       SELECT d.difficulty
         FROM exercise_difficulty d JOIN exercises e ON e.id = d.exercise_id JOIN lessons l ON l.id = e.lesson_id
         JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id JOIN target t ON u.course_id = t.course_id
        WHERE d.answers >= $2
     )
     SELECT src.version, e.position, e.type, d.answers, d.right_first,
            CASE WHEN d.answers >= $2
                 THEN (SELECT count(*) FROM judged j WHERE j.difficulty < d.difficulty)::float / (SELECT count(*) FROM judged)
            END AS harder_than
       FROM source src JOIN exercises e ON e.lesson_id = src.id JOIN exercise_difficulty d ON d.exercise_id = e.id
      ORDER BY e.position`,
    [lessonId, HARD_MIN_ANSWERS],
  );
  return {
    version: res.rows[0]?.version ?? null,
    exercises: res.rows.map((r) => ({ position: r.position, type: r.type, answers: r.answers, rightFirst: r.right_first, harderThan: r.harder_than })),
  };
}
