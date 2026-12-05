import { createHash, createPrivateKey, createSign } from 'node:crypto';
import { plusPlanForProduct, type SubscriptionState } from '@kurda/shared';
import type { AppConfig } from '../config/env.js';
import { AppError } from '../plugins/errors.js';
import type { StoreEvent, VerifiedReceipt } from './verifier.js';

/**
 * Google Play purchases, checked with the Play Developer API under the deployment's service account. What the app
 * sends, and what a real-time notification says, is only the purchase token to ask Play about; a refund counts once
 * Play lists the purchase as voided.
 */

export const PLAY_API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
export const PLAY_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const PLAY_SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
const TIMEOUT_MS = 10_000;
/** Play keeps voided purchases listed for 30 days; a notice looks back a little less. */
const VOIDED_LOOKBACK_MS = 29 * 86_400_000;

export interface PlayServiceAccount {
  clientEmail: string;
  /** the account's private key, as PEM */
  privateKey: string;
}

/** The deployment's service account, from its JSON key (as is, or base64), or null when unset. */
export function playServiceAccount(config: AppConfig): PlayServiceAccount | null {
  const raw = config.GOOGLE_PLAY_SERVICE_ACCOUNT?.trim();
  if (!raw) return null;
  const text = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  let json: { client_email?: unknown; private_key?: unknown };
  try {
    json = JSON.parse(text) as typeof json;
  } catch {
    throw new Error('GOOGLE_PLAY_SERVICE_ACCOUNT is not a service account JSON key (as is, or base64-encoded)');
  }
  if (typeof json.client_email !== 'string' || typeof json.private_key !== 'string') {
    throw new Error('GOOGLE_PLAY_SERVICE_ACCOUNT has no client_email or private_key');
  }
  return { clientEmail: json.client_email, privateKey: json.private_key.replace(/\\n/g, '\n') };
}

/** A Play purchase's transaction id: its order id, or for a purchase without one (some test purchases) its token's hash. */
export function playTransactionId(orderId: string | null | undefined, purchaseToken: string): string {
  return orderId?.trim() || `token:${createHash('sha256').update(purchaseToken).digest('hex').slice(0, 48)}`;
}

interface ProductPurchase {
  /** 0 purchased, 1 cancelled, 2 pending */
  purchaseState?: number;
  orderId?: string;
  /** 0 a test purchase, 1 a promo code, 2 rewarded; absent for a purchase paid for */
  purchaseType?: number;
  obfuscatedExternalAccountId?: string;
  quantity?: number;
  /** how many of `quantity` have not been refunded; a refund leaves `purchaseState` as purchased */
  refundableQuantity?: number;
}

interface SubscriptionPurchaseV2 {
  subscriptionState?: string;
  latestOrderId?: string;
  linkedPurchaseToken?: string;
  testPurchase?: object;
  externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
  lineItems?: Array<{
    productId?: string;
    expiryTime?: string;
    autoRenewingPlan?: { autoRenewEnabled?: boolean };
    /** the phase of the offer the item is in now; `freeTrial` while nothing has been paid */
    offerPhase?: { freeTrial?: object };
  }>;
}

interface DeveloperNotification {
  packageName?: string;
  eventTimeMillis?: string;
  subscriptionNotification?: { purchaseToken?: string };
  voidedPurchaseNotification?: { purchaseToken?: string; orderId?: string; productType?: number };
}

/** Play's subscription states as the server keeps them; a paused or held subscription gives no access. */
const PLAY_STATES: Record<string, SubscriptionState> = {
  SUBSCRIPTION_STATE_ACTIVE: 'active',
  SUBSCRIPTION_STATE_CANCELED: 'canceled',
  SUBSCRIPTION_STATE_IN_GRACE_PERIOD: 'grace',
  SUBSCRIPTION_STATE_ON_HOLD: 'on_hold',
  SUBSCRIPTION_STATE_PAUSED: 'on_hold',
  SUBSCRIPTION_STATE_PENDING: 'pending',
  SUBSCRIPTION_STATE_EXPIRED: 'expired',
  SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED: 'expired',
};

