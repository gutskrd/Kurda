/**
 * Posts several people make at once, over HTTP and real connections against real Postgres and Redis: five people laying
 * things together while some of what they hear is lost, each changing only their own, posting it, who may read it, and
 * taking a part out again.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import WebSocket from 'ws';
import {
  DEFAULT_PAPER, JOINT_BATCH_MAX, JOINT_OPEN_MAX, JOINT_SHEET, boardFrom, boardWith, paperPages, thingsOn,
  type HomePages, type JointBoard, type JointChange, type JointChanged, type JointEvent, type JointFriend, type JointPerson, type JointView, type LetterDecor,
} from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import type { FeedItem } from '../feed/service.js';
import { GdprService } from '../gdpr/service.js';
import { StubImageScanner } from '../moderation/image-scanner.js';
import { inTransaction } from '../moderation/tx.js';
import { memoryStorage, seedPictureUpload } from '../test/media.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';
import { befriend } from '../test/social.js';
import { takeOutPart } from './boards.js';
import { deleteQuietBoards } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

describe.skipIf(!DATABASE_URL || !REDIS_URL)('posts made together (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const storage = memoryStorage();
  let app: FastifyInstance;
  let pool: pg.Pool;
  let live: string;
  const kit = moderationKit(() => app, () => pool, 'jnt', 233);
  const { call } = kit;
  let [hamo, zelal, narin, baran, azad, teen, stranger]: Person[] = [];
  const five = (): Person[] => [hamo!, zelal!, narin!, baran!, azad!];
  const sockets: WebSocket[] = [];

  const line = (page: string, at = 100, id: string = randomUUID(), points = 6): JointChange => ({
    put: { id, page, kind: 'line', line: { tool: 'pen', color: 'crimson', width: 6, points: Array.from({ length: points }, (_, i) => at + i) } },
  });
  const note = (page: string, text: string, id = randomUUID()): JointChange => ({ put: { id, page, kind: 'note', note: { text, x: 500, y: 700, size: 'm', color: 'crimson', turn: 0 } } });
  const idOf = (change: JointChange): string => ('put' in change ? change.put.id : '');

  const start = async (who: Person, friends: Person[]): Promise<JointView> => {
    const res = await call('POST', '/joint', who.token, { friends: friends.map((f) => f.id) });
    expect(res.statusCode, res.body).toBe(201);
    return res.json<JointView>();
  };
  const join = async (who: Person, id: string): Promise<JointView> => {
    const res = await call('POST', `/joint/${id}/join`, who.token, {});
    expect(res.statusCode, res.body).toBe(200);
    return res.json<JointView>();
  };
  const together = async (...people: Person[]): Promise<JointView> => {
    const [first, ...rest] = people as [Person, ...Person[]];
    const { id } = await start(first, rest);
    for (const who of rest) await join(who, id);
    return look(first, id);
  };
  const look = async (who: Person, id: string, since = 0): Promise<JointView> => (await call('GET', `/joint/${id}?since=${since}`, who.token)).json<JointView>();
  const lay = async (who: Person, id: string, ...changes: JointChange[]): Promise<JointChanged> => {
    const res = await call('POST', `/joint/${id}/things`, who.token, { changes });
    expect(res.statusCode, res.body).toBe(200);
    return res.json<JointChanged>();
  };
  const done = (who: Person, id: string, ready = true) => call('POST', `/joint/${id}/ready`, who.token, { ready });
  const post = async (who: Person, id: string, over: Record<string, unknown> = {}) => call('POST', `/joint/${id}/post`, who.token, { seq: (await look(who, id)).seq, ...over });
  /** A board these people laid one line each on, posted by the first. */
  const posted = async (...people: Person[]): Promise<{ board: string; id: string }> => {
    const { id, pages } = await together(...people);
    for (const [i, who] of people.entries()) await lay(who, id, line(pages[0]!.id, 100 + i * 50));
    for (const who of people.slice(1)) await done(who, id);
    const res = await post(people[0]!, id);
    expect(res.statusCode, res.body).toBe(201);
    return { board: id, id: res.json<{ postId: string }>().postId };
  };
  const reads = async (who: Person, id: string): Promise<boolean> => (await call('GET', `/library/posts/${id}`, who.token)).statusCode === 200;
  const decorOf = async (id: string): Promise<LetterDecor> => (await pool.query<{ decor: LetterDecor }>(`SELECT decor FROM library_posts WHERE id = $1`, [id])).rows[0]!.decor;
  const errorOf = (res: { json: () => unknown }): string => (res.json() as { code: string }).code;

  /** Somebody's phone with a board open: it hears the board's room, loses some of it, and asks for what it missed. */
  async function phone(who: Person, id: string, loses = 0) {
    let board: JointBoard = boardFrom(await look(who, id));
    const heard: JointEvent[] = [];
    let asking: Promise<void> | null = null;
    const ask = (): Promise<void> =>
      (asking ??= (async () => {
        board = boardFrom(await look(who, id, board.seq), board);
        asking = null;
      })());
    const take = async (step: Parameters<typeof boardWith>[1]): Promise<void> => {
      const next = boardWith(board, step);
      if (next) board = next;
      else await ask();
    };
    const ticket = (await call('POST', '/realtime/ticket', who.token)).json<{ ticket: string }>().ticket;
    const ws = new WebSocket(`${live}/realtime?ticket=${ticket}`);
    sockets.push(ws);
    let n = 0;
    await new Promise<void>((resolve, reject) => {
      ws.on('error', reject);
      ws.on('message', (raw) => {
        const said = JSON.parse(raw.toString()) as { type: string } & Record<string, unknown>;
        if (said.type === 'hello') ws.send(JSON.stringify({ type: 'join', room: `joint:${id}` }));
        else if (said.type === 'joined') resolve();
        else {
          const event = ((said.event as object | undefined) ?? said) as JointEvent;
          heard.push(event);
          n += 1;
          if (event.type === 'joint_things' && (loses === 0 || n % loses !== 0)) void take(event);
        }
      });
    });
    return { who, ws, heard, take, ask, board: () => board };
  }
  const until = async (is: () => boolean): Promise<void> => {
    for (let i = 0; i < 200 && !is(); i += 1) await new Promise((r) => setTimeout(r, 20));
    expect(is()).toBe(true);
  };

  beforeAll(async () => {
    app = buildApp(config, { moderation: { imageScanner: new StubImageScanner(), moderatorCount: async () => 2, mailer: { send: async () => undefined } } });
    app.decorate('storage', storage);
    await app.listen({ port: 0, host: '127.0.0.1' });
    live = `ws://127.0.0.1:${(app.server.address() as { port: number }).port}`;
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    for (const [i, name] of ['hamo', 'zelal', 'narin', 'baran', 'azad', 'teen', 'stranger'].entries()) {
      const who = await kit.person(name, name === 'teen' ? { birthYear: 2010, birthMonth: 6 } : undefined);
      if (i === 0) hamo = who;
      else if (i === 1) zelal = who;
      else if (i === 2) narin = who;
      else if (i === 3) baran = who;
      else if (i === 4) azad = who;
      else if (i === 5) teen = who;
      else stranger = who;
    }
    await pool.query(`UPDATE users SET created_at = now() - interval '30 days' WHERE id = ANY($1::uuid[])`, [[...five(), teen!, stranger!].map((p) => p.id)]);
    for (const who of [zelal!, narin!, baran!, azad!, teen!]) await befriend(pool, hamo!.id, who.id);
  });

  afterEach(async () => {
    for (const ws of sockets.splice(0)) ws.terminate();
    const ids = [...five(), teen!, stranger!].map((p) => p.id);
    await pool.query(`DELETE FROM library_posts WHERE author_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM joint_boards WHERE starter_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM blocks WHERE blocker_id = ANY($1::uuid[])`, [ids]);
    // Each test starts with a full budget of its own; one minute's holds several of them.
    for (const id of ids) {
      const keys = await app.redis!.keys(`*${id}*`);
      const budgets = keys.filter((k) => k.startsWith('ratelimit:'));
      if (budgets.length > 0) await app.redis!.del(...budgets);
    }
  });

  afterAll(async () => {
    const ids = [...five(), teen!, stranger!].map((p) => p.id);
    await pool.query(`DELETE FROM moderation_cases WHERE subject_user_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM moderation_flags WHERE author_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM image_scans WHERE uploader_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM media_uploads WHERE key LIKE $1`, [`image-post/jnt-${kit.suffix}-%`]);
    await pool.end();
    await app.close();
  });

  describe('starting one', () => {
    it('asks friends, who hear of it and are on it once they say yes', async () => {
      const queued = vi.spyOn(app.jobs!, 'enqueue');
      const { id, people, pages } = await start(hamo!, [zelal!, narin!]);
      expect(people.map((p) => [p.id, p.asked])).toEqual([[hamo!.id, false], [zelal!.id, true], [narin!.id, true]]);
      expect(pages).toHaveLength(1);
      expect((await call('GET', `/joint/${id}`, zelal!.token)).statusCode).toBe(404);
      const { boards } = (await call('GET', '/joint', zelal!.token)).json<{ boards: { id: string; asked: boolean }[] }>();
      expect(boards.map((b) => [b.id, b.asked])).toEqual([[id, true]]);
      const told = queued.mock.calls.map(([, sent]) => sent as { userId: string; notification: { data: Record<string, string> } }).filter((t) => t.notification.data.boardId === id);
      expect(told.map((t) => [t.userId, t.notification.data.kind, t.notification.data.fromName])).toEqual([
        [zelal!.id, 'joint_ask', hamo!.username],
        [narin!.id, 'joint_ask', hamo!.username],
      ]);
      expect((await join(zelal!, id)).people.map((p) => p.asked)).toEqual([false, false, true]);
    });

    it('tells whoever asked that a friend came or can’t this time, once, and nobody when the starter takes someone out', async () => {
      await befriend(pool, zelal!.id, baran!.id);
      const { id } = await start(hamo!, [zelal!, narin!]);
      const queued = vi.spyOn(app.jobs!, 'enqueue');
      const told = (): unknown[] =>
        queued.mock.calls
          .map(([, sent]) => sent as { userId: string; notification: { data: Record<string, string> } })
          .filter((t) => t.notification.data.boardId === id && t.notification.data.kind !== 'joint_ask')
          .map((t) => [t.userId, t.notification.data.kind, t.notification.data.fromUserId]);
      await join(zelal!, id);
      await join(zelal!, id);
      expect(told()).toEqual([[hamo!.id, 'joint_joined', zelal!.id]]);
      expect((await call('DELETE', `/joint/${id}/people/${narin!.id}`, narin!.token)).statusCode).toBe(204);
      expect(told().slice(1)).toEqual([[hamo!.id, 'joint_declined', narin!.id]]);
      // Whoever on the board asked is the one who hears.
      expect((await call('POST', `/joint/${id}/ask`, zelal!.token, { friend: baran!.id })).statusCode).toBe(200);
      await join(baran!, id);
      expect(told().slice(2)).toEqual([[zelal!.id, 'joint_joined', baran!.id]]);
      // Leaving after having come is no answer, and neither is being taken out by the starter.
      await call('DELETE', `/joint/${id}/people/${baran!.id}`, baran!.token);
      await call('POST', `/joint/${id}/ask`, hamo!.token, { friend: azad!.id });
      await call('DELETE', `/joint/${id}/people/${azad!.id}`, hamo!.token);
      expect(told()).toHaveLength(3);
      await pool.query(`DELETE FROM friendships WHERE user_lo = LEAST($1::uuid, $2::uuid) AND user_hi = GREATEST($1::uuid, $2::uuid)`, [zelal!.id, baran!.id]);
    });

    it('takes nobody who is not a friend, nor two who may not meet', async () => {
      expect(errorOf(await call('POST', '/joint', hamo!.token, { friends: [stranger!.id] }))).toBe('JOINT_CANT_ASK');
      // Somebody under 18 is only ever among their own friends.
      expect(errorOf(await call('POST', '/joint', hamo!.token, { friends: [teen!.id, zelal!.id] }))).toBe('JOINT_CANT_ASK');
      const { id } = await start(hamo!, [zelal!]);
      const { people } = (await call('GET', `/joint/friends?board=${id}`, hamo!.token)).json<{ people: JointFriend[] }>();
      expect(people.find((p) => p.id === teen!.id)?.no).toBe('not_with_everyone');
      expect(people.find((p) => p.id === narin!.id)).toBeDefined();
      expect(people.find((p) => p.id === narin!.id)?.no).toBeUndefined();
      expect(people.find((p) => p.id === zelal!.id)).toBeUndefined();
    });

    it('holds only so many open at once', async () => {
      for (let i = 0; i < JOINT_OPEN_MAX; i += 1) await start(hamo!, [zelal!]);
      expect(errorOf(await call('POST', '/joint', hamo!.token, { friends: [narin!.id] }))).toBe('JOINT_TOO_MANY');
      expect(errorOf(await call('POST', '/joint', narin!.token, { friends: [hamo!.id] }))).toBe('JOINT_THEY_HAVE_MANY');
    });
  });

  describe('drawing at the same time', () => {
    it('ends on the same board for all five, whatever each of them lost on the way', async () => {
      const { id, pages } = await together(...five());
      const page = pages[0]!.id;
      // The first hears everything; the others lose every second, third, fourth or fifth thing they are told.
      const phones = await Promise.all(five().map((who, i) => phone(who, id, i === 0 ? 0 : i + 1)));
      const laid = await Promise.all(
        phones.map(async (p, i) => {
          const mine: string[] = [];
          for (let round = 0; round < 12; round += 1) {
            const changes = [line(page, 40 + i * 100 + round * 5), ...(round % 4 === 3 ? [note(page, `${i} ${round}`)] : [])];
            // Every fourth round takes the last line away again, as undoing it does.
            if (round % 4 === 2) changes.push({ take: mine.pop()! });
            const answer = await lay(p.who, id, ...changes);
            expect(answer.refused).toEqual([]);
            mine.push(...changes.map(idOf).filter(Boolean));
            await p.take(answer);
          }
          return mine;
        }),
      );
      const truth = await look(hamo!, id);
      expect(truth.seq).toBe(5 * 12);
      expect(truth.things.map((t) => t.id).sort()).toEqual(laid.flat().sort());
      for (const p of phones) await p.ask();
      const shown = phones.map((p) => thingsOn(p.board(), page).map((t) => t.id));
      for (const s of shown) expect(s).toEqual(shown[0]);
      expect(shown[0]).toHaveLength(laid.flat().length);
    }, 60_000);

    it('lets nobody change or take away what somebody else laid', async () => {
      const { id, pages } = await together(hamo!, zelal!);
      const page = pages[0]!.id;
      const his = line(page, 100);
      await lay(hamo!, id, his);
      const tried = await lay(zelal!, id, { take: idOf(his) }, line(page, 700, idOf(his)), line(page, 300));
      expect(tried.refused).toEqual([{ at: 0, why: 'not-yours' }, { at: 1, why: 'not-yours' }]);
      expect((await look(hamo!, id)).things).toHaveLength(2);
    });

    it('puts what was undone back in its old place under what came after it', async () => {
      const { id, pages } = await together(hamo!, zelal!);
      const page = pages[0]!.id;
      const [first, second] = [line(page, 100), line(page, 200)];
      await lay(hamo!, id, first);
      await lay(zelal!, id, second);
      await lay(hamo!, id, { take: idOf(first) });
      await lay(hamo!, id, first);
      expect(thingsOn(boardFrom(await look(zelal!, id)), page).map((t) => t.id)).toEqual([idOf(first), idOf(second)]);
    });

    it('keeps a change sent twice once', async () => {
      const { id, pages } = await together(hamo!, zelal!);
      const change = line(pages[0]!.id);
      await Promise.all([lay(hamo!, id, change), lay(hamo!, id, change)]);
      expect((await look(hamo!, id)).things).toHaveLength(1);
    });

    it('lets each add pages, and take away only one of their own that nobody else is on', async () => {
      const { id, pages } = await together(hamo!, zelal!);
      const [hers, other] = [randomUUID(), randomUUID()];
      await Promise.all([lay(zelal!, id, { addPage: hers }), lay(hamo!, id, { addPage: other })]);
      expect((await look(hamo!, id)).pages).toHaveLength(3);
      expect((await lay(hamo!, id, { takePage: hers })).refused).toEqual([{ at: 0, why: 'not-yours' }]);
      await lay(hamo!, id, line(hers));
      expect((await lay(zelal!, id, { takePage: hers })).refused).toEqual([{ at: 0, why: 'page-stays' }]);
      await lay(hamo!, id, { takePage: other });
      expect((await look(zelal!, id)).pages.map((p) => p.id)).toEqual([pages[0]!.id, hers]);
    });

    it('stops at what a page can carry, with what is already there untouched', async () => {
      const { id, pages } = await together(hamo!, zelal!);
      const page = pages[0]!.id;
      const each = 3000;
      const long = (): JointChange => ({ put: { id: randomUUID(), page, kind: 'line', line: { tool: 'pen', color: 'crimson', width: 6, points: Array.from({ length: each * 2 }, (_, i) => i % 900) } } });
      const first = await lay(hamo!, id, ...Array.from({ length: 3 }, long));
      expect(first.refused).toEqual([]);
      expect(3 * each).toBeGreaterThanOrEqual(JOINT_SHEET.points);
      const more = await lay(zelal!, id, long());
      expect(more.refused).toHaveLength(1);
      expect(more.seq).toBe(more.from);
      expect((await look(hamo!, id)).things).toHaveLength(3);
    });

    it('shows a hand moving to the others alone, and to nobody outside', async () => {
      const { id, pages } = await together(hamo!, zelal!);
      const [his, hers] = [await phone(hamo!, id), await phone(zelal!, id)];
      const moving = { type: 'joint_live', board: id, page: pages[0]!.id, at: [100, 200], doing: 'line' };
      his.ws.send(JSON.stringify(moving));
      his.ws.send(JSON.stringify({ ...moving, at: [5000, 0] }));
      await until(() => hers.heard.some((e) => e.type === 'joint_live'));
      expect(hers.heard.filter((e) => e.type === 'joint_live')).toMatchObject([{ by: hamo!.id, page: pages[0]!.id, at: [100, 200], doing: 'line' }]);
      expect(his.heard.some((e) => e.type === 'joint_live')).toBe(false);
      const other = await together(hamo!, narin!);
      const outside = await phone(narin!, other.id);
      outside.ws.send(JSON.stringify(moving));
      his.ws.send(JSON.stringify({ ...moving, at: [300, 300] }));
      await until(() => hers.heard.filter((e) => e.type === 'joint_live').length === 2);
      expect(hers.heard.filter((e) => e.type === 'joint_live').map((e) => 'by' in e && e.by)).toEqual([hamo!.id, hamo!.id]);
    });
  });

  it('posts a page as full as all of them may make it', async () => {
    const { id, pages } = await together(hamo!, zelal!, narin!);
    const page = pages[0]!.id;
    const people = [hamo!, zelal!, narin!];
    for (let k = 0; k < JOINT_SHEET.strokes; k += JOINT_BATCH_MAX) {
      const who = people[(k / JOINT_BATCH_MAX) % 3]!;
      expect((await lay(who, id, ...Array.from({ length: JOINT_BATCH_MAX }, (_, i) => line(page, 100 + ((k + i) % 800), undefined, 24)))).refused).toEqual([]);
    }
    for (const who of people) await lay(who, id, ...Array.from({ length: 5 }, (_, i) => note(page, `Silav ${i}`)));
    expect((await lay(hamo!, id, line(page))).refused).toHaveLength(1);
    for (const who of people.slice(1)) await done(who, id);
    const res = await post(hamo!, id);
    expect(res.statusCode, res.body).toBe(201);
    const [first] = paperPages(await decorOf(res.json<{ postId: string }>().postId));
    expect([first!.strokes.length, first!.notes.length]).toEqual([JOINT_SHEET.strokes, 15]);
  });

  describe('photos', () => {
    let k = 0;
    const upload = (who: Person) => seedPictureUpload(pool, `image-post/jnt-${kit.suffix}-${++k}.webp`, who.id);
    const photo = (page: string, mediaKey: string, id = randomUUID()): JointChange => ({ put: { id, page, kind: 'photo', photo: { x: 500, y: 400, size: 520, turn: 4 }, mediaKey } });

    it('are laid by whoever took them, under everything drawn', async () => {
      const { id, pages } = await together(hamo!, zelal!);
      const page = pages[0]!.id;
      const key = await upload(zelal!);
      expect((await lay(hamo!, id, photo(page, key))).refused).toEqual([{ at: 0, why: 'picture' }]);
      await lay(hamo!, id, line(page));
      expect((await lay(zelal!, id, photo(page, key))).refused).toEqual([]);
      const seen = (await look(hamo!, id)).things.find((t) => 'kind' in t && t.kind === 'photo');
      expect(seen).toMatchObject({ by: zelal!.id, picture: { url: `https://cdn.test/${key}` } });
      await done(zelal!, id);
      const res = await post(hamo!, id);
      expect(res.statusCode, res.body).toBe(201);
      const { postId } = res.json<{ postId: string }>();
      expect(paperPages(await decorOf(postId))[0]).toMatchObject({ photos: [{ picture: 0, x: 500, y: 400 }] });
      expect((await pool.query(`SELECT media_key FROM library_post_media WHERE post_id = $1`, [postId])).rows).toEqual([{ media_key: key }]);
    });

    it('that a person still has to look at are shown to the others only then', async () => {
      const { id, pages } = await together(hamo!, zelal!);
      const key = await upload(zelal!);
      await pool.query(`UPDATE media_uploads SET scan_status = 'held', private_key = 'held/' || key WHERE key = $1`, [key]);
      await lay(zelal!, id, photo(pages[0]!.id, key));
      expect((await look(hamo!, id)).things).toMatchObject([{ picture: { url: null, held: true } }]);
    });
  });

  describe('posting it', () => {
    it('waits for everybody with something on it, and for nobody else', async () => {
      const { id, pages } = await start(hamo!, [zelal!, narin!, baran!]);
      await join(zelal!, id);
      await join(narin!, id);
      await lay(hamo!, id, line(pages[0]!.id));
      await lay(zelal!, id, note(pages[0]!.id, 'Silav!'));
      const early = await post(hamo!, id);
      expect([early.statusCode, errorOf(early)]).toEqual([409, 'JOINT_NOT_READY']);
      await done(zelal!, id);
      // Somebody else going on takes nobody's word back; changing one's own does.
      await lay(hamo!, id, line(pages[0]!.id, 400));
      expect((await look(hamo!, id)).people.find((p) => p.id === zelal!.id)?.ready).toBe(true);
      await lay(zelal!, id, line(pages[0]!.id, 500));
      expect((await look(hamo!, id)).people.find((p) => p.id === zelal!.id)?.ready).toBe(false);
      await done(zelal!, id);
      expect(errorOf(await post(zelal!, id))).toBe('JOINT_NOT_YOURS');
      expect(errorOf(await call('POST', `/joint/${id}/post`, hamo!.token, { seq: 1 }))).toBe('JOINT_CHANGED');
      const res = await post(hamo!, id, { tags: ['family'] });
      expect(res.statusCode, res.body).toBe(201);
      const made = await pool.query<{ author_id: string; made_with: string[]; status: string }>(`SELECT author_id, made_with, status FROM library_posts WHERE id = $1`, [res.json<{ postId: string }>().postId]);
      expect(made.rows).toEqual([{ author_id: hamo!.id, made_with: [zelal!.id], status: 'published' }]);
    });

    it('is posted once, however often it is pressed', async () => {
      const { id, pages } = await together(hamo!, zelal!);
      await lay(hamo!, id, line(pages[0]!.id));
      await lay(zelal!, id, line(pages[0]!.id, 300));
      await done(zelal!, id);
      const both = await Promise.all([post(hamo!, id), post(hamo!, id)]);
      expect(both.map((r) => r.statusCode).sort()).toEqual([201, 404]);
      expect((await pool.query(`SELECT 1 FROM library_posts WHERE author_id = $1`, [hamo!.id])).rowCount).toBe(1);
    });

    it('stands on every maker’s profile and in Following, with all their names', async () => {
      const { id } = await posted(hamo!, zelal!, narin!);
      for (const who of [hamo!, zelal!, narin!]) {
        const items = (await call('GET', `/users/${who.id}/activity?kind=posts`, hamo!.token)).json<{ items: FeedItem[] }>().items;
        expect(items.map((i) => [i.id, i.author.id, i.makers?.map((m) => m.id)])).toEqual([[id, hamo!.id, [zelal!.id, narin!.id]]]);
      }
      expect((await call('GET', `/library/posts/${id}`, stranger!.token)).json()).toMatchObject({ author: { id: hamo!.id }, makers: [{ id: zelal!.id }, { id: narin!.id }] });
      // Somebody who follows only one of them finds it too.
      await befriend(pool, stranger!.id, narin!.id);
      const home = (await call('GET', '/home?scope=friends', stranger!.token)).json<HomePages<FeedItem>>();
      expect(home.pages.flatMap((p) => (p.type === 'post' ? [p.post.id] : []))).toContain(id);
      await pool.query(`DELETE FROM friendships WHERE $1::uuid IN (user_lo, user_hi)`, [stranger!.id]);
    });

    it('names them all on a card that quotes it, and shows the team what each of them laid', async () => {
      const { id } = await posted(hamo!, zelal!, narin!);
      const res = await call('POST', '/library/posts', stranger!.token, { type: 'gotin', body: 'Çi xweş e!', quoteOf: id });
      expect(res.statusCode, res.body).toBeLessThan(300);
      const quoting = (await call('GET', `/library/posts/${res.json<{ id: string }>().id}`, stranger!.token)).json<{ quoted: { author: { id: string }; makers?: { id: string }[] } }>();
      expect([quoting.quoted.author.id, quoting.quoted.makers?.map((m) => m.id)]).toEqual([hamo!.id, [zelal!.id, narin!.id]]);
      expect((await call('POST', '/reports', stranger!.token, { targetType: 'library_post', targetId: id, category: 'harassment' })).statusCode).toBeLessThan(300);
      const kept = await pool.query<{ parts: { id: string; decor: { notes: unknown[]; strokes: unknown[] }; pictures: string[] }[] }>(`SELECT evidence->'parts' AS parts FROM reports WHERE target_id = $1`, [id]);
      expect(kept.rows[0]!.parts.map((p) => p.id).sort()).toEqual([hamo!.id, zelal!.id, narin!.id].sort());
      expect(kept.rows[0]!.parts.every((p) => Array.isArray(p.pictures))).toBe(true);
    });

    it('is read only by whoever each of them lets read what they write', async () => {
      const { id } = await posted(hamo!, zelal!);
      expect(await reads(stranger!, id)).toBe(true);
      await pool.query(`UPDATE users SET private_account = true WHERE id = $1`, [zelal!.id]);
      expect(await reads(stranger!, id)).toBe(false);
      expect(await reads(hamo!, id)).toBe(true);
      await pool.query(`UPDATE users SET private_account = false WHERE id = $1`, [zelal!.id]);
      await call('POST', `/friends/${zelal!.id}/block`, stranger!.token, {});
      expect(await reads(stranger!, id)).toBe(false);
    });

    it('is an ordinary post when only one of them laid anything', async () => {
      const { id, pages } = await together(hamo!, zelal!);
      await lay(hamo!, id, line(pages[0]!.id));
      const res = await post(hamo!, id);
      expect(res.statusCode, res.body).toBe(201);
      expect((await pool.query(`SELECT made_with FROM library_posts WHERE id = $1`, [res.json<{ postId: string }>().postId])).rows).toEqual([{ made_with: null }]);
      expect((await pool.query(`SELECT 1 FROM joint_boards WHERE id = $1`, [id])).rowCount).toBe(0);
    });

    it('is refused with nothing on it, and stays open', async () => {
      const { id } = await together(hamo!, zelal!);
      expect((await post(hamo!, id)).statusCode).toBe(422);
      expect((await look(hamo!, id)).status).toBe('open');
    });

    it('keeps what they made: its words and pages are changed by nobody afterwards', async () => {
      const { id } = await posted(hamo!, zelal!);
      const res = await call('PATCH', `/library/posts/${id}`, hamo!.token, { body: 'Tenê ez' });
      expect([res.statusCode, errorOf(res)]).toEqual([422, 'JOINT_POST']);
      expect((await call('PATCH', `/library/posts/${id}`, hamo!.token, { tags: ['family'] })).statusCode).toBe(200);
    });
  });

  describe('leaving', () => {
    it('takes one’s own things off an open board, and leaves the others’', async () => {
      const { id, pages } = await together(hamo!, zelal!, narin!);
      for (const [i, who] of [hamo!, zelal!, narin!].entries()) await lay(who, id, line(pages[0]!.id, 100 + i));
      expect((await call('DELETE', `/joint/${id}/people/${zelal!.id}`, zelal!.token)).statusCode).toBe(204);
      const left = await look(hamo!, id);
      expect(left.things.map((t) => 'by' in t && t.by)).toEqual([hamo!.id, narin!.id]);
      expect(left.people.map((p: JointPerson) => p.id)).toEqual([hamo!.id, narin!.id]);
      expect((await call('GET', `/joint/${id}`, zelal!.token)).statusCode).toBe(404);
      expect(errorOf(await call('DELETE', `/joint/${id}/people/${narin!.id}`, zelal!.token))).toBe('JOINT_NOT_FOUND');
    });

    it('lets whoever started it take somebody off, and nobody else', async () => {
      const { id } = await together(hamo!, zelal!, narin!);
      expect(errorOf(await call('DELETE', `/joint/${id}/people/${narin!.id}`, zelal!.token))).toBe('JOINT_NOT_YOURS');
      expect((await call('DELETE', `/joint/${id}/people/${narin!.id}`, hamo!.token)).statusCode).toBe(204);
    });

    it('takes one’s part out of the post too, which is an ordinary one once the last of the others went', async () => {
      const { id } = await posted(hamo!, zelal!, narin!);
      expect((await decorOf(id)).strokes).toHaveLength(3);
      expect((await call('DELETE', `/library/posts/${id}/part`, zelal!.token)).statusCode).toBe(204);
      expect((await decorOf(id)).strokes).toHaveLength(2);
      expect((await call('DELETE', `/library/posts/${id}/part`, zelal!.token)).statusCode).toBe(404);
      await call('DELETE', `/library/posts/${id}/part`, narin!.token);
      expect((await pool.query(`SELECT made_with FROM library_posts WHERE id = $1`, [id])).rows).toEqual([{ made_with: null }]);
    });

    it('parts two people when one blocks the other, on what is open and on what is posted', async () => {
      const { id: up } = await posted(hamo!, zelal!, narin!);
      const { id } = await together(hamo!, zelal!, narin!);
      expect((await call('POST', `/friends/${narin!.id}/block`, zelal!.token, {})).statusCode).toBeLessThan(300);
      await until(() => true);
      expect((await look(hamo!, id)).people.map((p) => p.id)).toEqual([hamo!.id, narin!.id]);
      expect((await pool.query(`SELECT made_with FROM library_posts WHERE id = $1`, [up])).rows).toEqual([{ made_with: [narin!.id] }]);
    });

    it('is thrown away by whoever started it, and by itself after a month untouched', async () => {
      const { id } = await together(hamo!, zelal!);
      expect(errorOf(await call('DELETE', `/joint/${id}`, zelal!.token))).toBe('JOINT_NOT_YOURS');
      expect((await call('DELETE', `/joint/${id}`, hamo!.token)).statusCode).toBe(204);
      const [quiet, touched] = [await together(hamo!, zelal!), await together(hamo!, zelal!)];
      await pool.query(`UPDATE joint_boards SET updated_at = now() - interval '31 days' WHERE id = $1`, [quiet.id]);
      expect(await deleteQuietBoards(pool, storage)).toBeGreaterThanOrEqual(1);
      expect((await call('GET', `/joint/${quiet.id}`, hamo!.token)).statusCode).toBe(404);
      expect((await look(hamo!, touched.id)).status).toBe('open');
    });
  });

  describe('when something on it is wrong', () => {
    it('is reported as one person’s part, by somebody on the board alone', async () => {
      const { id, pages, people } = await together(hamo!, zelal!, narin!);
      await lay(hamo!, id, note(pages[0]!.id, 'Baş'));
      await lay(zelal!, id, note(pages[0]!.id, 'Xirab'));
      const part = people.find((p) => p.id === zelal!.id)!.part;
      const report = (who: Person) => call('POST', '/reports', who.token, { targetType: 'joint_part', targetId: part, category: 'harassment' });
      expect((await report(stranger!)).statusCode).toBe(404);
      const res = await report(narin!);
      expect(res.statusCode, res.body).toBeLessThan(300);
      const kept = await pool.query<{ subject: string; evidence: { text: string; author: { id: string } } }>(
        `SELECT subject_user_id AS subject, evidence FROM reports WHERE target_type = 'joint_part' AND target_id = $1`,
        [part],
      );
      expect(kept.rows[0]).toMatchObject({ subject: zelal!.id, evidence: { text: 'Xirab', author: { id: zelal!.id } } });
      // Taken down by the team, that part goes and the rest of the board stays.
      await inTransaction(pool, (client) => takeOutPart(client, part));
      const left = await look(hamo!, id);
      expect([left.people.map((p) => p.id), left.things.map((t) => 'by' in t && t.by)]).toEqual([[hamo!.id, narin!.id], [hamo!.id]]);
    });
  });

  describe('closing an account', () => {
    it('takes its part out of what it made with others, and is told what it was before', async () => {
      const leaving = await kit.person('leaving');
      await pool.query(`UPDATE users SET created_at = now() - interval '30 days' WHERE id = $1`, [leaving.id]);
      await befriend(pool, hamo!.id, leaving.id);
      const { id } = await posted(hamo!, leaving, narin!);
      const own = await together(leaving, hamo!);
      const gdpr = new GdprService(pool, { storage });
      expect(JSON.stringify((await gdpr.buildExport(leaving.id)).postsMadeTogether)).toContain('"kind":"line"');
      await gdpr.closeNow(leaving.id, 'no_birth_month');
      expect((await pool.query(`SELECT made_with FROM library_posts WHERE id = $1`, [id])).rows).toEqual([{ made_with: [narin!.id] }]);
      expect((await decorOf(id)).strokes).toHaveLength(2);
      expect((await pool.query(`SELECT 1 FROM joint_boards WHERE id = $1`, [own.id])).rowCount).toBe(0);
    });
  });

  it('starts on plain paper unless another is chosen, which only its starter changes', async () => {
    const { id, paper } = await together(hamo!, zelal!);
    expect(paper).toEqual(DEFAULT_PAPER);
    const other = { ...DEFAULT_PAPER, tone: 'sage' };
    expect(errorOf(await call('PUT', `/joint/${id}/paper`, zelal!.token, { paper: other }))).toBe('JOINT_NOT_YOURS');
    expect((await call('PUT', `/joint/${id}/paper`, hamo!.token, { paper: other })).json()).toMatchObject({ paper: { tone: 'sage' } });
  });
});
