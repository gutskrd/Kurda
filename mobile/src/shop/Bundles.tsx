/**
 * Bundles in the phone's shop (shared shop-bundles.ts), as the website shows them: a row the shop leads with, each card
 * the set worn together — your own face in its frame with the icon on its shoulder and the tag under it, over its
 * background, the gifts beside — and what it costs you. The saving and "Best value" are worked out by the server and
 * shared code and shown only to a known adult (`nudges`); anyone else sees the same bundles and prices plainly.
 */
import { useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { Picture } from '../theme/Picture';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { bestValueBundle, bundleWords, giftMeaning, itemRarity, shopItemDescription, type BundleView, type BundlesView, type Rarity } from '@kurda/shared';
import { reachRoom } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { assetUrl } from '../api/env';
import { Avatar, ownAvatarUrl } from '../profile/Avatar';
import { TagMark, TagPill } from '../profile/TagPill';
import { PictureFramed, framedAvatarSize } from '../ranks/art';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatNumber } from '../i18n/format';
import { NotEnoughZer } from '../checkout/NotEnoughZer';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { PressableScale } from '../theme/MotionParts';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { display } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import { usePageWidth } from '../theme/pageWidth';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { SheetScrollView } from '../theme/BottomSheet';
import { ZER } from './format';
import { ItemArt } from './ItemFilters';
import { ZerValue, useZerValue } from './value';
import { FadeEdges } from '../theme/FadeEdges';

/** The part of a bundle of one kind, if it has one. */
export function partOf(bundle: Pick<BundleView, 'parts'>, kind: 'background' | 'frame' | 'icon' | 'tag'): BundleView['parts'][number] | undefined {
  return bundle.parts.find((p) => p.category === kind);
}

const RARITY_LABEL: Readonly<Record<Rarity, TranslationKey>> = {
  classic: 'shop.rarity.classic',
  fine: 'shop.rarity.fine',
  rare: 'shop.rarity.rare',
  masterwork: 'shop.rarity.masterwork',
};

/** An item's step on the price ladder as a small word in the ink, a masterwork's in gold; nothing for what it does not price. */
export function RarityText({ item, style }: { item: { sku?: string; category: string; price: number }; style?: StyleProp<TextStyle> }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const rarity = itemRarity(item);
  if (!rarity) return null;
  const tone = rarity === 'masterwork' ? colors.gold : rarity === 'rare' ? colors.textPrimary : colors.textSecondary;
  return (
    <Text style={[styles.rarity, { color: tone }, style]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
      {t(RARITY_LABEL[rarity])}
    </Text>
  );
}

/** Your own face in a frame, with an icon on its shoulder, as a profile wears them. */
export function WornFace({ frameUrl, iconUrl, size }: { frameUrl?: string | null; iconUrl?: string | null; size: number }): React.JSX.Element {
  const { user } = useAuth();
  const name = user?.displayName ?? user?.username ?? '';
  const icon = assetUrl(iconUrl);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {frameUrl ? (
        <PictureFramed url={frameUrl} size={size}>
          <Avatar name={name} size={framedAvatarSize(size)} photoUrl={ownAvatarUrl(user)} />
        </PictureFramed>
      ) : (
        <Avatar name={name} size={framedAvatarSize(size)} photoUrl={ownAvatarUrl(user)} />
      )}
      {icon ? <Picture uri={icon} shown={size * 0.3} style={[styles.icon, { width: size * 0.3, height: size * 0.3 }]} fit="contain" /> : null}
    </View>
  );
}

/** How high a set stands at a card's width. */
const showHeight = (width: number): number => Math.round(width * 0.62);

