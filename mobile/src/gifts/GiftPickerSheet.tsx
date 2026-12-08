import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../theme/Text';
import { useNavigation } from '@react-navigation/native';
import { Pressable } from '../theme/Pressable';
import {
  giftDayFull,
  giftDayLine,
  giftQuantityMax,
  isGiftOnly,
  MAX_GIFT_RECIPIENTS,
  PLUS_GIFTS,
  PLUS_GIFTS_PER_DAY,
  PLUS_GIFT_CATEGORY,
  ZER_PACKS,
  giftLockFor,
  giftMeaning,
  giftShelves,
  typedGiftQuantity,
  type BagEntry,
  type GiftCatalogItem,
  type GiftChatRef,
  type GiftConfirmDetails,
  type GiftGroup,
  type GiftLock,
  type PlusGift,
  type PlusGiftOffer,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatExpectedAt, formatNumber } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { useTheme } from '../theme/ThemeProvider';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { HoldButton } from '../theme/HoldButton';
import { Icon } from '../theme/Icon';
import { layout, radii, spacing, typography, wash } from '../theme/tokens';
import { Avatar } from '../profile/Avatar';
import { restrictionOf } from '../reports/sendErrors';
import { SendErrorNotice } from '../reports/SendError';
import { useDirection } from '../reports/direction';
import { ZER } from '../shop/format';
import { ItemArt, ToggleChip } from '../shop/ItemFilters';
import { ZerValue, useZerValue } from '../shop/value';
import { giftCatalog, newGiftKey, sendGift, type GiftCatalog, type PostTarget, type SentGift } from './api';
import { countedName } from './quantity';
import { Loading } from '../theme/Loading';
import { Skeleton } from '../theme/Skeleton';
import { pressedDim } from '../theme/motion';
import { useCanBuy, useCheckout } from '../checkout/CheckoutProvider';
import { CheckoutNote, statusWords } from '../checkout/CheckoutNote';
import { NotEnoughZer } from '../checkout/NotEnoughZer';
import { ZerPacks } from '../checkout/ZerPacks';
import type { RootNavigation } from '../navigation/rootStack';
import { display } from '../theme/fonts';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { PLUS_GIFT_NAMES, PLUS_LENGTH, PlusGiftArt, plusLockText, plusRefusalText, type PlusLock } from './plusGift';

/** A friend a gift can go to. */
export interface GiftFriend {
  userId: string;
  name: string;
  avatarUrl?: string | null;
}

/**
 * Choosing a gift, the sheet behind a chat's gift button and a post's. In a direct message the friend is already chosen,
 * and on a post its author; in a group it starts with who (only your friends among the members, the server's rule too,
 * with "All my friends here"), unless a gift is being sent back to one of them. Then what: the gift bag first, the small
 * gifts everyone earns, with how many of each; then the gifts by shelf, cheapest first, each with its Kurmancî name and
 * what it means in the reader's language, its price and what that is worth, and a lock with the reason where a safeguard
 * rules it out for these recipients. A gift beyond the purse looks like the rest and can be chosen: Send then opens the
 * Zêr packs over this sheet for a known adult who can buy them, and the way to earn Zêr by learning for anyone else.
 * A member's free gifts can pay for a small one. A big send stops for one more look with its money amount, sent with
 * the server's token. When the rules do not let a gift go yet, one calm line says why instead. Once a gift is chosen,
 * the foot of the sheet shows it and who it is for, how many each recipient gets (stepped or typed, where more than one
 * can go), what the whole send costs and the Zêr left after it, over one wide button that says what it sends. Send
 * closes the sheet on the send animation.
 *
 * Hevalo+ for a month or a year comes first, in a row of its own, to whoever may give it: one in the bag goes like a
 * bag gift, to one friend in a chat, and the foot says how long it is and that it starts now or once their own plan
 * stops. A known adult who can buy and has none sees the app store's price, and Send buys it there and then; it lands
 * in the bag with the sheet as it was, Send one tap away and never sent by itself. Nobody else sees anything to buy.
 * A Hevalo+ gift that cannot go says why in words that blame nobody and never say how old a friend is.
 */
/** No one, the same list each time, so the sheet's effects do not run again for it. */
const NONE: GiftFriend[] = [];

