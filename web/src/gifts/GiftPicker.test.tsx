import { describe, it, expect, vi, afterEach } from 'vitest';
import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BagEntry, GiftCatalogItem, GiftDayLeft, GiftSendLimits } from '@kurda/shared';
import { renderApp, jsonResponse } from '../test/utils';
import { GiftPicker } from './GiftPicker';

// Where the phone app is listed: no address until a test gives it one.
const stores = vi.hoisted(() => ({ ios: null as string | null, android: null as string | null }));
vi.mock('../lib/appStores', () => ({ APP_STORE_LINKS: stores }));

afterEach(() => {
  vi.restoreAllMocks();
  stores.ios = null;
  stores.android = null;
});

const gift = (id: string, name: string, price: number, over: Partial<GiftCatalogItem> = {}): GiftCatalogItem => ({
  sku: `gift-${id}`,
  name,
  category: 'gift',
  assetUrl: `/cosmetics/gifts/${id}.png`,
  price,
  tier: price >= 20_000 ? 'grand' : 'common',
  alreadyOwnedBy: [],
  freeGiftEligible: id === 'deste-gul',
  ...over,
});

const CAY = gift('cay', 'Çay', 1);
const QEHWE = gift('qehwe', 'Qehwe', 2);
const GUL = gift('gul', 'Gul', 25);
const PISIK = gift('pisik', 'Pisîk', 150);
const BELEM = gift('belem', 'Belem', 2_000);
const HEYV = gift('heyv', 'Heyv', 20_000);
const DESTE = gift('deste-gul', 'Desteya gulan', 500);
const SHELF = [CAY, QEHWE, GUL, PISIK, BELEM, HEYV];
const OPEN: GiftSendLimits = { maxPrice: null, left: null, confirmFrom: 2_000 };

interface Call {
  url: string;
  method: string;
  body: Record<string, unknown> | null;
}

interface Stub {
  items?: GiftCatalogItem[];
  bag?: BagEntry[];
  balance?: number;
  /** the bouquets of roses left from a member's boxes */
  freeGifts?: number;
  limits?: GiftSendLimits;
  hold?: string | null;
  dayLeft?: GiftDayLeft[];
  /** the server's word that this is a known adult, who may be told where Zêr is bought */
  nudges?: boolean;
  /** answers each POST /gifts in turn; the last one repeats */
  sends?: Array<[number, unknown]>;
  /** the purse the shelf says after the first time it is read */
  balanceLater?: number;
}

function stub({ items = SHELF, bag = [], balance = 30_000, freeGifts = 0, limits = OPEN, hold = null, dayLeft = [], nudges = true, sends, balanceLater }: Stub = {}): Call[] {
  const calls: Call[] = [];
  const answers = sends ?? [[200, { batchId: 'b1', sent: ['u-rojda'], skipped: [], balance: { zer: balance - 25 }, freeGifts: 0, message: null }]];
  let n = 0;
  let shelves = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(init.body as string) : null;
      calls.push({ url, method: init?.method ?? 'GET', body });
      if (url.includes('/gifts/catalog')) {
        const zer = shelves++ > 0 && balanceLater !== undefined ? balanceLater : balance;
        return jsonResponse(200, { items, bag, balance: { zer }, freeGifts, hold, limits, dayLeft, nudges });
      }
      if (url.endsWith('/gifts')) {
        const [status, answer] = answers[Math.min(n++, answers.length - 1)]!;
        return jsonResponse(status, answer);
      }
      return jsonResponse(200, {});
    }),
  );
  return calls;
}

const rojda = { userId: 'u-rojda', name: 'rojda', avatarUrl: null };
const dm = { kind: 'dm' as const, userId: 'u-rojda' };
const sends = (calls: Call[]) => calls.filter((c) => c.url.endsWith('/gifts'));
/** The footer's wide button, which names the gift and how many it sends ("Send 3 × Gul"). */
const sendButton = () => screen.getByRole('button', { name: /^Send / });
const footer = () => sendButton().closest<HTMLElement>('.gift-confirm')!;

