// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { laidOut } from '../testing/layout';
import { spacing, typography } from '../theme/tokens';
import { ProfileFacts } from './ProfileFacts';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));

afterEach(cleanup);

/** How wide each word is at its full size. */
const WORDS = [['Publications', 118], ['Abonnés', 75], ['Suivis', 58]] as const;

/** The size the labels are drawn at, as a share of the full one, in a row this wide. */
function shareIn(room: number): number {
  renderWithProviders(<ProfileFacts head testID="facts" facts={WORDS.map(([label], i) => ({ key: label, label, value: String(i) }))} />);
  laidOut(screen.getByTestId('facts'), { width: room });
  for (const [word, width] of WORDS) laidOut(screen.getAllByText(word)[0]!, { width });
  const sizes = WORDS.map(([word]) => parseFloat(screen.getAllByText(word)[1]!.style.fontSize));
  expect(new Set(sizes).size, 'all of one size').toBe(1);
  return sizes[0]! / typography.sizes.text;
}

it('draws the labels small enough to leave each a point to spare, so none is cut by a rounded dot', () => {
  const share = shareIn(216);
  const taken = WORDS.reduce((sum, [, width]) => sum + width * share, 0) + spacing.sm * (WORDS.length - 1);
  expect(share).toBeLessThan(1);
  expect(216 - taken).toBeGreaterThanOrEqual(WORDS.length - 0.01);
});

it('keeps their full size where there is room, and a readable one where there is hardly any', () => {
  expect(shareIn(320)).toBe(1);
  cleanup();
  expect(shareIn(100)).toBeCloseTo(0.6);
});
