import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { plusGiftForProduct, plusPlanForProduct, zerPackForProduct } from '@kurda/shared';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { contactSupport } from '../legal/links';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import type { CheckoutStatus, CheckoutTrouble } from './checkout';
import { ZerLanded } from './CheckoutMoments';
import { useCheckout } from './CheckoutProvider';

const TROUBLE: Record<CheckoutTrouble, TranslationKey> = {
  store: 'checkout.failed.store',
  network: 'checkout.failed.network',
  unavailable: 'checkout.failed.unavailable',
  otherAccount: 'checkout.failed.otherAccount',
  notAllowed: 'checkout.failed.notAllowed',
  invalid: 'checkout.failed.invalid',
};

/** What a screen sells: Zêr packs, Hevalo+ plans, or Hevalo+ for a friend in the gift sheet. */
export type CheckoutNoteKind = 'zer' | 'plus' | 'gift';

/**
 * Whether a status is about what this screen sells: a pack in the shop, a plan on the Hevalo+ page, a gift in the gift
 * sheet; a restore on the pages that offer one.
 */
function concerns(status: CheckoutStatus, kind: CheckoutNoteKind): boolean {
  if (status.phase === 'idle' || status.phase === 'buying') return false;
  if (status.phase === 'restoring' || status.phase === 'restored') return kind !== 'gift';
  const id = status.productId;
  if (!id) return kind !== 'gift';
  return kind === 'zer' ? zerPackForProduct(id) !== null : kind === 'plus' ? plusPlanForProduct(id) !== null : plusGiftForProduct(id) !== null;
}

/** What a status says, and whether it is good news, news to wait on, or trouble. */
export function statusWords(status: CheckoutStatus, t: (key: TranslationKey, vars?: Record<string, string | number>) => string): { text: string; tone: 'done' | 'wait' | 'trouble' } | null {
  switch (status.phase) {
    case 'confirming':
      return { text: t('checkout.confirming'), tone: 'wait' };
    case 'restoring':
      return { text: t('checkout.restoring'), tone: 'wait' };
    case 'done':
      // a pack that landed plays its moment instead (CheckoutMoments)
      if (status.answer.kind === 'zer') return status.answer.granted ? null : { text: t('checkout.held'), tone: 'wait' };
      if (status.answer.kind === 'plus_gift') return { text: t('bag.news.landed', { item: 'Hevalo+' }), tone: 'done' };
      return { text: t('checkout.plusLanded'), tone: 'done' };
    case 'pending':
      return { text: t('checkout.pending'), tone: 'wait' };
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

/** Trouble that is worth trying again at once: a sheet that failed or could not reach the store, or a kept purchase. */
function retryable(status: CheckoutStatus): boolean {
  return status.phase === 'kept' || (status.phase === 'failed' && status.productId !== null && (status.why === 'store' || status.why === 'network'));
}

/**
 * What became of the latest purchase or restore, said once and calmly where it was started, until it is closed or the
 * next one starts, with the way to try again where trying again can help. A pack that landed plays its moment instead
 * (CheckoutMoments); a plan's welcome is the Hevalo+ page's own. Read out as it changes.
 */
export function CheckoutNote({ kind }: { kind: CheckoutNoteKind }): React.JSX.Element | null {
  const { state, dismiss, retry } = useCheckout();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const { status } = state;
  const shown = concerns(status, kind);
  const words = shown ? statusWords(status, t) : null;
  const landed = shown && status.phase === 'done' && status.answer.kind === 'zer' && status.answer.granted ? status : null;
  const welcome = status.phase === 'done' && status.answer.kind === 'plus';
  const text = words && !welcome ? words.text : null;
  // VoiceOver does not read a polite live region by itself; TalkBack does
  useEffect(() => {
    if (text && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility?.(text);
  }, [text]);
  // A purchase that fails here is felt as it fails, as a Zêr one is; not again when the note is drawn anew.
  const failed = shown && status.phase === 'failed' ? status : null;
  const feltFailure = useRef(failed);
  useEffect(() => {
    if (failed && failed !== feltFailure.current) haptic('error');
    feltFailure.current = failed;
  }, [failed]);
  if (landed && landed.answer.kind === 'zer') return <ZerLanded productId={landed.productId} answer={landed.answer} onDone={dismiss} />;
  if (!words || welcome) return null;
  const settled = status.phase !== 'confirming' && status.phase !== 'restoring';
  return (
    <View style={[styles.note, { backgroundColor: colors.controlTrack }]} testID="checkout-note">
      <View style={[styles.line, { flexDirection: dir.row }]}>
        <Icon name={words.tone === 'done' ? 'check' : words.tone === 'trouble' ? 'alert' : 'clock'} size={18} color={words.tone === 'trouble' ? colors.danger : colors.textPrimary} grows />
        <Text style={[styles.text, dir.text, { color: colors.textPrimary }]} accessibilityLiveRegion="polite" accessibilityRole={words.tone === 'trouble' ? 'alert' : undefined}>
          {words.text}
        </Text>
        {settled ? (
          <Pressable onPress={dismiss} accessibilityRole="button" accessibilityLabel={t('common.close')} style={({ pressed }) => [styles.close, pressed && heldDim]}>
            <Icon name="close" size={16} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {retryable(status) ? <ClayButton label={t('common.retry')} variant="outline" onPress={retry} testID="checkout-retry" /> : null}
      {status.phase === 'failed' && status.why === 'invalid' ? (
        <ClayButton label={t('settings.support')} variant="outline" onPress={() => void contactSupport(t)} testID="checkout-support" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  line: { alignItems: 'center', gap: spacing.sm },
  text: { flex: 1, fontSize: typography.sizes.text, lineHeight: 23 },
  close: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
});
