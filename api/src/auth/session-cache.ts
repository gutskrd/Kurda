import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { readSession, sessionRefusal, type SessionRow } from '../plugins/auth.js';

/**
 * The sign-in check's read (plugins/auth.ts `readSession`), kept for a few seconds per session, so a page's burst of
 * requests and a run of typing pings read the account once. Kept only while a connection of its own listens on
 * `session_changed`, where every change the read depends on names the account (migration
 * 1751000935000_session-change-notices) and its entries are dropped as the notice arrives. The listener proves itself
 * with a ping of its own every few seconds while in use; until one comes back, or once one goes unheard, nothing is
 * kept and every request reads. Only a live session the check lets through is kept; the time limit is a backstop.
 */

export const SESSION_CHANNEL = 'session_changed';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PING = 'ping:';

export interface SessionCacheOptions {
  /** how long a read is kept at most, whatever is heard */
  ttlMs: number;
  /** a ping this often while the cache is in use */
  pingMs?: number;
  /** nothing heard for this long, and nothing is kept or served until a ping comes back */
  staleMs?: number;
  /** sessions kept at most; the longest-kept account goes first */
  maxEntries?: number;
  now?: () => number;
  log?: { warn: (obj: object, msg: string) => void };
}

interface Entry {
  row: SessionRow;
  until: number;
}

const copyOf = (row: SessionRow): SessionRow => ({ ...row, roles: [...row.roles] });

export class SessionCache {
  private readonly users = new Map<string, Map<string, Entry>>();
  private entries = 0;
  /** bumped by every drop, so a read a notice overtook is not kept */
  private epoch = 0;
  private heardAt = Number.NEGATIVE_INFINITY;
  private client: pg.Client | null = null;
  private listening = false;
  private used = false;
  private pingSentAt: number | null = null;
  private pings = 0;
  private readonly pingTag = `${PING}${randomUUID()}:`;
  private readonly awaited = new Map<string, () => void>();
  private timer: NodeJS.Timeout | null = null;
  private retry: NodeJS.Timeout | null = null;
  private retryMs = 1_000;
  private stopped = true;
  private readonly ttlMs: number;
  private readonly pingMs: number;
  private readonly staleMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;

  constructor(
    private readonly db: Pick<pg.Pool, 'query'>,
    /** a fresh, unconnected client for the listener, each time it (re)connects */
    private readonly connection: () => pg.Client,
    private readonly options: SessionCacheOptions,
  ) {
    this.ttlMs = options.ttlMs;
    this.pingMs = options.pingMs ?? 5_000;
    this.staleMs = options.staleMs ?? 12_000;
    this.maxEntries = options.maxEntries ?? 20_000;
    // a clock that cannot be set back, which would stretch both limits
    this.now = options.now ?? (() => performance.now());
  }

  /** The account and session, as `readSession` answers. A caller gets its own copy. */
  readonly read = async (userId: string, familyId: string | null): Promise<SessionRow | null> => {
    this.used = true;
    const user = userId.toLowerCase();
    const family = familyId ?? '';
    if (this.trusted()) {
      const hit = this.users.get(user)?.get(family);
      if (hit && hit.until > this.now()) return copyOf(hit.row);
    } else {
      if (this.entries > 0) this.flush();
      this.ping();
    }
    const epoch = this.epoch;
    const row = await readSession(this.db, userId, familyId);
    if (row && epoch === this.epoch && this.trusted() && sessionRefusal(row) === null) this.keep(user, family, row);
    return row;
  };

  /** Starts listening; never throws, since every request reads while it is not. */
  async start(): Promise<void> {
    if (!this.stopped) return;
    this.stopped = false;
    this.timer = setInterval(() => this.tick(), this.pingMs);
    this.timer.unref();
    await this.open();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    if (this.retry) clearTimeout(this.retry);
    this.timer = this.retry = null;
    const client = this.client;
    this.drop();
    await client?.end().catch(() => undefined);
  }

