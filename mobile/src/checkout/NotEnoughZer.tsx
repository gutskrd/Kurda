import { StyleSheet, Text, View } from 'react-native';
import { PLUS_ON_SALE } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { isKnownAdult } from '../gifts/nudges';
import { useI18n } from '../i18n/I18nContext';
import { ClayButton } from '../theme/glass';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { useCanBuy } from './CheckoutProvider';

/**
 * Not enough Zêr for something: "Get Zêr" for a known adult who can buy it, where there is somewhere for it to lead
 * (`onGetZer`), with what members earn while Hevalo+ is on sale; for anyone else only the way to learning, and nothing
 * that suggests buying.
 */
export function NotEnoughZer({ onEarnMore, onGetZer }: { onEarnMore: () => void; onGetZer?: () => void }): React.JSX.Element {
  const { user } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const canBuy = useCanBuy('zer') && onGetZer !== undefined;
  const pitch = PLUS_ON_SALE && isKnownAdult(user);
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
