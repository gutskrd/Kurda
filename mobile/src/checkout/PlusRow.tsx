import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useNavigation } from '@react-navigation/native';
import { MEMBERS_BOX_FREE_GIFTS, MEMBERS_BOX_ZER } from '@kurda/shared';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { useCanBuy, useCheckout } from './CheckoutProvider';

/**
 * Hevalo+ in the shop, for a known adult whose checkout is open: a member's way to where their membership stands, and
 * for anyone else what members get each month, with the way to the plans. Plain and once, with nothing counting down.
 */
export function PlusRow(): React.JSX.Element | null {
  const { state } = useCheckout();
  const open = useCanBuy('plus');
  const navigation = useNavigation<RootNavigation>();
  const { colors, scheme } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  if (!open || !state.membership) return null;
  const gold = scheme === 'dark' ? colors.gold : colors.goldText;
  if (state.membership.member) {
    return (
      <PressableScale
        onPress={() => navigation.navigate('Plus')}
        accessibilityRole="button"
        accessibilityLabel={t('plus.member.title')}
        style={[styles.member, { flexDirection: dir.row, backgroundColor: colors.surface }]}
        testID="shop-plus-member"
      >
        <Icon name="crown" size={20} color={gold} />
        <Text style={[styles.text, styles.grow, dir.text, { color: colors.textPrimary }]}>{t('plus.member.title')}</Text>
        <Icon name="chevron-right" size={18} color={colors.textSecondary} style={dir.flip ?? undefined} />
      </PressableScale>
    );
  }
  return (
    <View style={[styles.offer, { backgroundColor: colors.surface, borderColor: colors.gold }]} testID="shop-plus-offer">
      <View style={[styles.title, { flexDirection: dir.row }]}>
        <Icon name="crown" size={20} color={gold} />
        <Text style={[styles.name, { color: gold }]}>{t('profile.premium')}</Text>
      </View>
      <Text style={[styles.text, dir.text, { color: colors.textPrimary }]}>
        {t('shop.plus.pitch', { zer: formatNumber(MEMBERS_BOX_ZER, locale), gifts: formatNumber(MEMBERS_BOX_FREE_GIFTS, locale) })}
      </Text>
      <ClayButton label={t('shop.plus.see')} variant="outline" onPress={() => navigation.navigate('Plus', { from: 'shop' })} testID="shop-plus-see" />
    </View>
  );
}

const styles = StyleSheet.create({
  member: { alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, padding: spacing.md, marginTop: spacing.md },
  offer: { borderRadius: radii.md, borderWidth: 1.5, padding: spacing.md, gap: spacing.sm, marginTop: spacing.md },
  title: { alignItems: 'center', gap: spacing.sm },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  text: { fontSize: typography.sizes.text, lineHeight: 23 },
  grow: { flex: 1 },
});