describe('the gift sheet', () => {
  it('opens on the bag with its counts, then the gifts by shelf, cheapest first, each named in Kurmancî with its meaning and its worth', async () => {
    stub({ bag: [{ sku: CAY.sku, name: 'Çay', assetUrl: CAY.assetUrl, count: 3 }] });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);

    expect(screen.getByRole('dialog', { name: 'A gift for rojda' })).toBeInTheDocument();
    const headings = (await screen.findAllByRole('heading', { level: 3 })).map((h) => h.textContent);
    expect(headings).toEqual(['Your bag', 'Tea and treats', 'Flowers', 'Animals', 'The sky', 'Boats']);
    const bag = screen.getByRole('list', { name: 'Your bag' });
    expect(within(bag).getByText('3 in your bag')).toBeInTheDocument();
    expect(within(bag).getByText('A glass of tea')).toBeInTheDocument();

    const rose = screen.getByText('Gul').closest('button')!;
    expect(within(rose).getByText('A red rose')).toBeInTheDocument();
    expect(within(rose).getByText('25')).toBeInTheDocument();
    expect(within(rose).getByText('≈ €0.25')).toBeInTheDocument();
    // the Kurmancî name is marked as Kurmancî, whatever the page's language
    expect(screen.getByText('Gul')).toHaveAttribute('lang', 'ku');
    const moon = screen.getByText('Heyv').closest('button')!;
    expect(within(moon).getByText('≈ €200')).toBeInTheDocument();
    expect(within(moon).getByText('Masterwork')).toBeInTheDocument();
    expect(screen.getByLabelText('You have 30,000 Zêr')).toBeInTheDocument();
  });

  it('gives a member’s bouquets of roses from their box for nothing, under a title of their own before the bag', async () => {
    const calls = stub({ items: [...SHELF, DESTE], freeGifts: 3, balance: 100 });
    const user = userEvent.setup();
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);

    const box = await screen.findByRole('list', { name: 'Your members’ box' });
    expect((await screen.findAllByRole('heading', { level: 3 })).map((h) => h.textContent).slice(0, 2)).toEqual(['Your members’ box', 'Your bag']);
    expect(within(box).getByText('3 free to give')).toBeInTheDocument();
    await user.click(within(box).getByText('Desteya gulan').closest('button')!);
    expect(within(footer()).getByText('From your members’ box, free')).toBeInTheDocument();

    // fewer Zêr than the bouquet costs does not hold it: the box pays
    await user.click(sendButton());
    await waitFor(() => expect(sends(calls)).toHaveLength(1));
    expect(sends(calls)[0]!.body).toMatchObject({ sku: DESTE.sku, useFreeGift: true, toUserIds: ['u-rojda'] });
    expect(sends(calls)[0]!.body).not.toHaveProperty('fromBag');
  });

  it('says so when the box’s bouquets ran out meanwhile, and reads the shelf again', async () => {
    const calls = stub({ items: [...SHELF, DESTE], freeGifts: 1, sends: [[409, { code: 'NO_FREE_GIFTS', message: 'none left' }]] });
    const user = userEvent.setup();
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);

    const box = await screen.findByRole('list', { name: 'Your members’ box' });
    await user.click(within(box).getByText('Desteya gulan').closest('button')!);
    await user.click(sendButton());
    expect(await screen.findByText('There aren’t enough free bouquets left for that.')).toBeInTheDocument();
    await waitFor(() => expect(calls.filter((c) => c.url.includes('/gifts/catalog'))).toHaveLength(2));
  });

  it('shows what there is to pay with by the price, and how many gifts are left for a friend today when few are', async () => {
    stub({ balance: 334, dayLeft: [{ userId: 'u-rojda', left: 2, moreAt: null }] });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    expect(await screen.findByText('You can give rojda 2 more today.')).toBeInTheDocument();
    await userEvent.click(screen.getByText('Çay').closest('button')!);
    expect(within(footer()).getByText('You’ll have 333 Zêr left')).toBeInTheDocument();
    expect(sendButton()).toBeEnabled();
  });

  it('holds the send once the day is full for a friend, and says from when they can give again', async () => {
    // later today, so the time alone
    const at = new Date();
    at.setHours(23, 59, 0, 0);
    const calls = stub({ dayLeft: [{ userId: 'u-rojda', left: 0, moreAt: at.toISOString() }] });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    const time = at.toLocaleString('en', { hour: '2-digit', minute: '2-digit' });
    const line = `That’s all for rojda today. You can give again from ${time}.`;
    expect(await screen.findByText(line)).toBeInTheDocument();
    await userEvent.click(screen.getByText('Çay').closest('button')!);
    expect(sendButton()).toBeDisabled();
    expect(screen.getAllByText(line)).toHaveLength(2);
    expect(screen.queryByRole('group', { name: 'How many' })).toBeNull();
    expect(sends(calls)).toHaveLength(0);
  });

  it.each([
    [300, '300', '300'],
    [3400, '3.4K', '3,400'],
    [5_600_000, '5.6M', '5,600,000'],
  ])('counts %i of one gift in the bag short, and says it whole', async (count, shown, said) => {
    stub({ bag: [{ sku: CAY.sku, name: 'Çay', assetUrl: CAY.assetUrl, count }] });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    const bag = await screen.findByRole('list', { name: 'Your bag' });
    expect(within(bag).getByText(`${shown} in your bag`)).toBeInTheDocument();
    expect(within(bag).getByRole('button', { name: new RegExp(`${said} in your bag`) })).toBeInTheDocument();
  });

  it('says what fills an empty bag, rather than leaving a blank', async () => {
    stub();
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    expect(await screen.findByText(/Your bag is empty\. Daily lessons, streaks, wins/)).toBeInTheDocument();
  });

  it('gives from the bag for free, saying so by the send button', async () => {
    const calls = stub({ bag: [{ sku: CAY.sku, name: 'Çay', assetUrl: CAY.assetUrl, count: 2 }] });
    const onSent = vi.fn();
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={onSent} />);
    await userEvent.click(within(await screen.findByRole('list', { name: 'Your bag' })).getByRole('button', { name: /Çay/ }));
    expect(screen.getByText('From your bag, free')).toBeInTheDocument();
    await userEvent.click(sendButton());
    expect(sends(calls)[0]!.body).toMatchObject({ sku: CAY.sku, fromBag: true, toUserIds: ['u-rojda'], chat: dm });
    expect(onSent).toHaveBeenCalledWith(expect.objectContaining({ item: expect.objectContaining({ sku: CAY.sku }) }));
  });

  it('sends a paid gift to them in this chat, with its price and a key a retry reuses', async () => {
    const calls = stub();
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    expect(footer()).toHaveTextContent('Gul for rojda');
    // one wide button that says what it sends, its amount included, and no word on gifts being final
    expect(sendButton()).toHaveAccessibleName('Send 1 × Gul');
    expect(sendButton()).toHaveClass('btn-block');
    expect(screen.queryByText(/final/)).toBeNull();
    await userEvent.click(sendButton());
    const sent = sends(calls)[0]!.body!;
    expect(sent).toMatchObject({ sku: GUL.sku, toUserIds: ['u-rojda'], chat: dm, expectedPrice: 25 });
    expect(sent.fromBag).toBeUndefined();
    expect(String(sent.idempotencyKey).length).toBeGreaterThanOrEqual(8);
  });

  it('shows a gift beyond the purse like the rest, and at Send says the app on a phone sells Zêr, never selling it here', async () => {
    const calls = stub({ balance: 100 });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    const kitten = (await screen.findByText('Pisîk')).closest('button')!;
    const rose = screen.getByText('Gul').closest('button')!;
    expect(kitten.className).toBe(rose.className);
    expect(kitten.querySelector('.gift-tile-price')!.className).toBe(rose.querySelector('.gift-tile-price')!.className);
    expect(screen.queryByText('Not enough Zêr')).toBeNull();
    expect(kitten).toBeEnabled();
    await userEvent.click(kitten);
    expect(screen.queryByText('You don’t have enough for this one.')).toBeNull();
    expect(sendButton()).toBeEnabled();
    await userEvent.click(sendButton());

    const short = screen.getByRole('dialog', { name: 'This gift needs 50 more Zêr' });
    expect(within(short).getByText('You can buy Zêr in the Hevalo app on your phone.')).toBeInTheDocument();
    // no listing is live yet, so each store is said to be coming rather than linked nowhere
    expect(within(short).getByText('iOS (coming soon)')).toBeInTheDocument();
    expect(within(short).getByText('Android (coming soon)')).toBeInTheDocument();
    expect(within(short).queryByRole('link')).toBeNull();
    expect(within(short).getByRole('button', { name: 'Earn Zêr' })).toBeInTheDocument();
    expect(within(short).queryByText(/€/)).toBeNull();
    expect(sends(calls)).toHaveLength(0);

    // Escape closes only the sheet on top, and the gift is still chosen behind it
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'This gift needs 50 more Zêr' })).toBeNull());
    expect(screen.getByRole('dialog', { name: 'A gift for rojda' })).toBeInTheDocument();
    expect(sendButton()).toHaveAccessibleName('Send 1 × Pisîk');
  });

  it('links each store from the sheet once its listing has an address', async () => {
    stores.ios = 'https://apps.example/hevalo';
    stores.android = 'https://play.example/hevalo';
    stub({ balance: 100 });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click((await screen.findByText('Pisîk')).closest('button')!);
    await userEvent.click(sendButton());
    const short = screen.getByRole('dialog', { name: 'This gift needs 50 more Zêr' });
    expect(within(short).getByRole('link', { name: 'Download for iOS' })).toHaveAttribute('href', 'https://apps.example/hevalo');
    expect(within(short).getByRole('link', { name: 'Download for Android' })).toHaveAttribute('href', 'https://play.example/hevalo');
  });

  it('offers anyone not known to be an adult only the way to earn Zêr, which opens the lessons', async () => {
    const calls = stub({ balance: 100, nudges: false });
    const onClose = vi.fn();
    renderApp(
      <Routes>
        <Route path="/" element={<GiftPicker open onClose={onClose} chat={dm} people={[rojda]} onSent={() => undefined} />} />
        <Route path="/app/learn" element={<p>The lessons</p>} />
      </Routes>,
    );
    await userEvent.click((await screen.findByText('Pisîk')).closest('button')!);
    await userEvent.click(sendButton());
    const short = screen.getByRole('dialog', { name: 'This gift needs 50 more Zêr' });
    expect(short).not.toHaveTextContent(/buy|app|iOS|Android|€/i);
    expect(within(short).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Close', 'Earn Zêr']);
    await userEvent.click(within(short).getByRole('button', { name: 'Earn Zêr' }));
    expect(onClose).toHaveBeenCalled();
    expect(await screen.findByText('The lessons')).toBeInTheDocument();
    expect(sends(calls)).toHaveLength(0);
  });

  it('lets a bag gift with too few for everyone be chosen like the rest, and says so when it is sent', async () => {
    stub({
      bag: [{ sku: CAY.sku, name: 'Çay', assetUrl: CAY.assetUrl, count: 1 }],
      sends: [[409, { code: 'BAG_EMPTY', message: 'your gift bag does not hold enough of that gift' }]],
    });
    const people = [rojda, { userId: 'u-baran', name: 'baran', avatarUrl: null }];
    renderApp(<GiftPicker open onClose={() => undefined} chat={{ kind: 'group', groupId: 'g1' }} people={people} onSent={() => undefined} />);
    await userEvent.click(screen.getByLabelText('Select all'));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    const tea = within(await screen.findByRole('list', { name: 'Your bag' })).getByRole('button', { name: /Çay/ });
    expect(tea).toBeEnabled();
    expect(screen.queryByText('Not enough for everyone chosen')).toBeNull();
    await userEvent.click(tea);
    await userEvent.click(sendButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Your bag doesn’t have enough of that one now.');
  });

  it('still says when Zêr spent elsewhere left too few, and reads the purse again', async () => {
    stub({ balanceLater: 10, sends: [[402, { code: 'INSUFFICIENT_FUNDS', message: 'not enough' }]] });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    await userEvent.click(sendButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('You don’t have enough for this one.');
    expect(await screen.findByLabelText('You have 10 Zêr')).toBeInTheDocument();
  });

  it('locks what the safeguards rule out for these recipients, and says how far is left to spend', async () => {
    stub({ limits: { maxPrice: 500, left: 120, confirmFrom: 2_000 } });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    const boat = (await screen.findByText('Belem')).closest('button')!;
    expect(boat).toBeDisabled();
    expect(within(boat).getByText('Up to 500 Zêr here')).toBeInTheDocument();
    const kitten = screen.getByText('Pisîk').closest('button')!;
    expect(kitten).toBeDisabled();
    expect(within(kitten).getByText('Over your gift limit')).toBeInTheDocument();
    expect(screen.getByText('You can spend 120 more Zêr on gifts for now.')).toBeInTheDocument();
    expect(screen.getByText('Gul').closest('button')).toBeEnabled();
  });

  it('asks a second time for a big gift, with the money amount said large, and sends it with the server’s token', async () => {
    const calls = stub({
      sends: [
        [409, { code: 'GIFT_NEEDS_CONFIRM', message: 'confirm', details: { confirmToken: 'tok-1', total: 20_000, recipients: 1, expiresAt: '2030-01-01T00:00:00Z' } }],
        [200, { batchId: 'b9', sent: ['u-rojda'], skipped: [], balance: { zer: 10_000 }, freeGifts: 0, message: null }],
      ],
    });
    const onSent = vi.fn();
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={onSent} />);
    await userEvent.click(await screen.findByRole('button', { name: /Heyv/ }));
    await userEvent.click(sendButton());

    const check = await screen.findByRole('region', { name: 'One more look before it goes' });
    expect(within(check).getByText('≈ €200')).toBeInTheDocument();
    expect(within(check).getByText('20,000 Zêr')).toBeInTheDocument();
    expect(within(check).getByText(/for rojda/)).toBeInTheDocument();
    expect(onSent).not.toHaveBeenCalled();
    // Held to send; a screen reader’s activation, which cannot hold, sends at once.
    fireEvent.click(within(check).getByRole('button', { name: /Hold to send/ }));
    await waitFor(() => expect(sends(calls)).toHaveLength(2));

    const [first, second] = sends(calls);
    expect(first!.body!.confirmToken).toBeUndefined();
    expect(second!.body).toMatchObject({ sku: HEYV.sku, confirmToken: 'tok-1', idempotencyKey: first!.body!.idempotencyKey });
    expect(onSent).toHaveBeenCalledWith(expect.objectContaining({ batchId: 'b9' }));
  });

  it('goes back from the second look without sending, and nothing is chosen for them', async () => {
    const calls = stub({
      sends: [[409, { code: 'GIFT_NEEDS_CONFIRM', message: 'confirm', details: { confirmToken: 'tok-2', total: 2_000, recipients: 1, expiresAt: '2030-01-01T00:00:00Z' } }]],
    });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Belem/ }));
    await userEvent.click(sendButton());
    const check = await screen.findByRole('region', { name: 'One more look before it goes' });
    // both choices weigh the same: neither is pre-chosen and "Go back" says only that
    expect(within(check).getByRole('button', { name: 'Go back' })).toBeEnabled();
    await userEvent.click(within(check).getByRole('button', { name: 'Go back' }));
    expect(screen.queryByRole('region', { name: 'One more look before it goes' })).toBeNull();
    expect(sends(calls)).toHaveLength(1);
  });

  it('says calmly what a safeguard refused', async () => {
    stub({ sends: [[409, { code: 'GIFT_SPEND_LIMIT', message: 'no', details: { left: 40, by: 'minor_month' } }]] });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    await userEvent.click(sendButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('That’s more than is left of this month’s gift limit: 40 Zêr.');
  });

  it('says why nobody could be given it, and stays open', async () => {
    stub({ sends: [[200, { batchId: 'b1', sent: [], skipped: [{ userId: 'u-rojda', reason: 'daily_limit' }], balance: { zer: 1200 }, message: null }]] });
    const onSent = vi.fn();
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={onSent} />);
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    await userEvent.click(sendButton());
    const why = await screen.findByRole('alert');
    expect(why).toHaveTextContent('You’ve reached today’s gift limit for rojda.');
    expect(why.closest('.gift-confirm')).not.toBeNull();
    expect(onSent).not.toHaveBeenCalled();
  });

  it('finds its recipient when the friend arrives after the sheet has opened', async () => {
    const calls = stub();
    function Thread(): React.JSX.Element {
      const [people, setPeople] = useState<(typeof rojda)[] | null>(null);
      useEffect(() => {
        const id = window.setTimeout(() => setPeople([rojda]), 10);
        return () => window.clearTimeout(id);
      }, []);
      return <GiftPicker open onClose={() => undefined} chat={dm} people={people} onSent={() => undefined} />;
    }
    renderApp(<Thread />);
    expect(await screen.findByText('Gul')).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('/gifts/catalog?to=u-rojda'))).toBe(true);
  });

  it('says in one calm line when a gift cannot go yet', async () => {
    stub({ hold: 'new_friend' });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    expect(await screen.findByText('You can give rojda a gift once you’ve been friends for a day.')).toBeInTheDocument();
    expect(screen.queryByText('Gul')).toBeNull();
  });

  it('gives onto a post, to its author', async () => {
    const calls = stub();
    renderApp(<GiftPicker open onClose={() => undefined} post={{ type: 'library', id: 'p1' }} people={[rojda]} onSent={() => undefined} />);
    expect(screen.getByRole('dialog', { name: 'A gift on rojda’s post' })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    await userEvent.click(sendButton());
    expect(calls[0]!.url).toContain('/gifts/catalog?post=library%3Ap1');
    expect(sends(calls)[0]!.body).toMatchObject({ sku: GUL.sku, post: { type: 'library', id: 'p1' } });
    expect(sends(calls)[0]!.body!.chat).toBeUndefined();
  });
});

