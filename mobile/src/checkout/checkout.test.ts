import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
import type { PlusMembershipView } from '@kurda/shared';
import { fakeClient, fail, ok } from '../reports/testing/auth';
import { Checkout, PACK_IDS, PLAN_IDS } from './checkout';
import type { PhoneStore, StoreFailure, StorePurchase, StoreProduct } from './store';

const TOKEN = '11111111-2222-4333-8444-555555555555';
const NOT_MEMBER: PlusMembershipView = { member: false, until: null, via: null, subscription: null };
const MEMBER: PlusMembershipView = {
  member: true,
  until: '2027-12-01T00:00:00.000Z',
  via: 'store',
  subscription: { plan: 'yearly', productId: 'app.hevalo.plus.yearly', platform: 'apple', state: 'active', autoRenews: true, expiresAt: '2027-12-01T00:00:00.000Z' },
};

const product = (id: string, price: string): StoreProduct => ({ id, price, amount: null, currency: 'EUR', kind: id.includes('.zer.') ? 'pack' : 'plan', introPrice: null, offerToken: null });
const purchase = (productId: string, token = `tok-${productId}`, pending = false): StorePurchase => ({ productId, token, pending, raw: { productId } });

/** A phone store that lists every product, records what it is asked, and hands purchases to the checkout on cue. */
function fakeStore(held: StorePurchase[] = []) {
  let deliver: (p: StorePurchase) => void = () => undefined;
  let refuse: (f: StoreFailure, id: string | null) => void = () => undefined;
  const store = {
    platform: 'apple' as const,
    connect: vi.fn(async () => true),
    products: vi.fn(async (packs: readonly string[], plans: readonly string[]) => [...packs, ...plans].map((id) => product(id, `€${id.length}`))),
    buy: vi.fn(async () => undefined),
    listen: vi.fn((onPurchase: (p: StorePurchase) => void, onFailure: (f: StoreFailure, id: string | null) => void) => {
      deliver = onPurchase;
      refuse = onFailure;
      return () => undefined;
    }),
    finish: vi.fn(async () => undefined),
    unfinished: vi.fn(async () => held),
    restore: vi.fn(async () => held),
    manage: vi.fn(async () => undefined),
    disconnect: vi.fn(async () => undefined),
  } satisfies PhoneStore;
  return { store, deliver: (p: StorePurchase) => deliver(p), refuse: (f: StoreFailure, id: string | null) => refuse(f, id) };
}

