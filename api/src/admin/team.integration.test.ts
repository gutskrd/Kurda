/**
 * The owner's Team page against real Postgres: only the owner sees and changes the staff, every change needs a reason
 * and lands in the history and the security log, single permissions and voice limits take effect on the very next
 * request, and nobody can touch the owner, themselves, or an account outside the staff.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { pass2fa } from '../test/admin-2fa.js';
import { activate } from '../test/activate.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('the Team page (integration)', () => {
  const config = loadConfig({ ...process.env, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const s = Date.now().toString(36);
  const userIds: string[] = [];
  let owner = { token: '', id: '' };
  let moderator = { token: '', id: '' };
  let learner = { token: '', id: '' };

  async function register(name: string, ip: string, roles: string): Promise<{ token: string; id: string }> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `${name}_${s}@it.kurda.app`, username: `${name}_${s}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    const id = res.json().user.id as string;
    userIds.push(id);
    await pool.query(`UPDATE users SET roles = $2 WHERE id = $1`, [id, roles]);
    const token = res.json().tokens.accessToken as string;
    if (roles !== '{}') await pass2fa(app, token, '127.0.0.1');
    return { token, id };
  }

  const call = (method: 'GET' | 'PUT', url: string, token = owner.token, payload?: Record<string, unknown>) =>
    payload === undefined
      ? app.inject({ method, url, headers: { authorization: `Bearer ${token}` } })
      : app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  const change = (id: string, changes: unknown[], token = owner.token, reason = 'Covers the support queue this month') =>
    call('PUT', `/admin/team/${id}/permissions`, token, { changes, reason });
  const roles = (id: string, list: string[], token = owner.token, reason = 'Joins the recording team') => call('PUT', `/admin/team/${id}/roles`, token, { roles: list, reason });
  const session = async (token: string) => (await call('GET', '/admin/session', token)).json();
  const events = async (userId: string, kind: string): Promise<number> =>
    (await pool.query(`SELECT 1 FROM security_events WHERE user_id = $1 AND kind = $2`, [userId, kind])).rowCount ?? 0;

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    owner = await register('tmOwner', '10.96.0.1', '{superadmin}');
    moderator = await register('tmMod', '10.96.0.2', '{moderator}');
    learner = await register('tmNew', '10.96.0.3', '{}');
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
    await pool.end();
    await app.close();
  });

  it('lists the staff for the owner, the owner first, and nobody else may look', async () => {
    const res = await call('GET', '/admin/team');
    expect(res.statusCode, res.body).toBe(200);
    const mine = (res.json().members as { id: string; owner: boolean; roles: string[]; consoleAllowed: boolean }[]).filter((m) =>
      [owner.id, moderator.id, learner.id].includes(m.id),
    );
    expect(mine.map((m) => m.id)).toEqual([owner.id, moderator.id]);
    expect(mine[0]).toMatchObject({ owner: true, roles: ['superadmin'], consoleAllowed: true });
    expect(mine[1]).toMatchObject({ owner: false, roles: ['moderator'] });
    expect((await call('GET', '/admin/team', moderator.token)).statusCode).not.toBe(200);
    expect((await call('GET', `/admin/team/${moderator.id}`, moderator.token)).statusCode).not.toBe(200);
  });

  it('takes one permission away at once, says so in the history and the security log, and gives it back', async () => {
    expect((await call('GET', '/admin/moderation/summary', moderator.token)).statusCode).toBe(200);
    const res = await change(moderator.id, [{ permission: 'moderation.act', effect: 'deny' }]);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ gained: [], lost: ['moderation.act'] });
    expect(res.json().person.changes).toEqual([expect.objectContaining({ permission: 'moderation.act', effect: 'deny', live: true })]);
    expect((await call('GET', '/admin/moderation/summary', moderator.token)).statusCode).toBe(403);
    expect((await session(moderator.token)).permissions).not.toContain('moderation.act');
    const listed = (await call('GET', '/admin/team')).json().members as { id: string; changes: number; permissions: string[] }[];
    expect(listed.find((m) => m.id === moderator.id)).toMatchObject({ changes: 1, permissions: ['notes.use', 'users.view', 'users.rename', 'people.welcome', 'videos.manage', 'feedback.read'] });
    const history = await pool.query<{ action: string; reason: string }>(`SELECT action, reason FROM admin_actions WHERE target_user_id = $1`, [moderator.id]);
    expect(history.rows).toEqual([{ action: 'permissions_change', reason: 'Covers the support queue this month' }]);
    expect(await events(moderator.id, 'access.permission_changed')).toBe(1);

    const back = await change(moderator.id, [{ permission: 'moderation.act', effect: 'inherit' }]);
    expect(back.json()).toMatchObject({ gained: ['moderation.act'], lost: [] });
    expect((await call('GET', '/admin/moderation/summary', moderator.token)).statusCode).toBe(200);
  });

  it('gives recording for chosen voices only, and lets a change lapse on its own', async () => {
    const res = await change(moderator.id, [{ permission: 'audio.record', effect: 'allow', voices: ['hamo'], expiresAt: new Date(Date.now() + 86_400_000).toISOString() }]);
    expect(res.statusCode, res.body).toBe(200);
    expect((await session(moderator.token)).voiceAccess).toEqual({ 'audio.record': ['hamo'] });
    await pool.query(`UPDATE staff_permissions SET expires_at = now() - interval '1 minute' WHERE user_id = $1`, [moderator.id]);
    expect((await session(moderator.token)).permissions).not.toContain('audio.record');
    const person = (await call('GET', `/admin/team/${moderator.id}`)).json();
    expect(person.changes).toEqual([expect.objectContaining({ permission: 'audio.record', live: false })]);
    expect(person.member.changes).toBe(0);
  });

  it('refuses the owner’s own powers, the owner, yourself, someone outside the staff, and a change with no reason', async () => {
    const ownerOnly = await change(moderator.id, [{ permission: 'team.manage', effect: 'allow' }]);
    expect(ownerOnly.statusCode).toBe(400);
    expect(ownerOnly.json().code).toBe('OWNER_ONLY');
    expect((await change(moderator.id, [{ permission: 'users.view', effect: 'allow', voices: ['hamo'] }])).json().code).toBe('VOICES_NOT_ALLOWED');
    expect((await change(owner.id, [{ permission: 'users.view', effect: 'deny' }])).json().code).toBe('SELF');
    expect((await change(learner.id, [{ permission: 'users.view', effect: 'allow' }])).json().code).toBe('NOT_STAFF');
    expect((await change(moderator.id, [{ permission: 'users.view', effect: 'deny' }], owner.token, '  ')).statusCode).toBe(400);
    const asModerator = await change(moderator.id, [{ permission: 'economy.adjust', effect: 'allow' }], moderator.token);
    expect(asModerator.statusCode).not.toBe(200);
    const kept = await pool.query(`SELECT 1 FROM staff_permissions WHERE user_id = $1 AND permission IN ('users.view', 'economy.adjust', 'team.manage')`, [moderator.id]);
    expect(kept.rowCount).toBe(0);
  });

  it('adds someone to the team with a role, and leaving the team clears their changes', async () => {
    const res = await roles(learner.id, ['voice_actor']);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().roles).toEqual(['voice_actor']);
    expect(await events(learner.id, 'access.role_granted')).toBe(1);
    expect((await change(learner.id, [{ permission: 'audio.listen', effect: 'allow' }])).statusCode).toBe(200);
    const gone = await roles(learner.id, [], owner.token, 'Finished the recordings');
    expect(gone.json().roles).toEqual([]);
    expect(await events(learner.id, 'access.role_revoked')).toBe(1);
    expect((await pool.query(`SELECT 1 FROM staff_permissions WHERE user_id = $1`, [learner.id])).rowCount).toBe(0);
    expect((await roles(owner.id, ['moderator'])).json().code).toBe('SELF');
  });
});
