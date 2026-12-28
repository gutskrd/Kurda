import { StyleSheet } from 'react-native';
import type { RojItem } from '@kurda/shared';
import { linkUrl } from '../feed/api';
import { People } from '../feed/PostSheet';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing, typography } from '../theme/tokens';

/**
 * Passing somebody's day on to friends and groups, as a post is. It opens to each of them by their own right, so one shared
 * with friends alone says so before it is sent.
 */
export function ShareDay({ item, name, onClose }: { item: RojItem; name: string; onClose: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <BottomSheet visible title={t('share.withFriends')} detents={HEIGHTS} toEdge onClose={onClose} contentStyle={styles.sheet} testID="share-day">
      <SheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        {item.friendsOnly ? <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t('roj.share.friends', { name })}</Text> : null}
        <People text={linkUrl({ type: 'day', id: item.id })} onClose={onClose} />
      </SheetScrollView>
    </BottomSheet>
  );
}

const HEIGHTS = [0.62, 1] as const;

const styles = StyleSheet.create({
  // The rows run to the sheet's edges, and take the gutter inside.
  sheet: { paddingHorizontal: 0 },
  body: { paddingBottom: spacing.sm },
  note: { paddingHorizontal: layout.gutter, paddingBottom: spacing.sm, fontSize: typography.sizes.text },
});
