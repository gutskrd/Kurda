import { createVerify, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { AppleStore, APPLE_API_HOSTS, appleIapKey, appleState, appleTransactionIdOf, jwsPayload, type AppleIapKey } from './apple.js';
import { loadConfig } from '../config/env.js';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const KEY: AppleIapKey = {
  issuerId: 'issuer-1',
  keyId: 'KEY123',
  privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  bundleId: 'app.hevalo.mobile',
};

/** A JWS as Apple's API returns one; only its payload is read, since it arrives over Apple's own TLS. */
const jws = (payload: unknown): string =>
  `${Buffer.from('{"alg":"ES256"}').toString('base64url')}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.c2ln`;

const pack = (over: Record<string, unknown> = {}) => ({
  transactionId: '2000000123',
  originalTransactionId: '2000000123',
  bundleId: 'app.hevalo.mobile',
  productId: 'app.hevalo.zer.500',
  type: 'Consumable',
  quantity: 1,
  appAccountToken: '11111111-2222-4333-8444-555555555555',
  ...over,
});

const plan = (over: Record<string, unknown> = {}) => ({
  transactionId: '2000000900',
  originalTransactionId: '2000000800',
  bundleId: 'app.hevalo.mobile',
  productId: 'app.hevalo.plus.yearly',
  type: 'Auto-Renewable Subscription',
  expiresDate: Date.parse('2027-12-01T00:00:00Z'),
  ...over,
});

type Routes = Record<string, { status: number; body?: unknown }>;

/** Apple's API answering from `routes` by environment and path; anything else is not found. */
function apple(routes: Routes) {
  const fetch = vi.fn(async (input: string | URL | Request, _init?: RequestInit) => {
    const url = String(input);
    const env = url.startsWith(APPLE_API_HOSTS.sandbox) ? 'sandbox' : 'production';
    const path = url.replace(APPLE_API_HOSTS[env], '');
    const hit = routes[`${env} ${path}`] ?? { status: 404, body: { errorCode: 4040010 } };
    return new Response(JSON.stringify(hit.body ?? {}), { status: hit.status });
  });
  return { store: new AppleStore(KEY, { fetch: fetch as unknown as typeof globalThis.fetch }), fetch };
}

describe('the App Store client', () => {
  it('signs its requests with the In-App Purchase key, for this app only', () => {
    const token = new AppleStore(KEY).token(Date.parse('2026-12-01T00:00:00Z'));
    const [header, payload, signature] = token.split('.');
    expect(JSON.parse(Buffer.from(header!, 'base64url').toString())).toEqual({ alg: 'ES256', kid: 'KEY123', typ: 'JWT' });
    expect(JSON.parse(Buffer.from(payload!, 'base64url').toString())).toMatchObject({ iss: 'issuer-1', aud: 'appstoreconnect-v1', bid: 'app.hevalo.mobile' });
    const ok = createVerify('SHA256').update(`${header}.${payload}`).verify({ key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature!, 'base64url'));
    expect(ok).toBe(true);
  });

  it('reads the key from the configuration only when all of it is there', () => {
    expect(appleIapKey(loadConfig({ APPLE_IAP_ISSUER_ID: 'i', APPLE_IAP_KEY_ID: 'k' }))).toBeNull();
    const key = appleIapKey(loadConfig({ APPLE_IAP_ISSUER_ID: 'i', APPLE_IAP_KEY_ID: 'k', APPLE_IAP_PRIVATE_KEY: 'a\\nb' }));
    expect(key).toEqual({ issuerId: 'i', keyId: 'k', privateKey: 'a\nb', bundleId: 'app.hevalo.mobile' });
  });

  it('finds the transaction id in what the app sends, and nothing else', () => {
    expect(appleTransactionIdOf('2000000123')).toBe('2000000123');
    expect(appleTransactionIdOf(jws({ transactionId: '2000000456' }))).toBe('2000000456');
    expect(appleTransactionIdOf(jws({ transactionId: '../admin' }))).toBeNull();
    expect(appleTransactionIdOf('not a receipt')).toBeNull();
    expect(jwsPayload('a.b')).toBeNull();
  });

  it('verifies a pack with Apple, whatever the app’s copy of the receipt says', async () => {
    const { store, fetch } = apple({ 'production /inApps/v1/transactions/2000000123': { status: 200, body: { signedTransactionInfo: jws(pack()) } } });
    // the app's copy claims a dearer pack; Apple's answer is what counts
    const r = await store.verify(jws(pack({ productId: 'app.hevalo.zer.6500' })), 'app.hevalo.zer.500');
    expect(r).toMatchObject({
      valid: true,
      transactionId: '2000000123',
      productId: 'app.hevalo.zer.500',
      environment: 'production',
      accountToken: '11111111-2222-4333-8444-555555555555',
      quantity: 1,
    });
    expect(r.subscription).toBeUndefined();
    expect(fetch.mock.calls[0]![1]).toMatchObject({ headers: { authorization: expect.stringMatching(/^Bearer /) } });
  });

  it('asks the sandbox when production does not know a transaction, as for a build under review', async () => {
    const { store } = apple({ 'sandbox /inApps/v1/transactions/2000000123': { status: 200, body: { signedTransactionInfo: jws(pack()) } } });
    expect(await store.verify('2000000123', 'app.hevalo.zer.500')).toMatchObject({ valid: true, environment: 'sandbox' });
  });

  it('refuses a transaction for another product, another app or one Apple does not know', async () => {
    const answer = (tx: unknown) => ({ 'production /inApps/v1/transactions/2000000123': { status: 200, body: { signedTransactionInfo: jws(tx) } } });
    expect((await apple(answer(pack())).store.verify('2000000123', 'app.hevalo.zer.6500')).valid).toBe(false);
    expect((await apple(answer(pack({ bundleId: 'com.example.other' }))).store.verify('2000000123', 'app.hevalo.zer.500')).valid).toBe(false);
    expect((await apple({}).store.verify('2000000123', 'app.hevalo.zer.500')).valid).toBe(false);
  });

  it('says when Apple cannot be asked, so the app keeps the purchase and tries again', async () => {
    const { store } = apple({ 'production /inApps/v1/transactions/2000000123': { status: 500 } });
    await expect(store.verify('2000000123', 'app.hevalo.zer.500')).rejects.toMatchObject({ code: 'STORE_UNAVAILABLE', statusCode: 503 });
  });

  it('reads a subscription’s state and end from its latest transaction', async () => {
    const renewed = plan({ transactionId: '2000000999', expiresDate: Date.parse('2028-12-01T00:00:00Z') });
    const { store } = apple({
      'production /inApps/v1/transactions/2000000900': { status: 200, body: { signedTransactionInfo: jws(plan()) } },
      'production /inApps/v1/subscriptions/2000000800': {
        status: 200,
        body: { data: [{ lastTransactions: [{ originalTransactionId: '2000000800', status: 1, signedTransactionInfo: jws(renewed), signedRenewalInfo: jws({ autoRenewStatus: 1 }) }] }] },
      },
    });
    const r = await store.verify('2000000900', 'app.hevalo.plus.yearly');
    expect(r.subscription).toEqual({
      key: '2000000800',
      productId: 'app.hevalo.plus.yearly',
      state: 'active',
      expiresAt: new Date('2028-12-01T00:00:00Z'),
      autoRenews: true,
      trial: false,
    });
  });

  it('says when the period running now is a free trial', async () => {
    const answer = (over: Record<string, unknown>) =>
      apple({
        'production /inApps/v1/transactions/2000000900': { status: 200, body: { signedTransactionInfo: jws(plan()) } },
        'production /inApps/v1/subscriptions/2000000800': {
          status: 200,
          body: { data: [{ lastTransactions: [{ originalTransactionId: '2000000800', status: 1, signedTransactionInfo: jws(plan(over)) }] }] },
        },
      }).store.verify('2000000900', 'app.hevalo.plus.yearly');
    expect((await answer({ offerType: 1, offerDiscountType: 'FREE_TRIAL', price: 0 })).subscription?.trial).toBe(true);
    expect((await answer({ price: 77990 })).subscription?.trial).toBe(false);
  });

  it('maps Apple’s statuses, a grace period lasting to its own end', () => {
    expect(appleState(1, { autoRenewStatus: 1 }, {})).toBe('active');
    expect(appleState(1, { autoRenewStatus: 0 }, {})).toBe('canceled');
    expect(appleState(2, null, {})).toBe('expired');
    expect(appleState(3, null, {})).toBe('on_hold');
    expect(appleState(4, null, {})).toBe('grace');
    expect(appleState(5, null, {})).toBe('revoked');
    expect(appleState(1, null, { revocationDate: 1 })).toBe('revoked');
  });

  it('turns a refund notice into a refund only when Apple’s own record shows it revoked', async () => {
    const notice = jws({ notificationType: 'REFUND', data: { bundleId: 'app.hevalo.mobile', signedTransactionInfo: jws(pack({ revocationDate: 1 })) } });
    const route = (tx: unknown) => ({ 'production /inApps/v1/transactions/2000000123': { status: 200, body: { signedTransactionInfo: jws(tx) } } });
    expect(await apple(route(pack({ revocationDate: Date.now() }))).store.notification(notice)).toEqual([
      { kind: 'refund', platform: 'apple', transactionId: '2000000123' },
    ]);
    // a forged notice about a purchase Apple still counts as paid moves nothing
    expect(await apple(route(pack())).store.notification(notice)).toEqual([]);
  });

  it('ignores a notice for another app, or one that is not a notice', async () => {
    const other = jws({ data: { bundleId: 'com.example.other', signedTransactionInfo: jws(pack()) } });
    const { store, fetch } = apple({});
    expect(await store.notification(other)).toEqual([]);
    expect(await store.notification('nonsense')).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('refreshes a subscription from a renewal notice', async () => {
    const notice = jws({ notificationType: 'DID_RENEW', data: { bundleId: 'app.hevalo.mobile', signedTransactionInfo: jws(plan()) } });
    const { store } = apple({
      'production /inApps/v1/transactions/2000000900': { status: 200, body: { signedTransactionInfo: jws(plan()) } },
      'production /inApps/v1/subscriptions/2000000800': {
        status: 200,
        body: { data: [{ lastTransactions: [{ originalTransactionId: '2000000800', status: 4, signedTransactionInfo: jws(plan()), signedRenewalInfo: jws({ autoRenewStatus: 1, gracePeriodExpiresDate: Date.parse('2027-12-17T00:00:00Z') }) }] }] },
      },
    });
    const [event] = await store.notification(notice);
    expect(event).toMatchObject({ kind: 'subscription', platform: 'apple', receipt: { subscription: { key: '2000000800', state: 'grace', expiresAt: new Date('2027-12-17T00:00:00Z') } } });
  });
});