export function GiftPickerSheet({
  visible,
  chat,
  post,
  friends,
  onClose,
  onSent,
  initialChosen,
}: {
  visible: boolean;
  /** the chat the gift is posted in; left out for a gift onto a post */
  chat?: GiftChatRef;
  /** a post the gift is given onto, with its author's name for the title */
  post?: PostTarget;
  /** DM: the one friend. Group: your friends among the members (may be empty; null while they are being read). A post: its author. */
  friends: GiftFriend[] | null;
  onClose: () => void;
  onSent: (result: SentGift, item: GiftCatalogItem, to: GiftFriend[]) => void;
  /** In a group, the friend a gift is being sent back to, chosen already. */
  initialChosen?: string[];
}): React.JSX.Element {
  const { t } = useI18n();
  const group = chat?.kind === 'group';
  const known = friends ?? NONE;
  const preset = group ? (initialChosen ?? []).filter((id) => known.some((f) => f.userId === id)) : [];
  const presetKey = preset.join(',');
  const [step, setStep] = useState<'who' | 'what'>(group && preset.length === 0 ? 'who' : 'what');
  const [chosen, setChosen] = useState<string[]>(group ? preset : known.map((f) => f.userId));

  useEffect(() => {
    if (!visible) return;
    const back = presetKey ? presetKey.split(',') : [];
    setStep(group && back.length === 0 ? 'who' : 'what');
    setChosen(group ? back : known.map((f) => f.userId));
  }, [visible, group, known, presetKey]);

  const recipients = known.filter((f) => chosen.includes(f.userId));
  const name = known[0]?.name ?? '';
  const title = group ? t('gift.button') : post ? t('gift.post.titleFor', { name }) : t('gift.picker.titleFor', { name });

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={title}
      icon="gift"
      onBack={group && step === 'what' ? () => setStep('who') : undefined}
      contentStyle={styles.edge}
    >
      {step === 'who' ? (
        <WhoStep friends={friends} chosen={chosen} onChange={setChosen} onNext={() => setStep('what')} />
      ) : visible && recipients.length > 0 ? (
        <WhatStep chat={chat} post={post} recipients={recipients} onSent={onSent} onClose={onClose} />
      ) : null}
    </BottomSheet>
  );
}

function WhoStep({
  friends,
  chosen,
  onChange,
  onNext,
}: {
  friends: GiftFriend[] | null;
  chosen: string[];
  onChange: (ids: string[]) => void;
  onNext: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  // Risen at once, with the people still being read: rows in their shape rather than a screen held dark.
  if (friends === null) {
    return (
      <View style={styles.body} accessibilityLabel={t('common.loading')} testID="gift-who-loading">
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.whoSkeleton, { flexDirection: dir.row }]}>
            <Skeleton width={32} height={32} radius={radii.pill} />
            <Skeleton width={i === 1 ? '40%' : '55%'} height={14} radius={radii.xs} />
          </View>
        ))}
      </View>
    );
  }
  if (friends.length === 0) {
    return (
      <View style={styles.body}>
        <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t('gift.picker.noFriendsHere')}</Text>
        <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t('gift.picker.onlyFriends')}</Text>
      </View>
    );
  }
  const pickable = friends.slice(0, MAX_GIFT_RECIPIENTS).map((f) => f.userId);
  const hint = friends.length > MAX_GIFT_RECIPIENTS ? t('gift.picker.max', { max: MAX_GIFT_RECIPIENTS }) : t('gift.picker.onlyFriends');
  const all = pickable.every((id) => chosen.includes(id)) && chosen.length === pickable.length;
  const toggle = (id: string): void => {
    if (chosen.includes(id)) onChange(chosen.filter((c) => c !== id));
    else if (chosen.length < MAX_GIFT_RECIPIENTS) onChange([...chosen, id]);
  };
  return (
    <>
      <SheetScrollView contentContainerStyle={styles.body}>
        <Text style={[styles.lead, dir.text, { color: colors.textPrimary }]}>{t('gift.picker.who')}</Text>
        <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{hint}</Text>
        <CheckRow
          label={t('gift.picker.selectAll')}
          checked={all}
          onPress={() => onChange(all ? [] : pickable)}
          strong
        />
        {friends.map((f) => (
          <CheckRow
            key={f.userId}
            label={f.name}
            checked={chosen.includes(f.userId)}
            disabled={!chosen.includes(f.userId) && chosen.length >= MAX_GIFT_RECIPIENTS}
            onPress={() => toggle(f.userId)}
            avatar={<Avatar name={f.name} size={32} photoUrl={f.avatarUrl ?? undefined} />}
          />
        ))}
      </SheetScrollView>
      <View style={styles.footer}>
        <ClayButton label={t('gift.picker.next')} tone="primary" size="large" disabled={chosen.length === 0} onPress={onNext} />
      </View>
    </>
  );
}

function CheckRow({
  label,
  checked,
  onPress,
  disabled = false,
  strong = false,
  avatar,
}: {
  label: string;
  checked: boolean;
  onPress: () => void;
  disabled?: boolean;
  strong?: boolean;
  avatar?: React.ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      // Aria-* as well as the state object: react-native-web reads only these.
      accessibilityState={{ checked, disabled }}
      aria-checked={checked}
      aria-disabled={disabled}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.checkRow, { flexDirection: dir.row, opacity: disabled ? 0.45 : pressed ? pressedDim : 1 }]}
    >
      {avatar}
      <Text
        style={[styles.checkLabel, dir.text, { color: colors.textPrimary, fontWeight: strong ? typography.weights.semibold : typography.weights.regular }]}
        numberOfLines={1}
      >
        {label}
      </Text>
      <View
        style={[
          styles.box,
          { borderColor: checked ? colors.primary : colors.textSecondary, backgroundColor: checked ? colors.primary : 'transparent' },
        ]}
      >
        {checked ? <Icon name="check" size={14} color={colors.textOnPrimary} /> : null}
      </View>
    </Pressable>
  );
}

