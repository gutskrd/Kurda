import {
  PLUS_PLANS,
  ZER_PACKS,
  FAMILY_MONTHLY_STORE_ID,
  plusGiftForProduct,
  plusPlanForProduct,
  zerPackForProduct,
  type CheckoutRefusal,
  type CheckoutView,
  type PlusMembershipView,
  type RedeemAnswer,
} from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiError } from '../api/types';
import { storeFailureOf, type PhoneStore, type StoreFailure, type StorePurchase, type StoreProduct } from './store';

/**
 * The phone checkout, apart from any screen: whether this account may buy, the store's products and prices, and each
 * purchase from the store's sheet through the server's redeem to finishing it with the store. A purchase is finished
 * only once the server has it; one the server could not be asked about stays with the store and is tried again at
 * the next start, and the server answers a repeat as the same purchase.
 */

/** Why buying is not offered: the web, the server's word, or a store that would not connect or list anything. */
export type CheckoutAvailability = 'loading' | 'open' | 'web' | CheckoutRefusal | 'store';

/** Why a purchase did not land. */
export type CheckoutTrouble = 'store' | 'network' | 'unavailable' | 'otherAccount' | 'notAllowed' | 'invalid';

/** Where the latest purchase or restore stands, for the screen that started it to say calmly. */
export type CheckoutStatus =
  | { phase: 'idle' }
  /** the store's purchase sheet is open */
  | { phase: 'buying'; productId: string }
  /** paid; the server is checking it with the store */
  | { phase: 'confirming'; productId: string }
  | { phase: 'done'; productId: string; answer: RedeemAnswer }
  /** the store is waiting for the payment, or for a parent's approval */
  | { phase: 'pending'; productId: string | null }
  | { phase: 'cancelled'; productId: string | null }
  /** paid, but the server could not be reached: the store keeps it, and it is tried again */
  | { phase: 'kept'; productId: string }
  | { phase: 'failed'; productId: string | null; why: CheckoutTrouble }
  | { phase: 'restoring' }
  | { phase: 'restored'; count: number };

export interface CheckoutState {
  availability: CheckoutAvailability;
  products: Readonly<Record<string, StoreProduct>>;
  status: CheckoutStatus;
  membership: PlusMembershipView | null;
  /** the purse after a pack landed */
  balance: number | null;
}

/**
 * The store ids the app sells: the packs, and the plans with the family plan by the month the store also lists. What
 * is shown of them follows the sale switches (`useCanBuy`); a purchase of any of them is always redeemed.
 */
export const PACK_IDS: readonly string[] = ZER_PACKS.map((p) => p.productId);
export const PLAN_IDS: readonly string[] = [...PLUS_PLANS.map((p) => p.storeId), FAMILY_MONTHLY_STORE_ID];

export const CLOSED: CheckoutState = { availability: 'loading', products: {}, status: { phase: 'idle' }, membership: null, balance: null };

/** A store failure as the screen says it. */
function troubleOf(failure: StoreFailure): CheckoutTrouble {
  return failure === 'network' ? 'network' : failure === 'unavailable' ? 'unavailable' : 'store';
}

/** What the server's refusal of a redeem means for the purchase: still waiting, never to land here, or try again later. */
function refusalOf(error: ApiError): { pending: true } | { trouble: CheckoutTrouble } | { keep: true } {
  switch (error.code) {
    case 'PURCHASE_PENDING':
      return { pending: true };
    case 'OTHER_ACCOUNT':
      return { trouble: 'otherAccount' };
    case 'PURCHASE_NOT_ALLOWED':
      return { trouble: 'notAllowed' };
    case 'INVALID_RECEIPT':
    case 'UNKNOWN_PRODUCT':
    case 'WRONG_ENVIRONMENT':
      return { trouble: 'invalid' };
    default:
      return { keep: true };
  }
}

export interface CheckoutDeps {
  client: ApiClient;
  /** null on the web, where nothing is sold */
  store: PhoneStore | null;
  /** the account became a member or its membership moved, so what /me says is read again */
  onMembership?: () => void;
}

export class Checkout {
  private state: CheckoutState = CLOSED;
  private readonly watchers = new Set<() => void>();
  private stopListening: (() => void) | null = null;
  private accountToken: string | null = null;
  /** purchases in hand, by token, so the listener and a restore never redeem one twice at once */
  private readonly inHand = new Set<string>();
  /** each start's number: a start overtaken by a stop, or by a later start, goes no further */
  private run = 0;

  constructor(private readonly deps: CheckoutDeps) {}

  get = (): CheckoutState => this.state;

  subscribe = (watcher: () => void): (() => void) => {
    this.watchers.add(watcher);
    return () => this.watchers.delete(watcher);
  };

  private set(next: Partial<CheckoutState>): void {
    this.state = { ...this.state, ...next };
    for (const watcher of this.watchers) watcher();
  }

  /** Asks the server whether this account may buy, then the store for its products, and picks up unfinished purchases. */
  async start(): Promise<void> {
    const { client, store } = this.deps;
    const run = ++this.run;
    const live = () => run === this.run;
    const [checkout] = await Promise.all([client.get<CheckoutView>('/iap/checkout'), this.refreshMembership()]);
    if (!live()) return;
    if (!store) return this.set({ availability: 'web' });
    if (!checkout.ok) return this.set({ availability: 'off' });
    if (!checkout.data.open || !checkout.data.accountToken) return this.set({ availability: checkout.data.reason ?? 'off' });
    this.accountToken = checkout.data.accountToken;
    const connected = await store.connect();
    if (!live()) return;
    if (!connected) return this.set({ availability: 'store' });
    const listed = await store.products(PACK_IDS, PLAN_IDS).catch(() => [] as StoreProduct[]);
    if (!live()) return;
    if (listed.length === 0) return this.set({ availability: 'store' });
    this.stopListening = store.listen(
      (purchase) => void this.redeem(purchase, false),
      (failure, productId) => this.failed(failure, productId),
    );
    this.set({ availability: 'open', products: Object.fromEntries(listed.map((p) => [p.id, p])) });
    // a purchase paid for while the app or the server was away lands now
    const held = await store.unfinished().catch(() => [] as StorePurchase[]);
    for (const purchase of held) if (this.ours(purchase)) await this.redeem(purchase, true);
  }

