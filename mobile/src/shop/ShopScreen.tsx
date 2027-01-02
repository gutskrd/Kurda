import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type TextStyle } from 'react-native';
import { Alert } from '../theme/Alert';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { Pop, PressableScale, heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { useCountUp } from '../theme/animate';
import {
  SHOP_VIEWS,
  ZER_PACKS,
  giftTierFor,
  isWordTag,
  itemCategory,
  pickShopSection,
  shopItemDescription,
  shopSections,
  unseenByKind,
  type BundlePurchaseResult,
  type BundleView,
  type BundlesView,
  type ItemCategory,
  type ItemSort,
  type ShopSection,
  type ShopView,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { describeError, isMaintenance } from '../api/errors';
import { sayNotSaved, useIntents } from '../api/optimistic';
import { kept, useKept } from '../api/kept';
import type { ApiError, ApiResult } from '../api/types';
import { isKnownAdult, isPlusMember } from '../gifts/nudges';
import { PLUS_PAGE_OPEN } from '../plus/open';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { usePullRefresh } from '../net/usePullRefresh';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { display } from '../theme/fonts';
import { ClayButton, GradientBackground, Segmented } from '../theme/glass';
import { HoldButton } from '../theme/HoldButton';
import { Icon } from '../theme/Icon';
import { SkeletonText } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useLargeText } from '../a11y/useFontScale';
import { useDirection } from '../reports/direction';
import { SHEET_MAX_WIDTH } from '../reports/sheet';
import { canAfford, canGift, ZER, needsConfirmation, type Balances, type ShopItem } from './format';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatNumber } from '../i18n/format';
import { GiftSheet } from './GiftSheet';
import { EmptyState } from '../theme/EmptyState';
import type { RootNavigation } from '../navigation/rootStack';
import { GiftSendAnimation, sendCaption } from '../gifts/GiftSendAnimation';
import { GiftSentNote } from '../gifts/GiftSentNote';
import { FrameArt } from './FrameArt';
import { ItemArt } from './ItemFilters';
import { YourBird, useLettersHome } from './YourBird';
import { PotionRow } from './PotionRow';
import { YourGarden } from './YourGarden';
import { MembersBox } from './MembersBox';
import { useZerValue } from './value';
import { BundleDetail, BundleRow, RarityText, partOf } from './Bundles';
import { PlusPackCard, PlusPackDetail, royalSet, wearsAll, type RoyalState, type Worn } from './PlusPack';
import { BundleMoment } from './BundleMoment';
import { ProfilePreview, canTryOn, lookOf, type PreviewLook } from './ProfilePreview';
import { TagPill } from '../profile/TagPill';
import type { TranslationKey } from '../i18n/translations';
import { useNarrowPage } from '../theme/pageWidth';
import { SheetSlot } from '../theme/SheetSlot';
import { ZerPacks } from '../checkout/ZerPacks';
import { PlusRow } from '../checkout/PlusRow';
import { NotEnoughZer } from '../checkout/NotEnoughZer';
import { useCanBuy, useCheckout } from '../checkout/CheckoutProvider';
import { KindSection, SectionSkeleton } from './KindSection';
import { SECTION_ABOUT, SECTION_GLYPH, SECTION_LABEL, SectionBar, SectionBarSkeleton, SectionHead } from './SectionBar';
import { gemPriceOf, priceWords } from './ShopCard';
import { useShopMemory } from './shopMemory';
import { useOwned } from './useOwned';
import { useUnseenGifts } from './useUnseenGifts';
import { YoursSection } from './YoursSection';

/** What a purchase is paid in: Zêr, or gems for an everyday item also sold for them. */
type Pay = 'zer' | 'gewher';

