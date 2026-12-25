import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { NextGlow } from './GardenSays';

/**
 * The next ring of land: what it takes to open it and the button that does, which glows once opening it is the thing
 * to do next; or, with every ring open, the line that says the hill is the learner's.
 */
export function LandCard({
  next,
  gems,
  glows,
  busy,
  number,
  onOpen,
}: {
  next: { price: number; dropsLeft: number } | null;
  gems: number;
  glows: boolean;
  busy: boolean;
  number: (n: number) => string;
  onOpen: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  if (!next) return <Text style={[styles.line, styles.center, { color: colors.textSecondary }]}>{t('garden.land.all')}</Text>;
  const drops = next.dropsLeft > 0 ? t('garden.land.drops', { count: number(next.dropsLeft) }) : null;
  return (
    <View style={[styles.land, { backgroundColor: colors.surface }]} testID="garden-land">
      <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('garden.land.title')}
      </Text>
      <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{drops ?? t('garden.land.sub')}</Text>
      <View>
        {glows ? <NextGlow style={styles.glow} /> : null}
        <ClayButton
          label={t('garden.land.price', { count: number(next.price) })}
          icon="gem"
          variant="outline"
          busy={busy}
          disabled={drops !== null || gems < next.price}
          whyDisabled={drops ?? t('gems.short', { count: number(next.price - gems) })}
          onPress={onOpen}
          testID="garden-open-land"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  land: { gap: spacing.sm, padding: spacing.md, borderRadius: radii.lg },
  glow: { position: 'absolute', top: -spacing.xs, bottom: -spacing.xs, left: -spacing.xs, right: -spacing.xs, borderRadius: radii.lg },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  line: { fontSize: typography.sizes.text },
  center: { textAlign: 'center' },
});
