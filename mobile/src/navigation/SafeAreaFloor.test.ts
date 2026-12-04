import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { flooredInsets, TOP_FLOOR } from './SafeAreaFloor';

const none = { top: 0, bottom: 0, left: 0, right: 0 };

describe('the top clearance', () => {
  it('keeps an upright phone that reports no top inset clear of its camera', () => {
    expect(flooredInsets(none, 402, 874)).toEqual({ ...none, top: TOP_FLOOR });
  });

  it('trusts a top inset the phone does report, even a small one', () => {
    const reported = { top: 24, bottom: 48, left: 0, right: 0 };
    expect(flooredInsets(reported, 412, 915)).toBe(reported);
  });

  it('leaves a sideways screen alone, where the top has no camera', () => {
    expect(flooredInsets(none, 874, 402)).toBe(none);
  });
});
