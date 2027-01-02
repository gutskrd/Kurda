// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, screen } from '@testing-library/react';
import { BADGES, badgeSvg, hasBadgeArt, type ArtBadgeKey } from '@kurda/shared';
import drawn from '../../assets/locked-badges/drawn.json';
import { renderWithProviders } from '../reports/testing/harness';
import { BadgeMedal } from './art';
import { LOCKED_BADGES } from './lockedBadges';

// The mobile tests know no Node types, so the module is named by a variable.
const CRYPTO = 'node:crypto';
const all = BADGES.filter((badge) => hasBadgeArt(badge.key));

afterEach(cleanup);

describe('the pictures of the badges still to win', () => {
  it('are made from the drawings as they are now: npx tsx mobile/scripts/generate-locked-badges.ts', async () => {
    const { createHash } = (await import(/* @vite-ignore */ CRYPTO)) as { createHash: (kind: string) => { update: (text: string) => { digest: (as: string) => string } } };
    const of = (title: string, badge: { key: ArtBadgeKey; state: 'locked' | 'secret'; tiers: 1 | 4 }): [string, string] => {
      const svg = badgeSvg({ ...badge, tier: 1, size: 264, title, idPrefix: 'badge' });
      return [title, createHash('sha256').update(svg).digest('hex').slice(0, 12)];
    };
    const now = all.map((badge) => of(badge.key, { key: badge.key, state: 'locked', tiers: badge.tiers.length > 1 ? 4 : 1 }));
    expect(drawn).toEqual(Object.fromEntries([...now, of('secret', { key: all[0]!.key, state: 'secret', tiers: 1 })]));
    expect(Object.keys(LOCKED_BADGES).sort()).toEqual(all.map((badge) => badge.key).sort());
  });
});

describe('a badge', () => {
  const many = all.find((badge) => badge.tiers.length > 1)!;
  /** Whether it is drawn from its shapes, under the name it is read out by. */
  function drawnLive(props: { tier: number; size: number; hidden?: boolean }): boolean {
    renderWithProviders(<BadgeMedal badgeKey={many.key} tierCount={many.tiers.length} label="Seven days" {...props} />);
    const live = screen.getByRole('img', { name: 'Seven days' }).querySelector('svg') !== null;
    cleanup();
    return live;
  }

  it('comes as a picture while it is still to win or secret, as large as a tile', () => {
    expect(drawnLive({ tier: 0, size: 76 })).toBe(false);
    expect(drawnLive({ tier: 0, size: 76, hidden: true })).toBe(false);
  });

  it('is drawn once it is won, and where a picture would be too coarse or too full', () => {
    expect(drawnLive({ tier: 1, size: 76 })).toBe(true);
    expect(drawnLive({ tier: 0, size: 168 })).toBe(true);
    expect(drawnLive({ tier: 0, size: 40 })).toBe(true);
  });
});
