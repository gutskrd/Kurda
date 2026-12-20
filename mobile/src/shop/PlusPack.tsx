/**
 * Hevalo+'s royal set as the first pack in the phone shop's Bundles row (`GET /shop`'s `members`, shared plus.ts), as the
 * website shows it: a bundle's card with what it is to the viewer where its price would be, since it is never sold. A member
 * can wear the whole set at once; anyone else sees it locked, and only a known adult whose checkout is open is shown the
 * way to Hevalo+.
 */
import { LETTER_BIRD_GOLD, PLUS_TAG_SKU, shopItemDescription, type BundleView } from '@kurda/shared';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { BirdBadge } from '../letters/LetterParts';
import { useDirection } from '../reports/direction';
import { PressableScale } from '../theme/MotionParts';
import { ClayButton } from '../theme/glass';
import { SheetScrollView } from '../theme/BottomSheet';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing, typography } from '../theme/tokens';
import { BundleShowcase, PartArt, bundleStyles as s } from './Bundles';
import type { ShopItem } from './format';

/** The royal set as a bundle's parts, so it is drawn as one; it has no gifts and no price. */
export type RoyalSet = Pick<BundleView, 'parts' | 'gifts'>;

/** Where the viewer stands with the set: wearing all of it, a member who could put it on, or not a member. */
export type RoyalState = 'wearing' | 'member' | 'locked';

/** What a profile wears, as `GET /users/:id` says. */
export interface Worn {
  background?: { sku: string } | null;
  icon?: { sku: string } | null;
  frameSku?: string | null;
  tag?: { sku?: string } | null;
}

const ORDER = ['background', 'frame', 'icon', 'tag'];

/**
 * What each piece is, in the reader's language: the stored words only translate the Kurmancî name, which leaves a
 * Kurmancî reader nothing under it.
 */
const PART_WORDS = {
  icon: 'bundle.plus.part.icon',
  frame: 'bundle.plus.part.frame',
  background: 'bundle.plus.part.background',
  tag: 'bundle.plus.part.tag',
} as const;

const partWords = (category: string): (typeof PART_WORDS)[keyof typeof PART_WORDS] | null =>
  category in PART_WORDS ? PART_WORDS[category as keyof typeof PART_WORDS] : null;

/** The royal set from `GET /shop`'s `members`, in a bundle's order; null when there is none to show. */
export function royalSet(members: readonly ShopItem[] | undefined): RoyalSet | null {
  const parts = (members ?? [])
    .filter((m) => ORDER.includes(m.category))
    .sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category))
    .map((m) => ({ sku: m.sku, name: m.name, description: m.description, category: m.category, price: 0, assetUrl: m.assetUrl, owned: false }));
  return parts.length > 0 ? { parts, gifts: [] } : null;
}

/** Whether a profile wears every part of the set. */
export function wearsAll(set: RoyalSet, profile: Worn): boolean {
  const worn: Record<string, string | null | undefined> = {
    background: profile.background?.sku,
    icon: profile.icon?.sku,
    frame: profile.frameSku,
    tag: profile.tag?.sku,
  };
  return set.parts.every((p) => worn[p.category] === p.sku);
}


/** What the set is to this viewer, in one line. */
function RoyalLine({ state }: { state: RoyalState }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  if (state === 'wearing') return <Text style={[s.complete, dir.text, { color: colors.gold }]}>{t('bundle.wearing')}</Text>;
  if (state === 'member') return <Text style={[s.note, dir.text, { color: colors.textSecondary }]}>{t('bundle.plus.yours')}</Text>;
  return (
    <View style={[styles.locked, { flexDirection: dir.row }]}>
      <Icon name="lock" size={15} color={colors.textSecondary} />
      <Text style={[styles.lockedText, dir.text, { color: colors.textSecondary }]}>{t('bundle.plus.locked')}</Text>
    </View>
  );
}

/** The card at the start of the Bundles row, at the row's card width. */
export function PlusPackCard({ set, state, width, onOpen }: { set: RoyalSet; state: RoyalState; width: number; onOpen: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const title = t('bundle.plus.name');
  return (
    <PressableScale
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={t('bundle.openNamed', { name: title })}
      style={[s.card, { width, backgroundColor: colors.glassFill }]}
      testID="bundle-plus"
    >
      <BundleShowcase bundle={set} width={width} />
      <View style={[s.cardBody, styles.body]}>
        <Text style={[s.name, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[s.title, dir.text, { color: colors.textSecondary }]}>{t('bundle.plus.title')}</Text>
        <RoyalLine state={state} />
      </View>
    </PressableScale>
  );
}

/**
 * The set opened, in its sheet: every part with its name and meaning, and nothing to pay. A member wears it from here;
 * anyone else is told it is for members, and `offerPlus` (a known adult whose checkout is open) adds the way to Hevalo+.
 */
export function PlusPackDetail({
  set,
  state,
  offerPlus,
  onWear,
  onSeePlus,
}: {
  set: RoyalSet;
  state: RoyalState;
  offerPlus: boolean;
  onWear: () => void;
  onSeePlus: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const { width } = useWindowDimensions();
  const show = Math.min(width, 520) - layout.gutter * 2;
  return (
    <SheetScrollView contentContainerStyle={s.detail}>
      <BundleShowcase bundle={set} width={show} />
      <Text style={[s.detailName, dir.free, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('bundle.plus.name')}
      </Text>
      <Text style={[s.story, dir.text, { color: colors.textPrimary }]}>{t('bundle.plus.story')}</Text>

      <Text style={[s.section, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('bundle.inside')}
      </Text>
      {set.parts.map((p) => {
        const words = partWords(p.category);
        const meaning = words ? t(words) : shopItemDescription(p, locale);
        return (
          <View key={p.sku} style={[s.part, { flexDirection: dir.row, borderBottomColor: colors.separator }]}>
            <View style={s.partArt}>
              <PartArt part={p} />
            </View>
            <View style={s.partWords}>
              <Text style={[s.partName, dir.free, { color: colors.textPrimary }]} accessibilityLanguage={p.sku === PLUS_TAG_SKU ? undefined : 'ku'}>
                {p.name}
              </Text>
              {meaning ? <Text style={[s.note, dir.text, { color: colors.textSecondary }]}>{meaning}</Text> : null}
            </View>
          </View>
        );
      })}
      {/* With the set comes the golden pen-pal bird, chosen under the letters window rather than worn from here. */}
      <View style={[s.part, { flexDirection: dir.row, borderBottomColor: colors.separator }]}>
        <View style={s.partArt}>
          <BirdBadge bird={LETTER_BIRD_GOLD} size={52} />
        </View>
        <View style={s.partWords}>
          <Text style={[s.partName, dir.free, { color: colors.textPrimary }]}>{t('letters.bird.gold')}</Text>
          <Text style={[s.note, dir.text, { color: colors.textSecondary }]}>{t('bundle.plus.part.bird')}</Text>
        </View>
      </View>

      <View style={styles.foot}>
        {state === 'member' ? (
          <ClayButton label={t('bundle.wearAll')} tone="primary" size="large" onPress={onWear} style={s.stretch} testID="bundle-plus-wear" />
        ) : (
          <RoyalLine state={state} />
        )}
        {state === 'locked' && offerPlus ? <ClayButton label={t('shop.plus.see')} icon="crown" onPress={onSeePlus} style={s.stretch} testID="bundle-plus-see" /> : null}
      </View>
    </SheetScrollView>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xs },
  locked: { alignItems: 'center', gap: spacing.xs },
  lockedText: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  foot: { gap: spacing.sm, marginTop: spacing.sm },
});
