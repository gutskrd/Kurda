/** Learning totals against real Postgres: each start day’s early marks, the day’s learners and posters, children left out. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { DashboardService } from './dashboard-service.js';
import { daysBefore } from './dashboards.js';
import { addXp, makeLearner, removeLearners } from '../test/progress.js';

const DATABASE_URL = process.env.DATABASE_URL;

/** `day` moved on `n` days, as YYYY-MM-DD. */
const after = (day: string, n: number): string => daysBefore(day, -n);
const at = (day: string, hour = 10): Date => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00.000Z`);

describe.skipIf(!DATABASE_URL)('learning totals (integration)', () => {
  let pool: pg.Pool;
  let dashboards: DashboardService;
  const suffix = Date.now().toString(36);
  // A start day long past, so no other suite’s accounts share it.
  const C = '2025-02-03';
  const refreshed = [0, 1, 2, 6, 7, 13, 30].map((n) => after(C, n));

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    dashboards = new DashboardService(pool);
    const keen = await makeLearner(pool, `lrnk${suffix}`);
    const later = await makeLearner(pool, `lrnl${suffix}`);
    const player = await makeLearner(pool, `lrnp${suffix}`);
    const child = await makeLearner(pool, `lrnc${suffix}`, { age: 9 });
    await pool.query(`UPDATE users SET created_at = $2 WHERE id = ANY($1)`, [[keen.id, later.id, player.id, child.id], at(C, 8)]);
    await pool.query(`UPDATE users SET kind = 'child' WHERE id = $1`, [child.id]);

    // Learns on the first day, the next, the fourth and in the second week.
    for (const n of [0, 1, 3, 8]) await addXp(pool, keen.id, 20, at(after(C, n)), { source: 'lesson_complete' });
    // Comes back on day 2 only, to practise.
    await addXp(pool, later.id, 10, at(after(C, 2)), { source: 'practice_complete' });
    // Plays a game on the first day, which is not learning.
    await addXp(pool, player.id, 30, at(C), { source: 'wordle_battle' });
    // A child’s lesson is never counted.
    await addXp(pool, child.id, 20, at(C), { source: 'lesson_complete' });

    // On the first day the keen learner posts and comments, the later one comments, and the player only keeps a draft.
    const post = async (author: string, status: string): Promise<string> =>
      (
        await pool.query<{ id: string }>(
          `INSERT INTO library_posts (author_id, author_role, type, title, body, status, created_at) VALUES ($1, 'user', 'poem', 'Şev', 'Stêrk', $2, $3) RETURNING id`,
          [author, status, at(C)],
        )
      ).rows[0]!.id;
    const poem = await post(keen.id, 'published');
    await post(player.id, 'draft');
    for (const author of [keen.id, later.id]) {
      await pool.query(`INSERT INTO library_comments (post_id, author_id, author_role, body, created_at) VALUES ($1, $2, 'user', 'Xweş e', $3)`, [poem, author, at(C, 11)]);
    }

    for (const day of refreshed) await dashboards.refreshDay(day);
  });

  afterAll(async () => {
    await removeLearners(pool, `lrn%${suffix}@it.kurda.app`);
    await pool.query(`DELETE FROM analytics_daily_metrics WHERE day = ANY($1::date[])`, [refreshed]);
    await pool.query(`DELETE FROM analytics_retention WHERE cohort_day <= $1 AND cohort_day >= $2`, [after(C, 30), daysBefore(C, 30)]);
    await pool.query(`DELETE FROM analytics_learning WHERE cohort_day <= $1 AND cohort_day >= $2`, [after(C, 30), daysBefore(C, 30)]);
    await pool.end();
  });

  it('counts each early mark for everyone who started that day, without children', async () => {
    const { cohorts } = await dashboards.learning(C, C);
    const mark = Object.fromEntries(cohorts.map((c) => [c.measure, c]));
    expect(Object.values(mark).every((c) => c.cohortSize === 3)).toBe(true);
    expect(mark.first_lesson!.reached).toBe(1);
    expect(mark.learned_d1!.reached).toBe(1);
    expect(mark.back_d1_2!.reached).toBe(2);
    expect(mark.three_days_week1!.reached).toBe(1);
    expect(mark.learned_d7!.reached).toBe(0);
    expect(mark.second_week!.reached).toBe(1);
    expect(mark.learned_d30!.reached).toBe(0);
  });

  it('counts the day’s learners from lessons and practice, not games or children', async () => {
    const { days } = await dashboards.learning(C, after(C, 2));
    expect(days.map((d) => [d.day, d.learners])).toEqual([
      [C, 1],
      [after(C, 1), 1],
      [after(C, 2), 1],
    ]);
  });

  it('counts the people who posted or commented once a day, without drafts', async () => {
    const { days } = await dashboards.learning(C, after(C, 1));
    expect(days.map((d) => [d.day, d.posters])).toEqual([
      [C, 2],
      [after(C, 1), 0],
    ]);
  });

  it('leaves reminder and freeze totals alone for days long past', async () => {
    const { days } = await dashboards.learning(C, C);
    expect(days[0]?.reminders_sent).toBeUndefined();
    expect(days[0]?.freezes_used).toBeUndefined();
    expect(days[0]?.repairs).toBe(0);
  });
});
