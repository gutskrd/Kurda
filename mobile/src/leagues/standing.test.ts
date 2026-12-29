import { describe, expect, it } from 'vitest';
import { fromBoard, standingXp } from './standing';

describe('a place on the rankings', () => {
  it('shows XP to the point, so it says what sets two apart, and short only from a hundred thousand', () => {
    expect(standingXp(1204, 'en')).toBe('1,204');
    expect(standingXp(99_999, 'en')).toBe('99,999');
    expect(standingXp(123_456, 'en')).toBe('123K');
  });

  it('goes by the name somebody chose, or else their username', () => {
    const entry = { userId: 'u1', username: 'rojda.look', score: 5, rank: 1 };
    expect(fromBoard({ ...entry, displayName: 'Rojda' }, null).name).toBe('Rojda');
    expect(fromBoard(entry, null).name).toBe('rojda.look');
  });
});
