import type pg from 'pg';
import { areFriendsSql } from '../users/age.js';
import { LEARNING_XP_SOURCES } from '../xp/rules.js';
import { PRACTICE_TARGET } from '../practice/practice-select.js';

/**
 * What each badge counts, read from the tables where it happened and never from anything a client sends. Every
 * measure can be recomputed at any time with the same answer, so a repeated, late or retried evaluation cannot
 * over-count. Days are UTC days, except where a badge is about the learner's own calendar (Newroz in their zone).
 */

type Executor = Pick<pg.Pool, 'query'>;

export interface Measured {
  progress: number;
  /** for a badge with an `'all'` tier: what "all" is for this learner (the units in their course) */
  allTarget?: number;
}

interface Pending {
  sql: string;
  params: unknown[];
  resolve: (value: unknown) => void;
  reject: (err: unknown) => void;
}

/**
 * One learner's evaluation. Every value the measures ask for in the same tick is sent as one SELECT of their
 * subqueries side by side, and each measure gets its own column back (`value`); a lesson moves about thirty
 * badges, so this saves a round trip apiece. Start the measures together and await them together, or each waits
 * for its own trip. Loaders shared by several measures run at most once.
 */
export class MeasureContext {
  private learningDaysCache?: Promise<string[]>;
  private practiceDaysCache?: Promise<string[]>;
  private queued: Pending[] = [];

  constructor(
    readonly db: Executor,
    readonly userId: string,
  ) {}

  /** Distinct UTC days with learning XP, oldest first ('YYYY-MM-DD'). */
  learningDays(): Promise<string[]> {
    this.learningDaysCache ??= this.value<string[]>(
      `SELECT ARRAY(SELECT DISTINCT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') FROM xp_ledger
                     WHERE user_id = $1 AND amount > 0 AND source = ANY($2::text[]) ORDER BY 1)`,
      [LEARNING_XP_SOURCES],
    );
    return this.learningDaysCache;
  }

  /** Distinct UTC days with a practice (review) session that counted. */
  practiceDays(): Promise<string[]> {
    this.practiceDaysCache ??= this.value<string[]>(
      `SELECT ARRAY(SELECT DISTINCT to_char(completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') FROM practice_sessions
                     WHERE user_id = $1 AND completed_at IS NOT NULL AND xp_awarded > 0 ORDER BY 1)`,
    );
    return this.practiceDaysCache;
  }

  async count(sql: string, params: unknown[] = []): Promise<number> {
    return Number((await this.value<number | string | null>(sql, params)) ?? 0);
  }

  /**
   * The single value `sql` selects for this learner (one column, at most one row; no row reads as null), with `$1`
   * the learner and `$2` onwards `params`. Batched with the others asked for alongside it.
   */
  value<T>(sql: string, params: unknown[] = []): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queued.push({ sql, params, resolve: resolve as (value: unknown) => void, reject });
      if (this.queued.length === 1) queueMicrotask(() => void this.flush());
    });
  }

  private async flush(): Promise<void> {
    const batch = this.queued;
    this.queued = [];
    const params: unknown[] = [this.userId];
    // Each statement's own $2, $3… move past the parameters of the ones before it; $1 stays the learner.
    const columns = batch.map((item, i) => {
      const shift = params.length - 1;
      params.push(...item.params);
      const sql = item.sql.replace(/\$(\d+)/g, (whole, n: string) => (n === '1' ? whole : `$${Number(n) + shift}`));
      return `(${sql}) AS v${i}`;
    });
    try {
      const r = await this.db.query<Record<string, unknown>>(`SELECT ${columns.join(',\n')}`, params);
      const row = r.rows[0] ?? {};
      batch.forEach((item, i) => item.resolve(row[`v${i}`] ?? null));
    } catch (err) {
      for (const item of batch) item.reject(err);
    }
  }
}

const DAY_MS = 86_400_000;
const dayNumber = (d: string): number => Date.parse(`${d}T00:00:00Z`) / DAY_MS;

/** Longest run of consecutive days in a sorted list. */
export function longestRun(days: readonly string[]): number {
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of days) {
    const n = dayNumber(d);
    run = prev !== null && n - prev === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = n;
  }
  return best;
}

