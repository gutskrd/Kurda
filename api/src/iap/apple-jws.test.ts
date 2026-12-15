import { X509Certificate } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { APPLE_ROOT_G3_SHA256, verifiedAppleJws } from './apple-jws.js';
import { appleChain } from '../test/apple-chain.js';

const chain = appleChain();
const tx = { transactionId: '2000000123', bundleId: 'app.hevalo.mobile', signedDate: Date.parse('2026-12-01T00:00:00Z') };
const as = (fingerprint: string) => ({ rootFingerprint: fingerprint });
const parts = (jws: string) => jws.split('.') as [string, string, string];
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

describe('Apple’s signed transactions', () => {
  it('reads a payload signed by a chain ending in the pinned root', () => {
    expect(verifiedAppleJws(chain.sign(tx), as(chain.rootFingerprint))).toEqual(tx);
  });

  it('pins Apple’s own root unless told otherwise, so any other chain is refused', () => {
    expect(APPLE_ROOT_G3_SHA256).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    expect(verifiedAppleJws(chain.sign(tx))).toBeNull();
    expect(verifiedAppleJws(appleChain().sign(tx), as(chain.rootFingerprint))).toBeNull();
  });

  it('refuses a payload changed after signing, or a signature that is not the leaf’s', () => {
    const [head, , signature] = parts(chain.sign(tx));
    expect(verifiedAppleJws(`${head}.${encode({ ...tx, transactionId: '2000000999' })}.${signature}`, as(chain.rootFingerprint))).toBeNull();
    const [, otherBody, otherSignature] = parts(appleChain().sign(tx));
    expect(verifiedAppleJws(`${head}.${otherBody}.${otherSignature}`, as(chain.rootFingerprint))).toBeNull();
    expect(verifiedAppleJws(`${head}.${encode(tx)}.`, as(chain.rootFingerprint))).toBeNull();
  });

  it('refuses a leaf without Apple’s App Store marker', () => {
    const plain = appleChain({ leafMarker: false });
    expect(verifiedAppleJws(plain.sign(tx), as(plain.rootFingerprint))).toBeNull();
  });

  it('judges the certificates at the time the payload was signed', () => {
    const short = appleChain({ from: new Date('2026-01-01T00:00:00Z'), to: new Date('2026-06-01T00:00:00Z') });
    const pin = as(short.rootFingerprint);
    expect(verifiedAppleJws(short.sign({ ...tx, signedDate: Date.parse('2026-03-01T00:00:00Z') }), pin)).not.toBeNull();
    expect(verifiedAppleJws(short.sign({ ...tx, signedDate: Date.parse('2026-07-01T00:00:00Z') }), pin)).toBeNull();
    // without a signing date, the time now decides
    expect(verifiedAppleJws(short.sign({ transactionId: '1' }), { ...pin, now: Date.parse('2026-03-01T00:00:00Z') })).not.toBeNull();
    expect(verifiedAppleJws(short.sign({ transactionId: '1' }), { ...pin, now: Date.parse('2026-07-01T00:00:00Z') })).toBeNull();
  });

  it('refuses another algorithm, a short or missing chain, and anything that is not a JWS', () => {
    const [head, body, signature] = parts(chain.sign(tx));
    const header = JSON.parse(Buffer.from(head, 'base64url').toString()) as { alg: string; x5c: string[] };
    const pin = as(chain.rootFingerprint);
    expect(verifiedAppleJws(`${encode({ ...header, alg: 'none' })}.${body}.${signature}`, pin)).toBeNull();
    expect(verifiedAppleJws(`${encode({ ...header, x5c: header.x5c.slice(0, 2) })}.${body}.${signature}`, pin)).toBeNull();
    expect(verifiedAppleJws(`${encode({ alg: 'ES256' })}.${body}.${signature}`, pin)).toBeNull();
    // the leaf passed off as the intermediate breaks the chain
    expect(verifiedAppleJws(`${encode({ ...header, x5c: [header.x5c[0], header.x5c[0], header.x5c[2]] })}.${body}.${signature}`, pin)).toBeNull();
    expect(verifiedAppleJws('2000000123', pin)).toBeNull();
    expect(verifiedAppleJws('a.b.c', pin)).toBeNull();
    expect(new X509Certificate(Buffer.from(header.x5c[2]!, 'base64')).fingerprint256).toBe(chain.rootFingerprint);
  });
});
