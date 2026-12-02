import { Linking, Platform } from 'react-native';
import type * as Iap from 'expo-iap';

/**
 * The phone's own app store, as the checkout uses it: the products with their prices in the store's currency, the
 * store's purchase sheet, the purchases it delivers, and finishing one once the server has redeemed it. Everything
 * else in the app speaks to this interface, so the checkout can be tried without a phone.
 */

export type StorePlatform = 'apple' | 'google';

export type PeriodUnit = 'day' | 'week' | 'month' | 'year';

/** A stretch of time as the stores write it: so many days, weeks, months or years. */
export interface StorePeriod {
  unit: PeriodUnit;
  count: number;
}

/** A plan's cheaper start, as the store offers it to this account. */
export interface StoreIntro {
  /** what the start costs, as the store writes it; null for a free trial */
  price: string | null;
  /** how long the start lasts in all */
  lasts: StorePeriod;
  /** the unit `price` is paid by, when it is paid more than once during the start (a month at a time); null when once */
  per: PeriodUnit | null;
}

export interface StoreProduct {
  id: string;
  /** the price as the store writes it for this phone's storefront, e.g. "4,99 €" */
  price: string;
  /** the same price as a number, in `currency` */
  amount: number | null;
  currency: string | null;
  /** a pack of Zêr or Hevalo+ for a friend, both bought again and again, or a plan, which renews */
  kind: 'pack' | 'plan' | 'gift';
  /** a plan's cheaper start, where the store offers this account one */
  intro: StoreIntro | null;
  /** Play's token for the plan offer its purchase must name */
  offerToken: string | null;
}

export interface StorePurchase {
  productId: string;
  /** what the server checks with the store: the signed transaction, or Play's purchase token */
  token: string;
  pending: boolean;
  /** the store counts it finished already (a Play subscription acknowledged before), so only a restore asks again */
  settled: boolean;
  /** the library's own record, handed back to finish it */
  raw: unknown;
}

/** Why a purchase sheet did not end in a purchase. */
export type StoreFailure = 'cancelled' | 'pending' | 'owned' | 'unavailable' | 'network' | 'failed';

export interface PhoneStore {
  platform: StorePlatform;
  /** the store has its own sheet for offer codes (the App Store) */
  codes: boolean;
  connect(): Promise<boolean>;
  products(packs: readonly string[], plans: readonly string[], gifts: readonly string[]): Promise<StoreProduct[]>;
  /** Opens the store's purchase sheet; what comes of it arrives through `listen`. */
  buy(product: StoreProduct, accountToken: string): Promise<void>;
  listen(onPurchase: (purchase: StorePurchase) => void, onFailure: (failure: StoreFailure, productId: string | null) => void): () => void;
  finish(purchase: StorePurchase, consumable: boolean): Promise<void>;
  /** Purchases the store holds that were never finished: paid for while the app or the server was away. */
  unfinished(): Promise<StorePurchase[]>;
  /** Asks the store to sync with its account first, then lists the latest of everything it holds. */
  restore(): Promise<StorePurchase[]>;
  /** The store's own sheet for an offer code; what it gives arrives through `listen`. */
  redeemCode(): Promise<void>;
  /** The store's own page for managing subscriptions. */
  manage(productId: string | null): Promise<void>;
  disconnect(): Promise<void>;
}

/** The library, required rather than imported: the web bundle and tests must never load a native module, nor an old build. */
function library(): typeof Iap | null {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-iap') as typeof Iap;
  } catch {
    return null;
  }
}

function failureOf(lib: typeof Iap, error: { code?: unknown } | null | undefined): StoreFailure {
  const code = String(error?.code ?? '');
  if (lib.isUserCancelledError(error)) return 'cancelled';
  if (code === lib.ErrorCode.Pending || code === lib.ErrorCode.DeferredPayment) return 'pending';
  if (code === lib.ErrorCode.AlreadyOwned) return 'owned';
  if (code === lib.ErrorCode.NetworkError || code === lib.ErrorCode.ServiceTimeout || code === lib.ErrorCode.ServiceDisconnected) return 'network';
  if (code === lib.ErrorCode.IapNotAvailable || code === lib.ErrorCode.BillingUnavailable || code === lib.ErrorCode.ItemUnavailable || code === lib.ErrorCode.SkuNotFound) return 'unavailable';
  return 'failed';
}

export function purchaseOf(p: Iap.Purchase): StorePurchase | null {
  // a StoreKit transaction's signed form, or Play's token: both are what the server asks its store about
  const token = p.purchaseToken ?? p.transactionId ?? null;
  if (!token) return null;
  const settled = (p as Iap.PurchaseAndroid).isAcknowledgedAndroid === true;
  return { productId: p.productId, token, pending: p.purchaseState === 'pending', settled, raw: p };
}

/**
 * The newest transaction of each App Store subscription: StoreKit lists every renewal, and only the latest says where
 * the subscription stands now. Anything else is kept as it is.
 */
