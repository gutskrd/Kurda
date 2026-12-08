import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MAX_GIFT_RECIPIENTS,
  PLUS_GIFTS,
  PLUS_GIFT_CATEGORY,
  PLUS_GIFTS_PER_DAY,
  PLUS_ON_SALE,
  ZER_ON_SALE,
  giftDayFull,
  giftDayLine,
  giftLockFor,
  giftMeaning,
  giftQuantityMax,
  giftShelves,
  isGiftOnly,
  typedGiftQuantity,
  type BagEntry,
  type GiftCatalog,
  type GiftDayLeft,
  type GiftCatalogItem,
  type GiftChatRef,
  type GiftConfirmDetails,
  type GiftGroup,
  type GiftLock,
  type PlusGift,
  type PlusGiftHold,
  type PlusGiftId,
  type PlusGiftOffer,
  type SendGiftResult,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { requestId } from '../lib/api';
import type { ApiError, DmMessage, GroupMessage } from '../lib/types';
import { Sheet } from '../components/Sheet';
import { Button } from '../components/Button';
import { HoldButton } from '../components/HoldButton';
import { Avatar } from '../components/Avatar';
import { CheckIcon, CoinIcon, GiftIcon, LockIcon, MinusIcon, PlusIcon } from '../components/icons';
import { Skeleton, SkeletonRegion } from '../components/Skeleton';
import { CountWords, useCountForms } from '../components/Count';
import { useI18n, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { SendError } from '../reports/SendError';
import { ZerValue } from '../shop/ZerValue';
import { GiftItemArt, GiftName, plusGiftArtUrl, useGiftName } from './GiftArt';
import { PlusAppSheet } from './PlusAppSheet';
import { ZerShortSheet } from './ZerShortSheet';

/** The shelf as GET /gifts/catalog sends it; an older server leaves out the bag, the hold and the limits. */
type Shelf = Omit<GiftCatalog, 'bag' | 'hold' | 'freeGifts' | 'limits' | 'dayLeft' | 'nudges'> &
  Partial<Pick<GiftCatalog, 'bag' | 'hold' | 'freeGifts' | 'limits' | 'dayLeft' | 'nudges'>>;

/** Refusals of the shelf that are the gift rules rather than a failure: one calm line, nothing to retry. */
const RULES: Partial<Record<string, MessageKey>> = {
  NOT_FRIENDS: 'gift.error.friendsOnly',
  GIFT_TO_SELF: 'gift.error.friendsOnly',
  BAD_RECIPIENTS: 'gift.error.friendsOnly',
  POST_NOT_FOUND: 'gift.error.postGone',
};

/** Someone a gift can go to: the friend in a DM, a friend in the group, or a post's author. */
export interface GiftPerson {
  userId: string;
  name: string;
  avatarUrl: string | null;
}

/** What a send returned: who got it, who did not and why, and the message to show. */
export interface GiftSent extends SendGiftResult {
  message: DmMessage | GroupMessage | null;
  item: GiftCatalogItem;
  /** how many of it each recipient was given */
  quantity: number;
  /** When some friends were skipped, who got it and why the others did not ("Sent to rojda. dilan already has it."); else null. */
  partialNote: string | null;
  /** Hevalo+ given as a gift: which length */
  plus?: PlusGiftId;
}

const TIER_LABEL: Record<'rare' | 'legendary' | 'grand', MessageKey> = {
  rare: 'gift.tier.rare',
  legendary: 'gift.tier.legendary',
  grand: 'gift.tier.grand',
};

const GROUP_LABEL: Record<GiftGroup, MessageKey> = {
  warm: 'gift.group.warm',
  flowers: 'gift.group.flowers',
  animals: 'gift.group.animals',
  music: 'gift.group.music',
  sky: 'gift.group.sky',
  boats: 'gift.group.boats',
  houses: 'gift.group.houses',
  legends: 'gift.group.legends',
};

const SKIP_REASON: Record<SendGiftResult['skipped'][number]['reason'], MessageKey> = {
  already_owned: 'gift.skipped.owned',
  daily_limit: 'gift.skipped.limit',
  not_allowed: 'gift.skipped.notYet',
};

type Translate = (key: MessageKey, vars?: Record<string, string>) => string;

/** Each Hevalo+ gift's length, as the reader's language says it. */
const PLUS_LENGTH: Readonly<Record<PlusGiftId, MessageKey>> = { month: 'giftWall.plus.month', year: 'giftWall.plus.year' };

/**
 * Why a Hevalo+ gift cannot go to this send, said before anything is chosen, never blaming and never saying how old a
 * friend is: a friend it may not go to hears the same as any other reason it may not.
 */
const PLUS_HOLD: Readonly<Record<PlusGiftHold, MessageKey>> = {
  one_person: 'gift.plus.hold.onePerson',
  not_allowed: 'gift.plus.hold.notAllowed',
  full: 'gift.plus.hold.full',
  day_limit: 'gift.plus.hold.dayLimit',
};

/** A Hevalo+ gift's refusals at Send, in plain words that say the gift is still in the bag; null for any other refusal. */
function plusError(error: ApiError, t: Translate, name: string): string | null {
  const details = (error.details ?? {}) as { max?: number };
  switch (error.code) {
    case 'PLUS_GIFT_NOT_ALLOWED':
      return t('gift.plus.error.notAllowed', { name });
    case 'PLUS_GIFT_DAY_LIMIT':
      return t('gift.plus.error.dayLimit', { count: String(details.max ?? PLUS_GIFTS_PER_DAY) });
    case 'PLUS_GIFT_FULL':
      return t('gift.plus.error.full', { name });
    case 'PLUS_GIFT_FROM_BAG':
    case 'BAG_EMPTY':
      return t('gift.plus.error.bagEmpty');
    case 'BAD_RECIPIENTS':
      return t('gift.plus.hold.onePerson');
    default:
      return null;
  }
}

/** Refusals of the send itself, in plain words; anything else is said by SendError. */
function pickerError(error: ApiError, t: Translate, fmt: (n: number) => string): string | null {
  const details = (error.details ?? {}) as { maxPrice?: number; left?: number; by?: string };
  switch (error.code) {
    case 'INSUFFICIENT_FUNDS':
      return t('gift.error.funds');
    case 'PRICE_CHANGED':
      return t('gift.error.price');
    case 'ITEM_UNAVAILABLE':
    case 'ITEM_NOT_FOUND':
    case 'NOT_GIFTABLE':
      return t('gift.error.unavailable');
    case 'NOT_FRIENDS':
      return t('gift.error.friendsOnly');
    case 'BAG_EMPTY':
      return t('gift.error.bagEmpty');
    case 'NO_FREE_GIFTS':
      return t('gift.error.noFree');
    case 'GIFT_OVER_LIMIT':
      return t('gift.error.overLimit', { zer: fmt(details.maxPrice ?? 0) });
    case 'GIFT_SPEND_LIMIT':
      return t(details.by === 'minor_month' ? 'gift.error.monthLimit' : 'gift.error.ownLimit', { zer: fmt(details.left ?? 0) });
    default:
      return null;
  }
}

/** The second confirmation's details, checked before they are trusted. */
function confirmDetails(details: unknown): GiftConfirmDetails | null {
  const d = details as Partial<GiftConfirmDetails> | null;
  return d && typeof d.confirmToken === 'string' && typeof d.total === 'number' ? (d as GiftConfirmDetails) : null;
}

/**
 * What is chosen: a gift from the bag, one paid for in Zêr, or a bouquet of roses from a member's box (`free`); Hevalo+
 * (`plus`) is always given from the bag.
 */
interface Choice {
  item: GiftCatalogItem;
  fromBag: boolean;
  plus?: PlusGiftId;
  free?: boolean;
}

/** A Hevalo+ gift as the sheet shows and sends it: from its bag entry where there is one, from its own row where not. */
function plusItem(gift: PlusGift, entry: BagEntry | undefined): GiftCatalogItem {
  return {
    sku: gift.sku,
    name: entry?.name ?? gift.name,
    category: PLUS_GIFT_CATEGORY,
    assetUrl: entry?.assetUrl ?? plusGiftArtUrl(gift.id),
    price: 0,
    tier: 'legendary',
    alreadyOwnedBy: [],
    freeGiftEligible: false,
  };
}

/**
 * The Hevalo+ gifts the sheet shows for this send, first in a row of their own: each length in the bag, and for a
 * known adult while Hevalo+ is on sale (`buyable`) the rest too, when one bought could go here. Never on a post, and
 * nothing at all for anyone else with none in the bag, who is never shown anything that suggests buying.
 */
function plusShelf(offer: PlusGiftOffer | undefined, buyable: boolean, onPost: boolean): Array<{ gift: PlusGift; entry: BagEntry | undefined }> {
  if (!offer || onPost) return [];
  return PLUS_GIFTS.map((gift) => ({ gift, entry: offer.bag.find((b) => b.sku === gift.sku && b.count > 0) })).filter(
    ({ gift, entry }) => entry !== undefined || (buyable && offer.hold === null && offer.fits.includes(gift.id)),
  );
}

/**
 * The gift sheet, from a chat's gift button or a post's. In a DM the gift is for the friend and on a post for its
 * author; in a group the sender first picks among the members who are friends (with "Select all"). It opens with a
 * member's bouquets of roses from their box and the gift bag, the small gifts everyone earns, with how many of each;
 * then the gifts by shelf, cheapest first, each with
 * its Kurmancî name and what it means in the reader's language, its price in Zêr with what that is worth in money, and a
 * lock with the reason where the safeguards (gift-safety.ts) rule it out. Once a gift is chosen, the footer shows it and
 * who it is for, how many each recipient is given (stepped or typed, up to what the day's caps, the bag or bouquets and
 * the spending limit allow, never the purse: shared `giftQuantityMax`), what the whole send costs and the Zêr left after
 * it, over one wide button that says what it sends. A gift or a count beyond the purse can be chosen like any other; the
 * website sells nothing, so its Send opens a small sheet on where Zêr comes from (ZerShortSheet). A big send is confirmed once more
 * with its money amount, by the server's own token. Nothing is preselected.
 */
export function GiftPicker({
  open,
  onClose,
  chat,
  post,
  people,
  onSent,
  initialChosen,
}: {
  open: boolean;
  onClose: () => void;
  /** the chat the gift is posted in; left out for a gift onto a post */
  chat?: GiftChatRef;
  /** a post the gift is given onto; its author is `people[0]` */
  post?: { type: 'library' | 'image'; id: string };
  /** Who may be chosen: the friend in a DM, the sender's friends among a group's members, or a post's author. */
  people: GiftPerson[] | null;
  onSent: (sent: GiftSent) => void;
  /** Someone already chosen in a group, such as the friend a gift is sent back to. */
  initialChosen?: string[];
}): React.JSX.Element | null {
  if (!open) return null;
  return <PickerFlow onClose={onClose} chat={chat} post={post} people={people} onSent={onSent} initialChosen={initialChosen} />;
}

function PickerFlow({
  onClose,
  chat,
  post,
  people,
  onSent,
  initialChosen,
}: {
  onClose: () => void;
  chat?: GiftChatRef;
  post?: { type: 'library' | 'image'; id: string };
  people: GiftPerson[] | null;
  onSent: (sent: GiftSent) => void;
  initialChosen?: string[];
}): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const { client } = useAuth();
  const navigate = useNavigate();
  const group = chat?.kind === 'group';
  const preset = group && initialChosen && initialChosen.length > 0 ? initialChosen.slice(0, MAX_GIFT_RECIPIENTS) : null;
  const [chosen, setChosen] = useState<string[]>(() => preset ?? (!group && people?.[0] ? [people[0].userId] : []));
  const [step, setStep] = useState<'who' | 'what'>(group && !preset ? 'who' : 'what');
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [shelfError, setShelfError] = useState<ApiError | null>(null);
  const [picked, setPicked] = useState<Choice | null>(null);
  /** How many of the chosen gift each recipient is given, null while the number typed is empty or nought; a new choice starts again at one. */
  const [quantity, setQuantity] = useState<number | null>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | string | null>(null);
  const [skippedNote, setSkippedNote] = useState<string | null>(null);
  /** The server asked for the second confirmation of a big gift: what to show, and its token. */
  const [confirming, setConfirming] = useState<GiftConfirmDetails | null>(null);
  /** Send found the gift beyond the purse, and the sheet saying where Zêr comes from is open. */
  const [short, setShort] = useState(false);
  /** Send found no Hevalo+ gift of the chosen length in the bag, and the sheet saying where they are bought is open. */
  const [plusApp, setPlusApp] = useState(false);
  // One idempotency key per choice, so a retry of the same send never pays twice.
  const [key, setKey] = useState(() => requestId());
  // Pressing the held send button takes the focus from an emptied count, which settles on one and frees the button
  // before the press ends; that press sends nothing. The next press or key is the person's own again.
  const justSettled = useRef(false);
  useEffect(() => {
    const clear = (): void => {
      justSettled.current = false;
    };
    document.addEventListener('pointerdown', clear, true);
    document.addEventListener('keydown', clear, true);
    return () => {
      document.removeEventListener('pointerdown', clear, true);
      document.removeEventListener('keydown', clear, true);
    };
  }, []);

  // In a DM or on a post the person is the recipient as soon as known; the list arrives just after the sheet opens.
  const only = !group ? people?.[0]?.userId : undefined;
  useEffect(() => {
    if (only) setChosen((now) => (now.length === 0 ? [only] : now));
  }, [only]);

  const nameOf = useMemo(() => new Map((people ?? []).map((p) => [p.userId, p.name])), [people]);
  const fmt = useCallback((n: number): string => n.toLocaleString(locale), [locale]);

  const loadShelf = useCallback(async () => {
    setShelf(null);
    setShelfError(null);
    const query = post ? `post=${encodeURIComponent(`${post.type}:${post.id}`)}` : `to=${chosen.join(',')}`;
    const res = await client.get<Shelf>(`/gifts/catalog?${query}`);
    if (res.ok) {
      const items = res.data.items ?? [];
      setShelf({ ...res.data, items, balance: res.data.balance ?? { zer: 0 } });
      // A reload after a price change keeps the choice at its new price, so everything reads the fresh item. Hevalo+ is
      // not on the shelf: its choice stays, with whatever refused it said beside it, and its row says what holds it.
      setPicked((p) => {
        if (p?.plus) return p;
        const fresh = p ? items.find((i) => i.sku === p.item.sku) : undefined;
        // the box's bouquets, all given meanwhile, are no longer there to choose
        if (p?.free && !(fresh?.freeGiftEligible && (res.data.freeGifts ?? 0) > 0)) return null;
        return p && fresh ? { ...p, item: fresh } : null;
      });
    } else setShelfError(res.error);
  }, [client, chosen, post]);

  useEffect(() => {
    if (step === 'what' && chosen.length > 0) void loadShelf();
  }, [step, loadShelf, chosen.length]);

  const getting = (item: GiftCatalogItem): string[] => (post ? chosen : chosen.filter((id) => !item.alreadyOwnedBy.includes(id)));
  const cost = (item: GiftCatalogItem): number => item.price * getting(item).length;
  const lockOf = (item: GiftCatalogItem): GiftLock | null => giftLockFor(item, getting(item).length, shelf?.limits);
  const bagCount = (sku: string): number => shelf?.bag?.find((b) => b.sku === sku)?.count ?? 0;
  const freeLeft = shelf?.freeGifts ?? 0;
  const plusCount = (id: PlusGiftId): number => shelf?.plus?.bag.find((b) => b.sku === PLUS_GIFTS.find((g) => g.id === id)?.sku)?.count ?? 0;
  // The day's caps: a send to recipients who can all be given nothing more for now is held before it is tried.
  const dayFull = (item: GiftCatalogItem): boolean => giftDayFull(shelf?.dayLeft ?? [], getting(item));

  /**
   * The most of a choice one send may give each recipient. A unique item (one a friend may already own) goes one at a
   * time, and a send held by the day's caps has no count to choose. A friend whose day is full is skipped whatever the
   * number, so only the others' caps bound it.
   */
  const mostOf = (choice: Choice): number => {
    const { item } = choice;
    // Hevalo+ goes whole, one at a time
    if (choice.plus || !isGiftOnly(item.category) || item.alreadyOwnedBy.length > 0 || dayFull(item)) return 1;
    const to = getting(item);
    // the purse never caps a gift paid in Zêr: a send beyond it asks for more Zêr when it is sent
    const units = choice.fromBag ? bagCount(item.sku) : choice.free ? freeLeft : null;
    const dayLeft = (shelf?.dayLeft ?? []).filter((d) => to.includes(d.userId) && d.left > 0).map((d) => d.left);
    // the box's bouquets cost no Zêr, so no spending limit counts them
    return giftQuantityMax({ price: item.price, recipients: to.length, dayLeft, units, limits: choice.free ? null : shelf?.limits });
  };
  const most = picked ? mostOf(picked) : 1;
  // A reload or a change of recipients can lower the most; the count follows it down. Nothing typed is no count.
  const count = quantity === null ? null : Math.min(quantity, most);
  /** What the whole send costs: the price of each, by how many each recipient is given, by the recipients. */
  const total = picked && count !== null ? cost(picked.item) * count : 0;
  /** Why the chosen send cannot go for its price: the safeguards, on the whole send. */
  const sendLock: GiftLock | null = !picked
    ? null
    : (giftLockFor(picked.item, getting(picked.item).length, shelf?.limits) ?? (shelf?.limits?.left != null && total > shelf.limits.left ? 'spend_limit' : null));
  /** Whether the chosen send is paid in Zêr, rather than from the bag or the box's bouquets. */
  const paid = picked !== null && !picked.fromBag && !picked.free;
  /** What the send costs beyond the purse; a bag's or the box's shortfall is the server's to say when it is sent. */
  const missing = paid && shelf && count !== null ? Math.max(0, total - shelf.balance.zer) : 0;

  // A different choice, or a different number of it, is a different send.
  useEffect(() => setKey(requestId()), [picked?.item.sku, picked?.fromBag, picked?.free, chosen, count]);

  async function send(confirmToken?: string): Promise<void> {
    if (!picked || busy || count === null) return;
    const to = getting(picked.item);
    if (to.length === 0) return;
    // none of this length in the bag: it is bought in the phone app, which only a known adult is ever offered
    if (picked.plus && plusCount(picked.plus) === 0) {
      setError(null);
      setSkippedNote(null);
      setPlusApp(true);
      return;
    }
    if (missing > 0 && !confirmToken) {
      setError(null);
      setSkippedNote(null);
      setShort(true);
      return;
    }
    setBusy(true);
    setError(null);
    setSkippedNote(null);
    const base = {
      sku: picked.item.sku,
      idempotencyKey: key,
      // Hevalo+ was paid for in the store and has no price here
      ...(picked.plus ? {} : { expectedPrice: picked.item.price }),
      ...(count > 1 ? { quantity: count } : {}),
      ...(picked.fromBag ? { fromBag: true } : picked.free ? { useFreeGift: true } : {}),
      ...(confirmToken ? { confirmToken } : {}),
    };
    const res = await client.post<SendGiftResult & { message: DmMessage | GroupMessage | null }>(
      '/gifts',
      post ? { ...base, post } : { ...base, toUserIds: to, chat },
    );
    setBusy(false);
    if (!res.ok) {
      const asked = res.error.code === 'GIFT_NEEDS_CONFIRM' ? confirmDetails(res.error.details) : null;
      if (asked) {
        setConfirming(asked);
        return;
      }
      setConfirming(null);
      // What is on offer or in the purse changed meanwhile: read it again, so the next Send goes by what is there now.
      const stale = ['PRICE_CHANGED', 'BAG_EMPTY', 'NO_FREE_GIFTS', 'INSUFFICIENT_FUNDS', 'PLUS_GIFT_NOT_ALLOWED', 'PLUS_GIFT_DAY_LIMIT', 'PLUS_GIFT_FULL', 'PLUS_GIFT_FROM_BAG'];
      if (stale.includes(res.error.code ?? '')) void loadShelf();
      setError((picked.plus ? plusError(res.error, t, nameOf.get(to[0]!) ?? person) : null) ?? pickerError(res.error, t, fmt) ?? res.error);
      return;
    }
    setConfirming(null);
    const why = res.data.skipped.map((s) => t(SKIP_REASON[s.reason], { name: nameOf.get(s.userId) ?? '' })).join(' ');
    if (res.data.sent.length === 0) {
      // Nobody could be given it: say why and let them choose again.
      setSkippedNote(why || t('gift.error.unavailable'));
      return;
    }
    const partialNote =
      res.data.skipped.length > 0
        ? `${t('gift.sentTo', { names: res.data.sent.map((id) => nameOf.get(id) ?? '').filter(Boolean).join(', ') })} ${why}`
        : null;
    onSent({ ...res.data, item: picked.item, quantity: count, partialNote, ...(picked.plus ? { plus: picked.plus } : {}) });
  }

  const choose = (next: Choice | null): void => {
    setPicked(next);
    setQuantity(1);
    setError(null);
    setSkippedNote(null);
  };

  const names = chosen.map((id) => nameOf.get(id) ?? '').filter(Boolean);
  const person = people?.[0]?.name ?? '';
  const giftName = useGiftName();
  const dayNote = dayLeftNote(shelf?.dayLeft ?? [], (id) => nameOf.get(id) ?? person, t, fmt, locale);
  const title = post ? t('gift.post.title', { name: person }) : group ? t('gift.picker.titleGroup') : t('gift.picker.title', { name: person });
  const items = shelf?.items ?? [];
  // The bag's gifts that can be given here, in the order the shelf has them.
  const bag = (shelf?.bag ?? []).filter((b) => b.count > 0 && items.some((i) => i.sku === b.sku));
  // A member's bouquets of roses from their box, while there are some and the bouquet is on the shelf.
  const bouquet = freeLeft > 0 ? items.find((i) => i.freeGiftEligible) : undefined;
  // Hevalo+ for a known adult may be bought in the phone app; anyone else is shown only what is in their bag
  const plusBuyable = PLUS_ON_SALE && shelf?.nudges === true;
  const plusOffer = shelf?.plus;
  const pluses = plusShelf(plusOffer, plusBuyable, Boolean(post));
  /** Whether a Hevalo+ gift of this length may go to this send now, as the offer last read says. */
  const plusCanGo = (id: PlusGiftId): boolean => plusOffer?.hold === null && plusOffer.fits.includes(id);

  return (
    <Sheet open onClose={onClose} label={title} className="gift-picker">
      <h2 className="gift-picker-title">{title}</h2>

      {step === 'who' && <WhoStep people={people} chosen={chosen} onChange={setChosen} onNext={() => setStep('what')} />}

      {step === 'what' && confirming && picked && (
        <BigGiftConfirm
          item={picked.item}
          count={count ?? 1}
          names={getting(picked.item).map((id) => nameOf.get(id) ?? '').filter(Boolean)}
          details={confirming}
          busy={busy}
          error={error}
          onConfirm={() => void send(confirming.confirmToken)}
          onBack={() => {
            setConfirming(null);
            setError(null);
          }}
        />
      )}

      {step === 'what' && !confirming && (
        <>
          <div className="gift-picker-meta">
            {group && (
              <button type="button" className="link-button" onClick={() => setStep('who')}>
                {t('gift.picker.for', { names: names.join(', ') })}
              </button>
            )}
            {shelf && (
              <span className="gift-balance" aria-label={t('gift.picker.balance', { zer: fmt(shelf.balance.zer) })}>
                <span>
                  <CoinIcon size={15} /> {fmt(shelf.balance.zer)}
                </span>
              </span>
            )}
          </div>

          {shelfError && RULES[shelfError.code ?? ''] ? (
            <p className="muted gift-hold">{t(RULES[shelfError.code ?? '']!)}</p>
          ) : shelfError ? (
            <SendError error={shelfError} />
          ) : shelf === null ? (
            <ShelfSkeleton count={6} />
          ) : shelf.hold ? (
            // The rules do not let a gift go to this one friend yet: one calm line, rather than a shelf that would fail.
            <p className="muted gift-hold">{t(shelf.hold === 'new_friend' ? 'gift.hold.newFriend' : 'gift.hold.friendsOnly', { name: person })}</p>
          ) : items.length === 0 ? (
            <p className="muted">{t('gift.picker.empty')}</p>
          ) : (
            <div className="gift-shelves">
              {shelf.limits?.left != null && <p className="gift-limit-line">{t('gift.limit.leftLine', { zer: fmt(shelf.limits.left) })}</p>}
              {dayNote && <p className="gift-limit-line">{dayNote}</p>}
              {plusOffer && pluses.length > 0 && (
                <section className="gift-shelf-section gift-plus" aria-labelledby="gift-plus-title">
                  <h3 className="gift-shelf-title" id="gift-plus-title">
                    {t('profile.premium')}
                  </h3>
                  {plusOffer.hold && <p className="gift-limit-line gift-plus-hold">{t(PLUS_HOLD[plusOffer.hold], { name: person })}</p>}
                  <ul className="gift-shelf" aria-labelledby="gift-plus-title">
                    {pluses.map(({ gift, entry }) => {
                      const fits = plusCanGo(gift.id);
                      return (
                        <PlusTile
                          key={gift.id}
                          gift={gift}
                          entry={entry}
                          fits={fits}
                          // a length that would take their gifted time too far, while the other still fits
                          tooLong={plusOffer.hold === null && !fits}
                          selected={picked?.plus === gift.id}
                          onChoose={(on) => choose(on ? { item: plusItem(gift, entry), fromBag: true, plus: gift.id } : null)}
                        />
                      );
                    })}
                  </ul>
                </section>
              )}
              {bouquet && (
                <section className="gift-shelf-section gift-bag gift-members-box" aria-labelledby="gift-box-title">
                  <h3 className="gift-shelf-title" id="gift-box-title">
                    {t('gift.free.title')}
                  </h3>
                  <ul className="gift-shelf" aria-labelledby="gift-box-title">
                    <BagTile
                      entry={{ sku: bouquet.sku, name: bouquet.name, assetUrl: bouquet.assetUrl, count: freeLeft }}
                      countKey="gift.free.count"
                      meaning={giftMeaning(bouquet.sku, locale)}
                      selected={picked?.free === true}
                      onChoose={(on) => choose(on ? { item: bouquet, fromBag: false, free: true } : null)}
                    />
                  </ul>
                </section>
              )}
              {bag.length > 0 || pluses.every((p) => p.entry === undefined) ? (
              <section className="gift-shelf-section gift-bag" aria-labelledby="gift-bag-title">
                <h3 className="gift-shelf-title" id="gift-bag-title">
                  {t('gift.bag.title')}
                </h3>
                {bag.length === 0 ? (
                  <p className="muted gift-bag-empty">{t('gift.bag.empty')}</p>
                ) : (
                  <ul className="gift-shelf" aria-labelledby="gift-bag-title">
                    {bag.map((entry) => {
                      const item = items.find((i) => i.sku === entry.sku)!;
                      return (
                        <BagTile
                          key={entry.sku}
                          entry={entry}
                          meaning={giftMeaning(entry.sku, locale)}
                          selected={picked?.fromBag === true && picked.item.sku === entry.sku}
                          onChoose={(on) => choose(on ? { item, fromBag: true } : null)}
                        />
                      );
                    })}
                  </ul>
                )}
              </section>
              ) : null}
              {giftShelves(items).map((s) => (
                <section key={s.group} className="gift-shelf-section" aria-labelledby={`gift-group-${s.group}`}>
                  <h3 className="gift-shelf-title" id={`gift-group-${s.group}`}>
                    {t(GROUP_LABEL[s.group])}
                  </h3>
                  <ul className="gift-shelf" aria-labelledby={`gift-group-${s.group}`}>
                    {s.items.map((item) => (
                      <GiftTile
                        key={item.sku}
                        item={item}
                        meaning={giftMeaning(item.sku, locale)}
                        lock={lockOf(item)}
                        maxPrice={shelf.limits?.maxPrice ?? null}
                        everyoneHasIt={getting(item).length === 0}
                        ownedNote={
                          item.alreadyOwnedBy.length > 0 && !post
                            ? group
                              ? t('gift.picker.someHaveIt', { names: item.alreadyOwnedBy.map((id) => nameOf.get(id) ?? '').join(', ') })
                              : t('gift.picker.hasIt')
                            : null
                        }
                        selected={paid && picked?.item.sku === item.sku}
                        onChoose={(on) => choose(on ? { item, fromBag: false } : null)}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          {picked && (
            <div className="gift-confirm">
              {/* The chosen gift and who it is for, as it will go. */}
              <p className="gift-confirm-what">
                <GiftItemArt assetUrl={picked.item.assetUrl} category={picked.item.category} size={40} className="gift-confirm-art" loop plus={picked.plus} />
                <GiftFor name={picked.item.name} names={getting(picked.item).map((id) => nameOf.get(id) ?? '').join(', ')} />
              </p>
              {/* how long, and when it starts: said for anyone, so nothing here tells whether the friend is a member */}
              {picked.plus ? (
                <p className="gift-confirm-plus">{t(picked.plus === 'year' ? 'gift.plus.footYear' : 'gift.plus.footMonth')}</p>
              ) : (
              <div className="gift-confirm-row">
                {most > 1 && (
                  <QuantityField
                    key={`${picked.item.sku}:${picked.fromBag}:${picked.free === true}`}
                    value={count}
                    most={most}
                    disabled={busy}
                    onChange={setQuantity}
                    onSettled={() => {
                      justSettled.current = true;
                    }}
                  />
                )}
                {/* What the send costs, and what there is to pay with after it, so nobody has to scroll back up to the purse. */}
                <p className="gift-confirm-sum">
                  {picked.fromBag ? (
                    <span className="gift-confirm-cost">{t('gift.bag.free')}</span>
                  ) : picked.free ? (
                    <span className="gift-confirm-cost">{t('gift.free.cost')}</span>
                  ) : count === null ? null : (
                    <>
                      <span className="gift-confirm-cost">
                        <CoinIcon size={14} /> {t('gift.confirm.zer', { zer: fmt(total) })} <ZerValue zer={total} />
                      </span>
                      {shelf && (
                        <span className="gift-confirm-left">
                          {total <= shelf.balance.zer
                            ? t('gift.picker.after', { zer: fmt(shelf.balance.zer - total) })
                            : t('gift.picker.balance', { zer: fmt(shelf.balance.zer) })}
                        </span>
                      )}
                    </>
                  )}
                </p>
              </div>
              )}
              {paid && sendLock === 'spend_limit' && <p className="gift-confirm-short">{t('gift.lock.spendLimit')}</p>}
              {dayFull(picked.item) && dayNote && <p className="gift-confirm-short">{dayNote}</p>}
              <Button
                block
                size="lg"
                busy={busy}
                aria-label={busy ? t('gift.sending') : undefined}
                onClick={() => {
                  if (!justSettled.current) void send();
                }}
                disabled={count === null || dayFull(picked.item) || (paid && sendLock !== null) || (picked.plus !== undefined && !plusCanGo(picked.plus))}
              >
                {picked.plus
                    ? t('gift.sendItem', { item: t(PLUS_LENGTH[picked.plus]) })
                    : count === null
                      ? t('gift.send')
                      : t('gift.sendItem', { item: giftName(picked.item.name, count) })}
              </Button>
              {/* The result sits by the send button, not under a shelf that may be scrolled away. */}
              <SendError error={error ?? skippedNote} className="gift-confirm-note" />
            </div>
          )}
        </>
      )}

      {/* Over this sheet, which keeps the gift as chosen. */}
      <ZerShortSheet
        open={short}
        need={missing}
        buyable={ZER_ON_SALE && shelf?.nudges === true}
        onClose={() => setShort(false)}
        onEarn={() => {
          setShort(false);
          onClose();
          navigate('/app/learn');
        }}
      />
      {plusBuyable && <PlusAppSheet open={plusApp} onClose={() => setPlusApp(false)} />}
    </Sheet>
  );
}

/** When more gifts may go: the time alone today, with the weekday when it is another day. */
function whenMore(iso: string, locale: string): string {
  const at = new Date(iso);
  const today = at.toDateString() === new Date().toDateString();
  return at.toLocaleString(locale, today ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'long', hour: '2-digit', minute: '2-digit' });
}

/** The day's caps in one line before anything is sent (shared `giftDayLine`), or null when nothing needs saying. */
function dayLeftNote(
  days: readonly GiftDayLeft[],
  nameOf: (userId: string) => string,
  t: ReturnType<typeof useT>,
  fmt: (n: number) => string,
  locale: string,
): string | null {
  const line = giftDayLine(days);
  if (!line) return null;
  if (line.kind === 'few') return t('gift.day.few', { name: nameOf(line.userId), count: fmt(line.left) });
  if (line.kind === 'someFull') return t('gift.day.someFull', { names: line.userIds.map(nameOf).filter(Boolean).join(', ') });
  if (!line.moreAt) return t('gift.day.noneNoTime', { name: nameOf(line.userId) });
  return t('gift.day.none', { name: nameOf(line.userId), time: whenMore(line.moreAt, locale) });
}

/**
 * One kind of gift in the bag, or the box's bouquets: free to give, with how many are left; Send says when there are too
 * few for everyone.
 */
function BagTile({
  entry,
  countKey = 'gift.bag.count',
  meaning,
  selected,
  onChoose,
}: {
  entry: BagEntry;
  countKey?: 'gift.bag.count' | 'gift.free.count';
  meaning: string | null;
  selected: boolean;
  onChoose: (on: boolean) => void;
}): React.JSX.Element {
  const t = useT();
  const { short, whole } = useCountForms();
  return (
    <li>
      <button
        type="button"
        className={`gift-tile gift-tile-bag${selected ? ' is-picked' : ''}`}
        aria-pressed={selected}
        onClick={() => onChoose(!selected)}
      >
        <GiftItemArt assetUrl={entry.assetUrl} category="gift" size={64} />
        <span className="gift-tile-name" lang="ku">
          {entry.name}
        </span>
        {meaning && <span className="gift-tile-desc">{meaning}</span>}
        <span className="gift-tile-price">
          <CountWords shown={t(countKey, { count: short(entry.count) })} said={t(countKey, { count: whole(entry.count) })} />
        </span>
        {selected && (
          <span className="gift-tile-check" aria-hidden>
            <CheckIcon size={14} />
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * A Hevalo+ gift, in the gold of its own row: its Kurmancî name and how long it lasts, and how many are in the bag; for a
 * known adult with none, that it comes from the Hevalo app, never a price. A length that may not go here now rests,
 * with the reason where it is this length alone that does not fit.
 */
function PlusTile({
  gift,
  entry,
  fits,
  tooLong,
  selected,
  onChoose,
}: {
  gift: PlusGift;
  entry: BagEntry | undefined;
  fits: boolean;
  tooLong: boolean;
  selected: boolean;
  onChoose: (on: boolean) => void;
}): React.JSX.Element {
  const t = useT();
  const { short, whole } = useCountForms();
  const art = entry?.assetUrl ?? plusGiftArtUrl(gift.id);
  return (
    <li>
      <button
        type="button"
        className={`gift-tile gift-tile-plus${selected ? ' is-picked' : ''}${fits ? '' : ' is-locked'}`}
        aria-pressed={selected}
        disabled={!fits}
        onClick={() => onChoose(!selected)}
      >
        <GiftItemArt assetUrl={art} category={PLUS_GIFT_CATEGORY} size={72} loop={selected} plus={gift.id} />
        <span className="gift-tile-name" lang="ku">
          {entry?.name ?? gift.name}
        </span>
        <span className="gift-tile-desc">{t(PLUS_LENGTH[gift.id])}</span>
        <span className="gift-tile-price">
          {entry ? (
            <CountWords shown={t('gift.bag.count', { count: short(entry.count) })} said={t('gift.bag.count', { count: whole(entry.count) })} />
          ) : (
            t('gift.plus.inApp')
          )}
        </span>
        {tooLong && <span className="gift-tile-owned gift-tile-lock">{t('gift.plus.tooLong')}</span>}
        {selected && (
          <span className="gift-tile-check" aria-hidden>
            <CheckIcon size={14} />
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * A gift on a shelf: its Kurmancî name and meaning, its price and worth, and a lock with the reason where the safeguards
 * rule it out. One beyond the purse looks like the rest; Send says what to do about it.
 */
function GiftTile({
  item,
  meaning,
  lock,
  maxPrice,
  everyoneHasIt,
  ownedNote,
  selected,
  onChoose,
}: {
  item: GiftCatalogItem;
  meaning: string | null;
  lock: GiftLock | null;
  maxPrice: number | null;
  everyoneHasIt: boolean;
  ownedNote: string | null;
  selected: boolean;
  onChoose: (on: boolean) => void;
}): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const fmt = (n: number): string => n.toLocaleString(locale);
  const why = lock === 'over_limit' ? t('gift.lock.overLimit', { zer: fmt(maxPrice ?? 0) }) : lock === 'spend_limit' ? t('gift.lock.spendLimit') : null;
  const blocked = everyoneHasIt || lock !== null;
  return (
    <li>
      <button
        type="button"
        className={`gift-tile gift-tile-${item.tier}${selected ? ' is-picked' : ''}${lock ? ' is-locked' : ''}`}
        aria-pressed={selected}
        disabled={blocked}
        onClick={() => onChoose(!selected)}
      >
        <GiftItemArt assetUrl={item.assetUrl} category={item.category} size={72} loop={selected} />
        <span className="gift-tile-name" lang="ku">
          {item.name}
        </span>
        {meaning && <span className="gift-tile-desc">{meaning}</span>}
        <span className="gift-tile-price">
          {lock ? <LockIcon size={13} /> : <CoinIcon size={13} />} {fmt(item.price)}
          <span className="sr-only">Zêr</span> <ZerValue zer={item.price} />
        </span>
        {item.tier !== 'common' && <span className={`gift-tier gift-tier-${item.tier}`}>{t(TIER_LABEL[item.tier])}</span>}
        {why && <span className="gift-tile-owned gift-tile-lock">{why}</span>}
        {ownedNote && <span className="gift-tile-owned">{ownedNote}</span>}
        {selected && (
          <span className="gift-tile-check" aria-hidden>
            <CheckIcon size={14} />
          </span>
        )}
      </button>
    </li>
  );
}

/** "Çay for rojda": the chosen gift and who it goes to, the Kurmancî name marked as Kurmancî within the reader's words. */
function GiftFor({ name, names }: { name: string; names: string }): React.JSX.Element {
  const t = useT();
  // A stand-in finds where the name sits, wherever each language puts it and whatever the names round it hold.
  const [before, after] = t('gift.picker.confirm', { item: '\u0000', names }).split('\u0000');
  return (
    <span className="gift-confirm-for">
      {before}
      <b lang="ku">{name}</b>
      {after}
    </span>
  );
}

/**
 * How many of the chosen gift each recipient is given: minus, a number field and plus in one pill, from one to `most`.
 * The field takes digits alone, selects what it holds on focus so a new number replaces it, and turns anything over the
 * most into the most, saying so; empty or nought is no number yet, which holds the send, and becomes one when the field
 * is left. Each end stays focusable at a limit, so a keyboard is not thrown out of the pill, and a step is said.
 */
function QuantityField({
  value,
  most,
  disabled,
  onChange,
  onSettled,
}: {
  /** null while what is typed is empty or nought */
  value: number | null;
  most: number;
  disabled: boolean;
  onChange: (next: number | null) => void;
  /** an empty or nought field was left and became one */
  onSettled: () => void;
}): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const hint = useId();
  const fmt = (n: number): string => n.toLocaleString(locale, { useGrouping: false });
  // What the field holds while it is typed in, shown only while it still says the count.
  const [draft, setDraft] = useState<string | null>(null);
  const [capped, setCapped] = useState(false);
  const [said, setSaid] = useState('');
  // A click into the field would put the caret down over the selection made on focus.
  const keepSelection = useRef(false);
  const fewer = disabled || value === null || value <= 1;
  const more = disabled || (value !== null && value >= most);
  const step = (next: number): void => {
    setDraft(null);
    setCapped(false);
    setSaid(fmt(next));
    onChange(next);
  };
  const type = (text: string): void => {
    const typed = typedGiftQuantity(text, most);
    setDraft(typed.capped ? null : typed.digits);
    setCapped(typed.capped);
    onChange(typed.value);
  };
  return (
    <div className="gift-qty-field">
      <div className="gift-qty" role="group" aria-label={t('gift.quantity.label')}>
        <button
          type="button"
          className="gift-qty-step"
          aria-label={t('gift.quantity.fewer')}
          aria-disabled={fewer}
          onClick={() => !fewer && step(value - 1)}
        >
          <MinusIcon size={18} />
        </button>
        <input
          className="gift-qty-count"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          enterKeyHint="done"
          aria-label={t('gift.quantity.label')}
          aria-describedby={capped ? hint : undefined}
          aria-invalid={value === null}
          readOnly={disabled}
          value={draft !== null && typedGiftQuantity(draft, most).value === value ? draft : value === null ? '' : fmt(value)}
          onFocus={(e) => {
            keepSelection.current = true;
            e.currentTarget.select();
          }}
          onMouseUp={(e) => {
            if (keepSelection.current) e.preventDefault();
            keepSelection.current = false;
          }}
          onChange={(e) => type(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' && !more) step((value ?? 0) + 1);
            else if (e.key === 'ArrowDown' && !fewer) step(value - 1);
            else if (e.key === 'Enter') e.currentTarget.blur();
            else return;
            e.preventDefault();
          }}
          onBlur={() => {
            setDraft(null);
            if (value !== null) return;
            onChange(1);
            onSettled();
          }}
        />
        <button
          type="button"
          className="gift-qty-step"
          aria-label={t('gift.quantity.more')}
          aria-disabled={more}
          onClick={() => !more && step((value ?? 0) + 1)}
        >
          <PlusIcon size={18} />
        </button>
        <span className="sr-only" aria-live="polite">
          {said}
        </span>
      </div>
      {capped && (
        <p className="gift-qty-hint" id={hint} role="status">
          {t('gift.quantity.most', { count: fmt(most) })}
        </p>
      )}
    </div>
  );
}

/**
 * The second look at a big gift, asked for by the server: the gift, who it is for, and what it costs in Zêr and in
 * money, said large, with a send that is held rather than pressed and a plain "Go back" that changes nothing.
 */
function BigGiftConfirm({
  item,
  count,
  names,
  details,
  busy,
  error,
  onConfirm,
  onBack,
}: {
  item: GiftCatalogItem;
  /** how many of it each recipient is given */
  count: number;
  names: string[];
  details: GiftConfirmDetails;
  busy: boolean;
  error: ApiError | string | null;
  onConfirm: () => void;
  onBack: () => void;
}): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="gift-big-confirm" aria-labelledby="gift-big-confirm-title">
      <GiftItemArt assetUrl={item.assetUrl} category={item.category} size={120} className="gift-big-confirm-art" loop />
      <h3 className="gift-big-confirm-title" id="gift-big-confirm-title" ref={heading} tabIndex={-1}>
        {t('gift.confirm.title')}
      </h3>
      <p className="gift-big-confirm-what">
        <GiftName name={item.name} count={count} /> · {t('gift.confirm.for', { names: names.join(', ') })}
      </p>
      <p className="gift-big-confirm-amount">
        <span className="gift-big-confirm-money">
          <ZerValue zer={details.total} />
        </span>
        <span className="gift-big-confirm-zer">
          <CoinIcon size={14} /> {t('gift.confirm.zer', { zer: details.total.toLocaleString(locale) })}
        </span>
      </p>
      <p className="muted gift-big-confirm-note">{t('gift.confirm.note')}</p>
      <div className="gift-big-confirm-actions">
        <Button variant="secondary" onClick={onBack} disabled={busy}>
          {t('gift.confirm.back')}
        </Button>
        {/* Held, not pressed: a gift this big cannot go by a slip. */}
        <HoldButton busy={busy} onConfirm={onConfirm}>
          <GiftIcon size={16} /> {t('press.holdToSend')}
        </HoldButton>
      </div>
      <SendError error={error} className="gift-confirm-note" />
    </section>
  );
}

/** Choosing recipients in a group: the sender's friends among its members, up to seven at once. */
function WhoStep({
  people,
  chosen,
  onChange,
  onNext,
}: {
  people: GiftPerson[] | null;
  chosen: string[];
  onChange: (ids: string[]) => void;
  onNext: () => void;
}): React.JSX.Element {
  const t = useT();
  if (people === null) return <ShelfSkeleton count={3} />;
  if (people.length === 0) return <p className="muted">{t('gift.picker.noFriendsHere')}</p>;

  const all = people.slice(0, MAX_GIFT_RECIPIENTS).map((p) => p.userId);
  const allChosen = all.every((id) => chosen.includes(id)) && chosen.length === all.length;
  const toggle = (id: string): void => {
    if (chosen.includes(id)) onChange(chosen.filter((x) => x !== id));
    else if (chosen.length < MAX_GIFT_RECIPIENTS) onChange([...chosen, id]);
  };

  return (
    <>
      <p className="gift-picker-intro">{t('gift.picker.who', { max: MAX_GIFT_RECIPIENTS })}</p>
      <label className="gift-person gift-person-all">
        <input type="checkbox" checked={allChosen} onChange={() => onChange(allChosen ? [] : all)} />
        <span>{t('gift.picker.selectAll')}</span>
      </label>
      <ul className="gift-people">
        {people.map((p) => (
          <li key={p.userId}>
            <label className="gift-person">
              <input
                type="checkbox"
                checked={chosen.includes(p.userId)}
                disabled={!chosen.includes(p.userId) && chosen.length >= MAX_GIFT_RECIPIENTS}
                onChange={() => toggle(p.userId)}
              />
              <Avatar url={p.avatarUrl} glyphSize={16} />
              <span className="gift-person-name">{p.name}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="report-actions">
        <span />
        <Button onClick={onNext} disabled={chosen.length === 0}>
          {t('gift.picker.next')}
        </Button>
      </div>
    </>
  );
}

/** The shelf while loading: empty tiles with placeholders for picture, name, meaning and price. */
function ShelfSkeleton({ count }: { count: number }): React.JSX.Element {
  const t = useT();
  return (
    <SkeletonRegion label={t('gift.picker.loading')} className="gift-shelf">
      {Array.from({ length: count }, (_, i) => (
        <span className="gift-tile is-skeleton" key={i}>
          <Skeleton w={72} h={72} radius="var(--r-md)" />
          <span className="gift-tile-name">
            <Skeleton line w={[64, 80, 56][i % 3]} />
          </span>
          <span className="gift-tile-desc">
            <Skeleton line w={[72, 56, 64][i % 3]} />
          </span>
          <span className="gift-tile-price">
            <Skeleton line w={40} />
          </span>
        </span>
      ))}
    </SkeletonRegion>
  );
}
