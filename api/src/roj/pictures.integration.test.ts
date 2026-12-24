/**
 * The pictures of a Roj through everything that can happen to them, end to end against real Postgres with an in-memory
 * bucket and a stub checker: held for a person, deleted, reported, taken down and given back, hidden with a banned
 * account, exported and erased. At every step no picture is left on the public bucket that should be gone, none is lost
 * that should be kept, and nobody sees one before it may be seen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import sharp from 'sharp';
import type { PictureCaseList, RojItem, RojMemory, RojTray } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { GdprService } from '../gdpr/service.js';
import { MediaService } from '../media/service.js';
import { StubImageScanner } from '../moderation/image-scanner.js';
import { evidenceObjectKey } from '../moderation/pseudonym.js';
import { ModerationQueueService } from '../moderation/queue-service.js';
import { purgeDue, settleTakedowns, takedownsToSettle } from '../moderation/takedown.js';
import { inTransaction } from '../moderation/tx.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';
import { rojKit, saying, type RojPersonRef } from '../test/roj.js';
import { befriend } from '../test/social.js';
import { deleteEndedRoj } from './cleanup.js';

const DATABASE_URL = process.env.DATABASE_URL;

let shade = Math.floor(Math.random() * 100_000);
/** A picture of its own, so no two uploads are the same bytes. */
const photo = async (width = 640, height = 420): Promise<Buffer> => {
  shade++;
  return sharp({ create: { width, height, channels: 3, background: { r: (shade * 37) % 256, g: (shade * 91) % 256, b: (shade * 53) % 256 } } })
    .composite([{ input: Buffer.from(`<svg width="200" height="120"><circle cx="${40 + (shade % 100)}" cy="60" r="40" fill="#fff"/></svg>`), left: 60, top: 60 }])
    .png()
    .toBuffer();
};

