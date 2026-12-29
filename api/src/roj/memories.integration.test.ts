/**
 * What is left of a day, end to end against real Postgres: the owner's last thirty days, memories and who opens them,
 * the thirty-day end that takes what nobody kept, and a chat message that answers a Roj before and after its day.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { ROJ_KEEP_DAYS, ROJ_MEMORIES_MAX, ROJ_MEMORY_ITEMS_MAX, type RojKept, type RojMemory, type RojMemoryOpen } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { queriesDuring } from '../test/query-count.js';
import { rojKit, saying, type RojPersonRef } from '../test/roj.js';
import { befriend, block } from '../test/social.js';
import { deleteEndedRoj } from './cleanup.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;
const DAY = 24;
/** Hours after which the cleanup takes one nobody kept. */
const OVER = ROJ_KEEP_DAYS * DAY + 1;

describe.skipIf(!DATABASE_URL)('Roj kept and Roj over (integration)', () => {
  const config = loadConfig({ DATABASE_URL, ...(REDIS_URL ? { REDIS_URL } : {}), NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'rm', 202);
  const { call, person, picture, shared, storage } = kit;
  let me: RojPersonRef;
  let friend: RojPersonRef;
  let stranger: RojPersonRef;
  let n = 0;

  const make = async (who: RojPersonRef, title: string, items: string[]) => call(who, 'POST', '/roj/memories', { title, items });
  const made = async (who: RojPersonRef, title: string, items: string[]): Promise<RojMemory> => {
    const res = await make(who, title, items);
    expect(res.statusCode, res.body).toBe(201);
    return res.json() as RojMemory;
  };
  const listed = async (who: RojPersonRef, owner: RojPersonRef): Promise<RojMemory[]> => (await call(who, 'GET', `/users/${owner.id}/memories`)).json().memories;
  const opened = async (who: RojPersonRef, id: string) => call(who, 'GET', `/roj/memories/${id}`);
  const exists = async (id: string) => ((await pool.query(`SELECT 1 FROM roj_items WHERE id = $1`, [id])).rowCount ?? 0) > 0;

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

  describe('the owner’s last thirty days', () => {
    it('pages their own newest first, over ones too, and shows nobody else’s', async () => {
      const ids: string[] = [];
      for (let i = 0; i < 32; i++) ids.push(await shared(me, { ageHours: 2 + i * 12 }));
      await shared(me, { ageHours: OVER });
      await shared(friend);
      const first = (await call(me, 'GET', '/roj/kept')).json() as RojKept;
      expect(first.items.map((i) => i.id)).toEqual(ids.slice(0, 30));
      // to the microsecond, so nothing shared in the same millisecond is passed over
      expect(first.next!.slice(0, 23)).toBe(first.items[29]!.createdAt.slice(0, 23));
      const second = (await call(me, 'GET', `/roj/kept?before=${encodeURIComponent(first.next!)}`)).json() as RojKept;
      expect(second.items.map((i) => i.id)).toEqual(ids.slice(30));
      expect(second.next).toBeNull();
      expect((await call(me, 'GET', '/roj/kept?before=yesterday')).statusCode).toBe(400);
    });
  });

  describe('memories', () => {
    it('keeps the owner’s days under a name in their order, for them and their friends, and tells nobody else there are any', async () => {
      const [a, b, c] = [await shared(me, { ageHours: 50, layers: saying('Yek') }), await shared(me, { pictures: [await picture(me)] }), await shared(me)];
      const memory = await made(me, '  Havîna   li Wanê ', [b, a, b, c]);
      expect(memory).toMatchObject({ title: 'Havîna li Wanê', count: 3, cover: { kind: 'photo', ground: null } });
      expect(memory.cover!.picture).toMatch(/^https:\/\/cdn\.test\/image-post\//);

      for (const who of [me, friend]) {
        expect(await listed(who, me)).toEqual([memory]);
        const open = (await opened(who, memory.id)).json() as RojMemoryOpen;
        expect(open.items.map((i) => i.id)).toEqual([b, a, c]);
        expect(open.user).toMatchObject({ id: me.id, username: me.username });
        expect(open.memory).toEqual(memory);
      }
      // the owner still sees how many opened each, a friend never
      expect(((await opened(me, memory.id)).json() as RojMemoryOpen).items[0]).toHaveProperty('seenBy', 0);
      expect(((await opened(friend, memory.id)).json() as RojMemoryOpen).items[0]).not.toHaveProperty('seenBy');

      expect(await listed(stranger, me)).toEqual([]);
      const refused = await opened(stranger, memory.id);
      expect([refused.statusCode, refused.json().code]).toEqual([404, 'ROJ_MEMORY_NOT_FOUND']);
      expect((await opened(stranger, randomUUID())).json().code).toBe('ROJ_MEMORY_NOT_FOUND');
      await block(pool, me.id, friend.id);
      expect(await listed(friend, me)).toEqual([]);
      expect((await opened(friend, memory.id)).statusCode).toBe(404);
    });

    it('tells the owner, and nobody else, which memories hold a day already', async () => {
      const [a, b] = [await shared(me), await shared(me)];
      const [one, two] = [await made(me, 'Yek', [a, b]), await made(me, 'Du', [b])];
      const holding = async (who: RojPersonRef, day: string) =>
        ((await call(who, 'GET', `/users/${me.id}/memories?holding=${day}`)).json().memories as RojMemory[]).filter((m) => m.id === one.id || m.id === two.id).map((m) => m.holds);
      expect(await holding(me, a)).toEqual([true, false]);
      expect(await holding(me, b)).toEqual([true, true]);
      expect(await holding(me, randomUUID())).toEqual([false, false]);
      expect(await holding(friend, a)).toEqual([undefined, undefined]);
      expect((await call(me, 'GET', `/users/${me.id}/memories?holding=x`)).statusCode).toBe(400);
    });

    it('opens to a friend after the day is over what the tray no longer shows, and shuts again when it leaves the memory', async () => {
      const [a, b] = [await shared(me, { ageHours: 72 }), await shared(me, { ageHours: 71 })];
      const memory = await made(me, 'Du roj', [a, b]);
      expect((await call(friend, 'GET', '/roj')).json().friends).toEqual([]);
      expect((await call(friend, 'PUT', `/roj/${a}/reaction`, { emoji: '😍' })).statusCode).toBe(200);
      expect((await call(me, 'PATCH', `/roj/memories/${memory.id}`, { items: [b] })).json()).toMatchObject({ count: 1 });
      expect((await call(friend, 'PUT', `/roj/${a}/reaction`, { emoji: '👍' })).statusCode).toBe(404);
      expect(((await opened(friend, memory.id)).json() as RojMemoryOpen).items.map((i) => i.id)).toEqual([b]);
    });

    it('takes only the owner’s own days, and lets nobody else change or delete one', async () => {
      const mine = await shared(me);
      const theirs = await shared(friend);
      for (const items of [[theirs], [mine, theirs], [randomUUID()]]) {
        const res = await make(me, 'Rojên min', items);
        expect([res.statusCode, res.json().code]).toEqual([404, 'ROJ_NOT_FOUND']);
      }
      const memory = await made(me, 'Rojên min', [mine]);
      for (const who of [friend, stranger]) {
        expect((await call(who, 'PATCH', `/roj/memories/${memory.id}`, { title: 'Yên min' })).statusCode).toBe(404);
        expect((await call(who, 'DELETE', `/roj/memories/${memory.id}`)).statusCode).toBe(404);
      }
      expect((await call(me, 'PATCH', `/roj/memories/${memory.id}`, { items: [theirs] })).statusCode).toBe(404);
      expect((await listed(me, me))[0]).toMatchObject({ title: 'Rojên min', count: 1 });
    });

    it('checks a name like any words, again only when it changes', async () => {
      const id = await shared(me);
      for (const [title, code] of [['   ', 'INVALID_ROJ_MEMORY'], ['rojda@example.com', 'ROJ_CONTACT'], ['fuck', 'TEXT_NOT_ALLOWED']] as const) {
        const res = await make(me, title, [id]);
        expect([res.statusCode, res.json().code], title).toEqual([422, code]);
      }
      expect((await make(me, 'x'.repeat(500), [id])).statusCode).toBeGreaterThanOrEqual(400);
      const memory = await made(me, 'Zivistan', [id]);
      expect((await call(me, 'PATCH', `/roj/memories/${memory.id}`, { title: 'rojda@example.com' })).json().code).toBe('ROJ_CONTACT');
      expect((await call(me, 'PATCH', `/roj/memories/${memory.id}`, { title: 'Bihar' })).json()).toMatchObject({ title: 'Bihar', count: 1 });
    });

    it('goes with its last day, by leaving it out or deleting the Roj, and deleting one keeps the days', async () => {
      const [a, b] = [await shared(me), await shared(me)];
      const one = await made(me, 'Yek', [a]);
      const two = await made(me, 'Du', [a, b]);
      expect((await call(me, 'PATCH', `/roj/memories/${one.id}`, { items: [] })).statusCode).toBe(204);
      expect((await listed(me, me)).map((m) => m.id)).toEqual([two.id]);
      const three = await made(me, 'Sê', [a]);
      expect((await call(me, 'DELETE', `/roj/${a}`)).statusCode).toBe(204);
      expect((await listed(me, me)).map((m) => [m.id, m.count])).toEqual([[two.id, 1]]);
      expect((await opened(me, three.id)).statusCode).toBe(404);
      expect((await call(me, 'DELETE', `/roj/memories/${two.id}`)).statusCode).toBe(204);
      expect(await exists(b)).toBe(true);
    });

    it(`holds at most ${ROJ_MEMORIES_MAX} a person and ${ROJ_MEMORY_ITEMS_MAX} days each`, async () => {
      const id = await shared(me);
      await pool.query(`INSERT INTO roj_memories (user_id, title) SELECT $1, 'M' || i FROM generate_series(1, $2::int) i`, [me.id, ROJ_MEMORIES_MAX - 1]);
      const both = await Promise.all([make(me, 'Dawî', [id]), make(me, 'Zêde', [id])]);
      expect(both.map((r) => r.statusCode).sort()).toEqual([201, 409]);
      expect(both.find((r) => r.statusCode === 409)!.json()).toMatchObject({ code: 'LIMIT_REACHED', details: { limit: 'roj_memories', max: ROJ_MEMORIES_MAX } });
      expect((await make(friend, 'Pir', Array.from({ length: ROJ_MEMORY_ITEMS_MAX + 1 }, () => randomUUID()))).statusCode).toBe(400);
    });

    it('is read in a fixed number of statements, however many days are in it', async () => {
      const few = await made(me, 'Kêm', [await shared(me)]);
      const days: string[] = [];
      for (let i = 0; i < 12; i++) days.push(await shared(me, { pictures: [await picture(me)] }));
      const many = await made(me, 'Pir', days);
      const reads = async (id: string) => (await queriesDuring(app.db, () => opened(friend, id))).statements.filter((sql) => /roj_/.test(sql)).length;
      await opened(friend, few.id);
      expect(await reads(many.id)).toBe(await reads(few.id));
      expect(await reads(many.id)).toBeLessThanOrEqual(3);
    });
  });

  describe('after thirty days', () => {
    it('deletes what is in no memory with who saw it, and nothing else, however often it runs', async () => {
      const picked = await picture(me);
      const [over, keptOver, nearly] = [await shared(me, { ageHours: OVER, pictures: [picked] }), await shared(me, { ageHours: OVER }), await shared(me, { ageHours: OVER - 2 })];
      await pool.query(`INSERT INTO roj_seen (roj_id, viewer_id, reaction) VALUES ($1, $2, '😍')`, [over, friend.id]);
      await made(me, 'Bimîne', [keptOver]);
      expect(await deleteEndedRoj(pool, storage)).toBeGreaterThanOrEqual(1);
      expect([await exists(over), await exists(keptOver), await exists(nearly)]).toEqual([false, true, true]);
      expect((await pool.query(`SELECT 1 FROM roj_seen WHERE roj_id = $1`, [over])).rowCount).toBe(0);
      // its picture left the bucket and the CDN was told to forget it
      expect(storage.objects.has(picked)).toBe(false);
      expect(storage.purged).toContain(picked);
      expect(await kit.upload(picked)).toBeUndefined();
      expect(await deleteEndedRoj(pool, storage)).toBe(0);
      // out of its memory it goes the next time
      await call(me, 'PATCH', `/roj/memories/${(await listed(me, me))[0]!.id}`, { items: [] });
      await deleteEndedRoj(pool, storage);
      expect(await exists(keptOver)).toBe(false);
    });

    it('takes them in batches, by two runs at once without taking one twice', async () => {
      const ids: string[] = [];
      for (let i = 0; i < 7; i++) ids.push(await shared(me, { ageHours: OVER + i, pictures: [await picture(me)] }));
      const counts = await Promise.all([deleteEndedRoj(pool, storage, { batch: 2 }), deleteEndedRoj(pool, storage, { batch: 2 })]);
      await deleteEndedRoj(pool, storage, { batch: 2 });
      expect(counts[0]! + counts[1]!).toBeLessThanOrEqual(7);
      for (const id of ids) expect(await exists(id)).toBe(false);
      const left = await pool.query(`SELECT 1 FROM media_uploads WHERE uploader_id = $1`, [me.id]);
      expect(left.rowCount).toBe(0);
    });

    it('never takes one that is being kept at that moment', async () => {
      for (let round = 0; round < 5; round++) {
        const id = await shared(me, { ageHours: OVER, pictures: [await picture(me)] });
        const [res] = await Promise.all([make(me, `Dem ${round}`, [id]), deleteEndedRoj(pool, storage)]);
        // either it was kept with its picture, or it was already gone and the memory refused
        expect([201, 404]).toContain(res.statusCode);
        expect(await exists(id)).toBe(res.statusCode === 201);
        if (res.statusCode === 201) {
          const cover = (res.json() as RojMemory).cover!.picture!;
          expect(storage.objects.has(cover.replace('https://cdn.test/', ''))).toBe(true);
          await call(me, 'DELETE', `/roj/memories/${res.json().id}`);
        }
      }
    });

    it('leaves the files for the sweeps when storage cannot be reached, and still ends the day', async () => {
      const key = await picture(me);
      const id = await shared(me, { ageHours: OVER, pictures: [key] });
      const warned: string[] = [];
      const broken = Object.assign(Object.create(storage) as typeof storage, { delete: async () => Promise.reject(new Error('unreachable')) });
      await deleteEndedRoj(pool, broken, { log: { warn: (_o, msg) => void warned.push(msg) } });
      expect(await exists(id)).toBe(false);
      // still known, unconfirmed and past the orphan sweep's window, so that takes it
      const row = await pool.query<{ swept: boolean }>(`SELECT confirmed_at IS NULL AND created_at < now() - interval '1 day' AS swept FROM media_uploads WHERE key = $1`, [key]);
      expect(row.rows).toEqual([{ swept: true }]);
    });
  });

  describe('a message that answers one', () => {
    const answer = (from: RojPersonRef, to: RojPersonRef, rojId: string, body = `Çi xweş e ${randomUUID()}`) => call(from, 'POST', `/chat/${to.id}/messages`, { body, rojId });
    const thread = async (who: RojPersonRef, other: RojPersonRef) => (await call(who, 'GET', `/chat/${other.id}/messages`)).json().messages as Array<{ id: string; body: string; roj?: unknown }>;

    it('carries its card for both while the day lasts, and says no more than that there was one after', async () => {
      const key = await picture(friend);
      const id = await shared(friend, { pictures: [key] });
      const sent = await answer(me, friend, id);
      expect(sent.statusCode, sent.body).toBe(200);
      const card = { id, kind: 'photo', picture: `https://cdn.test/${key}`, ground: null, card: null, open: true, memoryId: null };
      expect(sent.json().roj).toEqual(card);
      const plain = await call(me, 'POST', `/chat/${friend.id}/messages`, { body: 'Û bê Roj' });
      expect(plain.json().roj ?? null).toBeNull();
      for (const [who, other] of [[me, friend], [friend, me]] as const) {
        const messages = await thread(who, other);
        expect(messages.map((m) => m.roj ?? null)).toEqual(expect.arrayContaining([card, null]));
      }

      await pool.query(`UPDATE roj_items SET created_at = created_at - interval '2 days', expires_at = expires_at - interval '2 days' WHERE id = $1`, [id]);
      const over = { id, kind: null, picture: null, ground: null, card: null, open: false, memoryId: null };
      for (const [who, other] of [[me, friend], [friend, me]] as const) {
        const said = await thread(who, other);
        expect(said.map((m) => m.roj ?? null)).toEqual(expect.arrayContaining([over, null]));
        expect(JSON.stringify(said)).not.toContain(key);
      }
      // kept in a memory it opens again; deleted, the message stays without its card
      const memory = await made(friend, 'Bîranîn', [id]);
      expect((await thread(me, friend)).map((m) => m.roj ?? null)).toEqual(expect.arrayContaining([{ ...card, memoryId: memory.id }]));
      await call(friend, 'DELETE', `/roj/memories/${memory.id}`);
      await call(friend, 'DELETE', `/roj/${id}`);
      const left = await thread(me, friend);
      expect(left).toHaveLength(2);
      expect(JSON.stringify(left)).not.toContain(key);
    });

    it('is refused for one that is over, somebody else’s, one’s own or not shared with the sender', async () => {
      const over = await shared(friend, { ageHours: 30 });
      const third = await person(`th${n}`);
      await befriend(pool, me.id, third.id);
      const ofThird = await shared(third);
      const mine = await shared(me);
      for (const id of [over, ofThird, mine, randomUUID()]) {
        const res = await answer(me, friend, id);
        expect([res.statusCode, res.json().code], id).toEqual([404, 'ROJ_NOT_FOUND']);
      }
      expect((await answer(stranger, friend, await shared(friend))).statusCode).toBeGreaterThanOrEqual(400);
      expect(await thread(me, friend)).toEqual([]);
    });

    it('closes the card when the two stop being friends', async () => {
      const id = await shared(friend);
      await answer(me, friend, id);
      await pool.query(`DELETE FROM friendships WHERE $1 IN (user_lo, user_hi)`, [me.id]);
      expect((await thread(me, friend))[0]?.roj).toMatchObject({ id, open: false, picture: null });
      expect((await thread(friend, me))[0]?.roj).toMatchObject({ id, open: true });
    });

    it('reads a page’s cards in one statement, for one as for ten', async () => {
      await answer(me, friend, await shared(friend));
      const reads = async () => (await queriesDuring(app.db, () => call(me, 'GET', `/chat/${friend.id}/messages`))).statements.filter((sql) => sql.includes('roj_items')).length;
      expect(await reads()).toBe(1);
      for (let i = 0; i < 9; i++) await answer(me, friend, await shared(friend));
      expect(await reads()).toBe(1);
      expect(await thread(me, friend)).toHaveLength(10);
    });
  });
});
