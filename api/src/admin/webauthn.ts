import { createHash, createPublicKey, timingSafeEqual, verify as verifySignature, type KeyObject } from 'node:crypto';
import { CborError, decodeCbor, decodeCborPrefix, type CborKey, type CborValue } from './cbor.js';

/**
 * Checking passkeys (Web Authentication, Level 3) for staff sign-in: the options the console hands the browser, and
 * the checks on what comes back. A passkey signs the console's own address into every answer, so a look-alike site
 * that relays a sign-in gets an answer the server refuses; that is why staff move from codes to passkeys.
 *
 * Every answer must come from the console's origin, name the console's relying-party id, carry a challenge this server
 * issued, and show that the person unlocked the passkey (user verification), not only touched it. Attestation is not
 * asked for: who made the authenticator matters less here than that the key is the one registered. Keys are stored as
 * SPKI DER so signatures are checked with the platform's own crypto.
 */

/** COSE algorithm numbers this server accepts, in the order the browser should prefer them. */
export const COSE_ES256 = -7;
export const COSE_EDDSA = -8;
export const COSE_RS256 = -257;
export const ACCEPTED_ALGORITHMS = [COSE_ES256, COSE_EDDSA, COSE_RS256] as const;

/** How long the browser may take before giving up on an answer, in milliseconds. */
export const CEREMONY_TIMEOUT_MS = 5 * 60_000;

/** Who the passkeys belong to: the console's host as the id, and the origins its answers may come from. */
export interface RelyingParty {
  id: string;
  name: string;
  origins: readonly string[];
}

/** Why an answer was refused, for the security log; the person is told only that it did not work. */
export class WebAuthnError extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}

const FLAG_USER_PRESENT = 0x01;
const FLAG_USER_VERIFIED = 0x04;
const FLAG_BACKUP_ELIGIBLE = 0x08;
const FLAG_BACKED_UP = 0x10;
const FLAG_ATTESTED_DATA = 0x40;

/** The longest credential id the spec allows. */
const MAX_CREDENTIAL_ID_BYTES = 1023;

export const toBase64Url = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');

/** Bytes from a base64url string sent by the browser; anything else is refused. */
export function fromBase64Url(value: unknown, what: string): Buffer {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]*$/.test(value)) throw new WebAuthnError(`${what} is not base64url`);
  return Buffer.from(value, 'base64url');
}

const sha256 = (data: Uint8Array): Buffer => createHash('sha256').update(data).digest();

function sameBytes(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

/** What the browser sends back from `navigator.credentials.create`, as JSON. */
export interface RegistrationAnswer {
  id: string;
  rawId: string;
  type: string;
  response: { clientDataJSON: string; attestationObject: string; transports?: string[] };
}

/** What the browser sends back from `navigator.credentials.get`, as JSON. */
export interface AssertionAnswer {
  id: string;
  rawId: string;
  type: string;
  response: { clientDataJSON: string; authenticatorData: string; signature: string; userHandle?: string | null };
}

/** A passkey as kept after registration. */
export interface RegisteredPasskey {
  credentialId: string;
  publicKey: Buffer;
  algorithm: number;
  signCount: number;
  aaguid: string | null;
  backupEligible: boolean;
  backedUp: boolean;
  transports: string[];
}

/** The options for `navigator.credentials.create`, binary fields in base64url for the console to turn back into bytes. */
export function registrationOptions(
  rp: RelyingParty,
  user: { handle: Buffer; name: string; displayName: string },
  challenge: string,
  exclude: { credentialId: string; transports: string[] }[],
): Record<string, unknown> {
  return {
    rp: { id: rp.id, name: rp.name },
    user: { id: toBase64Url(user.handle), name: user.name, displayName: user.displayName },
    challenge,
    pubKeyCredParams: ACCEPTED_ALGORITHMS.map((alg) => ({ type: 'public-key', alg })),
    timeout: CEREMONY_TIMEOUT_MS,
    // A passkey the person already has here is refused by the browser itself, so a second tap never replaces the first.
    excludeCredentials: exclude.map((c) => ({ type: 'public-key', id: c.credentialId, transports: c.transports })),
    authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
    attestation: 'none',
  };
}

/** The options for `navigator.credentials.get`; no list lets the browser offer any passkey kept for this site. */
export function assertionOptions(rp: RelyingParty, challenge: string, allow: { credentialId: string; transports: string[] }[]): Record<string, unknown> {
  return {
    rpId: rp.id,
    challenge,
    timeout: CEREMONY_TIMEOUT_MS,
    userVerification: 'required',
    allowCredentials: allow.map((c) => ({ type: 'public-key', id: c.credentialId, transports: c.transports })),
  };
}

interface ClientData {
  challenge: string;
}

/** The browser's own record of the ceremony: its kind, this server's challenge, and the page it ran on. */
function checkClientData(rp: RelyingParty, raw: Buffer, type: 'webauthn.create' | 'webauthn.get'): ClientData {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new WebAuthnError('client data is not JSON');
  }
  if (data.type !== type) throw new WebAuthnError('wrong ceremony type');
  if (typeof data.challenge !== 'string' || !/^[A-Za-z0-9_-]{16,}$/.test(data.challenge)) throw new WebAuthnError('no challenge');
  if (typeof data.origin !== 'string' || !rp.origins.includes(data.origin)) throw new WebAuthnError('wrong origin');
  // An answer made inside another site's frame is not the console's own, whatever its origin says.
  if (data.crossOrigin === true) throw new WebAuthnError('made in a cross-origin frame');
  return { challenge: data.challenge };
}

