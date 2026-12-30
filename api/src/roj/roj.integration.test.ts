/**
 * Who sees whose day, end to end against real Postgres: the tray for a friend, a stranger, someone blocked, a suspended
 * or held author, a minor and a country that closes this; sharing with its checks and its day's cap; who opened one and
 * how they reacted, for its owner alone.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { ROJ_PER_DAY_MAX, type RojSeenBy, type RojTray } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { ContentRepository } from '../content/repository.js';
import { GdprService } from '../gdpr/service.js';
import { linkParent } from '../test/parental.js';
import { queriesDuring } from '../test/query-count.js';
import { rojKit, saying, type RojPersonRef } from '../test/roj.js';
import { befriend, block } from '../test/social.js';
import { RojService } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

describe.skipIf(!DATABASE_URL)('Roj between friends (integration)', () => {
  const config = loadConfig({ DATABASE_URL, ...(REDIS_URL ? { REDIS_URL } : {}), NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'rj', 201);
  const { call, person, picture, shared, storage } = kit;
  let me: RojPersonRef;
  let friend: RojPersonRef;
  let stranger: RojPersonRef;
  let n = 0;

  const tray = async (who: RojPersonRef): Promise<RojTray> => {
    const res = await call(who, 'GET', '/roj');
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as RojTray;
  };
  /** The ids `who` finds in a friend's day, across every friend. */
  const sees = async (who: RojPersonRef): Promise<string[]> => (await tray(who)).friends.flatMap((d) => d.items.map((i) => i.id));
  /** Every door to one Roj that is somebody else's: all must agree on whether it is there. */
  const doors = async (who: RojPersonRef, author: RojPersonRef, id: string): Promise<boolean[]> => {
    const inTray = (await sees(who)).includes(id);
    const reacted = (await call(who, 'PUT', `/roj/${id}/reaction`, { emoji: '👍' })).statusCode === 200;
    await pool.query(`DELETE FROM roj_seen WHERE roj_id = $1 AND viewer_id = $2`, [id, who.id]);
    expect((await call(who, 'POST', '/roj/seen', { ids: [id] })).statusCode).toBe(204);
    const seen = ((await pool.query(`SELECT 1 FROM roj_seen WHERE roj_id = $1 AND viewer_id = $2`, [id, who.id])).rowCount ?? 0) > 0;
    const reported = (await call(who, 'POST', '/reports', { targetType: 'roj', targetId: id, category: 'spam' })).statusCode < 300;
    const answered = (await call(who, 'POST', `/chat/${author.id}/messages`, { body: `Çi xweş e ${++n}`, rojId: id })).json().roj?.open === true;
    return [inTray, reacted, seen, reported, answered];
  };
  const OPEN = [true, true, true, true, true];
  const CLOSED = [false, false, false, false, false];

  beforeAll(async () => {
    app = buildApp(config);
    app.decorate('storage', storage);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  beforeEach(async () => {
    n++;
    [me, friend, stranger] = [await person(`me${n}`), await person(`fr${n}`), await person(`st${n}`)];
    await befriend(pool, me.id, friend.id);
  });

  afterAll(async () => {
    await kit.clean();
    await pool.end();
    await app.close();
  });

  describe('the tray', () => {
    it('holds the reader’s own day and their friends’, whoever has something new first, each oldest first', async () => {
      const second = await person(`sec${n}`);
      const third = await person(`thi${n}`);
      for (const p of [second, third]) await befriend(pool, me.id, p.id);
      const own = await shared(me, { ageHours: 5 });
      const older = await shared(friend, { ageHours: 3 });
      const newer = await shared(friend, { ageHours: 1 });
      const all = await shared(second, { ageHours: 0.5 });
      const long = await shared(third, { ageHours: 10 });
      await call(me, 'POST', '/roj/seen', { ids: [all, older] });

      const got = await tray(me);
      expect(got.own.map((i) => i.id)).toEqual([own]);
      expect(got.own[0]).toMatchObject({ kind: 'words', ground: 'tea', picture: null, face: null, seen: true, reaction: null, seenBy: 0, reacted: { count: 0, latest: [] } });
      expect(got.own[0]).not.toHaveProperty('checking');
      // the friend with one new comes first, then the other with something new, then the one all seen though newest
      expect(got.friends.map((d) => d.user.id)).toEqual([friend.id, third.id, second.id]);
      expect(got.friends[0]!.items.map((i) => [i.id, i.seen])).toEqual([[older, true], [newer, false]]);
      expect(got.friends[0]!.user).toEqual({ id: friend.id, username: friend.username, displayName: null, avatarUrl: expect.stringContaining('avatars') });
      expect(got.friends[1]!.items.map((i) => i.id)).toEqual([long]);
      // who opened one, and how many, is its owner's to know
      expect(got.friends[0]!.items[0]).not.toHaveProperty('seenBy');
    });

    it('is one statement beside the session read, for one friend as for eight', async () => {
      const shared1 = await person(`q1${n}`);
      await befriend(pool, shared1.id, friend.id);
      await shared(friend, { pictures: [await picture(friend)] });
      for (let i = 0; i < 8; i++) {
        const f = await person(`q${i}x${n}`);
        await befriend(pool, me.id, f.id);
        await shared(f, { pictures: [await picture(f), await picture(f)] });
        await shared(f);
      }
      const reads = async (who: RojPersonRef) => {
        await tray(who);
        const run = await queriesDuring(app.db, () => tray(who));
        return run.statements.filter((sql) => sql.includes('roj_items'));
      };
      expect(await reads(shared1)).toHaveLength(1);
      expect(await reads(me)).toHaveLength(1);
      expect((await tray(me)).friends).toHaveLength(9);
    });

    it('leaves out a friend the reader muted, who still has the friendship', async () => {
      const id = await shared(friend);
      await pool.query(`INSERT INTO muted_users (user_id, muted_id) VALUES ($1, $2)`, [me.id, friend.id]);
      expect(await sees(me)).toEqual([]);
      expect((await call(me, 'PUT', `/roj/${id}/reaction`, { emoji: '👍' })).statusCode).toBe(200);
    });
  });

  describe('who sees one', () => {
    it('is open to a friend through every door, and shut to a stranger through each', async () => {
      const id = await shared(friend);
      expect(await doors(me, friend, id)).toEqual(OPEN);
      expect(await doors(stranger, friend, id)).toEqual(CLOSED);
    });

    it('is shut once its day is over', async () => {
      expect(await doors(me, friend, await shared(friend, { ageHours: 24.01 }))).toEqual(CLOSED);
      expect(await doors(me, friend, await shared(friend, { ageHours: 23.9 }))).toEqual(OPEN);
    });

    it('is read one by one for Home, in the order asked for, only while it is open to the reader', async () => {
      const service = new RojService(pool, { pictures: { ownerLinks: async () => new Map() } } as unknown as ConstructorParameters<typeof RojService>[1]);
      const EVERYBODY = { audience: 'everyone', answers: 'everyone' } as const;
      const some = async (who: RojPersonRef, ids: string[]) => (await service.some(who.id, ids, (key) => key)).map((d) => [d.user.id, d.item.id]);
      const [open, friends, over] = [await shared(friend, { who: EVERYBODY }), await shared(friend), await shared(friend, { ageHours: 24.01, who: EVERYBODY })];
      const mine = await shared(me, { who: EVERYBODY });
      expect(await some(stranger, [mine, friends, over, open])).toEqual([[me.id, mine], [friend.id, open]]);
      expect(await some(me, [open, friends, mine])).toEqual([[friend.id, open], [friend.id, friends]]);
      await block(pool, friend.id, stranger.id);
      expect(await some(stranger, [mine, open])).toEqual([[me.id, mine]]);
      expect(await some(stranger, [])).toEqual([]);
    });

    it('is shut across a block either way, and to someone only asked to be a friend', async () => {
      const id = await shared(friend);
      await block(pool, me.id, friend.id);
      expect((await doors(me, friend, id)).slice(0, 4)).toEqual(CLOSED.slice(0, 4));
      // a block without the friendship's end, as a race could leave it, still shuts it
      await befriend(pool, me.id, friend.id);
      expect((await doors(me, friend, id)).slice(0, 4)).toEqual(CLOSED.slice(0, 4));
      const theirs = await shared(me);
      expect((await doors(friend, me, theirs)).slice(0, 4)).toEqual(CLOSED.slice(0, 4));

      const other = await shared(stranger);
      const [lo, hi] = [me.id, stranger.id].sort();
      await pool.query(`INSERT INTO friendships (user_lo, user_hi, status, requested_by) VALUES ($1, $2, 'pending', $3)`, [lo, hi, stranger.id]);
      expect(await doors(me, stranger, other)).toEqual(CLOSED);
    });

    it('is shut while its author is suspended, held or gone, and while it is held or taken down itself', async () => {
      const id = await shared(friend);
      const after = async (sql: string) => {
        await pool.query(sql, [friend.id]);
        return doors(me, friend, id);
      };
      expect(await after(`UPDATE users SET banned_at = now(), banned_until = now() + interval '1 day' WHERE id = $1`)).toEqual(CLOSED);
      expect(await after(`UPDATE users SET banned_at = NULL, banned_until = NULL, held_at = now(), hold_reason = 'possible_return' WHERE id = $1`)).toEqual(CLOSED);
      expect(await after(`UPDATE users SET held_at = NULL, hold_reason = NULL, deleted_at = now() WHERE id = $1`)).toEqual(CLOSED);
      expect(await after(`UPDATE users SET deleted_at = NULL WHERE id = $1`)).toEqual(OPEN);
      expect(await doors(me, friend, await shared(friend, { status: 'held' }))).toEqual(CLOSED);
      expect(await doors(me, friend, await shared(friend, { status: 'removed' }))).toEqual(CLOSED);
    });

    it('is shut by a held picture even where the row says it is up, and its owner alone sees that one, being checked', async () => {
      const clear = await picture(friend);
      const held = await picture(friend, 'held');
      const id = await shared(friend, { pictures: [clear, held] });
      expect(await doors(me, friend, id)).toEqual(CLOSED);
      const [own] = (await tray(friend)).own;
      expect(own).toMatchObject({ id, kind: 'rubiru', checking: true, picture: `https://cdn.test/${clear}` });
      expect(own!.face).toMatch(/^https:\/\/signed\.test\/evidence\//);
      // nothing anyone else is answered names either picture
      expect(JSON.stringify(await tray(me))).not.toContain(held);
    });

    it('lets a minor’s friends see theirs, and nobody where a country closes it, on either side', async () => {
      const teen = await person(`teen${n}`, { years: 15 });
      await befriend(pool, teen.id, me.id);
      const theirs = await shared(teen);
      expect(await doors(me, teen, theirs)).toEqual(OPEN);
      const own = await shared(me);
      expect((await doors(teen, me, own)).slice(0, 3)).toEqual(OPEN.slice(0, 3));
      await pool.query(`UPDATE users SET seen_country = 'AE' WHERE id = $1`, [teen.id]);
      expect((await doors(me, teen, theirs)).slice(0, 4)).toEqual(CLOSED.slice(0, 4));
      expect((await call(teen, 'GET', '/roj')).json().code).toBe('CLOSED_HERE');
    });

    it('shows a teen nothing while their parent has posts switched off, and refuses them sharing', async () => {
      const teen = await person(`off${n}`, { years: 15 });
      const parent = await person(`par${n}`);
      await befriend(pool, teen.id, friend.id);
      await linkParent(pool, parent.id, teen.id);
      const id = await shared(friend);
      expect(await sees(teen)).toEqual([id]);
      await pool.query(`UPDATE parental_controls SET posts = false WHERE teen_id = $1`, [teen.id]);
      for (const [method, url, body] of [
        ['GET', '/roj'], ['GET', '/roj/kept'], ['GET', `/users/${friend.id}/memories`], ['POST', '/roj/seen', { ids: [id] }],
        ['POST', '/roj', { kind: 'words', ground: 'tea', layers: saying('Silav') }], ['PUT', `/roj/${id}/reaction`, { emoji: '👍' }],
      ] as const) {
        const res = await call(teen, method, url, body);
        expect([res.statusCode, res.json().code], url).toEqual([403, 'PARENTAL_BLOCKED']);
      }
    });

    it('is closed to guests and children, and to someone who has not said when they were born for writing', async () => {
      const guest = await app.inject({ method: 'POST', url: '/auth/guest', payload: {}, headers: { 'x-device-id': `rj-device-${kit.suffix}${n}` }, remoteAddress: kit.ip() });
      const token = guest.json().tokens.accessToken as string;
      kit.ids.push(guest.json().user.id);
      expect((await call({ token }, 'GET', '/roj')).statusCode).toBe(403);
      expect((await call({ token }, 'POST', '/roj', { kind: 'words', ground: 'tea', layers: saying('Silav') })).statusCode).toBe(403);

      const child = await person(`kid${n}`, { years: 8 });
      await pool.query(`UPDATE users SET kind = 'child' WHERE id = $1`, [child.id]);
      await pool.query(`INSERT INTO child_profiles (user_id, parent_id, consent_version, consented_at) VALUES ($1, $2, '1', now())`, [child.id, me.id]);
      for (const url of ['/roj', '/roj/kept', `/users/${me.id}/memories`]) expect((await call(child, 'GET', url)).statusCode, url).toBe(403);

      await pool.query(`UPDATE users SET birth_year = NULL, birth_month = NULL WHERE id = $1`, [me.id]);
      expect((await call(me, 'POST', '/roj', { kind: 'words', ground: 'tea', layers: saying('Silav') })).json().code).toBe('BIRTH_DATE_REQUIRED');
    });
  });

  describe('sharing one', () => {
    const post = (who: RojPersonRef, body: unknown) => call(who, 'POST', '/roj', body);

    it('shares a photo, a Rûbirû and words, each for twenty-four hours, and keeps only the layers it knows', async () => {
      const [a, b, c] = [await picture(me), await picture(me), await picture(me)];
      const layers = { ...saying('  Roj   baş '), word: { id: 'tea', x: 5000, y: 100 }, sneaky: '<script>' };
      const photo = await post(me, { kind: 'photo', pictureKey: a, layers });
      expect(photo.statusCode, photo.body).toBe(201);
      expect(photo.json()).toMatchObject({ kind: 'photo', picture: `https://cdn.test/${a}`, face: null, ground: null, seen: true, reaction: null, seenBy: 0, reacted: { count: 0, latest: [] } });
      expect(photo.json().layers.texts[0].text).toBe('Roj baş');
      expect(photo.json().layers.word).toEqual({ id: 'tea', x: 1000, y: 100 });
      expect(photo.json().layers).not.toHaveProperty('sneaky');
      expect(Date.parse(photo.json().expiresAt) - Date.parse(photo.json().createdAt)).toBe(24 * 3_600_000);

      const rubiru = await post(me, { kind: 'rubiru', pictureKey: b, faceKey: c });
      expect(rubiru.json()).toMatchObject({ kind: 'rubiru', picture: `https://cdn.test/${b}`, face: `https://cdn.test/${c}` });
      const words = await post(me, { kind: 'words', ground: 'dawn', layers: saying('Silav hevalno') });
      expect(words.json()).toMatchObject({ kind: 'words', ground: 'dawn', picture: null });
      expect((await tray(friend)).friends[0]!.items.map((i) => i.id)).toEqual([photo.json().id, rubiru.json().id, words.json().id]);
      for (const key of [a, b, c]) expect((await kit.upload(key))!.confirmed).toBe(true);
      // and nobody is told
      expect((await pool.query(`SELECT 1 FROM notifications WHERE user_id = $1`, [friend.id])).rowCount).toBe(0);
      expect((await pool.query(`SELECT 1 FROM activity_events WHERE actor_id = $1`, [me.id])).rowCount).toBe(0);
    });

    it('shares a card only of what its author finished or grew, written from the server’s own records', async () => {
      const repo = new ContentRepository(pool);
      const course = await repo.createCourse({ slug: `rj-${randomUUID()}`, titleKu: 'K', titleEn: 'Cards' });
      await repo.createUnit(course, 1, 'Yek', 'One');
      const unit = await repo.createUnit(course, 2, 'Çay û nan', 'Tea and bread');
      const skill = await repo.createSkill(unit, 1, 'B', 'Basics');
      const [first, second] = [await repo.createLesson(skill, 1, 'Çay, nan, av', 'Tea, bread, water'), await repo.createLesson(skill, 2, 'Li malê', 'At home')];
      for (const id of [first!, second!]) await repo.publishLesson(id);
      const finish = (lesson: string) =>
        pool.query(`INSERT INTO lesson_sessions (user_id, lesson_id, total_count, expires_at, completed_at) VALUES ($1, $2, 1, now() + interval '1 hour', now())`, [me.id, lesson]);
      const card = (of: string, id?: string) => post(me, { kind: 'card', card: { of, id } });
      const refused = async (of: string, id?: string) => {
        const res = await card(of, id);
        expect(res.statusCode, res.body).toBe(422);
        expect([res.json().code, res.json().details]).toEqual(['INVALID_ROJ', { problem: 'card' }]);
      };

      await refused('lesson', first!);
      await finish(first!);
      const lesson = await card('lesson', first!);
      expect(lesson.statusCode, lesson.body).toBe(201);
      expect(lesson.json()).toMatchObject({ kind: 'card', picture: null, ground: null, card: { of: 'lesson', unit: 1, title: 'Çay, nan, av', garden: null } });

      for (const [of, id] of [['chapter', unit], ['road', undefined], ['garden', undefined], ['lesson', undefined], ['lesson', second!], ['chapter', first!]] as const) await refused(of, id);
      await finish(second!);
      expect((await card('chapter', unit)).json().card).toEqual({ of: 'chapter', unit: 1, title: 'Çay û nan', garden: null });

      await pool.query(`INSERT INTO gardens (user_id) VALUES ($1)`, [me.id]);
      const garden = (await card('garden')).json().card;
      expect(garden).toMatchObject({ of: 'garden', title: null, garden: { level: 1, things: [] } });
      // what a friend gets is what was shared, however the garden has changed since
      await pool.query(`UPDATE gardens SET level = 2 WHERE user_id = $1`, [me.id]);
      expect((await tray(friend)).friends[0]!.items.map((i) => [i.card!.of, i.card!.garden?.level])).toEqual([['lesson', undefined], ['chapter', undefined], ['garden', 1]]);
    });

    it('shares a photo with a page of words, whose words are checked, reported and handed over as any others', async () => {
      const page = (text: string, over: object = {}) => ({ texts: [], stickers: [], word: null, corner: 'bottom-right', page: { text, ground: 'dawn', font: 'book', ...over } });
      const made = await post(me, { kind: 'photo', pictureKey: await picture(me), layers: page('  Roj baş,\n hevalno! ', { first: true, sneaky: 1 }) });
      expect(made.statusCode, made.body).toBe(201);
      const kept = { text: 'Roj baş,\nhevalno!', ground: 'dawn', font: 'book', first: true };
      const [theirs] = (await tray(friend)).friends[0]!.items;
      expect(theirs!.layers).toEqual({ texts: [], stickers: [], word: null, corner: 'bottom-right', page: kept });

      for (const [text, code] of [['you fuck', 'TEXT_NOT_ALLOWED'], ['Binivîse rojda@example.com', 'ROJ_CONTACT'], ['a'.repeat(281), 'INVALID_ROJ']] as const) {
        expect((await post(me, { kind: 'photo', pictureKey: await picture(me), layers: page(text) })).json().code, text.slice(0, 20)).toBe(code);
      }

      expect((await call(friend, 'POST', '/reports', { targetType: 'roj', targetId: made.json().id, category: 'spam' })).statusCode).toBeLessThan(300);
      const cases = await pool.query<{ evidence: object }>(`SELECT evidence FROM moderation_cases WHERE target_type = 'roj' AND target_id = $1`, [made.json().id]);
      expect(JSON.stringify(cases.rows[0]!.evidence)).toContain(JSON.stringify(kept.text).slice(1, -1));
      expect(await new GdprService(pool, { storage }).buildExport(me.id)).toMatchObject({ roj: { shared: [{ kind: 'photo', layers: { page: kept } }] } });
    });

    it('refuses a shape that is none, saying what is wrong, and counts nothing for it', async () => {
      const [a, b] = [await picture(me), await picture(me)];
      for (const [body, problem] of [
        [{ kind: 'photo' }, 'pictures'],
        [{ kind: 'photo', pictureKey: a, faceKey: b }, 'pictures'],
        [{ kind: 'photo', pictureKey: a, ground: 'tea' }, 'ground'],
        [{ kind: 'rubiru', pictureKey: a }, 'pictures'],
        [{ kind: 'rubiru', pictureKey: a, faceKey: a }, 'pictures'],
        [{ kind: 'words', ground: 'tea', pictureKey: a, layers: saying('Silav') }, 'pictures'],
        [{ kind: 'words', layers: saying('Silav') }, 'ground'],
        [{ kind: 'words', ground: 'lava', layers: saying('Silav') }, 'ground'],
        [{ kind: 'words', ground: 'tea' }, 'empty'],
        [{ kind: 'words', ground: 'tea', layers: 'Silav' }, 'shape'],
        [{ kind: 'words', ground: 'tea', layers: saying('a'.repeat(201)) }, 'text'],
      ] as const) {
        const res = await post(me, body);
        expect([res.statusCode, res.json().code, res.json().details?.problem], JSON.stringify(body)).toEqual([422, 'INVALID_ROJ', problem]);
      }
      expect((await pool.query(`SELECT 1 FROM roj_day_counts WHERE user_id = $1`, [me.id])).rowCount).toBe(0);
      expect((await post(me, { kind: 'film' })).statusCode).toBe(400);
    });

    it('takes only pictures its author uploaded and has not used', async () => {
      const theirs = await picture(friend);
      expect((await post(me, { kind: 'photo', pictureKey: theirs })).json().code).toBe('INVALID_MEDIA');
      const mine = await picture(me);
      const fresh = await picture(me);
      expect((await post(me, { kind: 'photo', pictureKey: mine })).statusCode).toBe(201);
      const again = await post(me, { kind: 'rubiru', pictureKey: fresh, faceKey: mine });
      expect([again.statusCode, again.json().code]).toEqual([409, 'MEDIA_IN_USE']);
      expect((await kit.upload(fresh))!.confirmed).toBe(false);
      // nor can one that is on a Roj go on a post
      const post2 = await call(me, 'POST', '/images', { imageMediaId: mine });
      expect(post2.json().code).toBe('MEDIA_IN_USE');
    });

    it('gives one upload to one of two sharing it at once', async () => {
      const key = await picture(me);
      const both = await Promise.all([post(me, { kind: 'photo', pictureKey: key }), post(me, { kind: 'photo', pictureKey: key })]);
      expect(both.map((r) => r.statusCode).sort()).toEqual([201, 409]);
      expect((await pool.query(`SELECT made FROM roj_day_counts WHERE user_id = $1`, [me.id])).rows).toEqual([{ made: 1 }]);
    });

    it(`shares at most ${ROJ_PER_DAY_MAX} a day, and deleting one makes no room`, async () => {
      const first = await post(me, { kind: 'words', ground: 'tea', layers: saying('Yek') });
      await pool.query(`UPDATE roj_day_counts SET made = $2 WHERE user_id = $1`, [me.id, ROJ_PER_DAY_MAX - 1]);
      expect((await post(me, { kind: 'words', ground: 'tea', layers: saying('Bîst') })).statusCode).toBe(201);
      expect((await call(me, 'DELETE', `/roj/${first.json().id}`)).statusCode).toBe(204);
      const over = await post(me, { kind: 'words', ground: 'tea', layers: saying('Bîst û yek') });
      expect([over.statusCode, over.json().code]).toEqual([429, 'LIMIT_REACHED']);
      expect(over.json().details).toMatchObject({ limit: 'roj_per_day', max: ROJ_PER_DAY_MAX });
      // yesterday's count is not today's
      await pool.query(`UPDATE roj_day_counts SET day = day - 1 WHERE user_id = $1`, [me.id]);
      expect((await post(me, { kind: 'words', ground: 'tea', layers: saying('Sibe') })).statusCode).toBe(201);
    });

    it.skipIf(!REDIS_URL)('holds a new account to six an hour', async () => {
      const fresh = await person(`new${n}`, { newAccount: true });
      const words = ['Yek', 'Du', 'Sê', 'Çar', 'Pênc', 'Şeş', 'Heft'];
      const codes: number[] = [];
      for (const w of words) codes.push((await post(fresh, { kind: 'words', ground: 'sky', layers: saying(w) })).statusCode);
      expect(codes).toEqual([201, 201, 201, 201, 201, 201, 429]);
    });

    it('refuses contact details for everyone, showing a moderator when someone under 18 could have read them', async () => {
      const flags = async () => (await pool.query(`SELECT content_type FROM moderation_flags WHERE author_id = $1`, [me.id])).rows;
      const body = { kind: 'words', ground: 'tea', layers: saying('Binivîse rojda@example.com') };
      expect([(await post(me, body)).statusCode, (await post(me, body)).json().code]).toEqual([422, 'ROJ_CONTACT']);
      expect(await flags()).toEqual([]);
      const teen = await person(`ct${n}`, { years: 14 });
      await befriend(pool, me.id, teen.id);
      expect((await post(me, { ...body, layers: saying('Binivîse zara@example.com') })).json().code).toBe('ROJ_CONTACT');
      expect(await flags()).toEqual([{ content_type: 'roj' }]);
      expect((await pool.query(`SELECT 1 FROM roj_items WHERE author_id = $1`, [me.id])).rowCount).toBe(0);
    });

    it('refuses a listed word, and someone muted or restricted', async () => {
      expect((await post(me, { kind: 'words', ground: 'tea', layers: saying('you fuck') })).json().code).toBe('TEXT_NOT_ALLOWED');
      const restrict = (kind: string) =>
        pool.query(
          `INSERT INTO sanctions (user_id, kind, policy, statement, starts_at, ends_at) VALUES ($1, $2, 'spam', 'x', now(), now() + interval '1 day')`,
          [me.id, kind],
        );
      await restrict('feature_limit');
      expect((await post(me, { kind: 'photo', pictureKey: await picture(me) })).json().code).toBe('MUTED');
      expect((await post(me, { kind: 'words', ground: 'tea', layers: saying('Bê wêne') })).statusCode).toBe(201);
      await restrict('post_mute');
      expect((await post(me, { kind: 'words', ground: 'tea', layers: saying('Bê deng') })).json().code).toBe('MUTED');
    });
  });

  describe('who opened one', () => {
    it('marks what was opened once, in one go, passing over what is not the reader’s to open', async () => {
      const [a, b] = [await shared(friend), await shared(friend)];
      const notMine = await shared(stranger);
      const own = await shared(me);
      const ids = [a, b, notMine, own, randomUUID()];
      expect((await call(me, 'POST', '/roj/seen', { ids })).statusCode).toBe(204);
      const first = await pool.query(`SELECT roj_id, seen_at FROM roj_seen WHERE viewer_id = $1 ORDER BY roj_id`, [me.id]);
      expect(first.rows.map((r) => r.roj_id)).toEqual([a, b].sort());
      expect((await call(me, 'POST', '/roj/seen', { ids })).statusCode).toBe(204);
      expect((await pool.query(`SELECT roj_id, seen_at FROM roj_seen WHERE viewer_id = $1 ORDER BY roj_id`, [me.id])).rows).toEqual(first.rows);
      expect((await call(me, 'POST', '/roj/seen', { ids: [] })).statusCode).toBe(400);
      expect((await call(me, 'POST', '/roj/seen', { ids: Array.from({ length: 51 }, () => randomUUID()) })).statusCode).toBe(400);
    });

    it('keeps one reaction a person, which counts as opening it, and takes it off again', async () => {
      const id = await shared(friend);
      const alone = { reactionFace: null, checking: false, kept: null };
      expect((await call(me, 'PUT', `/roj/${id}/reaction`, { emoji: '😍' })).json()).toEqual({ reaction: '😍', ...alone });
      expect((await call(me, 'PUT', `/roj/${id}/reaction`, { emoji: '😂' })).json()).toEqual({ reaction: '😂', ...alone });
      expect((await tray(me)).friends[0]!.items[0]).toMatchObject({ seen: true, reaction: '😂' });
      expect((await call(me, 'PUT', `/roj/${id}/reaction`, { emoji: null })).json()).toEqual({ reaction: null, ...alone });
      expect((await tray(me)).friends[0]!.items[0]).toMatchObject({ seen: true, reaction: null });
      for (const emoji of ['🔥', '❤️', '✌']) expect((await call(me, 'PUT', `/roj/${id}/reaction`, { emoji })).statusCode, emoji).toBe(400);
      // one's own is not reacted to
      expect((await call(friend, 'PUT', `/roj/${id}/reaction`, { emoji: '😍' })).statusCode).toBe(404);
    });

    it('tells its owner alone who did, without anyone blocked, suspended or gone', async () => {
      const id = await shared(friend, { ageHours: 2 });
      const more = [await person(`v1${n}`), await person(`v2${n}`), await person(`v3${n}`), await person(`v4${n}`)];
      for (const p of more) await befriend(pool, p.id, friend.id);
      await call(me, 'PUT', `/roj/${id}/reaction`, { emoji: '✌️' });
      for (const p of more) await call(p, 'POST', '/roj/seen', { ids: [id] });
      await pool.query(`UPDATE users SET banned_at = now(), banned_until = now() + interval '1 day' WHERE id = $1`, [more[1]!.id]);
      await block(pool, more[2]!.id, friend.id);
      await pool.query(`UPDATE users SET deleted_at = now() WHERE id = $1`, [more[3]!.id]);
      const res = await call(friend, 'GET', `/roj/${id}/seen`);
      // whoever reacted stands before whoever only looked
      expect((res.json().people as RojSeenBy[]).map((p) => [p.user.id, p.reacted])).toEqual([[me.id, { reaction: '✌️', face: null, faceId: null }], [more[0]!.id, null]]);
      expect((await tray(friend)).own[0]).toMatchObject({ seenBy: 2, reacted: { count: 1, latest: [{ reaction: '✌️', face: null, faceId: null }] } });
      for (const p of [me, stranger]) expect((await call(p, 'GET', `/roj/${id}/seen`)).statusCode).toBe(404);
    });

    it('tells an owner under 18 who answered, never who only looked or how many', async () => {
      const id = await shared(friend, { ageHours: 2 });
      const looked = await person(`lk${n}`);
      await befriend(pool, looked.id, friend.id);
      await call(looked, 'POST', '/roj/seen', { ids: [id] });
      await call(me, 'PUT', `/roj/${id}/reaction`, { emoji: '👍' });
      await pool.query(`UPDATE users SET birth_year = extract(year FROM now())::int - 15, birth_month = 1 WHERE id = $1`, [friend.id]);
      expect(((await call(friend, 'GET', `/roj/${id}/seen`)).json().people as RojSeenBy[]).map((p) => p.user.id)).toEqual([me.id]);
      const [own] = (await tray(friend)).own;
      expect(own).not.toHaveProperty('seenBy');
      expect(own).toMatchObject({ reacted: { count: 1 } });
    });
  });
});
