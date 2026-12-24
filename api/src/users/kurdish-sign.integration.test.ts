/** "Kurdish and you" (shared kurdish-sign.ts) against real Postgres: whose it is to set, and that only friends read it. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { issueAccessToken } from '../auth/tokens.js';
import { loadConfig } from '../config/env.js';
import { makeLearner, removeLearners } from '../test/progress.js';
import { befriend } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('Kurdish and you (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const suffix = Date.now().toString(36);
  let app: FastifyInstance;
  let pool: pg.Pool;
  interface Person {
    id: string;
    token: string;
  }
  let me: Person;
  let friend: Person;
  let stranger: Person;

  const person = async (tag: string): Promise<Person> => {
    const { id } = await makeLearner(pool, `${tag}_${suffix}`);
    return { id, token: await issueAccessToken(config, { sub: id, ver: 0 }) };
  };
  const call = (who: Person | null, method: 'GET' | 'PATCH', url: string, payload?: Record<string, unknown>) =>
    app.inject({ method, url, payload, headers: who ? { authorization: `Bearer ${who.token}` } : {}, remoteAddress: '10.214.0.1' });
  const profileFor = async (who: Person | null) => (await call(who, 'GET', `/users/${me.id}`)).json();
  const chatOf = async (who: Person) =>
    (await call(who, 'GET', '/chat/conversations')).json().conversations.find((c: { userId: string }) => c.userId === me.id);

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    me = await person('sgme');
    friend = await person('sgfriend');
    stranger = await person('sgstranger');
    await befriend(pool, me.id, friend.id);
    for (const other of [friend, stranger]) {
      const [lo, hi] = [me.id, other.id].sort();
      await pool.query(`INSERT INTO dm_messages (user_lo, user_hi, sender_id, body) VALUES ($1, $2, $3, 'silav')`, [lo, hi, me.id]);
    }
  });

  afterAll(async () => {
    await removeLearners(pool, `%_${suffix}@it.kurda.app`);
    await pool.end();
    await app.close();
  });

  it('is nobody’s to see until it is chosen', async () => {
    expect((await call(me, 'GET', '/me')).json().user.kurdishSign).toBeNull();
    expect((await profileFor(friend)).kurdishSign).toBeNull();
    expect((await chatOf(friend)).kurdishSign).toBeNull();
  });

  it('is shown to friends, on the profile and in the chat, and to nobody else', async () => {
    const saved = await call(me, 'PATCH', '/me', { kurdishSign: 'hear' });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().user.kurdishSign).toBe('hear');

    expect((await profileFor(friend)).kurdishSign).toBe('hear');
    expect((await chatOf(friend)).kurdishSign).toBe('hear');

    const seen = await profileFor(stranger);
    // The profile itself is open to them, and the answer is not on it.
    expect(seen.private).toBe(false);
    expect(seen).not.toHaveProperty('kurdishSign');
    expect(await profileFor(null)).not.toHaveProperty('kurdishSign');
    expect((await chatOf(stranger)).kurdishSign).toBeNull();
  });

  it('is taken off again, and takes only its four answers', async () => {
    expect((await call(me, 'PATCH', '/me', { kurdishSign: 'fluent' })).statusCode).toBe(400);
    expect((await call(me, 'PATCH', '/me', { kurdishSign: null })).json().user.kurdishSign).toBeNull();
    expect((await profileFor(friend)).kurdishSign).toBeNull();
  });

  it('is not a guest’s or a child’s to show, who have nobody to show it to', async () => {
    const made = await pool.query<{ id: string; kind: string }>(
      `INSERT INTO users (email, username, birth_year, birth_month, timezone, kind, guest) VALUES
         (NULL, $1, 2016, 1, 'UTC', 'child', false), (NULL, $2, NULL, NULL, 'UTC', 'person', true) RETURNING id, kind`,
      [`sgchild_${suffix}`, `sgguest_${suffix}`],
    );
    try {
      for (const { id } of made.rows) {
        const res = await call({ id, token: await issueAccessToken(config, { sub: id, ver: 0 }) }, 'PATCH', '/me', { kurdishSign: 'speak' });
        expect(res.statusCode).toBe(403);
        expect((await pool.query(`SELECT kurdish_sign FROM users WHERE id = $1`, [id])).rows[0].kurdish_sign).toBeNull();
      }
    } finally {
      await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [made.rows.map((r) => r.id)]);
    }
  });
});
