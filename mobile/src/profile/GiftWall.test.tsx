// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { CollectionPerson, GiftWallItem } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { GiftWall } from './GiftWall';

/*
 * The gift wall in a profile's collection: Hevalo+ given as a gold ribbon, the most precious gifts first on the shelf,
 * who gave one on a tap, the top givers and the giver's seal, and less of it wherever the server sends less.
 */

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

const person = (id: string, name: string): CollectionPerson => ({ id, username: name.toLowerCase(), displayName: name, avatarUrl: null });
const rojda = person('u1', 'Rojda');
const azad = person('u2', 'Azad');

const item = (sku: string, over: Partial<GiftWallItem> = {}): GiftWallItem => ({
  sku,
  name: sku.replace('gift-', ''),
  category: 'gift',
  assetUrl: `/cosmetics/gifts/${sku}.png`,
  count: 1,
  lastAt: '2026-11-10T10:00:00.000Z',
  tier: 'common',
  people: [{ person: rojda, at: '2026-11-10T10:00:00.000Z' }],
  ...over,
});

const ITEMS: GiftWallItem[] = [
  item('gift-cay', { name: 'Çay', count: 12, people: [{ person: rojda, at: '2026-11-10T10:00:00.000Z' }, { person: null, at: '2026-11-02T10:00:00.000Z' }] }),
  item('gift-heyv', { name: 'Heyv', tier: 'grand', price: 20_000, people: [{ person: azad, at: '2026-11-08T10:00:00.000Z' }] }),
  item('gift-plus-month', { name: 'Hevalo+', tier: 'rare', plus: 'month', assetUrl: null }),
  item('gift-lale', { name: 'Lale' }),
];

describe('GiftWall', () => {
  it('puts Hevalo+ and the rarest first, counts every gift and every giver, and shows who gave one on a tap', () => {
    const onPerson = vi.fn();
    renderWithProviders(<GiftWall items={ITEMS} receivedFrom={4} onPerson={onPerson} />);
    expect(screen.getByText('15 gifts')).toBeTruthy();
    expect(screen.getByText('from 4 people')).toBeTruthy();
    const labels = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(labels).toEqual(['Hevalo+', 'Heyv', 'Çay, ×12', 'Lale']);
    expect(screen.getByText('Choose a gift to see who gave it.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Çay, ×12' }));
    expect(screen.getByText('Gift from a Hevalo learner')).toBeTruthy();
    expect(screen.getByText('and 10 more')).toBeTruthy();
    fireEvent.click(screen.getByText('Gift from Rojda'));
    expect(onPerson).toHaveBeenCalledWith(rojda);
  });

  it('crowns the wall with Hevalo+ given, and shows the top givers and the giver’s seal in its Kurmancî name', () => {
    renderWithProviders(<GiftWall items={ITEMS} plus={{ term: 'year', from: azad }} topGivers={[rojda, azad]} giving={{ level: 3, givenTo: 12 }} />);
    expect(screen.getByText('Hevalo+ for a year')).toBeTruthy();
    expect(screen.getByText('Gift from Azad')).toBeTruthy();
    expect(screen.getByText('Most gifts from')).toBeTruthy();
    expect(screen.getByText('Rojda and Azad')).toBeTruthy();
    expect(screen.getByText('Hinar')).toBeTruthy();
    expect(screen.getByText('A pomegranate split to share')).toBeTruthy();
    expect(screen.getByText('Given to 12 people')).toBeTruthy();
  });

  it('shows less when the server sends less, and says one gift in the words for one', () => {
    renderWithProviders(<GiftWall items={[item('gift-lale')]} receivedFrom={1} />);
    expect(screen.getByText('1 gift')).toBeTruthy();
    expect(screen.getByText('from 1 person')).toBeTruthy();
    expect(screen.queryByText(/Hevalo\+/)).toBeNull();
    expect(screen.queryByText('Most gifts from')).toBeNull();
    expect(screen.queryByText('Giver’s seal')).toBeNull();
    cleanup();
    renderWithProviders(<GiftWall items={[]} />);
    expect(screen.getByText('No gifts received yet')).toBeTruthy();
  });
});
