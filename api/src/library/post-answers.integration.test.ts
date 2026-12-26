/**
 * Polls, who may reply and quote, and quoted posts, over HTTP against real Postgres and Redis: what each reader is
 * sent on the post's page and the wall, voting and its refusals, replies refused by the author's rule, quotes of posts
 * that are gone or closed to the quoter, and the votes in a person's export and erasure.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { StubImageScanner } from '../moderation/image-scanner.js';
import { memoryStorage, seedPictureUpload } from '../test/media.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';
import { befriend } from '../test/social.js';
import { exportSocial } from '../gdpr/social-export.js';
import { exportPosts } from '../gdpr/posts-export.js';
import { eraseAccountData } from '../gdpr/service.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

describe.skipIf(!DATABASE_URL || !REDIS_URL)('polls, reply rules and quotes (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = moderationKit(() => app, () => pool, 'pan', 193);
  const { call } = kit;
  const people: Person[] = [];

  /** Somebody whose account is old enough that the hour's posts never decide an outcome. */
  const person = async (tag: string): Promise<Person> => {
    const p = await kit.person(tag);
    people.push(p);
    await pool.query(`UPDATE users SET created_at = now() - interval '8 days' WHERE id = $1`, [p.id]);
    return p;
  };

  const write = (who: Person, body: Record<string, unknown>) => call('POST', '/library/posts', who.token, body);
  const read = (id: string, who: Person | null) => call('GET', `/library/posts/${id}`, who?.token ?? null);
  const vote = (who: Person, id: string, choice: number) => call('POST', `/library/posts/${id}/poll/vote`, who.token, { choice });
  const reply = (who: Person, id: string, body = 'Baş e') => call('POST', `/library/posts/${id}/comments`, who.token, { body });
  const onWall = async (who: Person, id: string): Promise<Record<string, unknown> | undefined> =>
    ((await call('GET', '/feed?section=all&limit=50', who.token)).json().items as Record<string, unknown>[]).find((i) => i.id === id);
  const posted = async (who: Person, body: Record<string, unknown>): Promise<string> => {
    const res = await write(who, body);
    expect(res.statusCode, res.body).toBe(201);
    return res.json().id as string;
  };

  beforeAll(async () => {
    app = buildApp(config, { moderation: { imageScanner: new StubImageScanner(), moderatorCount: async () => 2, mailer: { send: async () => undefined } } });
    app.decorate('storage', memoryStorage());
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    const ids = people.map((p) => p.id);
    await pool.query(`DELETE FROM moderation_flags WHERE author_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM media_uploads WHERE key LIKE $1`, [`image-post/pan-${kit.suffix}-%`]);
    await pool.end();
    await app.close();
  });

  it('keeps a post’s tags, on its page, the wall and an export, until its writer changes them', async () => {
    const me = await person('tagger');
    const id = await posted(me, { body: 'Dengê tembûrê', tags: ['music', 'village', 'music', 'nothing-we-know', 'art', 'sport'] });
    expect((await read(id, null)).json().tags).toEqual(['music', 'village', 'art']);
    expect((await onWall(me, id))?.tags).toEqual(['music', 'village', 'art']);
    const edit = async (body: Record<string, unknown>): Promise<unknown> => (await call('PATCH', `/library/posts/${id}`, me.token, body)).json().tags;
    expect(await edit({ body: 'Dengê tembûrê li gund' })).toEqual(['music', 'village', 'art']);
    expect(await edit({ tags: ['food'] })).toEqual(['food']);
    expect((await exportPosts(pool, me.id, () => null)).written.find((p) => p.id === id)).toMatchObject({ tags: ['food'] });
    expect(await edit({ tags: [] })).toEqual([]);
    expect((await onWall(me, id))?.tags).toBeUndefined();
    expect((await write(me, { body: 'Pir', tags: Array(13).fill('music') })).statusCode).toBe(400);
  });

  it('posts a poll whose question is the post’s words, and refuses one without words, beside pictures, or out of shape', async () => {
    const me = await person('asker');
    const res = await write(me, { body: 'Kîjan demsal?', poll: { choices: ['Bihar', 'Havîn', 'Payîz'], days: 3 } });
    expect(res.statusCode, res.body).toBe(201);
    const poll = res.json().poll;
    // the author votes like anyone else, so the counts wait for their vote too
    expect(poll).toMatchObject({ voters: 0, ended: false, mine: null, canVote: true });
    expect(poll.choices).toEqual([{ text: 'Bihar', votes: null }, { text: 'Havîn', votes: null }, { text: 'Payîz', votes: null }]);
    const days = (new Date(poll.endsAt).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(2.9);
    expect(days).toBeLessThan(3.1);
    expect(res.json()).toMatchObject({ replyRule: 'anyone', canReply: true, quoted: null });
    expect(res.json()).not.toHaveProperty('pollChoices');

    const refused = async (body: Record<string, unknown>) => {
      const r = await write(me, body);
      expect(r.statusCode, r.body).toBe(422);
      return r.json();
    };
    expect(await refused({ poll: { choices: ['Erê', 'Na'] } })).toMatchObject({ code: 'POLL_NEEDS_QUESTION' });
    expect(await refused({ body: 'Tenê yek', poll: { choices: ['Erê'] } })).toMatchObject({ code: 'POLL_INVALID', problem: 'count' });
    expect(await refused({ body: 'Dubare', poll: { choices: ['Erê', 'erê'] } })).toMatchObject({ code: 'POLL_INVALID', problem: 'repeated' });
    expect(await refused({ body: 'Du roj', poll: { choices: ['Erê', 'Na'], days: 2 } })).toMatchObject({ code: 'POLL_INVALID', problem: 'days' });
    expect(await refused({ body: 'Vala', poll: { choices: ['Erê', '  '] } })).toMatchObject({ code: 'POLL_INVALID', problem: 'empty' });
    const key = `image-post/pan-${kit.suffix}-1.webp`;
    await seedPictureUpload(pool, key, me.id);
    expect(await refused({ body: 'Wêne', media: [{ mediaKey: key }], poll: { choices: ['Erê', 'Na'] } })).toMatchObject({ code: 'POLL_WITH_PICTURES' });
    expect((await pool.query(`SELECT count(*)::int AS n FROM post_polls p JOIN library_posts l ON l.id = p.post_id WHERE l.author_id = $1`, [me.id])).rows[0].n).toBe(1);
  });

  it('shows a reader the counts only once they vote, takes one vote each, the author’s too, and refuses a second vote and a closed poll', async () => {
    const me = await person('pollster');
    const reader = await person('voter');
    const other = await person('late');
    const id = await posted(me, { body: 'Çay an qehwe?', poll: { choices: ['Çay', 'Qehwe'] } });

    const before = (await read(id, reader)).json().poll;
    expect(before).toMatchObject({ voters: 0, mine: null, canVote: true });
    expect(before.choices).toEqual([{ text: 'Çay', votes: null }, { text: 'Qehwe', votes: null }]);
    // signed out, it still reads as open, so the app can ask them to sign in
    expect((await read(id, null)).json().poll).toMatchObject({ canVote: true, mine: null });

    const cast = await vote(reader, id, 0);
    expect(cast.statusCode, cast.body).toBe(200);
    expect(cast.json().poll).toMatchObject({ voters: 1, mine: 0, canVote: false, choices: [{ text: 'Çay', votes: 1 }, { text: 'Qehwe', votes: 0 }] });
    expect((await vote(reader, id, 1)).json()).toMatchObject({ code: 'ALREADY_VOTED' });
    const own = await vote(me, id, 1);
    expect(own.statusCode, own.body).toBe(200);
    expect(own.json().poll).toMatchObject({ voters: 2, mine: 1, canVote: false, choices: [{ votes: 1 }, { votes: 1 }] });
    expect((await vote(other, id, 2)).json()).toMatchObject({ code: 'INVALID_CHOICE' });
    expect((await vote(other, '00000000-0000-4000-8000-000000000000', 0)).statusCode).toBe(404);

    // someone who has not voted still sees how many have, but not how
    expect((await read(id, other)).json().poll).toMatchObject({ voters: 2, choices: [{ votes: null }, { votes: null }] });
    expect((await onWall(other, id))?.poll).toMatchObject({ voters: 2, canVote: true });

    await pool.query(`UPDATE post_polls SET ends_at = now() - interval '1 minute' WHERE post_id = $1`, [id]);
    const late = await vote(other, id, 1);
    expect(late.statusCode).toBe(409);
    expect(late.json()).toMatchObject({ code: 'POLL_ENDED' });
    // once it closes everyone sees the result
    expect((await read(id, other)).json().poll).toMatchObject({ ended: true, canVote: false, choices: [{ votes: 1 }, { votes: 1 }] });

    // an edit keeps the poll as it was
    const edited = await call('PATCH', `/library/posts/${id}`, me.token, { body: 'Çay an qehwe, bi rastî?' });
    expect(edited.statusCode, edited.body).toBe(200);
    expect(edited.json().poll.choices.map((c: { text: string }) => c.text)).toEqual(['Çay', 'Qehwe']);
  });

  it('lets only the people the author chose reply, and the author change it later', async () => {
    const me = await person('closer');
    const friend = await person('friend');
    const stranger = await person('stranger');
    await befriend(pool, me.id, friend.id);
    const id = await posted(me, { body: 'Tenê ji hevalan re', replyRule: 'friends' });

    expect((await read(id, stranger)).json()).toMatchObject({ replyRule: 'friends', canReply: false });
    expect((await read(id, friend)).json()).toMatchObject({ replyRule: 'friends', canReply: true });
    expect(await onWall(stranger, id)).toMatchObject({ replyRule: 'friends', canReply: false });

    const closed = await reply(stranger, id);
    expect(closed.statusCode).toBe(403);
    expect(closed.json()).toMatchObject({ code: 'REPLIES_CLOSED' });
    expect((await reply(friend, id)).statusCode).toBe(201);
    expect((await reply(me, id)).statusCode).toBe(201);

    const onlyMe = await call('PATCH', `/library/posts/${id}`, me.token, { replyRule: 'author' });
    expect(onlyMe.statusCode, onlyMe.body).toBe(200);
    expect(onlyMe.json()).toMatchObject({ replyRule: 'author', canReply: true });
    expect((await reply(friend, id)).json()).toMatchObject({ code: 'REPLIES_CLOSED' });
    expect((await reply(me, id)).statusCode).toBe(201);

    await call('PATCH', `/library/posts/${id}`, me.token, { replyRule: 'anyone' });
    expect((await reply(stranger, id)).statusCode).toBe(201);
  });

  it('quotes a post as a small card, refuses one closed to the quoter or not there, and shows a quote of a removed post as gone', async () => {
    const author = await person('quoted');
    const quoter = await person('quoter');
    const reader = await person('qreader');
    const open = await posted(author, { body: 'Gotinek ji bo hemûyan', poll: { choices: ['Erê', 'Na'] } });
    const closed = await posted(author, { body: 'Tenê ji min re', replyRule: 'author' });
    const draft = await posted(author, { body: 'Hîn ne amade ye', publish: false });

    const res = await write(quoter, { body: 'Binêre', quoteOf: open });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().quoted).toMatchObject({ gone: false, id: open, kind: 'gotin', excerpt: 'Gotinek ji bo hemûyan', poll: true, pictures: 0, author: { username: author.username } });
    const id = res.json().id as string;
    expect((await read(id, reader)).json().quoted).toMatchObject({ gone: false, id: open });
    expect((await onWall(reader, id))?.quoted).toMatchObject({ gone: false, id: open });

    expect((await write(quoter, { body: 'Na', quoteOf: closed })).json()).toMatchObject({ code: 'QUOTE_NOT_ALLOWED' });
    expect((await write(quoter, { body: 'Na', quoteOf: draft })).json()).toMatchObject({ code: 'QUOTE_NOT_FOUND' });
    expect((await write(quoter, { body: 'Na', quoteOf: '00000000-0000-4000-8000-000000000000' })).json()).toMatchObject({ code: 'QUOTE_NOT_FOUND' });
    // the author may always quote their own post
    expect((await write(author, { body: 'Dîsa', quoteOf: closed })).statusCode).toBe(201);

    const removed = await call('DELETE', `/library/posts/${open}`, author.token);
    expect(removed.statusCode, removed.body).toBe(200);
    expect((await read(id, reader)).json().quoted).toEqual({ gone: true, id: open });
  });

  it('runs a drafted poll its full time from when it goes up, and checks a drafted quote again then', async () => {
    const me = await person('drafter');
    const other = await person('dquoted');
    const id = await posted(me, { body: 'Paşê', poll: { choices: ['Erê', 'Na'], days: 1 }, publish: false });
    await pool.query(`UPDATE post_polls SET created_at = created_at - interval '2 days', ends_at = ends_at - interval '2 days' WHERE post_id = $1`, [id]);
    const up = await call('POST', `/library/posts/${id}/publish`, me.token);
    expect(up.statusCode, up.body).toBe(200);
    const hours = (new Date(up.json().poll.endsAt).getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(23.9);
    expect(hours).toBeLessThan(24.1);
    expect(up.json().poll.ended).toBe(false);

    const target = await posted(other, { body: 'Ya min' });
    const draft = await posted(me, { body: 'Binêre', quoteOf: target, publish: false });
    await call('PATCH', `/library/posts/${target}`, other.token, { replyRule: 'author' });
    const refused = await call('POST', `/library/posts/${draft}/publish`, me.token);
    expect(refused.statusCode).toBe(422);
    expect(refused.json()).toMatchObject({ code: 'QUOTE_NOT_ALLOWED' });
  });

  it('keeps a poll’s choices and the quoted post in a report of the post', async () => {
    const author = await person('reported');
    const reporter = await person('reporter');
    const target = await posted(author, { body: 'Ya din' });
    const id = await posted(author, { body: 'Kî?', poll: { choices: ['Ev', 'Ew'] }, quoteOf: target });
    const res = await call('POST', '/reports', reporter.token, { targetType: 'library_post', targetId: id, category: 'spam' });
    expect(res.statusCode, res.body).toBe(201);
    const row = await pool.query<{ evidence: { extra: Record<string, unknown> } }>(`SELECT evidence FROM reports WHERE id = $1`, [res.json().report.id]);
    expect(row.rows[0]!.evidence.extra).toMatchObject({ pollChoices: ['Ev', 'Ew'], quoteOf: target });
    await pool.query(`DELETE FROM moderation_cases WHERE subject_user_id = $1`, [author.id]);
  });

  it('puts a person’s votes in their export and takes them away when the account is erased', async () => {
    const asker = await person('gdprask');
    const voter = await person('gdprvote');
    const id = await posted(asker, { body: 'Kîjan reng?', poll: { choices: ['Kesk', 'Sor'] }, replyRule: 'friends' });
    expect((await vote(voter, id, 1)).statusCode).toBe(200);

    const url = (k: string) => `https://cdn.test/${k}`;
    const social = await exportSocial(pool, voter.id, url);
    expect(social.pollVotes).toEqual([expect.objectContaining({ post_id: id, choice: 'Sor' })]);
    const mine = (await exportPosts(pool, asker.id, url)).written.find((p) => p.id === id);
    expect(mine).toMatchObject({ replyRule: 'friends', quoteOf: null, poll: { choices: ['Kesk', 'Sor'] } });

    await eraseAccountData(pool, voter.id);
    expect((await pool.query(`SELECT count(*)::int AS n FROM post_poll_votes WHERE user_id = $1`, [voter.id])).rows[0].n).toBe(0);
  });
});
