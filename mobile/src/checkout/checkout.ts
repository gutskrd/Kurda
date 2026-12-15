import {
  PLUS_GIFTS,
  PLUS_PLANS,
  ZER_PACKS,
  FAMILY_MONTHLY_STORE_ID,
  plusGiftForProduct,
  plusPlanForProduct,
  zerPackForProduct,
  type CheckoutRefusal,
  type CheckoutView,
  type PlusFrom,
  type PlusGiftId,
  type PlusMembershipView,
  type RedeemAnswer,
} from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiError } from '../api/types';
import { storeFailureOf, type PhoneStore, type StoreFailure, type StorePeriod, type StorePlatform, type StorePurchase, type StoreProduct } from './store';

/**
 * The phone checkout, apart from any screen: whether this account may buy, the store's products and prices, and each
 * purchase from the store's sheet through the server's redeem to finishing it with the store. A purchase is finished
 * only once the server has it; one the server could not be asked about stays with the store and is tried again when
 * the app starts, comes back to the foreground or is back online, and the server answers a repeat as the same purchase.
 */

/**
 * Why buying is not offered: the web, the server's word, Hevalo or the store out of reach for now (both tried again),
 * or open.
 */
export type CheckoutAvailability = 'loading' | 'open' | 'web' | CheckoutRefusal | 'store' | 'offline';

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
  /** the store is waiting for the payment, or for someone's approval */
  | { phase: 'pending'; productId: string | null }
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
  /** the store takes offer codes in a sheet of its own */
  codes: boolean;
  /** this phone's store, whose subscriptions it can manage; none on the web */
  platform: StorePlatform | null;
  /**
   * Hevalo+ bought for a friend that landed in the gift bag and has not been told of yet, oldest first: one landed
   * quietly (picked up as the app came back) or after its screen was closed is said where the bag's news is
   */
  giftsLanded: readonly PlusGiftId[];
}

/**
 * The store ids the app sells: the packs, and the plans with the family plan by the month the store also lists. What
 * is shown of them follows the sale switches (`useCanBuy`); a purchase of any of them is always redeemed.
 */
export const PACK_IDS: readonly string[] = ZER_PACKS.map((p) => p.productId);
export const PLAN_IDS: readonly string[] = [...PLUS_PLANS.map((p) => p.storeId), FAMILY_MONTHLY_STORE_ID];
/** Hevalo+ for a friend, a month or a year: bought one at a time and given from the gift bag. */
export const GIFT_IDS: readonly string[] = PLUS_GIFTS.map((g) => g.storeId);

export const CLOSED: CheckoutState = {
  availability: 'loading',
  products: {},
  status: { phase: 'idle' },
  membership: null,
  balance: null,
  codes: false,
  platform: null,
  giftsLanded: [],
};

/** The day a stretch of time from `from` ends: when a plan's cheaper start gives way to its own price. */
export function periodEnd(period: StorePeriod, from: Date = new Date()): Date {
  const end = new Date(from);
  if (period.unit === 'day') end.setDate(end.getDate() + period.count);
  else if (period.unit === 'week') end.setDate(end.getDate() + period.count * 7);
  else if (period.unit === 'month') end.setMonth(end.getMonth() + period.count);
  else end.setFullYear(end.getFullYear() + period.count);
  return end;
}

/** How long after the offer code sheet opens a purchase from the store is taken to be what the code gave. */
const CODE_MS = 15 * 60_000;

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
    // a plan the store shared from a relative's purchase is theirs, as one bought on another account is
    case 'SHARED_PLAN':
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

/** Whether a redeemed purchase gives something now: Zêr in the purse, or a membership in force. */
function gives(answer: RedeemAnswer): boolean {
  if (answer.kind === 'zer') return answer.granted;
  return answer.kind !== 'plus' || answer.membership.member;
}

export interface CheckoutDeps {
  client: ApiClient;
  /** null on the web, where nothing is sold */
  store: PhoneStore | null;
  /** the account became a member or its membership moved, so what /me says is read again */
  onMembership?: () => void;
}

export class Checkout {
  private state: CheckoutState;
  private readonly watchers = new Set<() => void>();
  private stopListening: (() => void) | null = null;
  private connecting: Promise<boolean> | null = null;
  private accountToken: string | null = null;
  /** where the plan page was opened before the purchase under way, so a plan begun is credited there */
  private boughtFrom: { productId: string; from: PlusFrom } | null = null;
  /** purchases in hand, by token, so the listener, a recovery and a restore never redeem one twice at once */
  private readonly inHand = new Set<string>();
  private recovering: Promise<void> | null = null;
  /** until when a purchase arriving from the store came from the offer code sheet opened here */
  private codeUntil = 0;
  /** each start's number: a start overtaken by a stop, or by a later start, goes no further */
  private run = 0;

  constructor(private readonly deps: CheckoutDeps) {
    this.state = { ...CLOSED, platform: deps.store?.platform ?? null };
  }

  get = (): CheckoutState => this.state;