/** Best-effort unique idempotency key for a purchase attempt. */
function attemptKey(sku: string): string {
  return `buy-${sku}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

/** Whether a purchase's answer was lost on the way, so trying the same purchase again must not pay twice. */
const unanswered = (error: ApiError): boolean => error.kind === 'network' || error.kind === 'server';

/** The screen's side margin, which the edge-to-edge rows inset their first tile by, in line with the way back above. */
const GUTTER = layout.gutter;
const NO_ITEMS: ShopItem[] = [];

/**
 * The Shop's sections, with the Gifts tab among them whenever anything is on sale: the gifts sent to you and the vault
 * are on its Yours side, whether or not any gift is.
 */
function withGifts(sections: ShopSection[]): ShopSection[] {
  if (sections.includes('sticker')) return sections;
  const at = sections.findIndex((s) => s === 'other' || s === 'birdGarden');
  return [...sections.slice(0, at), 'sticker', ...sections.slice(at)];
}

/**
 * The shop in sections, as folder tabs under the purse (SectionBar): the offers (the bundles with Hevalo+'s royal set
 * first, the members' box, Hevalo+ and the Zêr packs), one tab per kind of item (KindSection, its own search and
 * cards), then your pen pal bird, your garden and potions for lessons. Under the tabs the section's name and what it holds, then, on a
 * kind's tab, a switch between the Shop and what is yours of that kind (YoursSection); the Gifts tab's Yours side also
 * holds the gifts sent to you and the vault. The section last chosen on this phone opens first, and a tab holding items
 * new since this phone last looked wears a dot (shopMemory.ts), as the Gifts tab does while gifts wait to be opened.
 * Anything worn, and any bundle, can be tried on your own profile from its card or its sheet.
 *
 * Every purchase is final and the item's sheet says so beside Buy; dear items ask once more. Every price has its money
 * value beside it (`ZerValue`). A known adult whose checkout is open finds Hevalo+ and the Zêr packs among the offers;
 * `getZer` opens on the offers with the packs' sheet up.
 */
export function ShopScreen({ onExit, onEarnMore, getZer = false }: { onExit: () => void; onEarnMore: () => void; getZer?: boolean }) {
  const { client, user } = useAuth();
  const { colors } = useTheme();
  const dir = useDirection();
  const { t, locale } = useI18n();
  // A folded phone's cover screen leaves the title little room beside the purse.
  const small = useNarrowPage();
  const narrow = useLargeText() || small;
  const [items, setItems] = useKept<ShopItem[]>('shop', NO_ITEMS);
  const [balances, setBalances] = useState<Balances>({ zer: 0 });
  // Whether the purse has been read: until it has, the bird goes by the Zêr its own read reports.
  const [purseRead, setPurseRead] = useState(false);
  const letters = useLettersHome();
  const [loading, setLoading] = useState(() => kept('shop') === undefined);
  const [error, setError] = useState<ApiError | null>(null);
  const [selected, setSelected] = useState<ShopItem | null>(null);
  const [busy, setBusy] = useState(false);
  // The item just bought, while its sheet is still up saying so, and what it was paid in.
  const [bought, setBought] = useState<string | null>(null);
  const [paid, setPaid] = useState<Pay>('zer');
  const buying = useRef(false);
  // Each purchase's key, kept while its answer was lost on the way, so trying the same purchase again is paid once.
  const tries = useRef(new Map<string, string>());
  const tryKey = useCallback((ask: string, sku: string): string => {
    const key = tries.current.get(ask) ?? attemptKey(sku);
    tries.current.set(ask, key);
    return key;
  }, []);
  const tried = useCallback((ask: string, error: ApiError | null): void => {
    if (error && unanswered(error)) return;
    tries.current.delete(ask);
  }, []);
  const [gifting, setGifting] = useState<ShopItem | null>(null);
  // A gift from the shop goes into your chat with that friend: fly it there, then say where it is.
  const [sentGift, setSentGift] = useState<{ item: ShopItem; to: { userId: string; username: string; name: string }; flying: boolean } | null>(null);
  // Bundles, priced for you; the one open in its sheet, why its purchase did not go through, and the one just bought.
  const [bundles, setBundles] = useKept<BundlesView | null>('shop:bundles', null);
  const [openBundle, setOpenBundle] = useState<BundleView | null>(null);
  const [bundleError, setBundleError] = useState<string | null>(null);
  const [unwrapped, setUnwrapped] = useState<BundleView | null>(null);
  // A look being tried on, in the sheet it was opened from.
  const [trying, setTrying] = useState<PreviewLook | null>(null);

  // The Shop or what is yours on a kind's tab, the section chosen here, if any, and each kind's own search.
  const [view, setView] = useState<ShopView>('shop');
  const [chosen, setChosen] = useState<ShopSection | null>(getZer ? 'offers' : null);
  const [queries, setQueries] = useState<Partial<Record<ItemCategory, string>>>({});
  const [sort, setSort] = useState<ItemSort>('featured');
  const [affordableOnly, setAffordableOnly] = useState(false);
  const memory = useShopMemory();
  const unseenGifts = useUnseenGifts();
  // Read again with every load, so a pull on the Yours side reads the items again too.
  const [round, setRound] = useState(0);

  const scroller = useRef<ScrollView>(null);
  const [moved, setMoved] = useState(false);
  const navigation = useNavigation<RootNavigation>();
  // The Zêr packs in a sheet of their own, from "Get Zêr" here or elsewhere; a pack that lands sets the purse.
  const [packsOpen, setPacksOpen] = useState(getZer);
  const { state: checkout } = useCheckout();
  const canBuyZer = useCanBuy('zer') && ZER_PACKS.some((pack) => checkout.products[pack.productId]);
  const canBuyPlus = useCanBuy('plus');
  useEffect(() => {
    const zer = checkout.balance;
    if (zer !== null) setBalances((b) => ({ ...b, zer }));
  }, [checkout.balance]);
  // Hevalo+'s royal set, never sold: first in the bundles, worn by a member from its own sheet (PlusPack.tsx).
  const [members, setMembers] = useKept<ShopItem[]>('shop:members', NO_ITEMS);
  const royal = useMemo(() => royalSet(members), [members]);
  const royalSkus = useMemo(() => new Set(members.map((i) => i.sku)), [members]);
  const member = isPlusMember(user);
  const [royalOpen, setRoyalOpen] = useState(false);
  const [royalWorn, setRoyalWorn] = useState(false);
  // The way to Hevalo+ only for a known adult who is not a member, while their checkout is open.
  const offerPlus = canBuyPlus && PLUS_PAGE_OPEN && isKnownAdult(user) && !member;

  const { reload: reloadLetters } = letters;
  const load = useCallback(() => {
    setRound((n) => n + 1);
    return Promise.all([
      client.get<{ items: ShopItem[]; members?: ShopItem[] }>('/shop'),
      client.get<{ balances: Balances }>('/me/wallet'),
      reloadLetters(),
      client.get<BundlesView>('/shop/bundles'),
    ]).then(([cat, wallet, , bundled]) => {
      if (bundled.ok) {
        const fresh = bundled.data.bundles ?? [];
        setBundles({ bundles: fresh, nudges: bundled.data.nudges === true });
        // An open bundle shows its fresh price, after one changed.
        setOpenBundle((open) => (open ? (fresh.find((b) => b.id === open.id) ?? open) : open));
      } else {
        // A server without bundles has none to show; bundles already shown stay through a failed read.
        setBundles((had) => had ?? { bundles: [], nudges: false });
      }
      // Each description in the reader's language, so what is searched is what is read.
      if (cat.ok) {
        setItems(cat.data.items.map((item) => ({ ...item, description: shopItemDescription(item, locale) })));
        setMembers(cat.data.members ?? []);
      }
      if (wallet.ok) {
        setBalances(wallet.data.balances);
        setPurseRead(true);
      }
      setError(cat.ok ? null : cat.error); // The catalogue is the screen's core data.
      setLoading(false);
    });
  }, [client, locale, reloadLetters, setBundles, setItems, setMembers]);
  /** The Zêr a new bird left, which the purse at the top and every price then go by. */
  const learnZer = useCallback((zer: number) => setBalances((b) => ({ ...b, zer })), []);
  /** The gems a new bird or a potion bought with them left. */
  const learnGems = useCallback((gewher: number) => setBalances((b) => ({ ...b, gewher })), []);
  const purse = purseRead ? balances.zer : null;

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  // Pulled down, the catalogue and the purse are read again.
  const pull = usePullRefresh(load);

  /** Buys an item for Zêr, or for gems where it is sold for them, at the price the sheet showed. */
  const buy = useCallback(
    async (item: ShopItem, currency: Pay = 'zer') => {
      // A second tap before the sheet shows it waiting would be a second purchase under a key of its own.
      if (buying.current) return;
      buying.current = true;
      const gems = currency === 'gewher';
      setBusy(true);
      const ask = gems ? `${item.sku}:gewher:${item.gewherPrice}` : `${item.sku}:zer:${item.price}`;
      const res = await client.post<{ purchased: boolean; balance: number }>('/shop/purchase', {
        sku: item.sku,
        idempotencyKey: tryKey(ask, item.sku),
        expectedPrice: gems ? item.gewherPrice : item.price,
        ...(gems ? { currency } : {}),
      });
      tried(ask, res.ok ? null : res.error);
      buying.current = false;
      setBusy(false);
      if (res.ok) {
        // It is yours: felt and heard as it lands, as a failed purchase is felt.
        haptic('tap');
        playSound('bought');
        // Said in the sheet it was bought from, where its picture pops and the purse counts down; a system alert would
        // be a second thing to dismiss.
        setBought(item.sku);
        setPaid(currency);
        const left = res.data.balance;
        if (typeof left === 'number') setBalances((b) => (gems ? { ...b, gewher: left } : { ...b, zer: left }));
        void load();
      } else if (gems && res.error.code === 'INSUFFICIENT_FUNDS') {
        // The gems moved since the sheet was opened; it says how many more learning brings, and reads the purse again.
        void load();
        Alert.alert(t('shop.purchaseFailed'), t('gems.short', { count: formatNumber(Math.max(1, (item.gewherPrice ?? 0) - (balances.gewher ?? 0)), locale) }));
      } else if (res.error.code === 'PRICE_CHANGED') {
        setSelected(null);
        void load(); // Pull fresh prices.
        Alert.alert(t('shop.priceChanged'), t('shop.priceChangedBody'));
      } else if (!isMaintenance(res.error)) {
        // The purchase did not happen and nothing else will make it: felt as an error. Hevalo being offline is shown by
        // the screen over the app instead.
        haptic('error');
        Alert.alert(t('shop.purchaseFailed'), describeError(res.error, t));
      }
    },
    [client, load, t, balances.gewher, locale, tryKey, tried],
  );

  /** Buys the open bundle at the price shown; the server works the price out again and refuses one that changed. */
  const buyBundle = useCallback(
    async (bundle: BundleView) => {
      setBusy(true);
      setBundleError(null);
      const ask = `bundle:${bundle.id}:${bundle.quote.price}`;
      const res = await client.post<BundlePurchaseResult>('/shop/bundles/purchase', {
        bundle: bundle.id,
        idempotencyKey: tryKey(ask, bundle.id),
        expectedPrice: bundle.quote.price,
      });
      tried(ask, res.ok ? null : res.error);
      setBusy(false);
      if (res.ok) {
        haptic('tap');
        playSound('bought');
        const left = res.data.balance;
        setBalances((b) => ({ ...b, zer: left }));
        setOpenBundle(null);
        setUnwrapped(bundle);
        void load();
        return;
      }
      const why: Record<string, TranslationKey> = {
        PRICE_CHANGED: 'bundle.priceChanged',
        BAG_FULL: 'bundle.bagFull',
        BUNDLE_UNAVAILABLE: 'bundle.unavailable',
        ALREADY_OWNED: 'bundle.complete',
      };
      const key = why[res.error.code ?? ''];
      if (!isMaintenance(res.error)) haptic('error');
      setBundleError(key ? t(key) : describeError(res.error, t));
      if (res.error.code === 'PRICE_CHANGED' || res.error.code === 'ALREADY_OWNED') void load();
    },
    [client, load, t, tryKey, tried],
  );

  /** Puts a whole set on at once, through the same equip calls as one piece; the first refusal, if any. */
  const putSet = useCallback(
    async (set: Pick<BundleView, 'parts'>): Promise<ApiResult<unknown>> => {
      const kinds = ['background', 'icon', 'frame', 'tag'] as const;
      const results = await Promise.all(
        kinds.map((kind): Promise<ApiResult<unknown>> => {
          const part = partOf(set, kind);
          return part ? client.put(`/me/cosmetics/${kind}`, { sku: part.sku }) : Promise.resolve({ ok: true, data: null });
        }),
      );
      return results.find((r) => !r.ok) ?? { ok: true, data: null };
    },
    [client],
  );

  /** Puts a bought bundle's whole set on at once; true when every part went on. */
  const wearSet = useCallback(async (bundle: BundleView): Promise<boolean> => (await putSet(bundle)).ok, [putSet]);

  // Whether a member wears the whole royal set now, read from their own profile, where what is worn is kept.
  const readWorn = useCallback(() => {
    if (!royal || !member || !user) return;
    void client.get<Worn>(`/users/${user.id}`).then((res) => {
      if (res.ok) setRoyalWorn(wearsAll(royal, res.data));
    });
  }, [client, royal, member, user]);
  useEffect(readWorn, [readWorn]);

  // "Wear the set" shows at once; a refusal takes it back, says why, and reads again what did go on.
  const royalIntent = useIntents<'royal', boolean>(
    async (_key, want) => {
      if (!want || !royal) return { ok: true, data: null };
      const res = await putSet(royal);
      if (res.ok) setRoyalWorn(true);
      return res;
    },
    {
      failed: (failure) => {
        sayNotSaved(failure, t);
        readWorn();
      },
    },
  );
  const royalState: RoyalState = !member ? 'locked' : royalIntent.shown('royal', royalWorn) ? 'wearing' : 'member';

  /** The item's sheet goes, and with it the word that it was just bought. */
  const closeItem = useCallback(() => {
    setSelected(null);
    setBought(null);
    setTrying(null);
  }, []);

  // A dear item is held to buy in its sheet (ItemDetail), which is its second asking; the rest buy on a press.
  const confirmBuy = useCallback((item: ShopItem, currency?: Pay) => void buy(item, currency), [buy]);

  // The sections this catalogue has. Offers count as there while the bundles are on their way, so the section first
  // opened does not jump, and wherever the members' box, Hevalo+ or the Zêr packs may show.
  const hasOffers = bundles === null || bundles.bundles.length > 0 || royal !== null || member || canBuyZer || (canBuyPlus && checkout.membership !== null);
  const sections = useMemo(() => (items.length > 0 ? withGifts(shopSections(items, hasOffers)) : shopSections(items, hasOffers)), [items, hasOffers]);
  // Settled once the catalogue and this phone's memory have both answered, so the first section shown is the one kept.
  const settled = !loading && memory.ready;
  const section = pickShopSection(chosen ?? memory.section, sections);
  // A kind's tab has a Yours side; one with nothing on sale (the gifts, while none are) shows only that side.
  const kind: ItemCategory | null = section === 'offers' || section === 'birdGarden' ? null : section;
  const onSale = kind !== null && items.some((item) => itemCategory(item.category) === kind);
  const yours = settled && kind !== null && (view === 'yours' || !onSale);
  const owned = useOwned(round, yours);

  // What is new to this phone on this visit, by kind, worked out once: nothing on a first visit, which remembers
  // everything on sale so the next visit shows only what came after.
  const [fresh, setFresh] = useState<Partial<Record<ItemCategory, string[]>> | null>(null);
  const { seen, markSeen } = memory;
  useEffect(() => {
    if (fresh !== null || !settled || error) return;
    setFresh(unseenByKind(items, seen === null ? null : new Set(seen)));
    if (seen === null) markSeen(items.map((item) => item.sku));
  }, [fresh, settled, error, items, seen, markSeen]);
  const freshSkus = useMemo(() => new Set(Object.values(fresh ?? {}).flat()), [fresh]);
  // A section's dot goes once it is open, and stays gone after it is left; its cards keep their word for this visit.
  const [looked, setLooked] = useState<ReadonlySet<ShopSection>>(() => new Set());
  const freshSections = useMemo(() => {
    const dotted = new Set(
      Object.entries(fresh ?? {}).flatMap(([held, skus]) => (skus.length > 0 && held !== section && !looked.has(held as ShopSection) ? [held as ShopSection] : [])),
    );
    // Gifts waiting to be opened are on the Gifts tab's Yours side; on that tab, its switch counts them instead.
    if (unseenGifts > 0 && section !== 'sticker') dotted.add('sticker');
    return dotted;
  }, [fresh, section, looked, unseenGifts]);
  // A section shown is seen, so the next visit counts only what came after.
  useEffect(() => {
    if (fresh === null || view !== 'shop' || section === 'offers' || section === 'birdGarden') return;
    markSeen(items.filter((item) => itemCategory(item.category) === section).map((item) => item.sku));
  }, [fresh, view, section, items, markSeen]);

  const { rememberSection } = memory;
  const choose = useCallback(
    (next: ShopSection) => {
      setLooked((had) => (had.has(section) ? had : new Set(had).add(section)));
      setChosen(next);
      rememberSection(next);
      // The section starts at its top.
      scroller.current?.scrollTo({ y: 0, animated: false });
    },
    [rememberSection, section],
  );
  const flip = useCallback((next: ShopView) => {
    setView(next);
    scroller.current?.scrollTo({ y: 0, animated: false });
  }, []);
  const openBundleSheet = useCallback((b: BundleView) => {
    setBundleError(null);
    setTrying(null);
    setOpenBundle(b);
  }, []);

  /** The chosen section's own part of the page. */
  const sectionBody = (): React.ReactNode => {
    if (section === 'offers') {
      return (
        <View style={styles.inset}>
          {/* Bundles lead: a set that belongs together, priced for you. */}
          <BundleRow
            view={bundles}
            lead={royal ? (width) => <PlusPackCard set={royal} state={royalState} width={width} onOpen={() => setRoyalOpen(true)} /> : undefined}
            stacked={!canBuyZer}
            moved={moved}
            onOpen={openBundleSheet}
          />
          <MembersBox />
          <PlusRow />
          <ZerPacks />
        </View>
      );
    }
    if (section === 'birdGarden') {
      return (
        <View style={styles.inset}>
          <View style={styles.ownRows}>
            <YourBird home={letters} zer={purse} onZer={learnZer} onGems={learnGems} onSeePlus={offerPlus ? () => navigation.navigate('Plus', { from: 'shop' }) : undefined} />
            <YourGarden />
            {typeof balances.gewher === 'number' ? <PotionRow gewher={balances.gewher} onGems={learnGems} /> : null}
          </View>
          {items.length === 0 ? <EmptyState scene="hen" title={t('shop.empty')} part /> : null}
        </View>
      );
    }
    return (
      <KindSection
        kind={section}
        items={items}
        balances={balances}
        query={queries[section] ?? ''}
        sort={sort}
        affordableOnly={affordableOnly}
        fresh={freshSkus}
        onQuery={(query) => setQueries((all) => ({ ...all, [section]: query }))}
        onSort={setSort}
        onAffordable={setAffordableOnly}
        onClear={() => {
          setQueries((all) => ({ ...all, [section]: '' }));
          setSort('featured');
          setAffordableOnly(false);
        }}
        onOpen={setSelected}
        onTryOn={(item) =>
          canTryOn(item)
            ? () => {
                setSelected(item);
                setTrying(lookOf(item));
              }
            : undefined
        }
      />
    );
  };

  return (
    <GradientBackground>
      <View style={styles.screen}>
        <ScreenHeader
          title={t('profile.shop')}
          onBack={onExit}
          right={
            // The purse names its currency; on the narrowest phones and in large letters the coin alone names it, leaving the title room.
            <View style={[styles.balances, { flexDirection: dir.row }]}>
              {/* Where Zêr can be bought here, the purse opens the packs, as a wallet's balance does. */}
              <Pressable
                onPress={canBuyZer ? () => setPacksOpen(true) : undefined}
                disabled={!canBuyZer}
                accessible
                accessibilityRole={canBuyZer ? 'button' : undefined}
                accessibilityLabel={purse === null ? 'Zêr' : `${formatNumber(purse, locale)} Zêr`}
                accessibilityHint={canBuyZer ? t('gift.getZer') : undefined}
                testID="shop-purse"
                style={({ pressed }) => [styles.balanceChip, { flexDirection: dir.row }, pressed && heldDim]}
              >
                <Icon name="coin" size={18} color={colors.gold} />
                {/* What the purse holds is only ever said once it is known: an unread one never shows as empty. */}
                {purse !== null ? (
                  <Counted value={purse} cap={fontScaleCap.heading} style={[styles.balance, { color: colors.textPrimary }]} />
                ) : loading ? (
                  <SkeletonText size={typography.sizes.text} width={40} />
                ) : null}
                {narrow ? null : (
                  <Text style={[styles.balanceUnit, { color: colors.textSecondary }]} numberOfLines={1}>
                    Zêr
                  </Text>
                )}
              </Pressable>
              {/* The gems beside the Zêr, for the everyday items sold for either; read only, as gems are earned by learning. */}
              {typeof balances.gewher === 'number' ? (
                <View style={[styles.balanceChip, { flexDirection: dir.row }]} accessible accessibilityLabel={t('gems.balance', { count: formatNumber(balances.gewher, locale) })} testID="shop-gems">
                  <Icon name="gem" size={18} />
                  <Counted value={balances.gewher} cap={fontScaleCap.heading} style={[styles.balance, { color: colors.textPrimary }]} />
                </View>
              ) : null}
            </View>
          }
        />

        {/* The tabs stay put; under them the panel they open onto scrolls on its own. */}
        <View style={styles.column}>
          {settled ? (
            <SectionBar
              name={t('shop.sections')}
              sections={sections}
              value={section}
              fresh={freshSections}
              surface={colors.panel}
              labelOf={(s) => t(SECTION_LABEL[s])}
              glyphOf={(s) => SECTION_GLYPH[s]}
              onChange={choose}
              testID="shop-sections"
            />
          ) : (
            <SectionBarSkeleton />
          )}
        </View>
        <View style={[styles.panel, { backgroundColor: colors.panel }]}>
          <ScrollView
            ref={scroller}
            onScroll={moved ? undefined : (e) => setMoved(e.nativeEvent.contentOffset.y > 0)}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={styles.content}
            refreshControl={pull}
          >
            <View style={styles.column}>
              {settled ? (
                <View style={styles.head}>
                  {/* What a section offers is said only while it offers it. */}
                  <SectionHead title={t(SECTION_LABEL[section])} about={kind !== null && !onSale ? undefined : t(SECTION_ABOUT[section])} testID="shop-section-head" />
                  {kind !== null && onSale ? (
                    // On the Gifts tab, Yours counts the gifts waiting to be opened, which opening that side does.
                    <View style={styles.views}>
                      <Segmented<ShopView>
                        options={SHOP_VIEWS}
                        value={view}
                        onChange={flip}
                        labelOf={(v) => t(v === 'shop' ? 'profile.shop' : 'nav.menu.yours')}
                        countOf={(v) => (v === 'yours' && kind === 'sticker' && unseenGifts > 0 ? unseenGifts : null)}
                        size="large"
                        wrap
                      />
                    </View>
                  ) : null}
                </View>
              ) : null}
              {yours && kind !== null ? (
                <YoursSection
                  kind={kind}
                  items={owned.items}
                  error={owned.error}
                  royal={royalSkus}
                  onRetry={owned.retry}
                  onBrowse={onSale ? () => flip('shop') : undefined}
                />
              ) : (
                <AsyncBoundary loading={!settled} error={items.length === 0 ? error : null} onRetry={load} skeleton={<SectionSkeleton />}>
                  {sectionBody}
                </AsyncBoundary>
              )}
            </View>
          </ScrollView>
        </View>

        {/* No title in the header: the item's own name heads the sheet, under its picture. */}
        <BottomSheet visible={selected !== null} onClose={closeItem} onBack={trying ? () => setTrying(null) : undefined}>
          {selected && trying ? (
            <ProfilePreview look={trying} />
          ) : selected ? (
            <ItemDetail
              item={selected}
              balances={balances}
              busy={busy}
              bought={bought === selected.sku}
              paid={paid}
              onDone={closeItem}
              onBuy={confirmBuy}
              onEarnMore={onEarnMore}
              onGetZer={() => {
                closeItem();
                setPacksOpen(true);
              }}
              onGift={(it) => {
                setSelected(null);
                setGifting(it);
              }}
              onTryOn={canTryOn(selected) ? () => setTrying(lookOf(selected)) : undefined}
            />
          ) : null}
        </BottomSheet>

        <BottomSheet
          visible={openBundle !== null}
          onClose={() => {
            if (busy) return;
            setOpenBundle(null);
            setTrying(null);
          }}
          onBack={trying ? () => setTrying(null) : undefined}
        >
          {openBundle && trying ? (
            <ProfilePreview look={trying} />
          ) : openBundle ? (
            <BundleDetail
              bundle={openBundle}
              nudges={bundles?.nudges === true}
              zer={balances.zer}
              busy={busy}
              error={bundleError}
              onBuy={() => void buyBundle(openBundle)}
              onTryOn={() => setTrying(Object.assign({}, ...openBundle.parts.map(lookOf)) as PreviewLook)}
              onEarnMore={onEarnMore}
              onGetZer={() => {
                setOpenBundle(null);
                setPacksOpen(true);
              }}
            />
          ) : null}
        </BottomSheet>

        <BottomSheet visible={royalOpen && royal !== null} onClose={() => setRoyalOpen(false)} testID="bundle-plus-sheet">
          {royal ? (
            <PlusPackDetail
              set={royal}
              state={royalState}
              offerPlus={offerPlus}
              onWear={() => royalIntent.want('royal', true, royalWorn)}
              onSeePlus={() => {
                setRoyalOpen(false);
                navigation.navigate('Plus', { from: 'looks' });
              }}
            />
          ) : null}
        </BottomSheet>

        <BottomSheet visible={packsOpen} onClose={() => setPacksOpen(false)} title={t('gift.getZer')} testID="zer-packs-sheet">
          <ZerPacks heading={false} />
        </BottomSheet>

        {unwrapped ? <BundleMoment bundle={unwrapped} onWear={() => wearSet(unwrapped)} onClose={() => setUnwrapped(null)} /> : null}

        <SheetSlot>
          {gifting ? (
            <GiftSheet
              item={{ sku: gifting.sku, name: gifting.name, price: gifting.price, currency: ZER }}
              onClose={() => setGifting(null)}
              onSent={(balance, to) => {
                const item = gifting;
                setGifting(null);
                setBalances((b) => ({ ...b, zer: balance }));
                setSentGift({ item, to, flying: true });
              }}
            />
          ) : null}
        </SheetSlot>

        {sentGift?.flying ? (
          <GiftSendAnimation
            // The shop's list does not say which items are limited, so a gift flies as a rare one here; the recipient's
            // unwrap shows its real tier.
            tier={giftTierFor({ price: sentGift.item.price, limited: false })}
            item={sentGift.item}
            caption={sendCaption([sentGift.to.name], t, locale)}
            onDone={() => setSentGift((g) => (g ? { ...g, flying: false } : g))}
          />
        ) : sentGift ? (
          <GiftSentNote
            itemName={sentGift.item.name}
            to={sentGift.to.name}
            onOpenChat={() => {
              const to = sentGift.to;
              setSentGift(null);
              navigation.navigate('Chat', { userId: to.userId, username: to.username });
            }}
            onDismiss={() => setSentGift(null)}
          />
        ) : null}
      </View>
    </GradientBackground>
  );
}

/**
 * A number in the purse, moving to its new value when it changes (straight there under Reduce Motion), in the reader's
 * own digits: short once it is large (12.3K) so the header never crowds its title, whole to a screen reader.
 */
function Counted({ value, cap, style }: { value: number; cap?: number; style: StyleProp<TextStyle> }): React.JSX.Element {
  const { locale } = useI18n();
  const [span, setSpan] = useState({ from: value, to: value });
  if (span.to !== value) setSpan({ from: span.to, to: value });
  const shown = useCountUp(span.to, { from: span.from });
  return (
    <Text style={style} accessibilityLabel={formatNumber(value, locale)} numberOfLines={1} maxFontSizeMultiplier={cap}>
      {formatCompact(shown, locale)}
    </Text>
  );
}

/**
 * One item in its sheet: what it is, what it costs, and Buy. Once bought, the sheet stays and says so: the picture
 * pops, "… is yours!" replaces the price, and the purse counts down, with one button to close (still under Reduce
 * Motion).
 */
function ItemDetail({
  item,
  balances,
  busy,
  bought,
  paid,
  onDone,
  onBuy,
  onEarnMore,
  onGetZer,
  onGift,
  onTryOn,
}: {
  item: ShopItem;
  balances: Balances;
  busy: boolean;
  /** Just bought, from this sheet. */
  bought: boolean;
  /** What the item just bought was paid in. */
  paid: Pay;
  onDone: () => void;
  onBuy: (item: ShopItem, currency?: Pay) => void;
  onEarnMore: () => void;
  onGetZer: () => void;
  onGift: (item: ShopItem) => void;
  /** Lays it over your own profile, where it is something worn. */
  onTryOn?: () => void;
}) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const { width } = useWindowDimensions();
  const affordable = canAfford(item, balances);
  const value = useZerValue();
  // Sold for gems too: bought with them from here once the gems cover it; while they do not, the line points to learning.
  const gemPrice = gemPriceOf(item);
  const gems = balances.gewher ?? 0;
  const byGems =
    gemPrice !== null && typeof balances.gewher === 'number' ? (
      <ClayButton
        label={t('gems.buy', { price: formatNumber(gemPrice, locale) })}
        icon="gem"
        tone={affordable ? 'neutral' : 'primary'}
        variant={affordable ? 'outline' : 'solid'}
        size="large"
        busy={busy}
        disabled={gems < gemPrice}
        whyDisabled={t('gems.short', { count: formatNumber(gemPrice - gems, locale) })}
        onPress={() => onBuy(item, 'gewher')}
        style={styles.stretch}
        testID="shop-buy-gems"
      />
    ) : null;
  const wide = itemCategory(item.category) === 'background';
  // A background as wide as the sheet allows; a square item at a fixed size.
  const artWidth = wide ? Math.min(Math.min(width, SHEET_MAX_WIDTH) - layout.gutter * 2, 400) : 128;
  return (
    <SheetScrollView contentContainerStyle={styles.detail}>
      <Pop when={bought}>
        {itemCategory(item.category) === 'frame' && item.assetUrl ? (
          <FrameArt path={item.assetUrl} width={160} style={styles.preview} />
        ) : isWordTag(item) ? (
          <TagPill tag={{ label: item.name, meaning: item.description }} style={styles.preview} />
        ) : (
          <ItemArt category={item.category} path={item.assetUrl} width={artWidth} style={styles.preview} />
        )}
      </Pop>
      <Text style={[styles.detailName, { color: colors.textPrimary }]} accessibilityRole="header">
        {item.name}
      </Text>
      {item.description ? <Text style={[styles.detailDesc, { color: colors.textSecondary }]}>{item.description}</Text> : null}
      <RarityText item={item} />
      {bought ? null : (
        <Text style={[styles.detailPrice, { color: colors.textPrimary }]}>{priceWords(item, t, locale, value)}</Text>
      )}
      {bought || gemPrice === null ? null : (
        <Text style={[styles.detailGems, { color: colors.textSecondary }]} testID="shop-gem-price">
          {t('gems.or', { price: formatNumber(gemPrice, locale) })}
        </Text>
      )}

      {bought ? (
        <>
          {/* Yours now: ticked in the ink of what is yours and chosen, not the green of a right answer. */}
          <View style={[styles.yours, { flexDirection: dir.row }]} accessibilityLiveRegion="polite" testID="shop-bought">
            <Icon name="check" size={20} color={colors.primary} grows />
            <Text style={[styles.yoursText, { color: colors.textPrimary }]}>{t('shop.itemIsYours', { name: item.name })}</Text>
          </View>
          {item.price > 0 ? (
            // What is left in the purse it was paid from, counting down from what was there.
            <View style={[styles.left, { flexDirection: dir.row }]}>
              {paid === 'gewher' ? <Icon name="gem" size={18} /> : <Icon name="coin" size={18} color={colors.gold} />}
              <Counted value={paid === 'gewher' ? gems : balances.zer} style={[styles.leftText, { color: colors.textPrimary }]} />
            </View>
          ) : null}
          <ClayButton label={t('common.done')} tone="primary" size="large" onPress={onDone} style={styles.stretch} />
        </>
      ) : affordable ? (
        <>
          {needsConfirmation(item) ? (
            // Dear enough to ask twice: held rather than pressed, with the price above and the final note below.
            <HoldButton label={t('press.holdToBuy')} busy={busy} onConfirm={() => onBuy(item)} testID="shop-hold-buy" />
          ) : (
            <ClayButton
              label={item.price === 0 ? t('shop.getFree') : t('shop.buy')}
              tone="primary"
              size="large"
              busy={busy}
              onPress={() => onBuy(item)}
              style={styles.stretch}
            />
          )}
          {byGems}
          {onTryOn ? <ClayButton label={t('shop.tryOn')} icon="eye" onPress={onTryOn} style={styles.stretch} /> : null}
          {/* Said where the money is spent: nothing bought can be handed back. */}
          {item.price > 0 ? <Text style={[styles.finalNote, { color: colors.textSecondary }]}>{t('shop.finalNote')}</Text> : null}
          {/* Buying it for somebody else costs the same, so it sits beside Buy (quieter, since most people buy for
             themselves). Not for a free item: the server refuses a free gift. */}
          {canGift(item) ? (
            <PressableScale
              style={[styles.gift, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}
              disabled={busy}
              onPress={() => onGift(item)}
              accessibilityRole="button"
            >
              <Icon name="gift" size={16} color={colors.gold} grows />
              <Text style={[styles.giftText, { color: colors.textSecondary }]}>{t('shop.sendGift')}</Text>
            </PressableScale>
          ) : null}
        </>
      ) : (
        <>
          {byGems}
          {byGems && gems >= (gemPrice ?? 0) ? <Text style={[styles.finalNote, { color: colors.textSecondary }]}>{t('shop.finalNote')}</Text> : null}
          <NotEnoughZer onEarnMore={onEarnMore} onGetZer={onGetZer} />
        </>
      )}
    </SheetScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // Bought: the words, and what is left in the purse under them.
  yours: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.sm },
  yoursText: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  left: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, marginBottom: spacing.sm },
  leftText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  // Short counts on one line that never gives way: the title beside them wraps or shortens first.
  balances: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, gap: spacing.md },
  balanceChip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  balance: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  balanceUnit: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  content: { paddingBottom: spacing.xxl },
  // On a tablet the page is a centred column, as the Season screen's is.
  column: { width: '100%', maxWidth: 680, alignSelf: 'center' },
  // The panel the chosen tab opens onto, in its fill to the screen's foot.
  panel: { flex: 1 },
  head: { paddingHorizontal: GUTTER, paddingTop: spacing.md, paddingBottom: spacing.xs, gap: spacing.md },
  // The switch hugs its two words in the middle, a pill under the tabs rather than a bar across the page.
  views: { alignSelf: 'center', width: 260, maxWidth: '100%' },
  // The offers and your bird and garden sit inside the screen's margins; the bundles' row runs on past them itself.
  inset: { paddingHorizontal: GUTTER, paddingTop: spacing.xs },
  ownRows: { gap: spacing.sm, paddingTop: spacing.md, paddingBottom: spacing.xs },
  stretch: { alignSelf: 'stretch' },
  detail: { alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.sm },
  preview: { marginBottom: spacing.sm },
  detailName: { ...display(typography.sizes.title), textAlign: 'center' },
  detailDesc: { fontSize: typography.sizes.text, textAlign: 'center' },
  detailPrice: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, marginVertical: spacing.sm },
  detailGems: { fontSize: typography.sizes.text, marginTop: -spacing.sm, marginBottom: spacing.sm },
  gift: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: MIN_TOUCH_TARGET,
    borderRadius: radii.sm,
    marginTop: spacing.sm,
    alignSelf: 'stretch',
  },
  giftText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  finalNote: { textAlign: 'center', fontSize: typography.sizes.text, lineHeight: 21 },
});
