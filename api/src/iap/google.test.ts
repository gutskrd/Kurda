import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { GooglePlay, PLAY_API, PLAY_TOKEN_URL, playServiceAccount, playTransactionId } from './google.js';
import { loadConfig } from '../config/env.js';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const ACCOUNT = { clientEmail: 'play@example.iam.test', privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
const APP = `${PLAY_API}/app.hevalo.mobile`;

type Routes = Record<string, { status: number; body?: unknown }>;

/** Play answering from `routes` by path under the app, with a working sign-in; anything else is not found. */
function play(routes: Routes) {
  const fetch = vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    if (url === PLAY_TOKEN_URL) return new Response(JSON.stringify({ access_token: 'play-token', expires_in: 3600 }), { status: 200 });
    const hit = routes[url.replace(APP, '')] ?? { status: 404 };
    return new Response(JSON.stringify(hit.body ?? {}), { status: hit.status });
  });
  return { store: new GooglePlay(ACCOUNT, 'app.hevalo.mobile', { fetch: fetch as unknown as typeof globalThis.fetch }), fetch };
}

const PACK = '/purchases/products/app.hevalo.zer.1100/tokens/tok-1';
const SUB = '/purchases/subscriptionsv2/tokens/sub-1';

const subscription = (over: Record<string, unknown> = {}) => ({
  subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
  latestOrderId: 'GPA.1111-2222-3333-44444..1',
  externalAccountIdentifiers: { obfuscatedExternalAccountId: '11111111-2222-4333-8444-555555555555' },
  lineItems: [{ productId: 'app.hevalo.plus.monthly', expiryTime: '2027-01-01T00:00:00Z', autoRenewingPlan: { autoRenewEnabled: true } }],
  ...over,
});

const notice = (body: unknown) => Buffer.from(JSON.stringify({ packageName: 'app.hevalo.mobile', eventTimeMillis: String(Date.now()), ...(body as object) })).toString('base64');

