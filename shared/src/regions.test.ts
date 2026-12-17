import { describe, expect, it } from 'vitest';
import { CLOSED_REGIONS, isClosedRegion } from './regions.js';

describe('closed regions', () => {
  it('closes the United Kingdom, Brazil, Indonesia, Vietnam and North Korea', () => {
    expect([...CLOSED_REGIONS].sort()).toEqual(['BR', 'GB', 'ID', 'KP', 'VN']);
    for (const closed of ['GB', 'BR', 'ID', 'VN', 'KP']) expect(isClosedRegion(closed)).toBe(true);
    expect(isClosedRegion(' gb ')).toBe(true);
    expect(isClosedRegion('kp')).toBe(true);
  });

  it('keeps every other country open, and an unknown one too', () => {
    const open = ['NL', 'DE', 'IE', 'JE', 'GG', 'IM', 'GI', 'US', 'TR', 'IQ', 'IR', 'SY', 'RU', 'KR', 'PT', 'XX', 'T1', '', null, undefined];
    for (const country of open) expect(isClosedRegion(country)).toBe(false);
  });
});
