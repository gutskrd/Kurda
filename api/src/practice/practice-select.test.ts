import { describe, expect, it } from 'vitest';
import { PRACTICE_TARGET, selectPracticeItems, warmupItems, warmupKnownCount } from './practice-select.js';

describe('selectPracticeItems', () => {
  it('takes due items when there are enough, capped at the target', () => {
    const due = Array.from({ length: 15 }, (_, i) => `d${i}`);
    const out = selectPracticeItems(due, []);
    expect(out).toHaveLength(PRACTICE_TARGET);
    expect(out.every((id) => id.startsWith('d'))).toBe(true);
  });

  it('returns exactly the due items when between min and target', () => {
    const due = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5'];
    expect(selectPracticeItems(due, ['w0', 'w1'])).toEqual(due); // no padding needed
  });

  it('pads with weak words when too few are due (edge: only 2 due)', () => {
    const out = selectPracticeItems(['d0', 'd1'], ['w0', 'w1', 'w2', 'w3', 'w4']);
    expect(out.slice(0, 2)).toEqual(['d0', 'd1']); // due first
    expect(out.length).toBeGreaterThanOrEqual(4); // padded to at least min
    expect(out).toContain('w0');
  });

  it('never duplicates an item that is both due and weak', () => {
    const out = selectPracticeItems(['d0'], ['d0', 'w1', 'w2', 'w3']);
    expect(new Set(out).size).toBe(out.length);
  });

  it('returns nothing when there is nothing to review', () => {
    expect(selectPracticeItems([], [])).toEqual([]);
  });
});

describe('warmupItems', () => {
  it('opens with the best-known items, then a spread across units, capped', () => {
    expect(warmupItems(['k1', 'k2', 'k3'], ['s1', 's2', 's3', 's4'], 6)).toEqual(['k1', 'k2', 'k3', 's1', 's2', 's3']);
  });

  it('never repeats an item and stays short for a learner with little to review', () => {
    expect(warmupItems(['a', 'b'], ['b', 'c'], 6)).toEqual(['a', 'b', 'c']);
    expect(warmupItems([], [], 6)).toEqual([]);
  });

  it('opens with about half its size of known items', () => {
    expect([6, 8, 10].map(warmupKnownCount)).toEqual([3, 4, 5]);
  });
});