describe('the Google Play client', () => {
  it('reads its service account from the JSON key, as is or base64-encoded', () => {
    const json = JSON.stringify({ client_email: 'a@b.test', private_key: 'x\\ny' });
    expect(playServiceAccount(loadConfig({}))).toBeNull();
    expect(playServiceAccount(loadConfig({ GOOGLE_PLAY_SERVICE_ACCOUNT: json }))).toEqual({ clientEmail: 'a@b.test', privateKey: 'x\ny' });
    expect(playServiceAccount(loadConfig({ GOOGLE_PLAY_SERVICE_ACCOUNT: Buffer.from(json).toString('base64') }))?.clientEmail).toBe('a@b.test');
    expect(() => playServiceAccount(loadConfig({ GOOGLE_PLAY_SERVICE_ACCOUNT: '{"nope":1}' }))).toThrow(/client_email/);
  });

  it('names a purchase by its order, or by its token’s hash when it has none', () => {
    expect(playTransactionId('GPA.1', 'tok')).toBe('GPA.1');
    expect(playTransactionId(undefined, 'tok')).toMatch(/^token:[0-9a-f]{48}$/);
  });

  it('verifies a pack with Play, signed in once for many reads', async () => {
    const { store, fetch } = play({ [PACK]: { status: 200, body: { purchaseState: 0, orderId: 'GPA.9', obfuscatedExternalAccountId: 'acct', quantity: 1 } } });
    const first = await store.verify('tok-1', 'app.hevalo.zer.1100');
    expect(first).toMatchObject({ valid: true, transactionId: 'GPA.9', environment: 'production', accountToken: 'acct', quantity: 1 });
    expect(first.pending).toBeUndefined();
    await store.verify('tok-1', 'app.hevalo.zer.1100');
    expect(fetch.mock.calls.filter(([url]) => String(url) === PLAY_TOKEN_URL)).toHaveLength(1);
  });

  it('marks a payment that waits, a test purchase, and refuses a cancelled or unknown one', async () => {
    const answer = (body: unknown) => play({ [PACK]: { status: 200, body } }).store.verify('tok-1', 'app.hevalo.zer.1100');
    expect(await answer({ purchaseState: 2, orderId: 'GPA.9' })).toMatchObject({ valid: true, pending: true });
    expect(await answer({ purchaseState: 0, orderId: 'GPA.9', purchaseType: 0 })).toMatchObject({ valid: true, environment: 'sandbox' });
    expect((await answer({ purchaseState: 1, orderId: 'GPA.9' })).valid).toBe(false);
    expect((await play({}).store.verify('tok-1', 'app.hevalo.zer.1100')).valid).toBe(false);
  });

  it('marks a pack Play refunded in full as revoked, and counts only what is still paid for', async () => {
    const answer = (body: unknown) => play({ [PACK]: { status: 200, body } }).store.verify('tok-1', 'app.hevalo.zer.1100');
    // a refund leaves the purchase as purchased at Play; what is still refundable is what is still paid for
    expect(await answer({ purchaseState: 0, orderId: 'GPA.9', quantity: 1, refundableQuantity: 0 })).toMatchObject({ valid: true, revoked: true });
    expect(await answer({ purchaseState: 0, orderId: 'GPA.9', quantity: 3, refundableQuantity: 1 })).toMatchObject({ quantity: 1 });
    const whole = await answer({ purchaseState: 0, orderId: 'GPA.9', quantity: 2, refundableQuantity: 2 });
    expect(whole).toMatchObject({ quantity: 2 });
    expect(whole.revoked).toBeUndefined();
    expect(await answer({ purchaseState: 0, orderId: 'GPA.9', quantity: 2 })).toMatchObject({ quantity: 2 });
  });

  it('says when Play cannot be asked', async () => {
    await expect(play({ [PACK]: { status: 503 } }).store.verify('tok-1', 'app.hevalo.zer.1100')).rejects.toMatchObject({ code: 'STORE_UNAVAILABLE' });
  });

  it('reads a subscription’s state, end and renewal, and the token it took over from', async () => {
    const { store } = play({ [SUB]: { status: 200, body: subscription({ linkedPurchaseToken: 'sub-0' }) } });
    const r = await store.verify('sub-1', 'app.hevalo.plus.monthly');
    expect(r).toMatchObject({ valid: true, transactionId: 'GPA.1111-2222-3333-44444..1', accountToken: '11111111-2222-4333-8444-555555555555' });
    expect(r.subscription).toEqual({
      key: 'sub-1',
      productId: 'app.hevalo.plus.monthly',
      state: 'active',
      expiresAt: new Date('2027-01-01T00:00:00Z'),
      autoRenews: true,
      trial: false,
      replaces: 'sub-0',
    });
  });

  it('keeps a cancelled subscription to its end, and gives a held or paused one nothing', async () => {
    const state = async (subscriptionState: string) =>
      (await play({ [SUB]: { status: 200, body: subscription({ subscriptionState }) } }).store.verify('sub-1', 'app.hevalo.plus.monthly')).subscription?.state;
    expect(await state('SUBSCRIPTION_STATE_CANCELED')).toBe('canceled');
    expect(await state('SUBSCRIPTION_STATE_IN_GRACE_PERIOD')).toBe('grace');
    expect(await state('SUBSCRIPTION_STATE_ON_HOLD')).toBe('on_hold');
    expect(await state('SUBSCRIPTION_STATE_PAUSED')).toBe('on_hold');
    expect(await state('SUBSCRIPTION_STATE_EXPIRED')).toBe('expired');
  });

  it('says when the period running now is a free trial', async () => {
    const item = { productId: 'app.hevalo.plus.monthly', expiryTime: '2027-01-01T00:00:00Z', autoRenewingPlan: { autoRenewEnabled: true } };
    const trial = (offerPhase: object) => play({ [SUB]: { status: 200, body: subscription({ lineItems: [{ ...item, offerPhase }] }) } }).store;
    expect((await trial({ freeTrial: {} }).verify('sub-1', 'app.hevalo.plus.monthly')).subscription?.trial).toBe(true);
    expect((await trial({ basePrice: {} }).verify('sub-1', 'app.hevalo.plus.monthly')).subscription?.trial).toBe(false);
  });

  it('refuses a subscription token for a plan it is not', async () => {
    const { store } = play({ [SUB]: { status: 200, body: subscription() } });
    expect((await store.verify('sub-1', 'app.hevalo.plus.yearly')).valid).toBe(false);
  });

  it('refreshes a subscription from its real-time notice', async () => {
    const { store } = play({ [SUB]: { status: 200, body: subscription({ subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED' }) } });
    const [event] = await store.notification(notice({ subscriptionNotification: { notificationType: 13, purchaseToken: 'sub-1' } }));
    expect(event).toMatchObject({ kind: 'subscription', platform: 'google', receipt: { subscription: { key: 'sub-1', state: 'expired' } } });
  });

  it('counts a voided pack as refunded only once Play lists it as voided', async () => {
    const voidedNotice = notice({ voidedPurchaseNotification: { purchaseToken: 'tok-1', orderId: 'GPA.9', productType: 2 } });
    const withList = (purchases: unknown[]) => {
      const { store, fetch } = play({});
      fetch.mockImplementation(async (input: string | URL | Request) => {
        const url = String(input);
        if (url === PLAY_TOKEN_URL) return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), { status: 200 });
        if (url.startsWith(`${APP}/purchases/voidedpurchases?`)) return new Response(JSON.stringify({ voidedPurchases: purchases }), { status: 200 });
        return new Response('{}', { status: 404 });
      });
      return store;
    };
    expect(await withList([{ purchaseToken: 'tok-1', orderId: 'GPA.9' }]).notification(voidedNotice)).toEqual([
      { kind: 'refund', platform: 'google', transactionId: 'GPA.9' },
    ]);
    expect(await withList([{ purchaseToken: 'someone-else', orderId: 'GPA.8' }]).notification(voidedNotice)).toEqual([]);
  });

  it('ignores a notice for another app or one it cannot read', async () => {
    const { store, fetch } = play({});
    expect(await store.notification(Buffer.from(JSON.stringify({ packageName: 'com.example.other', subscriptionNotification: { purchaseToken: 'x' } })).toString('base64'))).toEqual([]);
    expect(await store.notification('***')).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });
});
