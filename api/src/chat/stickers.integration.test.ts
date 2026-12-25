/** Stickers sent in place of words, in a chat, a group, a comment and an answer to someone's day, against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { MODERATED_MESSAGE_BODY } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { exportMessages } from '../gdpr/messages-export.js';
import { GroupService } from '../groups/service.js';
import { removeContent, restoreContent } from '../moderation/content-removal.js';
import type { CaseSourceRow } from '../moderation/sources.js';
import { addFriendsToGroup } from '../test/groups.js';
import { rojKit, type RojPersonRef } from '../test/roj.js';
import { befriend } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('stickers in place of words (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'stk', 209);
  const { call } = kit;
  let rojda: RojPersonRef, azad: RojPersonRef;
  let group = '';

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    rojda = await kit.person('rojda');
    azad = await kit.person('azad');
    await befriend(pool, rojda.id, azad.id);
    group = (await new GroupService(pool).create(rojda.id, { name: 'Koma stickeran' })).id;
    await addFriendsToGroup(pool, group, rojda.id, azad.id);
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM groups WHERE id = $1`, [group]);
    await kit.clean();
    await pool.end();
    await app.close();
  });

  const caseOf = (type: 'dm_message' | 'library_comment', id: string): CaseSourceRow => ({
    id: '00000000-0000-4000-8000-000000000001',
    source: 'report',
    source_ref: id,
    subject_user_id: rojda.id,
    target_type: type,
    target_id: id,
    evidence: {},
  });

  describe('in a chat', () => {
    const chat = () => `/chat/${azad.id}/messages`;
    const seen = async () => (await call(azad, 'GET', `/chat/${rojda.id}/messages`)).json().messages as Array<Record<string, unknown>>;

    it('arrives as the sticker, with no words of its own, and names itself in the list of chats', async () => {
      const sent = await call(rojda, 'POST', chat(), { sticker: 'logo' });
      expect(sent.statusCode, sent.body).toBeLessThan(300);
      expect(sent.json()).toMatchObject({ kind: 'sticker', sticker: 'logo', body: null });
      expect((await seen()).find((m) => m.id === sent.json().id)).toMatchObject({ kind: 'sticker', sticker: 'logo', body: null });
      const list = (await call(azad, 'GET', '/chat/conversations')).json().conversations as Array<Record<string, unknown>>;
      expect(list.find((c) => c.userId === rojda.id)).toMatchObject({ lastKind: 'sticker' });
    });

    it('refuses a sticker nobody drew, and a message with neither a sticker nor words', async () => {
      for (const body of [{ sticker: 'notASticker' }, { sticker: '' }, { sticker: 7 }, {}]) {
        expect((await call(rojda, 'POST', chat(), body)).statusCode).toBe(400);
      }
    });

    it('can be reacted to and unsent like words', async () => {
      const { id } = (await call(rojda, 'POST', chat(), { sticker: 'wordSmile' })).json();
      expect((await call(azad, 'PUT', `/chat/${rojda.id}/messages/${id}/reaction`, { emoji: '❤️' })).statusCode).toBeLessThan(300);
      expect((await call(rojda, 'DELETE', `${chat()}/${id}`)).statusCode).toBeLessThan(300);
      const gone = (await seen()).find((m) => m.id === id);
      expect(gone?.sticker ?? null).toBeNull();
    });

    it('gives its place to the usual words once a moderator takes it down, and comes back with them gone', async () => {
      const { id } = (await call(rojda, 'POST', chat(), { sticker: 'hamo' })).json();
      const record = await removeContent(pool, caseOf('dm_message', id), rojda.id);
      expect((await seen()).find((m) => m.id === id)).toMatchObject({ sticker: null, body: MODERATED_MESSAGE_BODY });
      await restoreContent(pool, record);
      expect((await seen()).find((m) => m.id === id)).toMatchObject({ sticker: 'hamo', body: null });
    });

    it('is in the member’s own copy of their messages', async () => {
      const { direct } = await exportMessages(pool, rojda.id);
      expect(direct.messages.filter((m) => m.kind === 'sticker').map((m) => m.sticker)).toContain('logo');
    });

    it('answers a friend’s day', async () => {
      const day = await kit.shared(azad);
      const sent = await call(rojda, 'POST', chat(), { sticker: 'bouquetDaisies', rojId: day });
      expect(sent.statusCode, sent.body).toBeLessThan(300);
      expect(sent.json()).toMatchObject({ sticker: 'bouquetDaisies', roj: { id: day, open: true } });
    });
  });

  it('arrives in a group and can be reacted to there', async () => {
    const sent = await call(rojda, 'POST', `/groups/${group}/chat`, { sticker: 'three' });
    expect(sent.statusCode, sent.body).toBeLessThan(300);
    const { id } = sent.json();
    const seen = (await call(azad, 'GET', `/groups/${group}/chat`)).json().messages as Array<Record<string, unknown>>;
    expect(seen.find((m) => m.id === id)).toMatchObject({ kind: 'sticker', sticker: 'three', body: null });
    expect((await call(azad, 'PUT', `/groups/${group}/chat/${id}/reaction`, { emoji: '😂' })).statusCode).toBeLessThan(300);
    expect((await call(rojda, 'POST', `/groups/${group}/chat`, { sticker: 'notASticker' })).statusCode).toBe(400);
  });

  describe('under a post', () => {
    let post = '';
    const under = async (who: RojPersonRef) => (await call(who, 'GET', `/library/posts/${post}/comments`)).json().comments as Array<Record<string, unknown>>;

    beforeAll(async () => {
      post = (await call(azad, 'POST', '/library/posts', { type: 'story', title: 'Çîrok', body: 'Hebû tunebû.' })).json().id;
    });

    it('is a comment and a reply, and a deleted one leaves nothing behind', async () => {
      const said = await call(rojda, 'POST', `/library/posts/${post}/comments`, { sticker: 'logo' });
      expect(said.statusCode, said.body).toBeLessThan(300);
      const answer = await call(azad, 'POST', `/library/posts/${post}/comments`, { sticker: 'hamo', parentId: said.json().id });
      expect(answer.json()).toMatchObject({ sticker: 'hamo', body: null, parentCommentId: said.json().id });
      expect((await under(azad)).find((c) => c.id === said.json().id)).toMatchObject({ sticker: 'logo', body: null, replyCount: 1 });
      expect((await call(rojda, 'DELETE', `/library/comments/${said.json().id}`)).statusCode).toBeLessThan(300);
      const row = await pool.query(`SELECT sticker, status FROM library_comments WHERE id = $1`, [said.json().id]);
      expect(row.rows[0]).toEqual({ sticker: null, status: 'removed' });
    });

    it('is put back as it was when its removal is overturned', async () => {
      const { id } = (await call(rojda, 'POST', `/library/posts/${post}/comments`, { sticker: 'xezo' })).json();
      const record = await removeContent(pool, caseOf('library_comment', id), azad.id);
      expect((await pool.query(`SELECT sticker FROM library_comments WHERE id = $1`, [id])).rows[0].sticker).toBeNull();
      await restoreContent(pool, record);
      expect((await under(azad)).find((c) => c.id === id)).toMatchObject({ sticker: 'xezo', status: 'visible' });
    });

    it('is a comment on a picture too', async () => {
      const picture = await pool.query<{ id: string }>(
        `INSERT INTO image_posts (author_id, author_role, image_media_id, caption, category) VALUES ($1, 'user', $2, 'A picture', 'image') RETURNING id`,
        [azad.id, await kit.picture(azad)],
      );
      const url = `/images/${picture.rows[0]!.id}/comments`;
      const said = await call(rojda, 'POST', url, { sticker: 'wordSmile' });
      expect(said.statusCode, said.body).toBeLessThan(300);
      const seen = (await call(azad, 'GET', url)).json().comments as Array<Record<string, unknown>>;
      expect(seen[0]).toMatchObject({ sticker: 'wordSmile', body: null });
      expect((await call(rojda, 'POST', url, { sticker: 'notASticker' })).statusCode).toBe(400);
    });
  });
});
