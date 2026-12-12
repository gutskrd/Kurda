import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';

/** Where For you's last days end on the wall: a quiet line saying so, with the older posts under it, newest first. */
export function CaughtUp(): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={[styles.line, { borderBottomColor: colors.separator }]} accessible testID="feed-caught-up">
      <View style={[styles.mark, { borderColor: colors.accentText }]}>
        <Icon name="check" size={20} color={colors.accentText} />
      </View>
      <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('feed.caughtUp.title')}
      </Text>
      <Text style={[styles.body, { color: colors.textSecondary }]}>{t('feed.caughtUp.body')}</Text>
    </View>
  );
}

const MARK = 44;

const styles = StyleSheet.create({
  line: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    paddingHorizontal: layout.gutter,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  mark: { width: MARK, height: MARK, borderRadius: radii.pill, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  body: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center', maxWidth: 320 },
});
