import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type LayoutRectangle } from 'react-native';
import { Text } from '../theme/Text';
import {
  vaultCoinAt,
  vaultCoinsPlay,
  vaultCountAt,
  vaultQuote,
  vaultSellMax,
  type VaultAllowance,
  type VaultItem,
  type VaultSellResult,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { ItemArt } from '../shop/ItemFilters';
import { PlusGiftArt } from '../gifts/plusGift';
import { newSaleKey, sellGifts } from './api';
import { counted, refusalWords } from './words';
import { useTakenAt } from './takenAt';

/** The refusals after which the numbers are read again and the count chosen again. */
const RECOUNT = new Set(['VAULT_NOT_READY', 'VAULT_OVER_ALLOWANCE']);
const COIN = 22;

type Step = 'count' | 'confirm' | 'sold';

/** A gift's picture as the vault shows it: Hevalo+ in its gold, a shop item by its picture or its kind's glyph. */
export function VaultGiftArt({ item, size, centred = false }: { item: Pick<VaultItem, 'plus' | 'assetUrl' | 'category'>; size: number; centred?: boolean }): React.JSX.Element {
  const art = item.plus ? <PlusGiftArt term={item.plus} path={item.assetUrl} size={size} play={false} /> : <ItemArt category={item.category} path={item.assetUrl} width={size} />;
  return centred ? <View style={styles.centred}>{art}</View> : art;
}

interface Sold {
  result: VaultSellResult;
  from: number;
  name: string;
  item: VaultItem;
}

/**
 * Selling one kind of gift back to Hevalo, in three steps in one sheet: how many (never more than can go now or the
 * month's allowance covers, felt at each step) with the Zêr it brings; a confirm that says exactly what goes and what
 * comes; then the coins flying into the balance as it counts up, felt as the first lands and as the last does. A refusal
 * is said plainly; one the numbers have moved under is read again and the count chosen again. One request key per
 * confirmed sale, kept for a retry, so a sale is paid once.
 */
export function SellSheet({
  item,
  allowance,
  balance,
  onSold,
  onStale,
  onClose,
}: {
  /** null once the gift is gone from the vault, while the sheet still says so */
  item: VaultItem | null;
  allowance: VaultAllowance;
  balance: number | null;
  onSold: (result: VaultSellResult) => void;
  onStale: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const { client } = useAuth();
  const [step, setStep] = useState<Step>('count');
  const [units, setUnits] = useState(1);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<TranslationKey | null>(null);
  const [sold, setSold] = useState<Sold | null>(null);
  const key = useRef<string | null>(null);
  const n = (v: number): string => formatNumber(v, locale);

  const now = useTakenAt(item);
  const max = item ? vaultSellMax(item.lots, allowance, now) : 0;
  const count = Math.max(1, Math.min(units, max || 1));
  const zer = item ? (vaultQuote(item.lots, count, now) ?? 0) : 0;
  const capped = item ? max < item.sellableNow : false;

  useEffect(() => {
    if (max > 0 && units > max) setUnits(max);
  }, [max, units]);

  const choose = (next: number): void => {
    setUnits(next);
    haptic('select');
  };

  const sell = async (): Promise<void> => {
    if (!item || busy) return;
    key.current ??= newSaleKey();
    setBusy(true);
    setSaid(null);
    const res = await sellGifts(client, { sku: item.sku, units: count, idempotencyKey: key.current });
    setBusy(false);
    if (res.ok) {
      key.current = null;
      setSold({ result: res.data, from: balance ?? res.data.balance.zer - res.data.zer, name: item.name, item });
      setStep('sold');
      onSold(res.data);
      return;
    }
    const code = res.error.code;
    const words = refusalWords(code);
    setSaid(words);
    haptic('error');
    AccessibilityInfo.announceForAccessibility(t(words));
    if (res.error.kind !== 'network') key.current = null;
    if (code && RECOUNT.has(code)) {
      onStale();
      setStep('count');
    } else if (code === 'VAULT_NOT_HELD') onStale();
  };

  const title = sold ? t('vault.sold.zer', { zer: n(sold.result.zer) }) : item ? t('vault.sell.title', { name: item.name }) : t('vault.name');
  const notice = said ? (
    <Text style={[styles.said, { color: colors.textPrimary, backgroundColor: colors.controlTrack }]} accessibilityRole="alert">
      {t(said)}
    </Text>
  ) : null;

  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={step === 'sold' ? undefined : title}
      onBack={step === 'confirm' && !busy ? () => setStep('count') : undefined}
      dismissible={!busy}
      contentStyle={styles.sheet}
      testID="vault-sell"
    >
      {step === 'sold' && sold ? (
        <SoldMoment sold={sold} onDone={onClose} />
      ) : !item ? (
        <>
          <Text style={[styles.said, { color: colors.textPrimary, backgroundColor: colors.controlTrack }]} accessibilityRole="alert">
            {t(said ?? 'vault.error.notHeld')}
          </Text>
          <ClayButton label={t('common.close')} onPress={onClose} size="large" />
        </>
      ) : step === 'confirm' ? (
        <>
          <VaultGiftArt item={item} size={88} centred />
          <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
            {t('vault.confirm.title', { count: n(count), name: item.name, zer: n(zer) })}
          </Text>
          <Text style={[styles.note, { color: colors.textSecondary }]}>{`${counted(t, 'leave', count, n(count))} ${t('vault.confirm.final')}`}</Text>
          {notice}
          <View style={styles.actions}>
            <ClayButton label={t('vault.confirm.sell', { zer: n(zer) })} icon="coin" tone="primary" size="large" busy={busy} onPress={() => void sell()} testID="vault-sell-confirm" />
            <ClayButton
              label={counted(t, 'keep', count, n(count))}
              variant="outline"
              size="large"
              disabled={busy}
              onPress={() => {
                key.current = null;
                setSaid(null);
                setStep('count');
              }}
            />
          </View>
        </>
      ) : (
        <>
          <VaultGiftArt item={item} size={88} centred />
          {notice}
          {max > 0 ? (
            <>
              <Stepper count={count} max={max} onChange={choose} />
              <Text style={[styles.note, { color: colors.textSecondary }]}>{capped ? counted(t, 'allowance', max, n(max)) : counted(t, 'most', max, n(max))}</Text>
              <View style={[styles.get, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
                <Icon name="coin" size={20} color={colors.gold} grows />
                <Text style={[styles.getText, { color: colors.textPrimary }]}>{t('vault.sell.get', { zer: n(zer) })}</Text>
              </View>
              <ClayButton
                label={t('vault.sell.review')}
                tone="primary"
                size="large"
                onPress={() => {
                  setSaid(null);
                  setStep('confirm');
                }}
                testID="vault-sell-review"
              />
            </>
          ) : (
            <ClayButton label={t('common.close')} onPress={onClose} size="large" />
          )}
        </>
      )}
    </BottomSheet>
  );
}

/** How many: one fewer, the count, one more, never past what can go. */
function Stepper({ count, max, onChange }: { count: number; max: number; onChange: (next: number) => void }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const button = (glyph: string, label: string, disabled: boolean, next: number): React.JSX.Element => (
    <Pressable
      onPress={() => onChange(next)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      aria-disabled={disabled}
      style={[styles.step, { borderColor: colors.separator, opacity: disabled ? 0.4 : 1 }]}
    >
      <Text style={[styles.stepGlyph, { color: colors.textPrimary }]}>{glyph}</Text>
    </Pressable>
  );
  return (
    <View style={[styles.stepper, { flexDirection: dir.row }]} accessibilityLabel={t('gift.quantity.label')}>
      {button('−', t('gift.quantity.fewer'), count <= 1, count - 1)}
      <Text style={[styles.count, { color: colors.textPrimary }]} accessibilityLiveRegion="polite" testID="vault-sell-count">
        {formatNumber(count, locale)}
      </Text>
      {button('+', t('gift.quantity.more'), count >= max, count + 1)}
    </View>
  );
}

/**
 * The sale gone through: what came and what went, then coins leaving the gift one after another and arcing into the
 * balance, which counts up as they land. Under Reduce Motion the balance stands at its new sum at once.
 */
function SoldMoment({ sold, onDone }: { sold: Sold; onDone: () => void }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const { result, from } = sold;
  const to = result.balance.zer;
  const play = useMemo(() => vaultCoinsPlay(result.zer), [result.zer]);
  const [shown, setShown] = useState(reduce ? to : from);
  const [stage, setStage] = useState<LayoutRectangle | null>(null);
  const [gift, setGift] = useState<LayoutRectangle | null>(null);
  const [purse, setPurse] = useState<LayoutRectangle | null>(null);
  const clocks = useRef(play.coins.map(() => new Animated.Value(0))).current;
  const n = (v: number): string => formatNumber(v, locale);
  const ready = !reduce && stage !== null && gift !== null && purse !== null;

  // Once, as the sale lands.
  const announce = useEffectEvent(() =>
    AccessibilityInfo.announceForAccessibility(`${t('vault.sold.zer', { zer: n(result.zer) })}. ${t('vault.sold.balance')}: ${n(to)} Zêr`),
  );
  useEffect(() => announce(), []);

  useEffect(() => {
    if (reduce) {
      setShown(to);
      // The sum stands at once, and is felt at once.
      const last = play.haptics.at(-1);
      if (last) haptic(last.event);
      return;
    }
    if (!ready) return;
    const runs = Animated.parallel(
      play.coins.map((coin, i) =>
        Animated.timing(clocks[i]!, { toValue: 1, duration: coin.ms, delay: coin.delayMs, easing: Easing.linear, useNativeDriver: true }),
      ),
    );
    runs.start();
    const began = Date.now();
    const ticker = setInterval(() => {
      const ms = Date.now() - began;
      setShown(vaultCountAt(play, from, to, ms));
      if (ms >= play.countToMs) clearInterval(ticker);
    }, 32);
    const beats = play.haptics.map((beat) => setTimeout(() => haptic(beat.event), beat.ms));
    return () => {
      runs.stop();
      clearInterval(ticker);
      beats.forEach(clearTimeout);
    };
  }, [ready, reduce, play, from, to, clocks]);

  const coins = ready
    ? play.coins.map((coin, i) => {
        const a: [number, number] = [gift.x + gift.width / 2, gift.y + gift.height / 2];
        const b: [number, number] = [purse.x + (dir.rtl ? purse.width - 18 : 18), purse.y + purse.height / 2];
        const inputRange = Array.from({ length: 13 }, (_, k) => k / 12);
        const path = inputRange.map((s) => vaultCoinAt(a, b, coin.lift, s));
        const clock = clocks[i]!;
        return (
          <Animated.View
            key={i}
            pointerEvents="none"
            style={[
              styles.coin,
              {
                opacity: clock.interpolate({ inputRange: [0, 0.05, 0.92, 1], outputRange: [0, 1, 1, 0] }),
                transform: [
                  { translateX: clock.interpolate({ inputRange, outputRange: path.map((p) => p[0] - COIN / 2) }) },
                  { translateY: clock.interpolate({ inputRange, outputRange: path.map((p) => p[1] - COIN / 2) }) },
                  { rotate: clock.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${coin.spin}deg`] }) },
                ],
              },
            ]}
          >
            <Icon name="coin" size={COIN} color={colors.gold} />
          </Animated.View>
        );
      })
    : null;

  return (
    <>
      <Text style={[styles.sum, { color: colors.goldText }]} accessibilityRole="header">
        {t('vault.sold.zer', { zer: n(result.zer) })}
      </Text>
      <Text style={[styles.note, { color: colors.textSecondary }]}>{t('vault.sold.line', { count: n(result.units), name: sold.name })}</Text>
      <View style={[styles.stage, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]} onLayout={(e) => setStage(e.nativeEvent.layout)}>
        <View onLayout={(e) => setGift(e.nativeEvent.layout)}>
          <VaultGiftArt item={sold.item} size={64} />
        </View>
        <View
          style={[styles.purse, { flexDirection: dir.row, backgroundColor: colors.surface }]}
          onLayout={(e) => setPurse(e.nativeEvent.layout)}
          accessible
          accessibilityLabel={`${t('vault.sold.balance')}: ${n(to)} Zêr`}
        >
          <Icon name="coin" size={22} color={colors.gold} />
          <View>
            <Text style={[styles.purseLabel, dir.text, { color: colors.textSecondary }]}>{t('vault.sold.balance')}</Text>
            <Text style={[styles.purseSum, dir.text, { color: colors.textPrimary }]} testID="vault-sold-balance">
              {n(shown)}
            </Text>
          </View>
        </View>
        {/* the coins fly in screen points from the stage's own corner, whichever way the language reads */}
        {coins ? (
          <View style={styles.flight} pointerEvents="none">
            {coins}
          </View>
        ) : null}
      </View>
      <ClayButton label={t('common.done')} tone="primary" size="large" onPress={onDone} testID="vault-sold-done" />
    </>
  );
}

const styles = StyleSheet.create({
  sheet: { alignItems: 'stretch', gap: spacing.md, paddingBottom: spacing.md },
  centred: { alignSelf: 'center' },
  title: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center' },
  note: { fontSize: typography.sizes.text, textAlign: 'center' },
  said: { fontSize: typography.sizes.text, padding: spacing.sm + spacing.xs, borderRadius: radii.md, overflow: 'hidden', textAlign: 'center' },
  actions: { gap: spacing.sm },
  stepper: { alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  step: { width: MIN_TOUCH_TARGET + 4, height: MIN_TOUCH_TARGET + 4, borderRadius: radii.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepGlyph: { fontSize: typography.sizes.title, fontWeight: typography.weights.semibold },
  count: { minWidth: 56, fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center', fontVariant: ['tabular-nums'] },
  get: { flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radii.pill },
  getText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  sum: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center', fontVariant: ['tabular-nums'] },
  stage: { alignItems: 'center', justifyContent: 'space-between', minHeight: 96, padding: spacing.sm + spacing.xs, borderRadius: radii.lg },
  purse: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radii.pill },
  purseLabel: { fontSize: typography.sizes.text },
  purseSum: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  flight: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, direction: 'ltr' },
  coin: { position: 'absolute', top: 0, left: 0 },
});
