/**
 * Who a Roj is for, end to end against real Postgres: one shared with everyone reaches people who are no friends for its day
 * and no longer, never past a block, an age or a country's rule; who may react and write to it is its owner's to say; and
 * the sign beside a name on the wall and on a profile agrees with what the reader would find.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import type { RojDayAnswer, RojSeenBy, RojSign, RojTray, RojWho } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { queriesDuring } from '../test/query-count.js';
import { rojKit, saying, type RojPersonRef } from '../test/roj.js';
import { befriend, block } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;
const ALL: RojWho = { audience: 'everyone', answers: 'everyone' };

describe.skipIf(!DATABASE_URL)('who a Roj is for (integration)', () => {
  const config = loadConfig({ DATABASE_URL, ...(REDIS_URL ? { REDIS_URL } : {}), NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'rw', 207);
  const { call, person, shared } = kit;
  let author: RojPersonRef;
  let friend: RojPersonRef;
  let stranger: RojPersonRef;
  let teen: RojPersonRef;
  let n = 0;

  const dayOf = async (who: RojPersonRef, whose: RojPersonRef): Promise<RojDayAnswer['day']> => {
    const res = await call(who, 'GET', `/roj/of/${whose.id}`);
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as RojDayAnswer).day;
  };
  const finds = async (who: RojPersonRef): Promise<string[]> => ((await dayOf(who, author))?.items ?? []).map((i) => i.id);
  const react = (who: RojPersonRef, id: string, emoji: string | null = '👍') => call(who, 'PUT', `/roj/${id}/reaction`, { emoji });
  const write = (who: RojPersonRef, id: string) => call(who, 'POST', `/chat/${author.id}/messages`, { body: `Çi xweş e ${++n}`, rojId: id });
  const post = (who: RojPersonRef, over: object = {}) => call(who, 'POST', '/roj', { kind: 'words', ground: 'tea', layers: saying(`Roj baş ${++n}`), ...over });
  const stored = async (id: string) => (await pool.query<RojWho>(`SELECT audience, answers FROM roj_items WHERE id = $1`, [id])).rows[0];

  beforeAll(async () => {
    app = buildApp(config);
    app.decorate('storage', kit.storage);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  beforeEach(async () => {
    n++;
    [author, friend, stranger, teen] = [await person(`au${n}`), await person(`fr${n}`), await person(`st${n}`), await person(`te${n}`, { years: 15 })];
    await befriend(pool, author.id, friend.id);
  });

  afterAll(async () => {
    await kit.clean();
    await pool.end();
    await app.close();
  });

  describe('who sees one', () => {
    it('is everyone where its owner says so, and friends alone otherwise', async () => {
      const own = await shared(author);
      const open = await shared(author, { ageHours: 0.5, who: ALL });
      expect(await finds(friend)).toEqual([own, open]);
      for (const who of [stranger, teen]) expect(await finds(who)).toEqual([open]);
      const day = (await dayOf(stranger, author))!;
      expect(day.user).toMatchObject({ id: author.id, username: author.username });
      expect(day.items[0]).toMatchObject({ seen: false, reaction: null, mayWrite: false });
      expect(day.items[0]).not.toHaveProperty('who');
      // a stranger's day is opened from their face, never pushed among the friends' days
      expect(((await call(stranger, 'GET', '/roj')).json() as RojTray).friends).toEqual([]);
      // one's own is read with the tray
      expect(await dayOf(author, author)).toBeNull();
      expect((await app.inject({ method: 'GET', url: `/roj/of/${author.id}` })).statusCode).toBe(401);
    });

    it('stands in the row of whoever follows its author, with only what everyone may see, until they are muted', async () => {
      await shared(author);
      const open = await shared(author, { ageHours: 0.5, who: ALL });
      const row = async (who: RojPersonRef) => ((await call(who, 'GET', '/roj')).json() as RojTray).friends.map((d) => [d.user.id, d.items.map((i) => i.id)]);
      for (const who of [stranger, teen]) {
        expect((await call(who, 'POST', `/users/${author.id}/follow`)).json()).toEqual({ status: 'following' });
        expect(await row(who)).toEqual([[author.id, [open]]]);
      }
      // being followed opens nothing the other way
      await shared(stranger, { who: ALL });
      expect(await row(author)).toEqual([]);
      expect((await call(stranger, 'PUT', `/me/mutes/${author.id}`, {})).statusCode).toBe(200);
      expect(await row(stranger)).toEqual([]);
    });

    it('is over for everyone with its day, and in a memory for friends alone', async () => {
      const over = await shared(author, { ageHours: 24.01, who: ALL });
      const kept = await call(author, 'POST', '/roj/memories', { title: 'Havîn', items: [over] });
      expect(kept.statusCode, kept.body).toBe(201);
      expect(await finds(stranger)).toEqual([]);
      expect((await react(stranger, over)).statusCode).toBe(404);
      expect((await call(stranger, 'GET', `/users/${author.id}/memories`)).json()).toEqual({ memories: [] });
      expect((await call(friend, 'GET', `/users/${author.id}/memories`)).json().memories).toHaveLength(1);
    });

    it('stops at a block either way, at a guest, and at a suspended or held author', async () => {
      const id = await shared(author, { who: ALL });
      const other = await person(`ot${n}`);
      await block(pool, author.id, stranger.id);
      await block(pool, other.id, author.id);
      for (const who of [stranger, other]) {
        expect(await finds(who)).toEqual([]);
        expect((await react(who, id)).statusCode).toBe(404);
        expect((await call(who, 'POST', '/roj/seen', { ids: [id] })).statusCode).toBe(204);
      }
      expect((await pool.query(`SELECT 1 FROM roj_seen WHERE roj_id = $1`, [id])).rowCount).toBe(0);
      const guest = await person(`gu${n}`);
      await pool.query(`UPDATE users SET guest = true WHERE id = $1`, [guest.id]);
      expect((await call(guest, 'GET', `/roj/of/${author.id}`)).statusCode).toBe(403);
      const reader = await person(`re${n}`);
      expect(await finds(reader)).toEqual([id]);
      await pool.query(`UPDATE users SET held_at = now(), hold_reason = 'possible_return' WHERE id = $1`, [author.id]);
      expect(await finds(reader)).toEqual([]);
      await pool.query(`UPDATE users SET held_at = NULL, hold_reason = NULL, banned_at = now(), banned_until = now() + interval '1 day' WHERE id = $1`, [author.id]);
      expect(await finds(reader)).toEqual([]);
    });

    it('stops where a reader’s country closes posts', async () => {
      const id = await shared(author, { who: ALL });
      expect(await finds(teen)).toEqual([id]);
      await pool.query(`UPDATE users SET seen_country = 'AE' WHERE id = $1`, [teen.id]);
      expect((await call(teen, 'GET', `/roj/of/${author.id}`)).json().code).toBe('CLOSED_HERE');
      await call(teen, 'POST', '/roj/seen', { ids: [id] });
      expect((await react(teen, id)).statusCode).toBeGreaterThanOrEqual(400);
      expect((await pool.query(`SELECT 1 FROM roj_seen WHERE roj_id = $1`, [id])).rowCount).toBe(0);
    });

    it('is refused to anyone not known to be an adult, and closes when an age is put right', async () => {
      const refused = await post(teen, { who: { audience: 'everyone', answers: 'friends' } });
      expect([refused.statusCode, refused.json().code]).toEqual([403, 'ROJ_FRIENDS_ONLY']);
      expect((await pool.query(`SELECT 1 FROM roj_items WHERE author_id = $1`, [teen.id])).rowCount).toBe(0);
      const mine = await post(teen);
      expect((await call(teen, 'PATCH', `/roj/${mine.json().id}`, { who: ALL })).statusCode).toBe(403);
      expect(await stored(mine.json().id)).toEqual({ audience: 'friends', answers: 'friends' });

      const id = await shared(author, { who: ALL });
      expect(await finds(stranger)).toEqual([id]);
      await pool.query(`UPDATE users SET birth_year = extract(year FROM now())::int - 15 WHERE id = $1`, [author.id]);
      expect(await finds(stranger)).toEqual([]);
      expect(await finds(friend)).toEqual([id]);
    });
  });

  describe('who answers one', () => {
    const cases: ReadonlyArray<[who: RojWho, friend: number, stranger: number, teen: number, writes: boolean]> = [
      [ALL, 200, 200, 403, true],
      [{ audience: 'everyone', answers: 'friends' }, 200, 403, 403, true],
      [{ audience: 'everyone', answers: 'nobody' }, 403, 403, 403, false],
      [{ audience: 'friends', answers: 'friends' }, 200, 404, 404, true],
      [{ audience: 'friends', answers: 'nobody' }, 403, 404, 404, false],
    ];
    it.each(cases)('holds for %o', async (who, asFriend, asStranger, asTeen, writes) => {
      const id = await shared(author, { who });
      expect([(await react(friend, id)).statusCode, (await react(stranger, id)).statusCode, (await react(teen, id)).statusCode]).toEqual([asFriend, asStranger, asTeen]);
      expect((await write(friend, id)).statusCode < 300).toBe(writes);
      expect((await write(stranger, id)).statusCode).toBeGreaterThanOrEqual(400);
      // what the reader is told agrees with what the server does
      const item = (await dayOf(friend, author))!.items[0]!;
      expect([item.mayReact !== false, item.mayWrite !== false]).toEqual([asFriend === 200, writes]);
      const theirs = (await dayOf(stranger, author))?.items[0];
      if (theirs) expect([theirs.mayReact !== false, theirs.mayWrite !== false]).toEqual([asStranger === 200, false]);
      const young = (await dayOf(teen, author))?.items[0];
      if (young) expect([young.mayReact, young.mayWrite]).toEqual([false, false]);
    });

    it('says why, and still lets a reader take back what they left', async () => {
      const id = await shared(author, { who: ALL });
      expect((await react(stranger, id)).statusCode).toBe(200);
      expect((await call(author, 'PATCH', `/roj/${id}`, { who: { audience: 'everyone', answers: 'nobody' } })).statusCode).toBe(200);
      const again = await react(stranger, id, '😂');
      expect([again.statusCode, again.json().code]).toEqual([403, 'ROJ_ANSWERS_CLOSED']);
      expect((await dayOf(stranger, author))!.items[0]).toMatchObject({ reaction: '👍', mayReact: false });
      expect((await react(stranger, id, null)).statusCode).toBe(200);
      expect((await dayOf(stranger, author))!.items[0]).toMatchObject({ reaction: null });
    });

    it('names adults who are no friends to its owner, and nothing of anyone younger', async () => {
      const id = await shared(author, { who: ALL });
      await react(stranger, id);
      for (const who of [friend, teen]) await call(who, 'POST', '/roj/seen', { ids: [id] });
      const people = (await call(author, 'GET', `/roj/${id}/seen`)).json().people as RojSeenBy[];
      expect(people.map((p) => p.user.id)).toEqual([stranger.id, friend.id]);
      const own = ((await call(author, 'GET', '/roj')).json() as RojTray).own[0]!;
      expect(own).toMatchObject({ who: ALL, seenBy: 2, reacted: { count: 1 } });
      await befriend(pool, author.id, teen.id);
      expect(((await call(author, 'GET', '/roj')).json() as RojTray).own[0]!.seenBy).toBe(3);
    });
  });

  describe('choosing', () => {
    it('is friends when nothing is said, keeps what is, and settles what cannot be', async () => {
      const plain = await post(author);
      expect(plain.json().who).toEqual({ audience: 'friends', answers: 'friends' });
      const open = await post(author, { who: ALL });
      expect([open.statusCode, open.json().who]).toEqual([201, ALL]);
      const settled = await post(author, { who: { audience: 'friends', answers: 'everyone' } });
      expect(settled.json().who).toEqual({ audience: 'friends', answers: 'friends' });
      expect((await post(author, { who: { audience: 'public', answers: 'friends' } })).statusCode).toBe(400);
    });

    it('is changed by its owner alone, and taken back at once', async () => {
      const id = await shared(author, { who: ALL });
      expect(await finds(stranger)).toEqual([id]);
      const to = { audience: 'friends', answers: 'everyone' };
      for (const who of [friend, stranger]) expect((await call(who, 'PATCH', `/roj/${id}`, { who: to })).statusCode).toBe(404);
      expect((await call(author, 'PATCH', `/roj/${id}`, { who: to })).json()).toEqual({ who: { audience: 'friends', answers: 'friends' } });
      expect(await finds(stranger)).toEqual([]);
      expect(await finds(friend)).toEqual([id]);
    });

    it('may be narrowed under a restriction, and not opened up', async () => {
      const id = await shared(author, { who: ALL });
      await pool.query(
        `INSERT INTO sanctions (user_id, kind, policy, statement, starts_at, ends_at) VALUES ($1, 'post_mute', 'spam', 'x', now(), now() + interval '1 day')`,
        [author.id],
      );
      expect((await call(author, 'PATCH', `/roj/${id}`, { who: { audience: 'friends', answers: 'nobody' } })).statusCode).toBe(200);
      expect((await call(author, 'PATCH', `/roj/${id}`, { who: ALL })).statusCode).toBe(403);
      expect(await stored(id)).toEqual({ audience: 'friends', answers: 'nobody' });
    });

    it('may be narrowed by a held account, and not opened up', async () => {
      const id = await shared(author, { who: ALL });
      await pool.query(`UPDATE users SET held_at = now(), hold_reason = 'possible_return' WHERE id = $1`, [author.id]);
      expect((await call(author, 'PATCH', `/roj/${id}`, { who: { audience: 'friends', answers: 'nobody' } })).statusCode).toBe(200);
      const refused = await call(author, 'PATCH', `/roj/${id}`, { who: { audience: 'friends', answers: 'friends' } });
      expect([refused.statusCode, refused.json().code]).toEqual([403, 'ACCOUNT_HELD']);
      expect(await stored(id)).toEqual({ audience: 'friends', answers: 'nobody' });
    });

    it('may be narrowed by a teen whose parent switched posts off, and not opened up', async () => {
      const id = await shared(teen);
      await pool.query(`INSERT INTO parental_links (parent_id, teen_id) VALUES ($1, $2)`, [author.id, teen.id]);
      await pool.query(`INSERT INTO parental_controls (teen_id, posts) VALUES ($1, false)`, [teen.id]);
      expect((await call(teen, 'PATCH', `/roj/${id}`, { who: { audience: 'friends', answers: 'nobody' } })).statusCode).toBe(200);
      const refused = await call(teen, 'PATCH', `/roj/${id}`, { who: { audience: 'friends', answers: 'friends' } });
      expect([refused.statusCode, refused.json().code]).toEqual([403, 'PARENTAL_BLOCKED']);
      expect(await stored(id)).toEqual({ audience: 'friends', answers: 'nobody' });
    });
  });

  describe('the sign beside a name', () => {
    const profileSign = async (who: RojPersonRef | null): Promise<RojSign | undefined> => {
      const res = who ? await call(who, 'GET', `/users/${author.id}`) : await app.inject({ method: 'GET', url: `/users/${author.id}`, remoteAddress: kit.ip() });
      return res.json().day;
    };

    it('is on a profile for whoever would find a day there, and says whether it is new to them', async () => {
      await shared(author, { ageHours: 2 });
      expect(await profileSign(friend)).toMatchObject({ fresh: true });
      for (const who of [stranger, author, null]) expect(await profileSign(who)).toBeUndefined();
      const id = await shared(author, { ageHours: 1, who: ALL });
      const until = (await pool.query<{ at: Date }>(`SELECT expires_at AS at FROM roj_items WHERE id = $1`, [id])).rows[0]!.at.getTime();
      const sign = (await profileSign(stranger))!;
      expect([Date.parse(sign.until), sign.fresh]).toEqual([until, true]);
      expect(await profileSign(null)).toBeUndefined();
      await call(stranger, 'POST', '/roj/seen', { ids: [id] });
      expect(await profileSign(stranger)).toMatchObject({ fresh: false });
      // the friend has another they have not seen
      await call(friend, 'POST', '/roj/seen', { ids: [id] });
      expect(await profileSign(friend)).toMatchObject({ fresh: true });
    });

    it('is on the wall and on the post’s page, read with the names already read there', async () => {
      const made = await call(author, 'POST', '/library/posts', { type: 'gotin', body: 'Silav ji her kesî re', publish: true });
      expect(made.statusCode, made.body).toBe(201);
      const postId = made.json().id as string;
      const wall = (who: RojPersonRef) => call(who, 'GET', '/feed?sort=newest&limit=20');
      const reads = async () => (await queriesDuring(app.db, () => wall(stranger))).statements.length;
      const before = await reads();
      const id = await shared(author, { who: ALL });
      expect(await reads()).toBe(before);
      const onWall = async (who: RojPersonRef) => (await wall(who)).json().items.find((i: { id: string }) => i.id === postId).author.day;
      expect(await onWall(stranger)).toMatchObject({ fresh: true });
      expect((await call(stranger, 'GET', `/library/posts/${postId}`)).json().author.day).toMatchObject({ fresh: true });
      await call(author, 'PATCH', `/roj/${id}`, { who: { audience: 'friends', answers: 'friends' } });
      expect(await onWall(stranger)).toBeUndefined();
      expect(await onWall(friend)).toMatchObject({ fresh: true });
    });
  });
});
