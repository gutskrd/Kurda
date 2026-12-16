/** Notification preferences and delivery-time gating against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { NotificationPrefsService } from './prefs-service.js';
import { DeviceTokenService } from '../push/tokens-service.js';
import { PushService } from '../push/service.js';
import { StubPushProvider } from '../push/provider.js';
import { bornYearsAgo } from '../test/age.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('notification preferences (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let prefs: NotificationPrefsService;
  const suffix = Date.now().toString(36);
  let userId = '';

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    prefs = new NotificationPrefsService(pool);
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `notif_${suffix}@it.kurda.app`,
        username: `notif_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: '10.95.0.1',
    });
    userId = res.json().user.id;
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
    await pool.end();
    await app.close();
  });

  it('defaults: marketing off, everything else on, no quiet hours', async () => {
    const p = await prefs.get(userId);
    expect(p.marketing).toBe(false);
    expect(p.streak).toBe(true);
    expect(p.quietStartMin).toBeNull();
  });

  it('update persists toggles + quiet hours', async () => {
    await prefs.update(userId, { games: false, quietStartMin: 22 * 60, quietEndMin: 7 * 60 });
    const p = await prefs.get(userId);
    expect(p.games).toBe(false);
    expect(p.streak).toBe(true); // untouched
    // league and badge news: an adult's default, kept as "not chosen"
    expect(p.progress).toBe(true);
    const stored = await pool.query<{ progress: boolean | null }>(`SELECT progress FROM notification_prefs WHERE user_id = $1`, [userId]);
    expect(stored.rows[0]!.progress).toBeNull();
    expect((await prefs.update(userId, { progress: false })).progress).toBe(false);
    expect(p.quietStartMin).toBe(22 * 60);
  });

  it('saving another setting does not freeze a minor’s streak default', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `notif_teen_${suffix}@it.kurda.app`,
        username: `notif_teen_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        ...bornYearsAgo(16),
      },
      remoteAddress: '10.95.0.2',
    });
    const teen = res.json().user.id as string;

    expect((await prefs.update(teen, { friends: false })).streak).toBe(false);
    expect(await prefs.get(teen)).toMatchObject({ streak: false, friends: false });
    // stored as "not chosen", not as a choice of off
    const row = await pool.query(`SELECT streak FROM notification_prefs WHERE user_id = $1`, [teen]);
    expect(row.rows[0].streak).toBeNull();

    // at 18 the default is an adult's, with the other choice still standing
    const adult = bornYearsAgo(18);
    await pool.query(`UPDATE users SET birth_year = $2, birth_month = $3 WHERE id = $1`, [
      teen,
      adult.birthYear,
      adult.birthMonth,
    ]);
    expect(await prefs.get(teen)).toMatchObject({ streak: true, friends: false });

    // a choice, either way, is kept as made
    await prefs.update(teen, { streak: false });
    await prefs.update(teen, { games: false });
    expect((await prefs.get(teen)).streak).toBe(false);
  });

  it('allows() gates on category and quiet hours (user tz = UTC)', async () => {
    // quiet window 22:00–07:00 UTC
    expect(await prefs.allows(userId, 'streak', new Date('2026-03-21T03:00:00Z'))).toBe(false); // quiet
    expect(await prefs.allows(userId, 'streak', new Date('2026-03-21T12:00:00Z'))).toBe(true);
    expect(await prefs.allows(userId, 'games', new Date('2026-03-21T12:00:00Z'))).toBe(false); // disabled
  });

  it('PushService suppresses a disabled category at delivery time', async () => {
    const tokens = new DeviceTokenService(pool);
    await tokens.register(userId, 'android', `notif-tok-${suffix}`);
    const push = new PushService(tokens, new StubPushProvider(), prefs);
    const report = await push.deliver(userId, { category: 'games', title: 't', body: 'b' });
    expect(report.suppressed).toBe(true);
    expect(report.sent).toBe(0);
  });

  describe('for anyone not known to be an adult', () => {
    let seq = 0;
    /** Someone `years` and a half old, or of unknown age for null, living in `timeZone`. */
    const person = async (years: number | null, timeZone = 'UTC'): Promise<string> => {
      const n = seq++;
      const birth = years === null ? { birthYear: null, birthMonth: null } : bornYearsAgo(years);
      const r = await pool.query<{ id: string }>(
        `INSERT INTO users (email, username, birth_year, birth_month, timezone, email_verified_at) VALUES ($1, $2, $3, $4, $5, now()) RETURNING id`,
        [`notif_n${n}_${suffix}@it.kurda.app`, `notif_n${n}_${suffix}`.slice(0, 30), birth.birthYear, birth.birthMonth, timeZone],
      );
      return r.rows[0]!.id;
    };
    const at = (iso: string) => new Date(iso);

    it('keeps every push from a teen below 16 from 21:00 to 07:00 where they live', async () => {
      const teen = await person(14, 'Asia/Baghdad');
      expect(await prefs.allows(teen, 'letters', at('2026-03-21T17:59:00Z'))).toBe(true); // 20:59 in Baghdad
      for (const iso of ['2026-03-21T18:00:00Z', '2026-03-21T23:00:00Z', '2026-03-22T03:59:00Z']) {
        expect(await prefs.allows(teen, 'friends', at(iso)), iso).toBe(false);
      }
      expect(await prefs.allows(teen, 'friends', at('2026-03-22T04:00:00Z'))).toBe(true); // 07:00
      expect(await prefs.quietUntil(teen, 'letters', at('2026-03-21T20:15:30Z'))).toEqual(at('2026-03-22T04:00:00Z'));
      expect((await prefs.get(teen)).night).toEqual({ startMin: 21 * 60, endMin: 7 * 60 });
    });

    it('starts the night at 22:00 at 16 and 17, and keeps none for an adult', async () => {
      const older = await person(17, 'Asia/Baghdad');
      expect(await prefs.allows(older, 'games', at('2026-03-21T18:30:00Z'))).toBe(true); // 21:30
      expect(await prefs.allows(older, 'games', at('2026-03-21T19:00:00Z'))).toBe(false); // 22:00
      expect((await prefs.get(older)).night).toEqual({ startMin: 22 * 60, endMin: 7 * 60 });
      const grown = await person(30, 'Asia/Baghdad');
      expect(await prefs.allows(grown, 'games', at('2026-03-21T23:00:00Z'))).toBe(true);
      expect(await prefs.quietUntil(grown, 'letters', at('2026-03-21T23:00:00Z'))).toBeNull();
      expect((await prefs.get(grown)).night).toBeNull();
    });

    it('treats an account of unknown age as below 16', async () => {
      const unknown = await person(null);
      expect(await prefs.allows(unknown, 'messages', at('2026-03-21T21:30:00Z'))).toBe(false);
      expect((await prefs.get(unknown)).night).toEqual({ startMin: 21 * 60, endMin: 7 * 60 });
    });

    it('holds a letter past the night the clocks go back, looking again when it is early', async () => {
      const teen = await person(14, 'Europe/Berlin');
      // 23:30 summer time; the night ends at 07:00 winter time, 06:00 UTC
      const first = await prefs.quietUntil(teen, 'letters', at('2026-10-24T21:30:00Z'));
      expect(first).toEqual(at('2026-10-25T05:00:00Z'));
      expect(await prefs.allows(teen, 'letters', first!)).toBe(false);
      expect(await prefs.quietUntil(teen, 'letters', first!)).toEqual(at('2026-10-25T06:00:00Z'));
      expect(await prefs.allows(teen, 'letters', at('2026-10-25T06:00:00Z'))).toBe(true);
    });

    it('refuses offers to anyone not known to be an adult, and reads an old yes as no', async () => {
      const teen = await person(16);
      await expect(prefs.update(teen, { marketing: true })).rejects.toMatchObject({ code: 'MARKETING_ADULTS_ONLY', statusCode: 403 });
      await pool.query(`INSERT INTO notification_prefs (user_id, marketing) VALUES ($1, true)`, [teen]);
      expect((await prefs.get(teen)).marketing).toBe(false);
      expect(await prefs.allows(teen, 'marketing', at('2026-03-21T12:00:00Z'))).toBe(false);
      // saving anything else stores the old yes as no
      expect((await prefs.update(teen, { games: false })).marketing).toBe(false);
      expect((await pool.query(`SELECT marketing FROM notification_prefs WHERE user_id = $1`, [teen])).rows[0].marketing).toBe(false);
      expect((await prefs.update(await person(null), { marketing: false })).marketing).toBe(false);
      // an adult may still say yes
      const grown = await person(30);
      expect((await prefs.update(grown, { marketing: true })).marketing).toBe(true);
      expect(await prefs.allows(grown, 'marketing', at('2026-03-21T12:00:00Z'))).toBe(true);
    });
  });
});
