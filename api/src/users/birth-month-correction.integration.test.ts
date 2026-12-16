/**
 * A superadmin correcting someone's birth month from the console (PUT /admin/users/:id/birth-month), against real
 * Postgres: superadmin only, with a reason, both months in the audit trail, and the account then where that month
 * takes it: a minor's defaults on, supervision ended at adulthood, or closed at once under 13.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { issueAccessToken } from '../auth/tokens.js';
import { activate } from '../test/activate.js';
import { pass2fa } from '../test/admin-2fa.js';
import { bornYearsAgo } from '../test/age.js';

const DATABASE_URL = process.env.DATABASE_URL;

interface Person {
  id: string;
  token: string;
}

describe.skipIf(!DATABASE_URL)('correcting a birth month from the console (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const ids: string[] = [];
  let seq = 0;
  let ipCount = 0;
  const ip = (): string => `10.171.${Math.floor(++ipCount / 250) % 250}.${(ipCount % 250) + 1}`;
  let owner: Person;
  let moderator: Person;

  const staff = async (name: string, roles: string): Promise<Person> => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `${name}_${suffix}@it.kurda.app`, username: `${name}_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, birthYear: 1985, birthMonth: 3 },
      remoteAddress: ip(),
    });
    await activate(app, pool, res);
    const id = res.json().user.id as string;
    ids.push(id);
    await pool.query(`UPDATE users SET roles = $2 WHERE id = $1`, [id, roles]);
    const token = res.json().tokens.accessToken as string;
    await pass2fa(app, token, ip());
    return { id, token };
  };

  const person = async (years: number, kind: 'child' | null = null): Promise<Person> => {
    const n = seq++;
    const birth = bornYearsAgo(years);
    const r = await pool.query<{ id: string }>(
      `INSERT INTO users (email, username, birth_year, birth_month, email_verified_at, timezone, kind, profile_visibility, analytics_consent)
       VALUES ($1, $2, $3, $4, now(), 'UTC', COALESCE($5::text, 'person'), 'everyone', $6) RETURNING id`,
      [kind ? null : `bm${n}_${suffix}@it.kurda.app`, `bm${n}_${suffix}`, birth.birthYear, birth.birthMonth, kind, kind === null],
    );
    const id = r.rows[0]!.id;
    ids.push(id);
    return { id, token: await issueAccessToken(config, { sub: id, ver: 0 }) };
  };

  const correct = (who: Person, target: string, payload: Record<string, unknown>) =>
    app.inject({ method: 'PUT', url: `/admin/users/${target}/birth-month`, headers: { authorization: `Bearer ${who.token}` }, payload, remoteAddress: ip() });
  const me = async (who: Person) =>
    (await app.inject({ method: 'GET', url: '/me', headers: { authorization: `Bearer ${who.token}` }, remoteAddress: ip() })).json().user;
  const trail = async (target: string) =>
    (
      await pool.query<{ action: string; before: unknown; after: unknown; reason: string | null }>(
        `SELECT action, before, after, reason FROM admin_audit_log WHERE target_id = $1 ORDER BY created_at, id`,
        [target],
      )
    ).rows;
  // The console call's own entry is written by an onResponse hook after the reply has gone out, so wait for it to land.
  const trailOnceLogged = async (target: string) => {
    for (let tries = 0; tries < 40; tries++) {
      const rows = await trail(target);
      if (rows.some((r) => r.action.startsWith('PUT '))) return rows;
      await new Promise((r) => setTimeout(r, 25));
    }
    return trail(target);
  };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    owner = await staff('bmOwner', '{superadmin}');
    moderator = await staff('bmMod', '{moderator}');
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [ids]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  it('lets only a superadmin correct it, with a reason, and keeps both months in the audit trail', async () => {
    const adult = await person(30);
    const to = bornYearsAgo(32);
    expect((await correct(moderator, adult.id, { ...to, reason: 'Typed the wrong year' })).statusCode).toBe(403);
    const blank = await correct(owner, adult.id, { ...to, reason: '  ' });
    expect([blank.statusCode, blank.json().code]).toEqual([400, 'REASON_REQUIRED']);
    const own = await correct(owner, owner.id, { ...to, reason: 'Typed the wrong year' });
    expect([own.statusCode, own.json().code]).toEqual([403, 'SELF_ADJUST']);
    const future = await correct(owner, adult.id, { birthYear: new Date().getUTCFullYear() + 1, birthMonth: 1, reason: 'Typed the wrong year' });
    expect([future.statusCode, future.json().code]).toEqual([400, 'INVALID_BIRTH_MONTH']);
    expect(await trail(adult.id)).toEqual([]);

    const res = await correct(owner, adult.id, { ...to, reason: 'Typed the wrong year' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ birthMonth: { year: to.birthYear, month: to.birthMonth }, accountClosed: false });
    expect(await me(adult)).toMatchObject({ ...to, minor: false });
    const from = bornYearsAgo(30);
    // the correction's own entry, then the console call that made it
    expect(await trailOnceLogged(adult.id)).toEqual([
      {
        action: 'user.birth_month.correct',
        before: { birthYear: from.birthYear, birthMonth: from.birthMonth },
        after: { birthYear: to.birthYear, birthMonth: to.birthMonth },
        reason: 'Typed the wrong year',
      },
      { action: 'PUT /admin/users/:id/birth-month', before: null, after: null, reason: 'Typed the wrong year' },
    ]);
  });

  it('turns on a minor’s defaults when an adult’s account turns out to be a teen’s', async () => {
    const teen = await person(30);
    expect((await correct(owner, teen.id, { ...bornYearsAgo(14), reason: 'Their school wrote to us' })).statusCode).toBe(200);
    expect(await me(teen)).toMatchObject({ minor: true, profileVisibility: 'friends', analyticsConsent: false, leaguesEnabled: false });
  });

  it('ends parental supervision when a teen’s account turns out to be an adult’s', async () => {
    const grown = await person(15);
    const parent = await person(45);
    await pool.query(`INSERT INTO parental_links (parent_id, teen_id) VALUES ($1, $2)`, [parent.id, grown.id]);
    expect((await correct(owner, grown.id, { ...bornYearsAgo(20), reason: 'Showed us their ID' })).statusCode).toBe(200);
    const link = await pool.query<{ ended_by: string | null }>(`SELECT ended_by FROM parental_links WHERE parent_id = $1 AND teen_id = $2`, [parent.id, grown.id]);
    expect(link.rows).toEqual([{ ended_by: 'age' }]);
    expect(await me(grown)).toMatchObject({ minor: false });
  });

  it('closes the account at once when the corrected age is under 13, and keeps no month of it in the trail', async () => {
    const young = await person(14);
    const res = await correct(owner, young.id, { ...bornYearsAgo(11), reason: 'A parent showed us the child is 11' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ birthMonth: null, accountClosed: true });
    const row = await pool.query(`SELECT deleted_at, birth_year, email FROM users WHERE id = $1`, [young.id]);
    expect(row.rows[0].deleted_at).not.toBeNull();
    expect(row.rows[0].birth_year).toBeNull();
    expect(row.rows[0].email).not.toContain(suffix);
    const entries = await trail(young.id);
    expect(entries.find((e) => e.action === 'user.birth_month.correct')).toEqual({
      action: 'user.birth_month.correct',
      before: { age: 'minor' },
      after: { age: 'under_13', accountClosed: true },
      reason: 'A parent showed us the child is 11',
    });
  });

  it('refuses a child’s profile, and making a parent’s account a minor’s', async () => {
    const child = await person(9, 'child');
    const kid = await correct(owner, child.id, { ...bornYearsAgo(14), reason: 'The parent asked' });
    expect([kid.statusCode, kid.json().code]).toEqual([409, 'CHILD_PROFILE']);

    const parent = await person(40);
    const teen = await person(15);
    await pool.query(`INSERT INTO parental_links (parent_id, teen_id) VALUES ($1, $2)`, [parent.id, teen.id]);
    const res = await correct(owner, parent.id, { ...bornYearsAgo(16), reason: 'Said they were 16' });
    expect([res.statusCode, res.json().code]).toEqual([409, 'STILL_A_PARENT']);
    expect(await me(parent)).toMatchObject({ minor: false });
    expect(await trail(parent.id)).toEqual([]);
  });
});
