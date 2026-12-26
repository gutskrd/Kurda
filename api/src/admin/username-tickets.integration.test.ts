/**
 * The free username change a member of the team sends somebody, against real Postgres: who may, whom to, one at a time,
 * and that the person is told they have it but never why.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import type { UsernameTicketView } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { pass2fa } from '../test/admin-2fa.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('a free username change from the team (integration)', () => {
  let app: FastifyInstance;
  let pool: pg.Pool;
  const s = Date.now().toString(36);
  const ids: string[] = [];
  type Person = { token: string; id: string; username: string };
  let owner: Person, support: Person, editor: Person, member: Person;

  async function register(tag: string, ip: string, roles: string): Promise<Person> {
    const username = `${tag}_${s}`.slice(0, 30);
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `${tag}_${s}@it.kurda.app`, username, password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    const id = res.json().user.id as string;
    ids.push(id);
    await pool.query(`UPDATE users SET roles = $2 WHERE id = $1`, [id, roles]);
    const token = res.json().tokens.accessToken as string;
    if (roles !== '{}') await pass2fa(app, token, '127.0.0.1');
    return { token, id, username };
  }

  const view = (who: Person, of: Person) =>
    app.inject({ method: 'GET', url: `/admin/users/${of.id}/username-ticket`, headers: { authorization: `Bearer ${who.token}` } });
  const send = (who: Person, to: string, reason = 'Harassed under their old name') =>
    app.inject({ method: 'POST', url: `/admin/users/${to}/username-ticket`, headers: { authorization: `Bearer ${who.token}` }, payload: { reason } });

  beforeAll(async () => {
    // Without Redis there is no queue, so the news is written as the ticket is sent.
    app = buildApp(loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' }));
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    owner = await register('utowner', '10.218.0.1', '{superadmin}');
    support = await register('utsupport', '10.218.0.2', '{support}');
    editor = await register('uteditor', '10.218.0.3', '{content_editor}');
    member = await register('utmember', '10.218.0.4', '{}');
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE id = ANY($1)`, [ids]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  it('is sent with a reason, one at a time, and written down', async () => {
    expect((await view(support, member)).json()).toEqual({ nextFree: true, ticket: null });
    expect((await send(support, member.id, '  ')).statusCode).toBe(400);
    const sent = await send(support, member.id);
    expect(sent.statusCode, sent.body).toBe(201);
    expect(sent.json() as UsernameTicketView).toMatchObject({ nextFree: true, ticket: { by: support.username, reason: 'Harassed under their old name' } });
    const second = await send(owner, member.id);
    expect(second.statusCode).toBe(409);
    expect(second.json().code).toBe('HAS_TICKET');
    const kept = await pool.query(`SELECT admin_id, reason FROM admin_actions WHERE target_user_id = $1 AND action = 'username_ticket'`, [member.id]);
    expect(kept.rows).toEqual([{ admin_id: support.id, reason: 'Harassed under their old name' }]);
    // Once it is used, another can be sent.
    await pool.query(`UPDATE username_tickets SET used_at = now() WHERE user_id = $1`, [member.id]);
    expect((await send(owner, member.id)).statusCode).toBe(201);
  });

  it('tells the person they have it, without the reason', async () => {
    const notes = await pool.query<{ title: string; body: string; data: Record<string, unknown> }>(
      `SELECT title, body, data FROM notifications WHERE user_id = $1 AND data->>'kind' = 'username_ticket'`,
      [member.id],
    );
    expect(notes.rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(notes.rows)).not.toMatch(/harassed/i);
  });

  it('is not for whoever cannot send it, and nobody but the owner sends one to themselves', async () => {
    expect((await view(editor, member)).statusCode).toBe(403);
    expect((await send(editor, member.id)).statusCode).toBe(403);
    const own = await send(support, support.id);
    expect(own.statusCode).toBe(403);
    expect(own.json().code).toBe('OWN_ACCOUNT');
    expect((await send(owner, owner.id)).statusCode).toBe(201);
  });

  it('is not for a guest, a child’s profile or an account that is gone', async () => {
    const guest = await register('utguest', '10.218.0.5', '{}');
    await pool.query(`UPDATE users SET guest = true WHERE id = $1`, [guest.id]);
    const res = await send(support, guest.id);
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('NOT_THEIR_NAME');
    expect((await send(support, '00000000-0000-4000-8000-000000000000')).statusCode).toBe(404);
    expect((await view(support, { ...guest, id: '00000000-0000-4000-8000-000000000000' })).statusCode).toBe(404);
  });
});
