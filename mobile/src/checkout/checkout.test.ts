import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
import type { PlusMembershipView } from '@kurda/shared';
import { fakeClient, fail, ok } from '../reports/testing/auth';
import { Checkout, GIFT_IDS, PACK_IDS, PLAN_IDS, periodEnd } from './checkout';
import type { PhoneStore, StoreFailure, StorePurchase, StoreProduct } from './store';

const TOKEN = '11111111-2222-4333-8444-555555555555';
const NOT_MEMBER: PlusMembershipView = { member: false, until: null, via: null, subscription: null };
const MEMBER: PlusMembershipView = {
  member: true,
  until: '2027-12-01T00:00:00.000Z',
  via: 'store',
  subscription: { plan: 'yearly', productId: 'app.hevalo.plus.yearly', platform: 'apple', state: 'active', autoRenews: true, expiresAt: '2027-12-01T00:00:00.000Z' },
};

const product = (id: string, price: string): StoreProduct => ({
  id,
  price,
  amount: null,
  currency: 'EUR',
  kind: id.includes('.zer.') ? 'pack' : id.includes('.gift.') ? 'gift' : 'plan',
  intro: null,
  offerToken: null,
});
const purchase = (productId: string, token = `tok-${productId}`, pending = false, settled = false): StorePurchase => ({ productId, token, pending, settled, raw: { productId } });

/** A phone store that lists every product, records what it is asked, and hands purchases to the checkout on cue. */
function fakeStore(held: StorePurchase[] = []) {
  let deliver: (p: StorePurchase) => void = () => undefined;
  let refuse: (f: StoreFailure, id: string | null) => void = () => undefined;
  const store = {
    platform: 'apple' as const,
    codes: true,
    connect: vi.fn(async () => true),
    products: vi.fn(async (packs: readonly string[], plans: readonly string[], gifts: readonly string[]) => [...packs, ...plans, ...gifts].map((id) => product(id, `€${id.length}`))),
    buy: vi.fn(async () => undefined),
    listen: vi.fn((onPurchase: (p: StorePurchase) => void, onFailure: (f: StoreFailure, id: string | null) => void) => {
      deliver = onPurchase;
      refuse = onFailure;
      return () => undefined;
    }),
    finish: vi.fn(async () => undefined),
    unfinished: vi.fn(async () => held),
    restore: vi.fn(async () => held),
    redeemCode: vi.fn(async () => undefined),
    manage: vi.fn(async () => undefined),
    disconnect: vi.fn(async () => undefined),
  } satisfies PhoneStore;
  return { store, deliver: (p: StorePurchase) => deliver(p), refuse: (f: StoreFailure, id: string | null) => refuse(f, id) };
}

