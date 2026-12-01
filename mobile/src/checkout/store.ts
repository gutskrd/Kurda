import { Platform } from 'react-native';
import type * as Iap from 'expo-iap';

/**
 * The phone's own app store, as the checkout uses it: the products with their prices in the store's currency, the
 * store's purchase sheet, the purchases it delivers, and finishing one once the server has redeemed it. Everything
 * else in the app speaks to this interface, so the checkout can be tried without a phone.
 */

export type StorePlatform = 'apple' | 'google';

export interface StoreProduct {
  id: string;
  /** the price as the store writes it for this phone's storefront, e.g. "4,99 €" */
  price: string;
  /** the same price as a number, in `currency` */
  amount: number | null;
  currency: string | null;
  kind: 'pack' | 'plan';
  /** what a plan's first period costs, where the store offers a cheaper one */
  introPrice: string | null;
  /** Play's token for a plan's base offer, which its purchase must name */
  offerToken: string | null;
}

export interface StorePurchase {
  productId: string;
  /** what the server checks with the store: the signed transaction, or Play's purchase token */
  token: string;
  pending: boolean;
  /** the library's own record, handed back to finish it */
  raw: unknown;
}

/** Why a purchase sheet did not end in a purchase. */
export type StoreFailure = 'cancelled' | 'pending' | 'owned' | 'unavailable' | 'network' | 'failed';

export interface PhoneStore {
  platform: StorePlatform;
  connect(): Promise<boolean>;
  products(packs: readonly string[], plans: readonly string[]): Promise<StoreProduct[]>;
  /** Opens the store's purchase sheet; what comes of it arrives through `listen`. */
  buy(product: StoreProduct, accountToken: string): Promise<void>;
  listen(onPurchase: (purchase: StorePurchase) => void, onFailure: (failure: StoreFailure, productId: string | null) => void): () => void;
  finish(purchase: StorePurchase, consumable: boolean): Promise<void>;
  /** Purchases the store holds that were never finished, and the subscriptions it holds. */
  unfinished(): Promise<StorePurchase[]>;
  /** Asks the store to sync with its account first, then lists what it holds. */
  restore(): Promise<StorePurchase[]>;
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

function purchaseOf(p: Iap.Purchase): StorePurchase | null {
  // a StoreKit transaction's signed form, or Play's token: both are what the server asks its store about
  const token = p.purchaseToken ?? p.transactionId ?? null;
  if (!token) return null;
  return { productId: p.productId, token, pending: p.purchaseState === 'pending', raw: p };
}

function productOf(p: Iap.Product | Iap.ProductSubscription, kind: StoreProduct['kind']): StoreProduct {
  const offers = 'subscriptionOffers' in p ? (p.subscriptionOffers ?? []) : [];
  // Play lists a plan's base offer, with no offer id, beside any discounted one; the base is bought, a discount shown
  const base = offers.find((o) => !o.id || o.id === o.basePlanIdAndroid) ?? offers[0];
  const intro = offers.find((o) => o !== base && o.paymentMode === 'pay-as-you-go');
  const iosIntro = p.platform === 'ios' && p.type === 'subs' ? (p.introductoryPriceIOS ?? null) : null;
  return {
    id: p.id,
    price: p.displayPrice,
    amount: typeof p.price === 'number' ? p.price : null,
    currency: p.currency || null,
    kind,
    introPrice: iosIntro ?? intro?.displayPrice ?? null,
    offerToken: base?.offerTokenAndroid ?? null,
  };
}

/** The phone's store, or null on the web and in a build without the store module. */
export function phoneStore(): PhoneStore | null {
  const lib = library();
  if (!lib) return null;
  const platform: StorePlatform = Platform.OS === 'ios' ? 'apple' : 'google';
  return {
    platform,
    connect: async () => {
      try {
        return await lib.initConnection();
      } catch {
        return false;
      }
    },
    products: async (packs, plans) => {
      const [inApp, subs] = await Promise.all([
        packs.length > 0 ? lib.fetchProducts({ skus: [...packs], type: 'in-app' }) : Promise.resolve([]),
        plans.length > 0 ? lib.fetchProducts({ skus: [...plans], type: 'subs' }) : Promise.resolve([]),
      ]);
      return [
        ...(inApp as Iap.Product[]).map((p) => productOf(p, 'pack')),
        ...(subs as Iap.ProductSubscription[]).map((p) => productOf(p, 'plan')),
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
    unfinished: async () => (await lib.getAvailablePurchases()).flatMap((p) => purchaseOf(p) ?? []),
    restore: async () => {
      await lib.restorePurchases();
      return (await lib.getAvailablePurchases()).flatMap((p) => purchaseOf(p) ?? []);
    },
    manage: async (productId) => {
      await lib.deepLinkToSubscriptions({ skuAndroid: productId, packageNameAndroid: ANDROID_PACKAGE });
    },
    disconnect: async () => {
      await lib.endConnection().catch(() => undefined);
    },
  };
}

/** The app's Android package, which the store's subscription page is opened for. */
const ANDROID_PACKAGE = 'app.hevalo.mobile';

/** Maps a thrown store error the same way a listener's is, for a purchase sheet that refused to open. */
export function storeFailureOf(error: unknown): StoreFailure {
  const lib = library();
  return lib ? failureOf(lib, error as { code?: unknown }) : 'unavailable';
}
