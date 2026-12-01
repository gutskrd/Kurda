import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { ZER_PACKS, packZer, type ZerPack } from '@kurda/shared';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { sectionLabel } from '../theme/fonts';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { CheckoutNote } from './CheckoutNote';
import { useCanBuy, useCheckout } from './CheckoutProvider';

/**
 * "Get Zêr": the packs, each at the price the phone's app store gives it in this storefront, the bigger ones with their
 * bonus apart from the pack's own Zêr. A tap opens the store's own purchase sheet, which is where the purchase is
 * confirmed; what came of it is said underneath, with how paying works and that Zêr stays in Hevalo. Shown only to a
 * known adult whose checkout is open, and only the packs the store lists.
 */
export function ZerPacks({ heading = true }: { heading?: boolean }): React.JSX.Element | null {
  const { state, buy } = useCheckout();
  const open = useCanBuy('zer');
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const packs = ZER_PACKS.filter((pack) => state.products[pack.productId]);
  if (!open || packs.length === 0) return null;
  const busy = state.status.phase === 'buying' || state.status.phase === 'confirming' || state.status.phase === 'restoring';
  return (
    <View style={styles.wrap} testID="zer-packs">
      {heading ? <Text style={[styles.heading, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">{t('gift.getZer')}</Text> : null}
      <Text style={[styles.lead, dir.text, { color: colors.textSecondary }]}>{t('checkout.packs.lead')}</Text>
      <View style={[styles.grid, { flexDirection: dir.row }]}>
        {packs.map((pack) => (
          <PackCard
            key={pack.productId}
            pack={pack}
            price={state.products[pack.productId]!.price}
            busy={busy && 'productId' in state.status && state.status.productId === pack.productId}
            disabled={busy}
            onBuy={() => buy(pack.productId)}
          />
        ))}
      </View>
      <CheckoutNote kind="zer" />
      <Text style={[styles.fine, dir.text, { color: colors.textSecondary }]}>{t('checkout.zerNote')}</Text>
      <Text style={[styles.fine, dir.text, { color: colors.textSecondary }]}>{t('checkout.payNote')}</Text>
    </View>
  );
}

function PackCard({ pack, price, busy, disabled, onBuy }: { pack: ZerPack; price: string; busy: boolean; disabled: boolean; onBuy: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const n = (v: number) => formatNumber(v, locale);
  return (
    <PressableScale
      onPress={onBuy}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      accessibilityLabel={[t('checkout.pack.a11y', { zer: n(packZer(pack)), price }), pack.bonus > 0 ? t('checkout.pack.bonus', { zer: n(pack.bonus) }) : null].filter(Boolean).join(', ')}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator, opacity: disabled && !busy ? 0.6 : 1 }]}
      testID={`zer-pack-${pack.productId}`}
    >
      <View style={[styles.amount, { flexDirection: dir.row }]}>
        <Icon name="coin" size={20} color={colors.gold} />
        <Text style={[styles.zer, { color: colors.textPrimary }]}>{n(pack.zer)}</Text>
      </View>
      {pack.bonus > 0 ? (
        <View style={[styles.bonus, { backgroundColor: `${colors.gold}29` }]}>
          <Text style={[styles.bonusText, { color: colors.goldText }]}>{t('checkout.pack.bonus', { zer: n(pack.bonus) })}</Text>
        </View>
      ) : null}
      {busy ? <ActivityIndicator color={colors.textPrimary} /> : <Text style={[styles.price, { color: colors.textPrimary }]}>{price}</Text>}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, paddingTop: spacing.md },
  heading: { ...sectionLabel },
  lead: { fontSize: typography.sizes.text, lineHeight: 22 },
  grid: { flexWrap: 'wrap', gap: spacing.sm },
  card: { flexBasis: '31%', flexGrow: 1, minHeight: 104, borderRadius: radii.md, borderWidth: StyleSheet.hairlineWidth, padding: spacing.sm, gap: spacing.xs, alignItems: 'center', justifyContent: 'center' },
  amount: { alignItems: 'center', gap: spacing.xs },
  zer: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  bonus: { borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  bonusText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  price: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  fine: { fontSize: typography.sizes.text, lineHeight: 20 },
});