  async stop(): Promise<void> {
    this.run++;
    this.stopListening?.();
    this.stopListening = null;
    await this.deps.store?.disconnect();
  }

  async refreshMembership(): Promise<void> {
    const res = await this.deps.client.get<PlusMembershipView>('/me/plus');
    if (res.ok) this.set({ membership: res.data });
  }

  private ours(purchase: StorePurchase): boolean {
    const id = purchase.productId;
    return zerPackForProduct(id) !== null || plusPlanForProduct(id) !== null || plusGiftForProduct(id) !== null;
  }

  /** A purchase sheet is open, or the server is checking one, or a restore runs: one at a time. */
  busy(): boolean {
    const { phase } = this.state.status;
    return phase === 'buying' || phase === 'confirming' || phase === 'restoring';
  }

  /** Opens the store's purchase sheet for a product; the outcome arrives from the store. */
  async buy(productId: string): Promise<void> {
    const { store } = this.deps;
    const product = this.state.products[productId];
    if (!store || this.state.availability !== 'open' || !this.accountToken || this.busy()) return;
    if (!product) return this.set({ status: { phase: 'failed', productId, why: 'unavailable' } });
    this.set({ status: { phase: 'buying', productId } });
    try {
      await store.buy(product, this.accountToken);
    } catch (err) {
      this.failed(storeFailureOf(err), productId);
    }
  }

  private failed(failure: StoreFailure, productId: string | null): void {
    // the sheet's answer belongs to the purchase it was opened for; one already past the sheet keeps its own word
    if (this.state.status.phase === 'confirming' || this.state.status.phase === 'done') return;
    if (failure === 'cancelled') return this.set({ status: { phase: 'cancelled', productId } });
    if (failure === 'pending') return this.set({ status: { phase: 'pending', productId } });
    // a plan the store says is already this phone's: what it holds is restored instead
    if (failure === 'owned') {
      this.set({ status: { phase: 'idle' } });
      return void this.restore();
    }
    this.set({ status: { phase: 'failed', productId, why: troubleOf(failure) } });
  }

  /**
   * Redeems a purchase with the server and finishes it with the store once the server has it. `quiet` for one picked
   * up at start or in a restore, which updates what it changed without speaking over the screen.
   */
  private async redeem(purchase: StorePurchase, quiet: boolean): Promise<'landed' | 'not'> {
    const { client, store } = this.deps;
    if (!store || !this.ours(purchase) || this.inHand.has(purchase.token)) return 'not';
    this.inHand.add(purchase.token);
    try {
      if (purchase.pending) {
        if (!quiet) this.set({ status: { phase: 'pending', productId: purchase.productId } });
        return 'not';
      }
      if (!quiet) this.set({ status: { phase: 'confirming', productId: purchase.productId } });
      const res = await client.post<RedeemAnswer>('/iap/redeem', { platform: store.platform, productId: purchase.productId, receipt: purchase.token });
      if (res.ok) {
        // a finish that fails leaves the purchase with the store, which hands it back at the next start as a repeat
        // Zêr and Hevalo+ for a friend are bought again and again, so the store is told they were used up
        await store.finish(purchase, res.data.kind !== 'plus').catch(() => undefined);
        if (res.data.kind === 'zer') this.set({ balance: res.data.balance });
        else if (res.data.kind === 'plus') {
          this.set({ membership: res.data.membership });
          this.deps.onMembership?.();
        }
        if (!quiet) this.set({ status: { phase: 'done', productId: purchase.productId, answer: res.data } });
        return 'landed';
      }
      const refusal = refusalOf(res.error);
      if (!quiet) {
        if ('pending' in refusal) this.set({ status: { phase: 'pending', productId: purchase.productId } });
        else if ('trouble' in refusal) this.set({ status: { phase: 'failed', productId: purchase.productId, why: refusal.trouble } });
        else this.set({ status: { phase: 'kept', productId: purchase.productId } });
      }
      return 'not';
    } finally {
      this.inHand.delete(purchase.token);
    }
  }

  /** Restore purchases: the store syncs with its account, and whatever it holds of Hevalo's is redeemed again. */
  async restore(): Promise<void> {
    const { store } = this.deps;
    if (!store || this.state.availability !== 'open' || this.busy()) return;
    this.set({ status: { phase: 'restoring' } });
    let held: StorePurchase[];
    try {
      held = await store.restore();
    } catch (err) {
      return this.set({ status: { phase: 'failed', productId: null, why: troubleOf(storeFailureOf(err)) } });
    }
    let count = 0;
    for (const purchase of held) if ((await this.redeem(purchase, true)) === 'landed') count++;
    await this.refreshMembership();
    this.set({ status: { phase: 'restored', count } });
  }

  /** The store's own page for the subscription: where it is renewed, changed or cancelled. */
  async manage(): Promise<void> {
    await this.deps.store?.manage(this.state.membership?.subscription?.productId ?? null).catch(() => undefined);
  }

  /** The screen has said what happened. */
  dismiss(): void {
    if (!this.busy()) this.set({ status: { phase: 'idle' } });
  }
}
