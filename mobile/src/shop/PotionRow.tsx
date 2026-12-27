import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { POTION_CAP, POTION_GEWHER } from '@kurda/shared';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { PotionFlask } from '../hearts/art';
import { buyPotion, readPotions } from '../hearts/potions';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { PricePill } from './PricePill';
import { ART } from './YoursRow';

/**
 * Potions for lessons in the Shop, as a row beside your bird and your garden: what one does, how many you hold of the
 * most you can, and the gems it costs, which buy one there and then. The count is the server's.
 */
export function PotionRow({ gewher, onGems }: { gewher: number; onGems: (gewher: number) => void }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { client } = useAuth();
  const { colors } = useTheme();
  const dir = useDirection();
  const [potions, setPotions] = useState<number | null>(null);
  const [buying, setBuying] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const live = useRef(true);
  const number = (n: number): string => formatNumber(n, locale);

  useEffect(() => {
    live.current = true;
    void readPotions(client).then((n) => {
      if (live.current && n !== null) setPotions(n);
    });
    return () => {
      live.current = false;
    };
  }, [client]);

  const buy = async (): Promise<void> => {
    setBuying(true);
    setSaid(null);
    const res = await buyPotion(client);
    if (!live.current) return;
    setBuying(false);
    if (!res.ok) {
      haptic('error');
      setSaid(describeError(res.error, t));
      return;
    }
    haptic('tap');
    playSound('bought');
    setPotions(res.potions);
    onGems(res.gewher);
    setSaid(t('garden.shop.potionBought'));
  };

  const full = potions !== null && potions >= POTION_CAP;
  const short = Math.max(0, POTION_GEWHER - gewher);
  return (
    <View style={[styles.row, dir.rtl ? styles.rowMirrored : null, { flexDirection: dir.row, backgroundColor: colors.glassFill }]} testID="shop-potion">
      <View style={styles.art}>
        <PotionFlask size={ART} />
      </View>
      <View style={styles.main}>
        <View style={[styles.title, { flexDirection: dir.row }]}>
          <Text style={[styles.name, dir.text, { color: colors.textPrimary }]}>{t('potions.name')}</Text>
          {potions !== null ? (
            <Text
              style={[styles.line, styles.count, { color: colors.textSecondary }]}
              accessibilityLabel={t('garden.shop.potionHeld', { count: number(potions), most: number(POTION_CAP) })}
              testID="shop-potion-held"
            >
              {`${number(potions)}/${number(POTION_CAP)}`}
            </Text>
          ) : null}
        </View>
        <Text style={[styles.line, dir.text, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
          {said ?? t('potions.does')}
        </Text>
      </View>
      <PricePill
        icon="gem"
        amount={number(POTION_GEWHER)}
        ready={potions !== null && !full && short === 0}
        busy={buying}
        whyNot={potions === null ? null : full ? t('garden.shop.potionFull') : t('gems.short', { count: number(short) })}
        accessibilityLabel={t('garden.shop.buyPotion', { price: number(POTION_GEWHER) })}
        onPress={() => void buy()}
        testID="shop-buy-potion"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: spacing.md, borderRadius: radii.md, padding: spacing.sm, paddingRight: spacing.md, minHeight: 64 },
  rowMirrored: { paddingRight: spacing.sm, paddingLeft: spacing.md },
  // As wide as the rows beside it leave for their pictures.
  art: { width: 72, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, gap: 2 },
  title: { alignItems: 'baseline', gap: spacing.sm },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  line: { fontSize: typography.sizes.text },
  count: { fontVariant: ['tabular-nums'] },
});
