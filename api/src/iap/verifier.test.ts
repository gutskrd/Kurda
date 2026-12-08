import { describe, expect, it } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { assertProductionVerifier, createReceiptVerifier, StoreReceiptVerifier, StubReceiptVerifier, UnavailableReceiptVerifier } from './verifier.js';
import { loadConfig } from '../config/env.js';

const v = new StubReceiptVerifier();

// production config needs a JWT_SECRET; everything else defaults
const cfg = (env: Record<string, string | undefined>) => loadConfig(env);
const PROD = { NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(32) };

describe('StubReceiptVerifier', () => {
  it('accepts a well-formed receipt and carries its fields through', async () => {
    const r = await v.verify('apple', JSON.stringify({ transactionId: 't1', environment: 'production' }), 'zer_400');
    expect(r).toEqual({
      valid: true,
      transactionId: 't1',
      productId: 'zer_400',
      environment: 'production',
      ownershipType: 'purchased',
    });
  });

  it('defaults the environment to sandbox', async () => {
    const r = await v.verify('google', JSON.stringify({ transactionId: 't2' }), 'zer_400');
    expect(r.environment).toBe('sandbox');
  });

  it('rejects receipts with no transaction id or an explicit invalid flag', async () => {
    expect((await v.verify('apple', JSON.stringify({ environment: 'production' }), 'p')).valid).toBe(false);
    expect((await v.verify('apple', JSON.stringify({ transactionId: 't', valid: false }), 'p')).valid).toBe(false);
  });

  it('rejects malformed tokens', async () => {
    expect((await v.verify('apple', 'not-json', 'p')).valid).toBe(false);
  });

  it('describes a subscription when the token gives it an end', async () => {
    const r = await v.verify('google', JSON.stringify({ transactionId: 't3', expiresAt: '2027-01-01T00:00:00Z', state: 'grace', key: 'sub-1' }), 'app.hevalo.plus.monthly');
    expect(r.subscription).toEqual({
      key: 'sub-1',
      productId: 'app.hevalo.plus.monthly',
      state: 'grace',
      expiresAt: new Date('2027-01-01T00:00:00Z'),
      autoRenews: true,
      trial: false,
      replaces: null,
    });
  });
});

const APPLE_KEY = {
  APPLE_IAP_ISSUER_ID: 'issuer',
  APPLE_IAP_KEY_ID: 'KEY123',
  APPLE_IAP_PRIVATE_KEY: generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
};

describe('the store verifiers', () => {
  it('boot production with the stores it has credentials for, refusing receipts from any other', async () => {
    const verifier = createReceiptVerifier(cfg({ ...PROD, ...APPLE_KEY }));
    expect(verifier).toBeInstanceOf(StoreReceiptVerifier);
    expect((verifier as StoreReceiptVerifier).stores.apple).toBeTruthy();
    await expect(verifier.verify('google', 'token', 'app.hevalo.zer.100')).rejects.toMatchObject({ code: 'IAP_UNAVAILABLE', statusCode: 503 });
  });

  it('stay off while purchases are switched off, credentials or not', () => {
    const off = createReceiptVerifier(cfg({ ...PROD, ...APPLE_KEY, IAP_PURCHASES_OFF: 'true' }));
    expect(off).toBeInstanceOf(UnavailableReceiptVerifier);
    expect(off.sells?.('apple')).toBe(false);
  });

  it('say which stores they sell for, so the App Store can open before Google Play', () => {
    const verifier = createReceiptVerifier(cfg({ ...PROD, ...APPLE_KEY }));
    expect(verifier.sells?.('apple')).toBe(true);
    expect(verifier.sells?.('google')).toBe(false);
  });

  it('are used outside production when their credentials are set, to buy against the stores’ test environments', () => {
    expect(createReceiptVerifier(cfg({ NODE_ENV: 'development', ...APPLE_KEY }))).toBeInstanceOf(StoreReceiptVerifier);
  });
});

describe('createReceiptVerifier', () => {
  it('uses the stub outside production', () => {
    expect(createReceiptVerifier(cfg({ NODE_ENV: 'development' }))).toBeInstanceOf(StubReceiptVerifier);
    expect(createReceiptVerifier(cfg({ NODE_ENV: 'test' }))).toBeInstanceOf(StubReceiptVerifier);
  });

  it('hard-errors in production without a real verifier (default — protects the live store)', () => {
    expect(() => createReceiptVerifier(cfg(PROD))).toThrow(/no production receipt verifier/);
  });

  it('lets production boot without store credentials — but never with the stub', () => {
    const verifier = createReceiptVerifier(cfg({ ...PROD, IAP_PURCHASES_OFF: 'true' }));
    expect(verifier).toBeInstanceOf(UnavailableReceiptVerifier);
    expect(verifier).not.toBeInstanceOf(StubReceiptVerifier);
    // any other value keeps the hard error
    expect(() => createReceiptVerifier(cfg({ ...PROD, IAP_PURCHASES_OFF: 'false' }))).toThrow(/no production receipt verifier/);
  });

  it('reads the stub-named flag in production as purchases off, never as the stub', () => {
    // The old name boots, with the verifier that refuses every receipt.
    expect(createReceiptVerifier(cfg({ ...PROD, IAP_ALLOW_STUB: 'true' }))).toBeInstanceOf(UnavailableReceiptVerifier);
    expect(createReceiptVerifier(cfg({ ...PROD, IAP_ALLOW_STUB: 'true', IAP_PURCHASES_OFF: 'true' }))).toBeInstanceOf(UnavailableReceiptVerifier);
    // 'false' requests nothing: without the new flag, production still refuses to start.
    expect(() => createReceiptVerifier(cfg({ ...PROD, IAP_ALLOW_STUB: 'false' }))).toThrow(/IAP_PURCHASES_OFF=true/);
    // outside production the stub is what runs anyway, and the flag changes nothing
    expect(createReceiptVerifier(cfg({ NODE_ENV: 'development', IAP_ALLOW_STUB: 'true' }))).toBeInstanceOf(StubReceiptVerifier);
  });

  it('stops a production boot that is handed a stub verifier from anywhere', () => {
    const prod = cfg({ ...PROD, IAP_PURCHASES_OFF: 'true' });
    expect(() => assertProductionVerifier(prod, new StubReceiptVerifier())).toThrow(/must never run in production/);
    // the refusing verifier passes, and so does anything outside production
    const refusing = new UnavailableReceiptVerifier();
    expect(assertProductionVerifier(prod, refusing)).toBe(refusing);
    const stub = new StubReceiptVerifier();
    expect(assertProductionVerifier(cfg({ NODE_ENV: 'test' }), stub)).toBe(stub);
  });

  /**
   * Why the stub must never verify in production: every field it returns comes from the token, so a caller writes
   * their own receipt, `environment: 'production'` included, which is what the sandbox check tests.
   */
  it('shows what the stub would have accepted in production', async () => {
    const forged = JSON.stringify({ transactionId: 'i-made-this-up', environment: 'production' });
    const receipt = await new StubReceiptVerifier().verify('apple', forged, 'zer_2200');

    expect(receipt.valid).toBe(true);
    expect(receipt.transactionId).toBe('i-made-this-up');
    // and past the "never accept sandbox receipts on the live store" check
    expect(receipt.environment).toBe('production');
  });

  it('refuses every receipt, rather than answering for a store it cannot reach', async () => {
    const verifier = new UnavailableReceiptVerifier();
    await expect(verifier.verify()).rejects.toMatchObject({ code: 'IAP_UNAVAILABLE', statusCode: 503 });
  });
});
