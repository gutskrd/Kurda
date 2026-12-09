import type pg from 'pg';
import { MAX_HOSTED_GAMES, limitDetails } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { gameNotFound } from '../play/errors.js';
import type { TableNotifier } from './notifier.js';
import type { Presence } from './presence.js';

/**
 * The engine under every game people play together at a table (the story games and the multiplayer games): one row per
 * game, changed only under its lock, with deadline timers, the advance, long-polls and presence. Each game's service
 * keeps its own tables and rules and hands the engine what it needs as `TableHooks`.
 *
 * Invariants for several API instances sharing a ten-connection pool:
 * - Every change is one transaction that locks the game's row first (`FOR UPDATE`), reads the database clock after the
 *   lock, and only then checks the caller. Each bumps `version` with the version it was decided on (`bumpRow`).
 * - A lock not had within LOCK_WAIT_SECONDS is GAME_BUSY, a "try again in a second", so no request parks a connection.
 * - Deadlines are judged on the locked row. An advance takes it with SKIP LOCKED, so two replicas never both apply one,
 *   and one finding it held tries again shortly instead of queueing.
 * - A long-poll registers its waiter before its one plain read, holds no connection while it waits, and wakes only
 *   after COMMIT.
 */

/** A long-poll waits at most this long for a change. */
export const POLL_WAIT_MS = 20_000;
/**
 * A poll waiting on a deadline answers this long after it unless woken sooner: time for the instance whose timer fires
 * then to apply the deadline and wake the poll, so the answer carries the change.
 */
export const POLL_DEADLINE_MARGIN_MS = 1_000;
/** A finished game stops being waited on this long after it ended. */
export const FINISHED_POLL_MINUTES = 10;
/** Presence not refreshed for this long is forgotten from memory by the housekeeping; the seat's `last_seen_at` stays. */
export const PRESENCE_KEEP_MS = 6 * 60 * 60 * 1000;

/** How long a change waits for a game's lock before it is GAME_BUSY; the advance gives up sooner, as it retries itself. */
const LOCK_WAIT_SECONDS = 5;
const ADVANCE_LOCK_WAIT_SECONDS = 2;
/** An advance that found the game held tries again this soon; one that failed, this much later. */
const BUSY_RETRY_MS = 250;
const FAILED_RETRY_MS = 30_000;
/** A timer further out than this is re-armed when it fires, rather than trusted for long. */
const MAX_TIMER_MS = 60 * 60 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether `id` could name a game at all; anything else is not found without asking the database. */
export function isTableId(id: string): boolean {
  return UUID_RE.test(id);
}

/** A lock wait that ran out: "try again" with how soon, never a server error. */
export function gameBusy(): AppError {
  return new AppError('GAME_BUSY', 503, 'this game is busy; try again', { retryAfterSec: 1 });
}

function busyOr(err: unknown): unknown {
  return (err as { code?: string }).code === '55P03' ? gameBusy() : err;
}

/** Whether a poll answers at once without waiting: the game was called off, or finished long enough ago to stay as it is. */
export function pollEnded(status: string, finishedAt: Date | null, now: number): boolean {
  if (status === 'cancelled') return true;
  return status === 'finished' && finishedAt !== null && now - finishedAt.getTime() > FINISHED_POLL_MINUTES * 60_000;
}

/** How long a poll waits for a change: until just after the next deadline, and never longer than POLL_WAIT_MS. */
export function pollWaitMs(due: number | null, now: number): number {
  return Math.min(POLL_WAIT_MS, due === null ? POLL_WAIT_MS : due - now + POLL_DEADLINE_MARGIN_MS);
}

/**
 * Bump a locked game row's version with an update (`set`, its parameters from $3) and return the row as written. The
 * update carries the version it was decided on, so one that somehow lacked the lock changes nothing and fails. `idle`
 * leaves `updated_at`, which the idle and stale rules read, as it was.
 */
