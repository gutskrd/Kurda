import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  applyItemFilter,
  isWordTag,
  itemCategory,
  numberText,
  pickShopSection,
  shopItemDescription,
  shopSections,
  ZER_ON_SALE,
  type BundlePurchaseResult,
  type BundleView,
  type BundlesView,
  type ItemCategory,
  type ShopSection,
  type ShopView,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { useApiGet } from '../lib/useApi';
import { describeError, requestId } from '../lib/api';
import type { ApiError, ApiResult, PublicProfile, PurchaseResult, ShopItem } from '../lib/types';
import { ErrorState } from '../components/states';
import { LinkButton } from '../components/Button';
import { PickFriendSkeleton } from '../components/skeletons';
import { Modal } from '../components/Modal';
import { Avatar } from '../components/Avatar';
import { GiftIcon } from '../components/icons';
import type { InventoryWithNotice } from '../shop/RefreshedItems';
import { BuyConfirm } from '../shop/BuyConfirm';
import { YourBird, useLettersHome } from '../shop/YourBird';
import { YourGarden } from '../shop/YourGarden';
import { ZerValue } from '../shop/ZerValue';
import { BalanceChip, TitleWithBalance } from '../shop/BalanceChips';
import { FilterToggle, ItemSearch, ItemSort, ItemToolbar, NoMatches, ResultsLine, useIdPrefix } from '../shop/ItemBrowser';
import { BundleRow, partOf } from '../shop/Bundles';
import { BundleSheet } from '../shop/BundleSheet';
import { BundleMoment } from '../shop/BundleMoment';
import { ProfilePreview, lookOf, type PreviewLook } from '../shop/ProfilePreview';
import { ShopGrid, type Tile } from '../shop/ShopGrid';
import { ShopSwitch, ShopSwitchPanel } from '../shop/ShopSwitch';
import {
  OffersSkeleton,
  SECTION_SEARCH,
  SectionBar,
  SectionBarSkeleton,
  SectionPanel,
  SectionSkeleton,
  ShopSectionHead,
  hasYoursSide,
  keepBarInPlace,
  withGifts,
} from '../shop/SectionBar';
import { YoursView } from '../shop/YoursView';
import { useShopSeen } from '../shop/useShopSeen';
import { useUnseenGifts } from '../shop/useUnseenGifts';
import { shopPlaceFiltered, useShopView } from '../shop/useShopView';
import { useLocale, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { SendError } from '../reports/SendError';
import { isKnownAdult, isPlusMember, plusOfferAllowed } from '../gifts/nudges';
import { PLUS_PAGE_OPEN } from '../plus/open';
import { failureText, useOptimistic } from '../lib/optimistic';
import { showNotice } from '../lib/notice';
import { PlusPackCard, PlusPackSheet, royalSet, wearsAll, type RoyalState } from '../shop/PlusPack';

/**
 * Why `POST /shop/gift` refused, in the chat gift picker's words; the generic copy would read the daily limit as "too
 * many requests". Account limits and funds are said by SendError.
 */
function shopGiftRefusal(error: ApiError, name: string, t: (key: MessageKey, vars?: Record<string, string>) => string): string | null {
  switch (error.code) {
    case 'ALREADY_OWNED':
      return t('gift.skipped.owned', { name });
    case 'GIFT_DAILY_LIMIT':
      return t('gift.skipped.limit', { name });
    case 'GIFT_NOT_ALLOWED':
      return t('gift.skipped.notYet', { name });
    case 'NOT_FRIENDS':
      return t('gift.error.friendsOnly');
    case 'NOT_GIFTABLE':
    case 'ITEM_UNAVAILABLE':
      return t('gift.error.unavailable');
    case 'INSUFFICIENT_FUNDS':
      return t('gift.error.funds');
    default:
      return null;
  }
}

/** What is being bought: an item, and whether with Zêr or with gems. */
interface Asking {
  tile: Tile;
  currency: 'zer' | 'gewher';
}

/** A friend as `GET /friends` sends one (`FriendSummary`); it has `userId`, not `id`. */
interface Friend {
  userId: string;
  username: string;
  avatarUrl: string | null;
}

/** What a purchase says once it is yours: where a thing of its kind is used. A word tag is worn like a frame. */
function boughtMessage(sku: string, category: string): MessageKey {
  switch (itemCategory(category)) {
    case 'tag':
      return isWordTag({ sku, category }) ? 'shop.isYours' : 'shop.isYoursTag';
    case 'background':
    case 'icon':
    case 'frame':
      return 'shop.isYours';
    default:
      return 'shop.isYoursOther';
  }
}

/**
 * The Shop, in sections under folder tabs that stay in view (shared shop-sections.ts): the offers (Hevalo+'s royal set
 * and the bundles), one per kind on sale with its own search, order and filters, the gifts, then your bird and garden.
 * Each kind's section has two sides, what is for sale and what of it is yours (shop/YoursView.tsx); the gifts' side for
 * what is yours also holds the gifts received and the vault. The section, its side and its search live in the address,
 * so they survive a reload and Back; the section last chosen is remembered on this device, and a dot marks a section
 * with something new to it (shop/useShopSeen.ts) or, on the gifts, gifts waiting to be opened. Anything
 * priced asks first and says purchases are final, and anything worn can be tried on your own profile first; equipping
 * is in Edit Profile. The server owns prices, ownership and payment (POST /shop/purchase, /shop/bundles/purchase,
 * /shop/gift). The website sells no Zêr: a known adult is told it can be bought in the phone app, and nobody else is.
 * The cheaper items can be bought with gems as well, which only learning earns, so a shortfall points back to lessons.
 */
export function Shop(): React.JSX.Element {
  const { client, user } = useAuth();
  const t = useT();
  const locale = useLocale();
  // Stock, ownership and balance are fetched fresh: a remembered shelf would offer again what was just bought.
  const shop = useApiGet<{ items: ShopItem[]; members?: ShopItem[] }>('/shop', { fresh: true });
  const inventory = useApiGet<InventoryWithNotice>('/me/inventory', { fresh: true });
  const wallet = useApiGet<{ balances: { zer: number; gewher?: number } }>('/me/wallet', { fresh: true });
  // Bundles are priced for you (less what you own of them), so they are read fresh too.
  const bundles = useApiGet<BundlesView>('/shop/bundles', { fresh: true });
  const { place, remembered, go, openSection } = useShopView();
  const ids = useIdPrefix('shop');
  // Your bird is fetched with the catalogue, so they arrive together.
  const letters = useLettersHome();
  const waiting = useUnseenGifts();
  const bar = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  /** Set by a press on the bar, so only a switch made there brings the new section up under it. */
  const switched = useRef(false);

  /** The Zêr learned since the wallet was read: a purchase or gift answers with the new balance. */
  const [known, setKnown] = useState<number | null>(null);
  /** The gems learned since the wallet was read, as a purchase with gems answers with what is left. */
  const [knownGems, setKnownGems] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Each purchase's key, kept while its answer was lost on the way, so trying the same purchase again is paid once.
  const tries = useRef(new Map<string, string>());
  const tryKey = (ask: string): string => {
    const key = tries.current.get(ask) ?? requestId();
    tries.current.set(ask, key);
    return key;
  };
  const tried = (ask: string, error: ApiError | null): void => {
    if (error && (error.kind === 'network' || error.kind === 'server')) return;
    tries.current.delete(ask);
  };
  const [msg, setMsg] = useState<{ kind: 'ok'; text: string } | { kind: 'err'; error: ApiError | string } | null>(null);
  /** The chat a gift just went to, where it waits wrapped. */
  const [giftChat, setGiftChat] = useState<Friend | null>(null);
  const [bought, setBought] = useState<Set<string>>(new Set());
  /** The tile that just succeeded, for the one-shot celebration. */
  const [celebrating, setCelebrating] = useState<string | null>(null);
  const [gifting, setGifting] = useState<Tile | null>(null);
  /** The item whose purchase is being confirmed, and with what. */
  const [asking, setAsking] = useState<Asking | null>(null);
  /** The bundle opened from its card, and why its last purchase did not go through. */
  const [openBundle, setOpenBundle] = useState<BundleView | null>(null);
  const [bundleError, setBundleError] = useState<string | null>(null);
  /** The bundle just bought, whose moment is playing. */
  const [unwrapped, setUnwrapped] = useState<BundleView | null>(null);
  /** A look being tried on, and what its preview offers beside Close. */
  const [preview, setPreview] = useState<{ look: PreviewLook; footer?: React.ReactNode } | null>(null);

  // Hevalo+'s royal set leads the bundles; a member's own profile says whether all of it is worn already.
  const royal = useMemo(() => royalSet(shop.data?.members), [shop.data]);
  const member = isPlusMember(user);
  const [royalOpen, setRoyalOpen] = useState(false);
  const ownProfile = useApiGet<PublicProfile>(royal && member && user ? `/users/${user.id}` : null, { fresh: true });
  const [royalWorn, wearRoyal] = useOptimistic<boolean>(
    royal !== null && ownProfile.data != null && wearsAll(royal, ownProfile.data),
    (want) => (want && royal ? putSet(royal) : Promise.resolve({ ok: true as const, data: null })),
    {
      onSaved: () => ownProfile.reload(),
      onFailed: (error) => {
        showNotice(failureText(error, t));
        ownProfile.reload();
      },
    },
  );
  const royalState: RoyalState = !member ? 'locked' : royalWorn ? 'wearing' : 'member';

  const zer = known ?? wallet.data?.balances?.zer ?? null;
  const gems = knownGems ?? wallet.data?.balances?.gewher ?? null;
  /** Whether this can be paid for now. */
  const canAfford = useCallback((tile: Tile): boolean => tile.price === 0 || (zer !== null && zer >= tile.price), [zer]);

  /** The Zêr left after a bird purchase, which the balance and prices then use. */
  const learnZer = useCallback((left: number) => setKnown(left), []);
  const learnGems = useCallback((left: number) => setKnownGems(left), []);

  const ownedSkus = useMemo(() => {
    const s = new Set((inventory.data?.items ?? []).map((i) => i.sku));
    for (const sku of bought) s.add(sku);
    return s;
  }, [inventory.data, bought]);

  // /shop hides owned unique items, so "owned" here is what was bought on this visit (or a repeatable item).
  const tiles: Tile[] = useMemo(
    () =>
      (shop.data?.items ?? []).map((i) => ({
        sku: i.sku,
        name: i.name,
        description: shopItemDescription(i, locale),
        category: i.category,
        price: i.price,
        gewherPrice: i.gewherPrice ?? null,
        assetUrl: i.assetUrl,
        owned: ownedSkus.has(i.sku),
      })),
    [shop.data, ownedSkus, locale],
  );

  // While the bundles are still on their way the offers count as there, so the section first shown does not jump.
  const hasOffers = royal !== null || (bundles.data?.bundles?.length ?? 0) > 0 || (bundles.loading && !bundles.data);
  // A kind with nothing on sale is still a section while something of it is yours, so its side for that is in reach.
  const owned = useMemo(() => (inventory.data?.items ?? []).filter((item) => item.quantity > 0), [inventory.data]);
  const sections = useMemo(() => withGifts(shopSections([...tiles, ...owned], hasOffers)), [tiles, owned, hasOffers]);
  const wanted = place.section ?? remembered;
  const picked = pickShopSection(wanted, sections);
  // Until the catalogue arrives only the bird and garden can be shown, which stand in their place meanwhile. What is
  // yours asked for where a section has no such side lands on the gifts, the side a link to what is yours means most.
  const active: ShopSection | null = shop.loading ? (wanted === 'birdGarden' ? 'birdGarden' : null) : place.view === 'yours' && !hasYoursSide(picked) ? 'sticker' : picked;
  const side = active !== null && hasYoursSide(active) ? place.view : 'shop';
  const shownKind = side === 'shop' && active !== null && hasYoursSide(active) ? active : null;
  const seen = useShopSeen(shop.data?.items ?? null, shownKind);
  // Gifts waiting to be opened mark the gifts' tab as something new does a kind's.
  const fresh = useMemo(() => (waiting > 0 ? new Set([...seen.freshKinds, 'sticker']) : seen.freshKinds), [seen.freshKinds, waiting]);

  // A link to what is yours that names no section opens the gifts when some are waiting, there to stay once they are opened.
  useEffect(() => {
    if (place.view === 'yours' && place.section === null && waiting > 0) go({ ...place, section: 'sticker' }, { replace: true });
  }, [place, waiting, go]);

  // A switch made on the bar keeps the bar where it is, with the new section's top just under it.
  useEffect(() => {
    if (!switched.current) return;
    switched.current = false;
    keepBarInPlace(bar.current, panel.current);
  }, [active]);

  // A bundle open while the list is read again (after a price changed) shows its fresh price.
  useEffect(() => {
    setOpenBundle((open) => (open ? (bundles.data?.bundles?.find((b) => b.id === open.id) ?? open) : open));
  }, [bundles.data]);

  /** Buys the open bundle at the price shown; the server works the price out again and refuses one that changed. */
  async function buyBundle(bundle: BundleView): Promise<void> {
    if (busy) return;
    setBusy(bundle.id);
    setBundleError(null);
    const ask = `bundle:${bundle.id}:${bundle.quote.price}`;
    const res = await client.post<BundlePurchaseResult>('/shop/bundles/purchase', {
      bundle: bundle.id,
      idempotencyKey: tryKey(ask),
      expectedPrice: bundle.quote.price,
    });
    tried(ask, res.ok ? null : res.error);
    setBusy(null);
    if (res.ok) {
      setKnown(res.data.balance);
      setBought((prev) => new Set([...prev, ...res.data.granted]));
      setOpenBundle(null);
      setUnwrapped(bundle);
      bundles.reload();
      return;
    }
    const why: Record<string, MessageKey> = {
      PRICE_CHANGED: 'bundle.priceChanged',
      BAG_FULL: 'bundle.bagFull',
      BUNDLE_UNAVAILABLE: 'bundle.unavailable',
      ALREADY_OWNED: 'bundle.complete',
    };
    const key = why[res.error.code ?? ''];
    setBundleError(key ? t(key) : describeError(res.error, t, locale));
    if (res.error.code === 'PRICE_CHANGED' || res.error.code === 'ALREADY_OWNED') bundles.reload();
  }

  /** Puts a whole set on at once through the usual equip calls; the first refusal, if any part did not go on. */
  async function putSet(set: Pick<BundleView, 'parts'>): Promise<ApiResult<unknown>> {
    const kinds = ['background', 'icon', 'frame', 'tag'] as const;
    const results = await Promise.all(
      kinds.map((kind) => {
        const part = partOf(set, kind);
        return part ? client.put(`/me/cosmetics/${kind}`, { sku: part.sku }) : Promise.resolve({ ok: true as const, data: null });
      }),
    );
    return results.find((r) => !r.ok) ?? { ok: true, data: null };
  }

  /** Puts a bought bundle's whole set on at once; true when every part went on. */
  async function wearSet(bundle: BundleView): Promise<boolean> {
    return (await putSet(bundle)).ok;
  }

  /** Plays the celebration once, then clears it so it can play again. */
  const celebrate = useCallback((sku: string) => {
    setCelebrating(sku);
    setTimeout(() => setCelebrating((c) => (c === sku ? null : c)), 1100);
  }, []);

  /** Buys at the price shown, in Zêr or in gems; the answer's balance is what is left of the one paid with. */
  async function buy(tile: Tile, currency: 'zer' | 'gewher' = 'zer'): Promise<void> {
    if (busy || tile.owned) return;
    const withGems = currency === 'gewher' && tile.gewherPrice !== null;
    setBusy(tile.sku);
    setMsg(null);
    const ask = withGems ? `${tile.sku}:gewher:${tile.gewherPrice}` : `${tile.sku}:zer:${tile.price}`;
    const idempotencyKey = tryKey(ask);
    const res = await client.post<PurchaseResult>(
      '/shop/purchase',
      withGems
        ? { sku: tile.sku, idempotencyKey, expectedPrice: tile.gewherPrice, currency: 'gewher' }
        : { sku: tile.sku, idempotencyKey, expectedPrice: tile.price },
    );
    tried(ask, res.ok ? null : res.error);
    setBusy(null);
    if (res.ok) {
      if (withGems) setKnownGems(res.data.balance);
      else setKnown(res.data.balance);
      setBought((prev) => new Set(prev).add(tile.sku));
      celebrate(tile.sku);
      setMsg({ kind: 'ok', text: t(boughtMessage(tile.sku, tile.category), { name: tile.name }) });
    } else if (withGems && res.error.code === 'INSUFFICIENT_FUNDS') {
      // Gems are never sold, so a shortfall says how many more and that lessons earn them.
      setMsg({ kind: 'err', error: t('garden.shop.short', { count: numberText(Math.max(1, (tile.gewherPrice ?? 0) - (gems ?? 0)), locale) }) });
      wallet.reload();
    } else if (withGems && res.error.code === 'NOT_FOR_GEWHER') {
      setMsg({ kind: 'err', error: t('shop.notForGems', { name: tile.name }) });
      shop.reload();
    } else {
      setMsg({ kind: 'err', error: res.error });
    }
  }

  /** Something priced asks first; something free is simply taken. */
  function askToBuy(tile: Tile, currency: 'zer' | 'gewher' = 'zer'): void {
    if (busy || tile.owned) return;
    if (currency === 'zer' && tile.price === 0) {
      void buy(tile);
      return;
    }
    setMsg(null);
    setAsking({ tile, currency });
  }

  async function confirmBuy(): Promise<void> {
    if (!asking) return;
    await buy(asking.tile, asking.currency);
    setAsking(null);
  }

  async function gift(tile: Tile, to: Friend): Promise<void> {
    setBusy(tile.sku);
    setMsg(null);
    setGiftChat(null);
    const res = await client.post<{ balance: number }>('/shop/gift', {
      sku: tile.sku,
      toUserId: to.userId,
      idempotencyKey: requestId(),
      expectedPrice: tile.price,
    });
    setBusy(null);
    setGifting(null);
    if (res.ok) {
      setKnown(res.data.balance);
      celebrate(tile.sku);
      setMsg({ kind: 'ok', text: t('shop.onItsWay', { name: tile.name, to: to.username }) });
      // Every gift arrives wrapped in the chat between the two of you.
      setGiftChat(to);
    } else {
      setMsg({ kind: 'err', error: shopGiftRefusal(res.error, to.username, t) ?? res.error });
    }
  }

  function chooseSection(next: ShopSection): void {
    if (active === null || next === active) return;
    switched.current = true;
    // A section with a side for what is yours opens on the side the last one showed.
    openSection(active, next, hasYoursSide(next) ? side : 'shop');
  }

  function chooseView(view: ShopView): void {
    // What was bought on the Shop side is on the list of what is yours.
    if (view === 'yours') inventory.reload();
    go({ ...place, section: active, view });
  }

  // The heading shows from the first frame; only the catalogue waits. Each section says what it sells, so the page
  // itself has only its name and what you hold, and the sections start near the top.
  const header = (
    <div className="page-header shop-header">
      <span className="eyebrow">{t('nav.profile')}</span>
      <TitleWithBalance title={<h1 className="page-title">{t('nav.shop')}</h1>}>
        {zer !== null && <BalanceChip coin="zer" className="shop-zer" count={zer} words={t('shop.balance', { zer: numberText(zer, locale) })} />}
        {gems !== null && <BalanceChip coin="gems" className="shop-gems" count={gems} words={t('shop.gemBalance', { count: numberText(gems, locale) })} />}
      </TitleWithBalance>
    </div>
  );

  const keep = (tile: Tile): boolean =>
    // An owned item stays, so nobody is told they cannot afford what they have.
    (!place.afford || tile.owned || canAfford(tile)) && (!place.free || tile.price === 0);
  const filtered = shopPlaceFiltered(place);

  /**
   * One kind on sale: what it is, its own search, order and filters, how many there are, and the grid. Whatever is
   * changed here names the section in the address too, so a reload lands on the search where it was typed.
   */
  function kindSection(kind: ItemCategory): React.JSX.Element {
    const here = { ...place, section: kind };
    const clear = (): void => go({ ...here, query: '', sort: 'featured', afford: false, free: false });
    const shown = applyItemFilter(tiles, { category: kind, query: place.query, sort: place.sort }, keep, locale);
    const anyFree = tiles.some((tile) => tile.price === 0 && itemCategory(tile.category) === kind);
    if (!tiles.some((tile) => itemCategory(tile.category) === kind)) {
      // Gifts are chosen in a chat with the friend they are for, so with none on sale here the gifts' side says where.
      return kind === 'sticker' ? (
        <div className="shop-gifts-elsewhere">
          <LinkButton to="/app/messages" variant="secondary">
            {t('gift.button')}
          </LinkButton>
        </div>
      ) : (
        <p className="muted">{t('shop.nothingYet')}</p>
      );
    }
    return (
      <>
        <ItemToolbar>
          <ItemSearch
            value={place.query}
            label={t(SECTION_SEARCH[kind])}
            placeholder={t('shop.searchPlaceholder')}
            onChange={(query) => go({ ...here, query }, { replace: true })}
          />
          <ItemSort value={place.sort} onChange={(sort) => go({ ...here, sort })} />
          <div className="item-toggles">
            <FilterToggle checked={place.afford} onChange={(afford) => go({ ...here, afford })}>
              {t('items.withinBalance')}
            </FilterToggle>
            {(anyFree || place.free) && (
              <FilterToggle checked={place.free} onChange={(free) => go({ ...here, free })}>
                {t('items.free')}
              </FilterToggle>
            )}
          </div>
        </ItemToolbar>
        <ResultsLine count={shown.length} filtered={filtered && shown.length > 0} onClear={clear} />
        {shown.length === 0 ? (
          <NoMatches onClear={clear} />
        ) : (
          <ShopGrid
            tiles={shown}
            canAfford={canAfford}
            zer={zer}
            gems={gems}
            busy={busy}
            celebrating={celebrating}
            fresh={seen.freshSkus}
            onBuy={askToBuy}
            onBuyGems={(tile) => askToBuy(tile, 'gewher')}
            onGift={setGifting}
            onPreview={(tile) => setPreview({ look: lookOf(tile) })}
          />
        )}
      </>
    );
  }

  /*
   * The bird and the garden load on their own, so they stand in their place while the catalogue arrives. Keyed, so the
   * same two carry over when it does, with a pick or a question in progress kept.
   */
  const birdGarden = (
    <>
      <YourBird key="bird" home={letters} zer={zer} onZer={learnZer} gems={gems} onGems={learnGems} />
      <YourGarden key="garden" />
    </>
  );

  // Hevalo+'s royal set leads the bundles: sets that belong together, priced for you.
  const offers =
    bundles.loading && !bundles.data ? (
      <OffersSkeleton />
    ) : (
      <BundleRow
        view={bundles.data}
        lead={royal && <PlusPackCard set={royal} state={royalState} onOpen={() => setRoyalOpen(true)} />}
        onOpen={(b) => {
          setBundleError(null);
          setOpenBundle(b);
        }}
      />
    );

  const content =
    active === null ? (
      <SectionSkeleton />
    ) : (
      <>
        <ShopSectionHead section={active} />
        {hasYoursSide(active) ? (
          <>
            {/* Shop | Yours under the section's name; the gifts waiting are counted on Yours where they are opened. */}
            <ShopSwitch value={side} waiting={active === 'sticker' ? waiting : 0} onChange={chooseView} idPrefix={ids} />
            <ShopSwitchPanel idPrefix={ids} view={side}>
              {side === 'yours' ? (
                <YoursView kind={active} inventory={inventory} onBrowse={() => chooseView('shop')} />
              ) : (
                kindSection(active)
              )}
            </ShopSwitchPanel>
          </>
        ) : active === 'offers' ? (
          offers
        ) : (
          birdGarden
        )}
      </>
    );

  // A failure keeps the page's frame and heading, so the reader still knows where they are.
  const body = shop.error ? (
    <ErrorState title={t('shop.loadFailed')} message={shop.error} onRetry={shop.reload} />
  ) : (
    <>
      {active === null || shop.loading ? (
        <SectionBarSkeleton />
      ) : (
        <SectionBar sections={sections} value={active} fresh={fresh} onChange={chooseSection} idPrefix={ids} barRef={bar} />
      )}
      <SectionPanel idPrefix={ids} section={active ?? 'offers'} loading={shop.loading} panelRef={panel}>
        {content}
      </SectionPanel>
    </>
  );

  return (
    <div className="container">
      {header}

      {/* A refusal says what stopped it (SendError), such as an account limit with its end date. */}
      {msg?.kind === 'err' && <SendError error={msg.error} role="status" className="shop-msg" />}
      {msg?.kind === 'ok' && (
        <div className="msg msg-success" role="status" style={{ marginBottom: 16 }}>
          {msg.text}
          {giftChat && (
            <>
              {' '}
              <Link
                className="send-error-link"
                to={`/app/messages?to=${giftChat.userId}&name=${encodeURIComponent(giftChat.username)}`}
              >
                {t('shop.giftInChat')}
              </Link>
            </>
          )}
        </div>
      )}

      {body}

      {/* Where Zêr can be had, after everything it buys rather than above it. */}
      {ZER_ON_SALE && isKnownAdult(user) ? <p className="muted shop-foot-note">{t('shop.zerInApp')}</p> : null}

      <BuyConfirm
        item={asking && (asking.currency === 'gewher' ? { name: asking.tile.name, price: asking.tile.gewherPrice ?? 0, currency: 'gewher' } : { ...asking.tile, currency: 'zer' })}
        balance={asking?.currency === 'gewher' ? gems : null}
        busy={busy !== null}
        hold
        onConfirm={() => void confirmBuy()}
        onCancel={() => setAsking(null)}
      />

      <BundleSheet
        bundle={preview ? null : openBundle}
        nudges={bundles.data?.nudges === true}
        zer={zer}
        busy={busy !== null}
        error={bundleError}
        onBuy={(b) => void buyBundle(b)}
        onPreview={(b) => {
          const look: PreviewLook = {};
          for (const part of b.parts) Object.assign(look, lookOf(part));
          setPreview({ look });
        }}
        onClose={() => setOpenBundle(null)}
      />
      {royal && (
        <PlusPackSheet
          set={royal}
          open={royalOpen}
          state={royalState}
          offerPlus={PLUS_PAGE_OPEN && plusOfferAllowed(user)}
          onWear={() => wearRoyal(true)}
          onClose={() => setRoyalOpen(false)}
        />
      )}
      <ProfilePreview look={preview?.look ?? null} footer={preview?.footer} onClose={() => setPreview(null)} />
      {unwrapped && <BundleMoment bundle={unwrapped} onWear={() => wearSet(unwrapped)} onClose={() => setUnwrapped(null)} />}

      <Modal open={gifting !== null} onClose={() => setGifting(null)} label={t('shop.sendGift')}>
        {gifting && <GiftPicker tile={gifting} busy={busy !== null} onPick={(f) => void gift(gifting, f)} />}
      </Modal>
    </div>
  );
}

/** Chooses which friend a gift goes to; the server allows friends only. */
function GiftPicker({
  tile,
  busy,
  onPick,
}: {
  tile: Tile;
  busy: boolean;
  onPick: (friend: Friend) => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const t = useT();
  const locale = useLocale();
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    void (async () => {
      const res = await client.get<{ friends: Friend[] }>('/friends');
      setFriends(res.ok ? res.data.friends : []);
    })();
  }, [client]);

  const shown = (friends ?? []).filter((f) => f.username.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div>
      <h2 className="friend-heading" style={{ marginTop: 0 }}>
        {t('shop.sendItem', { name: tile.name })}
      </h2>
      <p className="muted">
        {t('shop.giftPaidByYou', { price: numberText(tile.price, locale), currency: 'Zêr' })} <ZerValue zer={tile.price} />
      </p>

      {friends === null ? (
        <PickFriendSkeleton />
      ) : friends.length === 0 ? (
        <p className="muted">{t('shop.noFriendsToGift')}</p>
      ) : (
        <>
          {friends.length > 6 && (
            <input
              className="input"
              placeholder={t('shop.searchFriends')}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label={t('shop.searchFriendsLabel')}
              style={{ marginBottom: 12 }}
            />
          )}
          <ul className="gift-friends">
            {shown.map((f) => (
              <li key={f.userId}>
                <button type="button" className="gift-friend" disabled={busy} onClick={() => onPick(f)}>
                  <Avatar url={f.avatarUrl} glyphSize={18} />
                  <span className="gift-friend-name">{f.username}</span>
                  <GiftIcon size={17} className="gift-friend-go" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
