import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  giftDayFull,
  giftDayLine,
  giftQuantityMax,
  giftLockFor,
  isGiftOnly,
  PLUS_GIFTS,
  ZER_PACKS,
  type GiftCatalogItem,
  type GiftChatRef,
  type GiftConfirmDetails,
  type GiftLock,
  type PlusGift,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { CheckoutNote } from '../checkout/CheckoutNote';
import { useCanBuy, useCheckout } from '../checkout/CheckoutProvider';
import { NotEnoughZer } from '../checkout/NotEnoughZer';
import { ZerPacks } from '../checkout/ZerPacks';
import { haptic } from '../feedback/haptics';
import type { ApiError } from '../api/types';
import { useLargeText } from '../a11y/useFontScale';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatExpectedAt, formatNumber } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import type { RootNavigation } from '../navigation/rootStack';
import { SendErrorNotice } from '../reports/SendError';
import { restrictionOf } from '../reports/sendErrors';
import { useDirection } from '../reports/direction';
import { ZER } from '../shop/format';
import { ItemArt, ToggleChip } from '../shop/ItemFilters';
import { ZerValue, useZerValue } from '../shop/value';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Loading } from '../theme/Loading';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography, wash } from '../theme/tokens';
import { AskWhenBack } from '../net/backOnline';
import { newGiftKey, sendGift, type PostTarget, type SentGift } from './api';
import { BigGiftConfirm } from './BigGiftConfirm';
import { GiftHello, useGiftHello } from './GiftHello';
import { GiftShelves } from './GiftShelves';
import { PlusGiftArt, plusLockText, plusRefusalText, type PlusLock } from './plusGift';
import { confirmDetails, giftErrorText, GONE, plusHeld, skippedText, type Choice, type GiftFriend } from './pickerRules';
import { pickerStyles } from './pickerStyles';
import { QuantityField } from './QuantityField';
import { countedName } from './quantity';
import { useGiftCatalog } from './useGiftCatalog';

/** The foot's line for each length: how long, and when it starts. */
const PLUS_FOOT: Readonly<Record<PlusGift['id'], TranslationKey>> = { month: 'gift.plus.foot.month', year: 'gift.plus.foot.year' };

/**
 * The same key while `what` names the same send, and a fresh one when it changes: kept in state rather than a memo, which
 * may be thrown away and would then pay twice on a retry.
 */
function useSendKey(what: string): string {
  const [held, setHeld] = useState(() => ({ what, key: newGiftKey() }));
  if (held.what === what) return held.key;
  const next = { what, key: newGiftKey() };
  setHeld(next);
  return next.key;
}

/**
 * The gift picker's second step: what to give, how many, and the send. The foot shows the chosen gift and who it is for,
 * how many each recipient gets, what the whole send costs and the Zêr left after it, over one wide button that says what
 * it sends.
 */