export async function bumpRow<R extends { id: string; version: number }>(
  client: pg.PoolClient,
  table: string,
  row: R,
  set: string,
  params: readonly unknown[] = [],
  opts: { idle?: boolean } = {},
): Promise<R> {
  const res = await client.query<R>(
    `UPDATE ${table} SET ${set}, version = version + 1${opts.idle ? '' : ', updated_at = now()'} WHERE id = $1 AND version = $2 RETURNING *`,
    [row.id, row.version, ...params],
  );
  const next = res.rows[0];
  if (!next) throw new Error(`${table} ${row.id} moved under its lock`);
  return next;
}

/**
 * A host's unfinished games (oldest first) number at most MAX_HOSTED_GAMES: one more closes the oldest lobby among them
 * through `close`, or is refused when none is still a lobby, since a game under way is never ended for a new one.
 */
export async function makeRoomToHost(hosted: ReadonlyArray<{ id: string; status: string }>, close: (lobbyId: string) => Promise<void>): Promise<void> {
  if (hosted.length < MAX_HOSTED_GAMES) return;
  const oldest = hosted.find((g) => g.status === 'lobby');
  if (!oldest) throw new AppError('TOO_MANY_GAMES', 409, 'finish one of your games first', limitDetails('hosted_games'));
  await close(oldest.id);
}

/** What every game transaction carries; a game's own adds its row and what its rules read. */
export interface TableTx {
  client: pg.PoolClient;
  /** the database clock, read after the lock was taken */
  now: Date;
  changed: boolean;
}

/** What a transaction on one game found: its value, the game held by another transaction (SKIP LOCKED), or no game. */
export type RunResult<V> = { value: V } | 'busy' | 'missing';

export interface TableLog {
  warn: (obj: unknown, msg: string) => void;
  info?: (obj: unknown, msg: string) => void;
}

/** What one kind of game tells the engine. */
export interface TableHooks<T extends TableTx> {
  /** how the log names these games */
  label: string;
  /** the seats table and its column naming the game, where presence is written */
  seats: { table: string; game: string };
  /** Lock the game's row (SKIP LOCKED when asked), read the database clock after the lock, and load what the rules read. */
  lock(client: pg.PoolClient, id: string, skipLocked: boolean): Promise<T | null>;
  /** Whether the game is there at all; asked, holding no connection, when SKIP LOCKED found nothing. */
  exists(id: string): Promise<boolean>;
  /** Apply whatever is due. */
  settle(t: T): Promise<void>;
  /** The last work before COMMIT. */
  beforeCommit?(t: T): Promise<void>;
  /** After COMMIT: say what changed (`committed`), with whatever else the game does then. */
  afterCommit(t: T): void;
  /** A member was heard from after being away (`heard`); `write` says their presence is due a database write. */
  back(id: string, userId: string, write: boolean): void;
  /** A deadline timer fired; without this hook the game advances. */
  timerFired?(id: string): void;
  /** The game's timer was dropped; `over` when nothing more will be due on it. */
  disarmed?(id: string, over: boolean): void;
}

export interface TableEngineDeps {
  /** long-poll waiters and the cross-instance wake-ups; none in a worker */
  notifier: TableNotifier | null;
  presence: Presence;
  log: TableLog;
  /** arm deadline timers (off for a one-off use outside the API process, where nothing would run them) */
  timers: boolean;
}

/** What a poll's one plain read found, for `longPoll`. */
export interface PollHead {
  version: number;
  status: string;
  finishedAt: Date | null;
  /** whether this caller waits for a change (a member); anyone else is answered at once */
  waits: boolean;
  /** when something next becomes due on the game, asked only when the poll would wait */
  due(): Promise<number | null>;
}

/** The engine for one kind of game: transactions, deadline timers, the advance, long-polls and presence. */
export class TableEngine<T extends TableTx> {
  readonly presence: Presence;
  private readonly notifier: TableNotifier | null;
  private readonly log: TableLog;
  private readonly useTimers: boolean;
  private readonly timers = new Map<string, { at: number; timer: NodeJS.Timeout }>();
  private readonly inflight = new Map<string, Promise<void>>();
  private readonly rerun = new Set<string>();
  private shuttingDown = false;

  constructor(
    private readonly pool: pg.Pool,
    deps: TableEngineDeps,
    private readonly hooks: TableHooks<T>,
  ) {
    this.notifier = deps.notifier;
    this.presence = deps.presence;
    this.log = deps.log;
    this.useTimers = deps.timers;
  }

