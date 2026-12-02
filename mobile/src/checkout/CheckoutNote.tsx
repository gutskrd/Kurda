import { StyleSheet, Text, View } from 'react-native';
import { packZer, plusPlanForProduct, zerPackForProduct } from '@kurda/shared';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import type { CheckoutStatus, CheckoutTrouble } from './checkout';
import { useCheckout } from './CheckoutProvider';

const TROUBLE: Record<CheckoutTrouble, TranslationKey> = {
  store: 'checkout.failed.store',
  network: 'checkout.failed.store',
  unavailable: 'checkout.failed.unavailable',
  otherAccount: 'checkout.failed.otherAccount',
  notAllowed: 'checkout.failed.notAllowed',
  invalid: 'checkout.failed.invalid',
};

/** Whether a status is about what this screen sells: a pack in the shop, a plan on the Hevalo+ page; a restore on both. */
function concerns(status: CheckoutStatus, kind: 'zer' | 'plus'): boolean {
  if (status.phase === 'idle' || status.phase === 'buying') return false;
  if (status.phase === 'restoring' || status.phase === 'restored') return true;
  const id = status.productId;
  if (!id) return true;
  return kind === 'zer' ? zerPackForProduct(id) !== null : plusPlanForProduct(id) !== null;
}

/** What a status says, and whether it is good news, news to wait on, or trouble. */
export function statusWords(status: CheckoutStatus, t: (key: TranslationKey, vars?: Record<string, string | number>) => string, n: (v: number) => string): { text: string; tone: 'done' | 'wait' | 'trouble' } | null {
  switch (status.phase) {
    case 'confirming':
      return { text: t('checkout.confirming'), tone: 'wait' };
    case 'restoring':
      return { text: t('checkout.restoring'), tone: 'wait' };
    case 'done': {
      if (status.answer.kind === 'plus') return { text: t('checkout.plusLanded'), tone: 'done' };
      if (status.answer.kind === 'plus_gift') return { text: t('bag.news.landed', { item: 'Hevalo+' }), tone: 'done' };
      const pack = zerPackForProduct(status.productId);
      return { text: t('checkout.zerLanded', { zer: n(pack ? packZer(pack) : status.answer.zer) }), tone: 'done' };
    }
    case 'pending':
      return { text: t('checkout.pending'), tone: 'wait' };
    case 'cancelled':
      return { text: t('checkout.cancelled'), tone: 'wait' };
    case 'kept':
      return { text: t('checkout.kept'), tone: 'wait' };
    case 'failed':
      return { text: t(TROUBLE[status.why]), tone: 'trouble' };
    case 'restored':
      return { text: t(status.count > 0 ? 'checkout.restored' : 'checkout.restoredNone'), tone: 'done' };
    default:
      return null;
  }
}

/**
 * What became of the latest purchase or restore, said once and calmly where it was started, until it is closed or the
 * next one starts. Read out as it changes.
 */
export function CheckoutNote({ kind }: { kind: 'zer' | 'plus' }): React.JSX.Element | null {
  const { state, dismiss } = useCheckout();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  if (!concerns(state.status, kind)) return null;
  const words = statusWords(state.status, t, (v) => formatNumber(v, locale));
  if (!words) return null;
  const settled = words.tone !== 'wait' || state.status.phase === 'pending' || state.status.phase === 'cancelled' || state.status.phase === 'kept';
  return (
    <View style={[styles.note, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]} testID="checkout-note">
      <Icon name={words.tone === 'done' ? 'check' : words.tone === 'trouble' ? 'alert' : 'clock'} size={18} color={words.tone === 'trouble' ? colors.danger : colors.textPrimary} />
      <Text style={[styles.text, dir.text, { color: colors.textPrimary }]} accessibilityLiveRegion="polite" accessibilityRole={words.tone === 'trouble' ? 'alert' : undefined}>
        {words.text}
      </Text>
      {settled ? (
        <Pressable onPress={dismiss} accessibilityRole="button" accessibilityLabel={t('common.close')} style={styles.close}>
          <Icon name="close" size={16} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, padding: spacing.md },
  text: { flex: 1, fontSize: typography.sizes.text, lineHeight: 22 },
  close: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
});
