/**
 * The key a console session is bound to. The browser makes it at sign-in and lets this page sign with it, but gives its
 * bytes to nobody, so a session token copied out of the browser opens nothing anywhere else: the server wants a fresh
 * signature with every request (api/src/auth/session-key.ts, RFC 9449).
 */
import { dropKey, findKey, keepKey } from './keyStore';

const ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256' } as const;
/** Longer than any console session lasts, so signing in here never takes another tab's key away. */
const KEPT_FOR_MS = 24 * 3_600_000;

/** Keys in use, so that signing a request does not read the database. */
const inUse = new Map<string, Promise<CryptoKeyPair | null>>();
/** How far this device's clock is behind the server's, in seconds, once a refusal has said so. */
let clockOffset = 0;

function base64url(bytes: ArrayBuffer | Uint8Array): string {
  let text = '';
  for (const byte of new Uint8Array(bytes)) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const utf8 = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text);
const sha256 = async (text: string): Promise<string> => base64url(await crypto.subtle.digest('SHA-256', utf8(text)));

async function publicJwk(pair: CryptoKeyPair): Promise<{ crv: string; kty: string; x: string; y: string }> {
  const { crv, kty, x, y } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return { crv: crv!, kty: kty!, x: x!, y: y! };
}

/** A new key for the session about to open, or null in a browser that cannot make or keep one. Its id is its RFC 7638 thumbprint. */
export async function makeSessionKey(): Promise<string | null> {
  if (typeof indexedDB === 'undefined' || !globalThis.crypto?.subtle) return null;
  try {
    const pair = await crypto.subtle.generateKey(ALGORITHM, false, ['sign', 'verify']);
    const id = await sha256(JSON.stringify(await publicJwk(pair)));
    const now = Date.now();
    if (!(await keepKey({ id, pair, madeAt: now }, now - KEPT_FOR_MS))) return null;
    inUse.set(id, Promise.resolve(pair));
    return id;
  } catch {
    return null;
  }
}

function keyOf(id: string): Promise<CryptoKeyPair | null> {
  const known = inUse.get(id);
  if (known) return known;
  const found = findKey(id).then((kept) => {
    // Not cached when missing, so a database that was busy is asked again.
    if (!kept) inUse.delete(id);
    return kept?.pair ?? null;
  });
  inUse.set(id, found);
  return found;
}

export function forgetSessionKey(id: string): void {
  inUse.delete(id);
  void dropKey(id);
}

/** The server's time, as a refused proof is answered with it. */
export function setServerTime(seconds: number): void {
  clockOffset = seconds - Math.floor(Date.now() / 1000);
}

/** A proof for one request (`url` absolute or not), or null when the key is no longer in this browser. */
export async function signProof(id: string, method: string, url: string, accessToken?: string): Promise<string | null> {
  const pair = await keyOf(id);
  if (!pair) return null;
  const target = new URL(url, location.href);
  const header = { typ: 'dpop+jwt', alg: 'ES256', jwk: await publicJwk(pair) };
  const claims = {
    jti: base64url(crypto.getRandomValues(new Uint8Array(16))),
    htm: method,
    htu: target.origin + target.pathname,
    iat: Math.floor(Date.now() / 1000) + clockOffset,
    ...(accessToken === undefined ? {} : { ath: await sha256(accessToken) }),
  };
  const body = `${base64url(utf8(JSON.stringify(header)))}.${base64url(utf8(JSON.stringify(claims)))}`;
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, utf8(body));
  return `${body}.${base64url(signature)}`;
}
