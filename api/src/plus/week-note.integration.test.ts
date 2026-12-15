/** The one note about Hevalo+ after a first week-long streak, given by GET /me/today, against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { localDate } from '../streaks/streak-logic.js';
import { TodayService } from '../streaks/today.js';
import { makeLearner, removeLearners } from '../test/progress.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('the Hevalo+ note after a first week-long streak (integration)', () => {
  let pool: pg.Pool;
  let selling: TodayService;
  let notSelling: TodayService;
  const suffix = Date.now().toString(36);
  let seq = 0;

  const learner = (age: number | null = 30) => makeLearner(pool, `weeknote${++seq}_${suffix}`, { age });

  /** A streak of `days` kept through today. */
  async function streakOf(userId: string, days: number): Promise<void> {
    await pool.query(
      `INSERT INTO user_streaks (user_id, current_streak, longest_streak, last_active_on, days_learned, last_learned_on) VALUES ($1, $2, $2, $3::date, $2, $3::date)`,
      [userId, days, localDate(new Date(), 'UTC')],
    );
  }

  async function notes(userId: string): Promise<Array<{ category: string; title: string; data: Record<string, string> }>> {
    const r = await pool.query(`SELECT category, title, data FROM notifications WHERE user_id = $1 AND data->>'kind' = 'plus_week'`, [userId]);
    return r.rows;
  }

  beforeAll(() => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    selling = new TodayService(pool, undefined, undefined, { offerPlus: true });
    notSelling = new TodayService(pool);
  });

  afterAll(async () => {
    await removeLearners(pool, `%_${suffix}@it.kurda.app`);
    await pool.end();
  });

  it('tells an adult once, on the visit after their streak reaches a week, and never again', async () => {
    const u = await learner();
    await streakOf(u.id, 6);
    await selling.view(u.id, 1);
    expect(await notes(u.id)).toEqual([]);

    await pool.query(`UPDATE user_streaks SET current_streak = 7, longest_streak = 7 WHERE user_id = $1`, [u.id]);
    await Promise.all([selling.view(u.id, 1), selling.view(u.id, 1)]);
    const given = await notes(u.id);
    expect(given).toHaveLength(1);
    expect(given[0]).toMatchObject({ category: 'streak', title: 'Seven days in a row', data: { kind: 'plus_week' } });

    // deleted from the list, it does not come back
    await pool.query(`DELETE FROM notifications WHERE user_id = $1`, [u.id]);
    await selling.view(u.id, 1);
    expect(await notes(u.id)).toEqual([]);
  });

  it('tells nobody under 18 or of unknown age, no member, no streak already long, and nobody while Hevalo+ is not sold', async () => {
    const teen = await learner(16);
    const unknown = await learner(null);
    const member = await learner();
    const long = await learner();
    const off = await learner();
    for (const u of [teen, unknown, member, off]) await streakOf(u.id, 7);
    await streakOf(long.id, 20);
    await pool.query(`UPDATE users SET premium_until = now() + interval '30 days' WHERE id = $1`, [member.id]);

    for (const u of [teen, unknown, member, long]) await selling.view(u.id, 1);
    await notSelling.view(off.id, 1);
    for (const u of [teen, unknown, member, long, off]) expect(await notes(u.id)).toEqual([]);

    // once Hevalo+ is sold, the learner whose week came while it was not is told then
    await selling.view(off.id, 1);
    expect(await notes(off.id)).toHaveLength(1);
  });
});
