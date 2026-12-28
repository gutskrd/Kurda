import { describe, expect, it } from 'vitest';
import { clock } from './types';

describe('clock', () => {
  it('formats seconds as mm:ss and floors, guarding junk', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(5)).toBe('0:05');
    expect(clock(65.9)).toBe('1:05');
    expect(clock(600)).toBe('10:00');
    expect(clock(-3)).toBe('0:00');
    expect(clock(NaN)).toBe('0:00');
  });
});
