import { createPrivateKey, createSign } from 'node:crypto';
import type { SubscriptionState } from '@kurda/shared';
import type { AppConfig } from '../config/env.js';
import { AppError } from '../plugins/errors.js';
import { verifiedAppleJws } from './apple-jws.js';
import type { IapEnvironment, StoreEvent, StoreSubscription, VerifiedReceipt } from './verifier.js';

/**
 * App Store purchases, checked with Apple's App Store Server API. A transaction is read from Apple over TLS, so what it
 * says is Apple's word; what the app sends, and what a server notification says, only tell the server which
 * transaction to ask about. The app's copy must still carry Apple's signature, which proves the device holds it.
 */

export const APPLE_API_HOSTS: Record<IapEnvironment, string> = {
  production: 'https://api.storekit.itunes.apple.com',
  sandbox: 'https://api.storekit-sandbox.itunes.apple.com',
};
/** A token is minted for each call, so it need not outlive one; Apple allows an hour. */
const TOKEN_TTL_S = 15 * 60;
const TIMEOUT_MS = 10_000;
const SUBSCRIPTION_TYPE = 'Auto-Renewable Subscription';

export interface AppleIapKey {
  issuerId: string;
  keyId: string;
  /** the .p8 In-App Purchase key, as PEM */
  privateKey: string;
  bundleId: string;
}

/** The deployment's In-App Purchase key, or null while any part of it is unset. */
export function appleIapKey(config: AppConfig): AppleIapKey | null {
  const issuerId = config.APPLE_IAP_ISSUER_ID?.trim();
  const keyId = config.APPLE_IAP_KEY_ID?.trim();
  const pem = config.APPLE_IAP_PRIVATE_KEY?.trim();
  if (!issuerId || !keyId || !pem) return null;
  // a dashboard that takes one line keeps the key's line breaks as a literal "\n"
  return { issuerId, keyId, privateKey: pem.replace(/\\n/g, '\n'), bundleId: config.APPLE_BUNDLE_ID.trim() };
}

/** Apple's decoded transaction, the fields read here. */
export interface AppleTransaction {
  transactionId: string;
  originalTransactionId: string;
  bundleId: string;
  productId: string;
  type: string;
  quantity?: number;
  expiresDate?: number;
  revocationDate?: number;
  appAccountToken?: string;
  inAppOwnershipType?: string;
  /** set when an offer priced the period: 'FREE_TRIAL' for a free one */
  offerDiscountType?: string;
  /** what was paid for the period, in thousandths of the currency */
  price?: number;
}

/** Apple's decoded renewal info, the fields read here. */
export interface AppleRenewal {
  autoRenewStatus?: number;
  gracePeriodExpiresDate?: number;
}

interface StatusResponse {
  data?: Array<{
    lastTransactions?: Array<{ originalTransactionId?: string; status?: number; signedTransactionInfo?: string; signedRenewalInfo?: string }>;
  }>;
}

/** The payload of a compact JWS, read without checking its signature; null when it is not one. */
export function jwsPayload<T>(jws: string): T | null {
  const parts = jws.split('.');
  if (parts.length !== 3) return null;
  try {
    const value = JSON.parse(Buffer.from(parts[1]!, 'base64url').toString('utf8')) as unknown;
    return value && typeof value === 'object' ? (value as T) : null;
  } catch {
    return null;
  }
}

/** A subscription's state from Apple's status code: 1 active, 2 expired, 3 billing retry, 4 grace period, 5 revoked. */
export function appleState(status: number, renewal: AppleRenewal | null, tx: Pick<AppleTransaction, 'revocationDate'>): SubscriptionState {
  if (tx.revocationDate) return 'revoked';
  if (status === 1) return renewal?.autoRenewStatus === 0 ? 'canceled' : 'active';
  if (status === 4) return 'grace';
  if (status === 3) return 'on_hold';
  if (status === 5) return 'revoked';
  return 'expired';
}

function invalid(productId: string): VerifiedReceipt {
  return { valid: false, transactionId: '', productId, environment: 'production', ownershipType: 'purchased' };
}

