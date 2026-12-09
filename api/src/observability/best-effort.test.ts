import { describe, expect, it } from 'vitest';
import { bestEffort } from './best-effort.js';

describe('bestEffort', () => {
  it('logs a failure at warn with its error and fields, and settles to undefined', async () => {
    const warned: Array<{ obj: unknown; msg: string }> = [];
    const log = { warn: (obj: unknown, msg: string) => void warned.push({ obj, msg }) };
    const err = new Error('the ledger was busy');
    await expect(Promise.reject(err).catch(bestEffort(log, 'grant not paid', { userId: 'u1' }))).resolves.toBeUndefined();
    expect(warned).toEqual([{ obj: { userId: 'u1', err }, msg: 'grant not paid' }]);
  });

  it('leaves a success alone', async () => {
    const warned: unknown[] = [];
    const log = { warn: (obj: unknown) => void warned.push(obj) };
    await expect(Promise.resolve(7).catch(bestEffort(log, 'never'))).resolves.toBe(7);
    expect(warned).toEqual([]);
  });

  it('still settles when there is no logger', async () => {
    await expect(Promise.reject(new Error('x')).catch(bestEffort(undefined, 'unlogged'))).resolves.toBeUndefined();
  });
});