/** The challenge the browser signed, read from its client data so the server can look up which one it issued. */
export function challengeOf(clientDataJSON: unknown): string | null {
  try {
    const data = JSON.parse(fromBase64Url(clientDataJSON, 'client data').toString('utf8')) as Record<string, unknown>;
    return typeof data.challenge === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(data.challenge) ? data.challenge : null;
  } catch {
    return null;
  }
}

interface AuthData {
  flags: number;
  signCount: number;
  credential: { aaguid: string | null; id: Buffer; key: Map<CborKey, CborValue> } | null;
}

/** The authenticator's data: whose site, what the person did, the counter, and on registration the new key. */
function parseAuthData(rp: RelyingParty, data: Buffer): AuthData {
  if (data.length < 37) throw new WebAuthnError('authenticator data too short');
  if (!sameBytes(data.subarray(0, 32), sha256(Buffer.from(rp.id, 'utf8')))) throw new WebAuthnError('wrong relying party');
  const flags = data.readUInt8(32);
  if (!(flags & FLAG_USER_PRESENT)) throw new WebAuthnError('user not present');
  if (!(flags & FLAG_USER_VERIFIED)) throw new WebAuthnError('user not verified');
  const signCount = data.readUInt32BE(33);
  if (!(flags & FLAG_ATTESTED_DATA)) return { flags, signCount, credential: null };
  if (data.length < 55) throw new WebAuthnError('attested credential data too short');
  const aaguidBytes = data.subarray(37, 53);
  const idLength = data.readUInt16BE(53);
  if (idLength === 0 || idLength > MAX_CREDENTIAL_ID_BYTES || 55 + idLength > data.length) throw new WebAuthnError('bad credential id length');
  const id = Buffer.from(data.subarray(55, 55 + idLength));
  let key: CborValue;
  try {
    key = decodeCborPrefix(data, 55 + idLength).value;
  } catch (err) {
    throw new WebAuthnError(err instanceof CborError ? `credential key: ${err.message}` : 'credential key unreadable');
  }
  if (!(key instanceof Map)) throw new WebAuthnError('credential key is not a map');
  const aaguid = aaguidBytes.every((b) => b === 0) ? null : formatUuid(aaguidBytes);
  return { flags, signCount, credential: { aaguid, id, key } };
}

