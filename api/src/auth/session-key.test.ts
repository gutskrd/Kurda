import { beforeAll, describe, expect, it, vi } from 'vitest';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { TestSessionKey } from '../test/session-key-kit.js';
import { keyProblem, PROOF_WINDOW_SECONDS, readProof, refreshKey, type ProofStore } from './session-key.js';

const TOKEN = 'an.access.token';

/** A Redis that knows only SET NX. */
const store = (): ProofStore & { keys: Set<string> } => {
  const keys = new Set<string>();
  return { keys, set: async (key) => (keys.has(key) ? null : (keys.add(key), 'OK')) };
};

describe('a proof of a console session’s key', () => {
  let key: TestSessionKey;
  beforeAll(async () => {
    key = await TestSessionKey.make();
  });

  const request = (dpop: string | undefined, method = 'GET', url = '/admin/session') => ({ method, url, headers: { dpop }, log: { warn: vi.fn() } }) as never;

  it('names the key that signed it, whatever the query and the host', async () => {
    const proof = await key.prove('GET', '/admin/users?q=a', { accessToken: TOKEN });
    expect(await readProof(proof, { method: 'GET', path: '/admin/users?q=b', accessToken: TOKEN })).toMatchObject({ ok: true, thumbprint: key.thumbprint });
  });

  it('holds for one method, one path and one token only', async () => {
    const proof = await key.prove('GET', '/admin/session', { accessToken: TOKEN });
    const invalid = { ok: false, problem: 'invalid' };
    expect(await readProof(proof, { method: 'POST', path: '/admin/session', accessToken: TOKEN })).toEqual(invalid);
    expect(await readProof(proof, { method: 'GET', path: '/admin/users', accessToken: TOKEN })).toEqual(invalid);
    expect(await readProof(proof, { method: 'GET', path: '/admin/session', accessToken: 'another.token' })).toEqual(invalid);
  });

  it('is refused when it names no token on a call that carries one', async () => {
    const proof = await key.prove('GET', '/admin/session');
    expect(await readProof(proof, { method: 'GET', path: '/admin/session', accessToken: TOKEN })).toEqual({ ok: false, problem: 'invalid' });
  });

  it('is refused when another key signed it, or it is another kind of token', async () => {
    const other = await TestSessionKey.make();
    const at = { method: 'GET', path: '/admin/session', accessToken: TOKEN };
    expect(await readProof(await other.prove('GET', at.path, { accessToken: TOKEN, jwk: key.jwk }), at)).toEqual({ ok: false, problem: 'invalid' });
    expect(await readProof(await key.prove('GET', at.path, { accessToken: TOKEN, type: 'JWT' }), at)).toEqual({ ok: false, problem: 'invalid' });
    expect(await readProof('not a proof', at)).toEqual({ ok: false, problem: 'invalid' });
    expect(await readProof(['a', 'b'], at)).toEqual({ ok: false, problem: 'invalid' });
    expect(await readProof(undefined, at)).toEqual({ ok: false, problem: 'missing' });
  });

  it('is refused when it carries its private key or uses another algorithm', async () => {
    const at = { method: 'GET', path: '/admin/session' };
    const claims = { htm: 'GET', htu: 'https://api.test/admin/session', jti: 'a-proof-id-long-enough' };
    const es = await generateKeyPair('ES256', { extractable: true });
    const leaked = await new SignJWT(claims)
      .setProtectedHeader({ alg: 'ES256', typ: 'dpop+jwt', jwk: await exportJWK(es.privateKey) })
      .setIssuedAt()
      .sign(es.privateKey);
    const ed = await generateKeyPair('EdDSA');
    const otherAlgorithm = await new SignJWT(claims)
      .setProtectedHeader({ alg: 'EdDSA', typ: 'dpop+jwt', jwk: await exportJWK(ed.publicKey) })
      .setIssuedAt()
      .sign(ed.privateKey);
    for (const proof of [leaked, otherAlgorithm]) expect(await readProof(proof, at)).toEqual({ ok: false, problem: 'invalid' });
  });

  it('is stale a minute from the server’s clock, either way, and a sign-in may leave its moment unchecked', async () => {
    const at = { method: 'POST', path: '/admin/auth/login' };
    for (const skew of [PROOF_WINDOW_SECONDS + 5, -PROOF_WINDOW_SECONDS - 5]) {
      const proof = await key.prove('POST', at.path, { skew });
      expect(await readProof(proof, at)).toEqual({ ok: false, problem: 'stale' });
      expect(await readProof(proof, { ...at, now: null })).toMatchObject({ ok: true });
    }
    expect(await readProof(await key.prove('POST', at.path, { skew: 50 }), at)).toMatchObject({ ok: true });
  });

  it('is taken once', async () => {
    const seen = store();
    const proof = await key.prove('GET', '/admin/session', { accessToken: TOKEN });
    expect(await keyProblem(request(proof), key.thumbprint, TOKEN, seen)).toBeNull();
    expect(await keyProblem(request(proof), key.thumbprint, TOKEN, seen)).toBe('used');
    expect(await keyProblem(request(await key.prove('GET', '/admin/session', { accessToken: TOKEN })), key.thumbprint, TOKEN, seen)).toBeNull();
  });

  it('does not let another key’s proof use up an id', async () => {
    const seen = store();
    const other = await TestSessionKey.make();
    const id = 'the-same-proof-id';
    expect(await keyProblem(request(await other.prove('GET', '/admin/session', { accessToken: TOKEN, id })), key.thumbprint, TOKEN, seen)).toBe('invalid');
    expect(seen.keys.size).toBe(0);
    expect(await keyProblem(request(await key.prove('GET', '/admin/session', { accessToken: TOKEN, id })), key.thumbprint, TOKEN, seen)).toBeNull();
  });

  it('still wants the key, and lets its holder through, while Redis is away', async () => {
    const down: ProofStore = { set: () => Promise.reject(new Error('down')) };
    for (const away of [down, null]) {
      expect(await keyProblem(request(await key.prove('GET', '/admin/session', { accessToken: TOKEN })), key.thumbprint, TOKEN, away)).toBeNull();
      expect(await keyProblem(request(undefined), key.thumbprint, TOKEN, away)).toBe('missing');
    }
  });

  it('tells a refresh with no proof from one whose proof does not hold', async () => {
    expect(await refreshKey(request(undefined, 'POST', '/auth/refresh'))).toBeNull();
    expect(await refreshKey(request(await key.prove('POST', '/auth/refresh'), 'POST', '/auth/refresh'))).toBe(key.thumbprint);
    await expect(refreshKey(request(await key.prove('POST', '/auth/refresh', { skew: 600 }), 'POST', '/auth/refresh'))).rejects.toMatchObject({
      code: 'SESSION_PROOF_REQUIRED',
      details: { now: expect.any(Number) },
    });
  });
});