/** What is chosen: a gift from the bag, or one paid for in Zêr; Hevalo+ for a friend, in the bag or still to buy. */
interface Choice {
  item: GiftCatalogItem;
  fromBag: boolean;
  plus?: PlusGift;
}

/** How many of a Hevalo+ gift the bag holds, by the server's offer. */
function plusHeld(offer: PlusGiftOffer | null | undefined, gift: PlusGift): number {
  return offer?.bag.find((b) => b.sku === gift.sku)?.count ?? 0;
}

/** A Hevalo+ gift as the sheet's other gifts are held: its name and picture from the bag where it is there. */
function plusItemOf(gift: PlusGift, offer: PlusGiftOffer | null | undefined): GiftCatalogItem {
  const held = offer?.bag.find((b) => b.sku === gift.sku);
  return {
    sku: gift.sku,
    name: held?.name ?? PLUS_GIFT_NAMES[gift.id],
    category: PLUS_GIFT_CATEGORY,
    assetUrl: held?.assetUrl ?? null,
    price: 0,
    tier: 'legendary',
    alreadyOwnedBy: [],
    freeGiftEligible: false,
  };
}

/** The foot's line for each length: how long, and when it starts. */
const PLUS_FOOT: Readonly<Record<PlusGift['id'], TranslationKey>> = { month: 'gift.plus.foot.month', year: 'gift.plus.foot.year' };

const GROUP_LABEL: Record<GiftGroup, TranslationKey> = {
  warm: 'gift.group.warm',
  flowers: 'gift.group.flowers',
  animals: 'gift.group.animals',
  music: 'gift.group.music',
  sky: 'gift.group.sky',
  boats: 'gift.group.boats',
  houses: 'gift.group.houses',
  legends: 'gift.group.legends',
};

/** The second confirmation's details, checked before they are trusted. */
function confirmDetails(details: unknown): GiftConfirmDetails | null {
  const d = details as Partial<GiftConfirmDetails> | null;
  return d && typeof d.confirmToken === 'string' && typeof d.total === 'number' ? (d as GiftConfirmDetails) : null;
}