  subscribe = (watcher: () => void): (() => void) => {
    this.watchers.add(watcher);
    return () => this.watchers.delete(watcher);
  };

  private set(next: Partial<CheckoutState>): void {
    this.state = { ...this.state, ...next };
    for (const watcher of this.watchers) watcher();
  }

  /**
   * Asks the server whether this account may buy, connects to the store and listens to it, lists its products, and
   * picks up unfinished purchases, even when the store lists no products just now.
   */
  async start(): Promise<void> {
    const { client, store } = this.deps;
    const run = ++this.run;
    const live = () => run === this.run;
    if (this.state.availability !== 'loading') this.set({ availability: 'loading' });
    // Naming the store lets the server keep one store shut while the other already sells.
    const asked = store ? `/iap/checkout?platform=${store.platform}` : '/iap/checkout';
    const [checkout] = await Promise.all([client.get<CheckoutView>(asked), this.refreshMembership()]);
    if (!live()) return;
    if (!store) return this.set({ availability: 'web' });
    // a server out of reach is not a refusal: it is asked again once the app is back online or in the foreground
    if (!checkout.ok) return this.set({ availability: ['network', 'server', 'rate_limited'].includes(checkout.error.kind) ? 'offline' : 'off' });
    if (!checkout.data.open || !checkout.data.accountToken) return this.set({ availability: checkout.data.reason ?? 'off' });
    this.accountToken = checkout.data.accountToken;
    this.connecting ??= store.connect();
    const connected = await this.connecting;
    if (!live()) return;
    if (!connected) {
      this.connecting = null;
      return this.set({ availability: 'store' });
    }
    this.stopListening ??= store.listen(
      // a renewal or a purchase from another device arrives here too, and lands without speaking over the screen
      (purchase) => void this.redeem(purchase, !this.expected(purchase)),
      (failure, productId) => this.failed(failure, productId),
    );
    const listed = await store.products(PACK_IDS, PLAN_IDS, GIFT_IDS).catch(() => [] as StoreProduct[]);
    if (!live()) return;
    this.set(listed.length > 0 ? { availability: 'open', products: Object.fromEntries(listed.map((p) => [p.id, p])), codes: store.codes } : { availability: 'store' });
    // a purchase paid for while the app or the server was away lands now
    await this.recover();
  }

  async stop(): Promise<void> {
    this.run++;
    this.stopListening?.();
    this.stopListening = null;
    this.connecting = null;
    await this.deps.store?.disconnect();
  }

