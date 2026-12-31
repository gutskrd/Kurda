import { StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { AskWhenBack } from '../net/backOnline';
import { heldDim } from './MotionParts';
import { Loading } from './Loading';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';
import { spacing, typography } from './tokens';

/** Where a list read a page at a time stands at its far end. */
export type PageState = 'more' | 'loading' | 'failed' | 'end';

/**
 * The far end of a list read a page at a time: the next page on its way, a page that did not come with another try
 * (a list never simply stops, and goes on by itself once the connection is back), or, with `endLabel`, that everything has been seen.
 */
export function PageFoot({ state, onRetry, endLabel }: { state: PageState; onRetry: () => void; endLabel?: string }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  if (state === 'loading') return <Loading style={styles.foot} />;
  if (state === 'failed') {
    return (
      <View style={[styles.foot, styles.failed]} accessibilityLiveRegion="polite" testID="page-failed">
        <AskWhenBack ask={onRetry} />
        <Text style={[styles.note, { color: colors.textSecondary }]}>{t('list.moreFailed')}</Text>
        <Pressable onPress={onRetry} accessibilityRole="button" style={({ pressed }) => [styles.retry, pressed && heldDim]} testID="page-retry">
          <Text style={[styles.retryText, { color: colors.primary }]}>{t('common.retry')}</Text>
        </Pressable>
      </View>
    );
  }
  if (state === 'end' && endLabel) {
    return (
      <Text style={[styles.foot, styles.note, styles.end, { color: colors.textSecondary }]} testID="page-end">
        {endLabel}
      </Text>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  foot: { marginVertical: spacing.md },
  failed: { alignItems: 'center' },
  note: { fontSize: typography.sizes.text, textAlign: 'center' },
  end: { paddingHorizontal: spacing.lg },
  retry: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.md },
  retryText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
