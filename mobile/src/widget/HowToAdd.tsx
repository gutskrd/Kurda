import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { useDirection } from '../reports/direction';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';

/** One phone's way to add the widget, in a few numbered steps. */
export function HowToAdd({ title, steps }: { title: string; steps: string[] }): React.JSX.Element {
  const { colors } = useTheme();
  const { locale } = useI18n();
  const dir = useDirection();
  return (
    <View style={styles.how}>
      <Text style={[styles.howTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {title}
      </Text>
      {steps.map((step, i) => (
        <View key={step} style={[styles.step, { flexDirection: dir.row }]}>
          <View style={[styles.stepNumber, { backgroundColor: colors.controlTrack }]}>
            <Text style={[styles.stepNumberText, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
              {formatNumber(i + 1, locale)}
            </Text>
          </View>
          <Text style={[styles.stepText, dir.text, { color: colors.textSecondary }]}>{step}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  how: { paddingHorizontal: layout.gutter, paddingTop: spacing.md, gap: spacing.sm },
  howTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  step: { alignItems: 'flex-start', gap: spacing.ms },
  stepNumber: { width: 26, height: 26, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  stepNumberText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  stepText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 22, paddingTop: 2 },
});
