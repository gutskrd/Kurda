import { generateKeyPairSync, sign, X509Certificate, type KeyObject } from 'node:crypto';

/**
 * A stand-in for Apple's signing chain, built in memory for each run so no key is ever stored: a root, an intermediate
 * and a leaf shaped like Apple's, which sign transactions the way StoreKit does. Its root is not Apple's, so tests pass
 * its fingerprint where Apple's would be pinned.
 */

const LEAF_OID = '1.2.840.113635.100.6.11.1';
const INTERMEDIATE_OID = '1.2.840.113635.100.6.2.1';

function tlv(tag: number, ...content: Buffer[]): Buffer {
  const body = Buffer.concat(content);
  const n = body.length;
  const length = n < 0x80 ? [n] : n < 0x100 ? [0x81, n] : [0x82, n >> 8, n & 0xff];
  return Buffer.concat([Buffer.from([tag, ...length]), body]);
}

const seq = (...content: Buffer[]) => tlv(0x30, ...content);

function oid(dotted: string): Buffer {
  const [a, b, ...rest] = dotted.split('.').map(Number) as [number, number, ...number[]];
  const bytes = [40 * a + b];
  for (const n of rest) {
    const digits = [n & 0x7f];
    for (let v = n >> 7; v > 0; v >>= 7) digits.unshift((v & 0x7f) | 0x80);
    bytes.push(...digits);
  }
  return tlv(0x06, Buffer.from(bytes));
}

const name = (cn: string) => seq(tlv(0x31, seq(oid('2.5.4.3'), tlv(0x0c, Buffer.from(cn)))));
const utcTime = (d: Date) => tlv(0x17, Buffer.from(d.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z'));
const ECDSA_SHA256 = seq(oid('1.2.840.10045.4.3.2'));
const extension = (id: string, value: Buffer, critical = false) => seq(oid(id), ...(critical ? [tlv(0x01, Buffer.from([0xff]))] : []), tlv(0x04, value));
const CA = extension('2.5.29.19', seq(tlv(0x01, Buffer.from([0xff]))), true);
const marker = (id: string) => extension(id, tlv(0x05));

interface Part {
  cn: string;
  issuer: string;
  key: KeyObject;
  signer: KeyObject;
  extensions: Buffer[];
  from: Date;
  to: Date;
}

let serial = 1;

function certificate(part: Part): Buffer {
  const tbs = seq(
    tlv(0xa0, tlv(0x02, Buffer.from([2]))),
    tlv(0x02, Buffer.from([serial++ & 0x7f])),
    ECDSA_SHA256,
    name(part.issuer),
    seq(utcTime(part.from), utcTime(part.to)),
    name(part.cn),
    part.key.export({ type: 'spki', format: 'der' }),
    tlv(0xa3, seq(...part.extensions)),
  );
  return seq(tbs, ECDSA_SHA256, tlv(0x03, Buffer.from([0]), sign('sha256', tbs, part.signer)));
}

const pair = () => generateKeyPairSync('ec', { namedCurve: 'prime256v1' });

export interface AppleChain {
  /** the stand-in root's SHA-256 fingerprint, to pin in place of Apple's */
  rootFingerprint: string;
  /** a compact JWS of the payload, signed as StoreKit signs a transaction */
  sign(payload: unknown): string;
}

/** A fresh chain; `leafMarker: false` leaves off Apple's App Store marker, and `to` ends every certificate early. */
export function appleChain(opts: { leafMarker?: boolean; from?: Date; to?: Date } = {}): AppleChain {
  const from = opts.from ?? new Date('2020-01-01T00:00:00Z');
  const to = opts.to ?? new Date('2045-01-01T00:00:00Z');
  const root = pair();
  const intermediate = pair();
  const leaf = pair();
  const rootDer = certificate({ cn: 'Test Root', issuer: 'Test Root', key: root.publicKey, signer: root.privateKey, extensions: [CA], from, to });
  const intermediateDer = certificate({
    cn: 'Test Intermediate',
    issuer: 'Test Root',
    key: intermediate.publicKey,
    signer: root.privateKey,
    extensions: [CA, marker(INTERMEDIATE_OID)],
    from,
    to,
  });
  const leafDer = certificate({
    cn: 'Test Signing',
    issuer: 'Test Intermediate',
    key: leaf.publicKey,
    signer: intermediate.privateKey,
    extensions: opts.leafMarker === false ? [] : [marker(LEAF_OID)],
    from,
    to,
  });
  const x5c = [leafDer, intermediateDer, rootDer].map((der) => der.toString('base64'));
  return {
    rootFingerprint: new X509Certificate(rootDer).fingerprint256,
    sign(payload) {
      const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
      const input = `${encode({ alg: 'ES256', x5c })}.${encode(payload)}`;
      return `${input}.${sign('sha256', Buffer.from(input), { key: leaf.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
    },
  };
}
