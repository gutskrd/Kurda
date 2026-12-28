// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { footFits } from './ComposerFields';

describe('the foot with the day’s button in it', () => {
  // The count, “My day” and “Post”, as wide as they are written.
  const ENGLISH = [81, 58, 36];
  const FRENCH = [98, 92, 58];
  it('keeps the word while the row has room for it', () => {
    expect(footFits(361, ENGLISH)).toBe('whole');
  });
  it('gives up the word for its picture first, then the limit beside the count', () => {
    expect(footFits(361, FRENCH)).toBe('picture');
    expect(footFits(288, FRENCH)).toBe('brief');
  });
});
