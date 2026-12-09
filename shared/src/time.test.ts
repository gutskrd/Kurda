import { describe, expect, it } from 'vitest';
import { DAY_MS, safeTimeZone } from './time.js';

describe('time', () => {
  it('measures a day in milliseconds', () => {
    expect(DAY_MS).toBe(24 * 60 * 60 * 1000);
  });

  it('falls back to UTC for a zone the runtime does not know, or none', () => {
    expect(safeTimeZone('Mars/Olympus')).toBe('UTC');
    expect(safeTimeZone(null)).toBe('UTC');
    expect(safeTimeZone(undefined)).toBe('UTC');
    expect(safeTimeZone('')).toBe('UTC');
    expect(safeTimeZone('Asia/Baghdad')).toBe('Asia/Baghdad');
  });
});
