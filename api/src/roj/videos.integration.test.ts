/**
 * A video on somebody's day, from the phone's upload to the numbers the console shows, against real Postgres with an in-memory
 * bucket and stand-ins for the picture checker and for the program that takes a video apart (media/video.test.ts runs that one).
 */
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { ROJ_VIDEOS_PER_DAY, ROJ_VIDEOS_SEEN_FIRST, type AdminVideos, type PictureCaseList, type RojItem, type RojTray, type RojVideoPosters, type RojVideoUpload } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { GdprService } from '../gdpr/service.js';
import type { VideoTool } from '../media/video.js';
import { StubImageScanner } from '../moderation/image-scanner.js';
import { evidenceObjectKey } from '../moderation/pseudonym.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';
import { rojKit, saying, type RojPersonRef } from '../test/roj.js';
import { befriend } from '../test/social.js';
import { deleteEndedRoj } from './cleanup.js';

const DATABASE_URL = process.env.DATABASE_URL;
const SECONDS = 9_000;

/** Reads "too long" and "torn" off the bytes, and gives two pictures for any video, once `held` lets it. */
const tool: VideoTool & { fail: boolean; held: Promise<void> } = {
  fail: false,
  held: Promise.resolve(),
  clean: async (raw) => {
    const said = raw.toString();
    if (said.includes('too long')) return { ok: false, problem: 'too-long' };
    if (said.includes('torn')) return { ok: false, problem: 'unreadable' };
    return { ok: true, bytes: Buffer.from(`clean ${said}`), ms: SECONDS, width: 720, height: 1280 };
  },
  frames: async (video) => {
    await tool.held;
    if (tool.fail) throw new Error('no room to work in');
    return { first: Buffer.from(`first of ${video.toString()}`), checked: [Buffer.from('one'), Buffer.from('two')] };
  },
};

