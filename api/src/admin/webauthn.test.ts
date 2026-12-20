import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CborError, decodeCbor } from './cbor.js';
import { assertionOptions, challengeOf, registrationOptions, verifyAssertion, verifyRegistration, WebAuthnError, type RelyingParty } from './webauthn.js';
import { encodeCbor, TestPasskey, type KitAlgorithm } from '../test/passkey-kit.js';

const RP: RelyingParty = { id: 'admin.example.test', name: 'Hevalo Admin', origins: ['https://admin.example.test'] };
const challenge = (): string => randomBytes(32).toString('base64url');
const handle = randomBytes(32);

function registerWith(kit: TestPasskey, tamper: Parameters<TestPasskey['register']>[1] = {}) {
  const issued = challenge();
  const options = registrationOptions(RP, { handle, name: 'owner@example.test', displayName: 'Owner' }, issued, []) as {
    challenge: string;
    user: { id: string };
  };
  return { issued, answer: kit.register(options, tamper) };
}

function stored(kit: TestPasskey) {
  const { issued, answer } = registerWith(kit);
  const passkey = verifyRegistration(RP, issued, answer as never);
  return { ...passkey, userHandle: handle, credentialId: passkey.credentialId };
}

function refusal(run: () => unknown): string {
  try {
    run();
  } catch (err) {
    if (err instanceof WebAuthnError) return err.reason;
    throw err;
  }
  throw new Error('expected a refusal');
}

describe('cbor', () => {
  it('reads the shapes a passkey answer uses and refuses what it does not', () => {
    const map = decodeCbor(encodeCbor(new Map<number | string, never>([[1, 2 as never], ['a', Buffer.from([1, 2]) as never], [-7, 'x' as never]])));
    expect(map).toEqual(new Map<number | string, unknown>([[1, 2], ['a', Buffer.from([1, 2])], [-7, 'x']]));
    // indefinite length, a tag, a float, a length past the end, trailing bytes, a repeated key
    for (const bad of ['5f', 'c0', 'fa00000000', '5a00000010', '0000', 'a20101' + '0102']) {
      expect(() => decodeCbor(Buffer.from(bad, 'hex')), bad).toThrow(CborError);
    }
  });

  it('caps nesting so a hostile answer cannot run the decoder out of stack', () => {
    expect(() => decodeCbor(Buffer.concat([Buffer.alloc(40, 0x81), Buffer.from([0x00])]))).toThrow(/nested/);
  });
});

describe('registration', () => {
  it.each<KitAlgorithm>(['ES256', 'EdDSA', 'RS256'])('keeps a %s passkey', (alg) => {
    const kit = new TestPasskey(RP.id, RP.origins[0]!, alg);
    const { issued, answer } = registerWith(kit);
    const passkey = verifyRegistration(RP, issued, answer as never);
    expect(passkey.credentialId).toBe(kit.id);
    expect(passkey.backedUp).toBe(true);
    expect(passkey.transports).toEqual(['internal', 'hybrid']);
  });

  it('refuses an answer from another origin, another ceremony, an old challenge or without the person unlocking it', () => {
    const kit = new TestPasskey(RP.id, RP.origins[0]!);
    const other = registerWith(kit, { origin: 'https://admin.example.test.evil.test' });
    expect(refusal(() => verifyRegistration(RP, other.issued, other.answer as never))).toBe('wrong origin');
    const wrongType = registerWith(kit, { type: 'webauthn.get' });
    expect(refusal(() => verifyRegistration(RP, wrongType.issued, wrongType.answer as never))).toBe('wrong ceremony type');
    const fine = registerWith(kit);
    expect(refusal(() => verifyRegistration(RP, challenge(), fine.answer as never))).toBe('challenge does not match');
    const touchOnly = registerWith(kit, { flags: 0x01 | 0x40 });
    expect(refusal(() => verifyRegistration(RP, touchOnly.issued, touchOnly.answer as never))).toBe('user not verified');
  });

  it('refuses a passkey made for another site', () => {
    const kit = new TestPasskey('example.test', RP.origins[0]!);
    const { issued, answer } = registerWith(kit);
    expect(refusal(() => verifyRegistration(RP, issued, answer as never))).toBe('wrong relying party');
  });

  it('reads the challenge the browser signed', () => {
    const kit = new TestPasskey(RP.id, RP.origins[0]!);
    const { issued, answer } = registerWith(kit);
    expect(challengeOf((answer as { response: { clientDataJSON: string } }).response.clientDataJSON)).toBe(issued);
    expect(challengeOf('not json at all')).toBeNull();
  });
});

