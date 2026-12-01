import type pg from 'pg';
import type { LessonLang } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { exerciseSeed } from '../content/exercises.js';
import { deliverExercises, type DeliveredFields } from '../content/deliver.js';
import { checkAnswerIn, learnerLangOf, sessionLang } from '../content/lesson-i18n.js';
import type { ExerciseType } from '../content/repository.js';
import {
  PLACEMENT_START_LEVEL,
  isComplete,
  nextLevel,
  pickCandidate,
  placedLevel,
  type PlacementStep,
} from './placement.js';

/** The question asked: answer fields stripped, with what the client shows beside them (`deliverExercises`). */
export type PlacementQuestion = DeliveredFields & {
  exerciseId: string;
  level: number;
  type: ExerciseType;
};

export interface PlacementView {
  sessionId: string;
  asked: number;
  maxLevel: number;
  question: PlacementQuestion | null;
}

export interface PlacementAnswerResult {
  correct: boolean;
  done: boolean;
  question: PlacementQuestion | null;
  placedLevel?: number;
  unlockedThrough?: number;
}

interface SessionRow {
  id: string;
  course_id: string;
  current_level: number;
  current_exercise_id: string | null;
  history: PlacementStep[];
  completed_at: Date | null;
  /** the language its questions were last shown in, which they are graded in */
  lesson_lang: string | null;
}

interface ExerciseRow {
  id: string;
  type: ExerciseType;
  payload: unknown;
  /** the variety of Kurdish of the exercise's course */
  dialect: string;
}

/**
 * Adaptive placement: walks skill levels, drawing one question per step from the level's exercises, then unlocks
 * skills up to the highest level answered right. Sessions resume, and the unlock is written only on completion, so
 * quitting never unlocks part of the course.
 */
export class PlacementService {
  constructor(private readonly pool: pg.Pool) {}

  /** Skills of a course in learning order; level is the 1-based ordinal. */
  private async orderedSkills(courseId: string): Promise<Array<{ skillId: string; level: number }>> {
    const rows = await this.pool.query<{ id: string }>(
      `SELECT s.id FROM skills s
       JOIN units u ON u.id = s.unit_id
       WHERE u.course_id = $1
       ORDER BY u.position ASC, s.position ASC`,
      [courseId],
    );
    return rows.rows.map((r, i) => ({ skillId: r.id, level: i + 1 }));
  }

  /**
   * Draws the exercise for a level (`pickCandidate`) from the visible version of the skill's lessons, never speaking,
   * where a self-rated recording would let anyone climb by tapping "good". `seed` is the session and question number,
   * so a resumed question is the same.
   */
  private async pickExercise(
    skills: Array<{ skillId: string; level: number }>,
    level: number,
    seed: string,
    alreadyAsked: string[],
  ): Promise<string | null> {
    const skill = skills.find((s) => s.level === level);
    if (!skill) return null;
    const ex = await this.pool.query<{ id: string }>(
      `SELECT e.id FROM exercises e
       JOIN lessons l ON l.id = e.lesson_id
       WHERE l.skill_id = $1 AND l.status = 'published' AND e.type <> 'speaking'
         AND l.version = (
           SELECT max(l2.version) FROM lessons l2
           WHERE l2.skill_id = l.skill_id AND l2.position = l.position AND l2.status = 'published'
         )
       ORDER BY e.id ASC`,
      [skill.skillId],
    );
    const ids = ex.rows.map((r) => r.id);
    const index = pickCandidate(ids, seed, alreadyAsked);
    return index >= 0 ? ids[index]! : null;
  }

  /** The asked exercise as the client sees it, in the learner's lesson language: answer stripped, options shuffled. */
  private async question(sessionId: string, exerciseId: string | null, level: number, lang: LessonLang): Promise<PlacementQuestion | null> {
    if (!exerciseId) return null;
    const res = await this.pool.query<ExerciseRow>(
      `SELECT e.id, e.type, e.payload, c.dialect
         FROM exercises e
         JOIN lessons l ON l.id = e.lesson_id
         JOIN skills s ON s.id = l.skill_id
         JOIN units u ON u.id = s.unit_id
         JOIN courses c ON c.id = u.course_id
        WHERE e.id = $1`,
      [exerciseId],
    );
    const row = res.rows[0];
    if (!row) return null;
    const [delivered] = await deliverExercises(this.pool, sessionId, [row], lang);
    return { exerciseId: row.id, level, type: row.type, ...delivered! };
  }

  private async load(sessionId: string, userId: string): Promise<SessionRow> {
    const res = await this.pool.query<SessionRow>(
      `SELECT id, course_id, current_level, current_exercise_id, history, completed_at, lesson_lang
       FROM placement_sessions WHERE id = $1 AND user_id = $2`,
      [sessionId, userId],
    );
    const row = res.rows[0];
    if (!row) throw new AppError('PLACEMENT_NOT_FOUND', 404, 'placement session not found');
    return row;
  }