describe.skipIf(!DATABASE_URL)('the pictures of a Roj (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const stub = new StubImageScanner();
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'rp', 203);
  const staffKit = moderationKit(() => app, () => pool, 'rps', 204);
  const { call, picture, shared, storage } = kit;
  let admin: Person;
  let second: Person;
  let n = 0;

  /** Someone and a friend of theirs. */
  const pair = async (): Promise<[RojPersonRef, RojPersonRef]> => {
    n++;
    const two: [RojPersonRef, RojPersonRef] = [await kit.person(`a${n}`), await kit.person(`b${n}`)];
    await befriend(pool, two[0].id, two[1].id);
    return two;
  };
  const upload = async (who: RojPersonRef, bytes?: Buffer): Promise<{ imageMediaId: string; review: string }> => {
    const res = await app.inject({
      method: 'POST',
      url: '/images/upload?use=roj',
      headers: { authorization: `Bearer ${who.token}`, 'content-type': 'image/png' },
      payload: bytes ?? (await photo()),
      remoteAddress: kit.ip(),
    });
    expect(res.statusCode, res.body).toBe(201);
    return res.json();
  };
  const heldUpload = async (who: RojPersonRef): Promise<string> => {
    stub.queue({ suggestive: 'possible' });
    const up = await upload(who);
    expect(up.review).toBe('held');
    return up.imageMediaId;
  };
  const post = async (who: RojPersonRef, body: unknown): Promise<RojItem> => {
    const res = await call(who, 'POST', '/roj', body);
    expect(res.statusCode, res.body).toBe(201);
    return res.json() as RojItem;
  };
  const sees = async (who: RojPersonRef): Promise<string[]> => ((await call(who, 'GET', '/roj')).json() as RojTray).friends.flatMap((d) => d.items.map((i) => i.id));
  const own = async (who: RojPersonRef): Promise<RojItem[]> => ((await call(who, 'GET', '/roj')).json() as RojTray).own;
  const status = async (id: string) => (await pool.query<{ status: string }>(`SELECT status FROM roj_items WHERE id = $1`, [id])).rows[0]?.status ?? null;
  const pictureCase = async (owner: RojPersonRef, view = 'waiting') =>
    ((await staffKit.call('GET', `/admin/pictures?view=${view}`, admin.token)).json() as PictureCaseList).items.find((i) => i.owner?.id === owner.id)!;
  const decide = async (owner: RojPersonRef, body: unknown) => {
    const res = await staffKit.call('POST', `/admin/pictures/${(await pictureCase(owner)).caseId}/decide`, admin.token, body);
    expect(res.statusCode, res.body).toBe(200);
  };
  const report = (who: RojPersonRef, id: string, category = 'harassment') => call(who, 'POST', '/reports', { targetType: 'roj', targetId: id, category });
  const reportCase = async (id: string) =>
    (await pool.query<{ id: string; status: string; evidence: Record<string, unknown> }>(`SELECT id, status, evidence FROM moderation_cases WHERE source = 'report' AND target_type = 'roj' AND target_id = $1`, [id])).rows[0]!;
  const decideCase = async (id: string, body: unknown) => {
    const res = await staffKit.call('POST', `/admin/moderation/cases/${id}/decide`, admin.token, body);
    expect(res.statusCode, res.body).toBe(200);
  };
  const REMOVE = { outcome: 'actioned', policy: 'harassment', removeContent: true, actions: [{ target: 'subject', kind: 'content_removal', statement: 'This hurt someone.' }] };
  const onPublic = (keys: string[]) => keys.map((k) => storage.objects.has(k));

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

  describe('uploading', () => {
    it('keeps a portrait up to 1920 pixels for a Roj, and the usual size for a post', async () => {
      const [me] = await pair();
      const size = async (query: string) => {
        const res = await app.inject({
          method: 'POST', url: `/images/upload${query}`, headers: { authorization: `Bearer ${me.token}`, 'content-type': 'image/png' },
          payload: await photo(1440, 2560), remoteAddress: kit.ip(),
        });
        expect(res.statusCode, res.body).toBe(201);
        const { width, height } = await sharp(storage.objects.get(res.json().imageMediaId)!).metadata();
        return [width, height];
      };
      expect(await size('?use=roj')).toEqual([1080, 1920]);
      expect((await size(''))[1]).toBeLessThan(1920);
    });
  });

  describe('held for a person', () => {
    it('shows a Rûbirû to nobody while one of its two pictures waits, and to friends once both are through', async () => {
      const [me, friend] = await pair();
      const [clear, held] = [(await upload(me)).imageMediaId, await heldUpload(me)];
      const item = await post(me, { kind: 'rubiru', pictureKey: clear, faceKey: held, layers: saying('Li mal') });
      expect(item).toMatchObject({ checking: true, picture: `https://cdn.test/${clear}` });
      expect(item.face).toMatch(/^https:\/\/signed\.test\/evidence\//);
      expect(await status(item.id)).toBe('held');
      expect(await sees(friend)).toEqual([]);
      expect(onPublic([held])).toEqual([false]);

      // the person deciding reads the words laid over it too
      expect(await pictureCase(me)).toMatchObject({ context: { text: 'Li mal' } });
      await decide(me, { decision: 'approve' });
      expect(await status(item.id)).toBe('published');
      expect(await sees(friend)).toEqual([item.id]);
      expect((await own(me))[0]).toMatchObject({ id: item.id, face: `https://cdn.test/${held}` });
      expect((await own(me))[0]).not.toHaveProperty('checking');
      expect(onPublic([clear, held])).toEqual([true, true]);
    });

    it('waits for both when both are held', async () => {
      const [me, friend] = await pair();
      const [view, face] = [await heldUpload(me), await heldUpload(me)];
      const item = await post(me, { kind: 'rubiru', pictureKey: view, faceKey: face });
      await decide(me, { decision: 'approve' });
      expect([await status(item.id), await sees(friend)]).toEqual(['held', []]);
      await decide(me, { decision: 'approve' });
      expect([await status(item.id), await sees(friend)]).toEqual(['published', [item.id]]);
    });

    it('takes a Rûbirû down whole when one picture is refused, and leaves neither on the public bucket', async () => {
      const [me, friend] = await pair();
      const [clear, held] = [(await upload(me)).imageMediaId, await heldUpload(me)];
      const item = await post(me, { kind: 'rubiru', pictureKey: clear, faceKey: held });
      await decide(me, { decision: 'remove', policy: 'sexual' });
      expect(await status(item.id)).toBe('removed');
      expect([await sees(friend), await own(me)]).toEqual([[], []]);
      expect(onPublic([clear, held])).toEqual([false, false]);
      // kept privately, so an appeal can bring it back
      expect(await kit.upload(clear)).toMatchObject({ scan_status: 'withdrawn' });
    });

    it('never publishes a held picture whose Roj was deleted before it was approved', async () => {
      const [me] = await pair();
      const held = await heldUpload(me);
      const item = await post(me, { kind: 'photo', pictureKey: held });
      expect((await call(me, 'DELETE', `/roj/${item.id}`)).statusCode).toBe(204);
      await decide(me, { decision: 'approve' });
      expect(onPublic([held])).toEqual([false]);
      expect(storage.evidence.has(evidenceObjectKey(held))).toBe(true);
    });
  });

  describe('deleted by its owner', () => {
    it('takes the row, who saw it and both files at once, and tells the CDN', async () => {
      const [me, friend] = await pair();
      const keys = [(await upload(me)).imageMediaId, (await upload(me)).imageMediaId];
      const item = await post(me, { kind: 'rubiru', pictureKey: keys[0], faceKey: keys[1] });
      await call(friend, 'PUT', `/roj/${item.id}/reaction`, { emoji: '❤️' });
      expect(onPublic(keys)).toEqual([true, true]);
      expect((await call(friend, 'DELETE', `/roj/${item.id}`)).statusCode).toBe(404);
      expect(onPublic(keys)).toEqual([true, true]);
      expect((await call(me, 'DELETE', `/roj/${item.id}`)).statusCode).toBe(204);
      expect(onPublic(keys)).toEqual([false, false]);
      expect(storage.purged).toEqual(expect.arrayContaining(keys));
      expect([await kit.upload(keys[0]!), await kit.upload(keys[1]!)]).toEqual([undefined, undefined]);
      expect((await pool.query(`SELECT 1 FROM roj_seen WHERE roj_id = $1`, [item.id])).rowCount).toBe(0);
      expect((await call(me, 'DELETE', `/roj/${item.id}`)).statusCode).toBe(404);
    });

    it('is never mistaken for an unused upload while it is up, by any sweep', async () => {
      const [me] = await pair();
      const keys = [await picture(me), await picture(me)];
      const id = await shared(me, { pictures: keys, ageHours: 400 });
      await pool.query(`UPDATE media_uploads SET created_at = now() - interval '20 days' WHERE key = ANY($1::text[])`, [keys]);
      await new MediaService(pool, storage).cleanupOrphans();
      await deleteEndedRoj(pool, storage);
      expect([await status(id), ...onPublic(keys)]).toEqual(['published', true, true]);
    });
  });

  describe('reported', () => {
    it('is reported by a friend who can see it, with everything a moderator needs, and by nobody else', async () => {
      const [me, friend] = await pair();
      const stranger = await kit.person(`s${n}`);
      const keys = [(await upload(me)).imageMediaId, (await upload(me)).imageMediaId];
      const item = await post(me, { kind: 'rubiru', pictureKey: keys[0], faceKey: keys[1], layers: saying('Tu kî yî') });
      expect((await report(stranger, item.id)).statusCode).toBe(404);
      expect((await report(friend, item.id)).statusCode).toBeLessThan(300);
      const found = await reportCase(item.id);
      const evidence = JSON.stringify(found.evidence);
      for (const part of ['Tu kî yî', ...keys]) expect(evidence).toContain(part);
      const page = await staffKit.call('GET', `/admin/moderation/cases/${found.id}`, admin.token);
      expect(page.statusCode, page.body).toBe(200);
      expect(page.body).toContain('Tu kî yî');
    });

    it('keeps the evidence, off the public bucket, when its owner deletes it after a report', async () => {
      const [me, friend] = await pair();
      const key = (await upload(me)).imageMediaId;
      const item = await post(me, { kind: 'photo', pictureKey: key });
      await report(friend, item.id);
      expect((await call(me, 'DELETE', `/roj/${item.id}`)).statusCode).toBe(204);
      expect(onPublic([key])).toEqual([false]);
      expect(storage.purged).toContain(key);
      const row = await kit.upload(key);
      expect(row).toMatchObject({ scan_status: 'withdrawn' });
      expect(storage.evidence.has(row!.private_key!)).toBe(true);
      expect((await reportCase(item.id)).status).toBe('open');
      // and the moderator can still decide it
      await decideCase((await reportCase(item.id)).id, { outcome: 'no_violation' });
      expect(onPublic([key])).toEqual([false]);
    });

    it('stays past its thirty days while a report about it is open, and goes after the decision', async () => {
      const [me, friend] = await pair();
      const key = await picture(me);
      const id = await shared(me, { pictures: [key] });
      await report(friend, id);
      await pool.query(`UPDATE roj_items SET created_at = now() - interval '40 days', expires_at = now() - interval '39 days' WHERE id = $1`, [id]);
      await deleteEndedRoj(pool, storage);
      expect(await status(id)).toBe('published');
      await decideCase((await reportCase(id)).id, { outcome: 'no_violation' });
      await deleteEndedRoj(pool, storage);
      expect(await status(id)).toBeNull();
      expect(onPublic([key])).toEqual([false]);
    });

    it('comes down by a moderator’s decision with both pictures, and an overturned one brings it back into its memory', async () => {
      const [me, friend] = await pair();
      const keys = [(await upload(me)).imageMediaId, (await upload(me)).imageMediaId];
      const item = await post(me, { kind: 'rubiru', pictureKey: keys[0], faceKey: keys[1] });
      const memory = (await call(me, 'POST', '/roj/memories', { title: 'Hevî', items: [item.id] })).json() as RojMemory;
      await report(friend, item.id);
      await decideCase((await reportCase(item.id)).id, REMOVE);
      expect(await status(item.id)).toBe('removed');
      expect(onPublic(keys)).toEqual([false, false]);
      expect([await sees(friend), await own(me)]).toEqual([[], []]);
      expect((await call(friend, 'GET', `/users/${me.id}/memories`)).json().memories).toEqual([]);
      expect((await call(friend, 'GET', `/roj/memories/${memory.id}`)).statusCode).toBe(404);
      // its owner cannot delete what was taken down from under the decision
      expect((await call(me, 'DELETE', `/roj/${item.id}`)).statusCode).toBe(404);

      const sanction = (await pool.query<{ id: string }>(`SELECT id FROM sanctions WHERE user_id = $1 AND kind = 'content_removal'`, [me.id])).rows[0]!;
      const appeal = await call(me, 'POST', '/me/appeals', { sanctionId: sanction.id, text: 'We were joking.' });
      const overturned = await staffKit.call('POST', `/admin/appeals/${appeal.json().id}/decide`, second.token, { outcome: 'overturned', note: 'Fine.' });
      expect(overturned.statusCode, overturned.body).toBe(200);
      expect(await status(item.id)).toBe('published');
      expect(onPublic(keys)).toEqual([true, true]);
      expect(await sees(friend)).toEqual([item.id]);
      expect((await call(friend, 'GET', `/roj/memories/${memory.id}`)).json().items.map((i: RojItem) => i.id)).toEqual([item.id]);
    });

    it('a year after the decision keeps the picture of one still in a memory, and forgets that of one since deleted', async () => {
      const [me, friend] = await pair();
      const [kept, gone] = [(await upload(me)).imageMediaId, (await upload(me)).imageMediaId];
      const items = [await post(me, { kind: 'photo', pictureKey: kept }), await post(me, { kind: 'photo', pictureKey: gone })];
      await call(me, 'POST', '/roj/memories', { title: 'Sal', items: [items[0]!.id] });
      const cases: string[] = [];
      for (const { id } of items) {
        await report(friend, id);
        cases.push((await reportCase(id)).id);
        await decideCase(cases.at(-1)!, { outcome: 'no_violation' });
      }
      expect((await call(me, 'DELETE', `/roj/${items[1]!.id}`)).statusCode).toBe(204);
      const privately = (await kit.upload(gone))!.private_key!;
      expect(storage.evidence.has(privately)).toBe(true);

      await pool.query(`UPDATE moderation_cases SET resolved_at = now() - interval '366 days' WHERE id = ANY($1::uuid[])`, [cases]);
      await pool.query(`UPDATE media_uploads SET withdrawn_at = now() - interval '366 days' WHERE key = $1`, [gone]);
      // the sweeps as the worker runs them
      await new ModerationQueueService(pool).pruneEvidence();
      await app.pictures.expireRefused();
      await new MediaService(pool, storage).cleanupOrphans();
      expect(onPublic([kept, gone])).toEqual([true, false]);
      expect(await kit.upload(kept)).toMatchObject({ confirmed: true, scan_status: 'cleared' });
      expect(await kit.upload(gone)).toBeUndefined();
      expect(storage.evidence.has(privately)).toBe(false);
      expect(await sees(friend)).toEqual([items[0]!.id]);
    });

    it('hides from everyone once enough people report it, until a person decides', async () => {
      const [me, friend] = await pair();
      const others = [await kit.person(`x${n}`), await kit.person(`y${n}`)];
      for (const o of others) await befriend(pool, me.id, o.id);
      const key = (await upload(me)).imageMediaId;
      const item = await post(me, { kind: 'photo', pictureKey: key });
      for (const [i, who] of [friend, ...others].entries()) {
        expect((await report(who, item.id, 'sexual')).statusCode).toBeLessThan(300);
        expect(await status(item.id)).toBe(i < 2 ? 'published' : 'held');
      }
      expect(await sees(friend)).toEqual([]);
      expect(onPublic([key])).toEqual([false]);
      const waiting = await pictureCase(me, 'reported');
      const res = await staffKit.call('POST', `/admin/pictures/${waiting.caseId}/decide`, admin.token, { decision: 'approve' });
      expect(res.statusCode, res.body).toBe(200);
      expect(await sees(friend)).toEqual([item.id]);
      expect(onPublic([key])).toEqual([true]);
    });
  });

  describe('with a banned account', () => {
    const ban = async (who: RojPersonRef, choice: string) => {
      const res = await staffKit.call('POST', `/admin/users/${who.id}/sanctions`, admin.token, {
        policy: 'harassment', statement: 'You kept sending hurtful messages.', kind: 'suspension', durationHours: 48, content: { choice },
      });
      expect(res.statusCode, res.body).toBe(201);
      return res.json();
    };
    const settle = async () => {
      for (const userId of await takedownsToSettle(pool)) await inTransaction(pool, (c) => settleTakedowns(c, userId));
    };

    it('is hidden with the rest, and comes back when the ban is lifted as it was', async () => {
      const [me, friend] = await pair();
      const keys = [(await upload(me)).imageMediaId, (await upload(me)).imageMediaId, await heldUpload(me)];
      const up = await post(me, { kind: 'rubiru', pictureKey: keys[0], faceKey: keys[1] });
      const waiting = await post(me, { kind: 'photo', pictureKey: keys[2] });
      expect((await staffKit.call('GET', `/admin/users/${me.id}/content-summary`, admin.token)).json().summary).toMatchObject({ posts: 2, pictures: 3 });
      expect((await ban(me, 'hide')).takedown).toMatchObject({ posts: 2 });
      expect([await status(up.id), await status(waiting.id), await sees(friend)]).toEqual(['removed', 'removed', []]);
      // and no sweep takes the files of something that may come back
      await new MediaService(pool, storage).cleanupOrphans();

      expect((await staffKit.call('POST', `/admin/users/${me.id}/unban`, admin.token, { reason: 'Sorted out.' })).statusCode).toBe(200);
      await settle();
      expect([await status(up.id), await status(waiting.id)]).toEqual(['published', 'held']);
      expect(await sees(friend)).toEqual([up.id]);
      expect(onPublic(keys)).toEqual([true, true, false]);
    });

    it('leaves the public bucket with both pictures on a removal, and is deleted for good after the waiting time', async () => {
      const [me] = await pair();
      const keys = [(await upload(me)).imageMediaId, (await upload(me)).imageMediaId];
      const item = await post(me, { kind: 'rubiru', pictureKey: keys[0], faceKey: keys[1] });
      expect((await ban(me, 'remove')).takedown).toMatchObject({ posts: 1, pictures: 2 });
      expect([await status(item.id), ...onPublic(keys)]).toEqual(['removed', false, false]);
      await pool.query(`UPDATE ban_takedowns SET purge_after = now() - interval '1 second' WHERE user_id = $1`, [me.id]);
      await purgeDue(pool);
      expect(await status(item.id)).toBeNull();
      expect(onPublic(keys)).toEqual([false, false]);
    });
  });

  describe('exported and erased', () => {
    it('exports what someone shared with who opened it, their memories, and what they opened and answered', async () => {
      const [me, friend] = await pair();
      const keys = [(await upload(me)).imageMediaId, (await upload(me)).imageMediaId];
      const item = await post(me, { kind: 'rubiru', pictureKey: keys[0], faceKey: keys[1], layers: saying('Roja min') });
      await call(me, 'POST', '/roj/memories', { title: 'Havîn', items: [item.id] });
      await call(friend, 'PUT', `/roj/${item.id}/reaction`, { emoji: '😮' });
      await call(friend, 'POST', `/chat/${me.id}/messages`, { body: 'Çi xweş e', rojId: item.id });

      const gdpr = new GdprService(pool, { storage });
      const mine = await gdpr.buildExport(me.id);
      expect(mine.roj).toMatchObject({
        shared: [{ id: item.id, kind: 'rubiru', pictureUrl: `https://cdn.test/${keys[0]}`, faceUrl: `https://cdn.test/${keys[1]}`, status: 'published',
          openedBy: [{ username: friend.username, reaction: '😮' }] }],
        memories: [{ title: 'Havîn', days: [item.id] }],
        opened: [],
      });
      expect(JSON.stringify(mine.roj)).toContain('Roja min');
      const theirs = await gdpr.buildExport(friend.id);
      expect(theirs.roj).toMatchObject({ shared: [], memories: [], opened: [{ of_person: me.username, reaction: '😮' }] });
      // the picture is its owner's, so the friend's copy never links it
      for (const key of keys) expect(JSON.stringify(theirs)).not.toContain(key);
    });

    it('erases a closed account’s Roj, both pictures of each, its memories and what it opened, and nobody else’s', async () => {
      const [me, friend] = await pair();
      const keys = [(await upload(me)).imageMediaId, (await upload(me)).imageMediaId, await heldUpload(me)];
      const theirKey = (await upload(friend)).imageMediaId;
      const item = await post(me, { kind: 'rubiru', pictureKey: keys[0], faceKey: keys[1] });
      const heldItem = await post(me, { kind: 'photo', pictureKey: keys[2] });
      await call(me, 'POST', '/roj/memories', { title: 'Havîn', items: [item.id] });
      const theirs = await post(friend, { kind: 'photo', pictureKey: theirKey });
      await call(me, 'POST', '/roj/seen', { ids: [theirs.id] });
      await call(friend, 'POST', '/roj/seen', { ids: [item.id] });

      await new GdprService(pool, { storage }).closeNow(me.id, 'no_birth_month');
      expect([await status(item.id), await status(heldItem.id), await status(theirs.id)]).toEqual([null, null, 'published']);
      expect(onPublic([...keys, theirKey])).toEqual([false, false, false, true]);
      expect(storage.purged).toEqual(expect.arrayContaining(keys.slice(0, 2)));
      expect([await kit.upload(keys[0]!), await kit.upload(keys[1]!)]).toEqual([undefined, undefined]);
      for (const sql of [`SELECT 1 FROM roj_memories WHERE user_id = $1`, `SELECT 1 FROM roj_seen WHERE viewer_id = $1`, `SELECT 1 FROM roj_day_counts WHERE user_id = $1`]) {
        expect((await pool.query(sql, [me.id])).rowCount, sql).toBe(0);
      }
    });

    it('erases both pictures even where their uploads no longer say whose they are', async () => {
      const [me] = await pair();
      const keys = [(await upload(me)).imageMediaId, (await upload(me)).imageMediaId];
      await post(me, { kind: 'rubiru', pictureKey: keys[0], faceKey: keys[1] });
      await pool.query(`UPDATE media_uploads SET uploader_id = NULL WHERE key = ANY($1::text[])`, [keys]);
      await new GdprService(pool, { storage }).closeNow(me.id, 'no_birth_month');
      expect(onPublic(keys)).toEqual([false, false]);
      expect([await kit.upload(keys[0]!), await kit.upload(keys[1]!)]).toEqual([undefined, undefined]);
    });

    it('never takes a file that somebody else’s Roj shows', async () => {
      const [me, friend] = await pair();
      const key = await picture(me);
      const id = await shared(friend, { pictures: [key] });
      await new GdprService(pool, { storage }).closeNow(me.id, 'no_birth_month');
      expect([await status(id), ...onPublic([key])]).toEqual(['published', true]);
    });

    it('keeps a reported Roj’s picture as evidence when its account is erased, off the public bucket', async () => {
      const [me, friend] = await pair();
      const key = (await upload(me)).imageMediaId;
      const item = await post(me, { kind: 'photo', pictureKey: key });
      await report(friend, item.id);
      await new GdprService(pool, { storage }).closeNow(me.id, 'no_birth_month');
      expect(await status(item.id)).toBeNull();
      expect(onPublic([key])).toEqual([false]);
      expect(storage.evidence.has(evidenceObjectKey(key))).toBe(true);
    });

    it('leaves nothing of a child profile, though a child can share none', async () => {
      const [parent] = await pair();
      const child = await kit.person(`kid${n}`, { years: 8 });
      const key = await picture(child);
      const id = await shared(child, { pictures: [key] });
      await pool.query(`UPDATE users SET kind = 'child' WHERE id = $1`, [child.id]);
      await pool.query(`INSERT INTO child_profiles (user_id, parent_id, consent_version, consented_at) VALUES ($1, $2, '1', now())`, [child.id, parent.id]);
      expect(await new GdprService(pool, { storage }).deleteChildProfile(child.id)).toBe(true);
      expect([await status(id), ...onPublic([key])]).toEqual([null, false]);
      expect(await kit.upload(key)).toBeUndefined();
    });
  });
});
