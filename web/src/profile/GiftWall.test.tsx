import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CollectionPerson, GiftWallItem } from '@kurda/shared';
import { GiftWall } from './GiftWall';
import { renderApp } from '../test/utils';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const person = (id: string, name: string): CollectionPerson => ({ id, username: name.toLowerCase(), displayName: name, avatarUrl: null });
const rojda = person('u1', 'Rojda');
const azad = person('u2', 'Azad');
const berfin = person('u3', 'Berfîn');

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
  item('gift-plus-year', { name: 'Hevalo+', tier: 'grand', plus: 'year', assetUrl: null, people: [{ person: azad, at: '2026-11-20T10:00:00.000Z' }] }),
  item('gift-gul', { name: 'Gul', count: 2 }),
  item('gift-lale', { name: 'Lale' }),
];

describe('GiftWall', () => {
  it('puts Hevalo+ and the rarest gifts on the shelf first, and counts every gift and every giver', () => {
    renderApp(<GiftWall items={ITEMS} receivedFrom={9} />);
    expect(screen.getByText('17 gifts')).toBeInTheDocument();
    expect(screen.getByText('from 9 people')).toBeInTheDocument();
    const shelf = screen.getAllByRole('list')[0]!;
    expect(within(shelf).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Hevalo+', 'Heyv', 'Çay, ×12']);
    // Hevalo+ is drawn from its own art, the rest from their pictures
    expect(within(shelf).getAllByRole('button')[0]!.querySelector('svg')).not.toBeNull();
  });

  it('shows who gave a gift on a tap, a member the viewer may not see unnamed, and hides it on a second tap', async () => {
    const user = userEvent.setup();
    renderApp(<GiftWall items={ITEMS} />);
    expect(screen.getByText('Choose a gift to see who gave it.')).toBeInTheDocument();
    const tea = screen.getByRole('button', { name: 'Çay, ×12' });
    await user.click(tea);
    expect(tea).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('link', { name: /Gift from Rojda/ })).toHaveAttribute('href', '/app/users/u1');
    expect(screen.getByText('Gift from a Hevalo learner')).toBeInTheDocument();
    expect(screen.getByText('and 10 more')).toBeInTheDocument();
    await user.click(tea);
    expect(screen.queryByText('Gift from Rojda')).toBeNull();
  });

  it('crowns the wall with a gold ribbon for Hevalo+ given, naming the giver where the viewer may see them', () => {
    const { unmount } = renderApp(<GiftWall items={ITEMS} plus={{ term: 'year', from: azad }} />);
    const ribbon = screen.getByRole('link', { name: /Hevalo\+ for a year/ });
    expect(ribbon).toHaveTextContent('Gift from Azad');
    expect(ribbon).toHaveAttribute('href', '/app/users/u2');
    unmount();
    renderApp(<GiftWall items={ITEMS} plus={{ term: 'month', from: null }} />);
    expect(screen.getByText('Hevalo+ for a month')).toBeInTheDocument();
    expect(screen.getByText('Gift from a Hevalo learner')).toBeInTheDocument();
  });

  it('shows the top three givers and the giver’s seal with its Kurmancî name, its meaning and how many were given to', () => {
    const onPerson = vi.fn();
    renderApp(<GiftWall items={ITEMS} topGivers={[rojda, azad, berfin, person('u4', 'Dilan')]} giving={{ level: 6, givenTo: 104 }} onPerson={onPerson} />);
    const givers = screen.getByRole('region', { name: 'Most gifts from' });
    expect(within(givers).getAllByRole('link').map((a) => a.getAttribute('aria-label'))).toEqual(['Rojda', 'Azad', 'Berfîn']);
    expect(givers).toHaveTextContent('Rojda, Azad, and Berfîn');
    const seal = screen.getByRole('region', { name: 'Giver’s seal' });
    expect(within(seal).getByText('Ser çavan')).toHaveAttribute('lang', 'ku');
    expect(seal).toHaveTextContent('“On my eyes”: you are most welcome');
    expect(seal).toHaveTextContent('Given to 104 people');
  });

  it('shows less when the server sends less: no ribbon, givers or seal, and an empty shelf said plainly', () => {
    renderApp(<GiftWall items={[]} />);
    expect(screen.getByText('No gifts received yet')).toBeInTheDocument();
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.queryByText(/Hevalo\+/)).toBeNull();
    expect(screen.queryByText(/gifts$/)).toBeNull();
  });

  it('says one gift from one person in the words for one', () => {
    renderApp(<GiftWall items={[item('gift-lale')]} receivedFrom={1} giving={{ level: 1, givenTo: 1 }} />);
    expect(screen.getByText('1 gift')).toBeInTheDocument();
    expect(screen.getByText('from 1 person')).toBeInTheDocument();
    expect(screen.getByText('Given to 1 person')).toBeInTheDocument();
  });
});
