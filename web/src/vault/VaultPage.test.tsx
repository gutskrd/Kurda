/**
 * Xezîne, the gift vault, on the website: a member sells gifts back to Hevalo from the meter to the coins; a month's
 * allowance spent, a gift still in its hold and gifts that can never go each say so; an adult who could join finds the
 * door locked with what it would let them do; a paused account reads one neutral line; and nobody under 18, of unknown
 * age or on a child's profile is shown a way in or a word about selling.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import type { VaultItem, VaultSalesPage, VaultSellResult, VaultView } from '@kurda/shared';
import { jsonResponse, renderApp } from '../test/utils';
import { RequireAccount } from '../components/RequireAccount';
import { VaultPage } from './VaultPage';
import { VaultEntry } from './VaultEntry';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const DAY = 86_400_000;
const past = new Date(Date.now() - 10 * DAY).toISOString();
const soon = new Date(Date.now() + 3 * DAY).toISOString();
const RESETS = '2027-01-01T00:00:00.000Z';
const MEMBER = { id: 'me', username: 'rojda', displayName: 'Rojda', emailVerified: true, knownAdult: true, premiumUntil: new Date(Date.now() + 30 * DAY).toISOString() };

const item = (sku: string, over: Partial<VaultItem>): VaultItem => ({
  sku,
  name: sku,
  category: 'gift',
  assetUrl: null,
  tier: 'common',
  price: 10,
  units: 1,
  sellableNow: 0,
  nextSellableAt: null,
  zerEach: null,
  lots: [],
  onHold: 0,
  sellable: false,
  keep: null,
  lastAt: past,
  ...over,
});

/** Gul: four held, three sellable now (one at 18, two at 17), one more in three days. */
const GUL = item('gift-gul', {
  name: 'Gul',
  price: 25,
  units: 4,
  sellableNow: 3,
  nextSellableAt: soon,
  zerEach: 18,
  lots: [
    { units: 1, zerEach: 18, sellableAt: past },
    { units: 2, zerEach: 17, sellableAt: past },
    { units: 1, zerEach: 17, sellableAt: soon },
  ],
  sellable: true,
});
/** Heyv: given this week, so not sellable until its hold is over. */
const HEYV = item('gift-heyv', { name: 'Heyv', tier: 'grand', price: 2000, units: 1, nextSellableAt: soon, zerEach: 1400, lots: [{ units: 1, zerEach: 1400, sellableAt: soon }], sellable: true });
const KEPT: VaultItem[] = [
  item('plus-gift-month', { name: 'Hevalo+ · Mehek', plus: 'month', tier: 'legendary', keep: 'plus' }),
  item('icon-ster', { name: 'Stêrk', category: 'icon', keep: 'wearable' }),
  item('gift-cay', { name: 'Çay', price: 1, units: 6, keep: 'too_small' }),
  item('gift-pet', { name: 'Pet', keep: 'from_bag' }),
  item('gift-text', { name: 'Text', price: 9000, keep: 'over_allowance' }),
];

const view = (over: Partial<VaultView> = {}): VaultView => ({
  open: true,
  closed: null,
  rate: 0.7,
  holdDays: 7,
  allowance: { cap: 3000, paid: 1760, left: 1240, resetsAt: RESETS },
  items: [HEYV, GUL, ...KEPT],
  ...over,
});

interface Call {
  url: string;
  method: string;
  body: Record<string, unknown> | null;
}

/** The vault's server: the account, its vault in turn, the wallet, the sales, and each sale answered in turn. */
function serve(opts: { user?: Record<string, unknown>; views?: VaultView[]; sells?: Array<[number, unknown]>; sales?: VaultSalesPage }): Call[] {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  const calls: Call[] = [];
  const views = opts.views ?? [view()];
  let v = 0;
  let s = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ url, method, body: init?.body ? JSON.parse(init.body as string) : null });
      if (url.endsWith('/me')) return jsonResponse(200, { user: opts.user ?? MEMBER });
      if (url.endsWith('/me/vault')) return jsonResponse(200, views[Math.min(v++, views.length - 1)]);
      if (url.endsWith('/me/wallet')) return jsonResponse(200, { balances: { zer: 1240 } });
      if (url.includes('/me/vault/sales')) return jsonResponse(200, opts.sales ?? { sales: [], next: null });
      if (url.endsWith('/me/vault/sell')) {
        const [status, answer] = (opts.sells ?? [])[Math.min(s++, (opts.sells ?? []).length - 1)]!;
        return jsonResponse(status, answer);
      }
      return jsonResponse(200, {});
    }),
  );
  return calls;
}

