import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  applyItemFilter,
  categoriesIn,
  compactCount,
  countByCategory,
  giftQuantity,
  groupByCategory,
  isWordTag,
  itemCategory,
  itemRarity,
  shopItemDescription,
  ZER_ON_SALE,
  type BundlePurchaseResult,
  type BundleView,
  type BundlesView,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { useApiGet } from '../lib/useApi';
import { describeError, requestId } from '../lib/api';
import type { ApiError, ApiResult, PublicProfile, PurchaseResult, ShopItem } from '../lib/types';
import { ErrorState } from '../components/states';
import { PickFriendSkeleton, ShopSkeleton } from '../components/skeletons';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { Avatar } from '../components/Avatar';
import { CoinIcon, EyeIcon, GemIcon, GiftIcon } from '../components/icons';
import { giftsWereOpened } from '../shop/useUnseenGifts';
import { RefreshedNotice, type InventoryWithNotice } from '../shop/RefreshedItems';
import { BuyConfirm } from '../shop/BuyConfirm';
import { YourBird, useLettersHome } from '../shop/YourBird';
import { YourGarden } from '../shop/YourGarden';
import { ZerValue } from '../shop/ZerValue';
import { GiftName } from '../gifts/GiftArt';
import {
  FilterToggle,
  ItemSearch,
  ItemSort,
  ItemToolbar,
  KindHeading,
  KindPanel,
  KindTabs,
  NoMatches,
  ResultsLine,
  useIdPrefix,
  type KindTab,
} from '../shop/ItemBrowser';
import { ItemGlyph } from '../shop/ItemGlyph';
import { ItemPicture } from '../shop/ItemPicture';
import { BundleRow, partOf } from '../shop/Bundles';
import { BundleSheet } from '../shop/BundleSheet';
import { BundleMoment } from '../shop/BundleMoment';
import { ProfilePreview, canPreview, lookOf, type PreviewLook } from '../shop/ProfilePreview';
import { RarityLabel } from '../shop/Rarity';
import { TagPill } from '../profile/TagPill';
import { PictureFrame } from '../ranks/art';
import { useAvatarSrc } from '../art/overrides';
import { DEFAULT_SHOP_VIEW, shopViewFiltered, useShopView } from '../shop/useShopView';
import { useLocale, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { SendError } from '../reports/SendError';
import { isKnownAdult, isPlusMember, plusOfferAllowed } from '../gifts/nudges';
import { PLUS_PAGE_OPEN } from '../plus/open';
import { failureText, useOptimistic } from '../lib/optimistic';
import { showNotice } from '../lib/notice';
import { PlusPackCard, PlusPackSheet, royalSet, wearsAll, type RoyalState } from '../shop/PlusPack';
import { VaultEntry } from '../vault/VaultEntry';
import { CountWords } from '../components/Count';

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

/** A catalogue tile: the item plus whether the viewer already owns it. */
interface Tile {
  sku: string;
  name: string;
  description: string | null;
  category: string;
  price: number;
  /** the price in gems, for the cheaper items gems can buy; null where only Zêr does */
  gewherPrice: number | null;
  assetUrl: string | null;
  owned: boolean;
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

interface ReceivedGift {
  id: string;
  sku: string;
  name: string;
  category: string;
  assetUrl: string | null;
  /** how many of it came in the one gift; absent from an API older than several at once, which means one */
  quantity?: number;
  /** Null when the sender's account is gone or a block stands between you, so they are not named. */
  from: { id: string; username: string; displayName?: string | null } | null;
  createdAt: string;
  seenAt: string | null;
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
 * The Shop: browse, buy and gift by kind (backgrounds, icons, tags, and "More"), with counts on the tabs and a section
 * per kind under All. Search (with or without Kurdish letters), sort and filters (affordable, free) live in the address,
 * so they survive a reload and Back. Anything priced asks first and says purchases are final, and anything worn can be
 * tried on your own profile first. The bundles lead the page (shop/Bundles.tsx); above the catalogue are your bird and
 * garden (shop/YourBird.tsx, shop/YourGarden.tsx), the garden's seeds bought with gems in the garden itself. Buying grants ownership; equipping is in Edit
 * Profile. The server owns prices, ownership and payment (POST /shop/purchase, /shop/bundles/purchase, /shop/gift).
 * The website sells no Zêr: a known adult is told it can be bought in the phone app, and nobody else is. The cheaper
 * items can be bought with gems as well, which only learning earns, so a shortfall of gems points back to lessons.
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
  const [view, setView] = useShopView();
  const ids = useIdPrefix('shop');
  // Your bird is fetched with the catalogue, so they arrive together.
  const letters = useLettersHome();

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
      setMsg({ kind: 'err', error: t('garden.shop.short', { count: Math.max(1, (tile.gewherPrice ?? 0) - (gems ?? 0)).toLocaleString(locale) }) });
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

  // The heading shows from the first frame; only the catalogue waits.
  const header = (
    <div className="page-header">
      <span className="eyebrow">{t('nav.profile')}</span>
      <h1 className="page-title">{t('nav.shop')}</h1>
      <p className="page-sub">
        {t('shop.subtitle')}{' '}
        {zer !== null && <strong>{zer.toLocaleString(locale)} Zêr</strong>}
        {gems !== null && (
          <>
            {' '}
            <strong className="shop-gems">
              <GemIcon size={15} />
              {t('shop.gems', { count: gems.toLocaleString(locale) })}
            </strong>
          </>
        )}
      </p>
      {ZER_ON_SALE && isKnownAdult(user) ? <p className="page-sub">{t('shop.zerInApp')}</p> : null}
    </div>
  );

  if (shop.loading)
    return (
      <div className="container">
        {header}
        {/*
          The bird and the garden load on their own, so they stand in their places while the catalogue arrives. Keyed as
          below, so the same two carry over when it does, with a pick or a question in progress kept.
        */}
        <YourBird key="bird" home={letters} zer={zer} onZer={learnZer} gems={gems} onGems={learnGems} />
        <YourGarden key="garden" />
        <ShopSkeleton label="shop.loading" />
      </div>
    );
  // A failure keeps the page's frame and heading, so the reader still knows where they are.
  if (shop.error)
    return (
      <div className="container">
        {header}
        <ErrorState title={t('shop.loadFailed')} message={shop.error} onRetry={shop.reload} />
      </div>
    );

  // ---- What is shown: the kinds on sale, and the items the view lets through ----
  const kinds = categoriesIn(tiles);
  const keep = (tile: Tile): boolean =>
    // An owned item stays, so nobody is told they cannot afford what they have.
    (!view.afford || tile.owned || canAfford(tile)) && (!view.free || tile.price === 0);
  // Every kind at once, searched, filtered and sorted: what the tabs count.
  const matching = applyItemFilter(tiles, { ...view, category: 'all' }, keep, locale);
  const counts = countByCategory(matching);
  // A kind the Shop has none of (an old link) shows everything instead of nothing.
  const active: KindTab = view.category !== 'all' && kinds.includes(view.category) ? view.category : 'all';
  const shown = active === 'all' ? matching : matching.filter((tile) => itemCategory(tile.category) === active);
  const filtered = shopViewFiltered(view);
  const anyFree = tiles.some((tile) => tile.price === 0);
  const clear = (): void => setView(DEFAULT_SHOP_VIEW);

  const grid = (list: Tile[]): React.JSX.Element => (
    <ShopGrid
      tiles={list}
      canAfford={canAfford}
      zer={zer}
      gems={gems}
      busy={busy}
      celebrating={celebrating}
      onBuy={askToBuy}
      onBuyGems={(tile) => askToBuy(tile, 'gewher')}
      onGift={setGifting}
      onPreview={(tile) => setPreview({ look: lookOf(tile) })}
    />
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

      {/* The one-time notice about refreshed items. */}
      <RefreshedNotice inventory={inventory.data} />

      <GiftsReceived onEquipHint={() => setMsg(null)} />
      {/* Beside what was given to you: the way to sell some of it back, for a member or an adult who could join. */}
      <VaultEntry className="vault-entry-shop" />

      {/* Bundles lead the shop: a set that belongs together, priced for you. */}
      <BundleRow
        view={bundles.data}
        lead={royal && <PlusPackCard set={royal} state={royalState} onOpen={() => setRoyalOpen(true)} />}
        onOpen={(b) => {
          setBundleError(null);
          setOpenBundle(b);
        }}
      />

      <YourBird key="bird" home={letters} zer={zer} onZer={learnZer} gems={gems} onGems={learnGems} />
      <YourGarden key="garden" />

      {tiles.length === 0 ? (
        <p className="muted">{t('shop.nothingYet')}</p>
      ) : (
        <>
          <KindTabs
            kinds={['all', ...kinds]}
            value={active}
            counts={counts}
            idPrefix={ids}
            onChange={(category) => setView({ ...view, category })}
          />
          <ItemToolbar>
            <ItemSearch
              value={view.query}
              label={t('shop.searchLabel')}
              placeholder={t('shop.searchPlaceholder')}
              onChange={(query) => setView({ ...view, query }, { replace: true })}
            />
            <ItemSort value={view.sort} onChange={(sort) => setView({ ...view, sort })} />
            <div className="item-toggles">
              <FilterToggle checked={view.afford} onChange={(afford) => setView({ ...view, afford })}>
                {t('items.withinBalance')}
              </FilterToggle>
              {(anyFree || view.free) && (
                <FilterToggle checked={view.free} onChange={(free) => setView({ ...view, free })}>
                  {t('items.free')}
                </FilterToggle>
              )}
            </div>
          </ItemToolbar>
          <ResultsLine count={shown.length} filtered={filtered && shown.length > 0} onClear={clear} />

          <KindPanel idPrefix={ids} kind={active} className="shop-catalogue">
            {shown.length === 0 ? (
              <NoMatches onClear={clear} />
            ) : active === 'all' ? (
              groupByCategory(shown).map((group) => (
                <section key={group.category} className="item-section" aria-labelledby={`${ids}-${group.category}`}>
                  <KindHeading kind={group.category} count={group.items.length} id={`${ids}-${group.category}`} />
                  {grid(group.items)}
                </section>
              ))
            ) : (
              grid(shown)
            )}
          </KindPanel>
        </>
      )}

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

/** An item's picture, or its kind's glyph without one. A frame is shown round the shopper's own face. */
function TileArt({ assetUrl, category, tag }: { assetUrl: string | null; category: string; tag?: { label: string; meaning: string | null } }): React.JSX.Element {
  const { user } = useAuth();
  const face = useAvatarSrc(user?.avatarUrl);
  if (tag) {
    return (
      <span className="shop-tag-art" aria-hidden="true">
        <TagPill tag={tag} />
      </span>
    );
  }
  if (assetUrl && itemCategory(category) === 'frame') {
    return (
      <span className="cosmetic-frame" aria-hidden="true">
        <PictureFrame src={assetUrl} size={104}>
          {face ? <img src={face} alt="" /> : <span className="art-frame-blank" />}
        </PictureFrame>
      </span>
    );
  }
  return assetUrl ? (
    <ItemPicture src={assetUrl} />
  ) : (
    <span className="item-glyph" aria-hidden="true">
      <ItemGlyph category={category} size={34} />
    </span>
  );
}

/**
 * Gifts you have been sent, above the catalogue only when there are some, so a gift notification lands somewhere that
 * shows it. Opening the page marks them seen, clearing the badge.
 */
function GiftsReceived({ onEquipHint }: { onEquipHint: () => void }): React.JSX.Element | null {
  const { client } = useAuth();
  const t = useT();
  const [gifts, setGifts] = useState<ReceivedGift[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await client.get<{ gifts: ReceivedGift[]; unseen: number }>('/me/gifts');
      if (cancelled || !res.ok) return;
      setGifts(res.data.gifts);
      // Reading the list is what opens them; otherwise the badge never clears.
      if (res.data.unseen > 0) {
        await client.post('/me/gifts/seen');
        // Tell the badge on the other screen now rather than at its next poll.
        giftsWereOpened();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client]);

  if (!gifts || gifts.length === 0) return null;

  return (
    <section className="friend-section">
      <h2 className="friend-heading">{t('shop.yourGifts')}</h2>
      <div className="shop-grid">
        {gifts.map((g) => {
          const kind = itemCategory(g.category);
          return (
            <figure className={`shop-tile shop-tile-${kind} gift-tile${g.seenAt ? '' : ' gift-new'}`} key={g.id}>
              <div className={`shop-thumb shop-thumb-${kind}`}>
                <TileArt assetUrl={g.assetUrl} category={g.category} />
              </div>
              <figcaption className="shop-caption">
                <span className="shop-name" title={g.name}>
                  <GiftName name={g.name} count={giftQuantity(g)} />
                </span>
              </figcaption>
              <span className="gift-from" onClick={onEquipHint}>
                {g.from ? t('gift.from', { name: g.from.displayName || g.from.username }) : t('gift.fromMember')}
              </span>
            </figure>
          );
        })}
      </div>
    </section>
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
        {t('shop.giftPaidByYou', { price: tile.price.toLocaleString(), currency: 'Zêr' })} <ZerValue zer={tile.price} />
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

/** Whether an item sits on a dear step of the price ladder, the only ones a tile marks. */
function notable(tile: Tile): boolean {
  const rarity = itemRarity(tile);
  return rarity === 'rare' || rarity === 'masterwork';
}

/** One kind's items (or the chosen kind), as priced tiles. */
function ShopGrid({
  tiles,
  canAfford,
  zer,
  gems,
  busy,
  celebrating,
  onBuy,
  onBuyGems,
  onGift,
  onPreview,
}: {
  tiles: Tile[];
  canAfford: (tile: Tile) => boolean;
  zer: number | null;
  /** the gems held, for the items gems can buy too */
  gems: number | null;
  busy: string | null;
  celebrating: string | null;
  onBuy: (tile: Tile) => void;
  onBuyGems: (tile: Tile) => void;
  onGift: (tile: Tile) => void;
  /** tries a worn item on your own profile */
  onPreview: (tile: Tile) => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  return (
    <div className="shop-grid">
      {tiles.map((tile) => {
        const kind = itemCategory(tile.category);
        const affordable = canAfford(tile);
        // Short on the tile's small button and price (12.3K), whole to screen readers and in the buy confirmation.
        const missing = !affordable && zer !== null ? tile.price - zer : null;
        const short = missing === null ? null : compactCount(missing, locale, 'up');
        const gemsShort = tile.gewherPrice !== null && gems !== null ? Math.max(0, tile.gewherPrice - gems) : 0;
        const art = (
          <>
            <TileArt
              assetUrl={tile.assetUrl}
              category={tile.category}
              tag={isWordTag(tile) ? { label: tile.name, meaning: tile.description } : undefined}
            />
            {celebrating === tile.sku && <span className="shop-shine" aria-hidden />}
          </>
        );
        return (
          <figure className={`shop-tile shop-tile-${kind}${celebrating === tile.sku ? ' shop-tile-won' : ''}`} key={tile.sku}>
            {/* Anything worn is tried on your own profile by tapping its picture, which leaves the tile one row of buttons. */}
            {canPreview(tile) ? (
              <button
                type="button"
                className={`shop-thumb shop-thumb-${kind} shop-thumb-try`}
                onClick={() => onPreview(tile)}
                title={t('shop.previewNamed', { name: tile.name })}
                aria-label={t('shop.previewNamed', { name: tile.name })}
              >
                {art}
                <span className="shop-try-mark" aria-hidden="true">
                  <EyeIcon size={15} />
                </span>
              </button>
            ) : (
              <div className={`shop-thumb shop-thumb-${kind}`}>{art}</div>
            )}
            {/* Only the dear steps of the price ladder are marked, on the picture's corner, so the words below stay one line each. */}
            {notable(tile) && <RarityLabel item={tile} />}
            {/* Every tile has the same lines: the Kurdish name, then what it is, then the price and the buttons. */}
            <figcaption className="shop-caption">
              <span className="shop-name" title={tile.name}>
                {tile.name}
              </span>
              <span className="shop-desc" title={tile.description ?? undefined}>
                {tile.description}
              </span>
            </figcaption>
            {tile.owned ? (
              <span className="shop-owned">{t('shop.owned')}</span>
            ) : (
              <div className="shop-foot">
                {/* The price stays on the tile when it cannot be paid, so it still says what to save for. */}
                <span className={`shop-price${affordable ? '' : ' is-short'}`}>
                  {/* What the Free filter calls it, rather than "0 Zêr", with no coin. */}
                  {tile.price === 0 ? (
                    t('items.free')
                  ) : (
                    <>
                      <CoinIcon size={14} />
                      <CountWords shown={`${compactCount(tile.price, locale)} Zêr`} said={`${tile.price.toLocaleString(locale)} Zêr`} />
                      <ZerValue zer={tile.price} />
                    </>
                  )}
                </span>
                <div className="shop-actions">
                  {/* Short of it, the button says how far there is to go instead of a Buy that cannot be pressed. */}
                  <Button
                    size="sm"
                    disabled={busy !== null || !affordable}
                    onClick={() => onBuy(tile)}
                    aria-label={missing === null ? undefined : t('shop.amountMore', { amount: missing.toLocaleString(locale) })}
                  >
                    {short !== null ? t('shop.amountMore', { amount: short }) : tile.price === 0 ? t('edit.getFree') : t('shop.buy')}
                  </Button>
                  {/* Free items cannot be gifted (the API refuses: a notification at no cost), nor can what you cannot pay for. */}
                  {tile.price > 0 && affordable && (
                    <button
                      type="button"
                      className="shop-gift-btn"
                      disabled={busy !== null}
                      onClick={() => onGift(tile)}
                      title={t('shop.giftTo', { name: tile.name })}
                      aria-label={t('shop.giftTo', { name: tile.name })}
                    >
                      <GiftIcon size={17} />
                    </button>
                  )}
                </div>
                {/* The cheaper items take gems too: their price on a button of its own, under the Zêr one. */}
                {tile.gewherPrice !== null && tile.price > 0 && (
                  <div className="shop-actions shop-gem-actions">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy !== null || gems === null || gemsShort > 0}
                      whyDisabled={gemsShort > 0 && busy === null ? t('garden.shop.short', { count: gemsShort.toLocaleString(locale) }) : null}
                      aria-label={t('shop.buyWithGems', { name: tile.name, count: tile.gewherPrice.toLocaleString(locale) })}
                      onClick={() => onBuyGems(tile)}
                    >
                      <GemIcon size={14} />
                      {compactCount(tile.gewherPrice, locale)}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </figure>
        );
      })}
    </div>
  );
}
