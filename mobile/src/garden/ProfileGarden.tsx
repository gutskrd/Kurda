import { useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { gardenEmblem, knownGarden, type GardenGlimpse } from '@kurda/shared';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { Locale } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { sectionLabel } from '../theme/fonts';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { usePageWidth } from '../theme/pageWidth';
import { GardenScene, pictureOf } from './GardenScene';
import { gardenLabel } from './names';
import { animalsOn } from './visits';
import { useGardenDay } from './useGardenDay';

/** The picture a garden is known by, its most grown tree, small enough for a badge row or a card. */
export function GardenEmblem({ garden, size }: { garden: GardenGlimpse | null; size: number }): React.JSX.Element {
  const emblem = garden ? gardenEmblem(garden) : null;
  return <Image source={pictureOf(emblem ?? 'beru-0')} style={{ width: size, height: size }} resizeMode="contain" accessibilityIgnoresInvertColors />;
}

/** How many things a garden has, said for a card or a screen reader. */
export function gardenLine(t: ReturnType<typeof useI18n>['t'], locale: Locale, garden: GardenGlimpse | null): string {
  const count = garden?.things.length ?? 0;
  if (count === 0) return t('garden.profile.start');
  return count === 1 ? t('garden.profile.line.one') : t('garden.profile.line', { count: formatNumber(count, locale) });
}

/**
 * A garden on a profile, as on the website (web/src/garden/ProfileGarden.tsx): drawn as its owner sees it, paths and all,
 * but without anything to tap. It is "your garden" on one's own profile and called by `name` on somebody else's, shown
 * once something stands in it. `garden` is undefined on a server without gardens.
 */
export function ProfileGarden({ garden: sent, own = false, name }: { garden: GardenGlimpse | null | undefined; own?: boolean; name?: string }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const width = usePageWidth();
  const garden = useMemo(() => (sent ? knownGarden(sent) : null), [sent]);
  const today = useGardenDay();
  const animals = useMemo(() => (garden ? animalsOn(garden, today) : []), [garden, today]);
  if (!garden || (garden.things.length === 0 && !own)) return null;
  return (
    <View style={styles.block} testID="profile-garden">
      <Text style={[sectionLabel, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
        {own ? gardenLabel(t) : name ? gardenLabel(t, name) : t('garden.profile.title')}
      </Text>
      <GardenScene level={garden.level} theme={garden.theme} things={garden.things} tiles={garden.tiles} stones={garden.stones} visitors={animals} width={Math.min(width - spacing.xl, 420)} label={gardenLine(t, locale, garden)} />
    </View>
  );
}

/** The way into a friend's garden from their profile, wearing the garden's own picture, as on the website. */
export function VisitGarden({ garden, onPress }: { garden: GardenGlimpse; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <Pressable
      style={({ pressed }) => [styles.visit, { flexDirection: dir.row, borderColor: colors.separator, backgroundColor: pressed ? colors.controlTrack : 'transparent' }]}
      accessibilityRole="button"
      onPress={onPress}
      testID="profile-visit-garden"
    >
      <GardenEmblem garden={garden} size={26} />
      <Text style={[styles.visitText, dir.text, { color: colors.textPrimary }]}>{t('garden.friend.visit')}</Text>
      <Icon name="chevron-right" size={14} color={colors.textSecondary} style={dir.flip ?? undefined} grows />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  block: { alignSelf: 'stretch', gap: spacing.sm, alignItems: 'center' },
  visit: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radii.pill, borderWidth: 1 },
  visitText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
