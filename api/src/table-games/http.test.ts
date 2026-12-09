import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { perMinute, pollQuery, scheduleHousekeeping } from './http.js';

afterEach(() => {
  vi.useRealTimers();
});

/** Just what `scheduleHousekeeping` uses of an app: its log and its close hook. */
function fakeApp() {
  const closers: Array<() => Promise<void>> = [];
  const log = { info: vi.fn(), warn: vi.fn() };
  const app = { log, addHook: (_name: string, fn: () => Promise<void>) => void closers.push(fn) };
  return { app: app as unknown as FastifyInstance, log, close: () => Promise.all(closers.map((fn) => fn())) };
}

describe('table game routes', () => {
  it('states a rate limit per minute', () => {
    expect(perMinute(60)).toEqual({ rateLimit: { max: 60, windowMs: 60_000 } });
  });

  it('reads the poll version as a whole number, or none', () => {
    expect(pollQuery.parse({ v: '7' })).toEqual({ v: 7 });
    expect(pollQuery.parse({})).toEqual({});
    expect(pollQuery.safeParse({ v: '-1' }).success).toBe(false);
    expect(pollQuery.safeParse({ v: '1.5' }).success).toBe(false);
    expect(pollQuery.safeParse({ v: 'abc' }).success).toBe(false);
  });

  it('runs the housekeeping five minutes after boot and every six hours, until the app closes', async () => {
    vi.useFakeTimers();
    const { app, log, close } = fakeApp();
    const housekeeping = vi.fn(async () => ({ swept: 2 }));
    scheduleHousekeeping(app, 'test sweep', housekeeping);
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(housekeeping).toHaveBeenCalledTimes(1);
    expect(log.info).toHaveBeenCalledWith({ swept: 2 }, 'test sweep');
    await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000);
    expect(housekeeping).toHaveBeenCalledTimes(2);
    await close();
    await vi.advanceTimersByTimeAsync(12 * 60 * 60 * 1000);
    expect(housekeeping).toHaveBeenCalledTimes(2);
  });

  it('logs a housekeeping run that failed', async () => {
    vi.useFakeTimers();
    const { app, log, close } = fakeApp();
    scheduleHousekeeping(app, 'test sweep', async () => Promise.reject(new Error('db down')));
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(log.warn).toHaveBeenCalledWith(expect.objectContaining({ err: expect.any(Error) }), 'test sweep failed');
    await close();
  });
});
