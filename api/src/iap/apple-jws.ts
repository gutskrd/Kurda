import { verify as verifySignature, X509Certificate } from 'node:crypto';

/**
 * Apple's signed transactions, checked as Apple documents: the x5c chain must end in Apple Root CA - G3, its leaf and
 * intermediate must carry Apple's marker extensions, and the leaf must have signed the payload. A transaction the app
 * sends this way proves the device holds it, which a bare transaction id does not.
 */

/** SHA-256 fingerprint of Apple Root CA - G3, the root of every App Store signature. */
export const APPLE_ROOT_G3_SHA256 = '63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79';

/** DER of the OIDs Apple puts on its App Store signing certificate (…6.11.1) and its intermediate (…6.2.1). */
const LEAF_MARKER = Buffer.from('060a2a864886f76364060b01', 'hex');
const INTERMEDIATE_MARKER = Buffer.from('060a2a864886f76364060201', 'hex');

function json(part: string): Record<string, unknown> | null {
  try {
    const value = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as unknown;
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function certificate(der: unknown): X509Certificate | null {
  if (typeof der !== 'string') return null;
  try {
    return new X509Certificate(Buffer.from(der, 'base64'));
  } catch {
    return null;
  }
}

function validAt(cert: X509Certificate, at: number): boolean {
  return Date.parse(cert.validFrom) <= at && at <= Date.parse(cert.validTo);
}

/**
 * The payload of an Apple-signed JWS, or null unless every check passes. Certificates are judged at the payload's
 * signedDate, as Apple's own library does, so a transaction signed while its certificate was current stays readable.
 */
export function verifiedAppleJws<T>(jws: string, opts: { rootFingerprint?: string; now?: number } = {}): T | null {
  const parts = jws.trim().split('.');
  if (parts.length !== 3) return null;
  const [head, body, signature] = parts as [string, string, string];
  const header = json(head);
  const payload = json(body);
  if (!header || !payload || header.alg !== 'ES256' || !Array.isArray(header.x5c) || header.x5c.length !== 3) return null;
  const [leaf, intermediate, root] = header.x5c.map(certificate);
  if (!leaf || !intermediate || !root) return null;
  if (root.fingerprint256 !== (opts.rootFingerprint ?? APPLE_ROOT_G3_SHA256)) return null;
  if (!intermediate.ca || !intermediate.checkIssued(root) || !intermediate.verify(root.publicKey)) return null;
  if (!leaf.checkIssued(intermediate) || !leaf.verify(intermediate.publicKey)) return null;
  if (!leaf.raw.includes(LEAF_MARKER) || !intermediate.raw.includes(INTERMEDIATE_MARKER)) return null;
  const at = typeof payload.signedDate === 'number' ? payload.signedDate : (opts.now ?? Date.now());
  if (![leaf, intermediate, root].every((cert) => validAt(cert, at))) return null;
  try {
    const signed = verifySignature('sha256', Buffer.from(`${head}.${body}`), { key: leaf.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'));
    return signed ? (payload as T) : null;
  } catch {
    return null;
  }
}
