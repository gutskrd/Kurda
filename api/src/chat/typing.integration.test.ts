/**
 * Typing pings over the live connection, with real sockets: a friend's and a member's arrive, and every ping the
 * routes would refuse (past the budget the route shares, a signed-out session, a banned account, a stranger) arrives
 * nowhere. Also what one ping costs the database, against the route's.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import WebSocket from 'ws';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { befriend } from '../test/social.js';
import { addFriendsToGroup } from '../test/groups.js';
import { GroupService } from '../groups/service.js';
import { poolQuiet, queriesDuring } from '../test/query-count.js';
import { TYPING_RATE_LIMIT } from './typing.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

interface Frame {
  type: string;
  room?: string;
  event?: { type: string; from?: string; userId?: string; username?: string };
}

describe.skipIf(!DATABASE_URL)('typing over the live connection (integration)', { timeout: 60_000 }, () => {
  const config = loadConfig({ DATABASE_URL, ...(REDIS_URL ? { REDIS_URL } : {}), NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let wsUrl = '';
  const s = Date.now().toString(36);
  const sockets: WebSocket[] = [];
  let n = 0;
  const ip = (): string => `10.188.${Math.floor(++n / 250)}.${(n % 250) + 1}`;
  const people: Record<string, { id: string; token: string; refresh: string }> = {};
  let groupId = '';

  async function person(tag: string): Promise<void> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `typ_${tag}_${s}@it.kurda.app`,
        username: `typ_${tag}_${s}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: ip(),
    });
    await activate(app, pool, res);
    people[tag] = { id: res.json().user.id, token: res.json().tokens.accessToken, refresh: res.json().tokens.refreshToken };
  }

  // one address for everything signed in, so a counted call is not a new network's first sighting
  const call = (tag: string, method: 'GET' | 'POST', url: string, payload?: Record<string, unknown>) =>
    app.inject({ method, url, headers: { authorization: `Bearer ${people[tag]!.token}` }, ...(payload ? { payload } : {}), remoteAddress: '10.188.250.1' });

  /** A socket for this person, open and greeted, with every event it hears kept in `heard`. */
  async function connect(tag: string): Promise<{ ws: WebSocket; heard: Frame[] }> {
    const ticket = (await call(tag, 'POST', '/realtime/ticket')).json().ticket as string;
    const ws = new WebSocket(`${wsUrl}/realtime?ticket=${ticket}`);
    sockets.push(ws);
    const heard: Frame[] = [];
    await new Promise<void>((resolve, reject) => {
      ws.on('message', (raw) => {
        const frame = JSON.parse(raw.toString()) as Frame;
        heard.push(frame);
        if (frame.type === 'hello') resolve();
      });
      ws.on('error', reject);
    });
    return { ws, heard };
  }

  /** Waits until an event of `type` is heard, and returns it. */
  async function hear(heard: Frame[], test: (f: Frame) => boolean, ms = 5_000): Promise<Frame> {
    for (let waited = 0; waited < ms; waited += 20) {
      const found = heard.find(test);
      if (found) return found;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error('nothing heard');
  }

  const typingFrom = (id: string) => (f: Frame) => f.type === 'event' && f.event?.type === 'dm_typing' && f.event.from === id;
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

  beforeAll(async () => {
    app = buildApp(config);
    await app.listen({ port: 0, host: '127.0.0.1' });
    const addr = app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('no address');
    wsUrl = `ws://127.0.0.1:${addr.port}`;
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    for (const tag of ['ana', 'ben', 'cem', 'dil', 'eli', 'fer']) await person(tag);
    for (const tag of ['ana', 'dil', 'eli', 'fer']) await befriend(pool, people.ben!.id, people[tag]!.id);
    groupId = (await new GroupService(pool).create(people.ana!.id, { name: `Typing ${s}` })).id;
    await addFriendsToGroup(pool, groupId, people.ana!.id, people.ben!.id);
  });

  afterAll(async () => {
    for (const ws of sockets) ws.terminate();
    await pool.query(`DELETE FROM groups WHERE id = $1`, [groupId]).catch(() => undefined);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE email LIKE $1`, [`%_${s}@it.kurda.app`]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  it('carries a friend’s ping to the friend, in the statements the route takes', async () => {
    const ana = await connect('ana');
    const ben = await connect('ben');
    // the route once, to settle the day's first writes, then counted
    await call('fer', 'POST', `/chat/${people.ben!.id}/typing`);
    await poolQuiet(app.db);
    const route = await queriesDuring(app.db, () => call('fer', 'POST', `/chat/${people.ben!.id}/typing`));
    expect(route.result.statusCode).toBe(200);
    await poolQuiet(app.db);
    const socket = await queriesDuring(app.db, async () => {
      ana.ws.send(JSON.stringify({ type: 'typing', to: people.ben!.id }));
      return hear(ben.heard, typingFrom(people.ana!.id));
    });
    expect(socket.result.room).toBe(`user:${people.ben!.id}`);
    // the session read and the friendship read, as the route's own
    const shown = (x: { statements: readonly string[] }) => x.statements.filter((q) => !/FROM maintenance/.test(q));
    expect(shown(socket), shown(socket).join('\n')).toHaveLength(2);
    expect(shown(route), shown(route).join('\n')).toHaveLength(2);
  });

  it('carries a member’s ping to the group’s room, named', async () => {
    const ana = await connect('ana');
    const ben = await connect('ben');
    // reading the chat lets a member into its room
    expect((await call('ben', 'GET', `/groups/${groupId}/chat`)).statusCode).toBe(200);
    ben.ws.send(JSON.stringify({ type: 'join', room: `group:${groupId}` }));
    await hear(ben.heard, (f) => f.type === 'joined');
    ana.ws.send(JSON.stringify({ type: 'typing', group: groupId }));
    const ping = await hear(ben.heard, (f) => f.type === 'event' && f.event?.type === 'group_typing');
    expect(ping.event).toMatchObject({ userId: people.ana!.id, username: `typ_ana_${s}` });
  });

  it('drops a stranger’s ping, and anyone’s past the budget the route spends too', async () => {
    const cem = await connect('cem');
    const fer = await connect('fer');
    const ben = await connect('ben');
    // cem is nobody's friend
    cem.ws.send(JSON.stringify({ type: 'typing', to: people.ben!.id }));
    // fer spends the minute's pings on the route, at someone who hears nothing of them
    let last = 0;
    for (let i = 0; i <= TYPING_RATE_LIMIT.max; i++) last = (await call('fer', 'POST', `/chat/${people.cem!.id}/typing`)).statusCode;
    expect(last).toBe(429);
    fer.ws.send(JSON.stringify({ type: 'typing', to: people.ben!.id }));
    await pause(400);
    // a ping that is let through, so the others had their chance to arrive first
    const dil = await connect('dil');
    dil.ws.send(JSON.stringify({ type: 'typing', to: people.ben!.id }));
    await hear(ben.heard, typingFrom(people.dil!.id));
    expect(ben.heard.filter(typingFrom(people.cem!.id))).toEqual([]);
    expect(ben.heard.filter(typingFrom(people.fer!.id))).toEqual([]);
  });

  it('drops a ping from a session signed out, or an account banned, before the socket is closed', async () => {
    const dil = await connect('dil');
    const eli = await connect('eli');
    const ben = await connect('ben');
    expect((await app.inject({ method: 'POST', url: '/auth/logout', payload: { refreshToken: people.dil!.refresh }, remoteAddress: ip() })).statusCode).toBe(200);
    await pool.query(`UPDATE users SET banned_at = now() WHERE id = $1`, [people.eli!.id]);
    dil.ws.send(JSON.stringify({ type: 'typing', to: people.ben!.id }));
    eli.ws.send(JSON.stringify({ type: 'typing', to: people.ben!.id }));
    await pause(400);
    const ana = await connect('ana');
    ana.ws.send(JSON.stringify({ type: 'typing', to: people.ben!.id }));
    await hear(ben.heard, typingFrom(people.ana!.id));
    expect(ben.heard.filter(typingFrom(people.dil!.id))).toEqual([]);
    expect(ben.heard.filter(typingFrom(people.eli!.id))).toEqual([]);
  });
});
