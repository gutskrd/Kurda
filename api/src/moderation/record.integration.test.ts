/** The record a decision is weighed with, against real Postgres: what counts, for how long, and never the case at hand. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import type { AdminUserModeration, CaseDetail, CaseQueueItem } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { memoryStorage } from '../test/media.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';
import { recordsByCase, safetyRecords } from './record.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('somebody’s record (integration)', () => {
  let pool: pg.Pool;
  const run = randomUUID().slice(0, 8);
  const person = async (tag: string): Promise<string> =>
    (await pool.query<{ id: string }>(`INSERT INTO users (email, username) VALUES ($1, $2) RETURNING id`, [`rec_${tag}_${run}@it.kurda.app`, `rec_${tag}_${run}`])).rows[0]!.id;
  const kase = async (about: string): Promise<string> =>
    (
      await pool.query<{ id: string }>(
        `INSERT INTO moderation_cases (source, source_ref, subject_user_id, severity, summary, source_created_at) VALUES ('report', $1, $2, 10, 'x', now()) RETURNING id`,
        [`user:${randomUUID()}`, about],
      )
    ).rows[0]!.id;
  const report = (about: string, by: string, caseId: string, status: string) =>
    pool.query(
      `INSERT INTO reports (reporter_id, reporter_hash, target_type, target_id, subject_user_id, category, priority, case_id, status)
       VALUES ($1::uuid, md5($1::uuid::text), 'user', $2::text, $2::text::uuid, 'harassment', 2, $3, $4)`,
      [by, about, caseId, status],
    );
  const sanction = (about: string, kind: string, from: string, to: string | null, over: { caseId?: string; lifted?: string; pending?: boolean } = {}) =>
    pool.query(
      `INSERT INTO sanctions (user_id, kind, policy, statement, starts_at, ends_at, case_id, revoked_at, pending_approval)
       VALUES ($1, $2, 'harassment', 's', now() + $3::interval, now() + $4::interval, $5, now() + $6::interval, $7)`,
      [about, kind, from, to, over.caseId ?? null, over.lifted ?? null, over.pending ?? false],
    );

  beforeAll(() => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });
  afterAll(async () => {
    await pool.end();
  });

  it('counts reports by people and outcome, and what was given, for as long as it really lasted', async () => {
    const [who, a, b] = [await person('who'), await person('a'), await person('b')];
    const [one, two, now] = [await kase(who), await kase(who), await kase(who)];
    await report(who, a, one, 'actioned');
    await report(who, b, one, 'actioned');
    await report(who, a, two, 'no_violation');
    await report(who, b, now, 'open');
    await sanction(who, 'warning', '-60 days', null, { caseId: one });
    await sanction(who, 'content_removal', '-60 days', null, { caseId: one });
    await sanction(who, 'suspension', '-50 days', '-43 days');
    // given for a week and lifted after two days
    await sanction(who, 'suspension', '-30 days', '-23 days', { lifted: '-28 days' });
    await sanction(who, 'chat_mute', '-1 hour', '23 hours');
    // one still waiting for a second admin has not been given
    await sanction(who, 'permanent_ban', '-1 hour', null, { pending: true });

    const [record] = await safetyRecords(pool, [{ userId: who, except: [now] }]);
    expect(record).toMatchObject({ reports: 3, reporters: 2, upheld: 2, cleared: 1, warnings: 1, removals: 1 });
    expect(record!.bans).toEqual({ times: 2, seconds: 9 * 86_400, lifted: 1, now: false, forever: false });
    expect(record!.mutes).toMatchObject({ times: 1, lifted: 0, now: true });
    expect(record!.mutes.seconds).toBeGreaterThanOrEqual(3600);
    expect(record!.mutes.seconds).toBeLessThan(3700);
    expect(record!.lastReportAt).not.toBeNull();

    // on their own page nothing is left out, neither what was given outside a case nor the case that is open
    const [whole] = await safetyRecords(pool, [{ userId: who }]);
    expect(whole).toMatchObject({ reports: 4, warnings: 1, removals: 1 });
    expect(whole!.bans.times).toBe(2);
    expect(whole!.mutes.times).toBe(1);
  });

  it('answers a whole page at once, each without its own case, and nothing for a case about nobody', async () => {
    const [who, other, by] = [await person('p1'), await person('p2'), await person('by')];
    const [first, second] = [await kase(who), await kase(who)];
    await report(who, by, first, 'actioned');
    await report(who, by, second, 'open');
    await sanction(other, 'permanent_ban', '-1 day', null);
    const nobody = randomUUID();
    const records = await recordsByCase(pool, [
      { caseId: first, userId: who },
      { caseId: nobody, userId: null },
      { caseId: second, userId: who, reportCaseId: first },
      { caseId: randomUUID(), userId: other },
    ]);
    expect(records.get(first)).toMatchObject({ reports: 1, upheld: 0 });
    // a picture its reports hid leaves out the case those reports are in as well
    expect(records.get(second)).toMatchObject({ reports: 0, upheld: 0 });
    expect(records.has(nobody)).toBe(false);
    expect([...records.values()].at(-1)!.bans).toMatchObject({ times: 1, now: true, forever: true });
  });
});

describe.skipIf(!DATABASE_URL)('what a case and somebody’s page carry (integration)', () => {
  const storage = memoryStorage();
  const kit = moderationKit(() => app, () => pool, 'rcd', 225);
  let app: FastifyInstance;
  let pool: pg.Pool;
  let moderator: Person;
  let support: Person;
  let who: Person;
  let reporter: Person;

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    app = buildApp(loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' }));
    app.decorate('storage', storage);
    await app.ready();
    [who, reporter] = [await kit.person('who'), await kit.person('rep')];
    [moderator, support] = [await kit.admin('mod', ['moderator']), await kit.admin('sup', ['support'])];
    await pool.query(`UPDATE users SET bio = 'Ez ji çayê hez dikim.' WHERE id = $1`, [who.id]);
    await pool.query(`INSERT INTO sanctions (user_id, kind, policy, statement, starts_at, ends_at) VALUES ($1, 'suspension', 'harassment', 's', now() - interval '9 days', now() - interval '6 days')`, [who.id]);
  }, 60_000);
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('puts the person, their words and their record on the case, in the queue and on their page', async () => {
    const sent = await kit.call('POST', '/reports', reporter.token, { targetType: 'user', targetId: who.id, category: 'impersonation' });
    expect(sent.statusCode).toBe(201);
    const { rows } = await pool.query<{ id: string }>(`SELECT id FROM moderation_cases WHERE subject_user_id = $1`, [who.id]);
    const bans = { times: 1, seconds: 3 * 86_400, lifted: 0, now: false, forever: false };

    const open = (await kit.call('GET', `/admin/moderation/cases/${rows[0]!.id}`, moderator.token)).json<CaseDetail>();
    expect(open.subject).toMatchObject({ id: who.id, bio: 'Ez ji çayê hez dikim.', hasPhoto: false, record: { reports: 0, bans }, priorReports: [] });

    const queue = (await kit.call('GET', `/admin/moderation/queue?q=${rows[0]!.id}`, moderator.token)).json<{ cases: CaseQueueItem[] }>();
    expect(queue.cases.find((c) => c.id === rows[0]!.id)?.record).toMatchObject({ reports: 0, bans });

    const page = (await kit.call('GET', `/admin/users/${who.id}`, moderator.token)).json<AdminUserModeration>();
    expect(page).toMatchObject({ record: { reports: 1, bans } });
  });

  it('shows their picture to who may decide, and writes each look down', async () => {
    const at = `/admin/users/${who.id}/photo`;
    expect((await kit.call('GET', at, moderator.token)).statusCode).toBe(404);
    const key = `profile-photo/rcd-${kit.suffix}.webp`;
    storage.objects.set(key, Buffer.from('their face'));
    await pool.query(`UPDATE users SET profile_photo_key = $2 WHERE id = $1`, [who.id, key]);

    const seen = await kit.call('GET', at, moderator.token);
    expect([seen.statusCode, seen.body, seen.headers['cache-control']]).toEqual([200, 'their face', expect.stringContaining('no-store')]);
    const log = await pool.query(`SELECT 1 FROM admin_audit_log WHERE admin_id = $1 AND action = 'GET /admin/users/:id/photo' AND target_id = $2`, [moderator.id, who.id]);
    expect(log.rowCount).toBe(1);

    expect((await kit.call('GET', at, support.token)).statusCode).toBe(403);
    expect((await kit.call('GET', at, reporter.token)).statusCode).toBe(404);
  });
});
