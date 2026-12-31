import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode, useRef } from 'react';
import { PLUS_ON_SALE, ZER_ON_SALE, ZER_PACKS, minorDigits, type PlusFrom } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { isKnownAdult } from '../gifts/nudges';
import { Checkout, CLOSED, type CheckoutState } from './checkout';
import { phoneStore } from './store';
import { setStoreRate } from '../shop/value';
import { useNewest } from '../theme/useNewest';

/**
 * The checkout for the signed-in account, while it is open in the app: one for each known adult, made when they sign
 * in and gone when they sign out, so a purchase never lands on whoever signs in next. Anyone else (under 18, of unknown
 * age, a guest or a child's profile) gets none at all: nothing is shown and nothing can be started.
 */

export interface CheckoutApi {
  state: CheckoutState;
  /** `from`: where the plan page was opened, credited when a plan begins */
  buy: (productId: string, from?: PlusFrom) => void;
  restore: () => void;
  manage: () => void;
  /** the store's own sheet for an offer code */
  redeemCode: () => void;
  /** try again after trouble, whatever it was */
  retry: () => void;
  /** the app is back in the foreground or back online (CheckoutWake) */
  wake: () => void;
  dismiss: () => void;
  refreshMembership: () => void;
  /** the Hevalo+ gifts that landed in the bag have been told of (`CheckoutState.giftsLanded`) */
  giftsTold: () => void;
}

const NOTHING: CheckoutApi = {
  state: { ...CLOSED, availability: 'age' },
  buy: () => undefined,
  restore: () => undefined,
  manage: () => undefined,
  redeemCode: () => undefined,
  retry: () => undefined,
  wake: () => undefined,
  dismiss: () => undefined,
  refreshMembership: () => undefined,
  giftsTold: () => undefined,
};

const CheckoutContext = createContext<CheckoutApi>(NOTHING);

/** Lets a test, or a screen drawn on its own, hand in a checkout of its own making. */
export const CheckoutContextProvider = CheckoutContext.Provider;

const noWatch = () => () => undefined;

export function CheckoutProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { client, user, refreshUser } = useAuth();
  const mayBuy = isKnownAdult(user) && user?.kind !== 'child' && (ZER_ON_SALE || PLUS_ON_SALE);
  const accountId = mayBuy ? (user?.id ?? null) : null;
  // the account is read again through the latest way to read it, since the checkout outlives the render that made it
  const reread = useRef(refreshUser);
  useNewest(reread, refreshUser);
  const checkout = useMemo(
    () => (accountId ? new Checkout({ client, store: phoneStore(), onMembership: () => void reread.current() }) : null),
    // one checkout per account, so a purchase under way is never torn down; the client lasts as long as the app does
    [accountId, client],
  );
  useEffect(() => {
    if (!checkout) return;
    void checkout.start();
    return () => void checkout.stop();
  }, [checkout]);
  const state = useSyncExternalStore(checkout?.subscribe ?? noWatch, checkout?.get ?? (() => NOTHING.state));
  // the smallest pack's store price is what a Zêr is worth beside every price, in the reader's own store currency
  const smallest = checkout ? state.products[ZER_PACKS[0]!.productId] : undefined;
  useEffect(() => {
    if (!smallest?.amount || !smallest.currency) return;
    setStoreRate({ amountMinor: Math.round(smallest.amount * 10 ** minorDigits(smallest.currency)), currency: smallest.currency, zer: ZER_PACKS[0]!.zer });
  }, [smallest?.amount, smallest?.currency]);
  // the actions keep their identity for the checkout's life, so a screen can depend on them
  const actions = useMemo<Omit<CheckoutApi, 'state'>>(
    () =>
      checkout
        ? {
            buy: (id, from) => void checkout.buy(id, from),
            restore: () => void checkout.restore(),
            manage: () => void checkout.manage(),
            redeemCode: () => void checkout.redeemCode(),
            retry: () => void checkout.retry(),
            wake: () => void checkout.wake(),
            dismiss: () => checkout.dismiss(),
            refreshMembership: () => void checkout.refreshMembership(),
            giftsTold: () => checkout.giftsTold(),
          }
        : NOTHING,
    [checkout],
  );
  const api = useMemo<CheckoutApi>(() => ({ ...actions, state: checkout ? state : NOTHING.state }), [actions, checkout, state]);
  return <CheckoutContext.Provider value={api}>{children}</CheckoutContext.Provider>;
}

export function useCheckout(): CheckoutApi {
  return useContext(CheckoutContext);
}

/** Whether buying may be shown: the checkout is open, and what is on sale is. */
export function useCanBuy(kind: 'zer' | 'plus'): boolean {
  const { state } = useCheckout();
  if (state.availability !== 'open') return false;
  return kind === 'zer' ? ZER_ON_SALE : PLUS_ON_SALE;
}
