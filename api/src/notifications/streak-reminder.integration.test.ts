/** Personalized learning reminders against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { REMINDER_LOG_KEPT_DAYS, StreakReminderService, pruneReminderLog, tallyReminderTemplates, type ReminderEnqueuer } from './streak-reminder-service.js';
import { REMINDER_COPY } from './reminder-copy.js';
import type { Notification } from '../push/service.js';
import { bornYearsAgo } from '../test/age.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('streak reminders (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const sent: { userId: string; notification: Notification }[] = [];
  /** how many times a run queued, which is once however many it reminds */
  let calls = 0;
  const enqueuer: ReminderEnqueuer = {
    enqueue: async (reminders) => {
      calls += 1;
      sent.push(...reminders);
    },
  };
  let service: StreakReminderService;
  let atRisk = '';
  let practiced = '';
  let minor = '';
  let minorOptedIn = '';

  async function register(name: string, ip: string, ageYears?: number): Promise<string> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `${name}_${suffix}@it.kurda.app`,
        username: `${name}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        ...bornYearsAgo(ageYears ?? 30),
      },
      remoteAddress: ip,
    });
    return res.json().user.id;
  }

  // A phone signed in to the account, without which nobody is reminded.
  async function withPhone(userId: string): Promise<void> {
    await pool.query(
      `INSERT INTO device_tokens (user_id, platform, token, family_id)
       SELECT $1, 'ios', $2, family_id FROM refresh_tokens WHERE user_id = $1 AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 1`,
      [userId, `reminder-phone-${userId}`],
    );
  }

  // Seed a user in UTC with a live streak, XP history at 08:00 UTC and a phone.
  async function seed(userId: string, streak: number, lastActiveOn: string): Promise<void> {
    await withPhone(userId);
    await pool.query(`UPDATE users SET timezone = 'UTC' WHERE id = $1`, [userId]);
    await pool.query(
      `INSERT INTO user_streaks (user_id, current_streak, last_active_on)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id) DO UPDATE SET current_streak = EXCLUDED.current_streak, last_active_on = EXCLUDED.last_active_on`,
      [userId, streak, lastActiveOn],
    );
    await pool.query(
      `INSERT INTO xp_ledger (user_id, source, amount, created_at)
       VALUES ($1, 'lesson', 10, '2026-06-10T08:00:00Z'), ($1, 'lesson', 10, '2026-06-11T08:00:00Z')`,
      [userId],
    );
  }

  // A later day's run needs the learners active the day before, or their streaks have ended.
  async function practisedOn(day: string, ...userIds: string[]): Promise<void> {
    await pool.query(`UPDATE user_streaks SET last_active_on = $1 WHERE user_id = ANY($2::uuid[])`, [day, userIds]);
  }

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    // the first wording not heard lately, every time, so a test can tell which one went
    service = new StreakReminderService(pool, enqueuer, () => 0);
    atRisk = await register('streakA', '10.96.0.1');
    practiced = await register('streakB', '10.96.0.2');
    await seed(atRisk, 5, '2026-06-14'); // streak alive, not practiced on the 15th
    await seed(practiced, 5, '2026-06-15'); // already practiced on the 15th
    minor = await register('streakM', '10.96.0.3', 15);
    minorOptedIn = await register('streakN', '10.96.0.4', 16);
    await seed(minor, 5, '2026-06-14');
    await seed(minorOptedIn, 5, '2026-06-14');
    // a minor who chose to have them
    await pool.query(`INSERT INTO notification_prefs (user_id, streak) VALUES ($1, true)`, [minorOptedIn]);
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  it('sends the primary reminder at the historical hour, once (idempotent)', async () => {
    const now = new Date('2026-06-15T08:30:00Z'); // local hour 8 = historical hour
    const first = await service.runHourly(now);
    const mine = sent.filter((s) => s.userId === atRisk);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.notification.category).toBe('streak');
    expect(first).toBeGreaterThanOrEqual(1);

    // running again in the same hour/day does not re-send (send-log gate)
    sent.length = 0;
    await service.runHourly(now);
    expect(sent.filter((s) => s.userId === atRisk)).toHaveLength(0);
  });

  it('writes the reminder in the language the account chose', async () => {
    await pool.query(`UPDATE users SET locale = 'de' WHERE id = $1`, [minorOptedIn]);
    sent.length = 0;
    // a day of its own, so nothing has been sent yet
    await practisedOn('2026-06-15', atRisk, minorOptedIn);
    const before = calls;
    await service.runHourly(new Date('2026-06-16T08:30:00Z'));
    // both of the run's reminders queued together, not one round trip each
    expect(calls - before).toBe(1);
    // a minor hears a gentle line with no streak in it, an adult hears their streak's length
    const german = sent.find((s) => s.userId === minorOptedIn);
    expect(Object.values(REMINDER_COPY.de.gentle).map((m) => m.title)).toContain(german?.notification.title);
    expect(german?.notification.body).not.toContain('5');
    const english = sent.find((s) => s.userId === atRisk);
    expect(Object.values(REMINDER_COPY.en.streak).map((line) => line(5).title)).toContain(english?.notification.title);
    await pool.query(`UPDATE users SET locale = 'en' WHERE id = $1`, [minorOptedIn]);
  });

  it('never notifies a user who already practiced today', async () => {
    sent.length = 0;
    await service.runHourly(new Date('2026-06-15T08:30:00Z'));
    expect(sent.some((s) => s.userId === practiced)).toBe(false);
  });

  it('sends a minor no streak reminders unless they turned them on', async () => {
    sent.length = 0;
    // a day of its own: the first test already sent the 15th's reminders
    await practisedOn('2026-06-16', minor, minorOptedIn);
    await service.runHourly(new Date('2026-06-17T08:30:00Z'));
    expect(sent.some((s) => s.userId === minor)).toBe(false);
    expect(sent.some((s) => s.userId === minorOptedIn)).toBe(true);
  });

  it('never queues a reminder for anyone who turned them off', async () => {
    await pool.query(
      `INSERT INTO notification_prefs (user_id, streak) VALUES ($1, false)
       ON CONFLICT (user_id) DO UPDATE SET streak = false`,
      [atRisk],
    );
    sent.length = 0;
    await practisedOn('2026-06-17', atRisk);
    await service.runHourly(new Date('2026-06-18T08:30:00Z'));
    expect(sent.some((s) => s.userId === atRisk)).toBe(false);
    await pool.query(`DELETE FROM notification_prefs WHERE user_id = $1`, [atRisk]);
  });

  it('sends nothing to an account waiting to be deleted, and sends again once the deletion is called off', async () => {
    await pool.query(`UPDATE users SET deletion_requested_at = now() WHERE id = $1`, [atRisk]);
    sent.length = 0;
    await practisedOn('2026-06-18', atRisk);
    await service.runHourly(new Date('2026-06-19T08:30:00Z'));
    expect(sent.some((s) => s.userId === atRisk)).toBe(false);
    // signed in again: the deletion is off, and the reminders with it
    await pool.query(`UPDATE users SET deletion_requested_at = NULL WHERE id = $1`, [atRisk]);
    await practisedOn('2026-06-19', atRisk);
    await service.runHourly(new Date('2026-06-20T08:30:00Z'));
    expect(sent.some((s) => s.userId === atRisk)).toBe(true);
  });

  /* One statement reads every learner's day, so a zone Postgres does not know must not fail the whole run. */
  it('reads a zone the database does not know as UTC, and still reminds everyone else', async () => {
    const odd = await register('streakZ', '10.96.0.5');
    await seed(odd, 5, '2026-06-20');
    await pool.query(`UPDATE users SET timezone = 'BET' WHERE id = $1`, [odd]);
    sent.length = 0;
    await practisedOn('2026-06-20', atRisk);
    await service.runHourly(new Date('2026-06-21T08:30:00Z'));
    expect(sent.some((s) => s.userId === odd)).toBe(true);
    expect(sent.some((s) => s.userId === atRisk)).toBe(true);
  });

  it('speaks of a streak only while it lives, a freeze holding it included', async () => {
    const lapsed = await register('streakL', '10.96.0.7');
    const frozen = await register('streakF', '10.96.0.8');
    await seed(lapsed, 10, '2026-06-10'); // four days missed, no freeze: the run ended, though nobody has looked since
    await seed(frozen, 10, '2026-06-13'); // one day missed, covered by the freeze it holds
    await pool.query(`UPDATE user_streaks SET freezes = 1 WHERE user_id = $1`, [frozen]);
    sent.length = 0;
    await service.runHourly(new Date('2026-06-15T08:30:00Z'));
    const gentle = sent.filter((s) => s.userId === lapsed);
    expect(gentle).toHaveLength(1);
    expect(Object.values(REMINDER_COPY.en.gentle).map((m) => m.body)).toContain(gentle[0]!.notification.body);
    const held = sent.filter((s) => s.userId === frozen);
    expect(held).toHaveLength(1);
    expect(held[0]!.notification.title).toContain('10 days');
  });

  it('reminds nobody on their rest day or during a break, and counts those days as kept', async () => {
    const resting = await register('streakR', '10.96.0.20');
    const away = await register('streakP', '10.96.0.21');
    const back = await register('streakQ', '10.96.0.22');
    await seed(resting, 10, '2026-06-14');
    await seed(away, 10, '2026-06-12');
    await seed(back, 10, '2026-06-11');
    // the 15th is a Monday, their rest day
    await pool.query(`INSERT INTO streak_holds (user_id, kind, weekday, starts_on) VALUES ($1, 'rest', 1, '2026-06-01')`, [resting]);
    // under way on the 15th
    await pool.query(`INSERT INTO streak_holds (user_id, kind, starts_on, ends_on) VALUES ($1, 'break', '2026-06-13', '2026-06-16')`, [away]);
    // over the day before: the three days away were all held, no freeze needed
    await pool.query(`INSERT INTO streak_holds (user_id, kind, starts_on, ends_on) VALUES ($1, 'break', '2026-06-12', '2026-06-14')`, [back]);
    sent.length = 0;
    await service.runHourly(new Date('2026-06-15T08:30:00Z'));
    expect(sent.some((s) => s.userId === resting)).toBe(false);
    expect(sent.some((s) => s.userId === away)).toBe(false);
    const mine = sent.filter((s) => s.userId === back);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.notification.title).toContain('10 days');
  });

  it('welcomes a new account that has not begun on its first days, never on the day it joined', async () => {
    const fresh = await register('streakW', '10.96.0.9');
    await withPhone(fresh);
    await pool.query(`UPDATE users SET timezone = 'UTC', created_at = '2026-07-01T10:00:00Z' WHERE id = $1`, [fresh]);
    sent.length = 0;
    // no history, so 19:00; the day it joined first
    await service.runHourly(new Date('2026-07-01T19:30:00Z'));
    expect(sent.some((s) => s.userId === fresh)).toBe(false);
    for (const day of ['02', '03', '04']) await service.runHourly(new Date(`2026-07-${day}T19:30:00Z`));
    const welcomes = sent.filter((s) => s.userId === fresh);
    const titles = welcomes.map((s) => s.notification.title);
    expect(new Set(titles).size).toBe(3);
    expect(Object.values(REMINDER_COPY.en.welcome).map((m) => m.title)).toEqual(expect.arrayContaining(titles));
    // and then it is let be
    await service.runHourly(new Date('2026-07-05T19:30:00Z'));
    expect(sent.filter((s) => s.userId === fresh)).toHaveLength(3);
  });

  it('welcomes a new learner at the time of day they planned with their road', async () => {
    const planned = await register('streakWhen', '10.96.0.19');
    await withPhone(planned);
    await pool.query(
      `UPDATE users SET timezone = 'UTC', created_at = '2026-07-01T10:00:00Z', road_name = 'Rojda', road_for = 'self', road_level = 'new',
              road_sealed_at = '2026-07-01T10:00:00Z', road_when = 'breakfast'
        WHERE id = $1`,
      [planned],
    );
    sent.length = 0;
    await service.runHourly(new Date('2026-07-02T19:30:00Z'));
    expect(sent.some((s) => s.userId === planned)).toBe(false);
    await service.runHourly(new Date('2026-07-03T08:30:00Z'));
    expect(sent.filter((s) => s.userId === planned)).toHaveLength(1);
  });

  it('reminds nobody without a phone signed in to the account', async () => {
    const webOnly = await register('streakP', '10.96.0.10');
    await seed(webOnly, 5, '2026-07-09');
    await pool.query(`DELETE FROM device_tokens WHERE user_id = $1`, [webOnly]);
    sent.length = 0;
    await service.runHourly(new Date('2026-07-10T08:30:00Z'));
    expect(sent.some((s) => s.userId === webOnly)).toBe(false);
  });

  it('tells an adult once that reminders stop only if they were being reminded, then says their place is saved', async () => {
    const reminded = await register('streakS', '10.96.0.11');
    const quiet = await register('streakQ', '10.96.0.12');
    await seed(reminded, 4, '2026-08-01');
    await seed(quiet, 4, '2026-08-01');
    // the week after the lapse: one gentle line a day, which the quiet one never got
    await pool.query(
      `INSERT INTO streak_reminders_sent (user_id, sent_on, kind, template) VALUES ($1, '2026-08-07', 'lapsed', 'gentle.hello')`,
      [reminded],
    );
    sent.length = 0;
    await service.runHourly(new Date('2026-08-09T08:30:00Z'));
    expect(sent.filter((s) => s.userId === reminded).map((s) => s.notification.title)).toEqual([REMINDER_COPY.en.stop.quiet.title]);
    expect(sent.some((s) => s.userId === quiet)).toBe(false);
    await service.runHourly(new Date('2026-08-15T08:30:00Z'));
    expect(sent.filter((s) => s.userId === reminded).map((s) => s.notification.title)).toEqual([
      REMINDER_COPY.en.stop.quiet.title,
      REMINDER_COPY.en.saved.garden.title,
    ]);
  });

  it('records each send’s words and does not repeat them within the week', async () => {
    const daily = await register('streakR', '10.96.0.13');
    await seed(daily, 3, '2026-09-01');
    for (const day of ['02', '03', '04']) {
      await practisedOn(`2026-09-${String(Number(day) - 1).padStart(2, '0')}`, daily);
      await service.runHourly(new Date(`2026-09-${day}T08:30:00Z`));
    }
    const log = await pool.query<{ template: string }>(`SELECT template FROM streak_reminders_sent WHERE user_id = $1 ORDER BY sent_on`, [daily]);
    expect(log.rows.map((r) => r.template)).toEqual(['streak.count', 'streak.rooster', 'streak.tea']);
  });

  it('adds each send to its words’ record once, with whether learning followed within two hours', async () => {
    const tallied = await register('streakT', '10.96.0.14');
    const wording = `test.${suffix}`;
    await pool.query(
      `INSERT INTO streak_reminders_sent (user_id, sent_on, kind, template, sent_at) VALUES
         ($1, (now() AT TIME ZONE 'UTC')::date - 2, 'primary', $2, now() - interval '50 hours'),
         ($1, (now() AT TIME ZONE 'UTC')::date - 1, 'primary', $2, now() - interval '26 hours'),
         ($1, (now() AT TIME ZONE 'UTC')::date, 'primary', $2, now() - interval '1 hour')`,
      [tallied, wording],
    );
    // a lesson an hour after the first; the second is left unanswered, and the third's two hours are not over
    await pool.query(`INSERT INTO xp_ledger (user_id, source, amount, created_at) VALUES ($1, 'lesson', 10, now() - interval '49 hours')`, [tallied]);
    await tallyReminderTemplates(pool);
    await tallyReminderTemplates(pool);
    const record = await pool.query(`SELECT sent, followed FROM reminder_templates WHERE template = $1`, [wording]);
    expect(record.rows[0]).toEqual({ sent: 2, followed: 1 });
    await pool.query(`DELETE FROM reminder_templates WHERE template = $1`, [wording]);
  });

  /** A service whose statements a test can read, each with its values. */
  function watched(): { service: StreakReminderService; statements: Array<{ text: string; values: unknown[] }> } {
    const statements: Array<{ text: string; values: unknown[] }> = [];
    const counting = {
      query: (text: string, values: unknown[] = []) => {
        statements.push({ text, values });
        return pool.query(text, values);
      },
    } as unknown as pg.Pool;
    return { service: new StreakReminderService(counting, enqueuer), statements };
  }
  /** How many statements read someone’s XP history to find their usual hour. */
  const historyReads = (statements: Array<{ text: string; values: unknown[] }>, userId: string): number =>
    statements.filter((s) => s.text.includes('xp_ledger') && (s.values[1] as string[] | undefined)?.includes(userId)).length;

  it('reads a learner’s history once a local day, however many runs, and still reminds them at their hour', async () => {
    const { service: hourly, statements } = watched();
    sent.length = 0;
    await practisedOn('2026-06-21', atRisk);
    for (const hour of ['05', '06', '07']) await hourly.runHourly(new Date(`2026-06-22T${hour}:30:00Z`));
    expect(sent.some((s) => s.userId === atRisk)).toBe(false);
    await hourly.runHourly(new Date('2026-06-22T08:30:00Z'));
    expect(sent.filter((s) => s.userId === atRisk)).toHaveLength(1);
    expect(historyReads(statements, atRisk)).toBe(1);

    // the next local day reads it again
    await practisedOn('2026-06-22', atRisk);
    await hourly.runHourly(new Date('2026-06-23T05:30:00Z'));
    expect(historyReads(statements, atRisk)).toBe(2);
  });

  it('reads the usual hour again in a new zone the same day, and reminds by the new clock', async () => {
    const { service: hourly, statements } = watched();
    sent.length = 0;
    await practisedOn('2026-06-23', atRisk);
    await hourly.runHourly(new Date('2026-06-24T05:30:00Z'));
    // the practice at 08:00 UTC was at 09:00 in London's summer
    await pool.query(`UPDATE users SET timezone = 'Europe/London' WHERE id = $1`, [atRisk]);
    await hourly.runHourly(new Date('2026-06-24T07:30:00Z'));
    expect(historyReads(statements, atRisk)).toBe(2);
    expect(sent.some((s) => s.userId === atRisk)).toBe(false);
    await hourly.runHourly(new Date('2026-06-24T08:30:00Z'));
    expect(sent.filter((s) => s.userId === atRisk)).toHaveLength(1);
    expect(historyReads(statements, atRisk)).toBe(2);
    await pool.query(`UPDATE users SET timezone = 'UTC' WHERE id = $1`, [atRisk]);
  });

  it('lets send-log rows go once their day can no longer gate a send, and keeps the recent ones', async () => {
    const ago = (days: number) => `(now() AT TIME ZONE 'UTC')::date - ${days}`;
    await pool.query(
      `INSERT INTO streak_reminders_sent (user_id, sent_on, kind)
       VALUES ($1, ${ago(REMINDER_LOG_KEPT_DAYS + 1)}, 'primary'), ($1, ${ago(REMINDER_LOG_KEPT_DAYS)}, 'primary'), ($1, ${ago(0)}, 'primary')
       ON CONFLICT DO NOTHING`,
      [practiced],
    );
    expect(await pruneReminderLog(pool)).toBeGreaterThanOrEqual(1);
    const left = await pool.query<{ age: number }>(
      `SELECT (now() AT TIME ZONE 'UTC')::date - sent_on AS age FROM streak_reminders_sent WHERE user_id = $1 ORDER BY age`,
      [practiced],
    );
    expect(left.rows.map((r) => r.age)).toEqual([0, REMINDER_LOG_KEPT_DAYS]);
  });

  it('does not fire the primary reminder outside the practice hour', async () => {
    sent.length = 0;
    await service.runHourly(new Date('2026-06-15T15:30:00Z')); // local hour 15 ≠ 8
    expect(sent.some((s) => s.userId === atRisk)).toBe(false);
  });
});
