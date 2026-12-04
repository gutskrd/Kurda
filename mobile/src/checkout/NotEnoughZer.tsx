import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useI18n } from '../i18n/I18nContext';
import { ClayButton } from '../theme/glass';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { useCanBuy } from './CheckoutProvider';

/**
 * Not enough Zêr for something: "Get Zêr" for a known adult who can buy it, where there is somewhere for it to lead
 * (`onGetZer`), with what members earn where Hevalo+ can be bought; for anyone else, and wherever the server keeps
 * buying shut, only the way to learning and nothing that suggests buying.
 */
export function NotEnoughZer({ onEarnMore, onGetZer }: { onEarnMore: () => void; onGetZer?: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const canBuy = useCanBuy('zer') && onGetZer !== undefined;
  const pitch = useCanBuy('plus');
  return (
    <View style={styles.wrap} testID="not-enough-zer">
      <Text style={[styles.text, { color: colors.textSecondary }]}>
        {t('shop.notEnough', { currency: 'Zêr' })}
        {pitch ? ` ${t('shop.earnMoreZer')}` : ''}
      </Text>
      {canBuy ? <ClayButton label={t('gift.getZer')} tone="primary" onPress={onGetZer} style={styles.stretch} testID="get-zer" /> : null}
      <ClayButton label={t('shop.earnZer')} tone={canBuy ? 'neutral' : 'primary'} variant={canBuy ? 'outline' : 'solid'} onPress={onEarnMore} style={canBuy ? styles.stretch : undefined} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', alignItems: 'center', gap: spacing.sm },
  text: { textAlign: 'center', fontSize: typography.sizes.text },
  stretch: { alignSelf: 'stretch' },
});