function invalid(productId: string): VerifiedReceipt {
  return { valid: false, transactionId: '', productId, environment: 'production', ownershipType: 'purchased' };
}

function storeDown(detail: string): AppError {
  return new AppError('STORE_UNAVAILABLE', 503, `Google Play could not be asked: ${detail}`);
}

export class GooglePlay {
  private readonly fetch: typeof fetch;
  private readonly timeoutMs: number;
  private access: { token: string; until: number } | null = null;

  constructor(
    private readonly account: PlayServiceAccount,
    private readonly packageName: string,
    deps: { fetch?: typeof fetch; timeoutMs?: number } = {},
  ) {
    this.fetch = deps.fetch ?? ((input, init) => fetch(input, init));
    this.timeoutMs = deps.timeoutMs ?? TIMEOUT_MS;
  }

  /** A service-account assertion (RS256), exchanged for an access token that is kept until shortly before it ends. */
  private async accessToken(now: number = Date.now()): Promise<string> {
    if (this.access && this.access.until > now + 60_000) return this.access.token;
    const iat = Math.floor(now / 1000);
    const encode = (json: unknown) => Buffer.from(JSON.stringify(json), 'utf8').toString('base64url');
    const claims = { iss: this.account.clientEmail, scope: PLAY_SCOPE, aud: PLAY_TOKEN_URL, iat, exp: iat + 3600 };
    const input = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode(claims)}`;
    const assertion = `${input}.${createSign('SHA256').update(input).sign(createPrivateKey(this.account.privateKey)).toString('base64url')}`;
    let res: Response;
    try {
      res = await this.fetch(PLAY_TOKEN_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw storeDown('no answer to the sign-in');
    }
    const body = (await res.json().catch(() => null)) as { access_token?: unknown; expires_in?: unknown } | null;
    if (!res.ok || typeof body?.access_token !== 'string') throw storeDown(`the sign-in was refused (${res.status})`);
    const seconds = typeof body.expires_in === 'number' ? body.expires_in : 3600;
    this.access = { token: body.access_token, until: now + seconds * 1000 };
    return this.access.token;
  }

  /** A read of this app's purchases; null for a token Play does not know or no longer keeps. */
  private async get<T>(path: string): Promise<T | null> {
    const token = await this.accessToken();
    let res: Response;
    try {
      res = await this.fetch(`${PLAY_API}/${encodeURIComponent(this.packageName)}${path}`, {
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw storeDown('no answer');
    }
    if (res.status === 400 || res.status === 404 || res.status === 410) return null;
    if (res.status === 401) this.access = null;
    if (!res.ok) throw storeDown(`status ${res.status}`);
    return (await res.json()) as T;
  }

  /** A subscription by its purchase token; `productId`, when given, is the product the app says it bought. */
  private async subscription(purchaseToken: string, productId?: string): Promise<VerifiedReceipt | null> {
    const sub = await this.get<SubscriptionPurchaseV2>(`/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`);
    const items = sub?.lineItems ?? [];
    const item = productId ? items.find((i) => i.productId === productId) : items[0];
    if (!sub || !item?.productId) return null;
    const ends = items.map((i) => Date.parse(i.expiryTime ?? '')).filter(Number.isFinite);
    const state = PLAY_STATES[sub.subscriptionState ?? ''] ?? 'expired';
    return {
      valid: true,
      transactionId: playTransactionId(sub.latestOrderId, purchaseToken),
      productId: item.productId,
      environment: sub.testPurchase ? 'sandbox' : 'production',
      ownershipType: 'purchased',
      ...(state === 'pending' ? { pending: true } : {}),
      accountToken: sub.externalAccountIdentifiers?.obfuscatedExternalAccountId ?? null,
      subscription: {
        key: purchaseToken,
        productId: item.productId,
        state,
        expiresAt: ends.length > 0 ? new Date(Math.max(...ends)) : null,
        autoRenews: item.autoRenewingPlan?.autoRenewEnabled === true,
        trial: item.offerPhase?.freeTrial !== undefined,
        replaces: sub.linkedPurchaseToken ?? null,
      },
    };
  }

  /** What the app sent (a purchase token) for `productId`, as Play has it. */
  async verify(purchaseToken: string, productId: string): Promise<VerifiedReceipt> {
    if (plusPlanForProduct(productId)) return (await this.subscription(purchaseToken, productId)) ?? invalid(productId);
    const bought = await this.get<ProductPurchase>(
      `/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}`,
    );
    if (!bought || bought.purchaseState === 1) return invalid(productId);
    const quantity = bought.quantity ?? 1;
    const kept = typeof bought.refundableQuantity === 'number' ? Math.min(quantity, bought.refundableQuantity) : quantity;
    return {
      valid: true,
      transactionId: playTransactionId(bought.orderId, purchaseToken),
      productId,
      environment: bought.purchaseType === 0 ? 'sandbox' : 'production',
      ownershipType: 'purchased',
      ...(bought.purchaseState === 2 ? { pending: true } : {}),
      ...(kept <= 0 ? { revoked: true } : {}),
      accountToken: bought.obfuscatedExternalAccountId ?? null,
      quantity: Math.max(kept, 0),
    };
  }

  /** A subscription as it stands now, by its purchase token. */
  refreshSubscription(purchaseToken: string): Promise<VerifiedReceipt | null> {
    return this.subscription(purchaseToken);
  }

  /** Whether Play lists a purchase as voided (refunded or charged back) since `since`, and its order id there. */
  async voided(purchaseToken: string, since: number, now: number = Date.now()): Promise<{ orderId: string | null } | null> {
    const startTime = Math.max(now - VOIDED_LOOKBACK_MS, since - 86_400_000);
    let page: string | undefined;
    for (let pages = 0; pages < 5; pages++) {
      const query = new URLSearchParams({ startTime: String(startTime), type: '1', maxResults: '1000', ...(page ? { token: page } : {}) });
      const list = await this.get<{ voidedPurchases?: Array<{ purchaseToken?: string; orderId?: string }>; tokenPagination?: { nextPageToken?: string } }>(
        `/purchases/voidedpurchases?${query.toString()}`,
      );
      const hit = list?.voidedPurchases?.find((v) => v.purchaseToken === purchaseToken);
      if (hit) return { orderId: hit.orderId ?? null };
      page = list?.tokenPagination?.nextPageToken;
      if (!page) return null;
    }
    return null;
  }

  /**
   * A real-time developer notification, as Pub/Sub pushes it (the message's base64 data). A subscription's notice
   * refreshes it from Play; a voided purchase counts only once Play lists it as voided.
   */
  async notification(data: string): Promise<StoreEvent[]> {
    let note: DeveloperNotification;
    try {
      note = JSON.parse(Buffer.from(data, 'base64').toString('utf8')) as DeveloperNotification;
    } catch {
      return [];
    }
    if (note.packageName !== this.packageName) return [];
    const subscriptionToken = note.subscriptionNotification?.purchaseToken;
    if (subscriptionToken) {
      const receipt = await this.subscription(subscriptionToken);
      return receipt ? [{ kind: 'subscription', platform: 'google', receipt }] : [];
    }
    const voided = note.voidedPurchaseNotification;
    if (!voided?.purchaseToken) return [];
    const listed = await this.voided(voided.purchaseToken, Number(note.eventTimeMillis) || Date.now());
    if (!listed) return [];
    if (voided.productType === 1) {
      const receipt = await this.subscription(voided.purchaseToken);
      return receipt?.subscription ? [{ kind: 'subscription', platform: 'google', receipt: { ...receipt, revoked: true, subscription: { ...receipt.subscription, state: 'revoked' } } }] : [];
    }
    return [{ kind: 'refund', platform: 'google', transactionId: playTransactionId(voided.orderId ?? listed.orderId, voided.purchaseToken) }];
  }
}
