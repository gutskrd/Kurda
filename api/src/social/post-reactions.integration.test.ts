/**
 * Reactions on posts, end to end against real Postgres with an in-memory bucket: one per person, counted as the like it
 * is; who sees a face and who only the emoji and the number; and what blocks, ages, checks, the writer, an app that knows
 * only likes, the clean-up, exports and erasure do with them.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import type { HomePages, NewRojReaction, PostReactionPut, PostReactors, RojReacted } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import type { FeedItem } from '../feed/service.js';
import { GdprService } from '../gdpr/service.js';
import { deleteEndedRoj } from '../roj/cleanup.js';
import { rojKit, type RojPersonRef } from '../test/roj.js';
import { befriend, block } from '../test/social.js';
import type { Engagement } from './engagement-service.js';
import { fewReacted } from './post-reactions.js';

const DATABASE_URL = process.env.DATABASE_URL;
const url = (key: string): string => `https://cdn.test/${key}`;
const EMOJI = (reaction: RojReacted['reaction']): RojReacted => ({ reaction, face: null, faceId: null });

describe('the few rounds on a post', () => {
  const face = (reaction: RojReacted['reaction'], n: number): RojReacted => ({ reaction, face: `f${n}`, faceId: `${n}` });
  it('puts faces first, then the emoji used most among the rest', () => {
    expect(fewReacted([face('👍', 1)], new Map([['👍', 1], ['😂', 2], ['😍', 9]]))).toEqual([face('👍', 1), EMOJI('😍'), EMOJI('😂')]);
    expect(fewReacted([face('👍', 1)], new Map([['👍', 4]]))).toEqual([face('👍', 1), EMOJI('👍')]);
    expect(fewReacted([1, 2, 3, 4].map((n) => face('😍', n)), new Map([['😍', 40]]))).toEqual([face('😍', 1), face('😍', 2), face('😍', 3)]);
  });
  it('has nothing to show for one taken on the spot but its face', () => {
    expect(fewReacted([], new Map([['now', 3]]))).toEqual([]);
  });
});

describe.skipIf(!DATABASE_URL)('reactions on posts (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'pr', 207);
  const { call, picture, storage } = kit;
  let writer: RojPersonRef;
  let friend: RojPersonRef;
  let stranger: RojPersonRef;
  let reader: RojPersonRef;

  const post = async (author: RojPersonRef, status = 'published'): Promise<string> =>
    (
      await pool.query<{ id: string }>(
        `INSERT INTO library_posts (author_id, author_role, type, title, body, language, status, published_at) VALUES ($1, 'user', 'story', 'Rojek', 'Peyv.', 'kmr', $2, now()) RETURNING id`,
        [author.id, status],
      )
    ).rows[0]!.id;
  const put = (who: RojPersonRef, id: string, body: NewRojReaction, type = 'library') => call(who, 'PUT', `/posts/${type}/${id}/reaction`, body);
  const react = async (who: RojPersonRef, id: string, body: NewRojReaction): Promise<PostReactionPut<Engagement>> => {
    const res = await put(who, id, body);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as PostReactionPut<Engagement>;
  };
  const seen = async (who: RojPersonRef, id: string): Promise<Engagement> => (await call(who, 'GET', `/posts/library/${id}/engagement`)).json().engagement;
  const list = async (who: RojPersonRef, id: string): Promise<PostReactors> => (await call(who, 'GET', `/posts/library/${id}/reactions`)).json();
  const names = async (who: RojPersonRef, id: string): Promise<string[]> => (await list(who, id)).people.map((p) => p.user.id);
  const faceRows = async (who: RojPersonRef): Promise<number> => (await pool.query(`SELECT 1 FROM roj_faces WHERE user_id = $1`, [who.id])).rowCount ?? 0;

  beforeAll(async () => {
    app = buildApp(config);
    app.decorate('storage', storage as never);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    [writer, friend, stranger, reader] = await Promise.all([kit.person('w'), kit.person('f'), kit.person('s'), kit.person('r')]);
    await befriend(pool, friend.id, reader.id);
  });
  afterAll(async () => {
    await kit.clean();
    await pool.end();
    await app.close();
  });

  it('puts one reaction, swaps it and takes it off, counted as one like throughout', async () => {
    const id = await post(writer);
    const first = await react(reader, id, { emoji: '👍' });
    expect(first).toMatchObject({ reaction: '👍', reactionFace: null, engagement: { likes: 1, liked: true, reaction: '👍', reacted: { count: 0, latest: [] } } });
    expect((await react(reader, id, { emoji: '😂' })).engagement).toMatchObject({ likes: 1, reaction: '😂' });
    expect((await react(reader, id, { emoji: null })).engagement).toMatchObject({ likes: 0, liked: false, reaction: null });
    expect((await react(reader, id, { emoji: null })).engagement).toMatchObject({ likes: 0 });
  });

  it('shows a face to the writer and to friends, and to everybody else the emoji and the number', async () => {
    const id = await post(writer);
    const key = await picture(friend);
    const mine = await react(friend, id, { emoji: '😃', pictureKey: key });
    expect(mine).toMatchObject({ reactionFace: url(key), kept: { reaction: '😃' }, engagement: { reaction: '😃', reactionFace: url(key) } });
    const withFace = { count: 1, latest: [{ reaction: '😃', face: url(key), faceId: mine.kept!.id }] };
    expect((await seen(reader, id)).reacted).toEqual(withFace);
    expect((await seen(writer, id)).reacted).toEqual(withFace);
    expect((await seen(stranger, id)).reacted).toEqual({ count: 1, latest: [EMOJI('😃')] });
    const signedOut = await app.inject({ method: 'GET', url: `/posts/library/${id}/engagement`, remoteAddress: kit.ip() });
    expect(signedOut.json().engagement).toMatchObject({ reaction: null, reacted: { count: 1, latest: [EMOJI('😃')] } });

    expect(await names(reader, id)).toEqual([friend.id]);
    expect(await names(writer, id)).toEqual([friend.id]);
    expect(await list(stranger, id)).toEqual({ people: [], marks: [{ reaction: '😃', count: 1 }] });
    // the person's own is theirs to see, and is not counted among the others
    expect(await list(friend, id)).toEqual({ people: [], marks: [] });
  });

  it('sends the kept face with one tap on any post, or the emoji alone when asked', async () => {
    const id = await post(writer);
    expect((await react(friend, id, { emoji: '😃' })).reactionFace).toMatch(/^https:/);
    expect((await react(friend, id, { emoji: '😃', plain: true })).reactionFace).toBeNull();
    expect((await seen(reader, id)).reacted.latest).toEqual([EMOJI('😃')]);
    expect((await list(reader, id)).people[0]).toMatchObject({ user: { id: friend.id }, reacted: EMOJI('😃') });
  });

  it('never tells a writer the name of a stranger who is not known to be an adult, nor a young writer any stranger', async () => {
    const [young, teen] = [await kit.person('y', { years: 15 }), await kit.person('t', { years: 15 })];
    const id = await post(writer);
    await react(young, id, { emoji: '😍', pictureKey: await picture(young) });
    expect((await seen(writer, id)).reacted).toEqual({ count: 1, latest: [EMOJI('😍')] });
    expect(await names(writer, id)).toEqual([]);
    await befriend(pool, young.id, reader.id);
    expect(await names(reader, id)).toEqual([young.id]);

    // what a teen writes is for friends, so an older row of a stranger's is all there could be
    const theirs = await post(teen);
    expect((await put(stranger, theirs, { emoji: '😍' })).statusCode).toBe(404);
    await pool.query(`INSERT INTO post_engagements (user_id, target_type, target_id, kind) VALUES ($1, 'library', $2, 'like')`, [stranger.id, theirs]);
    expect(await list(teen, theirs)).toEqual({ people: [], marks: [{ reaction: '😍', count: 1 }] });
  });

  it('names nobody blocked, suspended or gone', async () => {
    const [blocked, banned] = [await kit.person('b'), await kit.person('n')];
    const id = await post(writer);
    for (const who of [blocked, banned]) await react(who, id, { emoji: '😲', pictureKey: await picture(who) });
    expect((await names(writer, id)).sort()).toEqual([blocked.id, banned.id].sort());
    await block(pool, blocked.id, writer.id);
    await pool.query(`UPDATE users SET banned_at = now() WHERE id = $1`, [banned.id]);
    expect(await names(writer, id)).toEqual([]);
    expect((await seen(writer, id)).reacted).toEqual({ count: 2, latest: [EMOJI('😲')] });
  });

  it('keeps a picture a person is still checking from everybody, and one taken on the spot is then only counted', async () => {
    const who = await kit.person('h');
    await befriend(pool, who.id, reader.id);
    const [one, two] = [await post(writer), await post(writer)];
    expect(await react(who, one, { emoji: '👍', pictureKey: await picture(who, 'held') })).toMatchObject({ checking: true, engagement: { reactionFace: null } });
    expect((await seen(reader, one)).reacted.latest).toEqual([EMOJI('👍')]);
    await react(who, two, { emoji: 'now', pictureKey: await picture(who, 'held') });
    expect((await seen(reader, two)).reacted).toEqual({ count: 1, latest: [] });
    expect(await list(reader, two)).toEqual({ people: [], marks: [{ reaction: 'now', count: 1 }] });
  });

  it('lets a face taken on the spot go with its reaction', async () => {
    const who = await kit.person('o');
    const id = await post(writer);
    const key = await picture(who);
    await react(who, id, { emoji: 'now', pictureKey: key });
    expect((await seen(writer, id)).reacted.latest).toEqual([{ reaction: 'now', face: url(key), faceId: expect.any(String) }]);
    // the same request again is one reaction
    expect((await react(who, id, { emoji: 'now', pictureKey: key })).engagement.likes).toBe(1);
    await react(who, id, { emoji: '👍' });
    expect(await faceRows(who)).toBe(0);
    expect(storage.objects.has(key)).toBe(false);
  });

  it('reads a like from an app that knows only likes as the first of the six, and its unlike as taking the reaction off', async () => {
    const who = await kit.person('l');
    const id = await post(writer);
    const like = (on: boolean) => call(who, 'POST', `/posts/library/${id}/like`, { on });
    expect((await like(true)).json().engagement).toMatchObject({ likes: 1, liked: true, reaction: '😍' });
    expect((await list(writer, id)).people[0]?.reacted).toEqual(EMOJI('😍'));
    const key = await picture(who);
    await react(who, id, { emoji: 'now', pictureKey: key });
    // pressed again there, it stays the reaction it is
    expect((await like(true)).json().engagement).toMatchObject({ likes: 1, reaction: 'now' });
    expect((await like(false)).json().engagement).toMatchObject({ likes: 0, reaction: null });
    await pool.query(`UPDATE roj_faces SET updated_at = now() - interval '2 hours' WHERE user_id = $1`, [who.id]);
    await deleteEndedRoj(pool, storage);
    expect(await faceRows(who)).toBe(0);
  });

  it('keeps a face taken on the spot while its post reaction stands', async () => {
    const who = await kit.person('k');
    const id = await post(writer);
    await react(who, id, { emoji: 'now', pictureKey: await picture(who) });
    await pool.query(`UPDATE roj_faces SET updated_at = now() - interval '2 hours' WHERE user_id = $1`, [who.id]);
    await deleteEndedRoj(pool, storage);
    expect(await faceRows(who)).toBe(1);
  });

  it('lets the writer take a reaction off, and nobody else', async () => {
    const who = await kit.person('x');
    const id = await post(writer);
    const key = await picture(who);
    await react(who, id, { emoji: 'now', pictureKey: key });
    const off = (by: RojPersonRef) => call(by, 'DELETE', `/posts/library/${id}/reactions/${who.id}`);
    expect((await off(reader)).statusCode).toBe(404);
    expect((await off(writer)).statusCode).toBe(204);
    expect((await off(writer)).statusCode).toBe(204);
    expect((await seen(who, id)).likes).toBe(0);
    expect(storage.objects.has(key)).toBe(false);
  });

  it('refuses a post out of reach, a wrong type and a reaction that is none', async () => {
    expect((await put(reader, await post(writer, 'draft'), { emoji: '👍' })).statusCode).toBe(404);
    const id = await post(writer);
    expect((await put(reader, id, { emoji: '👍' }, 'letter')).statusCode).toBe(400);
    expect((await put(reader, id, { emoji: 'now' })).statusCode).toBe(422);
    expect((await put(reader, id, { emoji: '🦌' as never })).statusCode).toBe(400);
    expect((await call(reader, 'GET', `/posts/library/${await post(writer, 'draft')}/reactions`)).statusCode).toBe(404);
  });

  it('asks for a birth month before a face, and not for an emoji', async () => {
    const who = await kit.person('m');
    const key = await picture(who);
    await pool.query(`UPDATE users SET birth_year = NULL, birth_month = NULL WHERE id = $1`, [who.id]);
    const id = await post(writer);
    expect((await put(who, id, { emoji: '👍', pictureKey: key })).statusCode).toBe(428);
    expect((await put(who, id, { emoji: '👍' })).statusCode).toBe(200);
  });

  it('takes a report about a face from whoever sees it, and from nobody else', async () => {
    const who = await kit.person('p');
    const id = await post(writer);
    const { kept } = await react(who, id, { emoji: '😍', pictureKey: await picture(who) });
    const report = (by: RojPersonRef) => call(by, 'POST', '/reports', { targetType: 'roj_face', targetId: kept!.id, category: 'harassment' });
    expect((await report(reader)).statusCode).toBe(404);
    expect((await report(writer)).statusCode).toBeLessThan(300);
  });

  it('stands on the pages of Home as on the post', async () => {
    const id = await post(writer);
    await react(friend, id, { emoji: '😃' });
    const { pages } = (await call(reader, 'GET', '/home?scope=all')).json() as HomePages<FeedItem>;
    const item = pages.flatMap((p) => (p.type === 'post' ? [p.post] : [])).find((p) => p.id === id);
    expect(item?.engagement).toMatchObject({ likes: 1, reacted: { count: 1, latest: [{ reaction: '😃', face: expect.stringMatching(/^https:/) }] } });
  });

  it('is in a person’s own export, and gone once they are erased', async () => {
    const who = await kit.person('g');
    const id = await post(writer);
    await react(who, id, { emoji: '😲', pictureKey: await picture(who) });
    await call(who, 'POST', `/posts/library/${id}/bookmark`, { on: true });
    const gdpr = new GdprService(pool);
    const data = (await gdpr.buildExport(who.id)) as { postsMarked: unknown };
    expect(data.postsMarked).toEqual([
      expect.objectContaining({ post: id, kind: 'reaction', reaction: '😲' }),
      expect.objectContaining({ post: id, kind: 'saved', reaction: null }),
    ]);
    await gdpr.closeNow(who.id, 'under_minimum_age');
    expect((await seen(writer, id)).reacted.count).toBe(0);
    expect(await faceRows(who)).toBe(0);
  });
});
