/**
 * The phone checkout as the app and the server speak of it: which store products are Zêr packs and which are Hevalo+,
 * who may start a purchase, what a redeemed purchase gave, and where a membership stands. Prices are the stores' own;
 * the server decides everything that is granted.
 */
import { PLUS_PLANS, type PlusPlanId } from './plus.js';
import { ZER_PACKS, type ZerPack } from './zer.js';

/** The family plan billed by the month, which the stores also list (docs/money/hevalo-plus.md); the app offers the yearly. */
export const FAMILY_MONTHLY_STORE_ID = 'app.hevalo.family.monthly';

/** The Hevalo+ plan a store product makes someone a member by, or null for anything else. */
export function plusPlanForProduct(productId: string): PlusPlanId | null {
  if (productId === FAMILY_MONTHLY_STORE_ID) return 'family';
  return PLUS_PLANS.find((plan) => plan.storeId === productId)?.id ?? null;
}

/** The Zêr pack a store product is, or null. */
export function zerPackForProduct(productId: string): ZerPack | null {
  return ZER_PACKS.find((pack) => pack.productId === productId) ?? null;
}

/**
 * Why the server will not let an account start a purchase: the store purchases are off on this server, the account is
 * not known to be an adult (under 18, of unknown age, a guest or a child's profile), or a parent switched buying off.
 */
export type CheckoutRefusal = 'off' | 'age' | 'parent';

/** GET /iap/checkout: whether this account may buy now, and the token the store purchase carries to tie it to the account. */
export interface CheckoutView {
  open: boolean;
  reason?: CheckoutRefusal;
  /** a UUID, passed to the store with every purchase; only while `open` */
  accountToken?: string;
}

/**
 * Where a store subscription stands. A member keeps Hevalo+ while it is active, in a grace period after a failed
 * payment, or cancelled but not yet at its end; on hold, expired, revoked (refunded) or waiting for payment, not.
 */
export type SubscriptionState = 'active' | 'grace' | 'canceled' | 'on_hold' | 'expired' | 'revoked' | 'pending';

/** The states a subscription gives Hevalo+ in, until its end. */
export const SUBSCRIPTION_ACCESS_STATES: readonly SubscriptionState[] = ['active', 'grace', 'canceled'];

export type StorePlatform = 'apple' | 'google';

/** A store subscription as its member sees it on the Hevalo+ page. */
export interface PlusSubscriptionView {
  plan: PlusPlanId;
  productId: string;
  platform: StorePlatform;
  state: SubscriptionState;
  autoRenews: boolean;
  /** when it renews or, without renewal, ends: an ISO date-time */
  expiresAt: string | null;
}

/** GET /me/plus: whether the account is a member, until when, by what, and its own store subscription if it has one. */
export interface PlusMembershipView {
  member: boolean;
  until: string | null;
  /** a store subscription of the account's own, a family's plan, or a membership the team gave */
  via: 'store' | 'family' | 'grant' | null;
  subscription: PlusSubscriptionView | null;
}

/** A Zêr pack bought through a store, as its buyer's purchase history lists it. */
export interface ZerReceiptView {
  transactionId: string;
  productId: string;
  platform: StorePlatform;
  zer: number;
  /** landed, held for review, or refunded by the store */
  status: 'granted' | 'held' | 'refunded';
  createdAt: string;
}

/** A store subscription to Hevalo+, as its buyer's purchase history lists it. */
export interface SubscriptionReceiptView extends PlusSubscriptionView {
  startedAt: string;
}

/** GET /me/iap/receipts: the account's own store purchases, newest first. */
export interface PurchaseHistoryView {
  receipts: ZerReceiptView[];
  subscriptions: SubscriptionReceiptView[];
}

/** POST /iap/redeem: a pack's Zêr landed (or held for review), or a plan made the account a member. */
export type RedeemAnswer =
  | { kind: 'zer'; granted: boolean; duplicate: boolean; held: boolean; zer: number; balance: number }
  | { kind: 'plus'; plan: PlusPlanId; duplicate: boolean; membership: PlusMembershipView };
