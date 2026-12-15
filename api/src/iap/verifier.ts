import type { SubscriptionState } from '@kurda/shared';
import type { AppConfig } from '../config/env.js';
import { AppError } from '../plugins/errors.js';
import { AppleStore, appleIapKey } from './apple.js';
import { GooglePlay, playServiceAccount } from './google.js';

export type IapPlatform = 'apple' | 'google';
export type IapEnvironment = 'sandbox' | 'production';
/** Apple `inApp[].in_app_ownership_type`; 'purchased' unless family-shared. */
export type OwnershipType = 'purchased' | 'family_shared';

/** A subscription as the store has it now. */
export interface StoreSubscription {
  /** its lasting id at the store: the original transaction id, or the Play purchase token */
  key: string;
  /** the product it renews as now, which an upgrade or downgrade changes */
  productId: string;
  state: SubscriptionState;
  /** when access ends: the paid period's end, or a grace period's */
  expiresAt: Date | null;
  autoRenews: boolean;
  /** the period running now is a free trial or another free offer, not yet paid for */
  trial?: boolean;
  /** the subscription this one took over from (a Play resubscription or plan change), which then ends */
  replaces?: string | null;
}

export interface VerifiedReceipt {
  valid: boolean;
  /** the store's unique transaction id — the idempotency anchor. */
  transactionId: string;
  productId: string;
  environment: IapEnvironment;
  /** Family-shared receipts are exempt from receipt-reuse fraud flags. */
  ownershipType: OwnershipType;
  /** the store has not been paid yet (a payment that waits), so nothing is granted */
  pending?: boolean;
  /** refunded or revoked by the store */
  revoked?: boolean;
  /** the account token the purchase was started with (GET /iap/checkout), when the store kept one */
  accountToken?: string | null;
  /** the sender proved nothing but an id, so the purchase counts only for the account its token names */
  tokenOnly?: boolean;
  /** how many of the product were bought at once */
  quantity?: number;
  /** set for a subscription */
  subscription?: StoreSubscription;
}

/** What a store notification asks of the server, once the store itself has confirmed it. */
export type StoreEvent =
  | { kind: 'refund'; platform: IapPlatform; transactionId: string }
  | { kind: 'subscription'; platform: IapPlatform; receipt: VerifiedReceipt };

/**
 * Server-to-server receipt validation. Real store verifiers plug in behind this interface; keeping it abstract lets
 * the grant, deduplication and refund logic be tested without store credentials.
 */
export interface ReceiptVerifier {
  verify(platform: IapPlatform, token: string, productId: string): Promise<VerifiedReceipt>;
  /** A subscription as the store has it now, by its key; null when the store does not know it. */
  refreshSubscription?(platform: IapPlatform, key: string): Promise<VerifiedReceipt | null>;
  /** Whether this store's receipts can be checked here; a verifier without it checks every store's. */
  sells?(platform: IapPlatform): boolean;
}

/**
 * Dev and test verifier: the token is a JSON blob describing the receipt, so tests can drive every branch. Never
 * used in production, since every field comes from the token: createReceiptVerifier will not return it there, and
 * `assertProductionVerifier` stops the app if one is passed in anyway.
 */
export class StubReceiptVerifier implements ReceiptVerifier {
  async verify(_platform: IapPlatform, token: string, productId: string): Promise<VerifiedReceipt> {
    let parsed: {
      transactionId?: string;
      environment?: IapEnvironment;
      valid?: boolean;
      ownershipType?: OwnershipType;
      pending?: boolean;
      revoked?: boolean;
      accountToken?: string;
      tokenOnly?: boolean;
      quantity?: number;
      expiresAt?: string;
      state?: SubscriptionState;
      autoRenews?: boolean;
      key?: string;
      replaces?: string;
      trial?: boolean;
    };
    try {
      parsed = JSON.parse(token) as typeof parsed;
    } catch {
      return { valid: false, transactionId: '', productId, environment: 'sandbox', ownershipType: 'purchased' };
    }
    return {
      valid: parsed.valid !== false && Boolean(parsed.transactionId),
      transactionId: parsed.transactionId ?? '',
      productId,
      environment: parsed.environment ?? 'sandbox',
      ownershipType: parsed.ownershipType ?? 'purchased',
      ...(parsed.pending ? { pending: true } : {}),
      ...(parsed.revoked ? { revoked: true } : {}),
      ...(parsed.accountToken ? { accountToken: parsed.accountToken } : {}),
      ...(parsed.tokenOnly ? { tokenOnly: true } : {}),
      ...(parsed.quantity ? { quantity: parsed.quantity } : {}),
      // a token with an end date describes a subscription, as a store's answer for a plan would
      ...(parsed.expiresAt
        ? {
            subscription: {
              key: parsed.key ?? parsed.transactionId ?? '',
              productId,
              state: parsed.state ?? 'active',
              expiresAt: new Date(parsed.expiresAt),
              autoRenews: parsed.autoRenews ?? true,
              trial: parsed.trial === true,
              replaces: parsed.replaces ?? null,
            },
          }
        : {}),
    };
  }
}

