import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('expo-glass-effect', () => ({ GlassView: () => null, isLiquidGlassAvailable: () => false, isGlassEffectAPIAvailable: () => false }));
import { AA_NORMAL, contrastRatio } from '../a11y/contrast';
import { DARK, LIGHT } from './palette';
import { blend } from './tileTones';
import { ALONE, PLATE, SHADE } from './WheelPlate';

/** What a photo of one colour looks like behind the plate's words. */
const behind = (photo: string, scheme: 'light' | 'dark', hides: number): string => blend(`rgb(${PLATE[scheme].coat})`, blend(SHADE, photo, PLATE[scheme].shade), hides);

describe('the round menu’s glass', () => {
  it.each(['light', 'dark'] as const)('can be read over any photo in the %s look, and is still seen through', (scheme) => {
    const ink = (scheme === 'light' ? LIGHT : DARK).textPrimary;
    for (const photo of ['#000000', '#7A5A3C', '#1F6FB2', '#FFFFFF']) {
      for (const hides of [PLATE[scheme].hides, ALONE]) expect(contrastRatio(ink, behind(photo, scheme, hides)), `${photo} ${hides}`).toBeGreaterThanOrEqual(AA_NORMAL);
    }
    expect(PLATE[scheme].hides).toBeLessThan(0.7);
  });
});
