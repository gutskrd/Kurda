import { describe, expect, it } from 'vitest';
import { CLOSED_REGIONS, isClosedRegion } from './regions.js';

describe('closed regions', () => {
  it('closes the United Kingdom', () => {
    expect(CLOSED_REGIONS).toContain('GB');
    expect(isClosedRegion('GB')).toBe(true);
    expect(isClosedRegion(' gb ')).toBe(true);
  });

  it('keeps every other country open, and an unknown one too', () => {
    for (const open of ['NL', 'DE', 'IE', 'JE', 'GG', 'IM', 'GI', 'US', 'XX', 'T1', '', null, undefined]) expect(isClosedRegion(open)).toBe(false);
  });
});