  /**
   * The app is back in the foreground or back online: a checkout that could not reach Hevalo or the store starts
   * again, and an open one lands what the store still holds and reads the membership again, which may have changed
   * on the store's own subscription page.
   */
  async wake(): Promise<void> {
    const { availability } = this.state;
    if (availability === 'offline' || availability === 'store') return this.start();
    if (availability !== 'open') return;
    await Promise.all([this.recover(), this.refreshMembership()]);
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
  async buy(productId: string, from?: PlusFrom): Promise<void> {
    const { store } = this.deps;
    const product = this.state.products[productId];
    if (!store || this.state.availability !== 'open' || !this.accountToken || this.busy()) return;
    this.boughtFrom = from ? { productId, from } : null;
    if (!product) return this.set({ status: { phase: 'failed', productId, why: 'unavailable' } });
    // set before the sheet is asked for, so a second tap in the same moment finds the checkout busy
    this.set({ status: { phase: 'buying', productId } });
    try {
      await store.buy(product, this.accountToken);
    } catch (err) {
      this.failed(storeFailureOf(err), productId);
    }
  }

  private failed(failure: StoreFailure, productId: string | null): void {
    const { status } = this.state;
    // the sheet's answer belongs to the purchase it was opened for: anything else has its own word already
    if (status.phase !== 'buying' || (productId !== null && productId !== status.productId)) return;
    // closing the sheet is an answer, not a problem, so nothing is said
    if (failure === 'cancelled') return this.set({ status: { phase: 'idle' } });
    if (failure === 'pending') return this.set({ status: { phase: 'pending', productId: status.productId } });
    // a plan the store says is already this phone's: what it holds is restored instead
    if (failure === 'owned') {
      this.set({ status: { phase: 'idle' } });
      return void this.restore();
    }
    this.set({ status: { phase: 'failed', productId: status.productId, why: troubleOf(failure) } });
  }

  /** Whether the screen is waiting on news of this purchase: it was told it is safe, or that the store waits. */
  private awaited(purchase: StorePurchase): boolean {
    const { status } = this.state;
    if (status.phase === 'kept') return status.productId === purchase.productId;
    return status.phase === 'pending' && (status.productId === null || status.productId === purchase.productId);
  }

  /** Whether a purchase from the store is the one this screen asked for: its sheet, an offer code, or one it waits on. */
  private expected(purchase: StorePurchase): boolean {
    const { status } = this.state;
    if (status.phase === 'buying' && status.productId === purchase.productId) return true;
    if (Date.now() < this.codeUntil) {
      this.codeUntil = 0;
      return true;
    }
    return this.awaited(purchase);
  }

  /**
   * Redeems a purchase with the server and finishes it with the store once the server has it. `quiet` for one picked
   * up in a recovery or a restore, which updates what it changed without speaking over the screen.
   */
  private async redeem(purchase: StorePurchase, quiet: boolean): Promise<RedeemAnswer | null> {
    const { client, store } = this.deps;
    if (!store || !this.ours(purchase) || this.inHand.has(purchase.token)) return null;
    this.inHand.add(purchase.token);
    try {
      if (purchase.pending) {
        if (!quiet) this.set({ status: { phase: 'pending', productId: purchase.productId } });
        return null;
      }
      if (!quiet) this.set({ status: { phase: 'confirming', productId: purchase.productId } });
      const from = this.boughtFrom?.productId === purchase.productId ? this.boughtFrom.from : undefined;
      const res = await client.post<RedeemAnswer>('/iap/redeem', { platform: store.platform, productId: purchase.productId, receipt: purchase.token, ...(from ? { from } : {}) });
      if (res.ok) {
        // a finish that fails leaves the purchase with the store, which hands it back later as a repeat; Zêr and
        // Hevalo+ for a friend are bought again and again, so the store is told they were used up
        await store.finish(purchase, res.data.kind !== 'plus').catch(() => undefined);
        if (res.data.kind === 'zer') this.set({ balance: res.data.balance });
        else if (res.data.kind === 'plus') {
          this.set({ membership: res.data.membership });
          this.deps.onMembership?.();
        } else if (!res.data.duplicate) this.set({ giftsLanded: [...this.state.giftsLanded, res.data.gift] });
        if (!quiet) this.set({ status: { phase: 'done', productId: purchase.productId, answer: res.data } });
        return res.data;
      }
      const refusal = refusalOf(res.error);
      if (!quiet) {
        if ('pending' in refusal) this.set({ status: { phase: 'pending', productId: purchase.productId } });
        else if ('trouble' in refusal) this.set({ status: { phase: 'failed', productId: purchase.productId, why: refusal.trouble } });
        else this.set({ status: { phase: 'kept', productId: purchase.productId } });
      }
      return null;
    } finally {
      this.inHand.delete(purchase.token);
    }
  }

  /**
   * Lands what the store still holds unfinished: at start, back in the foreground and back online, or when asked to
   * try a kept purchase again. The purchase the screen is waiting on says how it went; the rest land quietly.
   */
  recover(): Promise<void> {
    const { store } = this.deps;
    if (!store || !this.accountToken || !this.stopListening) return Promise.resolve();
    this.recovering ??= (async () => {
      const held = await store.unfinished().catch(() => [] as StorePurchase[]);
      for (const purchase of held) {
        if (purchase.settled || !this.ours(purchase)) continue;
        await this.redeem(purchase, !this.awaited(purchase));
      }
    })().finally(() => (this.recovering = null));
    return this.recovering;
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
    for (const purchase of held) {
      const answer = await this.redeem(purchase, true);
      if (answer && gives(answer)) count++;
    }
    await this.refreshMembership();
    this.set({ status: { phase: 'restored', count } });
  }

  /** The store's own sheet for an offer code; a plan or pack it gives arrives like any purchase. */
  async redeemCode(): Promise<void> {
    const { store } = this.deps;
    if (!store?.codes || this.state.availability !== 'open' || this.busy()) return;
    this.codeUntil = Date.now() + CODE_MS;
    try {
      await store.redeemCode();
    } catch (err) {
      const failure = storeFailureOf(err);
      if (failure !== 'cancelled') this.set({ status: { phase: 'failed', productId: null, why: troubleOf(failure) } });
    }
  }

  /** The store's own page for the subscription: where it is renewed, changed or cancelled. */
  async manage(): Promise<void> {
    await this.deps.store?.manage(this.state.membership?.subscription?.productId ?? null).catch(() => undefined);
  }

  /**
   * Try again after trouble: the same pack or plan after a sheet that failed, a kept purchase at once, or the whole
   * checkout when Hevalo or the store could not be reached.
   */
  async retry(): Promise<void> {
    const { status, availability } = this.state;
    if (availability === 'offline' || availability === 'store') return this.start();
    if (status.phase === 'kept') return this.recover();
    if (status.phase === 'failed' && status.productId && (status.why === 'store' || status.why === 'network')) {
      this.set({ status: { phase: 'idle' } });
      return this.buy(status.productId, this.boughtFrom?.productId === status.productId ? this.boughtFrom.from : undefined);
    }
  }

  /** The screen has said what happened. */
  dismiss(): void {
    if (!this.busy()) this.set({ status: { phase: 'idle' } });
  }

  /** The Hevalo+ gifts that landed have been told of, in the gift sheet that bought them or in the bag's news. */
  giftsTold(): void {
    if (this.state.giftsLanded.length > 0) this.set({ giftsLanded: [] });
  }
}
