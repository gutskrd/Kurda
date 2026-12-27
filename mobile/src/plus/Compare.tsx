import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon, type IconName } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';

/** What a side of the table holds: a number, as often as one likes, simply included, or nothing. */
export type Share = string | 'all' | 'yes' | null;
export interface CompareRow {
  key: string;
  icon: IconName;
  label: string;
  free: Share;
  plus: Share;
  /** The row as a sentence, for a screen reader. */
  said: string;
}

const FREE = 60;
const PLUS = 88;
const ROW = 40;

/** What everyone has beside what a member has, a picture, a word or two and a number to a row; the member's side is gold. */
export function Compare({ rows }: { rows: readonly CompareRow[] }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const shown = useRef(rows.map(() => new Animated.Value(reduce ? 1 : 0))).current;
  // The member's side fills from the top, once, after the seal has landed.
  useEffect(() => {
    if (reduce) return;
    const fill = Animated.stagger(70, shown.map((v) => Animated.spring(v, { toValue: 1, friction: 6, tension: 160, delay: 620, useNativeDriver: true })));
    fill.start();
    return () => fill.stop();
  }, [reduce, shown]);
  const mark = (share: Share, gold: boolean): React.JSX.Element => {
    const ink = gold ? colors.goldText : colors.textSecondary;
    if (share === null) return <View style={[styles.none, { backgroundColor: ink }]} />;
    if (share === 'yes') {
      return (
        <View style={[styles.tick, { backgroundColor: gold ? colors.gold : colors.controlTrack }]}>
          <Icon name="check" size={16} color={gold ? colors.textOnGold : colors.textPrimary} weight="bold" />
        </View>
      );
    }
    if (share === 'all') return <Icon name="infinity" size={26} color={ink} weight="bold" />;
    return (
      <Text style={[styles.number, { color: ink }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
        {share}
      </Text>
    );
  };
  return (
    <View testID="plus-compare">
      <View pointerEvents="none" style={[styles.column, dir.rtl ? styles.columnRtl : styles.columnLtr, { backgroundColor: `${colors.gold}24` }]} />
      <View style={[styles.row, { flexDirection: dir.row }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View style={styles.label} />
        <Text style={[styles.head, styles.free, { color: colors.textSecondary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
          {t('shop.free')}
        </Text>
        <View style={[styles.cell, { width: PLUS }]}>
          <View style={[styles.name, { backgroundColor: colors.gold }]}>
            <Text style={[styles.head, styles.strong, { color: colors.textOnGold }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
              {t('profile.premium')}
            </Text>
          </View>
        </View>
      </View>
      {rows.map((row, i) => (
        <View key={row.key} accessible accessibilityLabel={row.said} style={[styles.row, { flexDirection: dir.row }]}>
          <Icon name={row.icon} size={22} color={colors.textPrimary} />
          <Text style={[styles.label, dir.text, { color: colors.textPrimary }]}>{row.label}</Text>
          <View style={[styles.cell, { width: FREE }]}>{mark(row.free, false)}</View>
          <Animated.View style={[styles.cell, { width: PLUS, opacity: shown[i], transform: [{ scale: shown[i] ?? 1 }] }]}>{mark(row.plus, true)}</Animated.View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: ROW, alignItems: 'center' },
  label: { flex: 1, fontSize: typography.sizes.text, lineHeight: 21, marginHorizontal: spacing.ms, marginVertical: spacing.xs },
  cell: { alignItems: 'center', justifyContent: 'center' },
  head: { fontSize: typography.sizes.text, textAlign: 'center' },
  // A longer word for it grows towards the rows' names, never into the gold column.
  free: { minWidth: FREE, paddingHorizontal: spacing.xs },
  strong: { fontWeight: typography.weights.bold },
  number: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'], textAlign: 'center' },
  name: { borderRadius: radii.sm, paddingHorizontal: 7, paddingVertical: 4 },
  tick: { width: 26, height: 26, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  none: { width: 12, height: 2, borderRadius: radii.pill },
  column: { position: 'absolute', top: -6, bottom: -6, width: PLUS, borderRadius: radii.lg },
  columnLtr: { right: 0 },
  columnRtl: { left: 0 },
});
