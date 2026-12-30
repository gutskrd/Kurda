import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import type { SessionRow } from '../plugins/auth.js';
import { SESSION_CHANNEL, SessionCache } from './session-cache.js';

const ANA = '6f1c1a9e-8d7b-4e43-9a55-2f3c1d0b7e21';
const BEN = '0b6a1d2e-3c4f-4a5b-8c6d-7e8f9a0b1c2d';
const CEM = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const PHONE = '9f8e7d6c-5b4a-4321-8fed-cba987654321';
const LAPTOP = '8e7d6c5b-4a39-4210-9fed-cba987654320';

const account = (id: string, over: Partial<SessionRow> = {}): SessionRow => ({
  id,
  roles: ['user'],
  token_version: 0,
  deleted_at: null,
  banned_at: null,
  banned_until: null,
  email_verified_at: new Date('2026-01-01T00:00:00Z'),
  birth_month_known: true,
  birth_year: 1990,
  birth_month: 5,
  seen_country: null,
  seen_subdivision: null,
  guest: false,
  held: false,
  supervised: false,
  session_live: true,
  session_key: null,
  kind: 'person',
  ...over,
});

/** A listening connection that answers its pings unless told not to. */
class Listener extends EventEmitter {
  answers = true;
  ended = false;
  sent: string[] = [];
  async connect(): Promise<void> {}
  async query(sql: string, values: string[] = []): Promise<void> {
    this.sent.push(sql);
    if (sql.startsWith('SELECT pg_notify') && this.answers) queueMicrotask(() => this.emit('notification', { channel: values[0], payload: values[1] }));
  }
  async end(): Promise<void> {
    if (this.ended) return;
    this.ended = true;
    this.emit('end');
  }
  notice(payload: string): void {
    this.emit('notification', { channel: SESSION_CHANNEL, payload });
  }
}

/** A cache over a database that counts its reads and answers with `rows`, and the listeners it opened. */
function rig(rows: (userId: string) => SessionRow | null = (id) => account(id), { answers = true, ...over }: { maxEntries?: number; answers?: boolean } = {}) {
  const reads: string[] = [];
  let hold: Promise<void> | null = null;
  const db = {
    query: async ({ values: params }: { values: [string, string | null] }) => {
      reads.push(`${params[0]} ${params[1]}`);
      if (hold) await hold;
      const row = rows(params[0]);
      return { rows: row ? [row] : [] };
    },
  };
  const listeners: Listener[] = [];
  const cache = new SessionCache(db as never, () => {
    const l = new Listener();
    l.answers = answers;
    listeners.push(l);
    return l as unknown as pg.Client;
  }, { ttlMs: 15_000, now: () => Date.now(), ...over });
  return {
    cache,
    reads,
    listeners,
    /** Holds every read until the returned function is called. */
    holdReads: () => {
      let release!: () => void;
      hold = new Promise((r) => (release = r));
      return () => ((hold = null), release());
    },
  };
}

const settle = () => vi.advanceTimersByTimeAsync(0);

