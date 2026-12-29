/**
 * Stickers people make, end to end against real Postgres with an in-memory bucket and a stub checker: cut from a photo or
 * a drawing, kept, deleted; who may put one where; and what checks, reports, bans, exports and erasure do with them.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import sharp from 'sharp';
import { DEFAULT_PAPER, OWN_STICKERS_MAX, ownStickerId, type MadeSticker, type OwnSticker, type PictureCaseList } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { GdprService } from '../gdpr/service.js';
import { StubImageScanner } from '../moderation/image-scanner.js';
import { purgeDue, settleTakedowns, takedownsToSettle } from '../moderation/takedown.js';
import { inTransaction } from '../moderation/tx.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';
import { rojKit, saying, type RojPersonRef } from '../test/roj.js';
import { befriend } from '../test/social.js';
import { STICKER_SIDE } from './cut.js';

const DATABASE_URL = process.env.DATABASE_URL;
const CIRCLE = Array.from({ length: 41 }, (_, i) => (i / 40) * Math.PI * 2).flatMap((t) => [500 + 260 * Math.cos(t), 500 + 260 * Math.sin(t)]);
const LINE = { tool: 'pen', color: 'navy', width: 12, points: CIRCLE.map((v) => Math.round(v * 10) / 10) };

describe.skipIf(!DATABASE_URL)('stickers people make (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const stub = new StubImageScanner();
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'os', 236);
  const staffKit = moderationKit(() => app, () => pool, 'oss', 237);
  const { call, storage } = kit;
  let admin: Person;
  let second: Person;
  let n = 0;

  const pair = async (years?: number): Promise<[RojPersonRef, RojPersonRef]> => {
    n++;
    const two: [RojPersonRef, RojPersonRef] = [await kit.person(`a${n}`), await kit.person(`b${n}`, years === undefined ? {} : { years })];
    await befriend(pool, two[0].id, two[1].id);
    return two;
  };
  /** A photo of its own, blue at its corners and another colour in the middle. */
  const photo = (): Promise<Buffer> => {
    const color = `rgb(${[0, 0, 0].map(() => Math.floor(Math.random() * 200)).join(',')})`;
    return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#00f"/><circle cx="300" cy="300" r="250" fill="${color}"/></svg>`)).png().toBuffer();
  };
  const send = async (who: RojPersonRef, cut = 'round', payload?: Buffer) =>
    app.inject({
      method: 'POST', url: `/me/stickers/own?cut=${cut}`, headers: { authorization: `Bearer ${who.token}`, 'content-type': 'image/png' },
      payload: payload ?? (await photo()), remoteAddress: kit.ip(),
    });
  const make = async (who: RojPersonRef): Promise<OwnSticker> => {
    const res = await send(who);
    expect(res.statusCode, res.body).toBe(201);
    return (res.json() as MadeSticker).sticker;
  };
  const makeHeld = async (who: RojPersonRef): Promise<OwnSticker> => {
    stub.queue({ suggestive: 'possible' });
    const res = await send(who);
    expect(res.json(), res.body).toEqual({ sticker: expect.any(String), url: expect.stringMatching(/^https:\/\/signed\.test\/evidence\//), checking: true });
    return (res.json() as MadeSticker).sticker;
  };
  const own = async (who: RojPersonRef): Promise<MadeSticker[]> => (await call(who, 'GET', '/me/stickers')).json().own;
  const keyOf = async (sticker: OwnSticker): Promise<string> =>
    (await pool.query<{ picture_key: string }>(`SELECT picture_key FROM own_stickers WHERE id = $1`, [ownStickerId(sticker)])).rows[0]!.picture_key;
  /** Where the picture of one leads somebody who is signed in nowhere, or null. */
  const shown = async (sticker: OwnSticker): Promise<string | null> => {
    const res = await app.inject({ method: 'GET', url: `/stickers/${ownStickerId(sticker)}`, remoteAddress: kit.ip() });
    expect([302, 404]).toContain(res.statusCode);
    return res.statusCode === 302 ? String(res.headers.location) : null;
  };
  const paper = (kind: string) => ({ paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [{ kind, x: 500, y: 400, size: 260, turn: 0 }] });
  const post = (who: RojPersonRef, kind: string) => call(who, 'POST', '/library/posts', { body: `Roj baş ${randomUUID()}`, language: 'ku', decor: paper(kind) });
  const reportCase = async (type: string, id: string) =>
    (await pool.query<{ id: string; evidence: Record<string, unknown> }>(`SELECT id, evidence FROM moderation_cases WHERE source = 'report' AND target_type = $1 AND target_id = $2`, [type, id])).rows[0]!;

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

  describe('making one', () => {
    it('cuts a photo in its shape, keeps nothing of what was cut away, and shows it to everybody', async () => {
      const me = await kit.person('m1');
      const sticker = await make(me);
      const key = await keyOf(sticker);
      expect(await shown(sticker)).toBe(`https://cdn.test/${key}`);
      expect(await own(me)).toEqual([{ sticker, url: `https://cdn.test/${key}`, checking: false }]);
      const { data, info } = await sharp(storage.objects.get(key)!).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      expect([info.width, info.height]).toEqual([STICKER_SIDE, STICKER_SIDE]);
      const at = (x: number, y: number) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
      expect(at(4, 4)).toEqual([0, 0, 0, 0]);
      expect(at(256, 256)[3]).toBe(255);
      // the edge is white paper
      expect(Math.min(...at(256, 15).slice(0, 3))).toBeGreaterThan(235);
    });

    it('makes one of a drawing, white where its lines shut something in', async () => {
      const me = await kit.person('m2');
      const res = await call(me, 'POST', '/me/stickers/own/drawing', { strokes: [LINE] });
      expect(res.statusCode, res.body).toBe(201);
      const { data, info } = await sharp(storage.objects.get(await keyOf(res.json().sticker))!).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const middle = (info.height / 2) * info.width * 4 + (info.width / 2) * 4;
      expect(Math.min(...data.subarray(middle, middle + 4))).toBeGreaterThan(235);
      expect((await call(me, 'POST', '/me/stickers/own/drawing', { strokes: [{ ...LINE, points: [500, 500] }] })).json().code).toBe('EMPTY_STICKER');
    });

    it('refuses a cut that is none, what is no picture, and more than a person keeps', async () => {
      const me = await kit.person('m3');
      expect((await send(me, 'line:1.2')).json().code).toBe('BAD_CUT');
      expect((await send(me, 'round', Buffer.from('no picture'))).statusCode).toBe(415);
      await pool.query(`INSERT INTO own_stickers (user_id, picture_key) SELECT u.id, 'image-post/full-' || u.id || g || '.webp' FROM users u, generate_series(1, $2::int) g WHERE u.id = $1`, [me.id, OWN_STICKERS_MAX]);
      await pool.query(`INSERT INTO media_uploads (key, content_type, content_length, scan_status, uploader_id) SELECT picture_key, 'image/webp', 1, 'cleared', user_id FROM own_stickers WHERE user_id = $1`, [me.id]);
      const res = await send(me);
      expect([res.statusCode, res.json().code, res.json().details]).toEqual([409, 'LIMIT_REACHED', { limit: 'own_stickers', max: OWN_STICKERS_MAX }]);
    });

    it('is refused when the check finds something explicit, and never kept', async () => {
      const me = await kit.person('m4');
      stub.queue({ sexual: 'certain' });
      const res = await send(me);
      expect([res.statusCode, res.json().code]).toEqual([422, 'IMAGE_REJECTED']);
      expect(await own(me)).toEqual([]);
    });

    it('waits for a person when the check is unsure: its maker sees it and can use it nowhere until it is cleared', async () => {
      const me = await kit.person('m5');
      const sticker = await makeHeld(me);
      expect([await shown(sticker), (await post(me, sticker)).json().code]).toEqual([null, 'NO_STICKER']);
      const list = (await staffKit.call('GET', '/admin/pictures?view=waiting', admin.token)).json() as PictureCaseList;
      const res = await staffKit.call('POST', `/admin/pictures/${list.items.find((i) => i.owner?.id === me.id)!.caseId}/decide`, admin.token, { decision: 'approve' });
      expect(res.statusCode, res.body).toBe(200);
      expect(await shown(sticker)).not.toBeNull();
      expect((await post(me, sticker)).statusCode).toBe(201);
      const told = await pool.query<{ body: string; data: Record<string, unknown> }>(`SELECT body, data FROM notifications WHERE user_id = $1`, [me.id]);
      expect(told.rows[0]!.data).toMatchObject({ kind: 'picture_review', outcome: 'approved', target: { type: 'own_sticker', id: ownStickerId(sticker) } });
      expect(told.rows[0]!.body).toBe('Your picture was checked and it’s fine. Your sticker is ready to use.');
    });

    it('is not for a guest, a child, or somebody who may not share pictures', async () => {
      const me = await kit.person('m6');
      await pool.query(`INSERT INTO sanctions (user_id, kind, policy, statement, starts_at, ends_at) VALUES ($1, 'feature_limit', 'spam', 'x', now(), now() + interval '1 day')`, [me.id]);
      expect((await send(me)).statusCode).toBe(403);
      expect((await app.inject({ method: 'POST', url: '/me/stickers/own?cut=round', headers: { 'content-type': 'image/png' }, payload: await photo(), remoteAddress: kit.ip() })).statusCode).toBe(401);
    });
  });

  describe('using one', () => {
    it('is its maker’s alone, on a post, a day, a comment and in a chat', async () => {
      const [me, friend] = await pair();
      const sticker = await make(me);
      const made = await post(me, sticker);
      expect(made.statusCode, made.body).toBe(201);
      const postId = made.json().id;
      const day = { kind: 'words', ground: 'tea', layers: { ...saying('Roj baş'), stickers: [{ kind: sticker, x: 500, y: 700, size: 300, turn: 0 }] } };
      const places: Array<[string, Record<string, unknown>]> = [
        ['/library/posts', { body: 'Silav', language: 'ku', decor: paper(sticker) }],
        ['/roj', day],
        [`/library/posts/${postId}/comments`, { sticker }],
      ];
      for (const [path, body] of places) {
        const [mine, theirs] = [await call(me, 'POST', path, body), await call(friend, 'POST', path, body)];
        expect([mine.statusCode, theirs.json().code], `${path} ${mine.body}`).toEqual([201, 'NO_STICKER']);
      }
      expect((await call(me, 'POST', `/chat/${friend.id}/messages`, { sticker })).json()).toMatchObject({ kind: 'sticker', sticker, body: null });
      expect((await call(friend, 'POST', `/chat/${me.id}/messages`, { sticker })).json().code).toBe('NO_STICKER');
      expect((await call(friend, 'GET', `/chat/${me.id}/messages`)).json().madeStickers).toBe(true);
      expect((await call(friend, 'GET', `/chat/${me.id}/messages`)).json().messages[0]).toMatchObject({ sticker });
      expect((await call(friend, 'GET', `/library/posts/${postId}/comments`)).body).toContain(sticker);
    });

    it('goes into a chat or a group only when everybody there is known to be an adult', async () => {
      const [me, teen] = await pair(15);
      const sticker = await make(me);
      const res = await call(me, 'POST', `/chat/${teen.id}/messages`, { sticker });
      expect([res.statusCode, res.json().code]).toEqual([403, 'OWN_STICKER_ADULTS']);
      expect((await call(me, 'GET', `/chat/${teen.id}/messages`)).json().madeStickers).toBe(false);
      expect((await call(me, 'POST', `/chat/${teen.id}/messages`, { sticker: 'tea' })).statusCode).toBe(200);
      const group = (await call(me, 'POST', '/groups', { name: `Kom ${n}` })).json().id;
      expect((await call(me, 'POST', `/groups/${group}/chat`, { sticker })).json()).toMatchObject({ kind: 'sticker', sticker });
      expect((await call(me, 'GET', `/groups/${group}/chat`)).json().madeStickers).toBe(true);
      await pool.query(`INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'member')`, [group, teen.id]);
      expect((await call(me, 'POST', `/groups/${group}/chat`, { sticker })).json().code).toBe('OWN_STICKER_ADULTS');
      expect((await call(me, 'GET', `/groups/${group}/chat`)).json().madeStickers).toBe(false);
    });

    it('is no part of a letter', async () => {
      const [me] = await pair();
      const sticker = await make(me);
      const res = await call(me, 'POST', '/letters', { body: 'Silav hevalê min, tu çawa yî? Ez baş im.', decor: paper(sticker) });
      expect(res.statusCode).toBeGreaterThanOrEqual(400);
    });

    it('is gone from everywhere once deleted, and a post that holds it can still be edited', async () => {
      const [me, friend] = await pair();
      const [sticker, other] = [await make(me), await make(me)];
      const key = await keyOf(sticker);
      const id = (await post(me, sticker)).json().id;
      expect((await call(friend, 'DELETE', `/me/stickers/own/${ownStickerId(sticker)}`)).statusCode).toBe(404);
      expect((await call(me, 'DELETE', `/me/stickers/own/${ownStickerId(sticker)}`)).json()).toEqual({ on: false });
      expect([await shown(sticker), storage.objects.has(key), (await own(me)).map((s) => s.sticker)]).toEqual([null, false, [other]]);
      expect((await call(me, 'PATCH', `/library/posts/${id}`, { body: 'Êvar baş', decor: paper(sticker) })).statusCode).toBe(200);
      expect((await call(me, 'POST', `/library/posts/${id}/comments`, { sticker })).json().code).toBe('NO_STICKER');
    });
  });

  describe('moderated', () => {
    const report = (who: RojPersonRef, targetType: string, targetId: string, category = 'harassment') => call(who, 'POST', '/reports', { targetType, targetId, category });

    it('is shown to a moderator with the message it was, comes down with it everywhere, and back when that is overturned', async () => {
      const [me, friend] = await pair();
      const sticker = await make(me);
      const key = await keyOf(sticker);
      await post(me, sticker);
      const { id } = (await call(me, 'POST', `/chat/${friend.id}/messages`, { sticker })).json();
      expect((await report(friend, 'dm_message', id)).statusCode).toBeLessThan(300);
      const found = await reportCase('dm_message', id);
      expect(found.evidence).toMatchObject({ mediaKeys: [key], pictures: [{ mediaKey: key }] });
      const done = await staffKit.call('POST', `/admin/moderation/cases/${found.id}/decide`, admin.token, {
        outcome: 'actioned', policy: 'harassment', removeContent: true, actions: [{ target: 'subject', kind: 'content_removal', statement: 'This hurt someone.' }],
      });
      expect(done.statusCode, done.body).toBe(200);
      expect([await shown(sticker), storage.objects.has(key), await own(me)]).toEqual([null, false, []]);

      const sanction = (await pool.query<{ id: string }>(`SELECT id FROM sanctions WHERE user_id = $1 AND kind = 'content_removal'`, [me.id])).rows[0]!;
      const appeal = await call(me, 'POST', '/me/appeals', { sanctionId: sanction.id, text: 'We were joking.' });
      const back = await staffKit.call('POST', `/admin/appeals/${appeal.json().id}/decide`, second.token, { outcome: 'overturned', note: 'Fine.' });
      expect(back.statusCode, back.body).toBe(200);
      expect([await shown(sticker), storage.objects.has(key), (await own(me)).length]).toEqual([`https://cdn.test/${key}`, true, 1]);
    });

    it('is hidden by itself when a child’s safety is at stake, and the post it stands on stays', async () => {
      const [me, friend] = await pair();
      const sticker = await make(me);
      const id = (await post(me, sticker)).json().id;
      expect((await report(friend, 'library_post', id, 'child_safety')).statusCode).toBeLessThan(300);
      expect(await shown(sticker)).toBeNull();
      expect((await call(friend, 'GET', `/library/posts/${id}`)).statusCode).toBe(200);
      expect((await reportCase('library_post', id)).evidence).toMatchObject({ pictures: [{ mediaKey: await keyOf(sticker) }] });
    });

    it('goes and comes back with a ban, and is deleted when the waiting time is over', async () => {
      const [me, other] = await pair();
      const [back, gone] = [await make(me), await make(other)];
      const goneKey = await keyOf(gone);
      for (const [who, choice] of [[me, 'hide'], [other, 'remove']] as const) {
        const res = await staffKit.call('POST', `/admin/users/${who.id}/sanctions`, admin.token, {
          policy: 'harassment', statement: 'You kept sending hurtful messages.', kind: 'suspension', durationHours: 48, content: { choice },
        });
        expect(res.statusCode, res.body).toBe(201);
      }
      expect([await shown(back), await shown(gone), storage.objects.has(goneKey)]).toEqual([null, null, false]);
      expect((await staffKit.call('POST', `/admin/users/${me.id}/unban`, admin.token, { reason: 'Sorted out.' })).statusCode).toBe(200);
      for (const userId of await takedownsToSettle(pool)) await inTransaction(pool, (c) => settleTakedowns(c, userId));
      expect(await shown(back)).not.toBeNull();
      await pool.query(`UPDATE ban_takedowns SET purge_after = now() - interval '1 second' WHERE user_id = $1`, [other.id]);
      await purgeDue(pool);
      expect((await pool.query(`SELECT 1 FROM own_stickers WHERE user_id = $1`, [other.id])).rowCount).toBe(0);
    });
  });

  it('is in its maker’s export, and goes with its file when the account is closed', async () => {
    const me = await kit.person('x1');
    const sticker = await make(me);
    const key = await keyOf(sticker);
    const gdpr = new GdprService(pool, { storage });
    expect((await gdpr.buildExport(me.id)).ownStickers).toEqual([{ pictureUrl: `https://cdn.test/${key}`, status: 'published', createdAt: expect.any(Date) }]);
    await gdpr.closeNow(me.id, 'no_birth_month');
    expect([await shown(sticker), storage.objects.has(key)]).toEqual([null, false]);
  });
});
