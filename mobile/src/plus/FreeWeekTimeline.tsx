/**
 * What a free week holds, day by day, on the Hevalo+ page: everything opens today, a reminder comes before it ends,
 * and the plan starts on its last day. Seeing the reminder and the first charge dated takes the fear out of starting.
 */
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { useTheme } from '../theme/ThemeProvider';
import { Icon, type IconName } from '../theme/Icon';
import { radii, spacing, typography } from '../theme/tokens';

/** How wide each step's mark is; the line between the marks runs down its middle. */
const MARK = 36;

export interface FreeWeekDays {
  /** the day the reminder comes, as the page writes a day ("5 January") */
  remind: string;
  /** the day the plan starts and is first paid for */
  starts: string;
  /** what the plan then costs with its period ("€34.99 a year") */
  billed: string;
}

export function FreeWeekTimeline({ remind, starts, billed }: FreeWeekDays): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const steps: { key: string; icon: IconName; when: string; what: string }[] = [
    { key: 'today', icon: 'crown', when: t('plus.timeline.today'), what: t('plus.timeline.todayText') },
    { key: 'remind', icon: 'bell', when: remind, what: t('plus.timeline.remindText') },
    { key: 'starts', icon: 'calendar', when: starts, what: t('plus.timeline.startText', { price: billed }) },
  ];
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]} testID="plus-timeline">
      <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('plus.timeline.title')}
      </Text>
      <View>
        {steps.map((step, i) => (
          <View key={step.key} style={[styles.step, { flexDirection: dir.row }]} accessible accessibilityLabel={`${step.when}. ${step.what}`}>
            <View style={styles.rail}>
              <View style={[styles.mark, { backgroundColor: i === 0 ? colors.gold : `${colors.gold}29` }]}>
                <Icon name={step.icon} size={18} color={i === 0 ? colors.textOnGold : colors.goldText} />
              </View>
              {i < steps.length - 1 ? <View style={[styles.line, { backgroundColor: `${colors.gold}55` }]} /> : null}
            </View>
            <View style={[styles.words, i < steps.length - 1 && styles.wordsSpaced]}>
              <Text style={[styles.when, dir.text, { color: colors.textPrimary }]}>{step.when}</Text>
              <Text style={[styles.what, dir.text, { color: colors.textSecondary }]}>{step.what}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.xl, borderWidth: 1, padding: spacing.md, gap: spacing.md },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  step: { gap: spacing.md },
  rail: { width: MARK, alignItems: 'center' },
  mark: { width: MARK, height: MARK, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  // The line runs on to the next mark, so the three steps read as one stretch of time.
  line: { width: 2, flex: 1, marginVertical: spacing.xs, borderRadius: radii.pill },
  words: { flex: 1, gap: 2, paddingTop: spacing.xs },
  wordsSpaced: { paddingBottom: spacing.lg },
  when: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  what: { fontSize: typography.sizes.text, lineHeight: 23 },
});