describe('sign-in', () => {
  it.each<KitAlgorithm>(['ES256', 'EdDSA', 'RS256'])('accepts a %s passkey that signs this challenge', (alg) => {
    const kit = new TestPasskey(RP.id, RP.origins[0]!, alg);
    const passkey = stored(kit);
    const issued = challenge();
    const options = assertionOptions(RP, issued, [{ credentialId: passkey.credentialId, transports: [] }]) as { challenge: string };
    expect(verifyAssertion(RP, issued, passkey, kit.assert(options) as never)).toEqual({ signCount: 0, backedUp: true });
  });

  it('refuses a relayed answer: a look-alike origin or another site’s passkey', () => {
    const kit = new TestPasskey(RP.id, RP.origins[0]!);
    const passkey = stored(kit);
    const issued = challenge();
    expect(refusal(() => verifyAssertion(RP, issued, passkey, kit.assert({ challenge: issued }, { origin: 'https://admin-example.test' }) as never))).toBe(
      'wrong origin',
    );
    expect(refusal(() => verifyAssertion(RP, issued, passkey, kit.assert({ challenge: issued }, { rpId: 'evil.test' }) as never))).toBe('wrong relying party');
  });

  it('refuses a bad signature, another challenge and a touch without unlocking', () => {
    const kit = new TestPasskey(RP.id, RP.origins[0]!);
    const passkey = stored(kit);
    const issued = challenge();
    expect(refusal(() => verifyAssertion(RP, issued, passkey, kit.assert({ challenge: issued }, { signature: randomBytes(70) }) as never))).toBe(
      'signature does not verify',
    );
    expect(refusal(() => verifyAssertion(RP, challenge(), passkey, kit.assert({ challenge: issued }) as never))).toBe('challenge does not match');
    expect(refusal(() => verifyAssertion(RP, issued, passkey, kit.assert({ challenge: issued }, { flags: 0x01 }) as never))).toBe('user not verified');
  });

  it('refuses an answer from another passkey, or one naming another account', () => {
    const kit = new TestPasskey(RP.id, RP.origins[0]!);
    const other = new TestPasskey(RP.id, RP.origins[0]!);
    const passkey = stored(kit);
    stored(other);
    const issued = challenge();
    expect(refusal(() => verifyAssertion(RP, issued, passkey, other.assert({ challenge: issued }) as never))).toBe('answer is for another passkey');
    expect(refusal(() => verifyAssertion(RP, issued, { ...passkey, userHandle: randomBytes(32) }, kit.assert({ challenge: issued }) as never))).toBe(
      'user handle does not match',
    );
  });

  it('notices a copied security key by its counter going backwards', () => {
    const kit = new TestPasskey(RP.id, RP.origins[0]!, 'ES256', false);
    const passkey = stored(kit);
    const issued = challenge();
    const first = verifyAssertion(RP, issued, passkey, kit.assert({ challenge: issued }) as never);
    expect(first.signCount).toBe(2);
    expect(refusal(() => verifyAssertion(RP, issued, { ...passkey, signCount: 5 }, kit.assert({ challenge: issued }) as never))).toBe(
      'signature counter went backwards',
    );
  });
});