/** The set worn together over its background, with the gifts in a column beside it. Decorative: the words say the same. */
export function BundleShowcase({ bundle, width }: { bundle: Pick<BundleView, 'parts' | 'gifts'>; width: number }): React.JSX.Element {
  const { digits } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const background = assetUrl(partOf(bundle, 'background')?.assetUrl);
  const tag = partOf(bundle, 'tag');
  const height = showHeight(width);
  const ring = Math.round(Math.min(height * 0.66, 150));
  return (
    <View style={[styles.show, { width, height, backgroundColor: colors.controlTrack }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {background ? <Picture uri={background} style={StyleSheet.absoluteFill} /> : null}
      <View style={styles.wearer}>
        <WornFace frameUrl={partOf(bundle, 'frame')?.assetUrl} iconUrl={partOf(bundle, 'icon')?.assetUrl} size={ring} />
        {tag ? <TagPill tag={{ label: tag.name, meaning: tag.description }} solid style={styles.center} /> : null}
      </View>
      {bundle.gifts.length > 0 ? (
        <View style={[styles.gifts, { backgroundColor: colors.background }]}>
          {bundle.gifts.map((g) => (
            <View key={g.sku} style={[styles.giftRow, { flexDirection: dir.row }]}>
              {g.assetUrl ? <Picture uri={assetUrl(g.assetUrl)!} shown={GIFT_ART} style={styles.giftArt} fit="contain" /> : null}
              <Text style={[styles.giftCount, { color: colors.textPrimary }]}>{digits(`×${g.count}`)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * What a bundle costs you, with its money value; to an adult also what the parts cost one by one and the saving, said
 * plainly rather than struck through.
 */
export function BundlePrice({ bundle, nudges }: { bundle: BundleView; nudges: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const value = useZerValue();
  const { price, worth, saving } = bundle.quote;
  const compared = nudges && saving > 0;
  return (
    <View style={styles.priceBlock}>
      <View style={[styles.priceRow, { flexDirection: dir.row }]}>
        <Icon name="coin" size={16} color={colors.gold} grows />
        <Text style={[styles.price, { color: colors.textPrimary }]} accessibilityLabel={`${formatNumber(price, locale)} ${ZER}`}>
          {`${formatCompact(price, locale)} ${ZER}`}
        </Text>
        <ZerValue zer={price} />
      </View>
      {compared ? (
        <>
          <Text style={[styles.worth, dir.text, { color: colors.textSecondary }]}>{t('bundle.oneByOne', { zer: formatNumber(worth, locale) })}</Text>
          <Text style={[styles.save, dir.text, { color: colors.textPrimary }]}>{t('bundle.save', { zer: formatNumber(saving, locale), value: value(saving).replace(' ', '\u00a0') })}</Text>
        </>
      ) : null}
    </View>
  );
}

function BundleCard({ bundle, nudges, best, width, near, onOpen }: { bundle: BundleView; nudges: boolean; best: boolean; width: number; near: boolean; onOpen: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const words = bundleWords(bundle.id, bundle.name, locale);
  const { quote } = bundle;
  return (
    <PressableScale
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={t('bundle.openNamed', { name: bundle.name })}
      style={[styles.card, { width, backgroundColor: colors.surface, opacity: quote.complete ? 0.8 : 1 }]}
      testID={`bundle-${bundle.id}`}
    >
      {near ? <BundleShowcase bundle={bundle} width={width} /> : <View style={{ width, height: showHeight(width), backgroundColor: colors.controlTrack }} />}
      <View style={styles.cardBody}>
        <View style={[styles.cardHead, { flexDirection: dir.row }]}>
          <Text style={[styles.name, dir.free, { color: colors.textPrimary }]} accessibilityLanguage="ku" numberOfLines={2}>
            {bundle.name}
          </Text>
          {best && nudges ? (
            <View style={[styles.best, { borderColor: colors.textSecondary }]}>
              <Text style={[styles.bestText, { color: colors.textPrimary }]}>{t('bundle.bestValue')}</Text>
            </View>
          ) : null}
        </View>
        {words?.title ? <Text style={[styles.title, dir.text, { color: colors.textSecondary }]}>{words.title}</Text> : null}
        {quote.complete ? (
          <Text style={[styles.complete, dir.text, { color: colors.gold }]}>{t('bundle.complete')}</Text>
        ) : (
          <>
            <BundlePrice bundle={bundle} nudges={nudges} />
            {quote.owned > 0 ? (
              <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>
                {t('bundle.ownedSome', { owned: formatNumber(quote.owned, locale), total: formatNumber(bundle.parts.length, locale) })}
              </Text>
            ) : null}
          </>
        )}
      </View>
    </PressableScale>
  );
}

/** A part's picture in a sheet's list: a tag by its pill's mark, a frame round your own face, anything else as itself. */
export function PartArt({ part }: { part: BundleView['parts'][number] }): React.JSX.Element {
  if (part.category === 'tag') return <TagMark />;
  if (part.category === 'frame' && part.assetUrl) return <WornFace frameUrl={part.assetUrl} size={52} />;
  return <ItemArt category={part.category} path={part.assetUrl} width={part.category === 'background' ? 72 : 48} />;
}

/** Room above and below the cards for what they reach, the scroller pulled back so nothing moves. */
const CARD_ROOM = reachRoom(spacing.sm);

/** How many sets have their pictures at once; the ones further on fetch theirs as the page or the row is first moved. */
const AT_ONCE = 3;

/**
 * The bundles the shop leads with, after `lead` (the royal set, PlusPack.tsx) drawn at a card's width where there is one;
 * nothing while there are none. They stand in a row scrolled sideways from the reading side where more is offered under
 * them, and one under the other (`stacked`) where they are all the page has.
 */
export function BundleRow({
  view,
  lead,
  stacked = false,
  moved = true,
  onOpen,
}: {
  view: BundlesView | null;
  lead?: (width: number) => React.ReactNode;
  stacked?: boolean;
  /** Whether the page they stand on has been moved yet. */
  moved?: boolean;
  onOpen: (bundle: BundleView) => void;
}): React.JSX.Element | null {
  const { colors } = useTheme();
  const dir = useDirection();
  const width = usePageWidth();
  const scroller = useRef<ScrollView>(null);
  const [turned, setTurned] = useState(false);
  const bundles = view?.bundles ?? [];
  if (bundles.length === 0 && !lead) return null;
  const best = bestValueBundle(bundles);
  const page = Math.min(width, 680) - layout.gutter * 2;
  const card = stacked ? page : Math.min(320, Math.round(page * 0.86));
  const atOnce = lead ? AT_ONCE - 1 : AT_ONCE;
  const cards = (
    <>
      {lead?.(card)}
      {bundles.map((b, i) => (
        <BundleCard key={b.id} bundle={b} nudges={view?.nudges === true} best={best === b.id} width={card} near={moved || turned || i < atOnce} onOpen={() => onOpen(b)} />
      ))}
    </>
  );
  if (stacked) {
    return (
      <View style={[styles.row, styles.stack]} testID="bundle-row">
        {cards}
      </View>
    );
  }
  return (
    <View style={styles.row} testID="bundle-row">
      <FadeEdges style={[styles.trackOuter, CARD_ROOM.scroller]} ground={colors.panel}>
        <ScrollView
          ref={scroller}
          horizontal
          showsHorizontalScrollIndicator={false}
          onScrollBeginDrag={() => setTurned(true)}
          // Right to left, the first card is on the right, so the row starts there.
          onContentSizeChange={() => {
            if (dir.row === 'row-reverse') scroller.current?.scrollToEnd({ animated: false });
          }}
          contentContainerStyle={[styles.track, CARD_ROOM.content, { flexDirection: dir.row }]}
        >
          {cards}
        </ScrollView>
      </FadeEdges>
    </View>
  );
}

/**
 * A bundle opened, in its sheet: the set worn together, its story, every part with its rarity and its price alone, the
 * gifts for the bag, and the sum. Buy sits beside the note that purchases are final, so this is the one question.
 */
export function BundleDetail({
  bundle,
  nudges,
  zer,
  busy,
  error,
  onBuy,
  onTryOn,
  onEarnMore,
  onGetZer,
}: {
  bundle: BundleView;
  nudges: boolean;
  zer: number;
  busy: boolean;
  error: string | null;
  onBuy: () => void;
  onTryOn: () => void;
  onEarnMore: () => void;
  onGetZer: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const width = usePageWidth();
  const words = bundleWords(bundle.id, bundle.name, locale);
  const blocked = !bundle.onSale || bundle.bagFull || bundle.quote.complete;
  const short = Math.max(0, bundle.quote.price - zer);
  const show = Math.min(width, 520) - layout.gutter * 2;
  return (
    <SheetScrollView contentContainerStyle={styles.detail}>
      <BundleShowcase bundle={bundle} width={show} />
      <Text style={[styles.detailName, dir.free, { color: colors.textPrimary }]} accessibilityRole="header" accessibilityLanguage="ku">
        {bundle.name}
      </Text>
      {words?.title ? <Text style={[styles.title, dir.text, { color: colors.textSecondary }]}>{words.title}</Text> : null}
      {words ? <Text style={[styles.story, dir.text, { color: colors.textPrimary }]}>{words.story}</Text> : null}

      <Text style={[styles.section, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('bundle.inside')}
      </Text>
      {bundle.parts.map((p) => {
        const meaning = shopItemDescription(p, locale);
        return (
          <View key={p.sku} style={[styles.part, { flexDirection: dir.row, borderBottomColor: colors.separator }]}>
            <View style={styles.partArt}>
              <PartArt part={p} />
            </View>
            <View style={styles.partWords}>
              <Text style={[styles.partName, dir.free, { color: colors.textPrimary }]} accessibilityLanguage="ku">
                {p.name}
              </Text>
              {meaning ? <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{meaning}</Text> : null}
            </View>
            <View style={styles.partSide}>
              <RarityText item={p} />
              {p.owned ? (
                <Text style={[styles.note, { color: colors.gold }]}>{t('bundle.owned')}</Text>
              ) : (
                <Text style={[styles.note, { color: colors.textSecondary }]}>{t('bundle.alone', { zer: formatNumber(p.price, locale) })}</Text>
              )}
            </View>
          </View>
        );
      })}

      {bundle.gifts.length > 0 ? (
        <>
          <Text style={[styles.section, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
            {t('bundle.gifts')}
          </Text>
          {bundle.gifts.map((g) => (
            <View key={g.sku} style={[styles.part, { flexDirection: dir.row, borderBottomColor: colors.separator }]}>
              <View style={styles.partArt}>{g.assetUrl ? <Picture uri={assetUrl(g.assetUrl)!} shown={GIFT_BIG} style={styles.giftBig} fit="contain" /> : null}</View>
              <View style={styles.partWords}>
                <Text style={[styles.partName, dir.text, { color: colors.textPrimary }]}>{t('bundle.giftCount', { count: formatNumber(g.count, locale), name: g.name })}</Text>
                {giftMeaning(g.sku, locale) ? <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{giftMeaning(g.sku, locale)}</Text> : null}
              </View>
            </View>
          ))}
          <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t('bundle.giftsNote')}</Text>
        </>
      ) : null}

      <View style={[styles.sum, { backgroundColor: colors.glassFill }]}>
        <BundlePrice bundle={bundle} nudges={nudges} />
        {bundle.quote.owned > 0 && !bundle.quote.complete ? (
          <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>
            {t('bundle.ownedSome', { owned: formatNumber(bundle.quote.owned, locale), total: formatNumber(bundle.parts.length, locale) })}
          </Text>
        ) : null}
      </View>

      {bundle.bagFull ? <Text style={[styles.note, dir.text, { color: colors.textPrimary }]}>{t('bundle.bagFull')}</Text> : null}
      {!bundle.onSale ? <Text style={[styles.note, dir.text, { color: colors.textPrimary }]}>{t('bundle.unavailable')}</Text> : null}
      {error ? (
        <Text style={[styles.note, dir.text, { color: colors.danger }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      <ClayButton label={t('shop.tryOn')} icon="eye" onPress={onTryOn} style={styles.stretch} />
      {short > 0 && !blocked ? (
        <NotEnoughZer onEarnMore={onEarnMore} onGetZer={onGetZer} />
      ) : (
        <ClayButton
          label={t('bundle.buyFor', { zer: formatNumber(bundle.quote.price, locale) })}
          tone="primary"
          size="large"
          busy={busy}
          disabled={blocked}
          onPress={onBuy}
          style={styles.stretch}
        />
      )}
      <Text style={[styles.note, styles.centred, { color: colors.textSecondary }]}>{t('shop.finalNote')}</Text>
    </SheetScrollView>
  );
}

/** How wide a gift stands beside the set, and in the sheet's list. */
const GIFT_ART = 26;
const GIFT_BIG = 44;

const styles = StyleSheet.create({
  row: { paddingTop: spacing.sm },
  stack: { gap: spacing.md },
  // edge to edge, its first card in line with the page's gutter
  trackOuter: { marginHorizontal: -layout.gutter },
  track: { gap: spacing.sm, paddingHorizontal: layout.gutter },
  card: { borderRadius: radii.lg, overflow: 'hidden' },
  cardBody: { padding: spacing.md, gap: 4 },
  cardHead: { alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' },
  name: { ...display(typography.sizes.title), flexShrink: 1 },
  best: { borderWidth: 1, borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 1 },
  bestText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  title: { fontSize: typography.sizes.text },
  complete: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, marginTop: spacing.xs },
  priceBlock: { gap: 2, marginTop: spacing.xs },
  priceRow: { alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs },
  worth: { fontSize: typography.sizes.text },
  price: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  save: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  note: { fontSize: typography.sizes.text, lineHeight: 23 },
  show: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, overflow: 'hidden', borderRadius: radii.md },
  wearer: { flex: 1, alignItems: 'center', gap: spacing.xs },
  center: { alignSelf: 'center' },
  icon: { position: 'absolute', top: '8%', right: '4%' },
  gifts: { padding: spacing.xs + 2, gap: 4, borderRadius: radii.md },
  giftRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  giftArt: { width: GIFT_ART, height: GIFT_ART },
  giftBig: { width: GIFT_BIG, height: GIFT_BIG },
  giftCount: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  detail: { gap: spacing.sm, paddingBottom: spacing.md },
  detailName: { ...display(typography.sizes.title), marginTop: spacing.xs },
  story: { fontSize: typography.sizes.text, lineHeight: 23 },
  section: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, marginTop: spacing.sm },
  part: { alignItems: 'center', gap: spacing.sm, minHeight: 56, paddingVertical: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  partArt: { width: 72, alignItems: 'center', justifyContent: 'center' },
  partWords: { flex: 1, minWidth: 0 },
  partName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  partSide: { alignItems: 'flex-end', gap: 2 },
  rarity: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  sum: { borderRadius: radii.md, padding: spacing.md, gap: 4, marginTop: spacing.sm },
  stretch: { alignSelf: 'stretch' },
  centred: { textAlign: 'center' },
});

/** The cards' and the sheet's looks, which the royal set (PlusPack.tsx) shares so it reads as one of the bundles. */
export const bundleStyles = styles;
