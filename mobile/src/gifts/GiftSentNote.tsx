import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { MenuIn, PressableScale, heldDim } from '../theme/MotionParts';
import { useI18n } from '../i18n/I18nContext';
import { sideBySide } from '../i18n/format';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from '../theme/Icon';
import { radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useDirection } from '../reports/direction';
import { countedName } from './quantity';

/**
 * After a gift from the shop: where it went. The API posts it into the chat with that friend, so the shop says so and
 * offers the way there, saying how many when several went ("3 × Gul"). It arrives growing a little and fading in; only
 * the fade under Reduce Motion.
 */
export function GiftSentNote({
  itemName,
  quantity = 1,
  to,
  onOpenChat,
  onDismiss,
}: {
  itemName: string;
  /** how many of it went; one when left out */
  quantity?: number;
  to: string;
  onOpenChat: () => void;
  onDismiss: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <MenuIn
        style={[styles.note, { backgroundColor: colors.background, borderColor: colors.gold, shadowColor: colors.softShadow }]}
        accessibilityLiveRegion="polite"
        accessibilityRole="summary"
      >
        <View style={[styles.row, { flexDirection: dir.row }]}>
          <Icon name="gift" size={22} color={colors.gold} />
          <View style={styles.text}>
            <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{t('gift.sent', { name: to })}</Text>
            <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>
              {sideBySide([countedName(itemName, quantity, t, locale), t('gift.shop.inChat', { name: to })], locale)}
            </Text>
          </View>
          <Pressable
            onPress={onDismiss}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('social.close')}
            style={({ pressed }) => [styles.close, pressed && heldDim]}
          >
            <Icon name="close" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>
        <PressableScale
          onPress={onOpenChat}
          accessibilityRole="button"
          style={[styles.open, { flexDirection: dir.row, backgroundColor: colors.primary }]}
        >
          <Icon name="chat" size={16} color={colors.textOnPrimary} grows />
          <Text style={[styles.openText, { color: colors.textOnPrimary }]}>{t('gift.shop.openChat')}</Text>
        </PressableScale>
      </MenuIn>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.md, right: spacing.md, bottom: spacing.xl, alignItems: 'center' },
  note: {
    width: '100%',
    maxWidth: 520,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    padding: spacing.md,
    gap: spacing.sm,
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  row: { alignItems: 'flex-start', gap: spacing.sm },
  text: { flex: 1, gap: 2 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  body: { fontSize: typography.sizes.text },
  close: { padding: 4 },
  open: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: radii.pill,
  },
  openText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
