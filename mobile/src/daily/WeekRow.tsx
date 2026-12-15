import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { hueSteps, recentDays, restDaysAhead, streakWeek, weekdayName, type StreakHolds, type TodayDay, type WeekDay } from '@kurda/shared';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

/**
 * This week's seven days from the view's fourteen, laid out as the streak's week (shared `streakWeek`), with the rest
 * days and break days still to come from `holds`, since the view's days stop at today.
 */
export function thisWeek(days: readonly TodayDay[], today: string, startsOn: number, holds?: StreakHolds): WeekDay[] {
  return streakWeek({ today, recent: [...recentDays(days), ...(holds ? restDaysAhead(holds, today) : [])], startsOn });
}

const DOT = 36;

/**
 * The week in reading order, as on the website: each day's initial over a circle, filled with a check once learned,
 * with a snowflake when a freeze kept it, a moon on a rest day or a day of a break, today ringed, the others empty.
 * Read out as one line: the days learned, kept and rested.
 */
export function WeekRow({ week }: { week: readonly WeekDay[] }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const ice = hueSteps(scheme, 'blue');
  const dot = (day: WeekDay) => [
    { width: DOT, height: DOT, borderRadius: radii.pill },
    day.state === 'learned'
      ? { backgroundColor: colors.gold }
      : day.state === 'frozen'
        ? { backgroundColor: ice.wash }
        : day.state === 'missed' || day.state === 'rest'
          ? { backgroundColor: colors.controlTrack }
          : { borderWidth: day.state === 'today' ? 2.5 : 1.5, borderColor: day.state === 'today' ? colors.gold : colors.lockedMark },
  ];
  const learned = week.filter((d) => d.state === 'learned').length;
  const frozen = week.filter((d) => d.state === 'frozen').length;
  const rested = week.filter((d) => d.state === 'rest').length;
  const label = [
    t('lesson.streak.weekLearned', { count: formatNumber(learned, locale) }),
    frozen > 0 ? t('lesson.streak.weekFrozen', { count: formatNumber(frozen, locale) }) : null,
    rested > 0 ? t('lesson.streak.weekRest', { count: formatNumber(rested, locale) }) : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <View style={[styles.row, { flexDirection: dir.row }]} accessible accessibilityLabel={label} testID="daily-week">
      {week.map((day) => (
        <View key={day.date} style={styles.day} testID={`day-${day.state}`}>
          <Text style={[styles.name, { color: day.isToday ? colors.textPrimary : colors.textSecondary }, day.isToday && styles.today]} maxFontSizeMultiplier={1.3}>
            {weekdayName(day.weekday, locale, 'narrow')}
          </Text>
          <View style={[styles.dot, ...dot(day)]}>
            {day.state === 'learned' ? (
              <Icon name="check" size={18} color={colors.textOnGold} />
            ) : day.state === 'frozen' ? (
              <Icon name="ice" size={18} color={ice.deep} />
            ) : day.state === 'rest' ? (
              <Icon name="moon" size={17} color={colors.textSecondary} />
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { justifyContent: 'space-between' },
  day: { flex: 1, alignItems: 'center', gap: spacing.xs + 2 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  today: { fontWeight: typography.weights.bold },
  dot: { alignItems: 'center', justifyContent: 'center' },
});