  /** True once the server is shutting down. */
  get closing(): boolean {
    return this.shuttingDown;
  }

  // -------------------------------------------------------------------------
  // transactions

  /**
   * One transaction on one game: lock it (waiting up to LOCK_WAIT_SECONDS; with `skipLocked` an advance takes it only if
   * free), run `fn`, commit, then announce it (`afterCommit`). A deadlock or serialization failure is retried once.
   */
  async run<V>(id: string, fn: (t: T) => Promise<V>, opts: { skipLocked?: boolean } = {}): Promise<RunResult<V>> {
    const skipLocked = opts.skipLocked ?? false;
    for (let attempt = 0; ; attempt++) {
      const client = await this.pool.connect();
      let skipped = false;
      try {
        await client.query('BEGIN');
        await client.query(`SET LOCAL lock_timeout = '${skipLocked ? ADVANCE_LOCK_WAIT_SECONDS : LOCK_WAIT_SECONDS}s'`);
        const t = await this.hooks.lock(client, id, skipLocked);
        if (!t) {
          await client.query('ROLLBACK');
          if (!skipLocked) return 'missing';
          skipped = true;
        } else {
          const value = await fn(t);
          await this.hooks.beforeCommit?.(t);
          await client.query('COMMIT');
          this.hooks.afterCommit(t);
          return { value };
        }
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        const code = (err as { code?: string }).code;
        if (attempt === 0 && (code === '40P01' || code === '40001')) continue;
        throw busyOr(err);
      } finally {
        client.release();
      }
      // SKIP LOCKED found no row: held by someone else, or gone (asked with the connection back in the pool, never a
      // second one while holding the first)
      if (skipped) {
        if (await this.hooks.exists(id)) return 'busy';
        this.armAt(id, null);
        return 'missing';
      }
    }
  }

  /** `run` for a request: a game that is not there, or not to be had now, is the same "not found". */
  async withGame(id: string, fn: (t: T) => Promise<void>): Promise<void> {
    if (!isTableId(id)) throw gameNotFound();
    const res = await this.run(id, fn);
    if (res === 'missing' || res === 'busy') throw gameNotFound();
  }