describe('the sign-in read’s cache', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('keeps a session’s read while the listener answers, until its time is up', async () => {
    const { cache, reads } = rig();
    await cache.start();
    await settle();
    expect(cache.serving).toBe(true);
    await cache.read(ANA, PHONE);
    await cache.read(ANA, PHONE);
    // another session of the same account is its own read
    await cache.read(ANA, LAPTOP);
    expect(reads).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(15_000);
    await cache.read(ANA, PHONE);
    expect(reads).toHaveLength(3);
    await cache.stop();
  });

  it('reads every time until the listener has answered', async () => {
    const { cache, reads } = rig(undefined, { answers: false });
    await cache.start();
    await settle();
    await cache.read(ANA, PHONE);
    await cache.read(ANA, PHONE);
    expect(reads).toHaveLength(2);
    expect(cache.serving).toBe(false);
    await cache.stop();
  });

  it('drops an account’s sessions on a notice naming it, and everything on any other notice', async () => {
    const { cache, reads, listeners } = rig();
    await cache.start();
    await settle();
    for (const [user, family] of [[ANA, PHONE], [ANA, LAPTOP], [BEN, PHONE]] as const) await cache.read(user, family);
    listeners[0]!.notice(ANA.toUpperCase());
    await cache.read(ANA, PHONE);
    await cache.read(ANA, LAPTOP);
    await cache.read(BEN, PHONE);
    expect(reads).toHaveLength(5);
    listeners[0]!.notice('*');
    await cache.read(BEN, PHONE);
    expect(reads).toHaveLength(6);
    await cache.stop();
  });

  it('does not keep a read that a notice overtook', async () => {
    const { cache, reads, listeners, holdReads } = rig();
    await cache.start();
    await settle();
    const release = holdReads();
    const reading = cache.read(ANA, PHONE);
    listeners[0]!.notice(BEN);
    release();
    await reading;
    await cache.read(ANA, PHONE);
    expect(reads).toHaveLength(2);
    await cache.stop();
  });

  it('keeps nothing the sign-in check refuses', async () => {
    const refused: Array<SessionRow | null> = [
      null,
      account(ANA, { session_live: false }),
      account(ANA, { deleted_at: new Date() }),
      account(ANA, { banned_at: new Date(), banned_until: null }),
    ];
    for (const row of refused) {
      const { cache, reads } = rig(() => row);
      await cache.start();
      await settle();
      expect(await cache.read(ANA, PHONE)).toEqual(row);
      await cache.read(ANA, PHONE);
      expect(reads, JSON.stringify(row)).toHaveLength(2);
      await cache.stop();
    }
  });

  it('hands each caller its own copy', async () => {
    const { cache } = rig();
    await cache.start();
    await settle();
    (await cache.read(ANA, PHONE))!.roles.push('admin');
    (await cache.read(ANA, PHONE))!.roles.push('admin');
    expect((await cache.read(ANA, PHONE))!.roles).toEqual(['user']);
    await cache.stop();
  });

  it('keeps a bounded number of sessions, letting the longest kept go first', async () => {
    const { cache, reads } = rig(undefined, { maxEntries: 2 });
    await cache.start();
    await settle();
    for (const user of [ANA, BEN, CEM]) await cache.read(user, PHONE);
    await cache.read(CEM, PHONE);
    await cache.read(BEN, PHONE);
    expect(reads).toHaveLength(3);
    await cache.read(ANA, PHONE);
    expect(reads).toHaveLength(4);
    await cache.stop();
  });

  it('forgets everything when its connection fails, and listens again on a new one', async () => {
    const { cache, reads, listeners } = rig();
    await cache.start();
    await settle();
    await cache.read(ANA, PHONE);
    listeners[0]!.emit('error', new Error('connection reset'));
    expect(cache.serving).toBe(false);
    await cache.read(ANA, PHONE);
    expect(reads).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(listeners).toHaveLength(2);
    expect(listeners[1]!.sent).toContain(`LISTEN ${SESSION_CHANNEL}`);
    expect(cache.serving).toBe(true);
    await cache.stop();
  });

  it('stops trusting a listener whose pings go unanswered, and replaces it', async () => {
    const { cache, reads, listeners } = rig();
    await cache.start();
    await settle();
    listeners[0]!.answers = false;
    await cache.read(ANA, PHONE);
    // in use, so it pings; unanswered, it is trusted only until the last thing heard is too old
    await vi.advanceTimersByTimeAsync(11_000);
    await cache.read(ANA, PHONE);
    expect(reads).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_000);
    await cache.read(ANA, PHONE);
    expect(reads).toHaveLength(2);
    // the ping it sent has waited too long: that connection is given up and a new one opened
    await vi.advanceTimersByTimeAsync(20_000);
    expect(listeners[0]!.ended).toBe(true);
    expect(listeners.length).toBeGreaterThan(1);
    await cache.stop();
  });

  it('settles once every notice sent before has been heard', async () => {
    const { cache, listeners } = rig();
    await cache.start();
    await settle();
    let settled = false;
    const done = cache.settled().then(() => (settled = true));
    expect(settled).toBe(false);
    await settle();
    await done;
    expect(listeners[0]!.sent.filter((q) => q.startsWith('SELECT pg_notify')).length).toBeGreaterThan(1);
    await cache.stop();
  });
});
