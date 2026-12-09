import { useCallback, useEffect, useRef, useState } from 'react';
import { PLUS_GIFTS, PLUS_GIFTS_PER_DAY } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { statusWords } from '../checkout/CheckoutNote';
import { useCheckout } from '../checkout/CheckoutProvider';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { giftCatalog, type GiftCatalog, type PostTarget } from './api';
import { PLUS_GIFT_NAMES } from './plusGift';
import { GIFT_RULES, giftErrorText, plusItemOf, type Choice } from './pickerRules';

/**
 * The gift catalogue for these recipients and what is chosen from it. A reload after a price change keeps the choice at
 * its new price; Zêr from packs bought over the sheet, and Hevalo+ bought in the app store, land here and wait with Send
 * one tap away, never sent by themselves. `note` is the one line the sheet's foot says about any of it.
 */
export function useGiftCatalog(post: PostTarget | undefined, ids: string[]) {
  const { client } = useAuth();
  const { t, locale } = useI18n();
  const [catalog, setCatalog] = useState<GiftCatalog | null>(null);
  // A rule that keeps this gift from going is one calm line; only a failure to reach the server offers a retry.
  const [loadError, setLoadError] = useState<{ text: string; rule: boolean } | null>(null);
  const [picked, setPicked] = useState<Choice | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // Send beyond the purse opens a sheet over this one; how many more Zêr the gift needs stays while it slides away.
  const [topUp, setTopUp] = useState<{ open: boolean; need: number }>({ open: false, need: 0 });
  const { state: checkout, dismiss, buy, giftsTold } = useCheckout();
  // The Hevalo+ gift bought from here, by its store id, until it lands in the bag here or the purchase is let go.
  const [buyingPlus, setBuyingPlus] = useState<string | null>(null);
  // Set once the packs are offered here, so a pack bought from them lands in this sheet.
  const offered = useRef(false);

  const load = useCallback(() => {
    setLoadError(null);
    void giftCatalog(client, post ?? ids).then((res) => {
      if (res.ok) {
        setCatalog(res.data);
        // a reload after a price change keeps the choice at its new price, and Hevalo+ as the bag now holds it
        setPicked((p) => {
          if (p?.plus) return { ...p, item: plusItemOf(p.plus, res.data.plus) };
          const fresh = p ? res.data.items.find((i) => i.sku === p.item.sku) : undefined;
          return p && fresh ? { ...p, item: fresh } : null;
        });
      } else setLoadError({ text: giftErrorText(res.error, t), rule: GIFT_RULES.has(res.error.code ?? '') });
    });
  }, [client, ids, post, t]);

  useEffect(load, [load]);

  // A pack bought from the packs over this sheet: its Zêr land in the purse here, the packs close, and the gift waits
  // with Send one tap away, never sent by itself.
  useEffect(() => {
    const status = checkout.status;
    if (!offered.current || status.phase !== 'done' || status.answer.kind !== 'zer') return;
    offered.current = false;
    const zer = status.answer.balance;
    setCatalog((c) => (c ? { ...c, balance: { ...c.balance, zer } } : c));
    setTopUp((s) => ({ ...s, open: false }));
    // the packs sheet that would play the coin moment is gone, so the gift sheet says it plainly
    const landed = status.answer.granted ? t('checkout.zerLanded', { zer: formatNumber(status.answer.zer, locale) }) : null;
    setNote(landed ?? statusWords(status, t)?.text ?? null);
    dismiss();
  }, [checkout.status, dismiss, t, locale]);

  // Hevalo+ bought from here lands in the bag here once the store's own sheet is gone, and waits with Send one tap away,
  // never sent by itself; on the way, what the store or the server said shows at the foot. Closing the store's sheet
  // lets the purchase go.
  useEffect(() => {
    const status = checkout.status;
    if (!buyingPlus) return;
    if (status.phase === 'idle') return setBuyingPlus(null);
    if (status.phase !== 'done' || status.productId !== buyingPlus) return;
    setBuyingPlus(null);
    if (status.answer.kind !== 'plus_gift') return;
    const landed = status.answer;
    const bag = landed.bag.filter((b) => PLUS_GIFTS.some((g) => g.sku === b.sku));
    // the bag as the purchase left it at once, and what the server says may go read again with it
    setCatalog((c) => (c ? { ...c, plus: { hold: null, fits: PLUS_GIFTS.map((g) => g.id), leftToday: PLUS_GIFTS_PER_DAY, ...c.plus, bag } } : c));
    const gift = PLUS_GIFTS.find((g) => g.id === landed.gift);
    if (gift) setNote(t('bag.news.landed', { item: bag.find((b) => b.sku === gift.sku)?.name ?? PLUS_GIFT_NAMES[gift.id] }));
    dismiss();
    giftsTold();
    load();
  }, [checkout.status, buyingPlus, dismiss, giftsTold, load, t]);

  /** Opens the Zêr sheet over this one for `need` more; packs bought from it land here when `packs` are on offer. */
  const openTopUp = (need: number, packs: boolean): void => {
    if (packs) offered.current = true;
    setTopUp({ open: true, need });
  };
  const closeTopUp = (): void => setTopUp((s) => ({ ...s, open: false }));
  /** Buys a Hevalo+ gift in the app store, to land back here ready to send. */
  const buyPlus = (storeId: string): void => {
    setBuyingPlus(storeId);
    buy(storeId);
  };

  return { catalog, loadError, load, picked, setPicked, note, setNote, topUp, openTopUp, closeTopUp, buyingPlus, buyPlus };
}
