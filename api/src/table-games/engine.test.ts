import { afterEach, describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import { MAX_HOSTED_GAMES, PRESENCE_TIMEOUT_SECONDS } from '@kurda/shared';
import {
  FINISHED_POLL_MINUTES,
  POLL_WAIT_MS,
  PRESENCE_KEEP_MS,
  TableEngine,
  bumpRow,
  gameBusy,
  isTableId,
  makeRoomToHost,
  pollEnded,
  pollWaitMs,
  type PollHead,
  type TableHooks,
  type TableTx,
} from './engine.js';
import { TableNotifier } from './notifier.js';
import { Presence } from './presence.js';
import { controlHolder } from './seats.js';

const ID = '0b5c3c1e-8f0a-4d7e-9a51-3f2b6c7d8e90';

interface Tx extends TableTx {
  id: string;
}

type Answer = { rows: unknown[]; rowCount?: number } | undefined;

/** A pool with one client that records every statement; `script` answers a statement or throws for it. */
function fakePool(script: (sql: string, params: unknown[] | undefined) => Answer = () => undefined) {
  const statements: string[] = [];
  const counts = { connects: 0, releases: 0 };
  const client = {
    query: async (sql: string, params?: unknown[]) => {
      statements.push(sql);
      return script(sql, params) ?? { rows: [], rowCount: 0 };
    },
    release: () => {
      counts.releases++;
    },
  };
  const pool = {
    connect: async () => {
      counts.connects++;
      return client;
    },
    query: (sql: string, params?: unknown[]) => client.query(sql, params),
  };
  return { pool: pool as unknown as pg.Pool, client: client as unknown as pg.PoolClient, statements, counts };
}

function dbError(code: string): Error {
  return Object.assign(new Error(`database error ${code}`), { code });
}

function hooksFor(over: Partial<TableHooks<Tx>> = {}): TableHooks<Tx> {
  return {
    label: 'test game',
    seats: { table: 'test_seats', game: 'game_id' },
    lock: vi.fn(async (client: pg.PoolClient, id: string) => ({ client, now: new Date(), changed: false, id })),
    exists: vi.fn(async () => true),
    settle: vi.fn(async () => undefined),
    afterCommit: vi.fn(),
    back: vi.fn(),
    ...over,
  };
}

function engineWith(
  opts: {
    script?: (sql: string, params: unknown[] | undefined) => Answer;
    hooks?: Partial<TableHooks<Tx>>;
    timers?: boolean;
    notifier?: TableNotifier | null;
    presence?: Presence;
  } = {},
) {
  const db = fakePool(opts.script);
  const hooks = hooksFor(opts.hooks);
  const log = { warn: vi.fn() };
  const presence = opts.presence ?? new Presence();
  const engine = new TableEngine<Tx>(db.pool, { notifier: opts.notifier ?? null, presence, log, timers: opts.timers ?? true }, hooks);
  return { engine, db, hooks, log, presence };
}

function pollHead(over: Partial<PollHead> = {}) {
  return vi.fn(async (): Promise<PollHead> => ({ version: 5, status: 'active', finishedAt: null, waits: true, due: async () => null, ...over }));
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

afterEach(() => {
  vi.useRealTimers();
});

describe('table helpers', () => {
  it('takes only a well-formed id as a possible game', () => {
    expect(isTableId(ID)).toBe(true);
    expect(isTableId(ID.toUpperCase())).toBe(true);
    expect(isTableId('not-a-game')).toBe(false);
    expect(isTableId(`${ID}0`)).toBe(false);
  });

  it('says a busy game is worth another try in a second', () => {
    expect(gameBusy()).toMatchObject({ code: 'GAME_BUSY', statusCode: 503, details: { retryAfterSec: 1 } });
  });

  it('answers polls at once for a called-off game and one finished long ago', () => {
    const now = Date.now();
    const ago = (min: number) => new Date(now - min * 60_000);
    expect(pollEnded('cancelled', null, now)).toBe(true);
    expect(pollEnded('finished', ago(FINISHED_POLL_MINUTES + 1), now)).toBe(true);
    expect(pollEnded('finished', ago(FINISHED_POLL_MINUTES - 1), now)).toBe(false);
    expect(pollEnded('finished', null, now)).toBe(false);
    expect(pollEnded('active', ago(60), now)).toBe(false);
  });

  it('waits until just after the next deadline, never longer than the poll limit', () => {
    const now = 1_000_000;
    expect(pollWaitMs(null, now)).toBe(POLL_WAIT_MS);
    expect(pollWaitMs(now + 5_000, now)).toBe(6_000);
    expect(pollWaitMs(now + 60_000, now)).toBe(POLL_WAIT_MS);
  });

  it('bumps the version with the one it was decided on, and fails when the row moved', async () => {
    const written = { id: ID, version: 4, status: 'active' };
    const params: unknown[] = [];
    const db = fakePool((_sql, p) => (params.push(p), { rows: [written] }));
    const row = await bumpRow(db.client, 'games', { id: ID, version: 3 }, `status = $3`, ['active']);
    expect(row).toBe(written);
    expect(db.statements[0]).toBe(`UPDATE games SET status = $3, version = version + 1, updated_at = now() WHERE id = $1 AND version = $2 RETURNING *`);
    expect(params[0]).toEqual([ID, 3, 'active']);
    await bumpRow(db.client, 'games', { id: ID, version: 3 }, `status = $3`, ['active'], { idle: true });
    expect(db.statements[1]).toBe(`UPDATE games SET status = $3, version = version + 1 WHERE id = $1 AND version = $2 RETURNING *`);

    const moved = fakePool(() => ({ rows: [] }));
    await expect(bumpRow(moved.client, 'games', { id: ID, version: 3 }, `status = $3`, ['active'])).rejects.toThrow('moved under its lock');
  });

  it('makes room for a new game by closing the host’s oldest lobby, and refuses when every game is under way', async () => {
    const close = vi.fn(async () => undefined);
    const games = (statuses: string[]) => statuses.map((status, i) => ({ id: `g${i}`, status }));
    await makeRoomToHost(games(Array(MAX_HOSTED_GAMES - 1).fill('lobby')), close);
    expect(close).not.toHaveBeenCalled();

    await makeRoomToHost(games(['active', ...Array(MAX_HOSTED_GAMES - 1).fill('lobby')]), close);
    expect(close).toHaveBeenCalledWith('g1');

    await expect(makeRoomToHost(games(Array(MAX_HOSTED_GAMES).fill('active')), close)).rejects.toMatchObject({
      code: 'TOO_MANY_GAMES',
      statusCode: 409,
    });
  });
});

describe('controlHolder', () => {
  const seats = [
    { userId: 'host', seat: 1, joinedAt: 100 },
    { userId: 'late', seat: 2, joinedAt: 300 },
    { userId: 'early', seat: 4, joinedAt: 200 },
    { userId: 'tied', seat: 3, joinedAt: 200 },
  ];

  it('gives the controls to the host while present', () => {
    expect(controlHolder('host', seats, () => true)).toBe('host');
  });

  it('hands them to the earliest-joined present person while the host is away, by seat on a tie', () => {
    expect(controlHolder('host', seats, (s) => s.userId !== 'host')).toBe('tied');
    expect(controlHolder('host', seats, (s) => s.userId === 'late' || s.userId === 'early')).toBe('early');
    expect(controlHolder(null, seats, (s) => s.userId === 'late')).toBe('late');
  });

  it('gives them to nobody when nobody is present', () => {
    expect(controlHolder('host', seats, () => false)).toBeNull();
  });
});

describe('TableEngine transactions', () => {
  it('locks first, commits, then announces the change', async () => {
    const order: string[] = [];
    const { engine, db, hooks } = engineWith({
      hooks: {
        beforeCommit: async () => void order.push('beforeCommit'),
        afterCommit: vi.fn(() => void order.push('afterCommit')),
      },
    });
    const res = await engine.run(ID, async (t) => {
      order.push('fn');
      return t.id;
    });
    expect(res).toEqual({ value: ID });
    expect(db.statements).toEqual(['BEGIN', `SET LOCAL lock_timeout = '5s'`, 'COMMIT']);
    expect(order).toEqual(['fn', 'beforeCommit', 'afterCommit']);
    expect(hooks.lock).toHaveBeenCalledWith(expect.anything(), ID, false);
    expect(db.counts).toEqual({ connects: 1, releases: 1 });
  });

  it('reports a missing game without announcing anything', async () => {
    const { engine, db, hooks } = engineWith({ hooks: { lock: vi.fn(async () => null) } });
    expect(await engine.run(ID, async () => 'x')).toBe('missing');
    expect(db.statements.at(-1)).toBe('ROLLBACK');
    expect(hooks.afterCommit).not.toHaveBeenCalled();
    expect(hooks.exists).not.toHaveBeenCalled();
  });

  it('tells a held game from a gone one when SKIP LOCKED finds nothing, asking with the connection given back', async () => {
    const lock = vi.fn(async () => null);
    const held = engineWith({ hooks: { lock, exists: vi.fn(async () => true) } });
    expect(await held.engine.run(ID, async () => 'x', { skipLocked: true })).toBe('busy');
    expect(held.db.statements[1]).toBe(`SET LOCAL lock_timeout = '2s'`);
    expect(lock).toHaveBeenCalledWith(expect.anything(), ID, true);
    expect(held.db.counts).toEqual({ connects: 1, releases: 1 });

    const disarmed = vi.fn();
    const gone = engineWith({ hooks: { lock, exists: vi.fn(async () => false), disarmed } });
    gone.engine.armAt(ID, Date.now() + 60_000);
    expect(await gone.engine.run(ID, async () => 'x', { skipLocked: true })).toBe('missing');
    expect(gone.engine.armedAt(ID)).toBeNull();
    expect(disarmed).toHaveBeenCalledWith(ID, true);
  });

  it('retries a deadlock once, then gives up', async () => {
    let failures = 1;
    const flaky = engineWith();
    const res = await flaky.engine.run(ID, async () => {
      if (failures-- > 0) throw dbError('40P01');
      return 'done';
    });
    expect(res).toEqual({ value: 'done' });
    expect(flaky.db.counts).toEqual({ connects: 2, releases: 2 });

    const stuck = engineWith();
    await expect(
      stuck.engine.run(ID, async () => {
        throw dbError('40001');
      }),
    ).rejects.toMatchObject({ code: '40001' });
    expect(stuck.db.counts).toEqual({ connects: 2, releases: 2 });
    expect(stuck.hooks.afterCommit).not.toHaveBeenCalled();
  });

  it('turns a lock wait that ran out into GAME_BUSY and passes other errors through', async () => {
    const busy = engineWith({ hooks: { lock: vi.fn(async () => Promise.reject(dbError('55P03'))) } });
    await expect(busy.engine.run(ID, async () => 'x')).rejects.toMatchObject({ code: 'GAME_BUSY', statusCode: 503 });
    expect(busy.db.statements.at(-1)).toBe('ROLLBACK');
    expect(busy.db.counts.releases).toBe(1);

    const broken = engineWith();
    await expect(
      broken.engine.run(ID, async () => {
        throw new Error('rules broke');
      }),
    ).rejects.toThrow('rules broke');
  });

  it('answers a request for a malformed, missing or held game with not found', async () => {
    const { engine, db } = engineWith({ hooks: { lock: vi.fn(async () => null) } });
    await expect(engine.withGame('nope', async () => undefined)).rejects.toMatchObject({ code: 'GAME_NOT_FOUND', statusCode: 404 });
    expect(db.counts.connects).toBe(0);
    await expect(engine.withGame(ID, async () => undefined)).rejects.toMatchObject({ code: 'GAME_NOT_FOUND' });
  });

  it('makes a game in one transaction that waits for locks no longer than any other, announcing what it touched', async () => {
    const { engine, db, hooks } = engineWith();
    const t: Tx = { client: db.client, now: new Date(), changed: true, id: ID };
    const made = await engine.create(async (_client, touched) => {
      touched.push(t);
      return 'new-game';
    });
    expect(made).toBe('new-game');
    expect(db.statements).toEqual(['BEGIN', `SET LOCAL lock_timeout = '5s'`, 'COMMIT']);
    expect(hooks.afterCommit).toHaveBeenCalledWith(t);

    const busy = engineWith();
    await expect(
      busy.engine.create(async () => {
        throw dbError('55P03');
      }),
    ).rejects.toMatchObject({ code: 'GAME_BUSY' });
    expect(busy.db.statements.at(-1)).toBe('ROLLBACK');
    expect(busy.db.counts.releases).toBe(1);
  });

  it('wakes polls only for a change, arms the next deadline and forgets presence when the game is over', () => {
    const notifier = new TableNotifier(null, { warn: vi.fn() }, { roomPrefix: 'test:' });
    const notify = vi.spyOn(notifier, 'notify');
    const { engine, presence } = engineWith({ notifier });
    const drop = vi.spyOn(presence, 'drop');
    const due = Date.now() + 60_000;
    engine.committed(ID, { version: 3, changed: false, due, over: false });
    expect(notify).not.toHaveBeenCalled();
    expect(engine.armedAt(ID)).toBe(due);
    engine.committed(ID, { version: 4, changed: true, due: null, over: true });
    expect(notify).toHaveBeenCalledWith(ID, 4);
    expect(engine.armedAt(ID)).toBeNull();
    expect(drop).toHaveBeenCalledWith(ID);
    engine.close();
  });
});

describe('TableEngine timers and the advance', () => {
  it('runs an advance asked for during one once more, however often it was asked', async () => {
    let calls = 0;
    let open!: () => void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    const { engine } = engineWith({
      hooks: {
        settle: async () => {
          calls++;
          if (calls === 1) await gate;
        },
      },
    });
    const first = engine.advance(ID);
    expect(engine.advance(ID)).toBe(first);
    expect(engine.advance(ID)).toBe(first);
    open();
    await first;
    await vi.waitFor(() => expect(calls).toBe(2));
    await flush();
    expect(calls).toBe(2);
  });

  it('tries a held game again shortly and a failed advance much later', async () => {
    vi.useFakeTimers();
    const lock = vi.fn(async () => null);
    const held = engineWith({ hooks: { lock } });
    await held.engine.advance(ID);
    expect(held.engine.armedAt(ID)).toBe(Date.now() + 250);
    await vi.advanceTimersByTimeAsync(250);
    expect(lock).toHaveBeenCalledTimes(2);
    held.engine.close();

    const failing = engineWith({ hooks: { settle: async () => Promise.reject(new Error('rules broke')) } });
    await failing.engine.advance(ID);
    expect(failing.log.warn).toHaveBeenCalledWith(expect.objectContaining({ gameId: ID }), 'test game advance failed');
    expect(failing.engine.armedAt(ID)).toBe(Date.now() + 30_000);
    failing.engine.close();
  });

  it('keeps one timer per game, hands its firing to the game, and trusts no timer for more than an hour', async () => {
    vi.useFakeTimers();
    const timerFired = vi.fn();
    const { engine, hooks } = engineWith({ hooks: { timerFired } });
    const at = Date.now() + 3 * 60 * 60 * 1000;
    engine.armAt(ID, at);
    engine.armAt(ID, at);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000 - 1);
    expect(timerFired).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(timerFired).toHaveBeenCalledWith(ID);
    expect(engine.armedAt(ID)).toBeNull();
    expect(hooks.lock).not.toHaveBeenCalled();
  });

  it('advances the game when its timer fires and the game has no say', async () => {
    vi.useFakeTimers();
    const { engine, hooks } = engineWith();
    engine.armAt(ID, Date.now() + 1_000);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(hooks.settle).toHaveBeenCalledTimes(1);
  });

  it('arms nothing with timers off, and nothing more once closed', async () => {
    const disarmed = vi.fn();
    const off = engineWith({ timers: false, hooks: { disarmed } });
    off.engine.armAt(ID, Date.now() + 1_000);
    expect(off.engine.armedAt(ID)).toBeNull();
    expect(disarmed).toHaveBeenCalledWith(ID, false);

    const { engine, hooks } = engineWith();
    engine.armAt(ID, Date.now() + 1_000);
    engine.close();
    expect(engine.closing).toBe(true);
    expect(engine.armedAt(ID)).toBeNull();
    engine.armAt(ID, Date.now() + 1_000);
    expect(engine.armedAt(ID)).toBeNull();
    await engine.advance(ID);
    expect(hooks.lock).not.toHaveBeenCalled();
  });
});

describe('TableEngine long-polls', () => {
  const notifierFor = () => new TableNotifier(null, { warn: vi.fn() }, { roomPrefix: 'test:', coalesceMs: 0 });

  it('refuses a malformed id before reading anything', async () => {
    const { engine } = engineWith({ notifier: notifierFor() });
    const head = pollHead();
    await expect(engine.longPoll('nope', 'u', 5, () => undefined, head, async () => 'view')).rejects.toMatchObject({ code: 'GAME_NOT_FOUND' });
    expect(head).not.toHaveBeenCalled();
  });

  it('answers at once with no version, a newer one, a caller who does not wait, or a game that ended', async () => {
    const { engine } = engineWith({ notifier: notifierFor() });
    const view = async () => 'view';
    expect(await engine.longPoll(ID, 'u', undefined, () => undefined, pollHead(), view)).toBe('view');
    expect(await engine.longPoll(ID, 'u', 4, () => undefined, pollHead(), view)).toBe('view');
    expect(await engine.longPoll(ID, 'u', 5, () => undefined, pollHead({ waits: false }), view)).toBe('view');
    expect(await engine.longPoll(ID, 'u', 5, () => undefined, pollHead({ status: 'cancelled' }), view)).toBe('view');
  });

  it('waits for the next version and wakes when it is committed', async () => {
    const { engine } = engineWith({ notifier: notifierFor() });
    const view = vi.fn(async () => 'view');
    const poll = engine.longPoll(ID, 'u', 5, () => undefined, pollHead(), view);
    await flush();
    expect(view).not.toHaveBeenCalled();
    engine.committed(ID, { version: 6, changed: true, due: null, over: false });
    expect(await poll).toBe('view');
  });

  it('waits until just after the next deadline when nothing changes', async () => {
    vi.useFakeTimers();
    const { engine } = engineWith({ notifier: notifierFor(), timers: false });
    const view = vi.fn(async () => 'view');
    const due = Date.now() + 2_000;
    const poll = engine.longPoll(ID, 'u', 5, () => undefined, pollHead({ due: async () => due }), view);
    await vi.advanceTimersByTimeAsync(2_999);
    expect(view).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(await poll).toBe('view');
  });

  it('settles an overdue game before answering instead of waiting', async () => {
    const { engine, hooks } = engineWith({ notifier: notifierFor() });
    const poll = engine.longPoll(ID, 'u', 5, () => undefined, pollHead({ due: async () => Date.now() - 1 }), async () => 'view');
    expect(await poll).toBe('view');
    expect(hooks.lock).toHaveBeenCalledWith(expect.anything(), ID, true);
    expect(hooks.settle).toHaveBeenCalledTimes(1);
  });

  it('answers nothing to a client that went away', async () => {
    const { engine } = engineWith({ notifier: notifierFor() });
    const view = vi.fn(async () => 'view');
    let stop: (() => void) | undefined;
    const poll = engine.longPoll(ID, 'u', 5, (s) => (stop = s), pollHead(), view);
    await vi.waitFor(() => expect(stop).toBeDefined());
    stop!();
    expect(await poll).toBeNull();
    expect(view).not.toHaveBeenCalled();
  });
});

describe('TableEngine presence', () => {
  const TIMEOUT = PRESENCE_TIMEOUT_SECONDS * 1000;

  function clock(start = 10_000_000) {
    let t = start;
    return { now: () => t, advance: (ms: number) => (t += ms) };
  }

  it('writes a present member’s seat at most every 15 s', async () => {
    const c = clock();
    const { engine, db, hooks } = engineWith({ presence: new Presence({ now: c.now, startGraceMs: 0 }) });
    engine.heard(ID, 'u', new Date(c.now()));
    engine.heard(ID, 'u', new Date(c.now()));
    expect(db.statements).toEqual([`UPDATE test_seats SET last_seen_at = now() WHERE game_id = $1 AND user_id = $2`]);
    c.advance(15_000);
    engine.heard(ID, 'u', null);
    expect(db.statements).toHaveLength(2);
    expect(hooks.back).not.toHaveBeenCalled();
  });

  it('hands a member back from away to the game, by presence or by the game’s own mark', () => {
    const c = clock();
    const { engine, db, hooks } = engineWith({ presence: new Presence({ now: c.now, startGraceMs: 0 }) });
    engine.heard(ID, 'gone', new Date(c.now() - TIMEOUT - 1));
    expect(hooks.back).toHaveBeenCalledWith(ID, 'gone', true);
    engine.heard(ID, 'marked', new Date(c.now()), true);
    expect(hooks.back).toHaveBeenCalledWith(ID, 'marked', true);
    expect(db.statements).toEqual([]);
  });

  it('logs a presence write that failed instead of failing the request', async () => {
    const { engine, log } = engineWith({
      script: () => {
        throw new Error('db down');
      },
    });
    engine.writeSeen(ID, 'u');
    await vi.waitFor(() => expect(log.warn).toHaveBeenCalledWith(expect.objectContaining({ gameId: ID }), 'could not record a test game presence'));
  });

  it('forgets presence nobody refreshed for the keep time', () => {
    const { engine, presence } = engineWith();
    const prune = vi.spyOn(presence, 'prune');
    engine.prunePresence();
    expect(prune).toHaveBeenCalledWith(PRESENCE_KEEP_MS);
  });
});
