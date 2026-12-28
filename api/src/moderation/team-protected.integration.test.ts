/** Who may restrict somebody of the team, over HTTP with real Postgres: never the owner, and other staff only by the owner. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

describe.skipIf(!DATABASE_URL || !REDIS_URL)('restricting the team (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = moderationKit(() => app, () => pool, 'tp', 229);
  const { call } = kit;
  let owner: Person;
  let moderator: Person;
  let support: Person;
  let editor: Person;
  let member: Person;
  const suspend = { kind: 'suspension', policy: 'harassment', statement: 'A pause.', durationHours: 24 };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    owner = await kit.admin('o', ['superadmin']);
    moderator = await kit.admin('m', ['moderator']);
    support = await kit.admin('s', ['support']);
    editor = await kit.admin('e', ['content_editor']);
    member = await kit.person('p');
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [[owner, moderator, support, editor, member].map((p) => p.id)]).catch(() => undefined);
    await pool.end();
    await app.close();
  });

  it('refuses a moderator who suspends, bans or signs out the owner or a colleague', async () => {
    for (const target of [owner, support]) {
      const at = `/admin/users/${target.id}`;
      const refused = [
        await call('POST', `${at}/sanctions`, moderator.token, suspend),
        await call('POST', `${at}/sanctions`, moderator.token, { kind: 'permanent_ban', policy: 'child_safety', statement: 'Closed.' }),
        await call('POST', `${at}/sessions/revoke`, moderator.token),
      ];
      expect(refused.map((r) => [r.statusCode, r.json().code])).toEqual([[403, 'STAFF_PROTECTED'], [403, 'STAFF_PROTECTED'], [403, 'STAFF_PROTECTED']]);
    }
    const { rows } = await pool.query(`SELECT count(*)::int AS n FROM users WHERE id = ANY($1::uuid[]) AND banned_at IS NOT NULL`, [[owner.id, support.id]]);
    expect(rows[0]).toEqual({ n: 0 });
  });

  it('lets the owner restrict a colleague, and a moderator a member', async () => {
    expect((await call('POST', `/admin/users/${support.id}/sanctions`, owner.token, { ...suspend, kind: 'chat_mute' })).statusCode).toBeLessThan(300);
    expect((await call('POST', `/admin/users/${member.id}/sanctions`, moderator.token, { ...suspend, kind: 'chat_mute', internalNote: 'only for us' })).statusCode).toBeLessThan(300);
  });

  it('keeps a moderator’s note from somebody without the moderators’ permission', async () => {
    const seen = async (who: Person) => (await call('GET', `/admin/users/${member.id}`, who.token)).body;
    expect(await seen(moderator)).toContain('only for us');
    const forSupport = await seen(support);
    expect(forSupport).toContain(member.username);
    expect(forSupport).not.toContain('only for us');
  });

  it('gives a content editor no power over a member’s post', async () => {
    const post = (await call('POST', '/library/posts', member.token, { body: 'Silav' })).json() as { id: string };
    expect((await call('PATCH', `/library/posts/${post.id}`, editor.token, { body: 'Not their words' })).statusCode).toBe(403);
    expect((await call('GET', `/library/posts/${post.id}`, member.token)).json()).toMatchObject({ body: 'Silav' });
  });
});