export function WhatStep({
  chat,
  post,
  recipients,
  onSent,
  onClose,
}: {
  chat?: GiftChatRef;
  post?: PostTarget;
  recipients: GiftFriend[];
  onSent: (result: SentGift, item: GiftCatalogItem, to: GiftFriend[]) => void;
  /** The sheet closes before Account standing opens, or it would open underneath. */
  onClose: () => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const large = useLargeText();
  const dir = useDirection();
  // Keyed on who, not the array: the parent passes a fresh array every render, and each one would be a new catalogue
  // request.
  const idKey = recipients.map((r) => r.userId).join(',');
  const ids = useMemo(() => (idKey ? idKey.split(',') : []), [idKey]);
  const { catalog, loadError, load, picked, setPicked, note, setNote, topUp, openTopUp, closeTopUp, buyingPlus, buyPlus } = useGiftCatalog(post, ids);
  // How many of the chosen gift each recipient gets, null while the number typed is empty or nought; back to one with
  // each new choice.
  const [quantity, setQuantity] = useState<number | null>(1);
  // A number typed over the most this send allows became the most, and the sheet says so.
  const [capped, setCapped] = useState(false);
  const [busy, setBusy] = useState(false);
  // What a gift on a post is, once.
  const hello = useGiftHello(post !== undefined);
  const [sendError, setSendError] = useState<ApiError | null>(null);
  const [useFree, setUseFree] = useState(false);
  /** The server asked for the second look at a big gift: what to show, and its token. */
  const [confirming, setConfirming] = useState<GiftConfirmDetails | null>(null);
  const value = useZerValue();
  const [keyRound, setKeyRound] = useState(0);
  const { state: checkout } = useCheckout();
  const checkoutOpen = useCanBuy('zer');
  const plusOnSale = useCanBuy('plus');
  const navigation = useNavigation<RootNavigation>();

  // On a post the author is the one recipient, whom the server names in `alreadyOwnedBy`.
  const owners = useCallback((item: GiftCatalogItem) => (post ? [] : item.alreadyOwnedBy.filter((id) => ids.includes(id))), [ids, post]);
  const giving = (item: GiftCatalogItem): number => Math.max(1, recipients.length - owners(item).length);
  // `each`: how many of it every recipient gets, so the send's lock weighs the whole of it.
  const lockOf = (item: GiftCatalogItem, each = 1): GiftLock | null => giftLockFor(item, giving(item) * each, catalog?.limits);
  const bagCount = (sku: string): number => catalog?.bag?.find((b) => b.sku === sku)?.count ?? 0;

  // The day's caps: who these recipients are by name, the one line about them, and a send held when all are full.
  const nameOf = (id: string): string => recipients.find((r) => r.userId === id)?.name ?? recipients[0]?.name ?? '';
  const dayLine = giftDayLine(catalog?.dayLeft ?? []);
  const dayNote = !dayLine
    ? null
    : dayLine.kind === 'few'
      ? t('gift.day.few', { name: nameOf(dayLine.userId), count: formatNumber(dayLine.left, locale) })
      : dayLine.kind === 'someFull'
        ? t('gift.day.someFull', { names: dayLine.userIds.map(nameOf).filter(Boolean).join(', ') })
        : dayLine.moreAt
          ? t('gift.day.none', { name: nameOf(dayLine.userId), time: formatExpectedAt(dayLine.moreAt, locale) })
          : t('gift.day.noneNoTime', { name: nameOf(dayLine.userId) });
  const dayFull = (item: GiftCatalogItem): boolean =>
    giftDayFull(catalog?.dayLeft ?? [], post ? ids : ids.filter((id) => !owners(item).includes(id)));
  const amount = (n: number): string => formatNumber(n, locale);

  // Hevalo+ for a friend: one friend at a time in a chat, never onto a post, and otherwise what the server says stops it.
  const plusOffer = catalog?.plus ?? null;
  const plusHold: PlusLock | null = !post && ids.length === 1 ? (plusOffer?.hold ?? null) : 'one_person';
  const plusLock = (gift: PlusGift): PlusLock | null => plusHold ?? (plusOffer && !plusOffer.fits.includes(gift.id) ? 'too_long' : null);
  // The app store's product, only for a known adult the checkout is open to: nobody else is shown anything to buy.
  const plusProduct = (gift: PlusGift) => (plusOnSale && catalog?.nudges === true ? (checkout.products[gift.storeId] ?? null) : null);
  // Shown to whoever holds one, and to whoever can buy one now; never on a post.
  const plusShown = post ? [] : PLUS_GIFTS.filter((g) => plusHeld(plusOffer, g) > 0 || plusProduct(g) !== null);
  const pickedPlus = picked?.plus ?? null;
  const plusToBuy = pickedPlus !== null && plusHeld(plusOffer, pickedPlus) === 0;
  const plusBusy = buyingPlus !== null && (checkout.status.phase === 'buying' || checkout.status.phase === 'confirming');
  const recipientName = recipients[0]?.name ?? '';
  const priceWords = (item: GiftCatalogItem): string => `${amount(item.price)} ${ZER}, ${value(item.price)}`;
  // A member's free gifts pay for a small gift, one a recipient, only when there are enough for everyone it goes to.
  const canUseFree = picked !== null && !picked.fromBag && picked.item.freeGiftEligible && (catalog?.freeGifts ?? 0) >= giving(picked.item);
  const free = useFree && canUseFree;
  // The most of the chosen gift each recipient may get: what the day's caps leave each of them, that bag entry or the
  // free gifts, and the spending limit. The Zêr never caps it: a send beyond the purse offers more Zêr when it is sent.
  // Only the gifts come several at once, and Hevalo+ one at a time.
  const getting = picked ? (post ? ids : ids.filter((id) => !owners(picked.item).includes(id))) : [];
  const most =
    picked && catalog && !pickedPlus && isGiftOnly(picked.item.category)
      ? giftQuantityMax({
          price: picked.item.price,
          recipients: giving(picked.item),
          // a friend whose day is full is skipped by the send, so they do not hold the others to one each
          dayLeft: (catalog.dayLeft ?? []).filter((d) => getting.includes(d.userId) && d.left > 0).map((d) => d.left),
          units: picked.fromBag ? bagCount(picked.item.sku) : free ? catalog.freeGifts : null,
          limits: picked.fromBag || free ? null : catalog.limits,
        })
      : 1;
  // Fewer may go now than were chosen (a free gift paying, a reload): the count follows, rather than spring back later.
  if (quantity !== null && quantity > most) setQuantity(most);
  const count = quantity === null ? null : Math.min(quantity, most);
  const total = picked && count !== null ? picked.item.price * giving(picked.item) * count : 0;
  // What the send costs beyond the purse; the bag and the free gifts are weighed by the server when it is sent.
  const missing = picked && !picked.fromBag && !free && catalog ? Math.max(0, total - catalog.balance.zer) : 0;
  // Buying is offered only to whom the server calls a known adult, with the checkout open and a pack in the store.
  const canBuy = checkoutOpen && catalog?.nudges === true && ZER_PACKS.some((pack) => checkout.products[pack.productId]);
  // One key per choice and count, so a retry of the same send replays it and never pays twice (a fresh key only if the
  // server says this one already named another request).
  const key = useSendKey([picked?.item.sku, picked?.fromBag, idKey, keyRound, count].join('|'));
  const choose = (choice: Choice): void => {
    if (picked?.item.sku !== choice.item.sku || picked.fromBag !== choice.fromBag) {
      setQuantity(1);
      setCapped(false);
    }
    setPicked(choice);
  };

  const send = (confirmToken?: string): void => {
    if (!picked || busy || count === null) return;
    if (pickedPlus && plusToBuy) {
      // none in the bag: Send buys one in the app store, and it lands back here, ready to send
      if (!plusProduct(pickedPlus) || plusBusy) return;
      setNote(null);
      setSendError(null);
      buyPlus(pickedPlus.storeId);
      return;
    }
    if (missing > 0 && !confirmToken) {
      setNote(null);
      setSendError(null);
      openTopUp(missing, canBuy);
      return;
    }
    setBusy(true);
    setSendError(null);
    setNote(null);
    // Given: felt as it goes, and felt as an error if it did not go.
    haptic('tap');
    const base = {
      sku: picked.item.sku,
      idempotencyKey: key,
      // Hevalo+ was paid for in the app store, so no price in Zêr holds its send
      ...(pickedPlus ? {} : { expectedPrice: picked.item.price }),
      ...(count > 1 ? { quantity: count } : {}),
      ...(picked.fromBag ? { fromBag: true } : free ? { useFreeGift: true } : {}),
      ...(confirmToken ? { confirmToken } : {}),
    };
    void sendGift(client, post ? { ...base, post } : { ...base, toUserIds: ids.filter((id) => !owners(picked.item).includes(id)), chat: chat! }).then((res) => {
      setBusy(false);
      if (res.ok) {
        setConfirming(null);
        if (res.data.sent.length === 0) {
          // Nobody could be given it: say why here rather than animate a gift that went nowhere.
          setNote(skippedText(res.data.skipped, recipients, t));
          return;
        }
        onSent(res.data, picked.item, recipients.filter((r) => res.data.sent.includes(r.userId)));
        return;
      }
      const asked = res.error.code === 'GIFT_NEEDS_CONFIRM' ? confirmDetails(res.error.details) : null;
      if (asked) {
        setConfirming(asked);
        return;
      }
      setConfirming(null);
      haptic('error');
      // Hevalo+ that cannot go to this friend now: why, in words, with the sheet read again for what may go instead.
      const plusWords = pickedPlus
        ? res.error.code === 'BAD_RECIPIENTS'
          ? plusLockText('one_person', recipientName, t)
          : plusRefusalText(res.error.code, recipientName, t)
        : null;
      if (plusWords) {
        setNote(plusWords);
        load();
        return;
      }
      // What is on offer changed while the sheet was open (a new price, a Newroz gift gone, the bag emptied): say so and
      // show the catalogue as it is now.
      const code = res.error.code;
      if (code === 'PRICE_CHANGED' || code === 'BAG_EMPTY' || (code && GONE.has(code))) {
        if (code !== 'BAG_EMPTY') setPicked(null);
        setNote(code === 'PRICE_CHANGED' ? t('shop.priceChangedBody') : giftErrorText(res.error, t));
        load();
        return;
      }
      if (code === 'IDEMPOTENCY_REUSED') setKeyRound((n) => n + 1);
      // Zêr spent elsewhere meanwhile: the purse is read again, so the next Send knows how many more are needed.
      if (code === 'INSUFFICIENT_FUNDS') load();
      if (restrictionOf(res.error)) setSendError(res.error);
      else setNote(giftErrorText(res.error, t));
    });
  };

  if (loadError?.rule) {
    return (
      <View style={pickerStyles.body} testID="gift-hold">
        <Text style={[pickerStyles.note, dir.text, { color: colors.textSecondary }]}>{loadError.text}</Text>
      </View>
    );
  }
  if (loadError) {
    return (
      <View style={pickerStyles.body}>
        <AskWhenBack ask={load} />
        <Text style={[pickerStyles.note, dir.text, { color: colors.danger }]}>{loadError.text}</Text>
        <ClayButton label={t('common.retry')} onPress={load} />
      </View>
    );
  }
  if (!catalog || hello.met === null) return <Loading style={styles.spinner} />;
  // The rules do not let a gift go to this one person yet: one calm line, rather than a catalogue that would fail.
  if (catalog.hold) {
    return (
      <View style={pickerStyles.body} testID="gift-hold">
        <Text style={[pickerStyles.note, dir.text, { color: colors.textSecondary }]}>
          {t(catalog.hold === 'new_friend' ? 'gift.hold.newFriend' : 'gift.hold.friendsOnly', { name: recipients[0]?.name ?? '' })}
        </Text>
      </View>
    );
  }

  if (!hello.met) return <GiftHello name={recipientName} onGo={hello.meet} />;

  if (confirming && picked) {
    return (
      <BigGiftConfirm
        item={picked.item}
        quantity={count ?? 1}
        names={recipients.filter((r) => !owners(picked.item).includes(r.userId)).map((r) => r.name)}
        details={confirming}
        busy={busy}
        note={note}
        onConfirm={() => send(confirming.confirmToken)}
        onBack={() => {
          setConfirming(null);
          setNote(null);
        }}
      />
    );
  }

  // Learning is where Zêr is earned: the gift sheet closes first, or the lessons would open underneath it.
  const earn = (): void => {
    closeTopUp();
    onClose();
    navigation.popTo('Tabs', { screen: 'Learn', params: { view: 'lessons' } });
  };

  return (
    <>
      <View style={[styles.balance, { flexDirection: dir.row }]} accessible accessibilityLabel={t('gift.picker.balance', { zer: amount(catalog.balance.zer) })}>
        <Text style={[styles.balanceLabel, { color: colors.textSecondary }]}>{t('gift.picker.youHave')}</Text>
        <View style={[styles.chip, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
          <Icon name="coin" size={14} color={colors.gold} grows />
          <Text style={[styles.chipText, { color: colors.textPrimary }]}>{formatCompact(catalog.balance.zer, locale)}</Text>
        </View>
        {catalog.freeGifts > 0 ? (
          <View style={[styles.chip, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
            <Icon name="gift" size={14} color={colors.gold} grows />
            <Text
              style={[styles.chipText, { color: colors.textPrimary }]}
              numberOfLines={large ? undefined : 1}
              accessibilityLabel={t('gift.picker.freeGifts', { count: amount(catalog.freeGifts) })}
            >
              {t('gift.picker.freeGifts', { count: formatCompact(catalog.freeGifts, locale) })}
            </Text>
          </View>
        ) : null}
      </View>

      <SheetScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <GiftShelves
          catalog={catalog}
          recipients={recipients.length}
          picked={picked}
          plusShown={plusShown}
          plusLockWords={(gift) => {
            const lock = plusLock(gift);
            return lock ? plusLockText(lock, recipientName, t) : null;
          }}
          plusPrice={(gift) => plusProduct(gift)?.price ?? null}
          lockOf={(item) => lockOf(item)}
          owned={(item) => owners(item).length}
          priceWords={priceWords}
          onChoose={choose}
        />
      </SheetScrollView>

      <View style={pickerStyles.footer}>
        <SendErrorNotice error={sendError} onDismiss={() => setSendError(null)} onNavigate={onClose} />
        {note ? (
          <Text style={[pickerStyles.note, pickerStyles.center, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
            {note}
          </Text>
        ) : null}
        {picked ? (
          <>
            {/* The chosen gift and who it is for, as it will go. */}
            <View style={[styles.chosen, { flexDirection: dir.row }]} testID="gift-chosen">
              <View style={[styles.chosenArt, { backgroundColor: pickedPlus ? wash(colors.gold) : colors.controlTrack }]}>
                {pickedPlus ? (
                  <PlusGiftArt term={pickedPlus.id} path={picked.item.assetUrl} size={36} play={false} />
                ) : (
                  <ItemArt category={picked.item.category} path={picked.item.assetUrl} width={32} />
                )}
              </View>
              <ChosenFor name={picked.item.name} names={recipients.filter((r) => getting.includes(r.userId)).map((r) => r.name).join(', ')} />
            </View>
            {pickedPlus ? (
              // how long it is and when it starts, and why it cannot go now where it cannot
              <View style={styles.plusFoot} testID="gift-plus-foot">
                <Text style={[pickerStyles.note, dir.text, { color: colors.textPrimary }]}>{t(PLUS_FOOT[pickedPlus.id])}</Text>
                {plusLock(pickedPlus) ? (
                  <Text style={[pickerStyles.note, dir.text, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
                    {plusLockText(plusLock(pickedPlus)!, recipientName, t)}
                  </Text>
                ) : null}
              </View>
            ) : (
              <View style={[styles.amountRow, { flexDirection: dir.row }]}>
                {most > 1 ? (
                  <QuantityField
                    key={`${picked.item.sku}:${picked.fromBag}`}
                    value={count}
                    max={most}
                    onChange={(next, over) => {
                      setQuantity(next);
                      setCapped(over);
                    }}
                  />
                ) : null}
                {/* What the send costs, and what there is to pay with after it. */}
                <View style={[styles.sum, { alignItems: (most > 1) !== (dir.row === 'row-reverse') ? 'flex-end' : 'flex-start' }]} testID="gift-sum">
                  {picked.fromBag ? (
                    <Text style={[styles.sumCost, { color: colors.textPrimary }]}>{t('gift.bag.free')}</Text>
                  ) : free && count !== null ? (
                    <Text style={[styles.sumCost, { color: colors.textPrimary }]}>
                      {t('gift.picker.freeCost', { count: amount(count * giving(picked.item)) })}
                    </Text>
                  ) : count !== null ? (
                    <>
                      <View style={[pickerStyles.priceRow, { flexDirection: dir.row }]}>
                        <Icon name="coin" size={14} color={colors.gold} grows />
                        <Text style={[styles.sumCost, { color: colors.textPrimary }]}>{t('gift.confirm.zer', { zer: amount(total) })}</Text>
                        <ZerValue zer={total} />
                      </View>
                      <Text style={[pickerStyles.note, { color: colors.textSecondary }]}>
                        {total <= catalog.balance.zer
                          ? t('gift.picker.after', { zer: amount(catalog.balance.zer - total) })
                          : t('gift.picker.balance', { zer: amount(catalog.balance.zer) })}
                      </Text>
                    </>
                  ) : null}
                </View>
              </View>
            )}
            {capped && most > 1 ? (
              <Text style={[pickerStyles.note, dir.text, { color: colors.textSecondary }]} accessibilityLiveRegion="polite" testID="gift-quantity-most">
                {t('gift.quantity.most', { count: amount(most) })}
              </Text>
            ) : null}
          </>
        ) : null}
        {canUseFree ? (
          <View style={[styles.freeRow, { flexDirection: dir.row }]}>
            <ToggleChip label={t('gift.picker.useFree')} value={useFree} onChange={setUseFree} />
          </View>
        ) : null}
        {dayNote ? (
          <Text style={[pickerStyles.note, pickerStyles.center, { color: colors.textSecondary }]} testID="gift-day-note">
            {dayNote}
          </Text>
        ) : null}
        {/* A Hevalo+ purchase on its way, waiting, kept for later or in trouble, with the way to try again. */}
        {buyingPlus ? <CheckoutNote kind="gift" /> : null}
        <ClayButton
          label={
            !picked
              ? t('gift.picker.pick')
              : pickedPlus && plusToBuy
                ? t('gift.plus.buyFor', { price: plusProduct(pickedPlus)?.price ?? '' })
                : pickedPlus
                  ? t('gift.picker.sendItem', { item: picked.item.name })
                  : count === null
                    ? t('gift.picker.send')
                    : t('gift.picker.sendItem', { item: countedName(picked.item.name, count, t, locale) })
          }
          icon="gift"
          tone="primary"
          size="large"
          busy={busy || plusBusy}
          disabled={
            !picked ||
            count === null ||
            dayFull(picked.item) ||
            (!picked.fromBag && !free && lockOf(picked.item, count) !== null) ||
            (pickedPlus !== null && (plusLock(pickedPlus) !== null || (plusToBuy && !plusProduct(pickedPlus))))
          }
          onPress={() => send()}
        />
      </View>

      {/* Over this sheet, which keeps the gift as chosen: the packs for someone who may buy, else the way to earn Zêr. */}
      <BottomSheet visible={topUp.open} onClose={closeTopUp} title={canBuy ? t('gift.getZer') : undefined} testID="gift-zer-sheet">
        {canBuy ? <ZerPacks heading={false} need={topUp.need} /> : <NotEnoughZer onEarnMore={earn} />}
      </BottomSheet>
    </>
  );
}

/** "Çay for Rojda": the chosen gift and who it goes to, the Kurmancî name read as Kurmancî within the reader's words. */
function ChosenFor({ name, names }: { name: string; names: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  // A stand-in finds where the name sits, wherever each language puts it and whatever the names round it hold.
  const [before, after] = t('gift.picker.sending', { gift: '\u0000', names }).split('\u0000');
  return (
    <Text style={[styles.chosenText, dir.text, { color: colors.textSecondary }]} numberOfLines={2}>
      {before}
      <Text style={[styles.chosenName, { color: colors.textPrimary }]} accessibilityLanguage="ku">
        {name}
      </Text>
      {after}
    </Text>
  );
}

const styles = StyleSheet.create({
  spinner: { marginVertical: spacing.xl },
  balance: { alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: layout.gutter, paddingBottom: spacing.sm },
  balanceLabel: { fontSize: typography.sizes.text },
  chip: { flexShrink: 1, alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: spacing.sm, borderRadius: radii.lg },
  chipText: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  scroll: { paddingBottom: spacing.sm, gap: spacing.xs },
  plusFoot: { gap: 2 },
  freeRow: { justifyContent: 'center' },
  chosen: { alignItems: 'center', gap: spacing.sm },
  chosenArt: { width: 40, height: 40, borderRadius: radii.sm, alignItems: 'center', justifyContent: 'center' },
  chosenText: { flex: 1, fontSize: typography.sizes.text },
  chosenName: { fontWeight: typography.weights.semibold },
  // the count at the start and the sum at the end, the sum under the count where the two do not fit side by side
  amountRow: { alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.sm },
  sum: { flexGrow: 1, gap: 2 },
  sumCost: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
});
