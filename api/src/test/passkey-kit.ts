import { createHash, generateKeyPairSync, randomBytes, sign as signWith, type KeyObject } from 'node:crypto';
import { COSE_EDDSA, COSE_ES256, COSE_RS256 } from '../admin/webauthn.js';

/**
 * A passkey made in software for tests: it answers the server's options the way a phone's passkey does, so the
 * checks in admin/webauthn.ts and the staff sign-in routes can be run end to end without a browser.
 */

type Encodable = number | string | Buffer | Encodable[] | Map<number | string, Encodable> | boolean;

function head(major: number, n: number): Buffer {
  if (n < 24) return Buffer.from([(major << 5) | n]);
  if (n < 0x100) return Buffer.from([(major << 5) | 24, n]);
  if (n < 0x10000) {
    const b = Buffer.alloc(3);
    b[0] = (major << 5) | 25;
    b.writeUInt16BE(n, 1);
    return b;
  }
  const b = Buffer.alloc(5);
  b[0] = (major << 5) | 26;
  b.writeUInt32BE(n, 1);
  return b;
}

/** CBOR for the shapes a passkey answer uses. */
export function encodeCbor(value: Encodable): Buffer {
  if (typeof value === 'boolean') return Buffer.from([value ? 0xf5 : 0xf4]);
  if (typeof value === 'number') return value >= 0 ? head(0, value) : head(1, -1 - value);
  if (typeof value === 'string') {
    const bytes = Buffer.from(value, 'utf8');
    return Buffer.concat([head(3, bytes.length), bytes]);
  }
  if (Buffer.isBuffer(value)) return Buffer.concat([head(2, value.length), value]);
  if (Array.isArray(value)) return Buffer.concat([head(4, value.length), ...value.map(encodeCbor)]);
  const parts: Buffer[] = [head(5, value.size)];
  for (const [k, v] of value) parts.push(encodeCbor(k), encodeCbor(v));
  return Buffer.concat(parts);
}

const b64 = (bytes: Buffer): string => bytes.toString('base64url');
const sha256 = (data: Buffer): Buffer => createHash('sha256').update(data).digest();

export type KitAlgorithm = 'ES256' | 'EdDSA' | 'RS256';

/** One software passkey bound to one relying party. */
export class TestPasskey {
  readonly credentialId = randomBytes(32);
  private readonly privateKey: KeyObject;
  private readonly cose: Map<number, Encodable>;
  private counter: number;
  userHandle: Buffer | null = null;

  constructor(
    readonly rpId: string,
    readonly origin: string,
    readonly algorithm: KitAlgorithm = 'ES256',
    /** A synced passkey always reports a counter of 0. */
    readonly synced = true,
  ) {
    this.counter = 0;
    if (algorithm === 'ES256') {
      const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
      this.privateKey = pair.privateKey;
      const jwk = pair.publicKey.export({ format: 'jwk' });
      this.cose = new Map<number, Encodable>([
        [1, 2],
        [3, COSE_ES256],
        [-1, 1],
        [-2, Buffer.from(jwk.x!, 'base64url')],
        [-3, Buffer.from(jwk.y!, 'base64url')],
      ]);
    } else if (algorithm === 'EdDSA') {
      const pair = generateKeyPairSync('ed25519');
      this.privateKey = pair.privateKey;
      const jwk = pair.publicKey.export({ format: 'jwk' });
      this.cose = new Map<number, Encodable>([
        [1, 1],
        [3, COSE_EDDSA],
        [-1, 6],
        [-2, Buffer.from(jwk.x!, 'base64url')],
      ]);
    } else {
      const pair = generateKeyPairSync('rsa', { modulusLength: 3072 });
      this.privateKey = pair.privateKey;
      const jwk = pair.publicKey.export({ format: 'jwk' });
      this.cose = new Map<number, Encodable>([
        [1, 3],
        [3, COSE_RS256],
        [-1, Buffer.from(jwk.n!, 'base64url')],
        [-2, Buffer.from(jwk.e!, 'base64url')],
      ]);
    }
  }

  get id(): string {
    return b64(this.credentialId);
  }

  private authData(flags: number, attested: boolean): Buffer {
    if (!this.synced) this.counter += 1;
    const count = Buffer.alloc(4);
    count.writeUInt32BE(this.counter, 0);
    const parts = [sha256(Buffer.from(this.rpId, 'utf8')), Buffer.from([flags]), count];
    if (attested) {
      const len = Buffer.alloc(2);
      len.writeUInt16BE(this.credentialId.length, 0);
      parts.push(Buffer.alloc(16), len, this.credentialId, encodeCbor(this.cose));
    }
    return Buffer.concat(parts);
  }

  private clientData(type: string, challenge: string, origin = this.origin): Buffer {
    return Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }), 'utf8');
  }

  /** The answer to registration options, as the browser's JSON. `tamper` changes one part to test a refusal. */
  register(
    options: { challenge: string; user: { id: string } },
    tamper: { origin?: string; flags?: number; type?: string } = {},
  ): Record<string, unknown> {
    this.userHandle = Buffer.from(options.user.id, 'base64url');
    const flags = tamper.flags ?? (0x01 | 0x04 | 0x40 | (this.synced ? 0x08 | 0x10 : 0));
    const attestationObject = encodeCbor(
      new Map<string, Encodable>([
        ['fmt', 'none'],
        ['attStmt', new Map()],
        ['authData', this.authData(flags, true)],
      ]),
    );
    return {
      id: this.id,
      rawId: this.id,
      type: 'public-key',
      response: {
        clientDataJSON: b64(this.clientData(tamper.type ?? 'webauthn.create', options.challenge, tamper.origin)),
        attestationObject: b64(attestationObject),
        transports: ['internal', 'hybrid'],
      },
    };
  }

  /** The answer to sign-in options, as the browser's JSON. */
  assert(options: { challenge: string }, tamper: { origin?: string; flags?: number; rpId?: string; signature?: Buffer } = {}): Record<string, unknown> {
    const flags = tamper.flags ?? (0x01 | 0x04 | (this.synced ? 0x08 | 0x10 : 0));
    let authData = this.authData(flags, false);
    if (tamper.rpId) authData = Buffer.concat([sha256(Buffer.from(tamper.rpId, 'utf8')), authData.subarray(32)]);
    const clientData = this.clientData('webauthn.get', options.challenge, tamper.origin);
    const signed = Buffer.concat([authData, sha256(clientData)]);
    const signature = tamper.signature ?? (this.algorithm === 'EdDSA' ? signWith(null, signed, this.privateKey) : signWith('sha256', signed, this.privateKey));
    return {
      id: this.id,
      rawId: this.id,
      type: 'public-key',
      response: {
        clientDataJSON: b64(clientData),
        authenticatorData: b64(authData),
        signature: b64(signature),
        userHandle: this.userHandle ? b64(this.userHandle) : null,
      },
    };
  }
}
