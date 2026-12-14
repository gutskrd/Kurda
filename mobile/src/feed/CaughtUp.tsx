import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';

/**
 * What the caught-up line offers besides the older posts, as on the website: an adult who has not learned today is
 * offered today's lesson, and anyone not known to be an adult is told it is a good place to stop, with the older posts
 * behind one press.
 */
export type CaughtUpOffer = 'lesson' | 'rest' | null;

/** Where For you's last days end on the wall: a quiet line saying so, with the older posts under it, newest first. */
export function CaughtUp({ offer = null, onLesson, onOlder }: { offer?: CaughtUpOffer; onLesson?: () => void; onOlder?: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const body = offer === 'rest' ? t('feed.caughtUp.rest') : offer === 'lesson' ? t('feed.caughtUp.lesson') : t('feed.caughtUp.body');
  return (
    <View style={[styles.line, { borderBottomColor: colors.separator }]} testID="feed-caught-up">
      {/* Read as one line; the button under it stays its own press. */}
      <View style={styles.words} accessible accessibilityLabel={`${t('feed.caughtUp.title')}. ${body}`}>
        <View style={[styles.mark, { borderColor: colors.accentText }]}>
          <Icon name="check" size={20} color={colors.accentText} />
        </View>
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('feed.caughtUp.title')}
        </Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>{body}</Text>
      </View>
      {offer === 'lesson' && onLesson ? (
        <ClayButton label={t('learn.continue.button')} tone="primary" size="compact" onPress={onLesson} testID="feed-caught-up-lesson" />
      ) : null}
      {offer === 'rest' && onOlder ? (
        <ClayButton label={t('feed.caughtUp.older')} variant="outline" size="compact" onPress={onOlder} testID="feed-caught-up-older" />
      ) : null}
    </View>
  );
}

const MARK = 44;

const styles = StyleSheet.create({
  line: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    paddingHorizontal: layout.gutter,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  words: { alignItems: 'center', gap: spacing.xs },
  mark: { width: MARK, height: MARK, borderRadius: radii.pill, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  body: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center', maxWidth: 320 },
});
