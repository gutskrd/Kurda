import { describe, expect, it } from 'vitest';
import { FLECKS } from './motion';

describe('FLECKS', () => {
  it('is calm: a division is a nod, never a screenful', () => {
    expect(FLECKS.division).toBeLessThan(FLECKS.tier);
    expect(Math.max(...Object.values(FLECKS))).toBeLessThanOrEqual(24);
  });
});