function storeDown(detail: string): AppError {
  return new AppError('STORE_UNAVAILABLE', 503, `the App Store could not be asked: ${detail}`);
}

const TRANSACTION_ID = /^\d{1,40}$/;

export class AppleStore {
  private readonly fetch: typeof fetch;
  private readonly timeoutMs: number;
  private readonly rootFingerprint: string | undefined;

  /** `rootFingerprint` stands in for Apple's root in tests only; left out, Apple's is pinned. */
  constructor(
    private readonly key: AppleIapKey,
    deps: { fetch?: typeof fetch; timeoutMs?: number; rootFingerprint?: string } = {},
  ) {
    this.fetch = deps.fetch ?? ((input, init) => fetch(input, init));
    this.timeoutMs = deps.timeoutMs ?? TIMEOUT_MS;
    this.rootFingerprint = deps.rootFingerprint;
  }

  /** The bearer token: an ES256 JWT for the In-App Purchase key, for this app only. ES256 wants the raw r‖s signature. */
  token(now: number = Date.now()): string {
    const iat = Math.floor(now / 1000);
    const encode = (json: unknown) => Buffer.from(JSON.stringify(json), 'utf8').toString('base64url');
    const header = { alg: 'ES256', kid: this.key.keyId, typ: 'JWT' };
    const payload = { iss: this.key.issuerId, iat, exp: iat + TOKEN_TTL_S, aud: 'appstoreconnect-v1', bid: this.key.bundleId };
    const input = `${encode(header)}.${encode(payload)}`;
    const signature = createSign('SHA256').update(input).sign({ key: createPrivateKey(this.key.privateKey), dsaEncoding: 'ieee-p1363' });
    return `${input}.${signature.toString('base64url')}`;
  }

