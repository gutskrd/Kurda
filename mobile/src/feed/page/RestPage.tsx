import { StyleSheet, View } from 'react-native';
import { useI18n } from '../../i18n/I18nContext';
import { EmptyScene } from '../../theme/EmptyScene';
import { useSceneWidth } from '../../theme/EmptyState';
import { ClayButton } from '../../theme/glass';
import { Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { layout, spacing, typography } from '../../theme/tokens';
import type { PageRoom } from './PostPage';

/**
 * A place to stop. `seen` is the last page, when there is nothing new; `pause` comes after a good while of reading,
 * with more behind it. A grown-up who has not learned today is offered the lesson; it is the one button here.
 */
export function RestPage({ why, width, height, room, onLesson }: { why: 'seen' | 'pause'; width: number; height: number; room: PageRoom; onLesson: (() => void) | null }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <View style={[styles.page, { width, height, paddingTop: room.top, paddingBottom: room.bottom, backgroundColor: colors.background }]} testID={`rest-page-${why}`}>
      <EmptyScene name="tortoise" width={useSceneWidth()} />
      <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
        {t(why === 'seen' ? 'feed.caughtUp.title' : 'page.pause.title')}
      </Text>
      <Text style={[styles.body, { color: colors.textSecondary }]}>{t('empty.tortoise')}</Text>
      {onLesson ? <ClayButton label={t('home.first.go')} tone="primary" onPress={onLesson} style={styles.go} testID="rest-page-lesson" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: layout.gutter },
  title: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center', marginTop: spacing.md },
  body: { fontSize: typography.sizes.text, lineHeight: 24, textAlign: 'center', maxWidth: 300 },
  go: { marginTop: spacing.md, minWidth: 220 },
});