const zerAnswer = (zer: number, balance: number) => ok({ kind: 'zer', granted: true, duplicate: false, held: false, zer, balance });
const plusAnswer = () => ok({ kind: 'plus', plan: 'yearly', duplicate: false, membership: MEMBER });
const giftAnswer = (gift: 'month' | 'year', duplicate = false) =>
  ok({ kind: 'plus_gift', gift, duplicate, bag: [{ sku: `plus-gift-${gift}`, name: gift === 'year' ? 'Hevalo+ · Salek' : 'Hevalo+ · Mehek', assetUrl: null, count: 1 }] });
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('the phone checkout', () => {
  it('opens nothing on the web, where nothing is sold', async () => {
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER) });
    const checkout = new Checkout({ client, store: null });
    await checkout.start();
    expect(checkout.get().availability).toBe('web');
  });

  it('stays shut, without asking the store, when the server says the account may not buy', async () => {
    const { store } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: false, reason: 'age' }), 'GET /me/plus': ok(NOT_MEMBER) });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    expect(checkout.get().availability).toBe('age');
    expect(store.connect).not.toHaveBeenCalled();
    await checkout.buy('app.hevalo.zer.100');
    expect(store.buy).not.toHaveBeenCalled();
  });

  it('names its store when it asks, and stays shut where that store does not sell yet', async () => {
    const { store } = fakeStore();
    const android = { ...store, platform: 'google' as const };
    const client = fakeClient({ 'GET /iap/checkout?platform=google': ok({ open: false, reason: 'off' }), 'GET /me/plus': ok(NOT_MEMBER) });
    const checkout = new Checkout({ client, store: android });
    await checkout.start();
    expect(checkout.get().availability).toBe('off');
    expect(android.connect).not.toHaveBeenCalled();
  });

  it('lists every pack, plan and gift with the store’s own prices', async () => {
    const { store } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER) });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    expect(checkout.get().availability).toBe('open');
    expect(store.products).toHaveBeenCalledWith(PACK_IDS, PLAN_IDS, GIFT_IDS);
    expect(GIFT_IDS).toEqual(['app.hevalo.gift.plus.month', 'app.hevalo.gift.plus.year']);
    expect(Object.keys(checkout.get().products).sort()).toEqual([...PACK_IDS, ...PLAN_IDS, ...GIFT_IDS].sort());
    expect(checkout.get().products['app.hevalo.gift.plus.year']).toMatchObject({ kind: 'gift' });
  });

  it('buys a pack through the store’s sheet with the account’s token, and finishes it only once the server has it', async () => {
    const { store, deliver } = fakeStore();
    let answer: (v: unknown) => void = () => undefined;
    const client = fakeClient({
      'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }),
      'GET /me/plus': ok(NOT_MEMBER),
      'POST /iap/redeem': () => new Promise((resolve) => (answer = resolve)) as never,
    });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.buy('app.hevalo.zer.1100');
    expect(store.buy).toHaveBeenCalledWith(expect.objectContaining({ id: 'app.hevalo.zer.1100' }), TOKEN);
    expect(checkout.get().status).toEqual({ phase: 'buying', productId: 'app.hevalo.zer.1100' });

    deliver(purchase('app.hevalo.zer.1100'));
    await settle();
    expect(checkout.get().status.phase).toBe('confirming');
    expect(client.calls.at(-1)).toMatchObject({ method: 'POST', path: '/iap/redeem', body: { platform: 'apple', productId: 'app.hevalo.zer.1100', receipt: 'tok-app.hevalo.zer.1100' } });
    expect(store.finish).not.toHaveBeenCalled();

    answer(zerAnswer(1100, 1250));
    await settle();
    expect(store.finish).toHaveBeenCalledWith(expect.objectContaining({ productId: 'app.hevalo.zer.1100' }), true);
    expect(checkout.get()).toMatchObject({ balance: 1250, status: { phase: 'done', productId: 'app.hevalo.zer.1100' } });
  });

  it('keeps a paid purchase with the store when the server cannot be reached, to land it next time', async () => {
    const { store, deliver } = fakeStore();
    const client = fakeClient({
      'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }),
      'GET /me/plus': ok(NOT_MEMBER),
      'POST /iap/redeem': { ok: false, error: { kind: 'network', message: 'offline' } },
    });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.buy('app.hevalo.zer.500');
    deliver(purchase('app.hevalo.zer.500'));
    await settle();
    expect(checkout.get().status).toEqual({ phase: 'kept', productId: 'app.hevalo.zer.500' });
    expect(store.finish).not.toHaveBeenCalled();
  });

  it('waits calmly on a payment the store has not taken yet, finishing nothing', async () => {
    const { store, deliver } = fakeStore();
    const client = fakeClient({
      'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }),
      'GET /me/plus': ok(NOT_MEMBER),
      'POST /iap/redeem': fail({ code: 'PURCHASE_PENDING', status: 409 }),
    });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.buy('app.hevalo.zer.100');
    deliver(purchase('app.hevalo.zer.100', 'waiting', true));
    await settle();
    expect(checkout.get().status).toEqual({ phase: 'pending', productId: 'app.hevalo.zer.100' });
    expect(client.calls.some((c) => c.path === '/iap/redeem')).toBe(false);
    deliver(purchase('app.hevalo.zer.100'));
    await settle();
    expect(checkout.get().status.phase).toBe('pending');
    expect(store.finish).not.toHaveBeenCalled();
  });

  it('says a purchase belongs to another account, and leaves it for that account', async () => {
    const { store, deliver } = fakeStore();
    const client = fakeClient({
      'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }),
      'GET /me/plus': ok(NOT_MEMBER),
      'POST /iap/redeem': fail({ code: 'OTHER_ACCOUNT', status: 409 }),
    });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.buy('app.hevalo.zer.100');
    deliver(purchase('app.hevalo.zer.100'));
    await settle();
    expect(checkout.get().status).toMatchObject({ phase: 'failed', why: 'otherAccount' });
    expect(store.finish).not.toHaveBeenCalled();
  });

  it('says nothing when the sheet is closed, and how a failed sheet went, with the same pack tried again on request', async () => {
    const { store, refuse } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER) });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.buy('app.hevalo.zer.100');
    refuse('cancelled', 'app.hevalo.zer.100');
    expect(checkout.get().status).toEqual({ phase: 'idle' });
    await checkout.buy('app.hevalo.zer.100');
    refuse('network', 'app.hevalo.zer.100');
    expect(checkout.get().status).toMatchObject({ phase: 'failed', why: 'network', productId: 'app.hevalo.zer.100' });
    await checkout.retry();
    expect(store.buy).toHaveBeenCalledTimes(3);
    expect(checkout.get().status).toEqual({ phase: 'buying', productId: 'app.hevalo.zer.100' });
  });

  it('starts one purchase however quickly the button is pressed twice', async () => {
    const { store } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER) });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await Promise.all([checkout.buy('app.hevalo.zer.100'), checkout.buy('app.hevalo.zer.500'), checkout.restore()]);
    expect(store.buy).toHaveBeenCalledTimes(1);
    expect(store.restore).not.toHaveBeenCalled();
  });

  it('pays no heed to a store failure that belongs to no open sheet', async () => {
    const { store, refuse } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER) });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    refuse('failed', 'app.hevalo.zer.100');
    expect(checkout.get().status).toEqual({ phase: 'idle' });
    await checkout.buy('app.hevalo.zer.500');
    refuse('failed', 'app.hevalo.zer.100');
    expect(checkout.get().status).toEqual({ phase: 'buying', productId: 'app.hevalo.zer.500' });
  });

  it('keeps a pack held for review apart from one that landed', async () => {
    const { store, deliver } = fakeStore();
    const client = fakeClient({
      'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }),
      'GET /me/plus': ok(NOT_MEMBER),
      'POST /iap/redeem': ok({ kind: 'zer', granted: false, duplicate: false, held: true, zer: 500, balance: 20 }),
    });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.buy('app.hevalo.zer.500');
    deliver(purchase('app.hevalo.zer.500'));
    await settle();
    expect(store.finish).toHaveBeenCalledWith(expect.objectContaining({ productId: 'app.hevalo.zer.500' }), true);
    expect(checkout.get().status).toMatchObject({ phase: 'done', answer: { held: true, granted: false } });
  });

  it('makes a plan’s buyer a member, acknowledging the subscription only after the server', async () => {
    const { store, deliver } = fakeStore();
    const onMembership = vi.fn();
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER), 'POST /iap/redeem': plusAnswer() });
    const checkout = new Checkout({ client, store, onMembership });
    await checkout.start();
    await checkout.buy('app.hevalo.plus.yearly');
    deliver(purchase('app.hevalo.plus.yearly'));
    await settle();
    expect(store.finish).toHaveBeenCalledWith(expect.objectContaining({ productId: 'app.hevalo.plus.yearly' }), false);
    expect(checkout.get().membership).toEqual(MEMBER);
    expect(onMembership).toHaveBeenCalled();
  });

  it('buys Hevalo+ for a friend like a pack, finishing it as used up only once it is in the gift bag', async () => {
    const { store, deliver } = fakeStore();
    let answer: (v: unknown) => void = () => undefined;
    const onMembership = vi.fn();
    const client = fakeClient({
      'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }),
      'GET /me/plus': ok(NOT_MEMBER),
      'POST /iap/redeem': () => new Promise((resolve) => (answer = resolve)) as never,
    });
    const checkout = new Checkout({ client, store, onMembership });
    await checkout.start();
    await checkout.buy('app.hevalo.gift.plus.month');
    expect(store.buy).toHaveBeenCalledWith(expect.objectContaining({ id: 'app.hevalo.gift.plus.month', kind: 'gift' }), TOKEN);

    deliver(purchase('app.hevalo.gift.plus.month'));
    await settle();
    expect(checkout.get().status.phase).toBe('confirming');
    expect(store.finish).not.toHaveBeenCalled();

    answer(giftAnswer('month'));
    await settle();
    expect(store.finish).toHaveBeenCalledWith(expect.objectContaining({ productId: 'app.hevalo.gift.plus.month' }), true);
    expect(checkout.get()).toMatchObject({ status: { phase: 'done', answer: { kind: 'plus_gift', gift: 'month' } }, giftsLanded: ['month'] });
    // the buyer's own membership is not what changed
    expect(onMembership).not.toHaveBeenCalled();
    checkout.giftsTold();
    expect(checkout.get().giftsLanded).toEqual([]);
  });

  it('lands a gift bought while the app was away as it starts, quietly, to be told of with the bag’s news', async () => {
    const { store } = fakeStore([purchase('app.hevalo.gift.plus.year')]);
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER), 'POST /iap/redeem': giftAnswer('year') });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    expect(store.finish).toHaveBeenCalledWith(expect.objectContaining({ productId: 'app.hevalo.gift.plus.year' }), true);
    expect(checkout.get()).toMatchObject({ status: { phase: 'idle' }, giftsLanded: ['year'] });
  });

  it('keeps a gift with the store while Hevalo cannot be reached, and tells of it once, however often it is redeemed', async () => {
    const { store, deliver } = fakeStore();
    let answer: 'offline' | 'new' | 'repeat' = 'offline';
    const client = fakeClient({
      'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }),
      'GET /me/plus': ok(NOT_MEMBER),
      'POST /iap/redeem': () => (answer === 'offline' ? { ok: false, error: { kind: 'network', message: 'offline' } } : giftAnswer('month', answer === 'repeat')),
    });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.buy('app.hevalo.gift.plus.month');
    deliver(purchase('app.hevalo.gift.plus.month'));
    await settle();
    expect(checkout.get().status).toEqual({ phase: 'kept', productId: 'app.hevalo.gift.plus.month' });
    expect(store.finish).not.toHaveBeenCalled();
    answer = 'new';
    deliver(purchase('app.hevalo.gift.plus.month'));
    await settle();
    expect(store.finish).toHaveBeenCalledTimes(1);
    expect(checkout.get()).toMatchObject({ status: { phase: 'done' }, giftsLanded: ['month'] });
    answer = 'repeat';
    deliver(purchase('app.hevalo.gift.plus.month'));
    await settle();
    expect(checkout.get().giftsLanded).toEqual(['month']);
  });

  it('lands a purchase kept for later as soon as the app is back online, and says so where it was told', async () => {
    const { store, deliver } = fakeStore();
    let online = false;
    const client = fakeClient({
      'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }),
      'GET /me/plus': ok(NOT_MEMBER),
      'POST /iap/redeem': () => Promise.resolve(online ? zerAnswer(500, 700) : { ok: false, error: { kind: 'network', message: 'offline' } }) as never,
    });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.buy('app.hevalo.zer.500');
    const kept = purchase('app.hevalo.zer.500');
    deliver(kept);
    await settle();
    expect(checkout.get().status).toEqual({ phase: 'kept', productId: 'app.hevalo.zer.500' });
    store.unfinished.mockResolvedValue([kept]);
    online = true;
    await checkout.wake();
    expect(store.finish).toHaveBeenCalledTimes(1);
    expect(checkout.get()).toMatchObject({ balance: 700, status: { phase: 'done', productId: 'app.hevalo.zer.500' } });
  });

  it('lands a payment the store was waiting on once it goes through, back in the foreground', async () => {
    const { store, refuse } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER), 'POST /iap/redeem': plusAnswer() });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.buy('app.hevalo.plus.yearly');
    refuse('pending', 'app.hevalo.plus.yearly');
    expect(checkout.get().status).toEqual({ phase: 'pending', productId: 'app.hevalo.plus.yearly' });
    store.unfinished.mockResolvedValue([purchase('app.hevalo.plus.yearly')]);
    await checkout.wake();
    expect(checkout.get().status).toMatchObject({ phase: 'done', productId: 'app.hevalo.plus.yearly' });
    expect(checkout.get().membership).toEqual(MEMBER);
  });

  it('asks Hevalo again once back online when it could not be reached, instead of saying buying is off', async () => {
    const { store } = fakeStore();
    let reachable = false;
    const client = fakeClient({
      'GET /iap/checkout?platform=apple': () => Promise.resolve(reachable ? ok({ open: true, accountToken: TOKEN }) : { ok: false, error: { kind: 'network', message: 'offline' } }) as never,
      'GET /me/plus': ok(NOT_MEMBER),
    });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    expect(checkout.get().availability).toBe('offline');
    reachable = true;
    await checkout.wake();
    expect(checkout.get().availability).toBe('open');
    expect(store.connect).toHaveBeenCalledTimes(1);
  });

  it('lands unfinished purchases even while the store lists no products, and leaves the ones it settled alone', async () => {
    const { store } = fakeStore([purchase('app.hevalo.zer.100'), purchase('app.hevalo.plus.yearly', 'old', false, true)]);
    store.products.mockResolvedValue([]);
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER), 'POST /iap/redeem': zerAnswer(100, 100) });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    expect(checkout.get().availability).toBe('store');
    expect(client.calls.filter((c) => c.path === '/iap/redeem').map((c) => (c.body as { productId: string }).productId)).toEqual(['app.hevalo.zer.100']);
    expect(store.listen).toHaveBeenCalledTimes(1);
  });

  it('opens the store’s sheet for an offer code, and lands what it gives like any purchase', async () => {
    const { store, deliver } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER), 'POST /iap/redeem': plusAnswer() });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    expect(checkout.get().codes).toBe(true);
    await checkout.redeemCode();
    expect(store.redeemCode).toHaveBeenCalled();
    deliver(purchase('app.hevalo.plus.monthly'));
    await settle();
    expect(checkout.get().status).toMatchObject({ phase: 'done', productId: 'app.hevalo.plus.monthly', answer: { kind: 'plus' } });
  });

  it('lands a renewal the store hands over unasked without speaking over the screen', async () => {
    const { store, deliver } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER), 'POST /iap/redeem': plusAnswer() });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    deliver(purchase('app.hevalo.plus.yearly', 'renewal'));
    await settle();
    expect(store.finish).toHaveBeenCalledTimes(1);
    expect(checkout.get()).toMatchObject({ membership: MEMBER, status: { phase: 'idle' } });
  });

  it('lands a purchase left unfinished last time as it starts, without speaking over the screen', async () => {
    const { store } = fakeStore([purchase('app.hevalo.zer.500'), purchase('com.example.other')]);
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER), 'POST /iap/redeem': zerAnswer(500, 500) });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    expect(client.calls.filter((c) => c.path === '/iap/redeem')).toHaveLength(1);
    expect(store.finish).toHaveBeenCalledTimes(1);
    expect(checkout.get()).toMatchObject({ balance: 500, status: { phase: 'idle' } });
  });

  it('restores what the store holds, and says how many came back', async () => {
    const { store } = fakeStore([purchase('app.hevalo.plus.yearly')]);
    store.unfinished.mockResolvedValue([]);
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(MEMBER), 'POST /iap/redeem': plusAnswer() });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.restore();
    expect(store.restore).toHaveBeenCalled();
    expect(checkout.get().status).toEqual({ phase: 'restored', count: 1 });
  });

  it('counts as restored only what gives something now, not a plan long ended', async () => {
    const { store } = fakeStore([purchase('app.hevalo.plus.monthly')]);
    store.unfinished.mockResolvedValue([]);
    const client = fakeClient({
      'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }),
      'GET /me/plus': ok(NOT_MEMBER),
      'POST /iap/redeem': ok({ kind: 'plus', plan: 'monthly', duplicate: false, membership: NOT_MEMBER }),
    });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.restore();
    expect(checkout.get().status).toEqual({ phase: 'restored', count: 0 });
  });

  it('restores instead when the store says a plan is already this phone’s', async () => {
    const { store, refuse } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER) });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.buy('app.hevalo.plus.monthly');
    refuse('owned', 'app.hevalo.plus.monthly');
    await settle();
    expect(store.restore).toHaveBeenCalled();
    expect(checkout.get().status).toEqual({ phase: 'restored', count: 0 });
  });

  it('opens the store’s subscription page for the subscription in use', async () => {
    const { store } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(MEMBER) });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.manage();
    expect(store.manage).toHaveBeenCalledWith('app.hevalo.plus.yearly');
  });

  it('goes no further once stopped, so a signed-out account never listens', async () => {
    const { store } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout?platform=apple': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER) });
    const checkout = new Checkout({ client, store });
    const started = checkout.start();
    await checkout.stop();
    await started;
    expect(store.listen).not.toHaveBeenCalled();
    expect(store.disconnect).toHaveBeenCalled();
  });
});

describe('when a cheaper start ends', () => {
  it('counts days, weeks, months and years from the day it begins', () => {
    const from = new Date(2026, 11, 2);
    expect(periodEnd({ unit: 'day', count: 3 }, from)).toEqual(new Date(2026, 11, 5));
    expect(periodEnd({ unit: 'week', count: 1 }, from)).toEqual(new Date(2026, 11, 9));
    expect(periodEnd({ unit: 'month', count: 1 }, from)).toEqual(new Date(2027, 0, 2));
    expect(periodEnd({ unit: 'year', count: 1 }, from)).toEqual(new Date(2027, 11, 2));
  });
});