  /** A read in one environment; null when Apple does not know what was asked for there. */
  private async get<T>(environment: IapEnvironment, path: string): Promise<T | null> {
    let res: Response;
    try {
      res = await this.fetch(`${APPLE_API_HOSTS[environment]}${path}`, {
        headers: { authorization: `Bearer ${this.token()}` },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw storeDown('no answer');
    }
    // 404 is an id this environment does not have, 400 one that cannot be an id
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) throw storeDown(`status ${res.status}`);
    return (await res.json()) as T;
  }

  /** Production first, then the sandbox when production does not know it, as Apple advises for a build under review. */
  private async read<T>(path: string): Promise<{ environment: IapEnvironment; body: T } | null> {
    const live = await this.get<T>('production', path);
    if (live) return { environment: 'production', body: live };
    const test = await this.get<T>('sandbox', path);
    return test ? { environment: 'sandbox', body: test } : null;
  }

  /** One transaction as Apple has it, for this app only. */
  async transaction(transactionId: string): Promise<{ environment: IapEnvironment; tx: AppleTransaction } | null> {
    const found = await this.read<{ signedTransactionInfo?: string }>(`/inApps/v1/transactions/${encodeURIComponent(transactionId)}`);
    const tx = found?.body.signedTransactionInfo ? jwsPayload<AppleTransaction>(found.body.signedTransactionInfo) : null;
    return found && tx && tx.bundleId === this.key.bundleId ? { environment: found.environment, tx } : null;
  }

  /** The latest of a subscription, by its original transaction: its last transaction, renewal info and status. */
  private async latest(originalTransactionId: string): Promise<{ environment: IapEnvironment; tx: AppleTransaction; renewal: AppleRenewal | null; status: number } | null> {
    const found = await this.read<StatusResponse>(`/inApps/v1/subscriptions/${encodeURIComponent(originalTransactionId)}`);
    for (const group of found?.body.data ?? []) {
      for (const last of group.lastTransactions ?? []) {
        if (last.originalTransactionId !== originalTransactionId || !last.signedTransactionInfo) continue;
        const tx = jwsPayload<AppleTransaction>(last.signedTransactionInfo);
        if (!tx || tx.bundleId !== this.key.bundleId) continue;
        const renewal = last.signedRenewalInfo ? jwsPayload<AppleRenewal>(last.signedRenewalInfo) : null;
        return { environment: found!.environment, tx, renewal, status: last.status ?? 2 };
      }
    }
    return null;
  }

  private receiptOf(environment: IapEnvironment, tx: AppleTransaction, subscription?: StoreSubscription, tokenOnly = false): VerifiedReceipt {
    return {
      valid: true,
      transactionId: tx.transactionId,
      productId: tx.productId,
      environment,
      ownershipType: tx.inAppOwnershipType === 'FAMILY_SHARED' ? 'family_shared' : 'purchased',
      accountToken: tx.appAccountToken ?? null,
      quantity: tx.quantity ?? 1,
      ...(tx.revocationDate ? { revoked: true } : {}),
      ...(subscription ? { subscription } : {}),
      ...(tokenOnly ? { tokenOnly: true } : {}),
    };
  }

  /** A subscription's state from its latest transaction; without a status, from the transaction in hand. */
  private async subscriptionOf(tx: AppleTransaction, now: number = Date.now()): Promise<StoreSubscription> {
    const latest = await this.latest(tx.originalTransactionId);
    const last = latest?.tx ?? tx;
    const state = latest ? appleState(latest.status, latest.renewal, last) : last.revocationDate ? 'revoked' : (last.expiresDate ?? 0) > now ? 'active' : 'expired';
    const end = state === 'grace' && latest?.renewal?.gracePeriodExpiresDate ? latest.renewal.gracePeriodExpiresDate : last.expiresDate;
    return {
      key: tx.originalTransactionId,
      productId: last.productId,
      state,
      expiresAt: end ? new Date(end) : null,
      autoRenews: latest?.renewal?.autoRenewStatus === 1,
      trial: last.offerDiscountType === 'FREE_TRIAL' || last.price === 0,
    };
  }

  /**
   * What the app sent, as Apple has it: a transaction Apple signed, or a bare id. Anyone who learns an id can send it,
   * so a bare one is marked to count only through its account token; anything else that does not verify is invalid.
   */
  async verify(receipt: string, productId: string): Promise<VerifiedReceipt> {
    const sent = receipt.trim();
    const bare = TRANSACTION_ID.test(sent);
    const signed = bare ? null : verifiedAppleJws<{ transactionId?: unknown; bundleId?: unknown }>(sent, { rootFingerprint: this.rootFingerprint });
    const id = bare ? sent : signed?.bundleId === this.key.bundleId ? signed.transactionId : null;
    if (typeof id !== 'string' || !TRANSACTION_ID.test(id)) return invalid(productId);
    const found = await this.transaction(id);
    if (!found || found.tx.productId !== productId) return invalid(productId);
    const subscription = found.tx.type === SUBSCRIPTION_TYPE ? await this.subscriptionOf(found.tx) : undefined;
    return this.receiptOf(found.environment, found.tx, subscription, bare);
  }

  /** A subscription as it stands now, by its original transaction id. */
  async refreshSubscription(key: string): Promise<VerifiedReceipt | null> {
    const latest = await this.latest(key);
    if (!latest) return null;
    return this.receiptOf(latest.environment, latest.tx, await this.subscriptionOf(latest.tx));
  }

  /**
   * A server notification (version 2): its transaction is looked up with Apple again, so a forged one changes
   * nothing. A subscription's notice refreshes it; a pack's counts only as a refund Apple confirms.
   */
  async notification(signedPayload: string): Promise<StoreEvent[]> {
    const note = jwsPayload<{ data?: { bundleId?: string; signedTransactionInfo?: string } }>(signedPayload);
    if (!note?.data?.signedTransactionInfo || note.data.bundleId !== this.key.bundleId) return [];
    const hint = jwsPayload<{ transactionId?: unknown }>(note.data.signedTransactionInfo);
    if (typeof hint?.transactionId !== 'string') return [];
    const found = await this.transaction(hint.transactionId);
    if (!found) return [];
    if (found.tx.type === SUBSCRIPTION_TYPE) {
      const receipt = await this.refreshSubscription(found.tx.originalTransactionId);
      return receipt ? [{ kind: 'subscription', platform: 'apple', receipt }] : [];
    }
    return found.tx.revocationDate ? [{ kind: 'refund', platform: 'apple', transactionId: found.tx.transactionId }] : [];
  }
}
