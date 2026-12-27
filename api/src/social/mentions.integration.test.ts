/**
 * Mentions end to end against real Postgres: whom a written name stands for in every place a text can stand, who may be
 * mentioned by whom, taking one's own name out, whom the picker offers, and who is told once.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import type { Mention, MentionPerson } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { releasePicture } from '../moderation/picture-release.js';
import { inTransaction } from '../moderation/tx.js';
import { seatInGroup } from '../test/groups.js';
import { rojKit, type RojPersonRef } from '../test/roj.js';
import { befriend, block } from '../test/social.js';
import { TOLD_EACH_PER_DAY } from './mentions.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('mentions (integration)', () => {
  // without a queue a notice is in the inbox as soon as the text is up
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'mn', 212);
  const { call } = kit;
  let writer: RojPersonRef;
  let friend: RojPersonRef;
  let stranger: RojPersonRef;
  let teen: RojPersonRef;
  let teenFriend: RojPersonRef;

  const at = (p: RojPersonRef): string => `@${p.username}`;
  const names = (p: RojPersonRef): Mention => ({ name: p.username, userId: p.id });
  const ok = async (res: Awaited<ReturnType<typeof call>>, code = 200) => {
    expect(res.statusCode, res.body).toBe(code);
    return res.json();
  };
  const post = async (from: RojPersonRef, body: string, more: object = {}) => ok(await call(from, 'POST', '/library/posts', { body, ...more }), 201);
  const mentions = async (reader: RojPersonRef, id: string): Promise<Mention[] | undefined> => (await ok(await call(reader, 'GET', `/library/posts/${id}`))).mentions;
  const told = async (who: RojPersonRef, from: RojPersonRef) =>
    (
      await pool.query<{ title: string; body: string; data: Record<string, string> }>(
        `SELECT title, body, data FROM notifications WHERE user_id = $1 AND data->>'kind' = 'mention' AND data->>'fromUserId' = $2 ORDER BY created_at`,
        [who.id, from.id],
      )
    ).rows;
  const rule = async (who: RojPersonRef, mentionRule: string) => ok(await call(who, 'PUT', '/me/privacy', { mentions: mentionRule }));

  beforeAll(async () => {
    app = buildApp(config);
    app.decorate('storage', kit.storage as never);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    [writer, friend, stranger, teen, teenFriend] = await Promise.all([
      kit.person('w'), kit.person('f'), kit.person('s'), kit.person('t', { years: 14 }), kit.person('u', { years: 14 }),
    ]);
    await befriend(pool, writer.id, friend.id);
    await befriend(pool, writer.id, teenFriend.id);
  });
  afterAll(async () => {
    await kit.clean();
    await pool.end();
    await app.close();
  });

  describe('in a post', () => {
    it('stands for friends and other adults, whatever the capitals, and tells each of them once', async () => {
      const made = await post(writer, `Silav @${friend.username.toUpperCase()} û ${at(stranger)}! @kesnetune`);
      expect(made.mentions).toEqual([names(friend), names(stranger)]);
      expect(await mentions(stranger, made.id)).toEqual([names(friend), names(stranger)]);
      expect(await told(friend, writer)).toEqual([
        { title: `${writer.username} mentioned you`, body: 'In a post. Curious?', data: expect.objectContaining({ where: 'post', postId: made.id, postType: 'library' }) },
      ]);
      await ok(await call(writer, 'PATCH', `/library/posts/${made.id}`, { body: `Silav ${at(friend)}, dîsa` }));
      expect(await told(friend, writer)).toHaveLength(1);
      expect(await told(stranger, writer)).toHaveLength(1);
    });

    it('comes with the cards of a feed, and with no mention there is nothing about it', async () => {
      const made = await post(writer, `Li vir ${at(friend)}`);
      const plain = await post(writer, 'Bê nav');
      const { items } = await ok(await call(friend, 'GET', `/users/${writer.id}/activity?kind=posts`));
      const card = (id: string) => items.find((i: { id: string }) => i.id === id);
      expect(card(made.id).mentions).toEqual([names(friend)]);
      expect(card(plain.id)).not.toHaveProperty('mentions');
    });

    it('is never a name of somebody under 18 to a stranger, nor a stranger to them', async () => {
      const byStranger = await post(stranger, `Silav ${at(teen)}`);
      expect(byStranger).not.toHaveProperty('mentions');
      expect((await post(teen, `Silav ${at(stranger)}`))).not.toHaveProperty('mentions');
      expect(await told(teen, stranger)).toEqual([]);
      // a friend may, and others read it as plain text
      const byFriend = await post(writer, `Silav ${at(teenFriend)}`);
      expect(byFriend.mentions).toEqual([names(teenFriend)]);
      expect(await mentions(teenFriend, byFriend.id)).toEqual([names(teenFriend)]);
      expect(await mentions(stranger, byFriend.id)).toBeUndefined();
    });

    it('waits with telling until a held picture is cleared, and a draft until it goes up', async () => {
      const before = (await told(friend, writer)).length;
      const key = await kit.picture(writer, 'held');
      const held = await post(writer, `Wêne bi ${at(friend)}`, { media: [{ mediaKey: key }] });
      expect(held.status).toBe('held');
      expect(await told(friend, writer)).toHaveLength(before);
      await inTransaction(pool, (client) => releasePicture(client, key));
      expect(await told(friend, writer)).toHaveLength(before + 1);

      const draft = await post(writer, `Reşnivîs ji ${at(friend)} re`, { publish: false });
      expect(await told(friend, writer)).toHaveLength(before + 1);
      await ok(await call(writer, 'POST', `/library/posts/${draft.id}/publish`, {}));
      expect(await told(friend, writer)).toHaveLength(before + 2);
    });
  });

  describe('in a comment, a bio and an old picture post', () => {
    it('mentions in a comment under a post, telling where, and leaves the edit’s new names', async () => {
      const under = await post(writer, 'Binivîsin');
      const made = await ok(await call(writer, 'POST', `/library/posts/${under.id}/comments`, { body: `${at(friend)} were` }), 201);
      expect(made.mentions).toEqual([names(friend)]);
      const read = async (who: RojPersonRef) => (await ok(await call(who, 'GET', `/library/posts/${under.id}/comments`))).comments[0];
      expect((await read(stranger)).mentions).toEqual([names(friend)]);
      expect((await told(friend, writer)).at(-1)!.data).toMatchObject({ where: 'comment', postId: under.id, commentId: made.id });
      const edited = await ok(await call(writer, 'PATCH', `/library/comments/${made.id}`, { body: `${at(friend)} û ${at(stranger)}` }));
      expect(edited.mentions).toEqual([names(friend), names(stranger)]);
    });

    it('mentions in a bio, on the profile and in the account', async () => {
      await ok(await call(writer, 'PATCH', '/me', { bio: `Hevala min ${at(friend)}` }));
      expect((await ok(await call(stranger, 'GET', `/users/${writer.id}`))).bioMentions).toEqual([names(friend)]);
      expect((await ok(await call(writer, 'GET', '/me'))).user.bioMentions).toEqual([names(friend)]);
      expect((await told(friend, writer)).at(-1)).toMatchObject({ body: 'On their profile. Curious?', data: { where: 'bio' } });
    });

    it('mentions in the caption of a picture post and under it', async () => {
      const key = await kit.picture(writer);
      const made = await ok(await call(writer, 'POST', '/images', { imageMediaId: key, caption: `Bi ${at(friend)} re` }), 201);
      expect(made.mentions).toEqual([names(friend)]);
      expect((await ok(await call(stranger, 'GET', `/images/${made.id}`))).mentions).toEqual([names(friend)]);
      expect((await told(friend, writer)).at(-1)!.data).toMatchObject({ postType: 'image', postId: made.id });
      const comment = await ok(await call(friend, 'POST', `/images/${made.id}/comments`, { body: `Spas ${at(writer)}` }), 201);
      expect(comment.mentions).toEqual([names(writer)]);
    });
  });

  describe('who lets themselves be mentioned', () => {
    it('turns every name of theirs plain when they close it to all, or to strangers, and back when they open it', async () => {
      const byFriend = await post(writer, `Ez û ${at(friend)}`);
      const byStranger = await post(stranger, `Ez û ${at(friend)}`);
      expect((await ok(await call(friend, 'GET', '/me'))).user.mentionRule).toBe('everyone');
      await rule(friend, 'friends');
      expect([await mentions(writer, byFriend.id), await mentions(writer, byStranger.id)]).toEqual([[names(friend)], undefined]);
      await rule(friend, 'nobody');
      expect(await mentions(writer, byFriend.id)).toBeUndefined();
      const before = (await told(friend, writer)).length;
      expect(await post(writer, `Dîsa ${at(friend)}`)).not.toHaveProperty('mentions');
      expect(await told(friend, writer)).toHaveLength(before);
      await rule(friend, 'everyone');
      expect(await mentions(writer, byFriend.id)).toEqual([names(friend)]);
      expect((await ok(await call(teen, 'GET', '/me'))).user.mentionRule).toBe('friends');
    });

    it('lets them take their name out of one place, which writing it again does not undo, and put it back', async () => {
      const made = await post(writer, `Tenê ${at(friend)}`);
      const other = await post(writer, `Û li vir ${at(friend)}`);
      expect((await call(stranger, 'PUT', `/mentions/post/${made.id}`, { shown: false })).statusCode).toBe(404);
      await ok(await call(friend, 'PUT', `/mentions/post/${made.id}`, { shown: false }));
      await ok(await call(writer, 'PATCH', `/library/posts/${made.id}`, { body: `Tenê û tenê ${at(friend)}` }));
      expect([await mentions(friend, made.id), await mentions(friend, other.id)]).toEqual([undefined, [names(friend)]]);
      await ok(await call(friend, 'PUT', `/mentions/post/${made.id}`, { shown: true }));
      expect(await mentions(friend, made.id)).toEqual([names(friend)]);
    });

    it('is plain across a block, and keeps to its person when they change their name', async () => {
      const [a, b, c] = await Promise.all([kit.person('ka'), kit.person('kb'), kit.person('kc')]);
      const made = await post(a, `Ez û ${at(b)}`);
      await block(pool, b.id, c.id);
      expect(await mentions(c, made.id)).toBeUndefined();
      await pool.query(`UPDATE users SET username = $2 WHERE id = $1`, [b.id, `nu${b.username}`.slice(0, 30)]);
      expect(await mentions(a, made.id)).toEqual([names(b)]);
      await block(pool, b.id, a.id);
      expect(await mentions(a, made.id)).toBeUndefined();
      expect(await post(a, `Dîsa @nu${b.username}`.slice(0, 40))).not.toHaveProperty('mentions');
    });
  });

  describe('telling', () => {
    it('stops at so many a day from one writer, and never tells of somebody muted', async () => {
      const [loud, calm, mutes] = await Promise.all([kit.person('la'), kit.person('lb'), kit.person('lc')]);
      await pool.query(`INSERT INTO muted_users (user_id, muted_id) VALUES ($1, $2)`, [mutes.id, loud.id]);
      const under = await post(calm, 'Li vir');
      for (let i = 0; i < TOLD_EACH_PER_DAY + 2; i++) {
        await pool.query(
          `WITH c AS (INSERT INTO library_comments (post_id, author_id, author_role, body) VALUES ($1, $2, 'user', $3) RETURNING id)
           INSERT INTO mentions (comment_id, user_id, by_id, name, told_at) SELECT id, $4, $2, $5, now() FROM c`,
          [under.id, loud.id, at(calm), calm.id, calm.username],
        );
      }
      const made = await post(loud, `${at(calm)} ${at(mutes)} ${at(stranger)}`);
      expect(made.mentions).toHaveLength(3);
      expect([await told(calm, loud), await told(mutes, loud)]).toEqual([[], []]);
      expect(await told(stranger, loud)).toHaveLength(1);
    });
  });

  describe('in a chat', () => {
    it('mentions in a direct message, for each as they may see it', async () => {
      const sent = await ok(await call(writer, 'POST', `/chat/${friend.id}/messages`, { body: `${at(friend)}, ${at(teenFriend)} jî tê` }));
      expect(sent.mentions).toEqual([names(friend), names(teenFriend)]);
      const read = (await ok(await call(friend, 'GET', `/chat/${writer.id}/messages`))).messages.at(-1);
      expect(read.mentions).toEqual([names(friend)]);
      expect(await told(friend, writer)).not.toContainEqual(expect.objectContaining({ data: expect.objectContaining({ where: 'message' }) }));
    });

    it('lets a chat with somebody under 18 call its own people, and no name from outside', async () => {
      const sent = await ok(await call(writer, 'POST', `/chat/${teenFriend.id}/messages`, { body: `Silav ${at(teenFriend)}` }));
      expect(sent.mentions).toEqual([names(teenFriend)]);
      const refused = await call(writer, 'POST', `/chat/${teenFriend.id}/messages`, { body: `Li ${at(stranger)} binêre` });
      expect([refused.statusCode, refused.json().code]).toEqual([422, 'CHAT_CONTACT']);
    });

    it('lets members of a group mention each other, friends or not', async () => {
      const gid = (await ok(await call(writer, 'POST', '/groups', { name: `Nav ${kit.suffix}` }))).id as string;
      await seatInGroup(pool, gid, friend.id, teen.id, teenFriend.id);
      const sent = await ok(await call(writer, 'POST', `/groups/${gid}/chat`, { body: `${at(teen)} û ${at(friend)}` }));
      expect(sent.mentions).toEqual(expect.arrayContaining([names(teen), names(friend)]));
      const read = (await ok(await call(teenFriend, 'GET', `/groups/${gid}/chat`))).messages.at(-1);
      expect(read.mentions).toHaveLength(2);
      const offered: MentionPerson[] = (await ok(await call(teen, 'GET', `/mentions/people?group=${gid}`))).people;
      expect(offered.map((p) => p.userId).sort()).toEqual([writer.id, friend.id, teenFriend.id].sort());
      expect((await ok(await call(stranger, 'GET', `/mentions/people?group=${gid}`))).people).toEqual([]);
      await pool.query(`DELETE FROM groups WHERE id = $1`, [gid]);
    });
  });

  describe('while an @ is typed', () => {
    const offered = async (who: RojPersonRef, query: string): Promise<string[]> =>
      ((await ok(await call(who, 'GET', `/mentions/people?${query}`))).people as MentionPerson[]).map((p) => p.userId);

    it('offers friends first, and other adults once two letters are there', async () => {
      const all = await offered(writer, 'q=');
      expect(all).toEqual(expect.arrayContaining([friend.id, teenFriend.id]));
      expect(all).not.toContain(stranger.id);
      const prefix = stranger.username.slice(0, stranger.username.length - 1);
      expect(await offered(writer, `q=${prefix}`)).toEqual([stranger.id]);
      expect((await offered(writer, 'q=mn')).slice(0, 2).sort()).toEqual([friend.id, teenFriend.id].sort());
      expect(await offered(writer, `q=${teen.username}`)).toEqual([]);
      expect(await offered(teen, `q=${stranger.username}`)).toEqual([]);
    });

    it('finds a friend by the name they go by, without its marks', async () => {
      await pool.query(`UPDATE users SET display_name = 'Şîrîn Baran' WHERE id = $1`, [friend.id]);
      expect(await offered(writer, `q=${encodeURIComponent('sir')}`)).toContain(friend.id);
      expect(await offered(writer, `q=${encodeURIComponent('bar')}`)).toContain(friend.id);
    });

    it('offers only the other person in a chat with somebody under 18', async () => {
      expect(await offered(writer, `with=${teenFriend.id}`)).toEqual([teenFriend.id]);
      expect(await offered(writer, `with=${friend.id}`)).toEqual(expect.arrayContaining([friend.id, teenFriend.id]));
    });
  });
});
