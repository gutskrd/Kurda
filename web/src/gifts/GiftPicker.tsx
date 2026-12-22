import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MAX_GIFT_RECIPIENTS,
  numberText,
  PLUS_GIFTS,
  PLUS_ON_SALE,
  ZER_ON_SALE,
  giftDayFull,
  giftLockFor,
  giftQuantityMax,
  isGiftOnly,
  type GiftCatalogItem,
  type GiftChatRef,
  type GiftConfirmDetails,
  type GiftLock,
  type PlusGiftId,
  type SendGiftResult,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { requestId } from '../lib/api';
import type { ApiError, DmMessage, GroupMessage } from '../lib/types';
import { Sheet } from '../components/Sheet';
import { CoinIcon } from '../components/icons';
import { useI18n, useT } from '../i18n/I18nProvider';
import { SendError } from '../reports/SendError';
import { RULES, SKIP_REASON, confirmDetails, dayLeftNote, pickerError, plusError, plusFits, plusShelf, type Choice, type Shelf } from './picker';
import { PickerFooter } from './PickerFooter';
import { PickerShelves } from './PickerShelves';
import { BigGiftConfirm, WhoStep } from './PickerSteps';
import { ShelfSkeleton } from './PickerTiles';
import { PlusAppSheet } from './PlusAppSheet';
import { ZerShortSheet } from './ZerShortSheet';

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

  // In a DM or on a post the person is the recipient as soon as known; the list arrives just after the sheet opens.
  const only = !group ? people?.[0]?.userId : undefined;
  useEffect(() => {
    if (only) setChosen((now) => (now.length === 0 ? [only] : now));
  }, [only]);

  const nameOf = useMemo(() => new Map((people ?? []).map((p) => [p.userId, p.name])), [people]);
  const fmt = useCallback((n: number): string => numberText(n, locale), [locale]);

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
  const dayNote = dayLeftNote(shelf?.dayLeft ?? [], (id) => nameOf.get(id) ?? person, t, fmt, locale);
  const title = post ? t('gift.post.title', { name: person }) : group ? t('gift.picker.titleGroup') : t('gift.picker.title', { name: person });
  // Hevalo+ for a known adult may be bought in the phone app; anyone else is shown only what is in their bag
  const plusBuyable = PLUS_ON_SALE && shelf?.nudges === true;
  const pluses = plusShelf(shelf?.plus, plusBuyable, Boolean(post));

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
          ) : shelf.items.length === 0 ? (
            <p className="muted">{t('gift.picker.empty')}</p>
          ) : (
            <PickerShelves
              shelf={shelf}
              pluses={pluses}
              person={person}
              group={group}
              onPost={Boolean(post)}
              nameOf={nameOf}
              dayNote={dayNote}
              picked={picked}
              recipients={getting}
              onChoose={choose}
            />
          )}

          {picked && (
            <PickerFooter
              picked={picked}
              names={getting(picked.item).map((id) => nameOf.get(id) ?? '').join(', ')}
              most={most}
              count={count}
              total={total}
              balance={shelf ? shelf.balance.zer : null}
              busy={busy}
              spendLimited={paid && sendLock === 'spend_limit'}
              dayHeld={dayFull(picked.item) ? dayNote : null}
              disabled={count === null || dayFull(picked.item) || (paid && sendLock !== null) || (picked.plus !== undefined && !plusFits(shelf?.plus, picked.plus))}
              note={error ?? skippedNote}
              onQuantity={setQuantity}
              onSend={() => void send()}
            />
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