/** Returns after at least `awayDays` days without learning. */
export function comebacks(days: readonly string[], awayDays = 14): number {
  let count = 0;
  for (let i = 1; i < days.length; i++) {
    if (dayNumber(days[i]!) - dayNumber(days[i - 1]!) > awayDays) count += 1;
  }
  return count;
}

/** Returns after at least `awayDays` days without learning, followed by `run` days in a row including the return. */
export function comebackRuns(days: readonly string[], awayDays = 14, run = 7): number {
  let count = 0;
  for (let i = 1; i < days.length; i++) {
    if (dayNumber(days[i]!) - dayNumber(days[i - 1]!) <= awayDays) continue;
    let length = 1;
    while (i + length < days.length && dayNumber(days[i + length]!) - dayNumber(days[i + length - 1]!) === 1) length += 1;
    if (length >= run) count += 1;
  }
  return count;
}

/** Calendar weeks, Monday to Sunday, with a learning day on all seven days. */
export function fullWeeks(days: readonly string[]): number {
  const per = new Map<number, number>();
  // Day 0 (1 January 1970) was a Thursday, so the week from Monday is (day + 3) / 7.
  for (const d of days) {
    const week = Math.floor((dayNumber(d) + 3) / 7);
    per.set(week, (per.get(week) ?? 0) + 1);
  }
  return [...per.values()].filter((n) => n >= 7).length;
}

/** Calendar months with a learning day on every one of their days: 28 to 31 of them, as the month has. */
export function fullMonths(days: readonly string[]): number {
  const per = new Map<string, number>();
  for (const d of days) per.set(d.slice(0, 7), (per.get(d.slice(0, 7)) ?? 0) + 1);
  let count = 0;
  for (const [month, n] of per) {
    const [y, m] = month.split('-').map(Number) as [number, number];
    // day 0 of the next month is the last day of this one (Date.UTC counts months from 0)
    if (n >= new Date(Date.UTC(y, m, 0)).getUTCDate()) count += 1;
  }
  return count;
}

/** Distinct years with a learning day between two calendar dates (month, day), inclusive. */
export function yearsWithin(days: readonly string[], from: [number, number], to: [number, number]): number {
  const years = new Set<string>();
  const key = (m: number, d: number) => m * 100 + d;
  for (const day of days) {
    const [y, m, d] = day.split('-').map(Number) as [number, number, number];
    const k = key(m, d);
    if (k >= key(...from) && k <= key(...to)) years.add(String(y));
  }
  return years.size;
}

/**
 * The monthly challenge (Mehane): learn on a number of days in a calendar month fitted to the learner, two more
 * than the month before, between 8 and 20, so it is never out of reach and never trivial.
 */
export const MONTHLY_GOAL_MIN = 8;
export const MONTHLY_GOAL_MAX = 20;
export function monthlyGoal(daysLastMonth: number): number {
  return Math.min(MONTHLY_GOAL_MAX, Math.max(MONTHLY_GOAL_MIN, daysLastMonth + 2));
}

/** Learning days per month ('YYYY-MM'). */
export function daysPerMonth(days: readonly string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const d of days) m.set(d.slice(0, 7), (m.get(d.slice(0, 7)) ?? 0) + 1);
  return m;
}

export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** The months in which the monthly challenge was met. */
export function monthsMet(days: readonly string[]): string[] {
  const per = daysPerMonth(days);
  return [...per.entries()]
    .filter(([month, n]) => n >= monthlyGoal(per.get(previousMonth(month)) ?? 0))
    .map(([month]) => month)
    .sort();
}

/** Distinct years with a met month in a calendar quarter (1–4). */
export function yearsWithChallengeIn(days: readonly string[], quarter: number): number {
  const years = new Set<string>();
  for (const month of monthsMet(days)) {
    const m = Number(month.slice(5, 7));
    if (Math.floor((m - 1) / 3) + 1 === quarter) years.add(month.slice(0, 4));
  }
  return years.size;
}

/**
 * The ranking of a finished Peyvok Battle in SQL, matching `rankBattle` in game/wordle-battle.ts: solvers first,
 * then fewer guesses, then faster; among the rest, more progress, then faster. Ties share a rank.
 */
const BATTLE_RANK = `rank() OVER (PARTITION BY p.battle_id ORDER BY p.solved DESC,
  CASE WHEN p.solved THEN p.guess_count ELSE 0 END ASC,
  CASE WHEN p.solved THEN 0 ELSE p.progress END DESC,
  COALESCE(p.time_ms, 9007199254740991) ASC)`;
