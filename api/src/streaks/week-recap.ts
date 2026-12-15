/**
 * Your week in Kurdish (GET /me/week-recap): what last week held beyond its days, for Home's card in the first days of a
 * new week (shared `weekRecap`). The apps ask only when GET /me/today shows a week with learning just ended, so an
 * ordinary visit never reads it. A league place and group size are said only to known adults, so a teen or a child is
 * never set against anyone else.
 */
import type pg from 'pg';
import { addDays, firstDayOfWeek, previousWeek, weekStart, type WeekRecapExtras } from '@kurda/shared';
import { leagueWeekResult } from '../leagues/service.js';
import { notKnownAdultSql } from '../users/age.js';
import { localDate, safeTimeZone } from './streak-logic.js';

type Executor = Pick<pg.Pool, 'query'>;

interface CountRow {
  stories: number;
  saved_words: number;
  planted: number;
  lessons_before: number;
  lessons_after: number;
}

/**
 * Last week in the learner's zone, the week starting on `startsOn` (0 Sunday to 6 Saturday), in one statement over their
 * own rows, then the league week that closed most recently. Lessons are counted as places on the road, so doing one
 * again adds nothing to the milestone. Null for an account that does not exist.
 */
export async function weekRecapExtras(db: Executor, userId: string, startsOn: number, now: Date = new Date()): Promise<WeekRecapExtras | null> {
  const user = await db.query<{ timezone: string | null; adult: boolean }>(
    `SELECT u.timezone, (u.kind <> 'child' AND NOT u.guest AND NOT ${notKnownAdultSql('u')}) AS adult FROM users u WHERE u.id = $1`,
    [userId],
  );
  const account = user.rows[0];
  if (!account) return null;
  const tz = safeTimeZone(account.timezone);
  const weekOf = addDays(firstDayOfWeek(localDate(now, tz), startsOn), -7);
  const since = '($2::date::timestamp AT TIME ZONE $3)';
  const until = '(($2::date + 7)::timestamp AT TIME ZONE $3)';
  const [counts, league] = await Promise.all([
    db.query<CountRow>(
      `SELECT (SELECT count(*)::int FROM story_reading sr WHERE sr.user_id = $1 AND sr.finished_at >= ${since} AND sr.finished_at < ${until}) AS stories,
              (SELECT count(*)::int FROM saved_words w WHERE w.user_id = $1 AND w.saved_at >= ${since} AND w.saved_at < ${until}) AS saved_words,
              (SELECT count(*)::int FROM garden_things g
                WHERE g.user_id = $1 AND g.source <> 'tree' AND g.created_at >= ${since} AND g.created_at < ${until}) AS planted,
              d.before AS lessons_before, d.after AS lessons_after
         FROM (SELECT count(DISTINCT (l.skill_id, l.position)) FILTER (WHERE ls.completed_at < ${since})::int AS before,
                      count(DISTINCT (l.skill_id, l.position)) FILTER (WHERE ls.completed_at < ${until})::int AS after
                 FROM lesson_sessions ls JOIN lessons l ON l.id = ls.lesson_id
                WHERE ls.user_id = $1 AND ls.completed_at IS NOT NULL) d`,
      [userId, weekOf, tz],
    ),
    leagueWeekResult(db, userId, previousWeek(weekStart(now))),
  ]);
  const row = counts.rows[0]!;
  return {
    weekOf,
    stories: row.stories,
    savedWords: row.saved_words,
    planted: row.planted,
    lessonsBefore: row.lessons_before,
    lessonsAfter: row.lessons_after,
    league: league && !account.adult ? { ...league, rank: null, groupSize: null } : league,
  };
}