describe('the gift sheet in a group', () => {
  const people = [rojda, { userId: 'u-baran', name: 'baran', avatarUrl: null }];
  const group = { kind: 'group' as const, groupId: 'g1' };

  it('asks who first — your friends here, with Select all — then what', async () => {
    const calls = stub();
    renderApp(<GiftPicker open onClose={() => undefined} chat={group} people={people} onSent={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await userEvent.click(screen.getByLabelText('Select all'));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    expect(footer()).toHaveTextContent('Gul for rojda, baran');
    await userEvent.click(sendButton());
    expect(calls.find((c) => c.url.includes('/gifts/catalog'))!.url).toContain('to=u-rojda,u-baran');
    expect(sends(calls)[0]!.body).toMatchObject({ toUserIds: ['u-rojda', 'u-baran'], chat: group });
  });

  it('opens on what to give when sending one back to a friend here', async () => {
    stub();
    renderApp(<GiftPicker open onClose={() => undefined} chat={group} people={people} onSent={() => undefined} initialChosen={['u-baran']} />);
    expect(await screen.findByText('Gul')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  });

  it('says who got it and why the others did not, when only some could be given it', async () => {
    stub({ sends: [[200, { batchId: 'b1', sent: ['u-rojda'], skipped: [{ userId: 'u-baran', reason: 'not_allowed' }], balance: { zer: 700 }, message: null }]] });
    const onSent = vi.fn();
    renderApp(<GiftPicker open onClose={() => undefined} chat={group} people={people} onSent={onSent} />);
    await userEvent.click(screen.getByLabelText('Select all'));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    await userEvent.click(sendButton());
    expect(onSent).toHaveBeenCalledWith(expect.objectContaining({ partialNote: 'Sent to rojda. You can’t send baran a gift yet.' }));
  });

  it('says so when none of your friends are in the group', () => {
    stub();
    renderApp(<GiftPicker open onClose={() => undefined} chat={group} people={[]} onSent={() => undefined} />);
    expect(screen.getByText(/None of your friends are in this group yet/)).toBeInTheDocument();
  });
});

describe('several of one gift at once', () => {
  const stepper = () => screen.getByRole('group', { name: 'How many' });
  const more = () => within(stepper()).getByRole('button', { name: 'One more' });
  const fewer = () => within(stepper()).getByRole('button', { name: 'One fewer' });
  const count = () => within(stepper()).getByRole('textbox', { name: 'How many' });
  const press = async (button: () => HTMLElement, times: number) => {
    for (let i = 0; i < times; i++) await userEvent.click(button());
  };

  it('counts up to what the day’s caps allow, prices the whole send, and sends that many', async () => {
    const calls = stub({ balance: 1_000, dayLeft: [{ userId: 'u-rojda', left: 20, moreAt: null }] });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    expect(count()).toHaveValue('1');
    expect(count()).toHaveAttribute('inputmode', 'numeric');
    expect(fewer()).toHaveAttribute('aria-disabled', 'true');
    expect(more()).toHaveAttribute('aria-disabled', 'false');

    await press(more, 2);
    expect(count()).toHaveValue('3');
    expect(sendButton()).toHaveAccessibleName('Send 3 × Gul');
    expect(within(footer()).getByText('75 Zêr')).toBeInTheDocument();
    expect(within(footer()).getByText('≈ €0.75')).toBeInTheDocument();
    expect(within(footer()).getByText('You’ll have 925 Zêr left')).toBeInTheDocument();
    await press(fewer, 1);
    expect(count()).toHaveValue('2');

    // the day’s caps leave her twenty; past that the button rests and keeps the keyboard where it is
    await press(more, 20);
    expect(count()).toHaveValue('20');
    expect(more()).toHaveAttribute('aria-disabled', 'true');
    expect(more()).toHaveFocus();
    expect(within(footer()).getByText('500 Zêr')).toBeInTheDocument();
    await userEvent.click(sendButton());
    expect(sends(calls)[0]!.body).toMatchObject({ sku: GUL.sku, quantity: 20, expectedPrice: 25, toUserIds: ['u-rojda'] });
  });

  it('counts past the purse, and at Send says how much more Zêr that many needs, sending nothing', async () => {
    const calls = stub({ balance: 230, nudges: true });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    await userEvent.click(count());
    await userEvent.keyboard('12');
    expect(count()).toHaveValue('12');
    expect(screen.queryByRole('status')).toBeNull();
    expect(within(footer()).getByText('300 Zêr')).toBeInTheDocument();
    expect(within(footer()).getByText('You have 230 Zêr')).toBeInTheDocument();
    expect(sendButton()).toHaveAccessibleName('Send 12 × Gul');
    await userEvent.click(sendButton());
    const short = screen.getByRole('dialog', { name: 'This gift needs 70 more Zêr' });
    expect(within(short).getByText('You can buy Zêr in the Hevalo app on your phone.')).toBeInTheDocument();
    expect(sends(calls)).toHaveLength(0);
  });

  it('stops at what the day’s caps leave for the friend, and at what the spending limit leaves', async () => {
    stub({ dayLeft: [{ userId: 'u-rojda', left: 3, moreAt: null }] });
    const first = renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Çay/ }));
    await press(more, 5);
    expect(count()).toHaveValue('3');
    first.unmount();

    stub({ limits: { maxPrice: null, left: 350, confirmFrom: 2_000 } });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Pisîk/ }));
    await press(more, 5);
    expect(count()).toHaveValue('2');
    expect(sendButton()).toBeEnabled();
  });

  it('gives each friend in a group that many, priced for them all', async () => {
    const calls = stub();
    const people = [rojda, { userId: 'u-baran', name: 'baran', avatarUrl: null }];
    renderApp(<GiftPicker open onClose={() => undefined} chat={{ kind: 'group', groupId: 'g1' }} people={people} onSent={() => undefined} />);
    await userEvent.click(screen.getByLabelText('Select all'));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    await press(more, 3);
    expect(count()).toHaveValue('4');
    expect(footer()).toHaveTextContent('Gul for rojda, baran');
    expect(sendButton()).toHaveAccessibleName('Send 4 × Gul');
    expect(within(footer()).getByText('200 Zêr')).toBeInTheDocument();
    await userEvent.click(sendButton());
    expect(sends(calls)[0]!.body).toMatchObject({ quantity: 4, toUserIds: ['u-rojda', 'u-baran'] });
  });

  it('gives several from the bag, as many as it holds', async () => {
    const calls = stub({ bag: [{ sku: CAY.sku, name: 'Çay', assetUrl: CAY.assetUrl, count: 2 }] });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(within(await screen.findByRole('list', { name: 'Your bag' })).getByRole('button', { name: /Çay/ }));
    await press(more, 3);
    expect(count()).toHaveValue('2');
    expect(sendButton()).toHaveAccessibleName('Send 2 × Çay');
    expect(screen.getByText('From your bag, free')).toBeInTheDocument();
    await userEvent.click(sendButton());
    expect(sends(calls)[0]!.body).toMatchObject({ sku: CAY.sku, fromBag: true, quantity: 2 });
  });

  it('starts again at one when another gift is picked, and sends one without a number', async () => {
    const calls = stub();
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    await press(more, 2);
    expect(sendButton()).toHaveAccessibleName('Send 3 × Gul');
    await userEvent.click(screen.getByRole('button', { name: /Qehwe/ }));
    expect(count()).toHaveValue('1');
    expect(footer()).toHaveTextContent('Qehwe for rojda');
    expect(sendButton()).toHaveAccessibleName('Send 1 × Qehwe');
    await userEvent.click(sendButton());
    expect(sends(calls)[0]!.body!.quantity).toBeUndefined();
  });

  it('shows the stepper when the Zêr pays for only one, and none for something one of a kind', async () => {
    stub({ balance: 30 });
    const first = renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    expect(footer()).toHaveTextContent('Gul for rojda');
    expect(more()).toHaveAttribute('aria-disabled', 'false');
    first.unmount();

    // something a friend here already has is one of a kind, and goes one at a time
    stub({ items: [{ ...GUL, alreadyOwnedBy: ['u-baran'] }] });
    const people = [rojda, { userId: 'u-baran', name: 'baran', avatarUrl: null }];
    renderApp(<GiftPicker open onClose={() => undefined} chat={{ kind: 'group', groupId: 'g1' }} people={people} onSent={() => undefined} />);
    await userEvent.click(screen.getByLabelText('Select all'));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    expect(footer()).toHaveTextContent('Gul for rojda');
    expect(screen.queryByRole('group', { name: 'How many' })).toBeNull();
  });

  it('keeps the key and the number on a retry of the same send, and takes a new key for another number', async () => {
    const calls = stub({
      sends: [
        [500, { code: 'INTERNAL', message: 'broken' }],
        [200, { batchId: 'b1', sent: ['u-rojda'], skipped: [], balance: { zer: 29_925 }, freeGifts: 0, message: null }],
      ],
    });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    await press(more, 2);
    await userEvent.click(sendButton());
    await screen.findByRole('alert');
    await userEvent.click(sendButton());
    const [failed, retry] = sends(calls);
    expect(retry!.body).toMatchObject({ quantity: 3, idempotencyKey: failed!.body!.idempotencyKey });
    expect(failed!.body!.quantity).toBe(3);

    await press(more, 1);
    await userEvent.click(sendButton());
    const other = sends(calls)[2]!.body!;
    expect(other.quantity).toBe(4);
    expect(other.idempotencyKey).not.toBe(failed!.body!.idempotencyKey);
  });

  it('asks the second look for the whole send, and sends that many with the server’s token', async () => {
    const calls = stub({
      sends: [
        [409, { code: 'GIFT_NEEDS_CONFIRM', message: 'confirm', details: { confirmToken: 'tok-3', total: 6_000, recipients: 1, expiresAt: '2030-01-01T00:00:00Z' } }],
        [200, { batchId: 'b9', sent: ['u-rojda'], skipped: [], balance: { zer: 24_000 }, freeGifts: 0, message: null }],
      ],
    });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Belem/ }));
    await press(more, 2);
    expect(within(footer()).getByText('6,000 Zêr')).toBeInTheDocument();
    await userEvent.click(sendButton());
    const check = await screen.findByRole('region', { name: 'One more look before it goes' });
    expect(within(check).getByText('6,000 Zêr')).toBeInTheDocument();
    expect(within(check).getByText(/for rojda/)).toHaveTextContent('3 × Belem · for rojda');
    fireEvent.click(within(check).getByRole('button', { name: /Hold to send/ }));
    await waitFor(() => expect(sends(calls)).toHaveLength(2));
    const [first, second] = sends(calls);
    expect(second!.body).toMatchObject({ quantity: 3, confirmToken: 'tok-3', idempotencyKey: first!.body!.idempotencyKey });
  });
  it('takes a typed number, selecting what was there so it is replaced, and sends that many', async () => {
    const calls = stub({ balance: 230, dayLeft: [{ userId: 'u-rojda', left: 20, moreAt: null }] });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Çay/ }));
    await userEvent.click(count());
    await userEvent.keyboard('6');
    expect(count()).toHaveValue('6');
    expect(sendButton()).toHaveAccessibleName('Send 6 × Çay');
    expect(within(footer()).getByText('6 Zêr')).toBeInTheDocument();
    expect(within(footer()).getByText('≈ €0.06')).toBeInTheDocument();
    expect(within(footer()).getByText('You’ll have 224 Zêr left')).toBeInTheDocument();
    // letters and signs are left out; the arrows step as the buttons do
    await userEvent.clear(count());
    await userEvent.type(count(), '1a2-');
    expect(count()).toHaveValue('12');
    await userEvent.keyboard('{ArrowDown}');
    expect(count()).toHaveValue('11');
    await userEvent.click(sendButton());
    expect(sends(calls)[0]!.body).toMatchObject({ sku: CAY.sku, quantity: 11, toUserIds: ['u-rojda'] });
  });

  it('turns a number over what this send allows into the most, and says so', async () => {
    stub({ balance: 230, dayLeft: [{ userId: 'u-rojda', left: 20, moreAt: null }] });
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    await userEvent.click(count());
    await userEvent.keyboard('50');
    // the day’s caps leave her twenty, whatever the purse holds
    expect(count()).toHaveValue('20');
    expect(screen.getByRole('status')).toHaveTextContent('You can send up to 20 now.');
    expect(count()).toHaveAccessibleDescription('You can send up to 20 now.');
    expect(more()).toHaveAttribute('aria-disabled', 'true');
    expect(sendButton()).toHaveAccessibleName('Send 20 × Gul');
    expect(sendButton()).toBeEnabled();
  });

  it('holds the send while the number is empty or nought, and settles on one when the field is left', async () => {
    const calls = stub();
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    await press(more, 2);
    await userEvent.clear(count());
    expect(count()).toHaveValue('');
    expect(count()).toBeInvalid();
    expect(sendButton()).toBeDisabled();
    expect(sendButton()).toHaveAccessibleName('Send gift');
    expect(fewer()).toHaveAttribute('aria-disabled', 'true');
    await userEvent.type(count(), '0');
    expect(count()).toHaveValue('0');
    expect(sendButton()).toBeDisabled();
    // a press on the held button takes the focus from the field, which settles on one, and still sends nothing
    await userEvent.click(sendButton());
    expect(sends(calls)).toHaveLength(0);
    expect(count()).toHaveValue('1');
    expect(count()).toBeValid();
    expect(sendButton()).toBeEnabled();
    expect(sendButton()).toHaveAccessibleName('Send 1 × Gul');
    await userEvent.click(sendButton());
    expect(sends(calls)).toHaveLength(1);
  });

  it('settles an emptied number on one when the keyboard leaves the field', async () => {
    stub();
    renderApp(<GiftPicker open onClose={() => undefined} chat={dm} people={[rojda]} onSent={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: /Gul/ }));
    await userEvent.clear(count());
    expect(sendButton()).toBeDisabled();
    await userEvent.tab();
    expect(count()).toHaveValue('1');
    expect(more()).toHaveFocus();
    expect(sendButton()).toBeEnabled();
  });
});
