/**
 * What learning adds to learning together, written where the learning is recorded and in the same transaction: the
 * league week's days and sessions (`learning_weeks`), from which every circle's goal is counted, and the milestones
 * friends and family may cheer. Each write is idempotent or counted once by its caller.
 */
import type pg from 'pg';
import { isLearningDayMark, togetherWeek, type ChapterDone, type MilestoneKind } from '@kurda/shared';
import { roadDone } from '../certificates/service.js';
import { chapterDoneSql, chapterNumberSql } from '../content/finished.js';
import { ROAD_COURSE } from '../content/road-seed.js';
import { localDate } from '../streaks/streak-logic.js';

type Executor = Pick<pg.PoolClient, 'query'>;

/**
 * A finished lesson or practice session in this league week, and its day when it is a new day of the learner's. Says
 * which of the learner's circles this day has laid no piece for yet, for `afterLearning` once the session is committed;
 * one statement, as it runs in every finished lesson.
 */
export async function countLearningWeek(db: Executor, userId: string, timeZone: string, now: Date = new Date()): Promise<string[]> {
  const { rows } = await db.query<{ circle_id: string }>(
    `WITH counted AS (
       INSERT INTO learning_weeks (user_id, week, days, sessions, last_day) VALUES ($1, $2::date, 1, 1, $3::date)
       ON CONFLICT (user_id, week) DO UPDATE SET
         sessions = learning_weeks.sessions + 1,
         days = learning_weeks.days + CASE WHEN learning_weeks.last_day IS DISTINCT FROM EXCLUDED.last_day THEN 1 ELSE 0 END,
         last_day = EXCLUDED.last_day)
     SELECT m.circle_id FROM together_members m
      WHERE m.user_id = $1 AND m.joined_at IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM together_pieces p JOIN together_works w ON w.id = p.work_id
                         WHERE p.user_id = $1 AND p.day = $3::date AND w.circle_id = m.circle_id)`,
    [userId, togetherWeek(now), localDate(now, timeZone)],
  );
  return rows.map((r) => r.circle_id);
}

/** Keeps a milestone for friends and family to cheer, once for each kind and value. */
export async function noteMilestone(db: Executor, userId: string, kind: MilestoneKind, value: number): Promise<void> {
  await db.query(`INSERT INTO friend_milestones (user_id, kind, value) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [userId, kind, value]);
}

/** The learning-day count a finished session reached, when it is one worth a cheer. */
export async function noteLearningDays(db: Executor, userId: string, daysLearned: number): Promise<void> {
  if (isLearningDayMark(daysLearned)) await noteMilestone(db, userId, 'days', daysLearned);
}

/**
 * After a learner's first finish of a lesson: the chapter it belongs to, once every published lesson in it is finished,
 * and the whole road when that closed one of the road's chapters. The chapter is checked and kept in one statement, as
 * it runs in every first finish; the road is asked about only when a chapter of it closes. Null while the chapter goes on.
 */
export async function noteChapter(db: Executor, userId: string, lessonId: string): Promise<ChapterDone | null> {
  const closed = await db.query<{ id: string; title: string; chapter: number; road: boolean }>(
    `WITH finished AS (
       SELECT u.id, u.title_ku AS title, ${chapterNumberSql('u')} AS chapter, c.slug = $3 AS road
         FROM lessons l JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id JOIN courses c ON c.id = u.course_id
        WHERE l.id = $2 AND ${chapterDoneSql('u.id', '$1::uuid')}),
     kept AS (
       INSERT INTO friend_milestones (user_id, kind, value) SELECT $1, 'chapter', chapter FROM finished ON CONFLICT DO NOTHING)
     SELECT id, title, chapter, road FROM finished`,
    [userId, lessonId, ROAD_COURSE],
  );
  const it = closed.rows[0];
  if (!it) return null;
  const road = it.road && (await roadDone(db, userId));
  if (road) await noteMilestone(db, userId, 'road', 1);
  return { id: it.id, title: it.title, number: it.chapter, road };
}

/** The first story a learner reads to the end, noted as they finish it rather than whenever they open it again. */
export async function noteFirstStory(db: Executor, userId: string, storyId: string): Promise<void> {
  await db.query(
    `INSERT INTO friend_milestones (user_id, kind, value)
     SELECT $1, 'story', 1
      WHERE EXISTS (SELECT 1 FROM story_reading WHERE user_id = $1 AND story_id = $2 AND finished_at > now() - interval '1 minute')
        AND (SELECT count(*) FROM story_reading WHERE user_id = $1 AND finished_at IS NOT NULL) = 1
     ON CONFLICT DO NOTHING`,
    [userId, storyId],
  );
}
