import { StyleSheet, View } from 'react-native';
import type { GiftCatalogItem, GiftConfirmDetails } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber, sideBySide } from '../i18n/format';
import { useDirection } from '../reports/direction';
import { ItemArt } from '../shop/ItemFilters';
import { useZerValue } from '../shop/value';
import { SheetScrollView } from '../theme/BottomSheet';
import { display } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { HoldButton } from '../theme/HoldButton';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { pickerStyles } from './pickerStyles';
import { countedName } from './quantity';

/**
 * The second look at a big gift, asked for by the server: the gift, who it is for, and what it costs in money and in
 * Zêr, said large, with a send that is held rather than pressed and a plain "Go back" that changes nothing.
 */
export function BigGiftConfirm({
  item,
  quantity,
  names,
  details,
  busy,
  note,
  onConfirm,
  onBack,
}: {
  item: GiftCatalogItem;
  /** how many each recipient gets */
  quantity: number;
  names: string[];
  details: GiftConfirmDetails;
  busy: boolean;
  note: string | null;
  onConfirm: () => void;
  onBack: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const value = useZerValue();
  const dir = useDirection();
  return (
    <SheetScrollView contentContainerStyle={[pickerStyles.body, styles.confirm]} testID="gift-confirm">
      <ItemArt category={item.category} path={item.assetUrl} width={120} loop />
      <Text style={[styles.confirmTitle, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('gift.confirm.title')}
      </Text>
      <Text style={[pickerStyles.note, pickerStyles.center, { color: colors.textSecondary }]}>
        {sideBySide([countedName(item.name, quantity, t, locale), t('gift.confirm.for', { names: names.join(', ') })], locale)}
      </Text>
      <Text style={[styles.confirmMoney, { color: colors.textPrimary }]}>{value(details.total)}</Text>
      <View style={[pickerStyles.priceRow, { flexDirection: dir.row }]}>
        <Icon name="coin" size={14} color={colors.gold} grows />
        <Text style={[pickerStyles.price, { color: colors.textPrimary }]}>{t('gift.confirm.zer', { zer: formatNumber(details.total, locale) })}</Text>
      </View>
      <Text style={[pickerStyles.note, pickerStyles.center, { color: colors.textSecondary }]}>{t('gift.confirm.note')}</Text>
      {note ? (
        <Text style={[pickerStyles.note, pickerStyles.center, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}
      <View style={styles.confirmActions}>
        {/* Held, not pressed: a gift this big cannot go by a slip. */}
        <HoldButton label={t('press.holdToSend')} busy={busy} onConfirm={onConfirm} testID="gift-big-send" />
        <ClayButton label={t('gift.confirm.back')} variant="outline" size="large" disabled={busy} onPress={onBack} />
      </View>
    </SheetScrollView>
  );
}

const styles = StyleSheet.create({
  confirm: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.sm },
  confirmTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  confirmMoney: { ...display(typography.sizes.title), fontVariant: ['tabular-nums'] },
  confirmActions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.sm },
});