/**
 * The verifier a production deploy without store credentials gets: it refuses every receipt, the only safe answer
 * without verification. IAP_PURCHASES_OFF (or its older name IAP_ALLOW_STUB) lets such a deploy boot and nothing
 * more; it must never yield the stub, which accepts any JSON carrying a transactionId.
 */
export class UnavailableReceiptVerifier implements ReceiptVerifier {
  async verify(): Promise<VerifiedReceipt> {
    throw unavailable();
  }

  sells(): boolean {
    return false;
  }
}

function unavailable(): AppError {
  return new AppError('IAP_UNAVAILABLE', 503, 'purchases are not available on this deployment yet');
}

/** Each store's verifier, where the deployment has its credentials; a store without them refuses its receipts. */
export class StoreReceiptVerifier implements ReceiptVerifier {
  constructor(readonly stores: { apple?: AppleStore | null; google?: GooglePlay | null }) {}

  async verify(platform: IapPlatform, token: string, productId: string): Promise<VerifiedReceipt> {
    const store = this.stores[platform];
    if (!store) throw unavailable();
    return store.verify(token, productId);
  }

  async refreshSubscription(platform: IapPlatform, key: string): Promise<VerifiedReceipt | null> {
    const store = this.stores[platform];
    return store ? store.refreshSubscription(key) : null;
  }

  sells(platform: IapPlatform): boolean {
    return Boolean(this.stores[platform]);
  }
}

/** Store purchases are switched off, by the flag or its older name. */
export function purchasesOff(config: AppConfig): boolean {
  return config.IAP_PURCHASES_OFF === 'true' || config.IAP_ALLOW_STUB === 'true';
}

/** The store verifiers this deployment has credentials for, or null when it has none. */
export function storeVerifier(config: AppConfig, deps: { fetch?: typeof fetch } = {}): StoreReceiptVerifier | null {
  const appleKey = appleIapKey(config);
  const account = playServiceAccount(config);
  if (!appleKey && !account) return null;
  return new StoreReceiptVerifier({
    apple: appleKey ? new AppleStore(appleKey, deps) : null,
    google: account ? new GooglePlay(account, config.GOOGLE_PLAY_PACKAGE_NAME, deps) : null,
  });
}

/**
 * Selects the verifier for the environment. Production verifies with the stores it has credentials for, and without
 * any it is a hard error, so unverified receipts are never accepted; IAP_PURCHASES_OFF=true avoids the crash by
 * selecting the verifier that refuses, never one that approves. Elsewhere, store credentials try the stores' test
 * environments, and without them the stub runs.
 */
export function createReceiptVerifier(config: AppConfig, deps: { fetch?: typeof fetch } = {}): ReceiptVerifier {
  if (config.NODE_ENV === 'production') {
    if (purchasesOff(config)) return assertProductionVerifier(config, new UnavailableReceiptVerifier());
    const stores = storeVerifier(config, deps);
    if (!stores) {
      throw new Error(
        'IAP: no production receipt verifier configured (store credentials required). ' +
          'Set IAP_PURCHASES_OFF=true to boot with store purchases switched off.',
      );
    }
    return stores;
  }
  return storeVerifier(config, deps) ?? new StubReceiptVerifier();
}

/**
 * The last check before a verifier is used: under NODE_ENV=production a stub, however it arrived, stops the process
 * from starting. Returns the verifier it was given.
 */
export function assertProductionVerifier<T extends ReceiptVerifier>(config: AppConfig, verifier: T): T {
  if (config.NODE_ENV === 'production' && verifier instanceof StubReceiptVerifier) {
    throw new Error('IAP: the test receipt verifier must never run in production; it believes whatever a receipt says');
  }
  return verifier;
}
