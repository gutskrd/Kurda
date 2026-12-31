/**
 * The team correcting somebody's name, username and email address, against real Postgres: who may, whose, what the
 * person is told, and that an address moves only when the link sent there is used and can be stopped until then.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import type { AccountDetailsView } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import type { SendEmailPayload } from '../jobs/email.js';
import type { JobQueue } from '../jobs/queue.js';
import type { Notification } from '../push/service.js';
import { activate } from '../test/activate.js';
import { pass2fa } from '../test/admin-2fa.js';
import { AccountDetails } from './account-details.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('correcting an account’s details (integration)', () => {
  let app: FastifyInstance;
  let pool: pg.Pool;
  const s = Date.now().toString(36);
  const ids: string[] = [];
  type Person = { token: string; id: string; username: string; email: string };
  let owner: Person, support: Person, fixer: Person, member: Person;
  let next = 0;
  /** what the service sent, with a stand-in for the queue the routes have none of without Redis */
  let mails: SendEmailPayload[] = [];
  let news: Notification[] = [];
  let details: AccountDetails;
  let down = false;

  async function register(tag: string, roles = '{}'): Promise<Person> {
    const username = `${tag}_${s}`.slice(0, 30);
    const email = `${tag}_${s}@it.kurda.app`;
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email, username, password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: `10.244.0.${++next}`,
    });
    await activate(app, pool, res);
    const id = res.json().user.id as string;
    ids.push(id);
    await pool.query(`UPDATE users SET roles = $2 WHERE id = $1`, [id, roles]);
    const token = res.json().tokens.accessToken as string;
    if (roles !== '{}') await pass2fa(app, token, '127.0.0.1');
    return { token, id, username, email };
  }

  const put = (who: Person, to: string, payload: Record<string, unknown>) =>
    app.inject({ method: 'PUT', url: `/admin/users/${to}/details`, headers: { authorization: `Bearer ${who.token}` }, payload: { reason: 'They asked us to', ...payload } });
  const rowOf = async (id: string) =>
    (await pool.query<{ username: string; display_name: string | null; email: string; username_changed_at: Date | null }>(`SELECT username, display_name, email::text, username_changed_at FROM users WHERE id = $1`, [id])).rows[0]!;
  const signIn = (email: string, password: string) =>
    app.inject({ method: 'POST', url: '/auth/login', payload: { email, password }, remoteAddress: `10.244.1.${++next}` });
  const reset = (token: string, password = 'another-strong-password2') =>
    app.inject({ method: 'POST', url: '/auth/reset-password', payload: { token, password }, remoteAddress: `10.244.2.${++next}` });
  const tokenIn = (mail: SendEmailPayload | undefined) => new URL(mail!.vars!.link!).searchParams.get('token')!;
  const byOwner = () => ({ id: owner.id, owner: true });
  const codeOf = (run: Promise<unknown>) => run.then(() => 'ok', (err: { code?: string }) => err.code);

  beforeAll(async () => {
    app = buildApp(loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' }));
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    owner = await register('adowner', '{superadmin}');
    support = await register('adsupport', '{support}');
    fixer = await register('adfixer', '{support}');
    await pool.query(`INSERT INTO staff_permissions (user_id, permission, effect, set_by) VALUES ($1, 'users.details', 'allow', $2)`, [fixer.id, owner.id]);
    member = await register('admember');
    const jobs = {
      enqueue: (_def: unknown, payload: SendEmailPayload) => {
        if (down) return Promise.reject(new Error('the queue is away'));
        mails.push(payload);
        return Promise.resolve('job');
      },
    } as unknown as JobQueue;
    details = new AccountDetails(pool, { jobs, notices: { push: async (_id, n) => void news.push(n) }, appBaseUrl: 'https://site.test/' });
  });

  beforeEach(() => {
    mails = [];
    news = [];
    down = false;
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

  it('corrects a name and a username with a reason, spends no free change, and tells the person without the reason', async () => {
    const who = await register('adname');
    expect((await put(fixer, who.id, { displayName: 'X', reason: '  ' })).statusCode).toBe(400);
    const res = await put(fixer, who.id, { displayName: '  Dilo   Azad ', username: `Adnew_${s}` });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json() as AccountDetailsView).toEqual({ moving: null });
    expect(await rowOf(who.id)).toEqual({ username: `adnew_${s}`, display_name: 'Dilo Azad', email: who.email, username_changed_at: null });
    const held = await pool.query(`SELECT username FROM username_history WHERE user_id = $1 AND held_until > now()`, [who.id]);
    expect(held.rows).toEqual([{ username: who.username }]);
    const kept = await pool.query(`SELECT admin_id, reason, meta FROM admin_actions WHERE target_user_id = $1 AND action = 'details_correct'`, [who.id]);
    expect(kept.rows).toEqual([
      { admin_id: fixer.id, reason: 'They asked us to', meta: { name: { from: null, to: 'Dilo Azad' }, username: { from: who.username, to: `adnew_${s}` } } },
    ]);
    const told = await pool.query(`SELECT title, body, data FROM notifications WHERE user_id = $1 AND data->>'kind' = 'details_corrected'`, [who.id]);
    expect(told.rows).toHaveLength(1);
    expect(JSON.stringify(told.rows)).not.toContain('They asked');
  });

  it('refuses a correction that corrects nothing, a name somebody has, and one that is not a username', async () => {
    expect((await put(fixer, member.id, {})).json().code).toBe('NOTHING_TO_CORRECT');
    expect((await put(fixer, member.id, { username: member.username, email: member.email.toUpperCase() })).json().code).toBe('NOTHING_TO_CORRECT');
    expect((await put(fixer, member.id, { username: support.username })).json().code).toBe('USERNAME_TAKEN');
    expect((await put(fixer, member.id, { username: 'a b' })).statusCode).toBe(400);
    expect((await rowOf(member.id)).username).toBe(member.username);
  });

  it('is only for whoever the owner lets, and the team’s own details only for the owner', async () => {
    expect((await put(support, member.id, { displayName: 'X' })).statusCode).toBe(403);
    expect((await put(member, member.id, { displayName: 'X' })).statusCode).toBe(404);
    expect((await put(fixer, fixer.id, { displayName: 'X' })).json().code).toBe('STAFF_DETAILS');
    expect((await put(fixer, support.id, { displayName: 'X' })).json().code).toBe('STAFF_DETAILS');
    expect((await put(fixer, owner.id, { email: `taken_${s}@it.kurda.app` })).json().code).toBe('STAFF_DETAILS');
    expect((await put(owner, support.id, { displayName: 'Support' })).statusCode).toBe(200);
    expect((await put(owner, '00000000-0000-4000-8000-000000000000', { displayName: 'X' })).statusCode).toBe(404);
    const guest = await register('adguest');
    await pool.query(`UPDATE users SET guest = true WHERE id = $1`, [guest.id]);
    expect((await put(fixer, guest.id, { displayName: 'X' })).json().code).toBe('NOT_THEIR_DETAILS');
  });

  it('moves an account to another address only when the link sent there is used', async () => {
    const who = await register('admove');
    const to = `admoved_${s}@it.kurda.app`;
    await details.correct(byOwner(), who.id, { email: to, reason: 'Lost their old mailbox' });
    // nothing has moved yet: the old address still signs in, and is told
    expect((await rowOf(who.id)).email).toBe(who.email);
    expect(mails.map((m) => [m.template, m.to])).toEqual([
      ['email-move', to],
      ['email-moving', who.email],
    ]);
    expect(mails[1]!.vars!.address).toBe('a***@it.kurda.app');
    expect(news.map((n) => n.data?.kind)).toEqual(['email_moving']);
    expect((await details.view(who.id)).moving).toMatchObject({ email: to });
    expect((await signIn(who.email, 'a-strong-password1')).statusCode).toBe(200);
    const meta = await pool.query<{ meta: unknown }>(`SELECT meta FROM admin_actions WHERE target_user_id = $1`, [who.id]);
    expect(JSON.stringify(meta.rows)).not.toContain(to);

    const res = await reset(tokenIn(mails[0]));
    expect(res.statusCode, res.body).toBe(200);
    expect((await rowOf(who.id)).email).toBe(to);
    expect((await details.view(who.id)).moving).toBeNull();
    expect((await signIn(who.email, 'a-strong-password1')).statusCode).toBe(401);
    expect((await signIn(to, 'another-strong-password2')).statusCode).toBe(200);
    // every session it had is over
    expect((await app.inject({ url: '/me', headers: { authorization: `Bearer ${who.token}` } })).statusCode).toBe(401);
    expect((await reset(tokenIn(mails[0]))).statusCode).toBe(400);
  });

  it('is stopped by a new password, by the team, and by a second link', async () => {
    const who = await register('adstop');
    const move = async (n: number) => {
      mails = [];
      await details.correct(byOwner(), who.id, { email: `adstop${n}_${s}@it.kurda.app`, reason: 'Asked by email' });
      return tokenIn(mails[0]);
    };
    const first = await move(1);
    const second = await move(2);
    expect((await reset(first)).statusCode).toBe(400);
    expect(await details.stopMoving(byOwner(), who.id)).toBe(true);
    expect(await details.stopMoving(byOwner(), who.id)).toBe(false);
    expect((await reset(second)).statusCode).toBe(400);
    const third = await move(3);
    const changed = await app.inject({
      method: 'POST',
      url: '/me/password',
      headers: { authorization: `Bearer ${who.token}` },
      payload: { currentPassword: 'a-strong-password1', newPassword: 'mine-and-only-mine3' },
    });
    expect(changed.statusCode, changed.body).toBe(200);
    expect((await reset(third)).statusCode).toBe(400);
    expect((await rowOf(who.id)).email).toBe(who.email);
  });

  it('refuses an address somebody has, and changes nothing when the link cannot be sent', async () => {
    const who = await register('adrefuse');
    expect(await codeOf(details.correct(byOwner(), who.id, { email: member.email, reason: 'x' }))).toBe('EMAIL_TAKEN');
    expect(await codeOf(details.correct(byOwner(), who.id, { email: `x_${s}@mailinator.com`, reason: 'x' }))).toBe('EMAIL_REFUSED');
    down = true;
    expect(await codeOf(details.correct(byOwner(), who.id, { displayName: 'New name', email: `adnever_${s}@it.kurda.app`, reason: 'x' }))).toBe('EMAIL_NOT_SENT');
    expect(await rowOf(who.id)).toMatchObject({ display_name: null, email: who.email });
    expect((await details.view(who.id)).moving).toBeNull();
    expect(news).toEqual([]);
    // the routes have no queue here, so they say the same
    expect((await put(owner, who.id, { email: `adnever_${s}@it.kurda.app` })).json().code).toBe('EMAIL_NOT_SENT');
  });

  it('leaves an address to whoever confirmed it before the link was used', async () => {
    const who = await register('adlate');
    const to = `adfirst_${s}@it.kurda.app`;
    await details.correct(byOwner(), who.id, { email: to, reason: 'x' });
    const token = tokenIn(mails[0]);
    await register('adfirst');
    expect((await reset(token)).statusCode).toBe(400);
    expect((await rowOf(who.id)).email).toBe(who.email);
    expect((await signIn(who.email, 'a-strong-password1')).statusCode).toBe(200);
  });
});