function WhatStep({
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
  const dir = useDirection();
  // Keyed on who, not the array: the parent passes a fresh array every render, and each one would be a new catalogue
  // request.
  const idKey = recipients.map((r) => r.userId).join(',');
  const ids = useMemo(() => (idKey ? idKey.split(',') : []), [idKey]);
  const [catalog, setCatalog] = useState<GiftCatalog | null>(null);
  // A rule that keeps this gift from going is one calm line; only a failure to reach the server offers a retry.
  const [loadError, setLoadError] = useState<{ text: string; rule: boolean } | null>(null);
  const [picked, setPicked] = useState<Choice | null>(null);
  // How many of the chosen gift each recipient gets, null while the number typed is empty or nought; back to one with
  // each new choice.
  const [quantity, setQuantity] = useState<number | null>(1);
  // A number typed over the most this send allows became the most, and the sheet says so.
  const [capped, setCapped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState<ApiError | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [useFree, setUseFree] = useState(false);
  /** The server asked for the second look at a big gift: what to show, and its token. */
  const [confirming, setConfirming] = useState<GiftConfirmDetails | null>(null);
  const value = useZerValue();
  const [keyRound, setKeyRound] = useState(0);
  // Send beyond the purse opens a sheet over this one; how many more Zêr the gift needs stays while it slides away.
  const [topUp, setTopUp] = useState<{ open: boolean; need: number }>({ open: false, need: 0 });
  const { state: checkout, dismiss, buy, giftsTold } = useCheckout();
  const checkoutOpen = useCanBuy('zer');
  const plusOnSale = useCanBuy('plus');
  // The Hevalo+ gift bought from here, by its store id, until it lands in the bag here or the purchase is let go.
  const [buyingPlus, setBuyingPlus] = useState<string | null>(null);
  // Set once the packs are offered here, so a pack bought from them lands in this sheet.
  const offered = useRef(false);
  const navigation = useNavigation<RootNavigation>();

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
  const key = useMemo(() => newGiftKey(), [picked?.item.sku, picked?.fromBag, idKey, keyRound, count]);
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
      setBuyingPlus(pickedPlus.storeId);
      buy(pickedPlus.storeId);
      return;
    }
    if (missing > 0 && !confirmToken) {
      setNote(null);
      setSendError(null);
      if (canBuy) offered.current = true;
      setTopUp({ open: true, need: missing });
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
      <View style={styles.body} testID="gift-hold">
        <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{loadError.text}</Text>
      </View>
    );
  }
  if (loadError) {
    return (
      <View style={styles.body}>
        <Text style={[styles.note, dir.text, { color: colors.danger }]}>{loadError.text}</Text>
        <ClayButton label={t('common.retry')} onPress={load} />
      </View>
    );
  }
  if (!catalog) return <Loading style={styles.spinner} />;
  // The rules do not let a gift go to this one person yet: one calm line, rather than a catalogue that would fail.
  if (catalog.hold) {
    return (
      <View style={styles.body} testID="gift-hold">
        <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>
          {t(catalog.hold === 'new_friend' ? 'gift.hold.newFriend' : 'gift.hold.friendsOnly', { name: recipients[0]?.name ?? '' })}
        </Text>
      </View>
    );
  }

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

  const items = catalog.items;
  const bag = (catalog.bag ?? []).filter((b) => b.count > 0 && items.some((i) => i.sku === b.sku));
  // Learning is where Zêr is earned: the gift sheet closes first, or the lessons would open underneath it.
  const earn = (): void => {
    setTopUp((s) => ({ ...s, open: false }));
    onClose();
    navigation.popTo('Tabs', { screen: 'Learn', params: { view: 'lessons' } });
  };

  return (
    <>
      <View style={[styles.balance, { flexDirection: dir.row }]} accessible accessibilityLabel={t('gift.picker.balance', { zer: amount(catalog.balance.zer) })}>
        <Text style={[styles.balanceLabel, { color: colors.textSecondary }]}>{t('gift.picker.youHave')}</Text>
        <View style={[styles.chip, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
          <Icon name="coin" size={14} color={colors.gold} />
          <Text style={[styles.chipText, { color: colors.textPrimary }]}>{formatCompact(catalog.balance.zer, locale)}</Text>
        </View>
        {catalog.freeGifts > 0 ? (
          <View style={[styles.chip, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
            <Icon name="gift" size={14} color={colors.gold} />
            <Text
              style={[styles.chipText, { color: colors.textPrimary }]}
              numberOfLines={1}
              accessibilityLabel={t('gift.picker.freeGifts', { count: amount(catalog.freeGifts) })}
            >
              {t('gift.picker.freeGifts', { count: formatCompact(catalog.freeGifts, locale) })}
            </Text>
          </View>
        ) : null}
      </View>

      <SheetScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {plusShown.length > 0 ? (
          <View style={styles.plusRow} testID="gift-plus">
            <Text style={[styles.heading, styles.gutter, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
              {t('profile.premium')}
            </Text>
            <View style={[styles.grid, { flexDirection: dir.row }]}>
              {plusShown.map((gift) => {
                const lock = plusLock(gift);
                const item = plusItemOf(gift, plusOffer);
                return (
                  <PlusTile
                    key={gift.id}
                    gift={gift}
                    item={item}
                    held={plusHeld(plusOffer, gift)}
                    price={plusProduct(gift)?.price ?? null}
                    lock={lock ? plusLockText(lock, recipientName, t) : null}
                    selected={pickedPlus?.id === gift.id}
                    onPress={() => choose({ item, fromBag: true, plus: gift })}
                  />
                );
              })}
            </View>
          </View>
        ) : null}
        {items.length === 0 ? (
          <Text style={[styles.note, styles.gutter, dir.text, { color: colors.textSecondary }]}>{t('gift.picker.empty')}</Text>
        ) : (
          <>
            {catalog.limits?.left != null ? (
              <Text style={[styles.note, styles.gutter, dir.text, { color: colors.textSecondary }]}>{t('gift.limit.leftLine', { zer: amount(catalog.limits.left) })}</Text>
            ) : null}
            <View style={[styles.bag, { borderColor: colors.separator, backgroundColor: colors.controlTrack }]} testID="gift-bag">
              <Text style={[styles.heading, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
                {t('gift.bag.title')}
              </Text>
              {bag.length === 0 ? (
                <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t('gift.bag.empty')}</Text>
              ) : (
                <View style={[styles.grid, styles.gridInset, { flexDirection: dir.row }]}>
                  {bag.map((entry) => {
                    const item = items.find((i) => i.sku === entry.sku)!;
                    return (
                      <BagTile
                        key={entry.sku}
                        entry={entry}
                        meaning={giftMeaning(entry.sku, locale)}
                        selected={picked?.fromBag === true && picked.item.sku === entry.sku}
                        onPress={() => choose({ item, fromBag: true })}
                      />
                    );
                  })}
                </View>
              )}
            </View>
            {giftShelves(items).map((shelf) => (
              <View key={shelf.group} style={styles.group}>
                <Text style={[styles.heading, styles.gutter, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
                  {t(GROUP_LABEL[shelf.group])}
                </Text>
                <View style={[styles.grid, { flexDirection: dir.row }]}>
                  {shelf.items.map((item) => (
                    <GiftTile
                      key={item.sku}
                      item={item}
                      meaning={giftMeaning(item.sku, locale)}
                      lock={lockOf(item)}
                      maxPrice={catalog.limits?.maxPrice ?? null}
                      owned={owners(item).length}
                      recipients={recipients.length}
                      selected={picked?.fromBag === false && picked.item.sku === item.sku}
                      priceWords={priceWords(item)}
                      onPress={() => choose({ item, fromBag: false })}
                    />
                  ))}
                </View>
              </View>
            ))}
          </>
        )}
      </SheetScrollView>

      <View style={styles.footer}>
        <SendErrorNotice error={sendError} onDismiss={() => setSendError(null)} onNavigate={onClose} />
        {note ? (
          <Text style={[styles.note, styles.center, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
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
                <Text style={[styles.note, dir.text, { color: colors.textPrimary }]}>{t(PLUS_FOOT[pickedPlus.id])}</Text>
                {plusLock(pickedPlus) ? (
                  <Text style={[styles.note, dir.text, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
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
                      <View style={[styles.priceRow, { flexDirection: dir.row }]}>
                        <Icon name="coin" size={14} color={colors.gold} />
                        <Text style={[styles.sumCost, { color: colors.textPrimary }]}>{t('gift.confirm.zer', { zer: amount(total) })}</Text>
                        <ZerValue zer={total} />
                      </View>
                      <Text style={[styles.note, { color: colors.textSecondary }]}>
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
              <Text style={[styles.note, dir.text, { color: colors.textSecondary }]} accessibilityLiveRegion="polite" testID="gift-quantity-most">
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
          <Text style={[styles.note, styles.center, { color: colors.textSecondary }]} testID="gift-day-note">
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
      <BottomSheet
        visible={topUp.open}
        onClose={() => setTopUp((s) => ({ ...s, open: false }))}
        title={canBuy ? t('gift.getZer') : undefined}
        testID="gift-zer-sheet"
      >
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

/** One kind of gift in the bag: free to give, with how many are left; Send says when there are too few for everyone. */
function BagTile({
  entry,
  meaning,
  selected,
  onPress,
}: {
  entry: BagEntry;
  meaning: string | null;
  selected: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  // Said whole; the tile writes it short ("3.4K in your bag").
  const count = t('gift.bag.count', { count: formatNumber(entry.count, locale) });
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      aria-checked={selected}
      accessibilityLabel={[entry.name, meaning, count, t('gift.bag.free')].filter(Boolean).join(', ')}
      style={({ pressed }) => [
        styles.item,
        styles.bagItem,
        { backgroundColor: colors.background, borderColor: selected ? colors.gold : 'transparent', opacity: pressed ? pressedDim : 1 },
      ]}
    >
      <View style={[styles.itemArt, styles.itemArtSquare]}>
        <ItemArt category="gift" path={entry.assetUrl} width={64} />
      </View>
      <Text style={[styles.itemName, dir.free, { color: colors.textPrimary }]} numberOfLines={2} accessibilityLanguage="ku">
        {entry.name}
      </Text>
      {meaning ? <Text style={[styles.owned, dir.text, { color: colors.textSecondary }]}>{meaning}</Text> : null}
      <Text style={[styles.price, dir.text, { color: colors.textPrimary }]}>{t('gift.bag.count', { count: formatCompact(entry.count, locale) })}</Text>
    </Pressable>
  );
}

/**
 * Hevalo+ for a month or a year, in gold: its Kurmancî name and its length in the reader's words, then how many the bag
 * holds or, for whoever may buy one, the app store's own price; where it cannot go now, why, and it cannot be chosen.
 */
function PlusTile({
  gift,
  item,
  held,
  price,
  lock,
  selected,
  onPress,
}: {
  gift: PlusGift;
  item: GiftCatalogItem;
  held: number;
  /** the app store's price, set only for someone who may buy one now */
  price: string | null;
  /** why it cannot go now, in words */
  lock: string | null;
  selected: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const length = t(PLUS_LENGTH[gift.id]);
  const count = held > 0 ? t('gift.bag.count', { count: formatNumber(held, locale) }) : null;
  return (
    <View style={styles.cell}>
      <Pressable
        onPress={onPress}
        disabled={lock !== null}
        accessibilityRole="radio"
        accessibilityState={{ selected, disabled: lock !== null }}
        aria-checked={selected}
        aria-disabled={lock !== null}
        accessibilityLabel={[item.name, length, count ?? price, lock].filter(Boolean).join(', ')}
        testID={`gift-plus-${gift.id}`}
        style={({ pressed }) => [
          styles.item,
          { backgroundColor: wash(colors.gold), borderColor: selected ? colors.gold : 'transparent', opacity: lock ? 0.45 : pressed ? pressedDim : 1 },
        ]}
      >
        <View style={[styles.itemArt, styles.itemArtSquare]}>
          <PlusGiftArt term={gift.id} path={item.assetUrl} size={68} play={selected} />
        </View>
        <Text style={[styles.itemName, dir.free, { color: colors.textPrimary }]} numberOfLines={2} accessibilityLanguage="ku">
          {item.name}
        </Text>
        <Text style={[styles.owned, dir.text, { color: colors.textSecondary }]}>{length}</Text>
        {count ? (
          <Text style={[styles.price, dir.text, { color: colors.textPrimary }]}>{t('gift.bag.count', { count: formatCompact(held, locale) })}</Text>
        ) : price ? (
          <Text style={[styles.price, dir.text, { color: colors.goldText }]} testID={`gift-plus-${gift.id}-price`}>
            {price}
          </Text>
        ) : null}
        {lock ? <Text style={[styles.owned, dir.text, { color: colors.textSecondary }]}>{lock}</Text> : null}
      </Pressable>
    </View>
  );
}

/**
 * A gift on a shelf: its Kurmancî name and meaning, its price and worth, and a lock with the reason where a safeguard
 * rules it out. One beyond the purse looks like the rest; Send says what to do about it.
 */
function GiftTile({
  item,
  meaning,
  lock,
  maxPrice,
  owned,
  recipients,
  selected,
  priceWords,
  onPress,
}: {
  item: GiftCatalogItem;
  meaning: string | null;
  lock: GiftLock | null;
  maxPrice: number | null;
  owned: number;
  recipients: number;
  selected: boolean;
  priceWords: string;
  onPress: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const everyone = owned >= recipients;
  const ruled = everyone || lock !== null;
  const why = lock === 'over_limit' ? t('gift.lock.overLimit', { zer: formatNumber(maxPrice ?? 0, locale) }) : lock === 'spend_limit' ? t('gift.lock.spendLimit') : null;
  const ownedLine = everyone ? (recipients > 1 ? t('gift.picker.allHaveIt') : t('gift.picker.hasIt')) : owned > 0 ? t('gift.picker.someHaveIt', { count: owned }) : null;
  return (
    <View style={styles.cell}>
      <Pressable
        onPress={onPress}
        disabled={ruled}
        accessibilityRole="radio"
        accessibilityState={{ selected, disabled: ruled }}
        aria-checked={selected}
        aria-disabled={ruled}
        accessibilityLabel={[item.name, meaning, priceWords, why, ownedLine].filter(Boolean).join(', ')}
        style={({ pressed }) => [
          styles.item,
          { backgroundColor: colors.controlTrack, borderColor: selected ? colors.gold : 'transparent', opacity: ruled ? 0.45 : pressed ? pressedDim : 1 },
        ]}
      >
        <View style={[styles.itemArt, styles.itemArtSquare]}>
          <ItemArt category={item.category} path={item.assetUrl} width={64} loop={selected} />
          {item.tier !== 'common' ? (
            <View style={[styles.tier, dir.row === 'row-reverse' ? styles.tierLeft : styles.tierRight, { backgroundColor: colors.gold }]}>
              <Text style={[styles.tierText, { color: colors.textOnGold }]}>{t(TIER_LABEL[item.tier])}</Text>
            </View>
          ) : null}
        </View>
        {/* A Kurmancî name, read in its own direction whatever the app language. */}
        <Text style={[styles.itemName, dir.free, { color: colors.textPrimary }]} numberOfLines={2} accessibilityLanguage="ku">
          {item.name}
        </Text>
        {meaning ? <Text style={[styles.owned, dir.text, { color: colors.textSecondary }]}>{meaning}</Text> : null}
        <View style={[styles.priceRow, { flexDirection: dir.row }]}>
          <Icon name={lock ? 'lock' : 'coin'} size={14} color={lock ? colors.textSecondary : colors.gold} />
          <Text style={[styles.price, { color: colors.textPrimary }]} accessibilityLabel={formatNumber(item.price, locale)}>
            {formatCompact(item.price, locale)}
          </Text>
        </View>
        <ZerValue zer={item.price} style={dir.text} />
        {why ? <Text style={[styles.owned, dir.text, { color: colors.textSecondary }]}>{why}</Text> : null}
        {ownedLine ? <Text style={[styles.owned, dir.text, { color: colors.textSecondary }]}>{ownedLine}</Text> : null}
      </Pressable>
    </View>
  );
}

/**
 * How many of the gift each recipient gets: a step down, a number to type and a step up in one pill, each step named
 * for what it does since "−" and "+" read aloud say nothing. The field takes digits alone from a number pad, selects
 * what it holds when tapped so a new number replaces it, and turns anything over the most into the most (`over`);
 * empty or nought is no number yet, which holds the send, and becomes one when the field is left. A step is said.
 */
function QuantityField({
  value,
  max,
  onChange,
}: {
  /** null while what is typed is empty or nought */
  value: number | null;
  max: number;
  onChange: (next: number | null, over: boolean) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  // What the field holds while it is typed in, shown only while it still says the count.
  const [draft, setDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const typed = draft === null ? undefined : typedGiftQuantity(draft, max).value;
  const text = draft !== null && typed === value ? draft : value === null ? '' : formatNumber(value, locale);
  const step = (by: 1 | -1): void => {
    const next = (value ?? 0) + by;
    haptic('select');
    setDraft(null);
    onChange(next, false);
    AccessibilityInfo.announceForAccessibility?.(t('gift.quantity.count', { count: formatNumber(next, locale) }));
  };
  return (
    <View style={[styles.stepper, { backgroundColor: colors.controlTrack }]} testID="gift-quantity">
      <StepButton glyph="−" label={t('gift.quantity.fewer')} disabled={value === null || value <= 1} onPress={() => step(-1)} />
      <TextInput
        value={text}
        onChangeText={(next) => {
          const read = typedGiftQuantity(next, max);
          setDraft(read.capped ? null : read.digits);
          onChange(read.value, read.capped);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setDraft(null);
          if (value === null) onChange(1, false);
        }}
        keyboardType="number-pad"
        inputMode="numeric"
        returnKeyType="done"
        selectTextOnFocus
        accessibilityLabel={t('gift.quantity.label')}
        aria-invalid={value === null}
        style={[
          styles.count,
          {
            color: colors.textPrimary,
            backgroundColor: colors.background,
            // the field's edge says where typing goes, and that an empty one still wants a number
            borderColor: focused ? colors.primary : value === null ? colors.textSecondary : colors.clayBorder,
          },
        ]}
        testID="gift-quantity-input"
      />
      <StepButton glyph="+" label={t('gift.quantity.more')} disabled={value !== null && value >= max} onPress={() => step(1)} />
    </View>
  );
}

function StepButton({ glyph, label, disabled, onPress }: { glyph: string; label: string; disabled: boolean; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      // Aria-* as well as the state object: react-native-web reads only these.
      accessibilityState={{ disabled }}
      aria-disabled={disabled}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.stepButton, { opacity: disabled ? 0.45 : pressed ? pressedDim : 1 }]}
    >
      <Text style={[styles.stepGlyph, { color: colors.textPrimary }]}>{glyph}</Text>
    </Pressable>
  );
}

/**
 * The second look at a big gift, asked for by the server: the gift, who it is for, and what it costs in money and in
 * Zêr, said large, with a send that is held rather than pressed and a plain "Go back" that changes nothing.
 */
function BigGiftConfirm({
  item,
  quantity,
  names,
  details,
  busy,
  note,
  onConfirm,
  onBack,
}: {
  item: GiftCatalogItem;
  /** how many each recipient gets */
  quantity: number;
  names: string[];
  details: GiftConfirmDetails;
  busy: boolean;
  note: string | null;
  onConfirm: () => void;
  onBack: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const value = useZerValue();
  const dir = useDirection();
  return (
    <SheetScrollView contentContainerStyle={[styles.body, styles.confirm]} testID="gift-confirm">
      <ItemArt category={item.category} path={item.assetUrl} width={120} loop />
      <Text style={[styles.confirmTitle, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('gift.confirm.title')}
      </Text>
      <Text style={[styles.note, styles.center, { color: colors.textSecondary }]}>
        {countedName(item.name, quantity, t, locale)} · {t('gift.confirm.for', { names: names.join(', ') })}
      </Text>
      <Text style={[styles.confirmMoney, { color: colors.textPrimary }]}>{value(details.total)}</Text>
      <View style={[styles.priceRow, { flexDirection: dir.row }]}>
        <Icon name="coin" size={14} color={colors.gold} />
        <Text style={[styles.price, { color: colors.textPrimary }]}>{t('gift.confirm.zer', { zer: formatNumber(details.total, locale) })}</Text>
      </View>
      <Text style={[styles.note, styles.center, { color: colors.textSecondary }]}>{t('gift.confirm.note')}</Text>
      {note ? (
        <Text style={[styles.note, styles.center, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}
      <View style={styles.confirmActions}>
        {/* Held, not pressed: a gift this big cannot go by a slip. */}
        <HoldButton label={t('press.holdToSend')} busy={busy} onConfirm={onConfirm} testID="gift-big-send" />
        <ClayButton label={t('gift.confirm.back')} variant="outline" size="large" disabled={busy} onPress={onBack} />
      </View>
    </SheetScrollView>
  );
}

const TIER_LABEL: Record<'rare' | 'legendary' | 'grand', TranslationKey> = {
  rare: 'gift.tier.rare',
  legendary: 'gift.tier.legendary',
  grand: 'gift.tier.grand',
};

const SKIP_KEY: Record<SentGift['skipped'][number]['reason'], TranslationKey> = {
  already_owned: 'gift.skipped.alreadyOwned',
  not_allowed: 'gift.skipped.notAllowed',
  daily_limit: 'gift.skipped.dailyLimit',
};

/** Why each friend was left out, one line each, by name. */
export function skippedText(
  skipped: SentGift['skipped'],
  recipients: GiftFriend[],
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string,
): string {
  return skipped
    .map((s) => t(SKIP_KEY[s.reason], { name: recipients.find((r) => r.userId === s.userId)?.name ?? '' }))
    .join('\n');
}

/** Refusals that are the gift rules rather than a failure: asking again would only be refused again. */
const GIFT_RULES = new Set(['NOT_FRIENDS', 'GIFT_TO_SELF', 'POST_NOT_FOUND', 'BAD_RECIPIENTS']);

/** An item that can no longer be given: off sale, priceless, or gone from the shop. */
const GONE = new Set(['ITEM_UNAVAILABLE', 'NOT_GIFTABLE', 'ITEM_NOT_FOUND']);

/**
 * A refusal from the gift routes in the reader's language: the routes answer in English for developers, and anything
 * unforeseen is "the gift didn't go". `name` is the friend a refusal of Hevalo+ is about.
 */
export function giftErrorText(error: ApiError, t: (key: TranslationKey, vars?: Record<string, string | number>) => string, name = ''): string {
  const plus = plusRefusalText(error.code, name, t);
  if (plus) return plus;
  switch (error.code) {
    case 'NOT_FRIENDS':
      return t('gift.picker.onlyFriends');
    case 'POST_NOT_FOUND':
      return t('gift.post.gone');
    case 'INSUFFICIENT_FUNDS':
      return t('gift.picker.cantAfford');
    case 'ITEM_UNAVAILABLE':
    case 'NOT_GIFTABLE':
    case 'ITEM_NOT_FOUND':
      return t('gift.picker.unavailable');
    case 'BAG_EMPTY':
      return t('gift.error.bagEmpty');
    case 'GIFT_OVER_LIMIT': {
      const max = (error.details as { maxPrice?: number } | undefined)?.maxPrice ?? 0;
      return t('gift.error.overLimit', { zer: max });
    }
    case 'GIFT_SPEND_LIMIT': {
      const d = (error.details ?? {}) as { left?: number; by?: string };
      return t(d.by === 'minor_month' ? 'gift.error.monthLimit' : 'gift.error.ownLimit', { zer: d.left ?? 0 });
    }
    default:
      // Offline, the server down, too many tries: said as everywhere else.
      return error.kind === 'client' ? t('gift.picker.failed') : describeError(error, t);
  }
}

const styles = StyleSheet.create({
  whoSkeleton: { alignItems: 'center', gap: spacing.md, minHeight: 44 },
  // The steps lay out their own gutters: the chips and the gifts scroll edge to edge, under the sheet's header.
  edge: { paddingHorizontal: 0, gap: 0 },
  body: { paddingHorizontal: layout.gutter, paddingBottom: spacing.md, gap: spacing.sm },
  lead: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  note: { fontSize: typography.sizes.text, lineHeight: 21 },
  center: { textAlign: 'center' },
  checkRow: { alignItems: 'center', gap: spacing.md, minHeight: 52, paddingVertical: spacing.xs },
  checkLabel: { flex: 1, fontSize: typography.sizes.text },
  box: { width: 24, height: 24, borderRadius: radii.xs, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: spacing.sm },
  spinner: { marginVertical: spacing.xl },
  balance: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.gutter, paddingBottom: spacing.sm },
  balanceLabel: { fontSize: typography.sizes.text },
  chip: { alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: spacing.sm, borderRadius: radii.pill },
  chipText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  gutter: { marginHorizontal: layout.gutter },
  filters: { gap: spacing.sm, paddingBottom: spacing.sm },
  scroll: { paddingBottom: spacing.sm, gap: spacing.xs },
  group: { gap: spacing.sm, marginTop: spacing.sm },
  // Hevalo+ before the bag, the first thing in the sheet.
  plusRow: { gap: spacing.sm, marginBottom: spacing.sm },
  plusFoot: { gap: 2 },
  // Two columns edge to edge with the leftover width as the gap, so both line up with the header.
  grid: { flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm, paddingHorizontal: layout.gutter },
  gridInset: { paddingHorizontal: 0 },
  cell: { width: '48.5%', gap: 4 },
  item: { width: '100%', borderRadius: radii.md, borderWidth: 2, padding: spacing.sm, gap: 4, minHeight: 150 },
  bag: { marginHorizontal: layout.gutter, padding: spacing.sm, borderRadius: radii.lg, borderWidth: 1, borderStyle: 'dashed', gap: spacing.sm },
  // The bag's corner, less its edge and padding, as its tiles reach into that corner.
  bagItem: { borderRadius: radii.lg - 9 },
  heading: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  confirm: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.sm },
  confirmTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  confirmMoney: { ...display(typography.sizes.title), fontVariant: ['tabular-nums'] },
  confirmActions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.sm },
  itemArt: { alignItems: 'center', justifyContent: 'center' },
  itemArtSquare: { height: 72 },
  selected: { alignItems: 'center', gap: spacing.sm, minHeight: 28 },
  freeRow: { justifyContent: 'center' },
  chosen: { alignItems: 'center', gap: spacing.sm },
  chosenArt: { width: 40, height: 40, borderRadius: radii.sm, alignItems: 'center', justifyContent: 'center' },
  chosenText: { flex: 1, fontSize: typography.sizes.text },
  chosenName: { fontWeight: typography.weights.semibold },
  // the count at the start and the sum at the end, the sum under the count where the two do not fit side by side
  amountRow: { alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.sm },
  sum: { flexGrow: 1, gap: 2 },
  sumCost: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  stepper: { flexDirection: 'row', alignItems: 'center', paddingVertical: 2, borderRadius: radii.pill },
  stepButton: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  stepGlyph: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  // Wide enough for three figures and a fingertip, so the pill keeps its size from one to the most a send can hold.
  count: {
    width: 64,
    minHeight: MIN_TOUCH_TARGET,
    paddingVertical: 0,
    paddingHorizontal: 0,
    borderWidth: 1,
    borderRadius: radii.sm,
    textAlign: 'center',
    fontSize: typography.sizes.text,
    fontWeight: typography.weights.semibold,
    fontVariant: ['tabular-nums'],
  },
  selectedText: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  tier: { position: 'absolute', top: 0, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radii.pill },
  tierRight: { right: 0 },
  tierLeft: { left: 0 },
  tierText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  itemName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  priceRow: { alignItems: 'center', gap: 4 },
  price: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  owned: { fontSize: typography.sizes.text },
});
