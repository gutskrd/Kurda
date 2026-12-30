// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
import { cleanup } from '@testing-library/react';
import { ROJ_GROUNDS, ROJ_H, ROJ_W } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { RojCardArt } from './RojCard';
import { RojGroundArt } from './RojGround';

afterEach(cleanup);

/** How wide and high a painting is asked for, whatever stands for it in a test. */
function asked(container: HTMLElement): { width: number; height: number } {
  const art = container.querySelector('[width][height]');
  return { width: Number(art?.getAttribute('width')), height: Number(art?.getAttribute('height')) };
}

describe('a painting under a day', () => {
  it.each([...ROJ_GROUNDS])('covers its frame and a little more, so no strip of plain colour stands at the edge: %s', (ground) => {
    const { container } = renderWithProviders(<RojGroundArt ground={ground} width={411.43} />);
    const { width, height } = asked(container);
    expect(width).toBeGreaterThan(411.43 + 0.5);
    expect(height).toBeGreaterThan((411.43 * ROJ_H) / ROJ_W + 0.5);
    // And no more than a point, or the painting would no longer stand where its words expect it.
    expect(width).toBeLessThanOrEqual(411.43 + 2);
  });

  it('does so under a card too', () => {
    const { container } = renderWithProviders(<RojCardArt card={{ of: 'garden', garden: { level: 1, theme: 'default', things: [], tiles: [], stones: 0, visitors: [] } } as never} width={411.43} owner="Rojda" />);
    expect(asked(container).width).toBeGreaterThan(411.43 + 0.5);
  });
});
