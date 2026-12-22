// @vitest-environment jsdom
/** The console's half of a session bound to a key: the proofs it signs, and what the API client does with them. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KeptKey } from './keyStore';
import { failure, fakeApi, json, on, type Call } from './test/fetch';

/** The browser's database, in memory; `refuses` is one that keeps nothing. */
const kept = new Map<string, KeptKey>();
let refuses = false;
vi.mock('./keyStore', () => ({
  keepKey: async (key: KeptKey, olderThan: number) => {
    if (refuses) return false;
    for (const old of kept.values()) if (old.madeAt < olderThan) kept.delete(old.id);
    kept.set(key.id, key);
    return true;
  },
  findKey: async (id: string) => kept.get(id) ?? null,
  dropKey: async (id: string) => void kept.delete(id),
}));

// Node's own Web Crypto, since this page's stand-in has none; the console has no types for Node, so the name is a value.
const cryptoName = 'node:crypto';
const { webcrypto } = (await import(/* @vite-ignore */ cryptoName)) as { webcrypto: Crypto };

const text = (part: string): string => atob(part.replace(/-/g, '+').replace(/_/g, '/'));
const bytes = (part: string): Uint8Array<ArrayBuffer> => Uint8Array.from(text(part), (c) => c.charCodeAt(0));
async function sha256(value: string): Promise<string> {
  const hash = new Uint8Array(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  return btoa(String.fromCharCode(...hash)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// The one thing the client takes from the shared package, whose whole catalogue would otherwise load again for each test.
vi.mock('@kurda/shared', () => ({ isPlainPath: () => true }));

type Client = typeof import('./api');
type Keys = typeof import('./sessionKey');
let client: Client;
let keys: Keys;
let reload: ReturnType<typeof vi.fn>;

/** The page opened anew: storage and the database stay, memory does not. */
async function open(): Promise<void> {
  vi.resetModules();
  client = await import('./api');
  keys = await import('./sessionKey');
}

beforeEach(async () => {
  reload = vi.fn();
  vi.stubGlobal('location', { ...window.location, href: 'http://admin.test/', reload, hash: '' });
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('indexedDB', {});
  kept.clear();
  refuses = false;
  localStorage.clear();
  sessionStorage.clear();
  await open();
});

afterEach(() => vi.unstubAllGlobals());

interface Proof {
  header: { typ: string; alg: string; jwk: JsonWebKey };
  claims: { jti: string; htm: string; htu: string; iat: number; ath?: string };
}

/** A proof taken apart, after checking that the key it names signed it. */
async function readProof(proof: string): Promise<Proof> {
  const [header, claims, signature] = proof.split('.') as [string, string, string];
  const parse = (part: string) => JSON.parse(text(part));
  const jwk = parse(header).jwk as JsonWebKey;
  const key = await webcrypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify']);
  const signed = await webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes(signature), new TextEncoder().encode(`${header}.${claims}`));
  expect(signed).toBe(true);
  return { header: parse(header), claims: parse(claims) };
}

const now = (): number => Math.floor(Date.now() / 1000);

describe('a session’s key', () => {
  it('signs a proof for one request, and never gives its private half away', async () => {
    const id = (await keys.makeSessionKey())!;
    const { header, claims } = await readProof((await keys.signProof(id, 'GET', 'http://api.test/admin/users?q=a', 'tok'))!);
    expect(header).toEqual({ typ: 'dpop+jwt', alg: 'ES256', jwk: { crv: 'P-256', kty: 'EC', x: expect.any(String), y: expect.any(String) } });
    expect(claims).toMatchObject({ htm: 'GET', htu: 'http://api.test/admin/users', ath: await sha256('tok') });
    expect(Math.abs(claims.iat - now())).toBeLessThan(3);

    const { crv, kty, x, y } = header.jwk;
    expect(id).toBe(await sha256(JSON.stringify({ crv, kty, x, y })));
    const { privateKey } = kept.get(id)!.pair;
    expect(privateKey.extractable).toBe(false);
    await expect(webcrypto.subtle.exportKey('jwk', privateKey)).rejects.toThrow();
  });

  it('is not made where the browser cannot keep one', async () => {
    refuses = true;
    expect(await keys.makeSessionKey()).toBeNull();
    vi.stubGlobal('indexedDB', undefined);
    expect(await keys.makeSessionKey()).toBeNull();
  });

  it('is gone from the browser once the session is', async () => {
    const id = (await keys.makeSessionKey())!;
    client.setToken('tok', true, 'ref', id);
    client.setToken(null);
    expect(kept.size).toBe(0);
    expect(await keys.signProof(id, 'GET', 'http://api.test/')).toBeNull();
  });
});

describe('calls of a session bound to a key', () => {
  async function signedIn(): Promise<string> {
    const id = (await keys.makeSessionKey())!;
    client.setToken('tok', true, 'ref', id);
    return id;
  }

  it('carry a new proof each, also after the page is opened again', async () => {
    await signedIn();
    const { calls } = fakeApi(on('GET', '/admin/audit', json({})));
    await client.api('/admin/audit');
    await open();
    await client.api('/admin/audit');
    const proofs = await Promise.all(calls.map((c) => readProof(c.headers.dpop!)));
    expect(proofs.map((p) => p.claims.htm)).toEqual(['GET', 'GET']);
    expect(new Set(proofs.map((p) => p.claims.jti)).size).toBe(2);
    expect(proofs[0]!.header.jwk).toEqual(proofs[1]!.header.jwk);
  });

  it('are made once more by the server’s time when this device’s clock is wrong', async () => {
    await signedIn();
    const serverTime = now() + 5_000;
    let refused = 0;
    const { calls } = fakeApi(
      on('POST', '/admin/recovery-codes', (call: Call) => {
        const claims = JSON.parse(text(call.headers.dpop!.split('.')[1]!)) as { iat: number };
        if (Math.abs(claims.iat - serverTime) < 60) return json({ codes: ['A'] });
        refused += 1;
        return failure(401, 'SESSION_PROOF_REQUIRED', 'no', { now: serverTime });
      }),
    );
    await expect(client.api('/admin/recovery-codes', { method: 'POST' })).resolves.toEqual({ codes: ['A'] });
    await client.api('/admin/recovery-codes', { method: 'POST' });
    // the clock is learned once, and the session is neither renewed nor ended over it
    expect(refused).toBe(1);
    expect(calls).toHaveLength(3);
    expect(reload).not.toHaveBeenCalled();
  });

  it('renew with a proof of their own, and stay bound', async () => {
    const id = await signedIn();
    const { calls } = fakeApi(
      on('GET', '/admin/audit', (call: Call) => (call.headers.authorization === 'Bearer tok-2' ? json({}) : failure(401, 'UNAUTHORIZED', 'expired'))),
      on('POST', '/auth/refresh', json({ accessToken: 'tok-2', refreshToken: 'ref-2' })),
    );
    await client.api('/admin/audit');
    const renewal = await readProof(calls.find((c) => c.path === '/auth/refresh')!.headers.dpop!);
    expect(renewal.claims).toMatchObject({ htm: 'POST', htu: expect.stringMatching(/\/auth\/refresh$/) });
    expect(renewal.claims.ath).toBeUndefined();
    const last = await readProof(calls.at(-1)!.headers.dpop!);
    expect(last.claims.ath).toBe(await sha256('tok-2'));
    expect(kept.has(id)).toBe(true);
  });

  it('are not sent once the key is gone: the session ends here instead of its token going out bare', async () => {
    await signedIn();
    kept.clear();
    await open();
    const { calls } = fakeApi(on('GET', '/admin/audit', json({})));
    await expect(client.api('/admin/audit')).rejects.toMatchObject({ status: 401 });
    expect(calls).toEqual([]);
    expect(client.getToken()).toBeNull();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('send no proof when the session has no key', async () => {
    client.setToken('tok');
    const { calls } = fakeApi(on('GET', '/admin/audit', json({})));
    await client.api('/admin/audit');
    expect(calls[0]!.headers.dpop).toBeUndefined();
  });
});