  /**
   * A transaction with no game row to lock first, for making one. Locks it takes (closing the host's oldest lobby) wait
   * no longer than any game transaction's. The games `fn` changed, listed in `touched`, are announced after COMMIT.
   */
  async create<V>(fn: (client: pg.PoolClient, touched: T[]) => Promise<V>): Promise<V> {
    const client = await this.pool.connect();
    const touched: T[] = [];
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL lock_timeout = '${LOCK_WAIT_SECONDS}s'`);
      const value = await fn(client, touched);
      await client.query('COMMIT');
      for (const t of touched) this.hooks.afterCommit(t);
      return value;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw busyOr(err);
    } finally {
      client.release();
    }
  }

  /**
   * A committed change to a game, said on this instance: its polls wake (with `changed`), its next deadline is armed, and
   * a game that is over is forgotten by presence.
   */
  committed(id: string, change: { version: number; changed: boolean; due: number | null; over: boolean }): void {
    if (change.changed) this.notifier?.notify(id, change.version);
    this.armAt(id, change.due);
    if (change.over) this.presence.drop(id);
  }

  // -------------------------------------------------------------------------
  // deadline timers and the advance

  /**
   * Apply whatever is due on a game, once per game per instance at a time (a call during a run makes it run once more).
   * A game another transaction holds is skipped and tried again in BUSY_RETRY_MS instead of parking a connection.
   */
  advance(id: string): Promise<void> {
    const running = this.inflight.get(id);
    if (running) {
      this.rerun.add(id);
      return running;
    }
    const p = this.doAdvance(id).finally(() => {
      this.inflight.delete(id);
      if (this.rerun.delete(id)) void this.advance(id);
    });
    this.inflight.set(id, p);
    return p;
  }

  private async doAdvance(id: string): Promise<void> {
    if (this.shuttingDown) return;
    try {
      const res = await this.run(id, (t) => this.hooks.settle(t), { skipLocked: true });
      if (res === 'busy') this.armAt(id, Date.now() + BUSY_RETRY_MS);
    } catch (err) {
      this.log.warn({ err, gameId: id }, `${this.hooks.label} advance failed`);
      this.armAt(id, Date.now() + FAILED_RETRY_MS);
    }
  }

  /** This instance's one timer for a game, for the instant `at`; null (or timers off, or shutdown) drops it. */
  armAt(id: string, at: number | null): void {
    const existing = this.timers.get(id);
    if (at === null || this.shuttingDown || !this.useTimers) {
      if (existing) clearTimeout(existing.timer);
      this.timers.delete(id);
      this.hooks.disarmed?.(id, at === null);
      return;
    }
    if (existing?.at === at) return;
    if (existing) clearTimeout(existing.timer);
    const timer = setTimeout(
      () => {
        this.timers.delete(id);
        if (this.hooks.timerFired) this.hooks.timerFired(id);
        else void this.advance(id);
      },
      Math.min(Math.max(0, at - Date.now()), MAX_TIMER_MS),
    );
    timer.unref?.();
    this.timers.set(id, { at, timer });
  }

  /** The instant a game's timer is armed for on this instance, if it is. */
  armedAt(id: string): number | null {
    return this.timers.get(id)?.at ?? null;
  }

  /** Shutdown: no timers from now on, and every waiting poll is answered now. */
  close(): void {
    this.shuttingDown = true;
    for (const { timer } of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    this.notifier?.close();
  }

  // -------------------------------------------------------------------------
  // long-polls and presence

  /**
   * The long-poll: the answer now if the game moved past `since` (or there is no `since`), else once it does, after at
   * most POLL_WAIT_MS, or just after its next deadline; anything overdue is settled before answering. The waiter is
   * registered before the one plain read (`head`, which refuses a caller who may not see the game), so a change in
   * between still wakes it, and nothing is held while waiting. `onClose` hands over a stop for when the client goes
   * away, and null is returned then.
   */
  async longPoll<V>(
    id: string,
    userId: string,
    since: number | undefined,
    onClose: (stop: () => void) => void,
    head: () => Promise<PollHead>,
    view: () => Promise<V>,
  ): Promise<V | null> {
    if (!isTableId(id)) throw gameNotFound();
    const wait = this.notifier && since !== undefined ? this.notifier.register(id, userId, since) : null;
    let clientGone = false;
    try {
      const h = await head();
      if (wait && h.waits && h.version === since && !pollEnded(h.status, h.finishedAt, Date.now()) && !this.shuttingDown) {
        const due = await h.due();
        if (due !== null && due <= Date.now()) {
          await this.advance(id);
        } else {
          onClose(() => {
            clientGone = true;
            wait.cancel('closed');
          });
          wait.arm(pollWaitMs(due, Date.now()));
          await wait.done;
        }
      }
    } finally {
      wait?.cancel();
    }
    if (clientGone) return null;
    return view();
  }

  /**
   * A member was heard from. Their seat's `last_seen_at` is written at most every 15 s (Presence); one who was away, by
   * presence or by the game's own mark (`storedAway`), goes to the game's `back` instead, so every view shows them back.
   */
  heard(id: string, userId: string, dbSeenAt: Date | null, storedAway = false): void {
    const { write, wasAway } = this.presence.touch(id, userId, dbSeenAt);
    if (wasAway || storedAway) {
      this.hooks.back(id, userId, write);
      return;
    }
    if (write) this.writeSeen(id, userId);
  }

  /** Write a member's presence to their seat, without waiting for it. */
  writeSeen(id: string, userId: string): void {
    const { table, game } = this.hooks.seats;
    void this.pool
      .query(`UPDATE ${table} SET last_seen_at = now() WHERE ${game} = $1 AND user_id = $2`, [id, userId])
      .catch((err) => this.log.warn({ err, gameId: id }, `could not record a ${this.hooks.label} presence`));
  }

  /** The housekeeping's share: forget presence nobody has refreshed for PRESENCE_KEEP_MS. */
  prunePresence(): void {
    this.presence.prune(PRESENCE_KEEP_MS);
  }
}