export function newestOf(purchases: Iap.Purchase[]): Iap.Purchase[] {
  const chain = (p: Iap.Purchase) => (p as Iap.PurchaseIOS).originalTransactionIdentifierIOS || null;
  const newest = new Map<string, Iap.Purchase>();
  for (const p of purchases) {
    const key = chain(p);
    if (key && (newest.get(key)?.transactionDate ?? -1) < p.transactionDate) newest.set(key, p);
  }
  return purchases.filter((p) => {
    const key = chain(p);
    return !key || newest.get(key) === p;
  });
}

const UNITS: Record<string, PeriodUnit> = { D: 'day', W: 'week', M: 'month', Y: 'year' };

/** An ISO 8601 period as Play writes a billing period ("P1M", "P1W", "P3D"), or null for anything else. */
export function isoPeriod(text: string | null | undefined): StorePeriod | null {
  const parts = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?$/.exec(text ?? '');
  if (!parts) return null;
  const found = (['Y', 'M', 'W', 'D'] as const).flatMap((letter, i) => (parts[i + 1] ? [{ unit: UNITS[letter]!, count: Number(parts[i + 1]) }] : []));
  // one part only: a period of mixed units is not one the stores offer
  return found.length === 1 && found[0]!.count > 0 ? found[0]! : null;
}

function unitOf(value: string | null | undefined): PeriodUnit | null {
  return value === 'day' || value === 'week' || value === 'month' || value === 'year' ? value : null;
}

/** A Play offer's first pricing phase as a cheaper start, when it has one before the plan's own price. */
function playIntro(offer: Iap.SubscriptionOffer): StoreIntro | null {
  const phases = offer.pricingPhasesAndroid?.pricingPhaseList ?? [];
  const first = phases[0];
  if (phases.length < 2 || !first) return null;
  const each = isoPeriod(first.billingPeriod);
  if (!each) return null;
  // finite recurring phases repeat their price each period; a non-recurring one is a single payment
  const times = first.recurrenceMode === 2 ? Math.max(1, first.billingCycleCount) : 1;
  const free = first.priceAmountMicros === '0';
  return { price: free ? null : first.formattedPrice, lasts: { unit: each.unit, count: each.count * times }, per: !free && times > 1 ? each.unit : null };
}

/** The App Store's introductory offer for this account, from the store's standard offer list or its own fields. */
function appleIntro(p: Iap.ProductSubscriptionIOS): StoreIntro | null {
  const listed = (p.subscriptionOffers ?? []).find((o) => o.type === 'introductory');
  const mode = listed?.paymentMode ?? p.introductoryPricePaymentModeIOS;
  const unit = unitOf(listed?.period?.unit ?? p.introductoryPriceSubscriptionPeriodIOS);
  const value = listed?.period?.value ?? 1;
  const times = listed?.periodCount ?? Number(p.introductoryPriceNumberOfPeriodsIOS ?? 1);
  if (!unit || !(value > 0) || !(times > 0) || (mode !== 'free-trial' && mode !== 'pay-as-you-go' && mode !== 'pay-up-front')) return null;
  const price = listed?.displayPrice || p.introductoryPriceIOS || null;
  if (mode !== 'free-trial' && !price) return null;
  return {
    price: mode === 'free-trial' ? null : price,
    lasts: { unit, count: value * times },
    per: mode === 'pay-as-you-go' && times > 1 ? unit : null,
  };
}

export function productOf(p: Iap.Product | Iap.ProductSubscription, kind: StoreProduct['kind'], introEligible: boolean): StoreProduct {
  const offers = 'subscriptionOffers' in p ? (p.subscriptionOffers ?? []) : [];
  // Play lists a plan's base offer, a single price for ever, beside any cheaper start it lets this account have
  const single = (o: Iap.SubscriptionOffer) => (o.pricingPhasesAndroid?.pricingPhaseList.length ?? 1) === 1;
  const base = p.platform === 'android' ? (offers.find((o) => single(o) && (!o.id || o.id === o.basePlanIdAndroid)) ?? offers.find(single) ?? offers[0]) : undefined;
  const introOffer = p.platform === 'android' ? offers.find((o) => o !== base && playIntro(o) !== null) : undefined;
  const intro =
    p.platform === 'ios' && p.type === 'subs' ? (introEligible ? appleIntro(p) : null) : introOffer ? playIntro(introOffer) : null;
  return {
    id: p.id,
    // on Play a plan's own price is its base offer's; the product's may be the first period's
    price: base?.displayPrice ?? p.displayPrice,
    amount: typeof base?.price === 'number' ? base.price : typeof p.price === 'number' ? p.price : null,
    currency: base?.currency ?? (p.currency || null),
    kind,
    intro,
    // the cheaper start is bought where Play offers it, so the price shown is the price paid
    offerToken: (introOffer ?? base)?.offerTokenAndroid ?? null,
  };
}

