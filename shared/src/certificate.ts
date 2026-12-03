/**
 * The road certificate's rules: its stamp from the road's rounds, its number and the address that checks it, and where
 * its words sit on the sheet. The server alone issues and keeps certificates (api/src/certificates), so a copy is only
 * genuine when that address shows the same holder, date and stamp; the apps draw the sheet from these and from
 * art/certificate.ts, so it reads the same on screen, in a download and on the page that checks it.
 */
import { TOPIC_STARS } from './lesson-rounds.js';

/** The stamps: one apple when every lesson on the road is finished, two when each twice, three in gold when each three times. */
export const CERTIFICATE_TIERS = [1, 2, 3] as const;
export type CertificateTier = (typeof CERTIFICATE_TIERS)[number];

export function isCertificateTier(v: unknown): v is CertificateTier {
  return v === 1 || v === 2 || v === 3;
}

/**
 * The stamp the road earns from each topic's full rounds (the apples on its seal): the fewest of any topic, so three
 * apples means every lesson finished three times. Null while any topic is unfinished, or for an empty road.
 */
export function certificateTier(topicRounds: readonly number[]): CertificateTier | null {
  if (topicRounds.length === 0) return null;
  const fewest = Math.min(...topicRounds.map((r) => (Number.isFinite(r) ? Math.floor(r) : 0)));
  if (fewest < 1) return null;
  return Math.min(fewest, TOPIC_STARS) as CertificateTier;
}

/** Crockford's base 32: no I, L, O or U, so a number read aloud or copied by hand cannot be misread. */
const DIGITS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** A certificate number's length: 80 random bits, far too many to guess one that exists. */
export const CERTIFICATE_CODE_LENGTH = 16;

/** A number as people write it, `HV-` and four groups of four. */
export function formatCertificateCode(code: string): string {
  return `HV-${code.match(/.{1,4}/g)?.join('-') ?? code}`;
}

/**
 * A number as typed or scanned, back to its plain form: the prefix, spaces and dashes dropped, lower case raised, and
 * the letters Crockford reads as digits (O as 0, I and L as 1) read so. Null when it cannot be a certificate number.
 */
export function normalizeCertificateCode(input: string): string | null {
  let plain = input.toUpperCase().replace(/[\s-]/g, '');
  // the printed `HV-` goes only when it is extra: a number of its own can start with HV
  if (plain.length === CERTIFICATE_CODE_LENGTH + 2 && plain.startsWith('HV')) plain = plain.slice(2);
  plain = plain.replace(/O/g, '0').replace(/[IL]/g, '1');
  if (plain.length !== CERTIFICATE_CODE_LENGTH) return null;
  for (const ch of plain) if (!DIGITS.includes(ch)) return null;
  return plain;
}

/** A new number from 10 random bytes (the server's own random source). */
export function certificateCodeFrom(bytes: Uint8Array): string {
  if (bytes.length < 10) throw new RangeError('certificate: a number needs 10 random bytes');
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes.subarray(0, 10)) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += DIGITS[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  return out;
}

/** The page that checks a certificate, where its QR code leads: always on Hevalo's own site. */
export function certificateCheckUrl(origin: string, code: string): string {
  return `${origin.replace(/\/+$/, '')}/c/${code}`;
}

/** The longest name a certificate prints; longer names are written smaller, never cut. */
export const CERTIFICATE_NAME_MAX = 60;

/**
 * A name as printed: spaces gathered, and nothing a page could misread (no control or invisible characters, no links,
 * no markup). Null when nothing sensible is left, or it is longer than the sheet takes.
 */
export function certificateName(input: string): string | null {
  const name = input
    .normalize('NFC')
    // a line break or tab between two names is a space; anything else unseen goes
    .replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, (ch) => (/\s/.test(ch) ? ' ' : ''))
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length < 2 || [...name].length > CERTIFICATE_NAME_MAX) return null;
  if (/[<>{}\[\]\\|@#$%^*=+~`]|https?:|www\.|\.(?:com|net|org|app)\b/i.test(name)) return null;
  if (!/\p{L}/u.test(name)) return null;
  return name;
}

/** How many times the name may be corrected after the certificate is issued. */
export const CERTIFICATE_NAME_CHANGES = 2;

/** One line of words on the sheet, in its units: centred on `x` (or starting or ending there), its middle at `y`. */
export interface CertificateLine {
  key: CertificateLineKey;
  x: number;
  y: number;
  size: number;
  weight: 400 | 600 | 700;
  /** Extra space between letters, as a share of the size. */
  tracking: number;
  align: 'center' | 'start' | 'end';
  /** Written in capitals. */
  caps: boolean;
  /** The widest the line may run; a longer one is written smaller to fit. */
  max: number;
  ink: 'title' | 'text' | 'soft';
}

export type CertificateLineKey = 'title' | 'subtitle' | 'presented' | 'name' | 'body' | 'stamp' | 'signer' | 'date' | 'code' | 'codeLabel';

/**
 * Where each line sits on the 1400 × 990 sheet (art/certificate.ts `CERTIFICATE_SHEET`): the Kurdish title at the top
 * between Hevalo and the trophy, the holder's name across the middle on its rule, what was done under it, and below,
 * the date on the left, the stamp in the middle and the QR code with the number on the right.
 */
export const CERTIFICATE_LINES: readonly CertificateLine[] = [
  { key: 'title', x: 700, y: 220, size: 54, weight: 700, tracking: 0.26, align: 'center', caps: true, max: 900, ink: 'title' },
  { key: 'subtitle', x: 700, y: 266, size: 19, weight: 600, tracking: 0.22, align: 'center', caps: true, max: 900, ink: 'soft' },
  { key: 'presented', x: 700, y: 336, size: 22, weight: 400, tracking: 0, align: 'center', caps: false, max: 900, ink: 'soft' },
  { key: 'name', x: 700, y: 410, size: 62, weight: 700, tracking: 0, align: 'center', caps: false, max: 820, ink: 'text' },
  { key: 'body', x: 700, y: 500, size: 23, weight: 400, tracking: 0, align: 'center', caps: false, max: 940, ink: 'text' },
  { key: 'stamp', x: 700, y: 543, size: 19, weight: 600, tracking: 0.12, align: 'center', caps: true, max: 940, ink: 'title' },
  { key: 'signer', x: 330, y: 838, size: 13, weight: 600, tracking: 0.2, align: 'center', caps: true, max: 300, ink: 'soft' },
  { key: 'date', x: 330, y: 866, size: 19, weight: 600, tracking: 0, align: 'center', caps: false, max: 300, ink: 'text' },
  { key: 'code', x: 1070, y: 866, size: 15, weight: 600, tracking: 0.12, align: 'center', caps: false, max: 300, ink: 'text' },
  { key: 'codeLabel', x: 1070, y: 892, size: 12, weight: 600, tracking: 0.16, align: 'center', caps: true, max: 300, ink: 'soft' },
];
