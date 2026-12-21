/**
 * Passkeys in this browser: turns the server's options (base64url text, admin/webauthn.ts) into what the browser asks
 * for, runs the ceremony, and turns the answer back into text for the server. The browser checks that the console's own
 * address made the request, so a look-alike page cannot get a usable answer.
 */

export type PasskeyFailure = 'cancelled' | 'unsupported' | 'exists' | 'blocked';

/** Why a ceremony ended without a passkey; its message is the one to show. */
export class PasskeyProblem extends Error {
  constructor(
    readonly reason: PasskeyFailure,
    message: string,
  ) {
    super(message);
  }
}

const MESSAGES: Record<PasskeyFailure, string> = {
  cancelled: 'The passkey was not used. Try again when you are ready.',
  unsupported: 'This browser can’t use passkeys. Open the console in an up-to-date browser, or use a recovery code.',
  exists: 'This device already holds a passkey for your account. Add one from another phone, computer or security key.',
  blocked: 'The browser refused the passkey for this page. Open the console from its usual address and try again.',
};

export function passkeysSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.PublicKeyCredential === 'function' && !!navigator.credentials;
}

/** Whether the browser can offer passkeys in the email box's suggestions, without a button. */
export async function passkeyAutofill(): Promise<boolean> {
  if (!passkeysSupported()) return false;
  const check = (PublicKeyCredential as { isConditionalMediationAvailable?: () => Promise<boolean> }).isConditionalMediationAvailable;
  return typeof check === 'function' ? check.call(PublicKeyCredential).catch(() => false) : false;
}

export function fromBase64Url(text: string): ArrayBuffer {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  const raw = atob(b64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes.buffer;
}

export function toBase64Url(buffer: ArrayBuffer | ArrayBufferView): string {
  const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let raw = '';
  for (const b of bytes) raw += String.fromCharCode(b);
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

interface Described {
  type: string;
  id: string;
  transports?: string[];
}

const described = (list: unknown): PublicKeyCredentialDescriptor[] =>
  (Array.isArray(list) ? (list as Described[]) : []).map((c) => ({
    type: 'public-key',
    id: fromBase64Url(c.id),
    ...(c.transports?.length ? { transports: c.transports as AuthenticatorTransport[] } : {}),
  }));

export function creationOptions(json: Record<string, unknown>): PublicKeyCredentialCreationOptions {
  const user = json.user as { id: string; name: string; displayName: string };
  return {
    ...(json as unknown as PublicKeyCredentialCreationOptions),
    challenge: fromBase64Url(json.challenge as string),
    user: { ...user, id: fromBase64Url(user.id) },
    excludeCredentials: described(json.excludeCredentials),
  };
}

export function requestOptions(json: Record<string, unknown>): PublicKeyCredentialRequestOptions {
  return {
    ...(json as unknown as PublicKeyCredentialRequestOptions),
    challenge: fromBase64Url(json.challenge as string),
    allowCredentials: described(json.allowCredentials),
  };
}

function failure(err: unknown, creating: boolean): PasskeyProblem {
  const name = err instanceof DOMException || err instanceof Error ? err.name : '';
  const reason: PasskeyFailure =
    name === 'InvalidStateError' && creating ? 'exists' : name === 'SecurityError' ? 'blocked' : name === 'NotSupportedError' ? 'unsupported' : 'cancelled';
  return new PasskeyProblem(reason, MESSAGES[reason]);
}

/** Make a passkey from the server's registration options; returns the answer the server keeps. */
export async function createPasskey(options: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!passkeysSupported()) throw new PasskeyProblem('unsupported', MESSAGES.unsupported);
  let made: Credential | null;
  try {
    made = await navigator.credentials.create({ publicKey: creationOptions(options) });
  } catch (err) {
    throw failure(err, true);
  }
  if (!(made instanceof PublicKeyCredential)) throw new PasskeyProblem('cancelled', MESSAGES.cancelled);
  const response = made.response as AuthenticatorAttestationResponse;
  return {
    id: made.id,
    rawId: toBase64Url(made.rawId),
    type: made.type,
    response: {
      clientDataJSON: toBase64Url(response.clientDataJSON),
      attestationObject: toBase64Url(response.attestationObject),
      transports: typeof response.getTransports === 'function' ? response.getTransports() : [],
    },
  };
}

/**
 * Sign with a passkey for the server's options. `autofill` offers the passkeys in the email box's suggestions instead of
 * a window of its own, until `signal` stops it.
 */
export async function signWithPasskey(options: Record<string, unknown>, { autofill = false, signal }: { autofill?: boolean; signal?: AbortSignal } = {}): Promise<Record<string, unknown>> {
  if (!passkeysSupported()) throw new PasskeyProblem('unsupported', MESSAGES.unsupported);
  let got: Credential | null;
  try {
    got = await navigator.credentials.get({
      publicKey: requestOptions(options),
      ...(autofill ? { mediation: 'conditional' as CredentialMediationRequirement } : {}),
      ...(signal ? { signal } : {}),
    });
  } catch (err) {
    throw failure(err, false);
  }
  if (!(got instanceof PublicKeyCredential)) throw new PasskeyProblem('cancelled', MESSAGES.cancelled);
  const response = got.response as AuthenticatorAssertionResponse;
  return {
    id: got.id,
    rawId: toBase64Url(got.rawId),
    type: got.type,
    response: {
      clientDataJSON: toBase64Url(response.clientDataJSON),
      authenticatorData: toBase64Url(response.authenticatorData),
      signature: toBase64Url(response.signature),
      userHandle: response.userHandle ? toBase64Url(response.userHandle) : null,
    },
  };
}

/** A name for a new passkey from the device it is made on, which the person can change later. */
export function passkeyName(): string {
  if (typeof navigator === 'undefined') return 'Passkey';
  const ua = navigator.userAgent ?? '';
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1)) return 'iPad';
  if (/Android/.test(ua)) return 'Android phone';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows computer';
  if (/CrOS/.test(ua)) return 'Laptop';
  if (/Linux/.test(ua)) return 'Linux computer';
  return 'Passkey';
}