/** Whether this App Store account may still have a group's cheaper first period; a failed check says no. */
async function introEligibility(lib: typeof Iap, subs: Iap.ProductSubscription[]): Promise<Set<string>> {
  const groups = new Set(subs.flatMap((p) => (p.platform === 'ios' && p.subscriptionGroupIdIOS ? [p.subscriptionGroupIdIOS] : [])));
  const eligible = new Set<string>();
  for (const group of groups) if (await lib.isEligibleForIntroOfferIOS(group).catch(() => false)) eligible.add(group);
  return eligible;
}

/** The app's Android package, which the store's subscription page is opened for. */
const ANDROID_PACKAGE = 'app.hevalo.mobile';

/** Each store's subscriptions page on the web, for when its own sheet cannot be opened. */
export function subscriptionsUrl(platform: StorePlatform, productId: string | null): string {
  if (platform === 'apple') return 'https://apps.apple.com/account/subscriptions';
  const query = new URLSearchParams({ package: ANDROID_PACKAGE, ...(productId ? { sku: productId } : {}) });
  return `https://play.google.com/store/account/subscriptions?${query.toString()}`;
}

/** The phone's store, or null on the web and in a build without the store module. */
export function phoneStore(): PhoneStore | null {
  const lib = library();
  if (!lib) return null;
  const ios = Platform.OS === 'ios';
  const platform: StorePlatform = ios ? 'apple' : 'google';
  const ours = (list: Iap.Purchase[]) => list.flatMap((p) => purchaseOf(p) ?? []);
  return {
    platform,
    codes: ios,
    connect: async () => {
      try {
        return await lib.initConnection();
      } catch {
        return false;
      }
    },
    products: async (packs, plans, gifts) => {
      // a gift is a one-off purchase like a pack, listed and bought the same way
      const once = [...packs, ...gifts];
      const [inApp, subs] = await Promise.all([
        once.length > 0 ? lib.fetchProducts({ skus: once, type: 'in-app' }) : Promise.resolve([]),
        plans.length > 0 ? lib.fetchProducts({ skus: [...plans], type: 'subs' }) : Promise.resolve([]),
      ]);
      const listed = subs as Iap.ProductSubscription[];
      const eligible = await introEligibility(lib, listed);
      return [
        ...(inApp as Iap.Product[]).map((p) => productOf(p, gifts.includes(p.id) ? 'gift' : 'pack', false)),
        ...listed.map((p) => productOf(p, 'plan', p.platform === 'ios' && eligible.has(p.subscriptionGroupIdIOS ?? ''))),
      ];
    },
    buy: async (product, accountToken) => {
      if (product.kind === 'plan') {
        await lib.requestPurchase({
          type: 'subs',
          request: {
            apple: { sku: product.id, appAccountToken: accountToken },
            google: {
              skus: [product.id],
              obfuscatedAccountId: accountToken,
              ...(product.offerToken ? { subscriptionOffers: [{ sku: product.id, offerToken: product.offerToken }] } : {}),
            },
          },
        });
      } else {
        await lib.requestPurchase({
          type: 'in-app',
          request: { apple: { sku: product.id, appAccountToken: accountToken }, google: { skus: [product.id], obfuscatedAccountId: accountToken } },
        });
      }
    },
    listen: (onPurchase, onFailure) => {
      const bought = lib.purchaseUpdatedListener((p) => {
        const purchase = purchaseOf(p);
        if (purchase) onPurchase(purchase);
      });
      const failed = lib.purchaseErrorListener((e) => onFailure(failureOf(lib, e), e.productId ?? null));
      return () => {
        bought.remove();
        failed.remove();
      };
    },
    finish: async (purchase, consumable) => {
      await lib.finishTransaction({ purchase: purchase.raw as Iap.Purchase, isConsumable: consumable });
    },
    unfinished: async () => {
      if (!ios) return ours(await lib.getAvailablePurchases());
      // StoreKit lists its unfinished transactions, Zêr packs included, which the list of what is owned leaves out
      try {
        return ours(await lib.getPendingTransactionsIOS());
      } catch {
        // one unreadable transaction fails that list; redeeming a finished one again is answered as the same purchase
        return ours(newestOf(await lib.getAvailablePurchases({ onlyIncludeActiveItemsIOS: false })));
      }
    },
    restore: async () => {
      await lib.restorePurchases();
      // not only what is active, so a subscription in its grace period after a failed payment is restored too
      return ours(newestOf(await lib.getAvailablePurchases({ onlyIncludeActiveItemsIOS: false })));
    },
    redeemCode: async () => {
      if (ios) await lib.openRedeemOfferCode();
    },
    manage: async (productId) => {
      try {
        await lib.deepLinkToSubscriptions({ skuAndroid: productId, packageNameAndroid: ANDROID_PACKAGE });
      } catch {
        await Linking.openURL(subscriptionsUrl(platform, productId)).catch(() => undefined);
      }
    },
    disconnect: async () => {
      await lib.endConnection().catch(() => undefined);
    },
  };
}

/** Maps a thrown store error the same way a listener's is, for a purchase sheet that refused to open. */
export function storeFailureOf(error: unknown): StoreFailure {
  const lib = library();
  return lib ? failureOf(lib, error as { code?: unknown }) : 'unavailable';
}
