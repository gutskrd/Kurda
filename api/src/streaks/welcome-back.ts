/**
 * Welcome back by days away (GET /me/welcome-back): what Home shows a learner back after a gap, graded by how long they
 * were gone (shared `welcomeBackTier`). The apps ask only when GET /me/today's `lastLearnedOn` shows a gap, so an
 * ordinary visit never reads it. Nothing here is a gift: coming back is met with the learner's own history and a short
 * warm-up, never with more than steady play would have earned.
 */
import type pg from 'pg';
import { daysMissed, warmupSize, welcomeBackTier, WELCOME_BACK_FROM, type WelcomeBackView } from '@kurda/shared';
import { lessonLangColumns, titleIn, titleLang } from '../content/lesson-i18n.js';
import { localDate, safeTimeZone } from './streak-logic.js';

type Executor = Pick<pg.Pool, 'query'>;

interface BaseRow {
  timezone: string | null;
  lesson_locale: string | null;
  app_locale: string | null;
  last_learned_on: string | null;
  days_learned: number | null;
  longest_streak: number | null;
}

interface HistoryRow {
  reviewable: number;
  lessons: number | null;
  garden: number | null;
  first_lesson: string | null;
  first_lesson_ku: string | null;
  first_dialect: string | null;
  started_on: string | null;
  first_story: string | null;
}

const BASE_SQL = `SELECT u.timezone, ${lessonLangColumns('u')}, s.last_learned_on::text AS last_learned_on, s.days_learned, s.longest_streak
                    FROM users u LEFT JOIN user_streaks s ON s.user_id = u.id
                   WHERE u.id = $1`;

/** How many whole days the learner has missed as of `now` in their own zone, or null if they never learned. */
export async function daysMissedFor(db: Executor, userId: string, now: Date = new Date()): Promise<number | null> {
  const row = (await db.query<BaseRow>(BASE_SQL, [userId])).rows[0];
  return row ? daysMissed(row.last_learned_on, localDate(now, safeTimeZone(row.timezone))) : null;
}

/**
 * The view in two statements, the second only for an absence of three days or more: how much a warm-up would hold
 * (counted no further than it would), and from a week away what the learner built, from a month away where they began.
 */
export async function welcomeBack(db: Executor, userId: string, now: Date = new Date()): Promise<WelcomeBackView | null> {
  const base = (await db.query<BaseRow>(BASE_SQL, [userId])).rows[0];
  if (!base) return null;
  const tz = safeTimeZone(base.timezone);
  const missed = daysMissed(base.last_learned_on, localDate(now, tz));
  const tier = welcomeBackTier(missed);
  if (missed === null || tier === null) return null;
  const view: WelcomeBackView = { daysMissed: missed, tier, since: base.last_learned_on!, warmup: 0, built: null, memories: null };
  if (missed < WELCOME_BACK_FROM.warm) return view;

  const built = missed >= WELCOME_BACK_FROM.built;
  const remembered = missed >= WELCOME_BACK_FROM.memories;
  const size = warmupSize(missed);
  // `$3` and `$4` switch the deeper reads off for a shorter absence, as one-time filters the planner skips outright.
  const res = await db.query<HistoryRow>(
    `SELECT (SELECT count(*)::int FROM (SELECT 1 FROM review_items r JOIN exercises e ON e.id::text = r.item_id
                                         WHERE r.user_id = $1 AND e.type <> 'speaking' LIMIT $2) x) AS reviewable,
            (SELECT count(*)::int FROM (SELECT DISTINCT l.skill_id, l.position FROM lesson_sessions ls JOIN lessons l ON l.id = ls.lesson_id
                                         WHERE $3 AND ls.user_id = $1 AND ls.completed_at IS NOT NULL) d) AS lessons,
            (SELECT count(*)::int FROM garden_things g WHERE $3 AND g.user_id = $1 AND g.u IS NOT NULL) AS garden,
            f.title_en AS first_lesson, f.title_ku AS first_lesson_ku, f.dialect AS first_dialect, f.started_on,
            (SELECT st.title FROM story_reading sr JOIN stories st ON st.id = sr.story_id
              WHERE $4 AND sr.user_id = $1 AND sr.finished_at IS NOT NULL ORDER BY sr.finished_at LIMIT 1) AS first_story
       FROM (SELECT 1) one
       LEFT JOIN LATERAL (
         SELECT l.title_en, l.title_ku, c.dialect, (ls.completed_at AT TIME ZONE $5)::date::text AS started_on
           FROM lesson_sessions ls
           JOIN lessons l ON l.id = ls.lesson_id JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id JOIN courses c ON c.id = u.course_id
          WHERE $4 AND ls.user_id = $1 AND ls.completed_at IS NOT NULL
          ORDER BY ls.completed_at LIMIT 1
       ) f ON true`,
    [userId, size, built, remembered, tz],
  );
  const row = res.rows[0]!;
  view.warmup = row.reviewable;
  if (built) {
    view.built = { daysLearned: base.days_learned ?? 0, longestStreak: base.longest_streak ?? 0, lessons: row.lessons ?? 0, garden: row.garden ?? 0 };
  }
  if (remembered && row.first_lesson !== null && row.started_on !== null) {
    const title = { title_en: row.first_lesson, title_ku: row.first_lesson_ku ?? '' };
    view.memories = { startedOn: row.started_on, firstLesson: titleIn(titleLang(base), title, row.first_dialect), firstStory: row.first_story };
  }
  return view;
}
