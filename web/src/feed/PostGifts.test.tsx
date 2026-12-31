import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PostGifts } from '@kurda/shared';
import { jsonResponse, renderApp } from '../test/utils';
import { PostGiftsRow } from './PostGifts';

/* A post's gifts on the website: who gave them in one line, and every giver on a press, never naming one this reader may not see. */

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const HAMO = { userId: 'u-hamo', username: 'hamo', displayName: 'Hamo', avatarUrl: null };
const gifts = (over: Partial<PostGifts> = {}): PostGifts => ({
  count: 5,
  items: [{ sku: 'sticker-lale', name: 'Lale', assetUrl: null, count: 5 }],
  senders: 4,
  from: HAMO,
  ...over,
});
const post = (g: PostGifts | undefined) => ({ targetType: 'library' as const, id: 'p1', gifts: g });

describe('the gifts on a post', () => {
  it('shows nothing until there is a gift, or on an older answer without any', () => {
    const none = renderApp(<PostGiftsRow item={post(gifts({ count: 0, items: [], senders: 0, from: null }))} />);
    expect(none.container.querySelector('.fcard-gifts')).toBeNull();
    none.unmount();
    const older = renderApp(<PostGiftsRow item={post(undefined)} />);
    expect(older.container.querySelector('.fcard-gifts')).toBeNull();
  });

  it('says how many and who gave them, and lists every giver on a press with how many each send gave', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('/gifts/posts/library/p1')
          ? jsonResponse(200, {
              gifts: gifts(),
              senders: [
                { from: HAMO, sku: 'sticker-lale', itemName: 'Lale', assetUrl: null, quantity: 4, at: '2026-11-20T10:00:00Z' },
                { from: null, sku: 'sticker-lale', itemName: 'Lale', assetUrl: null, quantity: 1, at: '2026-11-19T10:00:00Z' },
              ],
            })
          : jsonResponse(200, {}),
      ),
    );
    renderApp(<PostGiftsRow item={post(gifts())} />);
    expect(screen.getByText('Gifts from Hamo and 3 others')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Gifts from Hamo and 3 others, Gifts: 5' }));
    const sheet = await screen.findByRole('dialog', { name: 'Gifts on this post' });
    const rows = await within(sheet).findAllByRole('listitem');
    expect(rows.map((r) => r.textContent)).toEqual(['Gift from Hamo4 × Lale', 'Gift from a Hevalo learner1 × Lale']);
    // the gift's name stays marked as Kurmancî beside the reader's own words
    expect(within(rows[0]!).getByText('Lale')).toHaveAttribute('lang', 'ku');
  });

  it('says one for each gift a server older than several at once lists', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(200, { gifts: gifts(), senders: [{ from: HAMO, sku: 'sticker-lale', itemName: 'Lale', assetUrl: null, at: '2026-11-20T10:00:00Z' }] }),
      ),
    );
    renderApp(<PostGiftsRow item={post(gifts())} />);
    await userEvent.click(screen.getByRole('button', { name: 'Gifts from Hamo and 3 others, Gifts: 5' }));
    const sheet = await screen.findByRole('dialog', { name: 'Gifts on this post' });
    expect(await within(sheet).findByRole('listitem')).toHaveTextContent('Gift from Hamo1 × Lale');
  });

  it.each([
    [300, '300', '300'],
    [3400, '3.4K', '3,400'],
    [5_600_000, '5.6M', '5,600,000'],
  ])('shows %i gifts and givers short, and says them whole', (n, shown, said) => {
    renderApp(<PostGiftsRow item={post(gifts({ count: n, senders: n + 1 }))} />);
    const row = screen.getByRole('button', { name: `Gifts from Hamo and ${said} others, Gifts: ${said}` });
    expect(row.querySelector('.fcard-gifts-count')?.textContent).toBe(shown);
    expect(row.querySelector('.fcard-gifts-words')?.textContent).toBe(`Gifts from Hamo and ${shown} others`);
  });

  it('says a Hevalo learner when the latest giver may not be named here', () => {
    renderApp(<PostGiftsRow item={post(gifts({ count: 1, senders: 1, from: null }))} />);
    expect(screen.getByText('Gift from a Hevalo learner')).toBeInTheDocument();
  });
});
