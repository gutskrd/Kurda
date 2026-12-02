import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { GIVER_SEALS, badgeRow, giverSealSvg, type BadgeRowItem, type GiverSealLevel, type LeagueTier, type ShowcaseBadge, type TreeGlimpse } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { BadgeMedal, LeagueEmblem } from '../ranks/art';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { Skeleton } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { TreeArt } from '../tree/TreeArt';

/** The pictures in the row: small, so the row stays lighter than the name, and still easy to tell apart. */
const ICON = 26;
/** The row's drawn height; it answers a fingertip past it (theme/Pressable). */
const PILL = 32;

/** One picture of the row, unnamed: the pill's own name says what it holds. */
function RowArt({ item }: { item: BadgeRowItem }): React.JSX.Element | null {
  if (item.kind === 'league') return <LeagueEmblem tier={item.tier} size={ICON} label="" />;
  if (item.kind === 'tree') return <TreeArt species={item.tree.species} stage={item.tree.stage} health={item.tree.health} size={ICON} />;
  return <BadgeMedal badgeKey={item.badge.key} tier={item.badge.tier} tierCount={1} size={ICON} label="" />;
}

/**
 * The badge row beside a profile's handle, as on the website (web/src/profile/BadgeRow.tsx): one small pill with the
 * league, the tree and the badges, "+N" for the rest, and their giver's seal at its end once they have given anyone a
 * gift, opening the profile's collection. Somebody with nothing to show has none; your own shows a quiet one, since the
 * collection also shows what there is to earn.
 */
export function BadgePill({
  league,
  tree,
  badges,
  own = false,
  seal = null,
  title,
  onOpen,
}: {
  league?: LeagueTier | null;
  tree?: TreeGlimpse | null;
  /** Earned badges in the order they show (`badgesInOrder`). */
  badges: readonly ShowcaseBadge[];
  own?: boolean;
  /** Their giver's seal, by how many people they have given to; none before anyone. */
  seal?: GiverSealLevel | null;
  /** The collection's name, "Your collection" or "Hamo’s collection", which the pill is named after. */
  title: string;
  onOpen: () => void;
}): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const { shown, more } = badgeRow({ league, tree, badges });
  const sealXml = useMemo(() => (seal ? giverSealSvg({ level: seal, size: ICON, title: '' }) : null), [seal]);
  if (shown.length === 0 && !own && !seal) return null;
  const sealWords = seal ? `, ${t('giftWall.seal')}: ${GIVER_SEALS[seal].name}` : '';
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${t('profile.badges')}: ${formatNumber(badges.length, locale)}${sealWords}`}
      testID="profile-badge-row"
      // No box of its own: it sits on the handle's line, lighter than the name, with a ground only while held.
      style={({ pressed }) => [styles.pill, { flexDirection: dir.row }, pressed && { backgroundColor: colors.controlTrack }]}
    >
      {shown.length === 0 && seal ? null : shown.length === 0 ? (
        <>
          <Icon name="medal" size={16} tone="secondary" />
          <Text style={[styles.word, { color: colors.textSecondary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={1}>
            {t('profile.badges')}
          </Text>
        </>
      ) : (
        shown.map((item) => (
          <View key={item.kind === 'badge' ? item.badge.key : item.kind} style={styles.icon} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <RowArt item={item} />
          </View>
        ))
      )}
      {more > 0 ? (
        <Text style={[styles.word, styles.more, { color: colors.textSecondary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
          {`+${formatNumber(more, locale)}`}
        </Text>
      ) : null}
      {sealXml ? (
        <View style={styles.icon} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden testID="profile-giver-seal">
          <SvgXml xml={sealXml} width={ICON} height={ICON} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** The row while a profile loads: a pill of the usual length. */
export function BadgePillSkeleton(): React.JSX.Element {
  return <Skeleton width={104} height={PILL} radius={radii.md} />;
}

const styles = StyleSheet.create({
  pill: { alignSelf: 'flex-start', alignItems: 'center', gap: spacing.xs, height: PILL, paddingStart: spacing.xs, paddingEnd: spacing.sm - 2, borderRadius: radii.pill },
  icon: { width: ICON, height: ICON, alignItems: 'center', justifyContent: 'center' },
  word: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  // "+7" reads the same way round in every direction.
  more: { fontVariant: ['tabular-nums'], marginStart: 2, writingDirection: 'ltr' },
});
