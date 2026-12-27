/** Direct messages against real Postgres. */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { ChatService } from './service.js';
import { FriendService } from '../friends/service.js';
import { canonicalPair } from '../friends/pair.js';

const DATABASE_URL = process.env.DATABASE_URL;

class FakeNotifier {
  events: Array<{ uid: string; ev: Record<string, unknown> }> = [];
  async notifyUser(uid: string, ev: Record<string, unknown>): Promise<void> {
    this.events.push({ uid, ev });
  }
  to(uid: string, type: string): boolean {
    return this.events.some((e) => e.uid === uid && e.ev.type === type);
  }
}

describe.skipIf(!DATABASE_URL)('direct messages (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let chat: ChatService;
  let friends: FriendService;
  const notifier = new FakeNotifier();
  const suffix = Date.now().toString(36);
  const id: Record<string, string> = {};

  const register = async (tag: string, ip: string): Promise<string> => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `dm_${tag}_${suffix}@it.kurda.app`,
        username: `dm_${tag}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: ip,
    });
    return res.json().user.id as string;
  };
  const makeFriends = async (a: string, b: string): Promise<void> => {
    await friends.follow(a, b);
    await friends.follow(b, a);
  };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    friends = new FriendService(pool);
    chat = new ChatService(pool, friends, notifier);
    id.a = await register('a', '10.83.1.1');
    id.b = await register('b', '10.83.2.1');
    id.c = await register('c', '10.83.3.1');
    id.d = await register('d', '10.83.4.1');
    await makeFriends(id.a!, id.b!);
    await makeFriends(id.a!, id.d!);
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
    await pool.end();
    await app.close();
  });

  it('sends a message between friends, persists it, and pushes to the recipient', async () => {
    const msg = await chat.send(id.a!, id.b!, '  Silav, çawa yî?  ');
    expect(msg.body).toBe('Silav, çawa yî?'); // trimmed
    expect(notifier.to(id.b!, 'dm')).toBe(true);

    const { messages: hist } = await chat.history(id.b!, id.a!);
    expect(hist.map((m) => m.body)).toContain('Silav, çawa yî?');
    expect(hist[hist.length - 1]!.senderId).toBe(id.a);
  });

  it('tells a friend somebody is typing, and nobody else', async () => {
    notifier.events = [];
    await chat.typing(id.a!, id.b!);
    expect(notifier.to(id.b!, 'dm_typing')).toBe(true);
    // C is nobody's friend here: their typing reaches no one
    await chat.typing(id.c!, id.b!);
    expect(notifier.events.filter((e) => e.ev.type === 'dm_typing' && e.ev.from === id.c)).toEqual([]);
  });

  it('rejects messaging a non-friend and over-long messages', async () => {
    await expect(chat.send(id.a!, id.c!, 'hi')).rejects.toThrow(/only message friends/i);
    await expect(chat.send(id.a!, id.b!, 'x'.repeat(2001))).rejects.toThrow(/2000/);
  });

  it('read receipt marks messages read and notifies the sender', async () => {
    const n = await chat.markRead(id.b!, id.a!);
    expect(n).toBeGreaterThanOrEqual(1);
    expect(notifier.to(id.a!, 'dm_read')).toBe(true);
  });

  it('a blocked recipient silently drops the message (sender sees it sent)', async () => {
    await friends.block(id.d!, id.a!); // D blocks A
    notifier.events = [];
    const msg = await chat.send(id.a!, id.d!, 'are you there?');
    expect(msg.body).toBe('are you there?'); // sender sees it as sent
    expect(notifier.to(id.d!, 'dm')).toBe(false); // but nothing was pushed
    expect((await chat.history(id.a!, id.d!)).messages).toHaveLength(0); // and nothing stored
  });

  it('tells the badges of a message written to a friend, and of none that was dropped', async () => {
    const letters: Array<[string, string]> = [];
    const counted = new ChatService(pool, friends, notifier, undefined, {
      onLetterSent: async (from, to) => void letters.push([from, to]),
    });
    await counted.send(id.a!, id.b!, 'Rojbaş');
    await counted.send(id.a!, id.d!, 'are you there?'); // D blocked A: dropped, so not a letter
    await expect(counted.send(id.a!, id.c!, 'hi')).rejects.toThrow(/only message friends/i);
    expect(letters).toEqual([[id.a, id.b]]);
  });

  it('lists conversations with last message + unread counts, and the name each person chose', async () => {
    await pool.query(`UPDATE users SET display_name = 'Bêrîvan' WHERE id = $1`, [id.b]);
    await chat.send(id.b!, id.a!, 'baş im, spas!'); // B → A, unread for A
    const convosForA = await chat.conversations(id.a!);
    const withB = convosForA.find((c) => c.userId === id.b);
    expect(withB).toBeTruthy();
    expect(withB!.displayName).toBe('Bêrîvan');
    expect(withB!.lastMessage).toBe('baş im, spas!');
    expect(withB!.unread).toBeGreaterThanOrEqual(1);
    expect(withB!.lastFromMe).toBe(false);
    // the Hevalo+ seal comes with the name while the membership runs
    expect(withB).not.toHaveProperty('member');
    await pool.query(`UPDATE users SET premium_until = now() + interval '1 day' WHERE id = $1`, [id.b]);
    expect((await chat.conversations(id.a!)).find((c) => c.userId === id.b)!.member).toBe(true);
    await pool.query(`UPDATE users SET premium_until = NULL WHERE id = $1`, [id.b]);
  });

  it('counts for the badges what the conversation list counts, from either side of a pair', async () => {
    // one partner sorting before A and one after, so A is user_hi in one pair and user_lo in the other; a third whose
    // account is deleted, and D, who blocked A
    const named = async (tag: string, first: string): Promise<string> => {
      const userId = first + randomUUID().slice(8);
      await pool.query(`INSERT INTO users (id, email, username) VALUES ($1, $2, $3)`, [userId, `dm_${tag}_${suffix}@it.kurda.app`, `dm_${tag}_${suffix}`.slice(0, 30)]);
      return userId;
    };
    const low = await named('low', '00000000');
    const high = await named('high', 'ffffffff');
    const gone = await named('gone', '77777777');
    const write = async (from: string, to: string, n: number, read = false): Promise<void> => {
      const { lo, hi } = canonicalPair(from, to);
      await pool.query(
        `INSERT INTO dm_messages (user_lo, user_hi, sender_id, body, read_at) SELECT $1, $2, $3, 'silav ' || i, $5 FROM generate_series(1, $4::int) i`,
        [lo, hi, from, n, read ? new Date() : null],
      );
    };
    await write(low, id.a!, 3);
    await write(low, id.a!, 2, true);
    await write(high, id.a!, 4);
    await write(id.a!, high, 5); // A's own, unread by them
    await write(gone, id.a!, 1);
    await pool.query(`UPDATE users SET deleted_at = now() WHERE id = $1`, [gone]);
    await write(id.d!, id.a!, 2);

    const counts = await chat.unread(id.a!);
    const listed = (await chat.conversations(id.a!)).filter((c) => c.unread > 0).map((c) => ({ userId: c.userId, unread: c.unread }));
    const byPerson = (list: Array<{ userId: string; unread: number }>) => [...list].sort((x, y) => x.userId.localeCompare(y.userId));
    expect(byPerson(counts)).toEqual(byPerson(listed));
    expect(counts).toEqual(expect.arrayContaining([{ userId: low, unread: 3 }, { userId: high, unread: 4 }]));
    expect(counts.map((c) => c.userId)).not.toContain(gone);
    expect(counts.map((c) => c.userId)).not.toContain(id.d);
    expect((await chat.unread(high)).find((c) => c.userId === id.a)?.unread).toBe(5);
  });
});