function openVault(): void {
  renderApp(
    <Routes>
      <Route
        path="/app/vault"
        element={
          <RequireAccount what="gate.what.profile">
            <VaultPage />
          </RequireAccount>
        }
      />
      <Route path="/app/profile" element={<p>Your profile</p>} />
    </Routes>,
    ['/app/vault'],
  );
}

const reads = (calls: Call[], path: string) => calls.filter((c) => c.url.endsWith(path) && c.method === 'GET');

describe('a member’s vault', () => {
  it('opens on the month’s allowance and the gifts that can go, rarest first, each with its numbers', async () => {
    serve({});
    openVault();
    expect(await screen.findByRole('heading', { level: 1, name: 'Xezîne' })).toBeInTheDocument();
    expect(screen.getByText('Your gift vault')).toBeInTheDocument();
    expect(screen.getByText('Gifts you sell go back to Hevalo, never to anyone else. Each brings 70% of what your friend paid, once you’ve had it for 7 days.')).toBeInTheDocument();
    const meter = screen.getByRole('meter');
    expect(meter).toHaveAttribute('aria-valuenow', '1240');
    expect(meter).toHaveAttribute('aria-valuemax', '3000');
    const resets = new Date(RESETS).toLocaleDateString('en', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    expect(meter).toHaveAttribute('aria-valuetext', `1,240 of 3,000 Zêr left this month. Resets ${resets}`);
    expect(screen.getByText('1,240 of 3,000 Zêr left this month')).toBeInTheDocument();

    const gifts = within(screen.getByRole('region', { name: 'Gifts you can sell' })).getAllByRole('listitem');
    expect(gifts.map((li) => li.querySelector('b')?.textContent)).toEqual(['Heyv', 'Gul']);
    const day = new Date(soon).toLocaleDateString('en', { day: 'numeric', month: 'short' });
    expect(gifts[1]).toHaveTextContent(`You have 4 · 3 can be sold now · More from ${day}`);
    expect(gifts[1]).toHaveTextContent('18 Zêr each');
    expect(within(gifts[1]!).getByRole('button', { name: 'Sell Gul' })).toBeInTheDocument();
  });

  it('sells three Gul end to end: how many, what goes and what comes, the coins, and the vault read again', async () => {
    const sold: VaultSellResult = {
      saleId: 's1',
      sku: 'gift-gul',
      units: 3,
      zer: 52,
      duplicate: false,
      balance: { zer: 1292 },
      allowance: { cap: 3000, paid: 1812, left: 1188, resetsAt: RESETS },
    };
    const after = view({ allowance: sold.allowance, items: [HEYV, { ...GUL, units: 1, sellableNow: 0, zerEach: 17, lots: [GUL.lots[2]!] }, ...KEPT] });
    const calls = serve({ views: [view(), after], sells: [[200, sold]] });
    openVault();
    await userEvent.click(await screen.findByRole('button', { name: 'Sell Gul' }));
    const sheet = await screen.findByRole('dialog', { name: 'Sell Gul' });
    expect(within(sheet).getByText('You can sell up to 3 now.')).toBeInTheDocument();
    expect(within(sheet).getByText('You get 18 Zêr')).toBeInTheDocument();
    const more = within(sheet).getByRole('button', { name: 'One more' });
    await userEvent.click(more);
    await userEvent.click(more);
    expect(more).toBeDisabled();
    expect(within(sheet).getByText('You get 52 Zêr')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Review sale' }));

    expect(within(sheet).getByRole('heading', { name: 'Sell 3 × Gul for 52 Zêr?' })).toBeInTheDocument();
    expect(sheet).toHaveTextContent('They leave your gift wall. A sale to Hevalo can’t be undone.');
    expect(within(sheet).getByRole('button', { name: 'Keep them' })).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Sell for 52 Zêr' }));

    const done = await screen.findByRole('dialog', { name: '+52 Zêr' });
    expect(within(done).getByText('3 × Gul sold to Hevalo')).toBeInTheDocument();
    expect(within(done).getByRole('status')).toHaveTextContent('Your Zêr: 1,292 Zêr');
    const [sale] = calls.filter((c) => c.url.endsWith('/me/vault/sell'));
    expect(sale!.method).toBe('POST');
    expect(sale!.body).toMatchObject({ sku: 'gift-gul', units: 3 });
    expect(String(sale!.body!.idempotencyKey).length).toBeGreaterThanOrEqual(8);
    await waitFor(() => expect(reads(calls, '/me/vault')).toHaveLength(2));
    await userEvent.click(within(done).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText('1,188 of 3,000 Zêr left this month')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sell Gul' })).toBeNull();
  });

  it('says a refusal plainly, reads the numbers again, and keeps the count within them', async () => {
    const fewer = view({ items: [HEYV, { ...GUL, sellableNow: 1, lots: [GUL.lots[0]!, { ...GUL.lots[1]!, sellableAt: soon }] }, ...KEPT] });
    const calls = serve({ views: [view(), fewer], sells: [[409, { code: 'VAULT_NOT_READY', message: 'not yet' }]] });
    openVault();
    await userEvent.click(await screen.findByRole('button', { name: 'Sell Gul' }));
    const sheet = await screen.findByRole('dialog', { name: 'Sell Gul' });
    await userEvent.click(within(sheet).getByRole('button', { name: 'One more' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Review sale' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Sell for 35 Zêr' }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Fewer of these can be sold right now. The numbers are updated.');
    await waitFor(() => expect(reads(calls, '/me/vault')).toHaveLength(2));
    expect(await within(sheet).findByText('You can sell 1 now.')).toBeInTheDocument();
    expect(within(sheet).getByText('You get 18 Zêr')).toBeInTheDocument();
  });

  it('says when the month’s allowance is spent, and offers nothing to sell until it starts again', async () => {
    serve({ views: [view({ allowance: { cap: 3000, paid: 3000, left: 0, resetsAt: RESETS } })] });
    openVault();
    expect(await screen.findByText('You’ve sold all you can this month.')).toBeInTheDocument();
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '0');
    expect(screen.queryByRole('button', { name: /^Sell / })).toBeNull();
    expect(screen.getByText('0 of 3,000 Zêr left this month')).toBeInTheDocument();
  });

  it('shows a gift still in its hold with the day it can go, and no way to sell it yet', async () => {
    serve({});
    openVault();
    const heyv = (await screen.findByText('Heyv')).closest('li') as HTMLElement;
    const day = new Date(soon).toLocaleDateString('en', { day: 'numeric', month: 'short' });
    expect(heyv).toHaveTextContent(`You have 1 · Can be sold from ${day}`);
    expect(heyv).toHaveTextContent('1,400 Zêr each');
    expect(within(heyv).queryByRole('button')).toBeNull();
  });

  it('lists the gifts that can never go, each with why in one short line', async () => {
    serve({});
    openVault();
    const keep = await screen.findByRole('region', { name: 'Yours to keep' });
    const lines = within(keep).getAllByRole('listitem').map((li) => li.textContent);
    expect(lines).toEqual([
      'Hevalo+ for a monthHevalo+ given as a gift can’t be sold.',
      'StêrkThings to wear can’t be sold.',
      'ÇayWorth less than 1 Zêr back.',
      'PetGiven from a gift bag, so it can’t be sold.',
      'TextWorth more than a month’s allowance.',
    ]);
    expect(within(keep).queryByRole('button')).toBeNull();
    expect(keep.textContent).not.toMatch(/Zêr each/);
  });

  it('lists the sales, newest first, with what each brought', async () => {
    const at = '2026-11-20T10:00:00.000Z';
    serve({ sales: { sales: [{ id: 's1', sku: 'gift-gul', name: 'Gul', category: 'gift', assetUrl: null, units: 3, zer: 52, rate: 0.7, at }], next: null } });
    openVault();
    const history = await screen.findByRole('region', { name: 'Sales' });
    const row = await within(history).findByRole('listitem');
    expect(row).toHaveTextContent('3 × Gul');
    expect(row).toHaveTextContent('+52 Zêr');
    expect(row).toHaveTextContent(new Date(at).toLocaleDateString('en', { dateStyle: 'medium' }));
  });
});

describe('the vault for anyone else', () => {
  it('shows an adult who could join the locked door, what it would let them do, and the way to Hevalo+', async () => {
    const calls = serve({ user: { ...MEMBER, premiumUntil: null }, views: [view({ open: false, closed: 'members_only' })] });
    openVault();
    expect(await screen.findByRole('heading', { name: 'Open Xezîne with Hevalo+' })).toBeInTheDocument();
    expect(screen.getByText('Members can sell gifts they were given back to Hevalo for Zêr.')).toBeInTheDocument();
    expect(screen.getByText('Up to 3,000 Zêr a month')).toBeInTheDocument();
    expect(screen.getByText('70% of what your friend paid')).toBeInTheDocument();
    expect(screen.getByText('Once a gift has been yours for 7 days')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See Hevalo+' })).toBeInTheDocument();
    // nothing of theirs is priced or offered for sale
    expect(screen.queryByRole('button', { name: /^Sell/ })).toBeNull();
    expect(document.body.textContent).not.toMatch(/Zêr each|Gul/);
    expect(reads(calls, '/me/vault/sales')).toHaveLength(0);
  });

  it('tells a paused account so in one neutral line, and nothing more', async () => {
    serve({ views: [view({ open: false, closed: 'paused' })] });
    openVault();
    expect(await screen.findByText('Selling gifts is paused on your account for now.')).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('meter')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Sell/ })).toBeNull();
  });

  it('sends anyone under 18, of unknown age or on a child’s profile away, without asking for the vault', async () => {
    for (const user of [
      { ...MEMBER, knownAdult: false },
      { ...MEMBER, knownAdult: undefined },
      { ...MEMBER, kind: 'child' },
    ]) {
      const calls = serve({ user });
      const { unmount } = renderApp(
        <Routes>
          <Route
            path="/app/vault"
            element={
              <RequireAccount what="gate.what.profile">
                <VaultPage />
              </RequireAccount>
            }
          />
          <Route path="/app/profile" element={<p>Your profile</p>} />
        </Routes>,
        ['/app/vault'],
      );
      expect(await screen.findByText('Your profile')).toBeInTheDocument();
      expect(reads(calls, '/me/vault')).toHaveLength(0);
      expect(document.body.textContent).not.toMatch(/Xezîne|Sell|sell/);
      unmount();
    }
  });
});

describe('the way into the vault', () => {
  const entry = async (user: Record<string, unknown>): Promise<void> => {
    serve({ user });
    renderApp(
      <>
        <p>Your gifts</p>
        <VaultEntry />
      </>,
    );
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalled());
  };

  it('leads a member to their vault, calmly, beside their gifts', async () => {
    await entry(MEMBER);
    const link = await screen.findByRole('link', { name: /Xezîne/ });
    expect(link).toHaveAttribute('href', '/app/vault');
    expect(link).toHaveTextContent('Sell gifts back to Hevalo for Zêr');
  });

  it('shows an adult who could join the locked way in', async () => {
    await entry({ ...MEMBER, premiumUntil: null });
    expect(await screen.findByRole('link', { name: /Xezîne/ })).toHaveTextContent('With Hevalo+, sell gifts back for Zêr');
  });

  it('shows nothing at all to anyone under 18, of unknown age or on a child’s profile', async () => {
    for (const user of [{ ...MEMBER, knownAdult: false }, { ...MEMBER, knownAdult: undefined }, { ...MEMBER, kind: 'child' }]) {
      serve({ user });
      const { unmount } = renderApp(<VaultEntry />);
      await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).endsWith('/me'))).toBe(true));
      await new Promise((r) => setTimeout(r, 30));
      expect(screen.queryByRole('link')).toBeNull();
      expect(document.body.textContent).not.toMatch(/Xezîne|sell/i);
      unmount();
    }
  });
});
