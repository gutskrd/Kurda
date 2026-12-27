import { LayoutAnimation, StyleSheet, View } from 'react-native';
import type { PlusPlan, PlusPlanId } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { duration } from '../theme/motion';
import { PressableScale } from '../theme/MotionParts';
import { PlusButton } from '../theme/PlusButton';
import { Skeleton } from '../theme/Skeleton';
import { Text } from '../theme/Text';
import { usePageWidth } from '../theme/pageWidth';
import { useTheme } from '../theme/ThemeProvider';
import { display } from '../theme/fonts';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import type { PlanPrices } from './PlusScreen';

const PLAN_NAME: Readonly<Record<PlusPlanId, TranslationKey>> = {
  monthly: 'plus.plan.monthly',
  yearly: 'plus.plan.yearly',
  halfyear: 'plus.plan.halfyear',
  family: 'plus.plan.family',
};

export interface PlanRow {
  plan: PlusPlan;
  prices: PlanPrices | null;
  /** what the family's plan comes to a month for each person, in words */
  each: string | null;
}

const DOT = 26;
/** On a page this narrow a closed plan's price takes two lines, so its name keeps whole words. */
const NARROW = 350;
const NARROW_PRICE = 92;

/**
 * The plans one under the other, one of them open: its price billed as the largest thing on it, as the stores ask, what
 * that comes to a month in a strip under it, what it saves by the store's own prices, its own button and how it renews. The
 * others stand closed beside it with their names and prices, and open where they are tapped.
 */
export function PlanRows({
  plans,
  open,
  onOpen,
  loading,
  onBuy,
}: {
  plans: readonly PlanRow[];
  open: PlusPlanId;
  onOpen: (id: PlusPlanId) => void;
  loading: boolean;
  onBuy: (plan: PlusPlan) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const choose = (id: PlusPlanId): void => {
    if (id === open) return;
    if (!reduce) LayoutAnimation.configureNext({ duration: duration.slow, update: { type: 'easeInEaseOut' }, create: { type: 'easeInEaseOut', property: 'opacity' } });
    onOpen(id);
  };
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('plus.choosePlan')} style={styles.rows}>
      {plans.map((row) => (
        <Row key={row.plan.id} row={row} open={row.plan.id === open} loading={loading} onOpen={() => choose(row.plan.id)} onBuy={() => onBuy(row.plan)} />
      ))}
    </View>
  );
}

function Row({ row: { plan, prices, each }, open, loading, onOpen, onBuy }: { row: PlanRow; open: boolean; loading: boolean; onOpen: () => void; onBuy: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const narrow = usePageWidth() < NARROW;
  const name = t(PLAN_NAME[plan.id]);
  const save = prices?.save ? t('plus.save', { percent: formatNumber(prices.save, locale) }) : null;
  const people = plan.people > 1 ? t('plus.people', { count: formatNumber(plan.people, locale) }) : null;
  // the family's year is a year too, and its price says nothing without that
  const title = people && open ? `${name} · ${t('plus.plan.yearly')}` : name;
  const under = people ?? (prices?.priceOf ? t('plus.priceOf', { count: formatNumber(prices.priceOf, locale) }) : null);
  const month = plan.months > 1 ? (each ?? prices?.perMonth ?? null) : null;
  const cta = t(prices?.freeWeek ? 'plus.cta.freeWeek' : 'plus.cta');
  const said = [name, prices?.billed, month, under, prices?.freeWeek ? t('plus.firstWeekFree') : null, save].filter(Boolean).join(', ');
  const ink = { color: colors.textPrimary };
  return (
    <View style={[styles.row, open ? { backgroundColor: colors.surface, borderColor: colors.gold } : { backgroundColor: `${colors.surface}b3`, borderColor: colors.separator }]}>
      <PressableScale onPress={onOpen} accessibilityRole="radio" accessibilityState={{ checked: open }} aria-checked={open} accessibilityLabel={said} testID={`plus-plan-${plan.id}`}>
        <View style={[styles.head, { flexDirection: dir.row }]}>
          <View style={[styles.dot, open ? { backgroundColor: colors.gold, borderColor: colors.gold } : { borderColor: colors.textSecondary }]}>
            {open ? <Icon name="check" size={16} color={colors.textOnGold} weight="bold" /> : null}
          </View>
          <View style={styles.words}>
            <Text style={[styles.strong, dir.text, ink]}>{title}</Text>
            {under ? <Text style={[styles.quiet, dir.text, { color: colors.textSecondary }]}>{under}</Text> : null}
          </View>
          {prices ? (
            <Text style={[open ? styles.price : styles.strong, { textAlign: dir.rtl ? 'left' : 'right' }, ink, !open && narrow && styles.narrow]}>{open ? prices.price : prices.billed}</Text>
          ) : loading ? (
            <Skeleton width={84} height={20} />
          ) : null}
        </View>
        {month ? (
          <View style={[styles.month, { backgroundColor: `${colors.gold}2b` }]}>
            <Text style={[styles.strong, styles.monthText, { writingDirection: dir.rtl ? 'rtl' : 'ltr', color: colors.goldText }]}>{month}</Text>
          </View>
        ) : null}
      </PressableScale>
      {open && (prices || loading) ? (
        <View style={styles.offer}>
          {prices ? (
            <>
              <PlusButton label={cta} said={`${cta}. ${name}, ${prices.billed}`} onJoin={onBuy} testID={`plus-buy-${plan.id}`} />
              <Text style={[styles.terms, { writingDirection: dir.rtl ? 'rtl' : 'ltr', color: colors.textSecondary }]} testID="plus-terms">
                {prices.terms}
              </Text>
            </>
          ) : (
            <Skeleton width="100%" height={58} radius={radii.pill} />
          )}
        </View>
      ) : null}
      {save ? (
        <View pointerEvents="none" style={[styles.save, dir.rtl ? styles.saveRtl : styles.saveLtr, { backgroundColor: colors.gold }]}>
          <Text style={[styles.strong, { color: colors.textOnGold }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
            {save}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: spacing.md, paddingTop: spacing.sm },
  row: { borderRadius: radii.xl, borderWidth: 2 },
  head: { alignItems: 'center', gap: spacing.ms, minHeight: 76, paddingHorizontal: spacing.md, paddingVertical: spacing.ms },
  dot: { width: DOT, height: DOT, borderRadius: radii.pill, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 2 },
  strong: { fontSize: typography.sizes.text, lineHeight: 23, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  narrow: { maxWidth: NARROW_PRICE },
  // What it comes to a month, in a strip of its own, so it stands out in any language and leaves the billed price the largest.
  month: { marginHorizontal: spacing.md, marginBottom: spacing.md, borderRadius: radii.md, paddingHorizontal: spacing.sm, paddingVertical: 6 },
  monthText: { textAlign: 'center' },
  quiet: { fontSize: typography.sizes.text, lineHeight: 23, fontVariant: ['tabular-nums'] },
  price: { ...display(typography.sizes.title), fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  offer: { gap: spacing.ms, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  terms: { fontSize: typography.sizes.text, lineHeight: 21, textAlign: 'center' },
  // Half over the row's edge, as a tag tied to it.
  save: { position: 'absolute', top: -15, borderRadius: radii.pill, paddingHorizontal: spacing.ms, paddingVertical: 3 },
  saveLtr: { right: spacing.md },
  saveRtl: { left: spacing.md },
});
