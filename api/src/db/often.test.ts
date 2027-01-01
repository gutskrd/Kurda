import { describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import { REMEMBERED_MAX, answerOftenFrom, askOften, oftenPool } from './often.js';

const asked = () => {
  const query = vi.fn().mockResolvedValue({ rows: [] });
  return { db: { query } as unknown as Parameters<typeof askOften>[0], names: () => query.mock.calls.map(([q]) => (q as { name?: string }).name), query };
};

describe('what is asked at nearly every opening', () => {
  it('has a name of its own words, whatever is asked about', async () => {
    const { db, names, query } = asked();
    await askOften(db, 'SELECT 1 WHERE $1', [true]);
    await askOften(db, 'SELECT 1 WHERE $1', [false]);
    await askOften(db, 'SELECT 2 WHERE $1', [true]);
    expect(query).toHaveBeenNthCalledWith(1, { name: expect.stringMatching(/^often_[0-9a-f]{24}$/), text: 'SELECT 1 WHERE $1', values: [true] });
    expect(names()[1]).toBe(names()[0]);
    expect(names()[2]).not.toBe(names()[0]);
  });

  it('is asked of the pool that keeps these questions, unless a transaction asks it', async () => {
    const pages = asked();
    const keeping = asked();
    const transaction = asked();
    const pool = pages.db as pg.Pool;
    expect(oftenPool(pool)).toBe(pool);
    answerOftenFrom(pool, keeping.db as pg.Pool);
    await askOften(pool, 'SELECT 1 WHERE $1', [true]);
    await askOften(transaction.db, 'SELECT 1 WHERE $1', [true]);
    expect(oftenPool(pool)).toBe(keeping.db);
    expect(keeping.names()).toHaveLength(1);
    expect(transaction.names()).toEqual(keeping.names());
    expect(pages.names()).toEqual([]);
  });

  it('is remembered up to a number of questions, and past it asked as any other', async () => {
    const { db, names } = asked();
    for (let i = 0; i < REMEMBERED_MAX + 5; i++) await askOften(db, `SELECT ${i} AS n`, []);
    expect(names().at(-1)).toBeUndefined();
    await askOften(db, 'SELECT 0 AS n', []);
    expect(names().at(-1)).toBe(names()[0]);
  });
});
