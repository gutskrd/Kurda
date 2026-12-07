import { describe, expect, it } from 'vitest';
import { LETTER_BIRD_GOLD, letterBirdOf } from '@kurda/shared';
import { drawsGoldenBird, withoutGoldenBird } from './older-apps.js';

describe('the golden bird for older phone builds', () => {
  const asks = (headers: Record<string, string>) => drawsGoldenBird({ headers });

  it('lets the web and phone builds from its version on draw it', () => {
    expect(asks({ 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)' })).toBe(true);
    expect(asks({ 'x-app-version': 'ios/1.1.0' })).toBe(true);
    expect(asks({ 'x-app-version': 'android/1.2', 'user-agent': 'okhttp/4.12.0' })).toBe(true);
  });

  it('knows older builds by their version, or by the phone’s own networking when they name none', () => {
    expect(asks({ 'x-app-version': 'android/1.0.0' })).toBe(false);
    expect(asks({ 'user-agent': 'okhttp/4.12.0' })).toBe(false);
    expect(asks({ 'user-agent': 'Hevalo/12 CFNetwork/1568.200.51 Darwin/24.1.0' })).toBe(false);
  });

  it('swaps each golden bird for one they know, and leaves the rest as it was', () => {
    const when = new Date('2026-12-01T10:00:00Z');
    const home = {
      bird: LETTER_BIRD_GOLD,
      sky: [3, LETTER_BIRD_GOLD],
      penPals: [{ person: { id: 'b6b8f1d4-58c4-4c37-9a0f-2c5d2d7f0e11', name: 'Rojda', bird: LETTER_BIRD_GOLD } }, { person: { id: 'x', name: 'Baran', bird: 4 } }],
      sentAt: when,
    };
    expect(withoutGoldenBird(home, 5)).toEqual({
      bird: 5,
      sky: [3, 0],
      penPals: [{ person: { id: 'b6b8f1d4-58c4-4c37-9a0f-2c5d2d7f0e11', name: 'Rojda', bird: letterBirdOf('b6b8f1d4-58c4-4c37-9a0f-2c5d2d7f0e11') } }, { person: { id: 'x', name: 'Baran', bird: 4 } }],
      sentAt: when,
    });
  });
});