  /** Start a placement, or resume the active one. `restart` abandons it first. */
  async start(userId: string, courseId: string, restart = false): Promise<PlacementView> {
    const skills = await this.orderedSkills(courseId);
    const maxLevel = skills.length;
    if (maxLevel === 0) throw new AppError('COURSE_EMPTY', 409, 'course has no skills');

    if (restart) {
      await this.pool.query(
        `DELETE FROM placement_sessions WHERE user_id = $1 AND course_id = $2 AND completed_at IS NULL`,
        [userId, courseId],
      );
    }

    const [active, lang] = await Promise.all([
      this.pool.query<SessionRow>(
        `SELECT id, course_id, current_level, current_exercise_id, history, completed_at, lesson_lang
         FROM placement_sessions WHERE user_id = $1 AND course_id = $2 AND completed_at IS NULL`,
        [userId, courseId],
      ),
      learnerLangOf(this.pool, userId),
    ]);
    let session = active.rows[0];

    if (!session) {
      const level = Math.min(PLACEMENT_START_LEVEL, maxLevel);
      const created = await this.pool.query<SessionRow>(
        `INSERT INTO placement_sessions (user_id, course_id, current_level, lesson_lang)
         VALUES ($1, $2, $3, $4)
         RETURNING id, course_id, current_level, current_exercise_id, history, completed_at, lesson_lang`,
        [userId, courseId, level, lang],
      );
      session = created.rows[0]!;
      // the first question is drawn with the new session's own seed
      const first = await this.pickExercise(skills, level, `${session.id}:0`, []);
      await this.pool.query(`UPDATE placement_sessions SET current_exercise_id = $2 WHERE id = $1`, [
        session.id,
        first,
      ]);
      session.current_exercise_id = first;
    }

    // resume shows the stored question, never a fresh draw, in the language the learner has now and is graded in
    if (sessionLang(session.lesson_lang) !== lang) await this.pool.query(`UPDATE placement_sessions SET lesson_lang = $2 WHERE id = $1`, [session.id, lang]);
    const question = await this.question(session.id, session.current_exercise_id, session.current_level, lang);
    return { sessionId: session.id, asked: session.history.length, maxLevel, question };
  }

  /**
   * Grades the current question and advances, or finishes and unlocks. Seeds and writes use the stored session id,
   * never the URL's: Postgres matches the id in capitals too, but the seed is text, and grading under the wrong seed
   * maps the answer to the wrong option.
   */
  async answer(
    sessionId: string,
    userId: string,
    exerciseId: string,
    answer: unknown,
  ): Promise<PlacementAnswerResult> {
    const session = await this.load(sessionId, userId);
    if (session.completed_at) throw new AppError('PLACEMENT_COMPLETED', 409, 'placement already completed');
    if (session.current_exercise_id !== exerciseId) {
      throw new AppError('WRONG_QUESTION', 409, 'answer does not match the current question');
    }

    const exRes = await this.pool.query<{ type: ExerciseType; payload: unknown; dialect: string | null }>(
      `SELECT e.type, e.payload, c.dialect
         FROM exercises e
         LEFT JOIN lessons l ON l.id = e.lesson_id
         LEFT JOIN skills s ON s.id = l.skill_id
         LEFT JOIN units u ON u.id = s.unit_id
         LEFT JOIN courses c ON c.id = u.course_id
        WHERE e.id = $1`,
      [exerciseId],
    );
    const ex = exRes.rows[0];
    if (!ex) throw new AppError('WRONG_QUESTION', 404, 'question no longer exists');

    const lang = sessionLang(session.lesson_lang);
    const result = checkAnswerIn(lang, ex.type, ex.payload, answer, exerciseSeed(session.id, exerciseId), ex.dialect);
    const history: PlacementStep[] = [
      ...session.history,
      { level: session.current_level, correct: result.accepted, exerciseId },
    ];

    const skills = await this.orderedSkills(session.course_id);
    const maxLevel = skills.length;

    if (isComplete(history)) {
      const placed = placedLevel(history);
      await this.pool.query(
        `UPDATE placement_sessions SET history = $2, completed_at = now(), placed_level = $3, current_exercise_id = NULL
         WHERE id = $1`,
        [session.id, JSON.stringify(history), placed],
      );
      // unlock — written only here, so a quit never partially unlocks
      await this.pool.query(
        `INSERT INTO user_course_progress (user_id, course_id, unlocked_through_position, placed_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (user_id, course_id) DO UPDATE SET
           unlocked_through_position = GREATEST(user_course_progress.unlocked_through_position, EXCLUDED.unlocked_through_position),
           placed_at = now()`,
        [userId, session.course_id, placed],
      );
      return { correct: result.accepted, done: true, question: null, placedLevel: placed, unlockedThrough: placed };
    }

    const level = nextLevel(session.current_level, result.accepted, maxLevel);
    const asked = history.flatMap((step) => (step.exerciseId ? [step.exerciseId] : []));
    const nextId = await this.pickExercise(skills, level, `${session.id}:${history.length}`, asked);
    await this.pool.query(
      `UPDATE placement_sessions SET history = $2, current_level = $3, current_exercise_id = $4 WHERE id = $1`,
      [session.id, JSON.stringify(history), level, nextId],
    );
    return { correct: result.accepted, done: false, question: await this.question(session.id, nextId, level, lang) };
  }
}