/** …and of a Rhyme Match, as `rankRhyme`: higher score, then more perfect rhymes, then the earlier last rhyme. */
const RHYME_RANK = `rank() OVER (PARTITION BY p.match_id ORDER BY p.score DESC, p.perfect DESC, p.last_scored_at ASC NULLS LAST)`;

/** Games won: first of two or more, with nobody beside them there, since a shared first is a draw. */
const wins = (game: string, ranked: string, extra = '') => `
  SELECT count(*) AS n FROM (
    SELECT r.*, count(*) FILTER (WHERE r.place = 1) OVER (PARTITION BY r.${game}) AS firsts, count(*) OVER (PARTITION BY r.${game}) AS players
      FROM (${ranked}) r
  ) x WHERE x.user_id = $1 AND x.place = 1 AND x.firsts = 1 AND x.players >= 2 ${extra}`;

const battleWins = (extra = '') =>
  wins(
    'battle_id',
    `SELECT p.user_id, p.battle_id, p.solved, p.guess_count, ${BATTLE_RANK} AS place
       FROM wordle_battle_players p JOIN wordle_battles b ON b.id = p.battle_id
      WHERE b.status = 'finished' AND NOT p.removed
        AND p.battle_id IN (SELECT battle_id FROM wordle_battle_players WHERE user_id = $1)`,
    extra,
  );

/** A Peyvok's guesses, the last of which is the sixth (wordle-service.ts's MAX_ATTEMPTS). */
export const PEYVOK_GUESSES = 6;

/**
 * One row per finished game of one kind the learner played with a friend among the other players. Takes the
 * players' table, the games' table, the column joining them, and any extra condition.
 */
const withFriend = (players: string, games: string, key: string, extra = '') => `
  SELECT p.${key} FROM ${players} p JOIN ${games} g ON g.id = p.${key}
   WHERE p.user_id = $1 AND NOT p.removed AND g.status = 'finished' ${extra}
     AND EXISTS (SELECT 1 FROM ${players} q WHERE q.${key} = p.${key} AND q.user_id <> $1
                  AND NOT q.removed AND ${areFriendsSql('q.user_id', '$1::uuid')})`;

/** A Newroz story: one whose title says so, in either script. */
const NEWROZ_TITLE = `(COALESCE(g.story_snapshot->>'title', s.title) ~* '(newroz|نەورۆز|نوروز)')`;

export type Measure = (ctx: MeasureContext) => Promise<Measured>;

const count =
  (sql: string, params: unknown[] = []): Measure =>
  async (ctx) => ({ progress: await ctx.count(sql, params) });

/** Answers accepted to exercises of these kinds: in finished lessons, and in reviews that counted. */
const answersOf = (types: readonly string[]): Measure =>
  count(
    `SELECT (SELECT count(*) FROM session_answers a JOIN lesson_sessions s ON s.id = a.session_id JOIN exercises e ON e.id = a.exercise_id
              WHERE s.user_id = $1 AND s.completed_at IS NOT NULL AND a.accepted AND e.type = ANY($2::text[]))
          + (SELECT count(*) FROM practice_answers a JOIN practice_sessions s ON s.id = a.session_id JOIN exercises e ON e.id = a.exercise_id
              WHERE s.user_id = $1 AND s.xp_awarded > 0 AND a.accepted AND e.type = ANY($2::text[])) AS n`,
    [types],
  );

/** A stored rank tier key as its place in the climb (0 Deşt … 5 Stêrk). */
const PEAK_TIER_INDEX = `CASE peak_tier WHEN 'dest' THEN 0 WHEN 'gir' THEN 1 WHEN 'zozan' THEN 2 WHEN 'ciya' THEN 3 WHEN 'lutke' THEN 4 WHEN 'sterk' THEN 5 END`;

/**
 * Seasons in which a rank tier (0 Deşt … 5 Stêrk) was reached at the peak. Game ranks have ended, so these and the
 * other retired badges read only the history kept from them, for a learner counted for the first time.
 */
const seasonsReached = (tierIndex: number): Measure =>
  count(
    `SELECT count(DISTINCT season_id) AS n FROM (
       SELECT season_id FROM badge_rank_seasons WHERE user_id = $1 AND peak_tier >= ${tierIndex}
       UNION
       SELECT season_id FROM rank_season_results WHERE user_id = $1 AND ${PEAK_TIER_INDEX} >= ${tierIndex}
     ) s`,
  );