function formatUuid(bytes: Buffer): string {
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function bytesField(key: Map<CborKey, CborValue>, label: number, length?: number): Buffer {
  const value = key.get(label);
  if (!Buffer.isBuffer(value) || (length !== undefined && value.length !== length)) throw new WebAuthnError('credential key field missing or wrong size');
  return value;
}

/** A COSE public key as a key object the platform can verify with, refusing anything this server did not offer. */
export function coseToKey(key: Map<CborKey, CborValue>): { key: KeyObject; algorithm: number } {
  const kty = key.get(1);
  const alg = key.get(3);
  if (typeof alg !== 'number' || !(ACCEPTED_ALGORITHMS as readonly number[]).includes(alg)) throw new WebAuthnError('algorithm not accepted');
  try {
    if (alg === COSE_ES256) {
      if (kty !== 2 || key.get(-1) !== 1) throw new WebAuthnError('ES256 key must be EC2 on P-256');
      const jwk = { kty: 'EC', crv: 'P-256', x: bytesField(key, -2, 32).toString('base64url'), y: bytesField(key, -3, 32).toString('base64url') };
      return { key: createPublicKey({ key: jwk, format: 'jwk' }), algorithm: alg };
    }
    if (alg === COSE_EDDSA) {
      if (kty !== 1 || key.get(-1) !== 6) throw new WebAuthnError('EdDSA key must be OKP on Ed25519');
      const jwk = { kty: 'OKP', crv: 'Ed25519', x: bytesField(key, -2, 32).toString('base64url') };
      return { key: createPublicKey({ key: jwk, format: 'jwk' }), algorithm: alg };
    }
    if (kty !== 3) throw new WebAuthnError('RS256 key must be RSA');
    const n = bytesField(key, -1);
    const e = bytesField(key, -2);
    if (n.length < 256) throw new WebAuthnError('RSA key shorter than 2048 bits');
    const jwk = { kty: 'RSA', n: n.toString('base64url'), e: e.toString('base64url') };
    return { key: createPublicKey({ key: jwk, format: 'jwk' }), algorithm: alg };
  } catch (err) {
    if (err instanceof WebAuthnError) throw err;
    throw new WebAuthnError('credential key is not a valid public key');
  }
}

/** Check a registration answer against the challenge this server issued; returns the passkey to keep. */
export function verifyRegistration(rp: RelyingParty, expectedChallenge: string, answer: RegistrationAnswer): RegisteredPasskey {
  if (answer.type !== 'public-key') throw new WebAuthnError('not a public-key credential');
  const clientData = checkClientData(rp, fromBase64Url(answer.response.clientDataJSON, 'client data'), 'webauthn.create');
  if (!sameBytes(Buffer.from(clientData.challenge), Buffer.from(expectedChallenge))) throw new WebAuthnError('challenge does not match');

  let attestation: CborValue;
  try {
    attestation = decodeCbor(fromBase64Url(answer.response.attestationObject, 'attestation'));
  } catch (err) {
    if (err instanceof WebAuthnError) throw err;
    throw new WebAuthnError('attestation unreadable');
  }
  if (!(attestation instanceof Map)) throw new WebAuthnError('attestation is not a map');
  const authDataBytes = attestation.get('authData');
  if (!Buffer.isBuffer(authDataBytes)) throw new WebAuthnError('no authenticator data');
  const authData = parseAuthData(rp, authDataBytes);
  if (!authData.credential) throw new WebAuthnError('no new credential in the answer');

  const rawId = fromBase64Url(answer.rawId, 'credential id');
  if (!sameBytes(rawId, authData.credential.id)) throw new WebAuthnError('credential id does not match');
  const { key, algorithm } = coseToKey(authData.credential.key);
  const transports = (answer.response.transports ?? []).filter((t) => typeof t === 'string' && /^[a-z-]{1,24}$/.test(t)).slice(0, 8);
  return {
    credentialId: toBase64Url(rawId),
    publicKey: key.export({ type: 'spki', format: 'der' }),
    algorithm,
    signCount: authData.signCount,
    aaguid: authData.credential.aaguid,
    backupEligible: (authData.flags & FLAG_BACKUP_ELIGIBLE) !== 0,
    backedUp: (authData.flags & FLAG_BACKED_UP) !== 0,
    transports,
  };
}

/** Check a sign-in answer from a kept passkey; returns the new counter and whether the passkey is now synced. */
export function verifyAssertion(
  rp: RelyingParty,
  expectedChallenge: string,
  passkey: { credentialId: string; publicKey: Buffer; algorithm: number; signCount: number; userHandle: Buffer },
  answer: AssertionAnswer,
): { signCount: number; backedUp: boolean } {
  if (answer.type !== 'public-key') throw new WebAuthnError('not a public-key credential');
  if (!sameBytes(fromBase64Url(answer.rawId, 'credential id'), fromBase64Url(passkey.credentialId, 'stored credential id'))) {
    throw new WebAuthnError('answer is for another passkey');
  }
  const clientDataRaw = fromBase64Url(answer.response.clientDataJSON, 'client data');
  const clientData = checkClientData(rp, clientDataRaw, 'webauthn.get');
  if (!sameBytes(Buffer.from(clientData.challenge), Buffer.from(expectedChallenge))) throw new WebAuthnError('challenge does not match');
  const authDataBytes = fromBase64Url(answer.response.authenticatorData, 'authenticator data');
  const authData = parseAuthData(rp, authDataBytes);
  // A passkey that names its account must name the one it was made for.
  if (answer.response.userHandle && !sameBytes(fromBase64Url(answer.response.userHandle, 'user handle'), passkey.userHandle)) {
    throw new WebAuthnError('user handle does not match');
  }

  const signed = Buffer.concat([authDataBytes, sha256(clientDataRaw)]);
  const signature = fromBase64Url(answer.response.signature, 'signature');
  const key = createPublicKey({ key: passkey.publicKey, format: 'der', type: 'spki' });
  let ok: boolean;
  try {
    if (passkey.algorithm === COSE_EDDSA) ok = verifySignature(null, signed, key, signature);
    else if (passkey.algorithm === COSE_ES256) ok = verifySignature('sha256', signed, { key, dsaEncoding: 'der' }, signature);
    else if (passkey.algorithm === COSE_RS256) ok = verifySignature('sha256', signed, key, signature);
    else throw new WebAuthnError('stored algorithm not accepted');
  } catch (err) {
    if (err instanceof WebAuthnError) throw err;
    ok = false;
  }
  if (!ok) throw new WebAuthnError('signature does not verify');

  // Synced passkeys always say 0. A counter that once moved and now fails to climb means the key was copied.
  if ((authData.signCount !== 0 || passkey.signCount !== 0) && authData.signCount <= passkey.signCount) {
    throw new WebAuthnError('signature counter went backwards');
  }
  return { signCount: authData.signCount, backedUp: (authData.flags & FLAG_BACKED_UP) !== 0 };
}
