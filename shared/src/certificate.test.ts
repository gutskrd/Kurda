import { describe, expect, it } from 'vitest';
import {
  CERTIFICATE_CODE_LENGTH,
  CERTIFICATE_LINES,
  CERTIFICATE_NAME_MAX,
  certificateCheckUrl,
  certificateCodeFrom,
  certificateName,
  certificateTier,
  formatCertificateCode,
  isCertificateTier,
  normalizeCertificateCode,
} from './certificate.js';
import { CERTIFICATE_SHEET } from './art/certificate.js';

const CROCKFORD = /^[0-9A-HJKMNP-TV-Z]+$/;

describe('certificateTier', () => {
  it('gives the stamp of the least-finished topic, up to the three golden apples', () => {
    expect(certificateTier([1, 1, 1])).toBe(1);
    expect(certificateTier([3, 2, 5])).toBe(2);
    expect(certificateTier([3, 3, 3])).toBe(3);
    expect(certificateTier([7, 4, 9])).toBe(3);
    expect(certificateTier([2.9, 3])).toBe(2);
  });

  it('gives nothing while any topic is unfinished, or for an empty road', () => {
    expect(certificateTier([])).toBeNull();
    expect(certificateTier([3, 0, 3])).toBeNull();
    expect(certificateTier([3, 0.5])).toBeNull();
    expect(certificateTier([3, Number.NaN])).toBeNull();
  });

  it('knows its own tiers', () => {
    expect([1, 2, 3].every(isCertificateTier)).toBe(true);
    for (const v of [0, 4, '3', 2.5, null]) expect(isCertificateTier(v)).toBe(false);
  });
});

describe('certificate numbers', () => {
  it('turns 80 random bits into 16 Crockford digits, the same bytes always the same number', () => {
    expect(certificateCodeFrom(new Uint8Array(10))).toBe('0'.repeat(16));
    expect(certificateCodeFrom(new Uint8Array(10).fill(255))).toBe('Z'.repeat(16));
    const bytes = Uint8Array.from([0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf0, 0x0f, 0xed]);
    const code = certificateCodeFrom(bytes);
    expect(code).toHaveLength(CERTIFICATE_CODE_LENGTH);
    expect(code).toMatch(CROCKFORD);
    expect(certificateCodeFrom(bytes)).toBe(code);
    // only the first ten bytes count
    expect(certificateCodeFrom(Uint8Array.from([...bytes, 1, 2, 3]))).toBe(code);
  });

  it('gives different bytes different numbers', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 256; i++) seen.add(certificateCodeFrom(Uint8Array.from([i, 0, 0, 0, 0, 0, 0, 0, 0, i])));
    expect(seen.size).toBe(256);
  });

  it('refuses fewer than ten bytes', () => {
    expect(() => certificateCodeFrom(new Uint8Array(9))).toThrow(RangeError);
  });

  it('writes a number as people do, and reads it back however it is typed', () => {
    const code = '7K3M9QXR2D5T8VW0';
    expect(formatCertificateCode(code)).toBe('HV-7K3M-9QXR-2D5T-8VW0');
    expect(normalizeCertificateCode('HV-7K3M-9QXR-2D5T-8VW0')).toBe(code);
    expect(normalizeCertificateCode(' hv 7k3m 9qxr 2d5t 8vw0 ')).toBe(code);
    expect(normalizeCertificateCode('7K3M9QXR2D5T8VWO')).toBe(code);
    expect(normalizeCertificateCode('HV-7K3M-9QXR-2D5T-8VW0'.toLowerCase())).toBe(code);
    // I and L are read as 1
    expect(normalizeCertificateCode('IL00000000000000')).toBe('1100000000000000');
  });

  it('keeps a number of its own that starts with HV', () => {
    expect(normalizeCertificateCode('HV3M9QXR2D5T8VW0')).toBe('HV3M9QXR2D5T8VW0');
    expect(normalizeCertificateCode('HV-HV3M-9QXR-2D5T-8VW0')).toBe('HV3M9QXR2D5T8VW0');
  });

  it('reads nothing that cannot be a number', () => {
    for (const input of ['', 'HV-', '7K3M9QXR2D5T8VW', '7K3M9QXR2D5T8VW00', 'U'.repeat(16), '7K3M9QXR2D5T8VW!', '7K3M/9QXR/2D5T/8VW0'])
      expect(normalizeCertificateCode(input), input).toBeNull();
  });

  it('leads its QR code to the checking page on the site it was issued from', () => {
    expect(certificateCheckUrl('https://hevalo.app', 'ABC')).toBe('https://hevalo.app/c/ABC');
    expect(certificateCheckUrl('https://hevalo.app//', 'ABC')).toBe('https://hevalo.app/c/ABC');
  });
});

describe('certificateName', () => {
  it('gathers spaces and keeps names in any script', () => {
    expect(certificateName('  Rojda   Ehmed ')).toBe('Rojda Ehmed');
    expect(certificateName('Şêrîn Bêrîvan')).toBe('Şêrîn Bêrîvan');
    expect(certificateName('ژیلا ئەحمەد')).toBe('ژیلا ئەحمەد');
    expect(certificateName('Anne-Marie O’Neil')).toBe('Anne-Marie O’Neil');
  });

  it('drops control and invisible characters', () => {
    expect(certificateName('Ro​jda‮')).toBe('Rojda');
    expect(certificateName('Rojda\u0000\nEhmed')).toBe('Rojda Ehmed');
  });

  it('refuses links, markup and what is not a name', () => {
    for (const input of ['a', '   ', '12345', '<b>Rojda</b>', 'Rojda https://x.y', 'www.rojda', 'rojda.com', 'Rojda @home', '{name}'])
      expect(certificateName(input), input).toBeNull();
  });

  it('takes a name up to the length the sheet prints, counted in letters', () => {
    expect(certificateName('a'.repeat(CERTIFICATE_NAME_MAX))).not.toBeNull();
    expect(certificateName('a'.repeat(CERTIFICATE_NAME_MAX + 1))).toBeNull();
  });
});

describe('CERTIFICATE_LINES', () => {
  it('places every line once, inside the sheet', () => {
    const keys = CERTIFICATE_LINES.map((l) => l.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(keys)).toEqual(new Set(['title', 'subtitle', 'presented', 'name', 'body', 'stamp', 'date', 'dateLabel', 'code', 'codeLabel']));
    for (const l of CERTIFICATE_LINES) {
      const left = l.align === 'center' ? l.x - l.max / 2 : l.align === 'end' ? l.x - l.max : l.x;
      expect(left, l.key).toBeGreaterThanOrEqual(0);
      expect(left + l.max, l.key).toBeLessThanOrEqual(CERTIFICATE_SHEET.width);
      expect(l.y - l.size / 2, l.key).toBeGreaterThan(0);
      expect(l.y + l.size / 2, l.key).toBeLessThan(CERTIFICATE_SHEET.height);
    }
  });
});
