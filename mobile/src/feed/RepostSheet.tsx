import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { Icon, type IconName } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { quoteClosedKey } from '../composer/ReplyRule';
import type { FeedItem } from './types';

/**
 * What the repost button offers on a written post: Repost (or Undo repost) as it always did, and Quote, which opens the
 * composer with the post under it. A reader the post's rule leaves out sees Quote off, with the reason under it.
 */
export function RepostSheet({
  item,
  reposted,
  onRepost,
  onQuote,
  onClose,
}: {
  item: Pick<FeedItem, 'canReply' | 'replyRule'>;
  reposted: boolean;
  onRepost: () => void;
  onQuote: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const quotable = item.canReply !== false;
  return (
    <BottomSheet visible onClose={onClose} testID="repost-sheet">
      <View style={styles.body}>
        <Row icon={reposted ? 'repost-done' : 'repost'} tint={reposted ? colors.success : undefined} label={reposted ? t('repost.undo') : t('repost.do')} onPress={onRepost} />
        <Row icon="quotes" label={t('quote.do')} disabled={!quotable} onPress={onQuote} />
        {quotable ? null : (
          <Text style={[styles.note, dir.text, { color: colors.textSecondary }]} testID="repost-sheet-note">
            {t(quoteClosedKey(item.replyRule))}
          </Text>
        )}
      </View>
    </BottomSheet>
  );
}

function Row({ icon, tint, label, disabled = false, onPress }: { icon: IconName; tint?: string; label: string; disabled?: boolean; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.row, { flexDirection: dir.row }, disabled && styles.off, pressed && { backgroundColor: colors.controlTrack }]}
    >
      <Icon name={icon} size={20} color={tint ?? colors.textPrimary} />
      <Text style={[styles.label, dir.text, { color: colors.textPrimary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { gap: 2, paddingBottom: spacing.sm },
  row: { alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH_TARGET + 4, paddingHorizontal: spacing.sm, borderRadius: radii.md },
  label: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  off: { opacity: 0.4 },
  note: { fontSize: typography.sizes.text, paddingHorizontal: spacing.sm, paddingTop: spacing.xs },
});
