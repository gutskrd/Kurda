/** The background of a chat, which everybody in it sees, against real Postgres. */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import type { ChatBackground, OwnChatBackground } from '@kurda/shared';
import { buildApp } from '../app.js';
import { issueAccessToken } from '../auth/tokens.js';
import { loadConfig } from '../config/env.js';
import { GdprService } from '../gdpr/service.js';
import { memoryStorage } from '../test/media.js';
import { makeLearner, removeLearners } from '../test/progress.js';
import { deleteClosedBackgrounds } from './backgrounds.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('chat backgrounds (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const suffix = Date.now().toString(36);
  const storage = memoryStorage();
  let app: FastifyInstance;
  let pool: pg.Pool;
  const PEOPLE = ['me', 'azad', 'zelal', 'narin', 'baran', 'stranger'] as const;
  type Who = (typeof PEOPLE)[number];
  type Kind = 'person' | 'group';
  const ids = {} as Record<Who, string>;

  const call = async (method: 'GET' | 'PUT' | 'POST' | 'DELETE', url: string, payload?: object, who: Who = 'me') =>
    app.inject({ method, url, payload, headers: { authorization: `Bearer ${await issueAccessToken(config, { sub: ids[who], ver: 0 })}` }, remoteAddress: '10.94.224.1' });
  const put = (chat: Kind, id: string, look = 'card-hewraman', who: Who = 'me') => call('PUT', `/chat-backgrounds/${chat}/${id}`, { look }, who);
  const putPhoto = (chat: Kind, id: string, imageMediaId: string, who: Who = 'me') => call('PUT', `/chat-backgrounds/${chat}/${id}`, { look: 'photo', imageMediaId }, who);
  const takeOff = (chat: Kind, id: string, who: Who = 'me') => call('DELETE', `/chat-backgrounds/${chat}/${id}`, undefined, who);
  const own = async (who: Who = 'me'): Promise<OwnChatBackground[]> => (await call('GET', '/me/chat-backgrounds', undefined, who)).json().own;
  const seen = async (chat: Kind, id: string, who: Who = 'me'): Promise<ChatBackground | null> => (await call('GET', `/chat-backgrounds/${chat}/${id}`, undefined, who)).json().background;
  const member = (until: string | null, who: Who = 'me') => pool.query(`UPDATE users SET premium_until = $2 WHERE id = $1`, [ids[who], until]);
  const born = (year: number | null, who: Who) => pool.query(`UPDATE users SET birth_year = $2, birth_month = $3 WHERE id = $1`, [ids[who], year, year && 1]);
  const befriend = (a: Who, b: Who) =>
    pool.query(
      `INSERT INTO friendships (user_lo, user_hi, status, requested_by, responded_at) VALUES (LEAST($1::uuid, $2::uuid), GREATEST($1::uuid, $2::uuid), 'accepted', $1, now())`,
      [ids[a], ids[b]],
    );
  const group = async (name: string, ...others: Who[]): Promise<string> => {
    const id = randomUUID();
    await pool.query(`INSERT INTO groups (id, name, owner_id) VALUES ($1, $2, $3)`, [id, name, ids.me]);
    await pool.query(`INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'owner')`, [id, ids.me]);
    for (const who of others) await pool.query(`INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'member')`, [id, ids[who]]);
    return id;
  };
  /** An upload of somebody's that the picture check has cleared, or holds for a person. */
  const upload = async (state: 'cleared' | 'held' = 'cleared', who: Who = 'me'): Promise<string> => {
    const key = `image-post/${suffix}-${randomUUID()}.webp`;
    await pool.query(
      `INSERT INTO media_uploads (key, content_type, content_length, kind, uploader_id, scan_status, private_key) VALUES ($1, 'image/webp', 9, 'image-post', $2, $3, $4)`,
      [key, ids[who], state, state === 'held' ? `held/${key}` : null],
    );
    storage.objects.set(key, Buffer.from('a picture'));
    return key;
  };
  const kept = async (key: string): Promise<boolean> => ((await pool.query(`SELECT 1 FROM media_uploads WHERE key = $1 AND confirmed_at IS NOT NULL`, [key])).rowCount ?? 0) > 0;

  beforeAll(async () => {
    app = buildApp(config);
    app.decorate('storage', storage);
    pool = new pg.Pool({ connectionString: DATABASE_URL, max: 3 });
    for (const who of PEOPLE) {
      ids[who] = (await makeLearner(pool, `cbg_${who}_${suffix}`)).id;
      await born(1990, who);
    }
    for (const who of ['azad', 'zelal', 'narin', 'baran'] as const) await befriend('me', who);
  });
  beforeEach(async () => {
    await pool.query(`DELETE FROM chat_backgrounds WHERE set_by = ANY($1::uuid[])`, [Object.values(ids)]);
    await member('2099-01-01');
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM groups WHERE owner_id = $1`, [ids.me]);
    await pool.query(`DELETE FROM media_uploads WHERE key LIKE $1`, [`image-post/${suffix}-%`]);
    await removeLearners(pool, `cbg_%_${suffix}@it.kurda.app`);
    await pool.end();
    await app.close();
  });

  it('is seen by both in a chat of two, who can both take it off', async () => {
    const res = (await put('person', ids.azad)).json();
    expect(res.background).toEqual({ id: expect.any(String), look: 'card-hewraman', photo: null, checking: false, by: { id: ids.me, name: expect.stringContaining('cbg_me') }, mayTakeOff: true });
    expect(res.own).toEqual([{ chat: 'person', id: ids.azad, look: 'card-hewraman', name: expect.stringContaining('cbg_azad'), avatarUrl: expect.anything() }]);
    expect(await seen('person', ids.me, 'azad')).toEqual(res.background);
    // It comes with the first page of the chat, and is none of the other’s three.
    expect((await call('GET', `/chat/${ids.me}/messages`, undefined, 'azad')).json().background).toEqual(res.background);
    expect(await own('azad')).toEqual([]);
    expect((await takeOff('person', ids.me, 'azad')).json().background).toBeNull();
    expect(await seen('person', ids.azad)).toBeNull();
    expect(await own()).toEqual([]);
  });

  it('is one to a chat: whoever puts another there takes its place, and gives the other theirs back', async () => {
    await member('2099-01-01', 'azad');
    await put('person', ids.azad);
    expect((await put('person', ids.me, 'made-kilima-sor', 'azad')).json().own).toHaveLength(1);
    expect(await seen('person', ids.azad)).toMatchObject({ look: 'made-kilima-sor', by: { id: ids.azad } });
    expect(await own()).toEqual([]);
    await member(null, 'azad');
  });

  it('is seen by everybody in a group, and taken off by who put it there or its owner', async () => {
    const id = await group('Hevalên Kobanê', 'azad', 'zelal');
    await member('2099-01-01', 'azad');
    expect((await put('group', id, 'made-mij', 'azad')).json().own).toEqual([{ chat: 'group', id, look: 'made-mij', name: 'Hevalên Kobanê', avatarUrl: null }]);
    expect(await seen('group', id, 'zelal')).toMatchObject({ look: 'made-mij', by: { id: ids.azad }, mayTakeOff: false });
    expect((await call('GET', `/groups/${id}/chat`, undefined, 'zelal')).json().background).toMatchObject({ look: 'made-mij' });
    expect((await takeOff('group', id, 'zelal')).statusCode).toBe(403);
    expect((await call('GET', `/chat-backgrounds/group/${id}`, undefined, 'stranger')).json().background).toBeNull();
    expect((await takeOff('group', id)).json().background).toBeNull();
    // Somebody muted there cannot change what everybody sees.
    await pool.query(`INSERT INTO group_mutes (group_id, user_id) VALUES ($1, $2)`, [id, ids.azad]);
    expect((await put('group', id, 'made-mij', 'azad')).statusCode).toBe(403);
    await member(null, 'azad');
  });

  it('holds three at once, and a fourth waits until one is taken off', async () => {
    for (const who of ['azad', 'zelal', 'narin'] as const) expect((await put('person', ids[who])).statusCode).toBe(200);
    const fourth = await put('person', ids.baran);
    expect([fourth.statusCode, fourth.json().code]).toEqual([409, 'CHAT_BACKGROUND_FULL']);
    // Changing one of the three is not a fourth.
    expect((await put('person', ids.narin, 'made-zozan')).statusCode).toBe(200);
    expect((await takeOff('person', ids.azad)).json().own.map((b: OwnChatBackground) => b.id)).toEqual([ids.zelal, ids.narin]);
    expect((await put('person', ids.baran)).statusCode).toBe(200);
  });

  it('lets two phones at once take only what is left', async () => {
    await put('person', ids.azad);
    await put('person', ids.zelal);
    const both = await Promise.all([put('person', ids.narin), put('person', ids.baran)]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(await own()).toHaveLength(3);
  });

  it('stays when the membership ends, and once taken off comes back only with a new one', async () => {
    for (const who of ['azad', 'zelal', 'narin'] as const) await put('person', ids[who]);
    await member('2020-01-01');
    expect(await seen('person', ids.me, 'azad')).toMatchObject({ look: 'card-hewraman' });
    const refused = await put('person', ids.azad, 'made-zozan');
    expect([refused.statusCode, refused.json().code]).toEqual([403, 'CHAT_BACKGROUND_PLUS']);
    // A member again: the three from before still count.
    await member('2099-01-01');
    expect((await put('person', ids.baran)).statusCode).toBe(409);
    await member(null);
    expect((await takeOff('person', ids.azad)).statusCode).toBe(200);
    expect((await put('person', ids.azad)).statusCode).toBe(403);
    expect(await own()).toHaveLength(2);
  });

  it('is only for a chat of one’s own', async () => {
    for (const id of [ids.stranger, ids.me, randomUUID()]) expect((await put('person', id)).json().code, id).toBe('NO_CHAT');
    expect((await put('group', await group('Koma min'), 'made-mij', 'azad')).statusCode).toBe(403);
    for (const body of [{ look: 'https://example.com/x.jpg' }, { look: 'photo' }]) expect((await call('PUT', `/chat-backgrounds/person/${ids.azad}`, body)).statusCode).toBe(400);
  });

  it('gives a place back when the chat is closed, and is then swept away', async () => {
    const id = await group('Dersa êvarê', 'azad');
    const photo = await upload();
    await putPhoto('group', id, photo);
    await put('person', ids.zelal);
    await put('person', ids.narin);
    await pool.query(`DELETE FROM group_members WHERE group_id = $1 AND user_id = $2`, [id, ids.me]);
    expect((await own()).map((b) => b.id)).toEqual([ids.zelal, ids.narin]);
    expect(await seen('group', id, 'azad')).toBeNull();
    expect(await kept(photo)).toBe(true);
    expect(await deleteClosedBackgrounds(pool, storage)).toBeGreaterThanOrEqual(1);
    expect(await kept(photo)).toBe(false);
    expect((await put('person', ids.baran)).statusCode).toBe(200);
    await pool.query(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)`, [ids.zelal, ids.me]);
    expect((await own()).map((b) => b.id)).toEqual([ids.narin, ids.baran]);
    await pool.query(`DELETE FROM blocks WHERE blocker_id = $1`, [ids.zelal]);
  });

  it('shows a photo to the others once it is cleared, and takes the file away with it', async () => {
    const held = await upload('held');
    expect((await putPhoto('person', ids.azad, held)).json().background).toMatchObject({ look: 'photo', checking: true });
    expect(await seen('person', ids.me, 'azad')).toBeNull();
    const clear = await upload();
    expect((await putPhoto('person', ids.azad, clear)).json().background).toMatchObject({ look: 'photo', checking: false, photo: `https://cdn.test/${clear}` });
    expect(await seen('person', ids.me, 'azad')).toMatchObject({ look: 'photo', photo: `https://cdn.test/${clear}` });
    // One upload is one background’s, and somebody else’s is nobody’s to use.
    expect((await putPhoto('person', ids.zelal, clear)).statusCode).toBe(409);
    expect((await putPhoto('person', ids.zelal, await upload('cleared', 'azad'))).statusCode).toBe(422);
    await put('person', ids.azad, 'made-bihar');
    expect(await kept(clear)).toBe(false);
    expect(storage.objects.has(clear)).toBe(false);
  });

  it('passes a photo only between people known to be adults, and tells nobody', async () => {
    await putPhoto('person', ids.azad, await upload());
    for (const year of [null, new Date().getFullYear() - 15]) {
      await born(year, 'azad');
      expect(await seen('person', ids.me, 'azad')).toBeNull();
      expect(await seen('person', ids.azad)).toMatchObject({ look: 'photo', checking: false });
    }
    await born(1990, 'azad');
    await put('person', ids.azad);
    await born(new Date().getFullYear() - 15, 'me');
    expect((await putPhoto('person', ids.azad, await upload())).json().code).toBe('CHAT_BACKGROUND_ADULTS');
    expect((await put('person', ids.azad, 'made-bihar')).statusCode).toBe(200);
    await born(1990, 'me');
  });

  it('can be reported by the other person, and is hidden from them until somebody has looked', async () => {
    const { background } = (await putPhoto('person', ids.azad, await upload())).json() as { background: ChatBackground };
    await pool.query(`UPDATE users SET created_at = now() - interval '9 days' WHERE id = $1`, [ids.azad]);
    const report = (who: Who) => call('POST', '/reports', { targetType: 'chat_background', targetId: background.id, category: 'sexual' }, who);
    expect((await report('zelal')).statusCode).toBe(404);
    expect((await report('azad')).statusCode).toBeLessThan(300);
    expect(await seen('person', ids.me, 'azad')).toBeNull();
    expect(await seen('person', ids.azad)).toMatchObject({ look: 'photo', checking: true });
  });

  it('stands in what a person may download, and goes with their account', async () => {
    const photo = await upload();
    await putPhoto('person', ids.azad, photo);
    const gdpr = new GdprService(pool);
    const out = (await gdpr.buildExport(ids.me)) as { chatBackgrounds: Array<{ look: string; chat: string }> };
    expect(out.chatBackgrounds).toEqual([expect.objectContaining({ look: 'photo', photo_key: photo, chat: expect.stringContaining('cbg_azad') })]);
    await gdpr.closeNow(ids.me, 'guest_left');
    expect((await pool.query(`SELECT 1 FROM chat_backgrounds WHERE set_by = $1`, [ids.me])).rowCount).toBe(0);
    expect(await kept(photo)).toBe(false);
  });
});