  /** Resolves once every notice sent before it has been heard: a ping goes after them, in commit order. */
  async settled(timeoutMs = 5_000): Promise<void> {
    const tag = `${this.pingTag}s${++this.pings}`;
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => (this.awaited.delete(tag), reject(new Error('the session listener did not answer'))), timeoutMs);
      this.awaited.set(tag, () => (clearTimeout(timeout), resolve()));
      if (!this.client || !this.listening) return;
      this.client.query('SELECT pg_notify($1, $2)', [SESSION_CHANNEL, tag]).catch(() => undefined);
    });
  }

  /** Whether reads are being kept now. */
  get serving(): boolean {
    return this.trusted();
  }

  private trusted(): boolean {
    return this.listening && this.now() - this.heardAt < this.staleMs;
  }

  private keep(user: string, family: string, row: SessionRow): void {
    let byFamily = this.users.get(user);
    if (!byFamily) {
      if (this.entries >= this.maxEntries) {
        const [oldest, kept] = this.users.entries().next().value as [string, Map<string, Entry>];
        this.entries -= kept.size;
        this.users.delete(oldest);
      }
      this.users.set(user, (byFamily = new Map()));
    }
    if (!byFamily.has(family)) this.entries++;
    byFamily.set(family, { row: copyOf(row), until: this.now() + this.ttlMs });
  }

  private evict(user: string): void {
    this.epoch++;
    const kept = this.users.get(user);
    if (!kept) return;
    this.entries -= kept.size;
    this.users.delete(user);
  }

  private flush(): void {
    this.epoch++;
    this.users.clear();
    this.entries = 0;
  }

  private heard(payload: string): void {
    this.heardAt = this.now();
    if (payload.startsWith(PING)) {
      if (payload.startsWith(this.pingTag)) this.pingSentAt = null;
      const waiter = this.awaited.get(payload);
      this.awaited.delete(payload);
      waiter?.();
    } else if (UUID_RE.test(payload)) {
      this.evict(payload.toLowerCase());
    } else {
      this.flush();
    }
  }

  private ping(): void {
    const client = this.client;
    if (!client || !this.listening || this.pingSentAt !== null) return;
    this.pingSentAt = this.now();
    client.query('SELECT pg_notify($1, $2)', [SESSION_CHANNEL, `${this.pingTag}${++this.pings}`]).catch((err: Error) => this.lost(client, err));
  }

  private tick(): void {
    if (!this.listening) return;
    // a ping unanswered this long means the connection is gone without saying so
    if (this.pingSentAt !== null && this.now() - this.pingSentAt >= this.staleMs) {
      this.lost(this.client, new Error('the session listener stopped answering'));
      return;
    }
    if (this.used) {
      this.used = false;
      this.ping();
    }
  }

  private async open(): Promise<void> {
    if (this.stopped || this.client) return;
    const client = this.connection();
    this.client = client;
    client.on('notification', (msg) => {
      if (client === this.client && msg.channel === SESSION_CHANNEL) this.heard(msg.payload ?? '');
    });
    client.on('error', (err) => this.lost(client, err));
    client.on('end', () => this.lost(client, new Error('the session listener closed')));
    try {
      await client.connect();
      await client.query(`LISTEN ${SESSION_CHANNEL}`);
      if (client !== this.client) return;
      // a read begun before this could have missed a change no one was listening for
      this.epoch++;
      this.listening = true;
      this.retryMs = 1_000;
      this.ping();
    } catch (err) {
      this.lost(client, err as Error);
    }
  }

  /** Forgets everything and the connection, and tries again later. */
  private lost(client: pg.Client | null, err: Error): void {
    if (!client || client !== this.client) return;
    this.options.log?.warn({ err }, 'session listener lost; signed-in requests read the database until it is back');
    this.drop();
    client.end().catch(() => undefined);
    if (this.stopped || this.retry) return;
    this.retry = setTimeout(() => {
      this.retry = null;
      void this.open();
    }, this.retryMs);
    this.retry.unref();
    this.retryMs = Math.min(this.retryMs * 2, 30_000);
  }

  private drop(): void {
    this.client = null;
    this.listening = false;
    this.pingSentAt = null;
    this.heardAt = Number.NEGATIVE_INFINITY;
    this.flush();
  }
}