describe.skipIf(!DATABASE_URL)('videos on a day (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL: process.env.REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const stub = new StubImageScanner();
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'rv', 240);
  const staffKit = moderationKit(() => app, () => pool, 'rvs', 241);
  const { call, storage } = kit;
  let staff: Person;
  let n = 0;

  const member = (id: string) => pool.query(`UPDATE users SET premium_until = now() + interval '30 days' WHERE id = $1`, [id]);
  /** Videos of theirs a person looked at and let through before, so that the next goes up by itself. */
  const known = (who: RojPersonRef) =>
    pool.query(
      `INSERT INTO image_scans (media_key, surface, action, model_version, status, uploader_id)
       SELECT 'roj-video/' || gen_random_uuid() || '.mp4', 'video', 'gate', 'people', 'reversed', $1 FROM generate_series(1, $2)`,
      [who.id, ROJ_VIDEOS_SEEN_FIRST],
    );
  /** A member and a friend of theirs. */
  const pair = async (opts: { known?: boolean } = {}): Promise<[RojPersonRef, RojPersonRef]> => {
    n++;
    const two: [RojPersonRef, RojPersonRef] = [await kit.person(`a${n}`), await kit.person(`b${n}`)];
    await befriend(pool, two[0].id, two[1].id);
    await member(two[0].id);
    if (opts.known ?? true) await known(two[0]);
    return two;
  };
  const start = (who: RojPersonRef, body: unknown = { type: 'video/quicktime', bytes: 900 }) => call(who, 'POST', '/roj/videos', body);
  const started = async (who: RojPersonRef): Promise<RojVideoUpload> => {
    const res = await start(who);
    expect(res.statusCode, res.body).toBe(201);
    return res.json();
  };
  const keyOf = (id: string): string => `roj-video/${id}.mp4`;
  /** Its bytes in storage, as the phone put them there itself. */
  const sent = async (who: RojPersonRef, bytes = `video ${randomUUID()}`): Promise<string> => {
    const { id } = await started(who);
    storage.evidence.set(evidenceObjectKey(keyOf(id)), Buffer.from(bytes));
    return id;
  };
  const share = (who: RojPersonRef, videoId: string, more: object = {}) => call(who, 'POST', '/roj', { kind: 'video', videoId, audience: 'friends', ...more });
  const shared = async (who: RojPersonRef, more: object = {}): Promise<RojItem> => {
    const res = await share(who, await sent(who), more);
    expect(res.statusCode, res.body).toBe(201);
    return res.json();
  };
  /** One whose pictures are not taken out before `ready`, for what holds until it goes up. */
  const beingMade = async (who: RojPersonRef, more: object = {}): Promise<{ item: RojItem; ready: () => Promise<void> }> => {
    let begin = (): void => undefined;
    tool.held = new Promise((go) => (begin = go));
    const item = await shared(who, more);
    return { item, ready: () => (begin(), app.rojVideos.settled()) };
  };
  const up = async (who: RojPersonRef, more: object = {}): Promise<RojItem> => {
    const item = await shared(who, more);
    await app.rojVideos.settled();
    return item;
  };
  const tray = async (who: RojPersonRef): Promise<RojTray> => (await call(who, 'GET', '/roj')).json();
  const own = async (who: RojPersonRef, id: string): Promise<RojItem | undefined> => (await tray(who)).own.find((i) => i.id === id);
  const seen = async (who: RojPersonRef, id: string): Promise<RojItem | undefined> => (await tray(who)).friends.flatMap((d) => d.items).find((i) => i.id === id);
  const row = async (id: string) =>
    (await pool.query<{ status: string; hours: number; picture_key: string | null }>(
      `SELECT status, picture_key, (extract(epoch FROM expires_at - now()) / 3600)::float8 AS hours FROM roj_items WHERE id = $1`, [id])).rows[0];
  const caseOf = async (owner: RojPersonRef, view = 'waiting') =>
    ((await staffKit.call('GET', `/admin/pictures?view=${view}`, staff.token)).json() as PictureCaseList).items.find((i) => i.owner?.id === owner.id);
  const decide = async (owner: RojPersonRef, body: unknown): Promise<void> => {
    const res = await staffKit.call('POST', `/admin/pictures/${(await caseOf(owner))!.caseId}/decide`, staff.token, body);
    expect(res.statusCode, res.body).toBe(200);
  };
  const numbers = async (query: string): Promise<AdminVideos> => (await staffKit.call('GET', `/admin/videos?${query}`, staff.token)).json();
  const posters = async (to: RojVideoPosters): Promise<void> => {
    const res = await staffKit.call('PUT', '/admin/videos/posters', staff.token, { posters: to });
    expect(res.json(), res.body).toEqual({ posters: to });
  };
  /** The video and its first picture in storage, by the address its owner was given. */
  const filesOf = (item: RojItem): string[] => {
    const id = /roj-video\/([0-9a-f-]{36})/.exec(item.video!.url!)![1]!;
    return [keyOf(id), `roj-video/${id}.jpg`];
  };
  const onPublic = (item: RojItem): boolean[] => filesOf(item).map((key) => storage.objects.has(key));

  beforeAll(async () => {
    app = buildApp(config, { moderation: { imageScanner: stub, videoTool: tool, moderatorCount: async () => 2, mailer: { send: async () => undefined } } });
    app.decorate('storage', storage);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    staff = await staffKit.admin('adm', ['moderator']);
  });

  afterAll(async () => {
    await posters('plus');
    kit.ids.push(staff.id);
    await kit.clean();
    await pool.end();
    await app.close();
  });

  describe('who may share one', () => {
    it('is a grown-up member while the console says members, any grown-up when it says everyone, and nobody when it says so', async () => {
      const [me, friend] = await pair();
      const teen = await kit.person(`t${n}`, { years: 16 });
      await member(teen.id);
      const codes = async () => Promise.all([me, friend, teen].map(async (who) => { const r = await start(who); return r.statusCode === 201 ? 'open' : r.json().code; }));
      expect((await tray(me)).videos).toBe('plus');
      expect(await codes()).toEqual(['open', 'VIDEOS_FOR_MEMBERS', 'VIDEOS_CLOSED']);
      await posters('everyone');
      expect((await tray(me)).videos).toBe('everyone');
      expect(await codes()).toEqual(['open', 'open', 'VIDEOS_CLOSED']);
      await posters('nobody');
      expect(await codes()).toEqual(['VIDEOS_CLOSED', 'VIDEOS_CLOSED', 'VIDEOS_CLOSED']);
      await posters('plus');
    });

    it('takes no other kind of file and none too large', async () => {
      const [me] = await pair();
      expect((await start(me, { type: 'video/webm', bytes: 900 })).statusCode).toBe(400);
      expect((await start(me, { type: 'video/mp4', bytes: 13 * 1024 * 1024 })).statusCode).toBe(400);
    });
  });

  describe('on its way up', () => {
    it('is the owner’s alone while its pictures are checked, and then a friend sees it for a whole day', async () => {
      const [me, friend] = await pair();
      const { item, ready } = await beingMade(me, { layers: saying('Li çiyê') });
      expect(item).toMatchObject({ kind: 'video', checking: true, making: true, video: { ms: SECONDS } });
      expect(await seen(friend, item.id)).toBeUndefined();
      await ready();
      const mine = (await own(me, item.id))!;
      expect(mine.making).toBeUndefined();
      expect(mine.checking).toBeUndefined();
      const theirs = (await seen(friend, item.id))!;
      expect(theirs.video).toEqual({ url: expect.stringMatching(/^https:\/\/cdn\.test\/roj-video\/.*\.mp4$/), ms: SECONDS });
      expect(theirs.picture).toMatch(/\.jpg$/);
      expect((await row(item.id))!.hours).toBeGreaterThan(23.9);
      expect(storage.objects.get(theirs.video!.url!.replace('https://cdn.test/', ''))!.toString()).toMatch(/^clean video/);
    });

    it('comes by way of the server too, and never without its bytes, twice, or as somebody else’s', async () => {
      const [me, friend] = await pair();
      const { id } = await started(me);
      expect((await share(me, id)).json().code).toBe('VIDEO_NOT_ARRIVED');
      const put = (who: RojPersonRef) =>
        app.inject({ method: 'PUT', url: `/roj/videos/${id}`, headers: { authorization: `Bearer ${who.token}`, 'content-type': 'video/quicktime' }, payload: Buffer.from('mine'), remoteAddress: kit.ip() });
      expect((await put(friend)).statusCode).toBe(404);
      expect((await put(me)).statusCode).toBe(200);
      // never at the address it is public under later, where one bucket for both would serve it unchecked
      expect([keyOf(id), evidenceObjectKey(keyOf(id))].map((key) => storage.evidence.has(key))).toEqual([false, true]);
      await member(friend.id);
      expect((await share(friend, id)).json().code).toBe('VIDEO_NOT_FOUND');
      expect((await share(me, id)).statusCode).toBe(201);
      expect((await share(me, id)).json().code).toBe('VIDEO_SHARED');
      await app.rojVideos.settled();
    });

    it('is refused when it is too long, unreadable, or was taken down before', async () => {
      const [me] = await pair();
      const code = async (bytes: string) => (await share(me, await sent(me, bytes))).json().code;
      expect(await code('too long')).toBe('VIDEO_TOO_LONG');
      expect(await code('torn')).toBe('INVALID_VIDEO');
      const bytes = `bad ${randomUUID()}`;
      await pool.query(
        `INSERT INTO media_uploads (key, content_type, content_length, kind, uploader_id, scan_status, content_sha256) VALUES ($1, 'video/mp4', 5, 'roj-video', $2, 'blocked', $3)`,
        [`roj-video/${randomUUID()}.mp4`, me.id, createHash('sha256').update(`clean ${bytes}`).digest('hex')],
      );
      expect(await code(bytes)).toBe('MEDIA_REJECTED');
    });

    it('stops at the day’s videos, with the day’s other posts still open', async () => {
      const [me] = await pair();
      for (let i = 0; i < ROJ_VIDEOS_PER_DAY; i++) await up(me);
      const more = await share(me, await sent(me));
      expect([more.statusCode, more.json().code, more.json().details.limit]).toEqual([429, 'LIMIT_REACHED', 'videos_per_day']);
      expect((await call(me, 'POST', '/roj', { kind: 'words', ground: 'tea', layers: saying('Roj baş') })).statusCode).toBe(201);
    });
  });

  describe('looked at first', () => {
    it('waits for a person while somebody is new, and its day begins once it is let through', async () => {
      const [me, friend] = await pair({ known: false });
      const item = await up(me);
      expect(await own(me, item.id)).toMatchObject({ checking: true, video: { url: expect.stringContaining('signed.test') } });
      expect((await own(me, item.id))!.making).toBeUndefined();
      expect(await seen(friend, item.id)).toBeUndefined();
      await pool.query(`UPDATE roj_items SET created_at = created_at - interval '5 hours', expires_at = expires_at - interval '5 hours' WHERE id = $1`, [item.id]);
      expect(await caseOf(me)).toMatchObject({ surface: 'video', status: 'open' });
      await decide(me, { decision: 'approve' });
      expect(await seen(friend, item.id)).toBeDefined();
      expect((await row(item.id))!.hours).toBeGreaterThan(23.9);
    });

    it('waits when the check doubts one of its pictures, and never goes up once it is removed', async () => {
      const [me, friend] = await pair();
      stub.queue({ suggestive: 'possible' });
      const item = await up(me);
      expect((await row(item.id))!.status).toBe('held');
      await decide(me, { decision: 'remove', policy: 'sexual' });
      expect((await row(item.id))!.status).toBe('removed');
      expect(await seen(friend, item.id)).toBeUndefined();
      expect(onPublic(item)).toEqual([false, false]);
    });

    it('is tried again when its pictures could not be taken out, and is a person’s to look at when that never works', async () => {
      const [me] = await pair();
      tool.fail = true;
      const item = await up(me);
      expect((await own(me, item.id))!.making).toBe(true);
      expect(await app.rojVideos.sweep()).toBe(0);
      const later = (minutes: number) => pool.query(`UPDATE roj_items SET created_at = now() - make_interval(mins => $2), updated_at = now() - make_interval(mins => $2) WHERE id = $1`, [item.id, minutes]);
      await later(4);
      expect(await app.rojVideos.sweep()).toBe(1);
      await app.rojVideos.settled();
      expect((await own(me, item.id))!.making).toBe(true);
      await later(30);
      await app.rojVideos.sweep();
      await app.rojVideos.settled();
      tool.fail = false;
      expect((await own(me, item.id))!.making).toBeUndefined();
      expect(await caseOf(me)).toMatchObject({ surface: 'video' });
    });
  });

  describe('gone again', () => {
    it('leaves nothing on the public bucket when its owner deletes it, before and after it went up', async () => {
      const [me] = await pair();
      const item = await up(me);
      expect(onPublic(item)).toEqual([true, true]);
      expect((await call(me, 'DELETE', `/roj/${item.id}`)).statusCode).toBe(204);
      expect(onPublic(item)).toEqual([false, false]);
      expect(await row(item.id)).toBeUndefined();
      expect(storage.purged).toEqual(expect.arrayContaining(filesOf(item)));

      // while its pictures are still being taken out, nothing is left waiting either
      const { item: early, ready: takenOut } = await beingMade(me);
      expect((await call(me, 'DELETE', `/roj/${early.id}`)).statusCode).toBe(204);
      await takenOut();
      expect(await row(early.id)).toBeUndefined();
      expect(onPublic(early)).toEqual([false, false]);
      expect(await caseOf(me)).toBeUndefined();

      // nor when it is deleted in the moment its files are being made public
      const { item: late, ready: madePublic } = await beingMade(me);
      const publish = storage.publishFromEvidence;
      storage.publishFromEvidence = async (target, key, type) => {
        storage.publishFromEvidence = publish;
        expect((await call(me, 'DELETE', `/roj/${late.id}`)).statusCode).toBe(204);
        await publish(target, key, type);
      };
      await madePublic();
      expect(await row(late.id)).toBeUndefined();
      expect(onPublic(late)).toEqual([false, false]);
    });

    it('goes with its thirty days', async () => {
      const [me] = await pair();
      const item = await up(me);
      await pool.query(`UPDATE roj_items SET created_at = now() - interval '40 days', expires_at = now() - interval '39 days' WHERE id = $1`, [item.id]);
      await deleteEndedRoj(pool, storage);
      expect(await row(item.id)).toBeUndefined();
      expect(onPublic(item)).toEqual([false, false]);
    });

    it('is hidden and kept as evidence when a report about it is upheld', async () => {
      const [me, friend] = await pair();
      const item = await up(me);
      expect((await call(friend, 'POST', '/reports', { targetType: 'roj', targetId: item.id, category: 'harassment' })).statusCode).toBe(201);
      const found = await pool.query<{ id: string; evidence: Record<string, unknown> }>(`SELECT id, evidence FROM moderation_cases WHERE source = 'report' AND target_id = $1`, [item.id]);
      for (const key of filesOf(item)) expect(JSON.stringify(found.rows[0]!.evidence)).toContain(key);
      const res = await staffKit.call('POST', `/admin/moderation/cases/${found.rows[0]!.id}/decide`, staff.token, {
        outcome: 'actioned', policy: 'harassment', removeContent: true, actions: [{ target: 'subject', kind: 'content_removal', statement: 'This hurt someone.' }],
      });
      expect(res.statusCode, res.body).toBe(200);
      expect(await seen(friend, item.id)).toBeUndefined();
      expect((await row(item.id))!.status).toBe('removed');
      expect(onPublic(item)).toEqual([false, false]);
    });

    it('goes with the account, and is in its export until then', async () => {
      const [me] = await pair();
      const item = await up(me);
      const gdpr = new GdprService(pool, { storage });
      expect((await gdpr.buildExport(me.id)).roj).toMatchObject({ shared: [{ id: item.id, kind: 'video', videoUrl: `https://cdn.test/${filesOf(item)[0]}` }] });
      await gdpr.closeNow(me.id, 'no_birth_month');
      expect(await row(item.id)).toBeUndefined();
      expect(onPublic(item)).toEqual([false, false]);
    });
  });

  describe('its numbers', () => {
    it('counts looks, ends, reactions, loving eyes and chats for the console, in the order asked for', async () => {
      const [me, friend] = await pair();
      const [other, third] = await pair();
      await befriend(pool, me.id, third.id);
      const item = await up(me);
      const quiet = await up(other);
      for (const [who, ms, ended] of [[friend, SECONDS, true], [third, 1_500, false]] as const) {
        expect((await call(who, 'POST', '/roj/seen', { ids: [item.id] })).statusCode).toBeLessThan(300);
        expect((await call(who, 'POST', `/roj/${item.id}/watched`, { ms, ended })).statusCode).toBe(204);
      }
      // a second look that stopped early takes nothing back
      await call(friend, 'POST', `/roj/${item.id}/watched`, { ms: 100, ended: false });
      expect((await call(friend, 'PUT', `/roj/${item.id}/reaction`, { emoji: '😍' })).statusCode).toBeLessThan(300);
      const link = `https://hevalo.app/app/day/${item.id}`;
      for (const words of [link, `${link}\nBinêre`]) expect((await call(third, 'POST', `/chat/${me.id}/messages`, { body: words })).statusCode).toBeLessThan(300);
      await call(me, 'POST', `/chat/${third.id}/messages`, { body: link });

      await pool.query(`UPDATE users SET created_at = now() WHERE id = $1`, [friend.id]);
      const list = await numbers('sort=reactions');
      const mine = list.videos.find((v) => v.id === item.id)!;
      expect(mine).toMatchObject({
        by: { id: me.id }, standing: 'live', ms: SECONDS, seen: 2, ended: 1, reactions: 1, likes: 1, shares: 1, fromNew: 1, reports: 0, teamSaw: null, reactedTo: 0,
        each: [{ reaction: '😍', count: 1 }], video: expect.stringContaining('.mp4'),
      });
      expect(list.videos.findIndex((v) => v.id === item.id)).toBeLessThan(list.videos.findIndex((v) => v.id === quiet.id));
      expect((await numbers('sort=newest')).videos[0]!.id).toBe(quiet.id);

      const unwatched = async () => (await numbers('view=unwatched')).videos.map((v) => v.id);
      expect(await unwatched()).toContain(item.id);
      expect((await staffKit.call('PUT', `/admin/videos/${item.id}/watched`, staff.token, { watched: true })).statusCode).toBe(204);
      expect(await unwatched()).not.toContain(item.id);
      expect((await numbers('sort=newest')).videos.find((v) => v.id === item.id)!.teamSaw).toMatchObject({ by: staff.username });
      expect((await numbers('from=2020-01-01&to=2020-01-02')).total).toBe(0);
    });

    it('is hidden by whoever watches it for the team until it is decided, and keeps the end it had', async () => {
      const [me, friend] = await pair();
      const item = await up(me);
      await pool.query(`UPDATE roj_items SET expires_at = now() + interval '3 hours', created_at = now() - interval '22 hours' WHERE id = $1`, [item.id]);
      const hide = () => staffKit.call('POST', `/admin/videos/${item.id}/hide`, staff.token);
      const { caseId } = (await hide()).json() as { caseId: string };
      expect(await caseOf(me)).toMatchObject({ caseId, surface: 'video', origin: 'held' });
      expect(await seen(friend, item.id)).toBeUndefined();
      expect(onPublic(item)).toEqual([false, false]);
      expect((await numbers('view=waiting')).videos.find((v) => v.id === item.id)).toMatchObject({ standing: 'waiting', video: null, picture: null });
      expect((await hide()).statusCode).toBe(404);
      await decide(me, { decision: 'approve' });
      expect(await seen(friend, item.id)).toBeDefined();
      expect((await row(item.id))!.hours).toBeLessThan(3.1);
    });

    it('is only for the team', async () => {
      const [me] = await pair();
      expect((await call(me, 'GET', '/admin/videos')).statusCode).toBe(404);
      expect((await call(me, 'PUT', '/admin/videos/posters', { posters: 'everyone' })).statusCode).toBe(404);
    });
  });
});
