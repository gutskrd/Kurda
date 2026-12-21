import { describe, expect, it } from 'vitest';
import { formatRecoveryCode, normalizeRecoveryCode } from './recovery-codes.js';
import { assertionAnswerSchema, consoleRelyingParty, passkeyNameSchema, registrationAnswerSchema } from './passkeys.js';

describe('recovery codes as people type them', () => {
  const code = '0123456789ABCDEF';

  it('are written as four groups of four', () => {
    expect(formatRecoveryCode(code)).toBe('0123-4567-89AB-CDEF');
  });

  it('read the same whatever the case, spaces or dashes', () => {
    for (const typed of ['0123-4567-89AB-CDEF', '0123 4567 89ab cdef', ' 01234567-89abcdef ', '0123-4567-89aB-cDeF']) {
      expect(normalizeRecoveryCode(typed), typed).toBe(code);
    }
  });

  it('read an O as a zero and an I or L as a one, since the codes never use those letters', () => {
    expect(normalizeRecoveryCode('O123-4567-89AB-CDEF')).toBe(code);
    expect(normalizeRecoveryCode('0I23-4567-89AB-CDEF')).toBe(code);
    expect(normalizeRecoveryCode('0l23-4567-89AB-CDEF')).toBe(code);
  });

  it('refuse anything that cannot be a code', () => {
    for (const typed of ['', '0123-4567-89AB-CDE', '0123-4567-89AB-CDEF0', '0123-4567-89AB-CDEU', '0123_4567_89AB_CDEF', '0123-4567-89AB-CDE!']) {
      expect(normalizeRecoveryCode(typed), typed).toBeNull();
    }
  });
});

describe('passkey answers and names', () => {
  it('are made for the console’s own address', () => {
    expect(consoleRelyingParty({ NODE_ENV: 'production' })).toEqual({ id: 'admin.hevalo.app', name: 'Hevalo Admin', origins: ['https://admin.hevalo.app'] });
    expect(consoleRelyingParty({ NODE_ENV: 'development' })).toMatchObject({ id: 'localhost', origins: ['http://localhost:5173'] });
    expect(consoleRelyingParty({ NODE_ENV: 'production', ADMIN_BASE_URL: 'https://console.example.test/x' })).toMatchObject({
      id: 'console.example.test',
      origins: ['https://console.example.test'],
    });
  });

  it('take only base64url fields of a bounded size', () => {
    const answer = { id: 'abc', rawId: 'abc', type: 'public-key', response: { clientDataJSON: 'e30', authenticatorData: 'AA', signature: 'AA' } };
    expect(assertionAnswerSchema.safeParse(answer).success).toBe(true);
    expect(assertionAnswerSchema.safeParse({ ...answer, id: 'a+b/c=' }).success).toBe(false);
    expect(assertionAnswerSchema.safeParse({ ...answer, response: { ...answer.response, signature: 'A'.repeat(2049) } }).success).toBe(false);
  });

  it('drop transport hints no browser names instead of refusing the passkey', () => {
    const parsed = registrationAnswerSchema.parse({
      id: 'abc',
      rawId: 'abc',
      type: 'public-key',
      response: { clientDataJSON: 'e30', attestationObject: 'AA', transports: ['internal', 'teleport', 'hybrid'] },
    });
    expect(parsed.response.transports).toEqual(['internal', 'hybrid']);
  });

  it('are trimmed, kept short and free of control characters', () => {
    expect(passkeyNameSchema.parse('  Work phone  ')).toBe('Work phone');
    expect(passkeyNameSchema.safeParse('   ').success).toBe(false);
    expect(passkeyNameSchema.safeParse('x'.repeat(61)).success).toBe(false);
    expect(passkeyNameSchema.safeParse('Phone\u0000').success).toBe(false);
    expect(passkeyNameSchema.parse('Desk key 🔑')).toBe('Desk key 🔑');
  });
});
