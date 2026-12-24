/**
 * Faces to react with, end to end against real Postgres with an in-memory bucket and a stub checker: kept and used again,
 * taken again, taken for one day, deleted by their person and taken off by the owner of the day; who gets to see one; and
 * what checks, reports, bans, exports and erasure do with them. A picture nothing shows any more never stays public.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import sharp from 'sharp';
import {
  ROJ_MARKS,
  ROJ_REACTIONS,
  type NewRojReaction,
  type PictureCaseList,
  type RojFace,
  type RojItem,
  type RojMemory,
  type RojReacted,
  type RojReaction,
  type RojReactionPut,
  type RojSeenBy,
  type RojTray,
} from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { GdprService } from '../gdpr/service.js';
import { MediaService } from '../media/service.js';
import { StubImageScanner } from '../moderation/image-scanner.js';
import { runPicturePublishing } from '../moderation/picture-release.js';
import { evidenceObjectKey } from '../moderation/pseudonym.js';
import { purgeDue, settleTakedowns, takedownsToSettle } from '../moderation/takedown.js';
import { inTransaction } from '../moderation/tx.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';
import { rojKit, type RojPersonRef } from '../test/roj.js';
import { befriend, block } from '../test/social.js';
import { deleteEndedRoj } from './cleanup.js';

const DATABASE_URL = process.env.DATABASE_URL;
const url = (key: string): string => `https://cdn.test/${key}`;
const EMOJI = (reaction: RojReacted['reaction']): RojReacted => ({ reaction, face: null, faceId: null });

describe.skipIf(!DATABASE_URL)('faces to react with (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const stub = new StubImageScanner();
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'rf', 205);
  const staffKit = moderationKit(() => app, () => pool, 'rfs', 206);
  const { call, picture, shared, storage } = kit;
  let admin: Person;
  let second: Person;
  let n = 0;

  /** The owner of a day, and a friend of theirs who reacts. */
  const pair = async (): Promise<[RojPersonRef, RojPersonRef]> => {
    n++;
    const two: [RojPersonRef, RojPersonRef] = [await kit.person(`a${n}`), await kit.person(`b${n}`)];
    await befriend(pool, two[0].id, two[1].id);
    return two;
  };
  const put = (who: RojPersonRef, id: string, body: NewRojReaction) => call(who, 'PUT', `/roj/${id}/reaction`, body);
  const react = async (who: RojPersonRef, id: string, body: NewRojReaction): Promise<RojReactionPut> => {
    const res = await put(who, id, body);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as RojReactionPut;
  };
  const faces = async (who: RojPersonRef): Promise<RojFace[]> => (await call(who, 'GET', '/roj/faces')).json().faces;
  const people = async (owner: RojPersonRef, id: string): Promise<RojSeenBy[]> => (await call(owner, 'GET', `/roj/${id}/seen`)).json().people;
  /** What the owner of a day gets of one friend's reaction. */
  const reacted = async (owner: RojPersonRef, id: string, who: RojPersonRef) => (await people(owner, id)).find((p) => p.user.id === who.id)?.reacted;
  const tray = async (who: RojPersonRef): Promise<RojTray> => (await call(who, 'GET', '/roj')).json();
  const theirs = async (who: RojPersonRef, id: string): Promise<RojItem> => (await tray(who)).friends.flatMap((d) => d.items).find((i) => i.id === id)!;
  const own = async (who: RojPersonRef, id: string): Promise<RojItem> => (await tray(who)).own.find((i) => i.id === id)!;
  const rows = async (who: RojPersonRef) =>
    (await pool.query<{ id: string; reaction: string; picture_key: string; status: string }>(`SELECT id, reaction, picture_key, status FROM roj_faces WHERE user_id = $1 ORDER BY created_at`, [who.id])).rows;
  const onPublic = (...keys: string[]) => keys.map((k) => storage.objects.has(k));
  /** A picture of its own, wider than it is tall. */
  const taken = (width = 300, height = 200): Promise<Buffer> => {
    const [r, g, b] = [0, 0, 0].map(() => Math.floor(Math.random() * 256)) as [number, number, number];
    return sharp({ create: { width, height, channels: 3, background: { r, g, b } } }).png().toBuffer();
  };
  const send = (who: RojPersonRef, query: string, payload: Buffer, remoteAddress = kit.ip()) =>
    app.inject({
      method: 'POST',
      url: `/images/upload${query}`,
      headers: { authorization: `Bearer ${who.token}`, 'content-type': 'image/png' },
      payload,
      remoteAddress,
    });
  const upload = (who: RojPersonRef, payload: Buffer, use = 'face') => send(who, `?use=${use}`, payload);
  /** What a person has uploaded, whatever the check said of it. */
  const uploads = async (who: RojPersonRef) =>
    (await pool.query<{ key: string; scan_status: string }>(`SELECT key, scan_status FROM media_uploads WHERE uploader_id = $1 ORDER BY key`, [who.id])).rows;

  beforeAll(async () => {
    app = buildApp(config, { moderation: { imageScanner: stub, moderatorCount: async () => 2, mailer: { send: async () => undefined } } });
    app.decorate('storage', storage);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    admin = await staffKit.admin('adm', ['moderator']);
    second = await staffKit.admin('adm2', ['moderator']);
  });

  afterAll(async () => {
    kit.ids.push(admin.id, second.id);
    await pool.query(`DELETE FROM appeals WHERE user_id = ANY($1::uuid[])`, [kit.ids]);
    await pool.query(`DELETE FROM sanctions WHERE user_id = ANY($1::uuid[])`, [kit.ids]);
    await kit.clean();
    await pool.end();
    await app.close();
  });

  describe('uploading one', () => {
    it('keeps the middle square alone, small, and leaves other pictures as they were', async () => {
      const [, me] = await pair();
      // red on the left, green in the middle, blue on the right
      const wide = await sharp({ create: { width: 1200, height: 400, channels: 3, background: { r: 0, g: 200, b: n % 256 } } })
        .composite([
          { input: { create: { width: 400, height: 400, channels: 3, background: '#f00' } }, left: 0, top: 0 },
          { input: { create: { width: 400, height: 400, channels: 3, background: '#00f' } }, left: 800, top: 0 },
        ])
        .png()
        .toBuffer();
      const sent = async (query: string, payload: Buffer) => {
        const res = await send(me, query, payload);
        expect(res.statusCode, res.body).toBe(201);
        return { body: res.json() as { imageMediaId: string; width: number; height: number }, stored: storage.objects.get(res.json().imageMediaId)! };
      };
      const face = await sent('?use=face', wide);
      expect([face.body.width, face.body.height]).toEqual([400, 400]);
      const { channels } = await sharp(face.stored).stats();
      expect([channels[0]!.mean, channels[1]!.mean].map((m) => Math.round(m / 50))).toEqual([0, 4]);
      const large = await sharp(wide).resize(3000, 1000).png().toBuffer();
      const small = await sent('?use=face', large);
      expect([small.body.width, small.body.height]).toEqual([480, 480]);
      expect(small.stored.length).toBeLessThanOrEqual(90 * 1024);
      const roj = await sent('?use=roj', wide);
      expect([roj.body.width, roj.body.height]).toEqual([1200, 400]);
      // and what came back is what a reaction takes
      const [owner, friend] = [await kit.person(`o${n}`), me];
      await befriend(pool, owner.id, friend.id);
      expect(await react(friend, await shared(owner), { emoji: '😍', pictureKey: face.body.imageMediaId })).toMatchObject({ reactionFace: url(face.body.imageMediaId) });
    });
  });

  describe('the hourly limit on uploads', () => {
    it('counts faces, days and posts apart, each by person', async () => {
      const [other, me] = await pair();
      const remoteAddress = kit.ip();
      // bytes that are no picture count too, and cost nothing to refuse
      const status = async (who: RojPersonRef, query: string) => (await send(who, query, Buffer.from('no picture'), remoteAddress)).statusCode;
      const useUp = async (query: string, max: number) => {
        for (let i = 0; i < max; i++) expect(await status(me, query), `${query} ${i}`).toBe(415);
        expect(await status(me, query), query).toBe(429);
      };
      await useUp('?use=face', 30);
      expect([await status(me, '?use=roj'), await status(me, ''), await status(other, '?use=face')]).toEqual([415, 415, 415]);
      await useUp('', 19);
      await useUp('?use=roj', 59);
      // something else named is a post's picture, so no name gives a fresh count
      expect([await status(me, '?use=other'), await status(me, '?use=face&use=roj')]).toEqual([429, 429]);
      expect([await status(other, ''), await status(other, '?use=roj')]).toEqual([415, 415]);
    });
  });

  describe('kept', () => {
    it('is kept for its emoji, used again with a tap, and seen by the owner of the day', async () => {
      const [owner, friend] = await pair();
      const [first, next] = [await shared(owner), await shared(owner)];
      const key = await picture(friend);
      const made = await react(friend, first, { emoji: '😂', pictureKey: key });
      const face = { id: expect.any(String), reaction: '😂', picture: url(key), checking: false };
      expect(made).toEqual({ reaction: '😂', reactionFace: url(key), checking: false, kept: face });
      expect(await faces(friend)).toEqual([face]);
      expect(await react(friend, next, { emoji: '😂' })).toEqual({ reaction: '😂', reactionFace: url(key), checking: false, kept: null });
      for (const id of [first, next]) {
        const seen = { reaction: '😂', face: url(key), faceId: made.kept!.id };
        expect(await reacted(owner, id, friend)).toEqual(seen);
        expect((await own(owner, id)).reacted).toEqual({ count: 1, latest: [seen] });
        expect(await theirs(friend, id)).toMatchObject({ seen: true, reaction: '😂', reactionFace: url(key) });
      }
      // another emoji has no face yet
      expect(await react(friend, next, { emoji: '👍' })).toEqual({ reaction: '👍', reactionFace: null, checking: false, kept: null });
      expect(await reacted(owner, next, friend)).toEqual(EMOJI('👍'));
      expect(await faces(friend)).toHaveLength(1);
    });

    it('lists them in the order the reactions stand, and nobody else’s', async () => {
      const [owner, friend] = await pair();
      const id = await shared(owner);
      for (const emoji of [...ROJ_REACTIONS].reverse()) await react(friend, id, { emoji, pictureKey: await picture(friend) });
      await react(friend, id, { emoji: 'now', pictureKey: await picture(friend) });
      expect((await faces(friend)).map((f) => f.reaction)).toEqual([...ROJ_REACTIONS]);
      expect(await faces(owner)).toEqual([]);
    });

    it('is left out when the emoji alone is asked for, and stays kept', async () => {
      const [owner, friend] = await pair();
      const id = await shared(owner);
      await react(friend, id, { emoji: '😃', pictureKey: await picture(friend) });
      expect(await react(friend, id, { emoji: '😃', plain: true })).toEqual({ reaction: '😃', reactionFace: null, checking: false, kept: null });
      expect(await reacted(owner, id, friend)).toEqual(EMOJI('😃'));
      expect(await faces(friend)).toHaveLength(1);
      expect(await react(friend, id, { emoji: null })).toEqual({ reaction: null, reactionFace: null, checking: false, kept: null });
      expect(await reacted(owner, id, friend)).toBeNull();
      expect((await own(owner, id)).reacted).toEqual({ count: 0, latest: [] });
      expect(await faces(friend)).toHaveLength(1);
    });

    it('is the same face when taken again: every day shows the new one, and the old picture goes', async () => {
      const [owner, friend] = await pair();
      const [first, next] = [await shared(owner), await shared(owner)];
      const [old, fresh] = [await picture(friend), await picture(friend)];
      const { kept } = await react(friend, first, { emoji: '😲', pictureKey: old });
      const again = await react(friend, next, { emoji: '😲', pictureKey: fresh });
      expect(again.kept).toEqual({ ...kept, picture: url(fresh) });
      for (const id of [first, next]) expect(await reacted(owner, id, friend)).toEqual({ reaction: '😲', face: url(fresh), faceId: kept!.id });
      expect(onPublic(old, fresh)).toEqual([false, true]);
      expect(storage.purged).toContain(old);
      expect(await kit.upload(old)).toBeUndefined();
      expect(await kit.upload(fresh)).toMatchObject({ confirmed: true });
    });

    it('is one reaction when the same request arrives twice, and one picture is one face’s', async () => {
      const [owner, friend] = await pair();
      const id = await shared(owner);
      const [key, spot] = [await picture(friend), await picture(friend)];
      const body = { emoji: '👍' as const, pictureKey: key };
      const once = await react(friend, id, body);
      expect(await react(friend, id, body)).toEqual(once);
      expect(onPublic(key)).toEqual([true]);
      const now = await react(friend, id, { emoji: 'now', pictureKey: spot });
      expect(await react(friend, id, { emoji: 'now', pictureKey: spot })).toEqual(now);
      expect(onPublic(spot)).toEqual([true]);
      expect(await rows(friend)).toHaveLength(2);
      for (const other of [{ emoji: '😂' as const, pictureKey: key }, { emoji: 'now' as const, pictureKey: key }, { emoji: '😂' as const, pictureKey: spot }]) {
        expect((await put(friend, id, other)).json().code).toBe('MEDIA_IN_USE');
      }
      expect((await put(friend, await shared(owner), { emoji: 'now', pictureKey: spot })).json().code).toBe('MEDIA_IN_USE');
    });

    it('is deleted by its person alone, and what it stood on is the emoji again', async () => {
      const [owner, friend] = await pair();
      const id = await shared(owner);
      const key = await picture(friend);
      const { kept } = await react(friend, id, { emoji: '✌️', pictureKey: key });
      for (const [who, face] of [[owner, kept!.id], [friend, randomUUID()]] as const) {
        const res = await call(who, 'DELETE', `/roj/faces/${face}`);
        expect([res.statusCode, res.json().code]).toEqual([404, 'ROJ_FACE_NOT_FOUND']);
      }
      expect((await call(friend, 'DELETE', `/roj/faces/${kept!.id}`)).statusCode).toBe(204);
      expect(await faces(friend)).toEqual([]);
      expect(await reacted(owner, id, friend)).toEqual(EMOJI('✌️'));
      expect(await theirs(friend, id)).toMatchObject({ reaction: '✌️', reactionFace: null });
      expect(onPublic(key)).toEqual([false]);
      expect((await call(friend, 'DELETE', `/roj/faces/${kept!.id}`)).statusCode).toBe(404);
    });
  });

  describe('taken on the spot', () => {
    it('stands on one day, is not kept, and goes when the reaction changes or is taken off', async () => {
      const [owner, friend] = await pair();
      const [id, other] = [await shared(owner), await shared(owner)];
      const keys = [await picture(friend), await picture(friend), await picture(friend)] as const;
      expect(await react(friend, id, { emoji: 'now', pictureKey: keys[0] })).toEqual({ reaction: 'now', reactionFace: url(keys[0]), checking: false, kept: null });
      expect(await reacted(owner, id, friend)).toEqual({ reaction: 'now', face: url(keys[0]), faceId: expect.any(String) });
      expect(await theirs(friend, id)).toMatchObject({ reaction: 'now', reactionFace: url(keys[0]) });
      expect(await faces(friend)).toEqual([]);
      await react(friend, other, { emoji: 'now', pictureKey: keys[2] });

      await react(friend, id, { emoji: 'now', pictureKey: keys[1] });
      expect(onPublic(...keys)).toEqual([false, true, true]);
      await react(friend, id, { emoji: '👍' });
      expect(onPublic(...keys)).toEqual([false, false, true]);
      await react(friend, other, { emoji: null });
      expect(onPublic(...keys)).toEqual([false, false, false]);
      expect(await rows(friend)).toEqual([]);
    });

    it('goes with the day its owner deletes, while a kept one stays with its person', async () => {
      const [owner, friend] = await pair();
      const other = await kit.person(`c${n}`);
      await befriend(pool, owner.id, other.id);
      const id = await shared(owner);
      const [spot, kept] = [await picture(friend), await picture(other)];
      await react(friend, id, { emoji: 'now', pictureKey: spot });
      await react(other, id, { emoji: '😍', pictureKey: kept });
      expect((await call(owner, 'DELETE', `/roj/${id}`)).statusCode).toBe(204);
      expect(onPublic(spot, kept)).toEqual([false, true]);
      expect([(await rows(friend)).length, (await rows(other)).length]).toEqual([0, 1]);
    });
  });

  describe('what it takes', () => {
    it('refuses a shape that is no reaction, and a picture that is not the person’s own to use', async () => {
      const [owner, friend] = await pair();
      const id = await shared(owner);
      const key = await picture(friend);
      for (const body of [
        { emoji: null, pictureKey: key }, { emoji: 'now' }, { emoji: 'now', plain: true }, { emoji: 'now', pictureKey: key, plain: true }, { emoji: '👍', pictureKey: key, plain: true },
      ] as NewRojReaction[]) {
        const res = await put(friend, id, body);
        expect([res.statusCode, res.json().code], JSON.stringify(body)).toEqual([422, 'INVALID_ROJ']);
      }
      for (const pictureKey of [await picture(owner), 'image-post/none.webp']) {
        const res = await put(friend, id, { emoji: '👍', pictureKey });
        expect([res.statusCode, res.json().code]).toEqual([422, 'INVALID_MEDIA']);
      }
      expect(await people(owner, id)).toEqual([]);
      expect(await rows(friend)).toEqual([]);
      expect(await kit.upload(key)).toMatchObject({ confirmed: false });
    });

    it('leaves the picture unclaimed when the day is not open to the reader', async () => {
      const [owner, friend] = await pair();
      const stranger = await kit.person(`s${n}`);
      const id = await shared(owner);
      const over = await shared(owner, { ageHours: 30 });
      const [mine, strange] = [await picture(friend), await picture(stranger)];
      for (const [who, day, pictureKey] of [[stranger, id, strange], [friend, over, mine], [friend, randomUUID(), mine]] as const) {
        expect((await put(who, day, { emoji: '👍', pictureKey })).statusCode).toBe(404);
        expect((await put(who, day, { emoji: 'now', pictureKey })).statusCode).toBe(404);
        expect(await kit.upload(pictureKey)).toMatchObject({ confirmed: false });
      }
      expect([...(await rows(friend)), ...(await rows(stranger))]).toEqual([]);
    });

    it('needs the right to post and to share pictures for a new face, and neither for what is there already', async () => {
      const [owner, friend] = await pair();
      const id = await shared(owner);
      const { kept } = await react(friend, id, { emoji: '😍', pictureKey: await picture(friend) });
      for (const kind of ['feature_limit', 'post_mute']) {
        await pool.query(`DELETE FROM sanctions WHERE user_id = $1`, [friend.id]);
        await pool.query(
          `INSERT INTO sanctions (user_id, kind, policy, statement, starts_at, ends_at) VALUES ($1, $2, 'spam', 'x', now(), now() + interval '1 day')`,
          [friend.id, kind],
        );
        const res = await put(friend, id, { emoji: '👍', pictureKey: await picture(friend) });
        expect([res.statusCode, res.json().code], kind).toEqual([403, 'MUTED']);
        expect(await react(friend, id, { emoji: '😍' })).toMatchObject({ reactionFace: kept!.picture });
      }
      expect((await call(friend, 'DELETE', `/roj/faces/${kept!.id}`)).statusCode).toBe(204);
    });

    it('takes two at once: one face for the emoji and nothing left over', async () => {
      const [owner, friend] = await pair();
      const [a, b] = [await shared(owner), await shared(owner)];
      const keys = await Promise.all(Array.from({ length: 6 }, () => picture(friend)));
      const all = await Promise.all(keys.map((pictureKey, i) => put(friend, i % 2 ? a : b, { emoji: '😂', pictureKey })));
      expect(all.map((r) => r.statusCode)).toEqual(keys.map(() => 200));
      const [face, ...rest] = await rows(friend);
      expect(rest).toEqual([]);
      expect(onPublic(...keys)).toEqual(keys.map((k) => k === face!.picture_key));
      for (const id of [a, b]) expect(await reacted(owner, id, friend)).toEqual({ reaction: '😂', face: url(face!.picture_key), faceId: face!.id });

      const spots = await Promise.all(Array.from({ length: 4 }, () => picture(friend)));
      const now = await Promise.all(spots.map((pictureKey) => put(friend, a, { emoji: 'now', pictureKey })));
      expect(now.map((r) => r.statusCode)).toEqual(spots.map(() => 200));
      expect(onPublic(...spots).filter(Boolean)).toHaveLength(1);
      expect(await rows(friend)).toHaveLength(2);
    });

    it('never fails or leaves a face behind when the day is deleted meanwhile', async () => {
      const [owner, friend] = await pair();
      for (let i = 0; i < 6; i++) {
        const id = await shared(owner);
        const [first, next] = [await picture(friend), await picture(friend)];
        await react(friend, id, { emoji: 'now', pictureKey: first });
        const [gone, res] = await Promise.all([call(owner, 'DELETE', `/roj/${id}`), put(friend, id, { emoji: 'now', pictureKey: next })]);
        expect(gone.statusCode).toBe(204);
        expect([200, 404]).toContain(res.statusCode);
        expect(onPublic(first)).toEqual([false]);
      }
      // a face put on just before the day went waits for the cleanup
      await pool.query(`UPDATE roj_faces SET created_at = now() - interval '2 hours', updated_at = now() - interval '2 hours' WHERE user_id = $1`, [friend.id]);
      await deleteEndedRoj(pool, storage);
      expect(await rows(friend)).toEqual([]);
    });
  });

  describe('who sees one', () => {
    it('shows it to the owner of the day and its person, and to no other friend', async () => {
      const [owner, friend] = await pair();
      const other = await kit.person(`c${n}`);
      for (const p of [owner, friend]) await befriend(pool, p.id, other.id);
      const id = await shared(owner);
      const keys = [await picture(friend), await picture(friend)];
      const memory = (await call(owner, 'POST', '/roj/memories', { title: 'Havîn', items: [id] })).json() as RojMemory;
      for (const [emoji, pictureKey] of [['😍', keys[0]], ['now', keys[1]]] as const) {
        const { reactionFace } = await react(friend, id, { emoji, pictureKey });
        for (const path of ['/roj', '/roj/kept', '/roj/faces', `/roj/${id}/seen`, `/roj/memories/${memory.id}`, `/users/${owner.id}/memories`]) {
          expect((await call(other, 'GET', path)).body, path).not.toContain(pictureKey);
        }
        expect(await theirs(other, id)).toMatchObject({ reaction: null, reactionFace: null });
        expect(await theirs(other, id)).not.toHaveProperty('reacted');
        for (const path of ['/roj', '/roj/kept', `/roj/${id}/seen`, `/roj/memories/${memory.id}`]) {
          expect((await call(owner, 'GET', path)).body, path).toContain(reactionFace);
        }
        expect((await call(friend, 'GET', `/roj/memories/${memory.id}`)).json().items[0]).toMatchObject({ reaction: emoji, reactionFace });
      }
    });

    it('puts the newest reactions on the day, counts them all, and names who reacted before who only looked', async () => {
      const [owner, ...rest] = await pair();
      const friends = [...rest];
      for (let i = 0; i < 5; i++) {
        const p = await kit.person(`f${n}${i}`);
        await befriend(pool, owner.id, p.id);
        friends.push(p);
      }
      const id = await shared(owner);
      const [looked, ...reacting] = friends;
      for (const [i, p] of reacting.entries()) await react(p, id, { emoji: ROJ_REACTIONS[i]! });
      await call(looked!, 'POST', '/roj/seen', { ids: [id] });
      expect((await own(owner, id)).reacted).toEqual({ count: 5, latest: [ROJ_REACTIONS[4], ROJ_REACTIONS[3], ROJ_REACTIONS[2]].map((r) => EMOJI(r!)) });
      expect((await people(owner, id)).map((p) => p.user.id)).toEqual([...reacting].reverse().concat(looked!).map((p) => p.id));
      // neither of someone suspended nor of someone blocked
      await pool.query(`UPDATE users SET banned_at = now(), banned_until = now() + interval '1 day' WHERE id = $1`, [reacting[4]!.id]);
      await block(pool, reacting[3]!.id, owner.id);
      expect((await own(owner, id)).reacted).toEqual({ count: 3, latest: [ROJ_REACTIONS[2], ROJ_REACTIONS[1], ROJ_REACTIONS[0]].map((r) => EMOJI(r!)) });
    });

    it('is taken off by the owner of the day, who still sees that the friend looked', async () => {
      const [owner, friend] = await pair();
      const id = await shared(owner);
      const [kept, spot] = [await picture(friend), await picture(friend)];
      await react(friend, id, { emoji: '😍', pictureKey: kept });
      const off = (who: RojPersonRef, day = id, viewer = friend.id) => call(who, 'DELETE', `/roj/${day}/reactions/${viewer}`);
      for (const res of [await off(friend), await off(owner, randomUUID())]) expect([res.statusCode, res.json().code]).toEqual([404, 'ROJ_NOT_FOUND']);
      expect((await off(owner)).statusCode).toBe(204);
      expect(await reacted(owner, id, friend)).toBeNull();
      expect(await theirs(friend, id)).toMatchObject({ seen: true, reaction: null, reactionFace: null });
      // the face is its person's, and a next reaction may use it again
      expect(onPublic(kept)).toEqual([true]);
      expect(await faces(friend)).toHaveLength(1);
      await react(friend, id, { emoji: 'now', pictureKey: spot });
      expect((await off(owner)).statusCode).toBe(204);
      expect(onPublic(spot)).toEqual([false]);
      expect((await rows(friend)).map((f) => f.reaction)).toEqual(['😍']);
      expect((await off(owner, id, randomUUID())).statusCode).toBe(204);
    });
  });

  describe('checked before anyone sees it', () => {
    /** Before the check says anything: a face of the same kind that is there already, and stays. */
    const before = async (friend: RojPersonRef, day: string, emoji: RojReaction | 'now') => {
      const key = await picture(friend);
      await react(friend, day, { emoji, pictureKey: key });
      return key;
    };

    for (const emoji of ['😍', 'now'] as const) {
      it(`refuses one the check finds sexual, for ${emoji}, and leaves the face that was there`, async () => {
        for (const sexual of ['likely', 'certain'] as const) {
          const [owner, friend] = await pair();
          const id = await shared(owner);
          const there = await before(friend, id, emoji);
          stub.queue({ sexual });
          const res = await upload(friend, await taken());
          expect([res.statusCode, res.json().code, res.json().reason], sexual).toEqual([422, 'IMAGE_REJECTED', 'sexual']);
          const refused = (await uploads(friend)).find((u) => u.scan_status === 'refused')!;
          expect(onPublic(refused.key, there)).toEqual([false, true]);

          const tried = await put(friend, id, { emoji, pictureKey: refused.key });
          expect([tried.statusCode, tried.json().code]).toEqual([422, 'INVALID_MEDIA']);
          expect(await reacted(owner, id, friend)).toEqual({ reaction: emoji, face: url(there), faceId: expect.any(String) });
          expect((await rows(friend)).map((f) => f.picture_key)).toEqual([there]);
          expect(onPublic(refused.key, there)).toEqual([false, true]);
        }
      });

      it(`waits when the check cannot be reached, for ${emoji}, and is never shown meanwhile`, async () => {
        const [owner, friend] = await pair();
        const id = await shared(owner);
        stub.queue('unavailable');
        const res = await upload(friend, await taken());
        expect([res.statusCode, res.json().review]).toEqual([201, 'held']);
        const key = res.json().imageMediaId as string;
        expect(await react(friend, id, { emoji, pictureKey: key })).toMatchObject({ reaction: emoji, checking: true });
        expect(await reacted(owner, id, friend)).toEqual(emoji === 'now' ? null : EMOJI(emoji));
        expect((await own(owner, id)).reacted!.latest).toEqual(emoji === 'now' ? [] : [EMOJI(emoji)]);
        for (const path of ['/roj', '/roj/kept', `/roj/${id}/seen`]) expect((await call(owner, 'GET', path)).body, path).not.toContain(key);
        // nor by its waiting being swept up
        await runPicturePublishing(pool, storage);
        expect(onPublic(key)).toEqual([false]);
      });

      it(`refuses the same bytes again, for ${emoji}, from the same person and from another, without asking the check`, async () => {
        const [owner, friend] = await pair();
        const id = await shared(owner);
        const back = await shared(friend);
        const bytes = await taken();
        stub.queue({ sexual: 'certain' });
        expect((await upload(friend, bytes)).statusCode).toBe(422);
        const { calls } = stub;
        for (const [who, day, use] of [[friend, id, 'face'], [owner, back, 'face'], [owner, back, 'roj'], [friend, id, 'other']] as const) {
          const res = await upload(who, bytes, use);
          expect([res.statusCode, res.json().code, res.json().reason], use).toEqual([422, 'IMAGE_REJECTED', 'sexual']);
          for (const { key } of await uploads(who)) {
            expect((await put(who, day, { emoji, pictureKey: key })).json().code).toBe('INVALID_MEDIA');
            expect(onPublic(key)).toEqual([false]);
          }
        }
        expect(stub.calls).toBe(calls);
        expect([...(await rows(owner)), ...(await rows(friend))]).toEqual([]);
      });
    }

    it('says nothing of the edges a face leaves out: the whole file is checked again as anything else', async () => {
      const [, friend] = await pair();
      const wide = await taken(900, 300);
      expect((await upload(friend, wide)).json().review).toBe('clear');
      const { calls } = stub;
      stub.queue({ sexual: 'certain' }, { sexual: 'certain' });
      for (const use of ['roj', 'post']) expect((await upload(friend, wide, use)).statusCode, use).toBe(422);
      expect(stub.calls).toBeGreaterThan(calls);
      stub.reset();
    });

    it('is not asked about again when the whole file was checked first', async () => {
      const [, friend] = await pair();
      const wide = await taken(900, 300);
      stub.queue({ suggestive: 'possible' });
      expect((await upload(friend, wide, 'roj')).json().review).toBe('held');
      const { calls } = stub;
      expect((await upload(friend, wide)).json().review).toBe('held');
      expect(stub.calls).toBe(calls);
    });
  });

  describe('held for a person', () => {
    /** An upload the stub checker is unsure of. */
    const heldUpload = async (who: RojPersonRef): Promise<string> => {
      stub.queue({ suggestive: 'possible' });
      const res = await upload(who, await taken());
      expect([res.statusCode, res.json().review], res.body).toEqual([201, 'held']);
      return res.json().imageMediaId;
    };
    const decide = async (owner: RojPersonRef, body: unknown) => {
      const list = (await staffKit.call('GET', '/admin/pictures?view=waiting', admin.token)).json() as PictureCaseList;
      const res = await staffKit.call('POST', `/admin/pictures/${list.items.find((i) => i.owner?.id === owner.id)!.caseId}/decide`, admin.token, body);
      expect(res.statusCode, res.body).toBe(200);
    };
    const notices = async (who: RojPersonRef) =>
      (await pool.query<{ body: string; data: Record<string, unknown> }>(`SELECT body, data FROM notifications WHERE user_id = $1 ORDER BY created_at DESC`, [who.id])).rows;
    const PRIVATE = /^https:\/\/signed\.test\/evidence\//;

    it('is the emoji alone to the owner until it is cleared, and then the face', async () => {
      const [owner, friend] = await pair();
      const id = await shared(owner);
      const key = await heldUpload(friend);
      const made = await react(friend, id, { emoji: '😍', pictureKey: key });
      expect(made).toEqual({
        reaction: '😍', reactionFace: expect.stringMatching(PRIVATE), checking: true,
        kept: { id: expect.any(String), reaction: '😍', picture: expect.stringMatching(PRIVATE), checking: true },
      });
      expect(await faces(friend)).toMatchObject([{ id: made.kept!.id, checking: true, picture: expect.stringMatching(PRIVATE) }]);
      expect(await theirs(friend, id)).toMatchObject({ reaction: '😍', reactionFace: expect.stringMatching(PRIVATE) });
      expect(await reacted(owner, id, friend)).toEqual(EMOJI('😍'));
      expect((await own(owner, id)).reacted).toEqual({ count: 1, latest: [EMOJI('😍')] });
      // using it again says so too
      expect(await react(friend, id, { emoji: '😍' })).toMatchObject({ checking: true, kept: null });
      expect(await react(friend, id, { emoji: '😍', plain: true })).toMatchObject({ checking: false, reactionFace: null });
      await react(friend, id, { emoji: '😍' });

      await decide(friend, { decision: 'approve' });
      expect(await reacted(owner, id, friend)).toEqual({ reaction: '😍', face: url(key), faceId: made.kept!.id });
      expect(await faces(friend)).toEqual([{ id: made.kept!.id, reaction: '😍', picture: url(key), checking: false }]);
      expect(onPublic(key)).toEqual([true]);
      const [told] = await notices(friend);
      expect(told!.body).toBe('Your picture was checked and it’s fine. Friends you react to with it can see it now.');
      expect(told!.data).toMatchObject({ kind: 'picture_review', outcome: 'approved', target: { type: 'roj_face', id: made.kept!.id } });
    });

    it('is only a look to the owner while one taken on the spot waits', async () => {
      const [owner, friend] = await pair();
      const id = await shared(owner);
      const key = await heldUpload(friend);
      expect(await react(friend, id, { emoji: 'now', pictureKey: key })).toEqual({ reaction: 'now', reactionFace: expect.stringMatching(PRIVATE), checking: true, kept: null });
      expect((await people(owner, id)).map((p) => [p.user.id, p.reacted])).toEqual([[friend.id, null]]);
      expect(await own(owner, id)).toMatchObject({ seenBy: 1, reacted: { count: 0, latest: [] } });
      expect(await theirs(friend, id)).toMatchObject({ reaction: 'now', reactionFace: expect.stringMatching(PRIVATE) });
      await decide(friend, { decision: 'approve' });
      expect(await reacted(owner, id, friend)).toEqual({ reaction: 'now', face: url(key), faceId: expect.any(String) });
    });

    it('is refused for good: the emoji stays without it, one taken on the spot shows as nothing', async () => {
      const [owner, friend] = await pair();
      const [id, other] = [await shared(owner), await shared(owner)];
      const [kept, spot] = [await heldUpload(friend), await heldUpload(friend)];
      await react(friend, id, { emoji: '👍', pictureKey: kept });
      await react(friend, other, { emoji: 'now', pictureKey: spot });
      for (let i = 0; i < 2; i++) await decide(friend, { decision: 'remove', policy: 'sexual' });
      expect(onPublic(kept, spot)).toEqual([false, false]);
      expect(await faces(friend)).toEqual([]);
      expect([await reacted(owner, id, friend), await reacted(owner, other, friend)]).toEqual([EMOJI('👍'), null]);
      expect([await theirs(friend, id), await theirs(friend, other)]).toMatchObject([{ reaction: '👍', reactionFace: null }, { reaction: null, reactionFace: null, seen: true }]);
      expect(await react(friend, other, { emoji: '👍' })).toEqual({ reaction: '👍', reactionFace: null, checking: false, kept: null });
      expect((await put(friend, id, { emoji: '👍', pictureKey: kept })).json().code).toBe('INVALID_MEDIA');
      for (const { body } of await notices(friend)) expect(body).not.toMatch(/now visible|can see/);
      // a new one takes its place, also once the refused file is gone for good
      await pool.query(`DELETE FROM image_scans WHERE media_key = $1`, [kept]);
      await pool.query(`DELETE FROM media_uploads WHERE key = $1`, [kept]);
      expect(await faces(friend)).toEqual([]);
      expect(await reacted(owner, id, friend)).toEqual(EMOJI('👍'));
      const again = await picture(friend);
      expect(await react(friend, id, { emoji: '👍', pictureKey: again })).toMatchObject({ reactionFace: url(again), kept: { checking: false } });
    });

    it('never publishes one that was deleted before it was approved', async () => {
      const [owner, friend] = await pair();
      const id = await shared(owner);
      const key = await heldUpload(friend);
      const { kept } = await react(friend, id, { emoji: '😲', pictureKey: key });
      expect((await call(friend, 'DELETE', `/roj/faces/${kept!.id}`)).statusCode).toBe(204);
      await decide(friend, { decision: 'approve' });
      expect(onPublic(key)).toEqual([false]);
      expect(await notices(friend)).toEqual([]);
    });
  });

  describe('reported', () => {
    const report = (who: RojPersonRef, id: string, category = 'harassment') => call(who, 'POST', '/reports', { targetType: 'roj_face', targetId: id, category });
    const caseOf = async (id: string) =>
      (await pool.query<{ id: string; status: string; evidence: Record<string, unknown>; subject_user_id: string }>(
        `SELECT id, status, evidence, subject_user_id FROM moderation_cases WHERE source = 'report' AND target_type = 'roj_face' AND target_id = $1`, [id])).rows[0]!;
    const decideCase = async (id: string, body: unknown) => {
      const res = await staffKit.call('POST', `/admin/moderation/cases/${id}/decide`, admin.token, body);
      expect(res.statusCode, res.body).toBe(200);
    };
    const REMOVE = { outcome: 'actioned', policy: 'harassment', removeContent: true, actions: [{ target: 'subject', kind: 'content_removal', statement: 'This hurt someone.' }] };

    it('is reported by the owner of the day it stands on, and by nobody else', async () => {
      const [owner, friend] = await pair();
      const other = await kit.person(`c${n}`);
      for (const p of [owner, friend]) await befriend(pool, p.id, other.id);
      const id = await shared(owner);
      const key = await picture(friend);
      const { kept } = await react(friend, id, { emoji: '😃', pictureKey: key });
      expect((await report(other, kept!.id)).statusCode).toBe(404);
      expect((await report(friend, kept!.id)).json().code).toBe('SELF_REPORT');
      expect((await report(owner, randomUUID())).statusCode).toBe(404);
      expect((await report(owner, kept!.id)).statusCode).toBeLessThan(300);
      const found = await caseOf(kept!.id);
      expect(found).toMatchObject({ status: 'open', subject_user_id: friend.id, evidence: { targetType: 'roj_face', mediaKeys: [key], extra: { reaction: '😃' } } });
      const page = await staffKit.call('GET', `/admin/moderation/cases/${found.id}`, admin.token);
      expect(page.statusCode, page.body).toBe(200);
      expect(page.body).toContain(key);
      // still theirs once it stands on no day of theirs any more
      await react(friend, id, { emoji: null });
      expect((await report(owner, kept!.id)).statusCode).toBeLessThan(300);
      expect((await call(owner, 'GET', '/me/reports')).body).toContain('roj_face');
    });

    it('is not reported by an owner who never saw it', async () => {
      const [owner, friend] = await pair();
      const id = await shared(owner);
      const { kept } = await react(friend, id, { emoji: '😃', pictureKey: await picture(friend, 'held') });
      expect((await report(owner, kept!.id)).statusCode).toBe(404);
    });

    it('comes down by a moderator’s decision and leaves the emoji, and an overturned one brings it back', async () => {
      const [owner, friend] = await pair();
      const [id, other] = [await shared(owner), await shared(owner)];
      const [key, spot] = [await picture(friend), await picture(friend)];
      const { kept } = await react(friend, id, { emoji: '😂', pictureKey: key });
      await react(friend, other, { emoji: 'now', pictureKey: spot });
      const spotId = (await reacted(owner, other, friend))!.faceId!;
      for (const face of [kept!.id, spotId]) {
        await report(owner, face);
        await decideCase((await caseOf(face)).id, REMOVE);
      }
      expect(onPublic(key, spot)).toEqual([false, false]);
      expect([await reacted(owner, id, friend), await reacted(owner, other, friend)]).toEqual([EMOJI('😂'), null]);
      expect(await faces(friend)).toEqual([]);
      // and it is not theirs to delete from under the decision
      expect((await call(friend, 'DELETE', `/roj/faces/${kept!.id}`)).statusCode).toBe(404);

      const sanctions = (await pool.query<{ id: string }>(`SELECT id FROM sanctions WHERE user_id = $1 AND kind = 'content_removal'`, [friend.id])).rows;
      expect(sanctions).toHaveLength(2);
      for (const s of sanctions) {
        const appeal = await call(friend, 'POST', '/me/appeals', { sanctionId: s.id, text: 'We were joking.' });
        const res = await staffKit.call('POST', `/admin/appeals/${appeal.json().id}/decide`, second.token, { outcome: 'overturned', note: 'Fine.' });
        expect(res.statusCode, res.body).toBe(200);
      }
      expect(onPublic(key, spot)).toEqual([true, true]);
      expect(await reacted(owner, id, friend)).toEqual({ reaction: '😂', face: url(key), faceId: kept!.id });
      expect(await reacted(owner, other, friend)).toEqual({ reaction: 'now', face: url(spot), faceId: spotId });
      expect(await faces(friend)).toHaveLength(1);
    });

    it('keeps the evidence, off the public bucket, when it is taken again after a report, and judges the picture that was reported', async () => {
      const [owner, friend] = await pair();
      const id = await shared(owner);
      const [old, fresh] = [await picture(friend), await picture(friend)];
      const { kept } = await react(friend, id, { emoji: '😲', pictureKey: old });
      await report(owner, kept!.id);
      await react(friend, id, { emoji: '😲', pictureKey: fresh });
      expect(onPublic(old, fresh)).toEqual([false, true]);
      expect(storage.evidence.has((await kit.upload(old))!.private_key!)).toBe(true);
      await decideCase((await caseOf(kept!.id)).id, REMOVE);
      expect(await kit.upload(old)).toMatchObject({ scan_status: 'blocked' });
      expect(await reacted(owner, id, friend)).toMatchObject({ face: url(fresh) });
    });

    it('is hidden once enough owners of days it stands on report it, until a person decides', async () => {
      const [owner, friend] = await pair();
      const owners = [owner, await kit.person(`x${n}`), await kit.person(`y${n}`)];
      for (const o of owners.slice(1)) await befriend(pool, o.id, friend.id);
      const key = await picture(friend);
      const days: string[] = [];
      for (const [i, o] of owners.entries()) {
        days.push(await shared(o));
        await react(friend, days[i]!, i === 0 ? { emoji: '👍', pictureKey: key } : { emoji: '👍' });
      }
      const [face] = await faces(friend);
      for (const [i, o] of owners.entries()) {
        expect((await reacted(o, days[i]!, friend))!.face).toBe(url(key));
        expect((await report(o, face!.id, 'sexual')).statusCode).toBeLessThan(300);
      }
      expect(await reacted(owner, days[0]!, friend)).toEqual(EMOJI('👍'));
      expect(onPublic(key)).toEqual([false]);
      const list = (await staffKit.call('GET', '/admin/pictures?view=reported', admin.token)).json() as PictureCaseList;
      const res = await staffKit.call('POST', `/admin/pictures/${list.items.find((i) => i.owner?.id === friend.id)!.caseId}/decide`, admin.token, { decision: 'approve' });
      expect(res.statusCode, res.body).toBe(200);
      expect((await reacted(owner, days[0]!, friend))!.face).toBe(url(key));
      expect(onPublic(key)).toEqual([true]);
    });

    it('is kept by the cleanup while a report about it is open, and goes with the days it was taken for after that', async () => {
      const [owner, friend] = await pair();
      const [id, plain] = [await shared(owner), await shared(owner)];
      const [spot, quiet, kept] = [await picture(friend), await picture(friend), await picture(friend)];
      await react(friend, plain, { emoji: '😍', pictureKey: kept });
      await react(friend, plain, { emoji: 'now', pictureKey: quiet });
      await react(friend, id, { emoji: 'now', pictureKey: spot });
      const face = (await reacted(owner, id, friend))!.faceId!;
      await report(owner, face);
      const over = async (...ids: string[]) => {
        await pool.query(`UPDATE roj_items SET created_at = now() - interval '40 days', expires_at = now() - interval '39 days' WHERE id = ANY($1::uuid[])`, [ids]);
        await deleteEndedRoj(pool, storage);
      };
      await over(id, plain);
      // an hour is left for one just put on
      expect((await rows(friend)).map((f) => f.reaction).sort()).toEqual(['now', 'now', '😍'].sort());
      await pool.query(`UPDATE roj_faces SET updated_at = now() - interval '2 hours' WHERE user_id = $1`, [friend.id]);
      await deleteEndedRoj(pool, storage, { batch: 1 });
      expect(onPublic(quiet, spot, kept)).toEqual([false, true, true]);
      await decideCase((await caseOf(face)).id, { outcome: 'no_violation' });
      await deleteEndedRoj(pool, storage);
      expect((await rows(friend)).map((f) => f.reaction)).toEqual(['😍']);
      expect(onPublic(spot, kept)).toEqual([false, true]);
      expect(await kit.upload(quiet)).toBeUndefined();
    });

    it('is never mistaken for an unused upload while it is kept, by any sweep', async () => {
      const [owner, friend] = await pair();
      const key = await picture(friend);
      await react(friend, await shared(owner), { emoji: '😍', pictureKey: key });
      await pool.query(`UPDATE media_uploads SET created_at = now() - interval '20 days' WHERE key = $1`, [key]);
      await pool.query(`UPDATE roj_faces SET updated_at = now() - interval '20 days' WHERE user_id = $1`, [friend.id]);
      await new MediaService(pool, storage).cleanupOrphans();
      await deleteEndedRoj(pool, storage);
      expect([(await faces(friend)).length, ...onPublic(key)]).toEqual([1, true]);
    });
  });

  describe('with a banned account', () => {
    const ban = async (who: RojPersonRef, choice: string) => {
      const res = await staffKit.call('POST', `/admin/users/${who.id}/sanctions`, admin.token, {
        policy: 'harassment', statement: 'You kept sending hurtful messages.', kind: 'suspension', durationHours: 48, content: { choice },
      });
      expect(res.statusCode, res.body).toBe(201);
    };

    it('is hidden with the rest, and comes back when the ban is lifted', async () => {
      const [owner, friend] = await pair();
      const id = await shared(owner);
      const key = await picture(friend);
      const { kept } = await react(friend, id, { emoji: '😍', pictureKey: key });
      expect((await staffKit.call('GET', `/admin/users/${friend.id}/content-summary`, admin.token)).json().summary).toMatchObject({ posts: 0, pictures: 1 });
      await ban(friend, 'hide');
      expect(await people(owner, id)).toEqual([]);
      expect((await rows(friend)).map((f) => f.status)).toEqual(['removed']);
      expect((await staffKit.call('POST', `/admin/users/${friend.id}/unban`, admin.token, { reason: 'Sorted out.' })).statusCode).toBe(200);
      for (const userId of await takedownsToSettle(pool)) await inTransaction(pool, (c) => settleTakedowns(c, userId));
      expect(await reacted(owner, id, friend)).toEqual({ reaction: '😍', face: url(key), faceId: kept!.id });
    });

    it('leaves the public bucket on a removal and comes back when that is lifted, or is deleted after the waiting time', async () => {
      const [owner, friend] = await pair();
      const other = await kit.person(`c${n}`);
      await befriend(pool, owner.id, other.id);
      const id = await shared(owner);
      const [back, gone] = [await picture(friend), await picture(other)];
      await react(friend, id, { emoji: '😍', pictureKey: back });
      await react(other, id, { emoji: '😂', pictureKey: gone });
      for (const who of [friend, other]) await ban(who, 'remove');
      expect(onPublic(back, gone)).toEqual([false, false]);
      expect((await staffKit.call('POST', `/admin/users/${friend.id}/unban`, admin.token, { reason: 'Sorted out.' })).statusCode).toBe(200);
      for (const userId of await takedownsToSettle(pool)) await inTransaction(pool, (c) => settleTakedowns(c, userId));
      expect((await reacted(owner, id, friend))!.face).toBe(url(back));
      // its file follows with the sweep, as every picture a ban took down does
      await runPicturePublishing(pool, storage);
      expect(onPublic(back)).toEqual([true]);
      await pool.query(`UPDATE ban_takedowns SET purge_after = now() - interval '1 second' WHERE user_id = $1`, [other.id]);
      await purgeDue(pool);
      expect([(await rows(other)).length, ...onPublic(gone)]).toEqual([0, false]);
    });
  });

  describe('exported and erased', () => {
    it('exports a person’s faces and the reactions they gave, and never a friend’s face', async () => {
      const [owner, friend] = await pair();
      const [id, other] = [await shared(owner), await shared(owner)];
      const [key, spot] = [await picture(friend), await picture(friend)];
      await react(friend, id, { emoji: '😍', pictureKey: key });
      await react(friend, other, { emoji: 'now', pictureKey: spot });
      const gdpr = new GdprService(pool, { storage });
      const mine = await gdpr.buildExport(friend.id);
      expect(mine.roj).toMatchObject({
        faces: [{ reaction: '😍', pictureUrl: url(key), createdAt: expect.any(Date) }, { reaction: 'now', pictureUrl: url(spot) }],
        opened: [{ of_person: owner.username, reaction: '😍', reacted_at: expect.any(Date) }, { of_person: owner.username, reaction: 'now' }],
      });
      const ofDays = await gdpr.buildExport(owner.id);
      expect(JSON.stringify(ofDays.roj)).toContain('😍');
      for (const k of [key, spot]) expect(JSON.stringify(ofDays)).not.toContain(k);
    });

    it('erases a closed account’s faces with their files, and leaves nobody else’s', async () => {
      const [owner, friend] = await pair();
      const [id, back] = [await shared(owner), await shared(friend)];
      const [kept, spot, held, theirKey] = [await picture(friend), await picture(friend), await picture(friend, 'held'), await picture(owner)];
      await react(friend, id, { emoji: '😍', pictureKey: kept });
      await react(friend, id, { emoji: '😂', pictureKey: held });
      await react(friend, id, { emoji: 'now', pictureKey: spot });
      await react(owner, back, { emoji: '😍', pictureKey: theirKey });
      await new GdprService(pool, { storage }).closeNow(friend.id, 'no_birth_month');
      expect(await rows(friend)).toEqual([]);
      expect(onPublic(kept, spot, held, theirKey)).toEqual([false, false, false, true]);
      for (const k of [kept, spot]) expect(await kit.upload(k)).toBeUndefined();
      expect(await people(owner, id)).toEqual([]);
      expect(await faces(owner)).toHaveLength(1);
    });

    it('erases a file even where its upload no longer says whose it is', async () => {
      const [owner, friend] = await pair();
      const key = await picture(friend);
      await react(friend, await shared(owner), { emoji: '😍', pictureKey: key });
      await pool.query(`UPDATE media_uploads SET uploader_id = NULL WHERE key = $1`, [key]);
      await new GdprService(pool, { storage }).closeNow(friend.id, 'no_birth_month');
      expect(onPublic(key)).toEqual([false]);
      expect(await kit.upload(key)).toBeUndefined();
    });

    it('keeps a reported face’s picture as evidence when its account is erased, off the public bucket', async () => {
      const [owner, friend] = await pair();
      const key = await picture(friend);
      const { kept } = await react(friend, await shared(owner), { emoji: '😍', pictureKey: key });
      expect((await call(owner, 'POST', '/reports', { targetType: 'roj_face', targetId: kept!.id, category: 'harassment' })).statusCode).toBeLessThan(300);
      await new GdprService(pool, { storage }).closeNow(friend.id, 'no_birth_month');
      expect([(await rows(friend)).length, ...onPublic(key)]).toEqual([0, false]);
      expect(storage.evidence.has(evidenceObjectKey(key))).toBe(true);
    });
  });

  it('stores every reaction the apps can send, and no other', async () => {
    const [, friend] = await pair();
    for (const reaction of ROJ_MARKS) {
      await pool.query(`INSERT INTO roj_faces (user_id, reaction, picture_key) VALUES ($1, $2, $3)`, [friend.id, reaction, await picture(friend)]);
    }
    const add = (reaction: string) => pool.query(`INSERT INTO roj_faces (user_id, reaction, picture_key) VALUES ($1, $2, $3)`, [friend.id, reaction, randomUUID()]);
    await expect(add('❤️')).rejects.toMatchObject({ code: '23514' });
    await expect(add('😍')).rejects.toMatchObject({ code: '23505' });
    await add('now');
  });
});