export const MEASURES: Readonly<Record<string, Measure>> = {
  // ---- learning
  lessons_completed: count(`SELECT count(*) AS n FROM xp_ledger WHERE user_id = $1 AND source = 'lesson_complete' AND amount > 0`),
  review_items_remembered: count(
    `SELECT count(*) AS n FROM review_items WHERE user_id = $1 AND repetitions >= 2 AND interval_days >= 6`,
  ),
  // every item a lesson played right, its reviews included, so right reviews never make up for a missed item
  perfect_lessons: count(
    `SELECT count(*) AS n FROM lesson_sessions ls
      WHERE ls.user_id = $1 AND ls.completed_at IS NOT NULL AND ls.total_count > 0
        AND (SELECT count(*) FROM session_answers a WHERE a.session_id = ls.id AND a.accepted)
            >= ls.total_count + (SELECT count(*) FROM lesson_session_reviews v WHERE v.session_id = ls.id)`,
  ),
  review_answers: count(
    `SELECT count(*) AS n FROM practice_answers a JOIN practice_sessions s ON s.id = a.session_id
      WHERE s.user_id = $1 AND s.xp_awarded > 0`,
  ),
  stories_finished: count(`SELECT count(*) AS n FROM story_completions WHERE user_id = $1`),
  units_completed: async (ctx) => {
    // A unit is done when every published lesson in it has been finished at least once, in any version; counted in
    // the course where the learner has done the most.
    const best = await ctx.value<[number, number] | null>(
      `WITH done AS (
         SELECT DISTINCT l.skill_id, l.position FROM lesson_sessions ls JOIN lessons l ON l.id = ls.lesson_id
          WHERE ls.user_id = $1 AND ls.completed_at IS NOT NULL),
       units_state AS (
         SELECT u.id, u.course_id, bool_and(d.skill_id IS NOT NULL) AS complete
           FROM units u JOIN skills s ON s.unit_id = u.id
           JOIN lessons l ON l.skill_id = s.id AND l.status = 'published'
           LEFT JOIN done d ON d.skill_id = l.skill_id AND d.position = l.position
          GROUP BY u.id, u.course_id)
       SELECT ARRAY[c.done, c.total] FROM (
         SELECT count(*) FILTER (WHERE complete)::int AS done, count(*)::int AS total
           FROM units_state GROUP BY course_id ORDER BY 1 DESC, 2 ASC LIMIT 1) c`,
    );
    return { progress: best?.[0] ?? 0, allTarget: best?.[1] ?? undefined };
  },
  dictionary_words_reviewed: count(
    `SELECT count(*) AS n FROM review_items WHERE user_id = $1 AND item_id LIKE 'dict:%' AND last_reviewed_at IS NOT NULL`,
  ),
  listening_speaking_answers: answersOf(['listening', 'speaking']),
  typed_answers: answersOf(['translate', 'writing']),
  // Items the scheduler brings back only after a month or more.
  review_items_month: count(`SELECT count(*) AS n FROM review_items WHERE user_id = $1 AND interval_days >= 30`),
  // Saved words now; unsaving one does not take a tier back, because progress never falls.
  saved_words: count(`SELECT count(*) AS n FROM saved_words WHERE user_id = $1`),

  // ---- habit
  longest_streak: count(`SELECT GREATEST(longest_streak, current_streak) AS n FROM user_streaks WHERE user_id = $1`),
  weekly_goals_met: count(`SELECT count(*) AS n FROM league_weeks WHERE user_id = $1 AND goal_met`),
  learning_days: count(`SELECT days_learned AS n FROM user_streaks WHERE user_id = $1`),
  comebacks: async (ctx) => ({ progress: comebacks(await ctx.learningDays()) }),
  okyanus_top_three_weeks: count(`SELECT count(*) AS n FROM league_weeks WHERE user_id = $1 AND trophy`),
  daily_goals_met: count(`SELECT count(*) AS n FROM daily_goals WHERE user_id = $1 AND completed_at IS NOT NULL`),
  full_weeks: async (ctx) => ({ progress: fullWeeks(await ctx.learningDays()) }),
  full_months: async (ctx) => ({ progress: fullMonths(await ctx.learningDays()) }),

  // ---- games
  wordle_battle_wins: count(battleWins()),
  rhyme_match_wins: count(
    wins(
      'match_id',
      `SELECT p.user_id, p.match_id, ${RHYME_RANK} AS place
         FROM rhyme_match_players p JOIN rhyme_matches m ON m.id = p.match_id
        WHERE m.status = 'finished' AND NOT p.removed
          AND p.match_id IN (SELECT match_id FROM rhyme_match_players WHERE user_id = $1)`,
    ),
  ),
  race_best_wpm: count(
    `SELECT COALESCE(floor(max(wpm)), 0) AS n FROM race_games
      WHERE user_id = $1 AND finished_at IS NOT NULL AND score > 0 AND accuracy >= 0.9`,
  ),
  races_98_percent: count(
    `SELECT count(*) AS n FROM race_games WHERE user_id = $1 AND finished_at IS NOT NULL AND score > 0 AND accuracy >= 0.98`,
  ),
  story_quiz_perfect: count(
    `SELECT count(*) AS n FROM story_game_players p JOIN story_games g ON g.id = p.game_id
      WHERE p.user_id = $1 AND g.status = 'finished' AND NOT p.removed AND p.left_at IS NULL
        AND g.question_count > 0 AND p.correct >= g.question_count`,
  ),
  games_tried: count(
    `SELECT (EXISTS (SELECT 1 FROM wordle_games WHERE user_id = $1 AND finished_at IS NOT NULL)
             OR EXISTS (SELECT 1 FROM wordle_battle_players p JOIN wordle_battles b ON b.id = p.battle_id
                         WHERE p.user_id = $1 AND NOT p.removed AND b.status = 'finished'))::int
          + (EXISTS (SELECT 1 FROM rhyme_games WHERE user_id = $1 AND ended_at IS NOT NULL)
             OR EXISTS (SELECT 1 FROM rhyme_match_players p JOIN rhyme_matches m ON m.id = p.match_id
                         WHERE p.user_id = $1 AND NOT p.removed AND m.status = 'finished'))::int
          + EXISTS (SELECT 1 FROM race_games WHERE user_id = $1 AND finished_at IS NOT NULL)::int
          + EXISTS (SELECT 1 FROM story_game_players p JOIN story_games g ON g.id = p.game_id
                     WHERE p.user_id = $1 AND NOT p.removed AND g.status = 'finished')::int AS n`,
  ),
  daily_peyvok_solved: count(`SELECT count(DISTINCT day_index) AS n FROM wordle_games WHERE user_id = $1 AND mode = 'daily' AND status = 'won'`),
  training_rhymes: count(`SELECT COALESCE(sum(accepted), 0) AS n FROM rhyme_games WHERE user_id = $1`),
  peyvok_three_guesses: count(
    `SELECT count(*) AS n FROM wordle_games WHERE user_id = $1 AND status = 'won' AND jsonb_array_length(guesses) <= 3`,
  ),
  // Rated games played to the end since the last upheld moderation sanction, which restarts the count.
  fair_rated_games: count(
    `SELECT count(*) AS n FROM badge_rated_games g
      WHERE g.user_id = $1 AND NOT g.left_game
        AND g.finished_at > COALESCE((SELECT max(s.created_at) FROM sanctions s
                                       WHERE s.user_id = $1 AND s.revoked_at IS NULL AND NOT s.pending_approval),
                                     '-infinity'::timestamptz)`,
  ),

  // ---- ranked
  seasons_reached_dest: seasonsReached(0),
  seasons_reached_gir: seasonsReached(1),
  seasons_reached_zozan: seasonsReached(2),
  seasons_reached_ciya: seasonsReached(3),
  seasons_reached_lutke: seasonsReached(4),
  seasons_reached_sterk: seasonsReached(5),
  seasons_with_ten_rated_games: count(
    `SELECT count(*) AS n FROM (
       SELECT season_id FROM badge_rated_games WHERE user_id = $1 GROUP BY season_id HAVING count(*) >= 10
       UNION
       SELECT season_id FROM badge_rank_seasons WHERE user_id = $1 GROUP BY season_id HAVING sum(rated_games) >= 10
       UNION
       SELECT season_id FROM rank_season_results WHERE user_id = $1 GROUP BY season_id HAVING sum(rated_games) >= 10
     ) s`,
  ),
  placements_finished: count(
    `SELECT (EXISTS (SELECT 1 FROM badge_rated_games WHERE user_id = $1 AND placement_done)
             OR EXISTS (SELECT 1 FROM badge_rank_seasons WHERE user_id = $1 AND peak_tier IS NOT NULL))::int AS n`,
  ),

  // ---- friends
  games_with_friends: count(
    `SELECT count(*) AS n FROM (
       ${withFriend('wordle_battle_players', 'wordle_battles', 'battle_id')}
       UNION ALL
       ${withFriend('rhyme_match_players', 'rhyme_matches', 'match_id')}
       UNION ALL
       ${withFriend('story_game_players', 'story_games', 'game_id')}
       UNION ALL
       ${withFriend('game_lobby_players', 'game_lobbies', 'lobby_id')}
     ) x`,
  ),
  // The same for a rematch (`rematch_of`: a pair's rematch, or the next round a host opened); story games have none.
  friend_rematches: count(
    `SELECT count(*) AS n FROM (
       ${withFriend('wordle_battle_players', 'wordle_battles', 'battle_id', 'AND g.rematch_of IS NOT NULL')}
       UNION ALL
       ${withFriend('rhyme_match_players', 'rhyme_matches', 'match_id', 'AND g.rematch_of IS NOT NULL')}
       UNION ALL
       ${withFriend('game_lobby_players', 'game_lobbies', 'lobby_id', 'AND g.rematch_of IS NOT NULL')}
     ) x`,
  ),
  // A message to a friend, counted once per friend a day; only friends can be written to.
  friend_letter_days: count(
    `SELECT count(DISTINCT (CASE WHEN m.user_lo = $1 THEN m.user_hi ELSE m.user_lo END, (m.created_at AT TIME ZONE 'UTC')::date)) AS n
       FROM dm_messages m WHERE m.sender_id = $1 AND m.kind = 'text'`,
  ),
  gift_days: count(
    `SELECT count(DISTINCT (to_user_id, (created_at AT TIME ZONE 'UTC')::date)) AS n FROM gifts WHERE from_user_id = $1`,
  ),
  games_hosted: count(
    `SELECT
       (SELECT count(*) FROM wordle_battles b WHERE b.created_by = $1 AND b.status = 'finished'
         AND (SELECT count(*) FROM wordle_battle_players p WHERE p.battle_id = b.id AND NOT p.removed) >= 2)
     + (SELECT count(*) FROM rhyme_matches m WHERE m.created_by = $1 AND m.status = 'finished'
         AND (SELECT count(*) FROM rhyme_match_players p WHERE p.match_id = m.id AND NOT p.removed) >= 2)
     + (SELECT count(*) FROM story_games g WHERE g.host_id = $1 AND g.status = 'finished'
         AND (SELECT count(*) FROM story_game_players p WHERE p.game_id = g.id AND NOT p.removed) >= 2)
     + (SELECT count(*) FROM game_lobbies l WHERE l.host_id = $1 AND l.status = 'finished' AND l.mode = 'group'
         AND (SELECT count(*) FROM game_lobby_players p WHERE p.lobby_id = l.id AND NOT p.removed AND p.user_id IS NOT NULL) >= 2) AS n`,
  ),

  // ---- events: a learning day in a week around the date, each year (UTC)
  learned_newroz_week: async (ctx) => ({ progress: yearsWithin(await ctx.learningDays(), [3, 18], [3, 24]) }),
  learned_language_day_week: async (ctx) => ({ progress: yearsWithin(await ctx.learningDays(), [5, 12], [5, 18]) }),
  learned_mother_language_week: async (ctx) => ({ progress: yearsWithin(await ctx.learningDays(), [2, 18], [2, 24]) }),
  learned_new_year_week: async (ctx) => ({ progress: yearsWithin(await ctx.learningDays(), [1, 1], [1, 7]) }),
  learned_yalda_week: async (ctx) => ({ progress: yearsWithin(await ctx.learningDays(), [12, 18], [12, 24]) }),
  monthly_challenge_q1: async (ctx) => ({ progress: yearsWithChallengeIn(await ctx.learningDays(), 1) }),
  monthly_challenge_q2: async (ctx) => ({ progress: yearsWithChallengeIn(await ctx.learningDays(), 2) }),
  monthly_challenge_q3: async (ctx) => ({ progress: yearsWithChallengeIn(await ctx.learningDays(), 3) }),
  monthly_challenge_q4: async (ctx) => ({ progress: yearsWithChallengeIn(await ctx.learningDays(), 4) }),
  monthly_challenges: async (ctx) => ({ progress: monthsMet(await ctx.learningDays()).length }),

  // ---- secret
  battle_win_two_guesses: count(battleWins('AND x.solved AND x.guess_count <= 2')),
  // A Stories group game (three or more players) won from last place at half time: fewest right answers over the
  // first half, highest score at the end.
  group_comeback_win: count(
    `WITH games AS (
       SELECT g.id, g.question_count FROM story_games g JOIN story_game_players p ON p.game_id = g.id
        WHERE p.user_id = $1 AND NOT p.removed AND g.status = 'finished' AND g.question_count >= 2),
     half AS (
       SELECT p.game_id, p.user_id, p.score,
              (SELECT count(*) FROM story_game_answers a
                WHERE a.game_id = p.game_id AND a.user_id = p.user_id AND a.correct
                  AND a.question_index < g.question_count / 2) AS early
         FROM story_game_players p JOIN games g ON g.id = p.game_id WHERE NOT p.removed)
     SELECT count(*) AS n FROM (
       SELECT game_id FROM half GROUP BY game_id
       HAVING count(*) >= 3
          AND max(score) FILTER (WHERE user_id = $1) > COALESCE(max(score) FILTER (WHERE user_id <> $1), -1)
          AND max(early) FILTER (WHERE user_id = $1) = min(early)
          AND min(early) < max(early)
     ) w`,
  ),
  beat_two_tiers_higher: count(`SELECT count(*) AS n FROM badge_rated_games WHERE user_id = $1 AND beat_higher_by >= 2`),
  flawless_race: count(
    `SELECT count(*) AS n FROM race_games WHERE user_id = $1 AND finished_at IS NOT NULL AND score > 0
        AND errors = 0 AND accent_misses = 0 AND accuracy >= 1`,
  ),
  // a Newroz story finished on 21 March of the learner's own calendar
  newroz_story_on_newroz: count(
    `SELECT count(*) AS n FROM story_game_players p
       JOIN story_games g ON g.id = p.game_id
       JOIN users u ON u.id = p.user_id
       LEFT JOIN stories s ON s.id = g.story_id
      WHERE p.user_id = $1 AND NOT p.removed AND p.answered > 0 AND g.status = 'finished' AND ${NEWROZ_TITLE}
        -- A zone Postgres does not know reads as UTC rather than failing the count. Its list of zones is read anew for
        -- every row that asks, so only a story finished on a day that is 21 March somewhere does.
        AND CASE WHEN to_char(g.finished_at AT TIME ZONE 'UTC', 'MM-DD') IN ('03-20', '03-21', '03-22')
                 THEN to_char(g.finished_at AT TIME ZONE (CASE WHEN EXISTS (SELECT 1 FROM pg_timezone_names z WHERE z.name = u.timezone)
                                                           THEN u.timezone ELSE 'UTC' END), 'MM-DD') = '03-21'
                 ELSE false END`,
  ),
  seven_review_days: async (ctx) => ({ progress: longestRun(await ctx.practiceDays()) >= 7 ? 1 : 0 }),
  peyvok_last_guess: count(
    `SELECT count(*) AS n FROM wordle_games WHERE user_id = $1 AND status = 'won' AND jsonb_array_length(guesses) = $2`,
    [PEYVOK_GUESSES],
  ),
  comeback_week: async (ctx) => ({ progress: comebackRuns(await ctx.learningDays()) }),
  peyvok_first_guess: count(`SELECT count(*) AS n FROM wordle_games WHERE user_id = $1 AND status = 'won' AND jsonb_array_length(guesses) = 1`),
  // A counted review with a full session's items (PRACTICE_TARGET), each right the first time and to the letter: a
  // 'typo' (a diacritic slip) does not count here. Only an item's first answer is recorded.
  perfect_full_review: count(
    `SELECT count(*) AS n FROM practice_sessions s
      WHERE s.user_id = $1 AND s.completed_at IS NOT NULL AND s.xp_awarded > 0 AND s.total_count >= $2
        AND (SELECT count(*) FROM practice_answers a WHERE a.session_id = s.id AND a.verdict = 'correct') >= s.total_count`,
    [PRACTICE_TARGET],
  ),
};
