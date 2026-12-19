/** Bot detection against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { BotDetectionService } from './service.js';
import { removeCourses } from '../test/courses.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('bot detection service (integration)', () => {
  let pool: pg.Pool;
  let svc: BotDetectionService;
  const suffix = Math.random().toString(36).slice(2, 8);
  const userIds: string[] = [];
  const fixture = { course: '', unit: '', lesson: '', exercises: [] as string[] };

  async function makeUser(): Promise<string> {
    const n = userIds.length;
    const res = await pool.query<{ id: string }>(
      `INSERT INTO users (email, username) VALUES ($1, $2) RETURNING id`,
      [`bot_${n}_${suffix}@it.kurda.app`, `bot_${n}_${suffix}`],
    );
    userIds.push(res.rows[0]!.id);
    return res.rows[0]!.id;
  }

  /** Offsets in milliseconds from a start an hour ago, one per answer, each `gapMs` after the one before. */
  const paced = (answers: number, gapMs: number): number[] => Array.from({ length: answers }, (_, i) => i * gapMs);

  /** One review session whose answers reached the server at the given offsets; `daysAgo` moves the session back. */
  async function reviews(userId: string, offsets: number[], daysAgo = 0): Promise<void> {
    const s = await pool.query<{ id: string }>(
      `INSERT INTO practice_sessions (user_id, item_ids, total_count, created_at)
       VALUES ($1, '{}', $2, now() - ($3 || ' days')::interval) RETURNING id`,
      [userId, offsets.length, String(daysAgo)],
    );
    await pool.query(
      `INSERT INTO practice_answers (session_id, exercise_id, verdict, accepted, answered_at)
       SELECT $1, gen_random_uuid(), 'correct', true, now() - ($3 || ' days')::interval - interval '1 hour' + (g.ms || ' milliseconds')::interval
         FROM unnest($2::int[]) AS g(ms)`,
      [s.rows[0]!.id, offsets, String(daysAgo)],
    );
  }

  /** One lesson session over the fixture lesson's exercises, answered at the given offsets, sent online or offline. */
  async function lesson(userId: string, offsets: number[], sent: 'online' | 'offline'): Promise<void> {
    const s = await pool.query<{ id: string }>(
      `INSERT INTO lesson_sessions (user_id, lesson_id, total_count, correct_count, expires_at)
       VALUES ($1, $2, $3, $3, now() + interval '1 hour') RETURNING id`,
      [userId, fixture.lesson, offsets.length],
    );
    const id = s.rows[0]!.id;
    await pool.query(
      `INSERT INTO session_answers (session_id, exercise_id, verdict, accepted, answered_at)
       SELECT $1, e.id, 'correct', true, now() - interval '1 hour' + (g.ms || ' milliseconds')::interval
         FROM unnest($2::uuid[], $3::int[]) AS g(exercise_id, ms) JOIN exercises e ON e.id = g.exercise_id`,
      [id, fixture.exercises.slice(0, offsets.length), offsets],
    );
    if (sent === 'offline') {
      const d = await pool.query<{ id: string }>(
        `INSERT INTO offline_downloads (user_id, unit_id, lesson_ids, lesson_lang) VALUES ($1, $2, ARRAY[$3::uuid], 'en') RETURNING id`,
        [userId, fixture.unit, fixture.lesson],
      );
      await pool.query(
        `INSERT INTO offline_attempts (user_id, id, download_id, lesson_id, session_id, started_at, finished_at)
         VALUES ($1, gen_random_uuid(), $2, $3, $4, now() - interval '2 hours', now() - interval '1 hour')`,
        [userId, d.rows[0]!.id, fixture.lesson, id],
      );
    }
  }

  /** What the last scoring read for an account. */
  async function raw(userId: string): Promise<{ questionsAnswered: number; impossibleCount: number; fastCount: number }> {
    const res = await pool.query<{ raw: { questionsAnswered: number; impossibleCount: number; fastCount: number } }>(
      `SELECT signals->'raw' AS raw FROM bot_scores WHERE user_id = $1`,
      [userId],
    );
    return res.rows[0]!.raw;
  }

  async function setActiveHours(userId: string, hours: number): Promise<void> {
    for (let h = 0; h < hours; h++) {
      await pool.query(
        `INSERT INTO xp_ledger (user_id, source, amount, ref_id, created_at)
         VALUES ($1, 'test', 1, $2, now() - ($3 || ' hours')::interval)`,
        [userId, `act:${userId}:${h}`, String(h)],
      );
    }
  }

  async function shareDevice(userId: string, others: number): Promise<void> {
    const device = `botdev-${userId}`;
    const ins = async (uid: string) =>
      pool.query(
        `INSERT INTO risk_decisions (event, user_id, device_hash, score, band, action)
         VALUES ('signup', $1, $2, 0, 'low', 'proceed')`,
        [uid, device],
      );
    await ins(userId);
    for (let i = 0; i < others; i++) await ins(await makeUser());
  }

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    svc = new BotDetectionService(pool);
    // a lesson of thirty exercises, for answers sent from a lesson
    const one = async (sql: string, params: unknown[]) => (await pool.query<{ id: string }>(sql, params)).rows[0]!.id;
    fixture.course = await one(`INSERT INTO courses (slug, dialect, title_ku, title_en) VALUES ($1, 'kurmanji', 'K', 'K') RETURNING id`, [`bot-${suffix}`]);
    fixture.unit = await one(`INSERT INTO units (course_id, position, title_ku, title_en) VALUES ($1, 1, 'U', 'U') RETURNING id`, [fixture.course]);
    const skill = await one(`INSERT INTO skills (unit_id, position, title_ku, title_en) VALUES ($1, 1, 'S', 'S') RETURNING id`, [fixture.unit]);
    fixture.lesson = await one(`INSERT INTO lessons (skill_id, position, title_ku, title_en, status) VALUES ($1, 1, 'L', 'L', 'draft') RETURNING id`, [skill]);
    const exercises = await pool.query<{ id: string }>(
      `INSERT INTO exercises (lesson_id, position, type, payload)
       SELECT $1, g, 'translate', '{"prompt":"a","accepted":["a"]}' FROM generate_series(1, 30) AS g ORDER BY g RETURNING id`,
      [fixture.lesson],
    );
    fixture.exercises = exercises.rows.map((r) => r.id);
    await pool.query(`UPDATE lessons SET status = 'published', published_at = now() WHERE id = $1`, [fixture.lesson]);
  });
  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      if (userIds.length) await client.query(`DELETE FROM users WHERE id = ANY($1)`, [userIds]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await removeCourses(pool, fixture.course ? [fixture.course] : []);
    await pool.end();
  });

  it('scores an ordinary account clear (no challenge)', async () => {
    const u = await makeUser();
    await reviews(u, paced(100, 4_000));
    await setActiveHours(u, 6);
    const res = await svc.scoreUser(u);
    expect(res.tier).toBe('clear');
    expect(await svc.requiresChallenge(u)).toBe(false);
  });

  it('flags a scripted 24/7 farm and queues it for review', async () => {
    const u = await makeUser();
    await reviews(u, paced(100, 100));
    await setActiveHours(u, 23);
    await shareDevice(u, 9); // 10 accounts on the device
    const res = await svc.scoreUser(u);
    expect(res.tier).toBe('flagged');
    expect(res.challenge).toBe(true);
    expect(await svc.requiresChallenge(u)).toBe(true);

    const flagged = await svc.flaggedForReview();
    expect(flagged.some((f) => f.userId === u)).toBe(true);
  });

  it('confirm-and-reverse zeroes ill-gotten XP through the ledger', async () => {
    const u = await makeUser();
    await reviews(u, paced(100, 100));
    await setActiveHours(u, 23);
    await svc.scoreUser(u);
    await pool.query(`UPDATE users SET xp = 500 WHERE id = $1`, [u]);

    const mod = await makeUser();
    const reversed = await svc.confirmAndReverse(u, mod);
    expect(reversed).toBe(500);

    const after = await pool.query<{ xp: number }>(`SELECT xp FROM users WHERE id = $1`, [u]);
    expect(after.rows[0]!.xp).toBe(0);
    const led = await pool.query<{ amount: number }>(
      `SELECT amount FROM xp_ledger WHERE user_id = $1 AND source = 'bot_reversal'`,
      [u],
    );
    expect(led.rows[0]!.amount).toBe(-500);

    // re-scoring keeps a confirmed bot confirmed
    await svc.scoreUser(u);
    const st = await pool.query<{ status: string }>(`SELECT status FROM bot_scores WHERE user_id = $1`, [u]);
    expect(st.rows[0]!.status).toBe('confirmed');
  });

  it('clears a false positive', async () => {
    const u = await makeUser();
    await reviews(u, paced(100, 100));
    await setActiveHours(u, 23);
    await svc.scoreUser(u);
    expect(await svc.requiresChallenge(u)).toBe(true);

    const mod = await makeUser();
    expect(await svc.clear(u, mod)).toBe(true);
    expect(await svc.requiresChallenge(u)).toBe(false);
  });

  it('times each answer against the one before it in the same session', async () => {
    const u = await makeUser();
    // 20 answers 100 ms apart, 10 at 500 ms, 10 at 3 s: the first of each session has nothing before it, and every
    // answer under the human floor counts as fast, the impossible ones too
    await reviews(u, paced(20, 100));
    await reviews(u, paced(10, 500));
    await reviews(u, paced(10, 3_000));
    await svc.scoreUser(u);
    expect(await raw(u)).toMatchObject({ questionsAnswered: 40, impossibleCount: 19, fastCount: 28 });
  });

  it('reads lessons too, but not a lesson done offline, whose answers all arrive in one sending', async () => {
    const online = await makeUser();
    await lesson(online, paced(30, 0), 'online');
    await svc.scoreUser(online);
    expect(await raw(online)).toMatchObject({ questionsAnswered: 30, impossibleCount: 29 });

    const offline = await makeUser();
    await lesson(offline, paced(30, 0), 'offline');
    await svc.scoreUser(offline);
    expect(await raw(offline)).toMatchObject({ questionsAnswered: 0, impossibleCount: 0 });
  });

  it('the daily run scores every account with enough answers in the last week, and only those', async () => {
    const busy = await makeUser();
    await reviews(busy, paced(25, 4_000));
    const quiet = await makeUser();
    await reviews(quiet, paced(5, 4_000));
    const away = await makeUser();
    await reviews(away, paced(25, 4_000), 8);

    expect(await svc.scoreActive()).toBeGreaterThanOrEqual(1);
    const scored = await pool.query<{ user_id: string }>(`SELECT user_id FROM bot_scores WHERE user_id = ANY($1)`, [[busy, quiet, away]]);
    expect(scored.rows.map((r) => r.user_id)).toEqual([busy]);
  });
});