const zerAnswer = (zer: number, balance: number) => ok({ kind: 'zer', granted: true, duplicate: false, held: false, zer, balance });
const plusAnswer = () => ok({ kind: 'plus', plan: 'yearly', duplicate: false, membership: MEMBER });
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('the phone checkout', () => {
  it('opens nothing on the web, where nothing is sold', async () => {
    const client = fakeClient({ 'GET /iap/checkout': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER) });
    const checkout = new Checkout({ client, store: null });
    await checkout.start();
    expect(checkout.get().availability).toBe('web');
  });

  it('stays shut, without asking the store, when the server says the account may not buy', async () => {
    const { store } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout': ok({ open: false, reason: 'age' }), 'GET /me/plus': ok(NOT_MEMBER) });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    expect(checkout.get().availability).toBe('age');
    expect(store.connect).not.toHaveBeenCalled();
    await checkout.buy('app.hevalo.zer.100');
    expect(store.buy).not.toHaveBeenCalled();
  });

  it('lists every pack and plan with the store’s own prices', async () => {
    const { store } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER) });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    expect(checkout.get().availability).toBe('open');
    expect(store.products).toHaveBeenCalledWith(PACK_IDS, PLAN_IDS);
    expect(Object.keys(checkout.get().products).sort()).toEqual([...PACK_IDS, ...PLAN_IDS].sort());
  });

  it('buys a pack through the store’s sheet with the account’s token, and finishes it only once the server has it', async () => {
    const { store, deliver } = fakeStore();
    let answer: (v: unknown) => void = () => undefined;
    const client = fakeClient({
      'GET /iap/checkout': ok({ open: true, accountToken: TOKEN }),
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
      'GET /iap/checkout': ok({ open: true, accountToken: TOKEN }),
      'GET /me/plus': ok(NOT_MEMBER),
      'POST /iap/redeem': { ok: false, error: { kind: 'network', message: 'offline' } },
    });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    deliver(purchase('app.hevalo.zer.500'));
    await settle();
    expect(checkout.get().status).toEqual({ phase: 'kept', productId: 'app.hevalo.zer.500' });
    expect(store.finish).not.toHaveBeenCalled();
  });

  it('waits calmly on a payment the store has not taken yet, finishing nothing', async () => {
    const { store, deliver } = fakeStore();
    const client = fakeClient({
      'GET /iap/checkout': ok({ open: true, accountToken: TOKEN }),
      'GET /me/plus': ok(NOT_MEMBER),
      'POST /iap/redeem': fail({ code: 'PURCHASE_PENDING', status: 409 }),
    });
    const checkout = new Checkout({ client, store });
    await checkout.start();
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
      'GET /iap/checkout': ok({ open: true, accountToken: TOKEN }),
      'GET /me/plus': ok(NOT_MEMBER),
      'POST /iap/redeem': fail({ code: 'OTHER_ACCOUNT', status: 409 }),
    });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    deliver(purchase('app.hevalo.zer.100'));
    await settle();
    expect(checkout.get().status).toMatchObject({ phase: 'failed', why: 'otherAccount' });
    expect(store.finish).not.toHaveBeenCalled();
  });

  it('says nothing was bought when the sheet is closed, and how a failed sheet went', async () => {
    const { store, refuse } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER) });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.buy('app.hevalo.zer.100');
    refuse('cancelled', 'app.hevalo.zer.100');
    expect(checkout.get().status).toEqual({ phase: 'cancelled', productId: 'app.hevalo.zer.100' });
    checkout.dismiss();
    await checkout.buy('app.hevalo.zer.100');
    refuse('network', 'app.hevalo.zer.100');
    expect(checkout.get().status).toMatchObject({ phase: 'failed', why: 'network' });
  });

  it('makes a plan’s buyer a member, acknowledging the subscription only after the server', async () => {
    const { store, deliver } = fakeStore();
    const onMembership = vi.fn();
    const client = fakeClient({ 'GET /iap/checkout': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER), 'POST /iap/redeem': plusAnswer() });
    const checkout = new Checkout({ client, store, onMembership });
    await checkout.start();
    await checkout.buy('app.hevalo.plus.yearly');
    deliver(purchase('app.hevalo.plus.yearly'));
    await settle();
    expect(store.finish).toHaveBeenCalledWith(expect.objectContaining({ productId: 'app.hevalo.plus.yearly' }), false);
    expect(checkout.get().membership).toEqual(MEMBER);
    expect(onMembership).toHaveBeenCalled();
  });

  it('lands a purchase left unfinished last time as it starts, without speaking over the screen', async () => {
    const { store } = fakeStore([purchase('app.hevalo.zer.500'), purchase('com.example.other')]);
    const client = fakeClient({ 'GET /iap/checkout': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER), 'POST /iap/redeem': zerAnswer(500, 500) });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    expect(client.calls.filter((c) => c.path === '/iap/redeem')).toHaveLength(1);
    expect(store.finish).toHaveBeenCalledTimes(1);
    expect(checkout.get()).toMatchObject({ balance: 500, status: { phase: 'idle' } });
  });

  it('restores what the store holds, and says how many came back', async () => {
    const { store } = fakeStore([purchase('app.hevalo.plus.yearly')]);
    store.unfinished.mockResolvedValue([]);
    const client = fakeClient({ 'GET /iap/checkout': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(MEMBER), 'POST /iap/redeem': plusAnswer() });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.restore();
    expect(store.restore).toHaveBeenCalled();
    expect(checkout.get().status).toEqual({ phase: 'restored', count: 1 });
  });

  it('restores instead when the store says a plan is already this phone’s', async () => {
    const { store, refuse } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER) });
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
    const client = fakeClient({ 'GET /iap/checkout': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(MEMBER) });
    const checkout = new Checkout({ client, store });
    await checkout.start();
    await checkout.manage();
    expect(store.manage).toHaveBeenCalledWith('app.hevalo.plus.yearly');
  });

  it('goes no further once stopped, so a signed-out account never listens', async () => {
    const { store } = fakeStore();
    const client = fakeClient({ 'GET /iap/checkout': ok({ open: true, accountToken: TOKEN }), 'GET /me/plus': ok(NOT_MEMBER) });
    const checkout = new Checkout({ client, store });
    const started = checkout.start();
    await checkout.stop();
    await started;
    expect(store.listen).not.toHaveBeenCalled();
    expect(store.disconnect).toHaveBeenCalled();
  });
});
