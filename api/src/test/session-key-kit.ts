import { createHash, randomUUID } from 'node:crypto';
import { calculateJwkThumbprint, exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';

/** What a test may set in a proof to make it wrong. */
export interface ProofParts {
  accessToken?: string;
  /** seconds this browser's clock is off */
  skew?: number;
  id?: string;
  type?: string;
  /** the public key named in the proof, when it is not the one that signs it */
  jwk?: JWK;
}

/** A console session's key made in software for tests: it signs proofs the way the console does (admin/src/sessionKey.ts). */
export class TestSessionKey {
  private constructor(
    private readonly privateKey: CryptoKey,
    readonly jwk: JWK,
    readonly thumbprint: string,
  ) {}

  static async make(): Promise<TestSessionKey> {
    const { privateKey, publicKey } = await generateKeyPair('ES256');
    const jwk = await exportJWK(publicKey);
    return new TestSessionKey(privateKey, jwk, await calculateJwkThumbprint(jwk));
  }

  prove(method: string, path: string, parts: ProofParts = {}): Promise<string> {
    return new SignJWT({
      htm: method,
      htu: `https://api.test${path.split('?')[0]}`,
      ...(parts.accessToken === undefined ? {} : { ath: createHash('sha256').update(parts.accessToken).digest('base64url') }),
    })
      .setProtectedHeader({ alg: 'ES256', typ: parts.type ?? 'dpop+jwt', jwk: parts.jwk ?? this.jwk })
      .setJti(parts.id ?? randomUUID())
      .setIssuedAt(Math.floor(Date.now() / 1000) + (parts.skew ?? 0))
      .sign(this.privateKey);
  }
}
