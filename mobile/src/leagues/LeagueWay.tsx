import { StyleSheet, View } from 'react-native';
import { LEAGUE_TIERS, leagueTierIndex, type LeagueTier } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { LeagueEmblem } from '../ranks/art';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { leagueLabel, leagueMeaning, leagueName } from './format';

/** An emblem in a row. */
export const WAY_EMBLEM = 56;

/**
 * All six leagues, a drop to the ocean, on cards like the ones the group's table is made of: those passed with a
 * check, the reader's own edged, those ahead with a lock. Every emblem in its colours, so what waits can be seen.
 */
export function LeagueWay({ tier }: { tier: LeagueTier }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const here = leagueTierIndex(tier);
  return (
    <View style={styles.way}>
      {LEAGUE_TIERS.map((key, i) => {
        const league = leagueLabel(t, key);
        const label = i < here ? t('leagues.ladder.reached', { league }) : i === here ? t('leagues.ladder.here', { league }) : t('leagues.ladder.ahead', { league });
        const meaning = leagueMeaning(t, key);
        const ink = i > here ? colors.textSecondary : colors.textPrimary;
        return (
          <View
            key={key}
            accessible
            accessibilityLabel={label}
            style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.surface }, i === here && { borderColor: colors.primary }]}
            testID={`league-way-${key}`}
          >
            <View {...decorative()}>
              <LeagueEmblem tier={key} size={WAY_EMBLEM} label={league} />
            </View>
            <View style={styles.words}>
              <Text style={[styles.name, dir.text, i === here && styles.own, { color: ink }]}>{leagueName(t, key)}</Text>
              {meaning ? <Text style={[styles.meaning, dir.text, { color: colors.textSecondary }]}>{meaning}</Text> : null}
            </View>
            {i === here ? null : <Icon name={i < here ? 'check-circle-fill' : 'lock'} size={22} color={i < here ? colors.success : colors.textSecondary} grows />}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  way: { gap: spacing.sm },
  row: {
    alignItems: 'center',
    gap: spacing.ms,
    paddingHorizontal: spacing.ms,
    paddingVertical: spacing.xs,
    borderRadius: radii.lg,
    // Every row's, so the edge of the reader's own does not push its words in.
    borderWidth: 1,
    borderColor: 'transparent',
  },
  words: { flex: 1 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  own: { fontWeight: typography.weights.bold },
  meaning: { fontSize: typography.sizes.text },
});
