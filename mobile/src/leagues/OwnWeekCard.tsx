import { StyleSheet, View } from 'react-native';
import type { LeagueView } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { leagueTint } from '../ranks/tint';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { knownTier } from './format';
import { GoalRing } from './GoalRing';

/** For someone out of the leagues: their own week against its goal, opening the page that compares it with their weeks before. */
export function OwnWeekCard({ league, onOpen }: { league: LeagueView; onOpen: () => void }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const title = t('leagues.personal.title');
  const xp = t('leagues.goalProgress', { xp: formatNumber(league.weeklyXp, locale), goal: formatNumber(league.goalXp, locale) });
  return (
    <PressableScale
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${xp}`}
      style={[styles.card, { flexDirection: dir.row, backgroundColor: colors.surface }]}
      testID="league-card"
    >
      <GoalRing xp={league.weeklyXp} goal={league.goalXp} size={44} tint={leagueTint(knownTier(league.tier) ?? 'kani', scheme)} showNumbers={false} />
      <View style={styles.text}>
        <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[styles.meta, dir.text, { color: colors.textSecondary }]}>{xp}</Text>
      </View>
      <Icon name="chevron-right" size={18} color={colors.textSecondary} style={dir.flip} grows />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: spacing.ms, borderRadius: radii.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.ms },
  text: { flex: 1, gap: 2 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  meta: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'] },
});
