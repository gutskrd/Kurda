import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useNavigation } from '@react-navigation/native';
import {
  VAULT_HOLD_DAYS,
  VAULT_MONTHLY_ZER,
  VAULT_SELL_RATE,
  vaultAllowanceShare,
  vaultSellMax,
  type VaultAllowance,
  type VaultItem,
  type VaultSalesPage,
  type VaultSellResult,
  type VaultView,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { ApiError } from '../api/types';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { useDirection } from '../reports/direction';
import { sectionLabel } from '../theme/fonts';
import { ClayButton, GlassCard, GradientBackground } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { PlusButton } from '../theme/PlusButton';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { SheetSlot } from '../theme/SheetSlot';
import { readVault, readVaultSales } from './api';
import { SellSheet, VaultGiftArt } from './SellSheet';
import { VaultDoor } from './VaultDoor';
import { KEEP_WORDS, counted, percent, resetDay, saleDay, shortDay, useVaultEntry } from './words';
import { useTakenAt } from './takenAt';
import { EmptyNote } from '../theme/EmptyState';

/**
 * Xezîne, the gift vault (shared vault.ts, api/src/vault): where a Hevalo+ member sells gifts they were given back to
 * Hevalo for Zêr. Its door opens as it is entered; the month's allowance stands as a meter under it; the gifts follow
 * rarest first, each with how many are held, can go now and when more can, and what one brings, and those that can never
 * go say why in a line; the sales are below. An adult who could join finds the door on its gold padlock, what it would
 * let them do and the way to Hevalo+; an account held from moving value is told so in a neutral line; anyone the vault is
 * never for leaves at once, without a word of selling.
 */
export function VaultScreen({ onExit }: { onExit: () => void }): React.JSX.Element | null {
  const entry = useVaultEntry();
  const { client } = useAuth();
  const { t } = useI18n();
  const [view, setView] = useState<VaultView | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [balance, setBalance] = useState<number | null>(null);
  const [sales, setSales] = useState<VaultSalesPage | null>(null);
  const shut = !entry || view?.closed === 'not_allowed';

  const load = useCallback(() => {
    if (!entry) return;
    setLoading(true);
    void readVault(client).then((res) => {
      setLoading(false);
      if (res.ok && Array.isArray(res.data?.items)) {
        setView(res.data);
        setError(null);
      } else if (!res.ok) setError(res.error);
    });
    void client.get<{ balances: { zer: number } }>('/me/wallet').then((res) => {
      if (res.ok && typeof res.data?.balances?.zer === 'number') setBalance(res.data.balances.zer);
    });
  }, [client, entry]);
  useEffect(load, [load]);

  const open = view?.open === true;
  useEffect(() => {
    if (!open) return;
    let live = true;
    void readVaultSales(client).then((res) => {
      if (live && res.ok && Array.isArray(res.data?.sales)) setSales(res.data);
    });
    return () => {
      live = false;
    };
  }, [client, open, view]);

  // Nobody the vault is never for is shown it, or anything about selling: the app says the same as the server.
  useEffect(() => {
    if (shut) onExit();
  }, [shut, onExit]);
  if (shut) return null;

  return (
    <GradientBackground>
      <ScreenHeader title={t('vault.name')} onBack={onExit} hairline />
      <AsyncBoundary loading={loading && !view} error={view ? null : error} onRetry={load}>
        {() =>
          view ? (
            <ScrollView contentContainerStyle={styles.body} testID="vault-screen">
              {view.closed === 'members_only' ? (
                <Locked />
              ) : view.closed === 'paused' ? (
                <Head state="locked">
                  <Lead text={t('vault.paused')} live />
                </Head>
              ) : (
                <Open view={view} balance={balance} sales={sales} onSales={setSales} onSold={(r) => setBalance(r.balance.zer)} onReload={load} />
              )}
            </ScrollView>
          ) : null
        }
      </AsyncBoundary>
    </GradientBackground>
  );
}

/** The vault's head: the door over its name, what it is, and what is to be said first. */
function Head({ state, play = false, children }: { state: 'locked' | 'open'; play?: boolean; children?: React.ReactNode }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  return (
    <View style={styles.head}>
      <VaultDoor state={state} size={152} play={play} testID={`vault-door-${state}`} />
      <Text style={[styles.name, { color: colors.textPrimary }]} accessibilityRole="header" accessibilityLanguage={locale === 'ar' || locale === 'ckb' ? undefined : 'ku'}>
        {t('vault.name')}
      </Text>
      <Text style={[styles.meaning, { color: colors.goldText }]}>{t('vault.meaning')}</Text>
      {children}
    </View>
  );
}

function Lead({ text, live = false }: { text: string; live?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Text style={[styles.lead, { color: colors.textSecondary }]} accessibilityLiveRegion={live ? 'polite' : undefined}>
      {text}
    </Text>
  );
}

/** A member's vault: the purse and the meter, the gifts that can go and those that stay, the sales, and the sale's sheet. */
function Open({
  view,
  balance,
  sales,
  onSales,
  onSold,
  onReload,
}: {
  view: VaultView;
  balance: number | null;
  sales: VaultSalesPage | null;
  onSales: (page: VaultSalesPage) => void;
  onSold: (result: VaultSellResult) => void;
  onReload: () => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [selling, setSelling] = useState<string | null>(null);
  const allowance = view.allowance ?? { cap: VAULT_MONTHLY_ZER, paid: 0, left: VAULT_MONTHLY_ZER, resetsAt: new Date().toISOString() };
  const now = useTakenAt(view);
  const sellable = view.items.filter((i) => i.sellable);
  const kept = view.items.filter((i) => !i.sellable);
  const chosen = selling ? (view.items.find((i) => i.sku === selling && i.sellable) ?? null) : null;
  const n = (v: number): string => formatNumber(v, locale);

  return (
    <>
      <Head state="open" play>
        <Lead text={t('vault.lead', { percent: percent(view.rate, locale), days: n(view.holdDays) })} />
        <View
          style={[styles.purse, { flexDirection: dir.row, backgroundColor: colors.surface }]}
          accessible
          accessibilityLabel={`${t('vault.sold.balance')}: ${balance === null ? '–' : n(balance)} Zêr`}
        >
          <Icon name="coin" size={20} color={colors.gold} />
          <Text style={[styles.purseSum, { color: colors.textPrimary }]}>{balance === null ? '–' : n(balance)}</Text>
          <Text style={[styles.lead, { color: colors.textSecondary }]}>Zêr</Text>
        </View>
      </Head>

      <Meter allowance={allowance} />

      <Section title={t('vault.gifts')}>
        {sellable.length === 0 ? (
          <EmptyNote scene="hedgehog">{t('vault.empty')}</EmptyNote>
        ) : (
          <GlassCard padding="tight" contentStyle={styles.list}>
            {sellable.map((item, i) => (
              <GiftRow key={item.sku} item={item} first={i === 0} allowance={allowance} now={now} onSell={() => setSelling(item.sku)} />
            ))}
          </GlassCard>
        )}
      </Section>

      {kept.length > 0 ? (
        <Section title={t('vault.keep')}>
          <GlassCard padding="tight" contentStyle={styles.list}>
            {kept.map((item, i) => (
              <View
                key={item.sku}
                style={[styles.row, { flexDirection: dir.row }, i > 0 && { borderTopColor: colors.separator, borderTopWidth: StyleSheet.hairlineWidth }]}
                accessible
                testID={`vault-keep-${item.sku}`}
              >
                <VaultGiftArt item={item} size={44} />
                <View style={styles.rowText}>
                  <Text style={[styles.rowName, dir.free, { color: colors.textSecondary }]}>
                    {item.plus ? t(item.plus === 'year' ? 'giftWall.plus.year' : 'giftWall.plus.month') : item.name}
                  </Text>
                  <Text style={[styles.facts, dir.text, { color: colors.textSecondary }]}>{item.keep ? t(KEEP_WORDS[item.keep]) : ''}</Text>
                </View>
              </View>
            ))}
          </GlassCard>
        </Section>
      ) : null}

      <History sales={sales} onSales={onSales} />

      <SheetSlot>
        {selling ? (
          <SellSheet
            item={chosen}
            allowance={allowance}
            balance={balance}
            onSold={(result) => {
              onSold(result);
              onReload();
            }}
            onStale={onReload}
            onClose={() => setSelling(null)}
          />
        ) : null}
      </SheetSlot>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={styles.section}>
      <Text style={[sectionLabel, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/**
 * The month's allowance as a meter: what is left of it in gold, from the reading side, and the day it starts again.
 * It eases to a new level after a sale and is felt as it settles.
 */
function Meter({ allowance }: { allowance: VaultAllowance }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const share = 1 - vaultAllowanceShare(allowance);
  const level = useRef(new Animated.Value(share)).current;
  const first = useRef(true);
  const n = (v: number): string => formatNumber(v, locale);
  const left = t('vault.allowance.left', { left: n(allowance.left), cap: n(allowance.cap) });
  const resets = t('vault.allowance.resets', { date: resetDay(allowance.resetsAt, locale) });

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduce) {
      level.setValue(share);
      return;
    }
    const run = Animated.timing(level, { toValue: share, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    run.start(({ finished }) => finished && haptic('select'));
    return () => run.stop();
  }, [share, reduce, level]);

  return (
    <GlassCard contentStyle={styles.meter}>
      <View style={[styles.meterHead, { flexDirection: dir.row }]}>
        <Icon name="coin" size={20} color={colors.gold} />
        <Text style={[styles.meterLeft, dir.text, { color: colors.textPrimary }]}>{left}</Text>
      </View>
      <View
        style={[styles.track, { backgroundColor: colors.controlTrack }]}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={left}
        aria-valuemin={0}
        aria-valuemax={allowance.cap}
        aria-valuenow={allowance.left}
        aria-valuetext={`${left}. ${resets}`}
        testID="vault-meter"
      >
        <Animated.View
          style={[
            styles.fill,
            { backgroundColor: colors.gold, transformOrigin: dir.rtl ? 'right center' : 'left center', transform: [{ scaleX: level }] },
          ]}
        />
      </View>
      {allowance.left === 0 ? <Text style={[styles.meterLeft, dir.text, { color: colors.textPrimary }]}>{t('vault.allowance.full')}</Text> : null}
      <View style={[styles.meterHead, { flexDirection: dir.row }]}>
        <Icon name="calendar" size={16} color={colors.textSecondary} />
        <Text style={[styles.quiet, { color: colors.textSecondary }]}>{resets}</Text>
      </View>
    </GlassCard>
  );
}

/** One kind of gift that can be sold: held, sellable now and when more can be, Zêr a unit, and Sell while any can go. */
function GiftRow({ item, first, allowance, now, onSell }: { item: VaultItem; first: boolean; allowance: VaultAllowance; now: Date; onSell: () => void }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const n = (v: number): string => formatNumber(v, locale);
  const max = vaultSellMax(item.lots, allowance, now);
  const facts = [counted(t, 'have', item.units, n(item.units))];
  if (item.sellableNow > 0) facts.push(counted(t, 'now', item.sellableNow, n(item.sellableNow)));
  if (item.nextSellableAt) facts.push(t(item.sellableNow > 0 ? 'vault.item.next' : 'vault.item.from', { date: shortDay(item.nextSellableAt, locale) }));
  if (item.onHold > 0) facts.push(counted(t, 'onHold', item.onHold, n(item.onHold)));
  return (
    <View style={[styles.row, { flexDirection: dir.row }, !first && { borderTopColor: colors.separator, borderTopWidth: StyleSheet.hairlineWidth }]} testID={`vault-row-${item.sku}`}>
      <VaultGiftArt item={item} size={56} />
      <View style={styles.rowText} accessible accessibilityLabel={[item.name, ...facts, item.zerEach != null ? t('vault.item.each', { zer: n(item.zerEach) }) : ''].filter(Boolean).join('. ')}>
        <Text style={[styles.rowName, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
          {item.name}
        </Text>
        {/* each fact kept whole, so a date never breaks from its month; a line breaks only between them */}
        <Text style={[styles.facts, dir.text, { color: colors.textSecondary }]}>{facts.map((fact) => fact.replace(/ /g, '\u00a0')).join(' · ')}</Text>
        {item.zerEach != null ? (
          <View style={[styles.each, { flexDirection: dir.row }]}>
            <Icon name="coin" size={14} color={colors.gold} />
            <Text style={[styles.eachText, { color: max > 0 ? colors.goldText : colors.textSecondary }]}>{t('vault.item.each', { zer: n(item.zerEach) })}</Text>
          </View>
        ) : null}
      </View>
      {max > 0 ? <ClayButton label={t('vault.item.sell')} accessibilityLabel={t('vault.sell.title', { name: item.name })} tone="primary" size="compact" onPress={onSell} /> : null}
    </View>
  );
}

/** The sales, newest first, a page at a time. */
function History({ sales, onSales }: { sales: VaultSalesPage | null; onSales: (page: VaultSalesPage) => void }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const { client } = useAuth();
  const dir = useDirection();
  const [busy, setBusy] = useState(false);
  const n = (v: number): string => formatNumber(v, locale);
  const more = async (): Promise<void> => {
    if (!sales?.next || busy) return;
    setBusy(true);
    const res = await readVaultSales(client, sales.next);
    setBusy(false);
    if (res.ok && Array.isArray(res.data?.sales)) onSales({ sales: [...sales.sales, ...res.data.sales], next: res.data.next });
  };
  return (
    <Section title={t('vault.history')}>
      {!sales || sales.sales.length === 0 ? (
        <Text style={[styles.quiet, dir.text, { color: colors.textSecondary }]}>{sales ? t('vault.history.empty') : ' '}</Text>
      ) : (
        <GlassCard padding="tight" contentStyle={styles.list}>
          {sales.sales.map((s, i) => (
            <View
              key={s.id}
              style={[styles.sale, { flexDirection: dir.row }, i > 0 && { borderTopColor: colors.separator, borderTopWidth: StyleSheet.hairlineWidth }]}
              accessible
              testID={`vault-sale-${s.id}`}
            >
              <View style={styles.rowText}>
                <Text style={[styles.rowName, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
                  {t('vault.history.row', { count: n(s.units), name: s.name })}
                </Text>
                <Text style={[styles.facts, dir.text, { color: colors.textSecondary }]}>{saleDay(s.at, locale)}</Text>
              </View>
              <Text style={[styles.eachText, { color: colors.goldText }]}>{t('vault.sold.zer', { zer: n(s.zer) })}</Text>
            </View>
          ))}
          {sales.next ? <ClayButton label={t('common.showMore')} variant="outline" size="compact" busy={busy} onPress={() => void more()} /> : null}
        </GlassCard>
      )}
    </Section>
  );
}

/** For an adult who could join: the door on its gold padlock, what the vault would let them do, and the way to Hevalo+. */
function Locked(): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const n = (v: number): string => formatNumber(v, locale);
  const points: { icon: IconName; text: string }[] = [
    { icon: 'coin', text: t('vault.locked.cap', { cap: n(VAULT_MONTHLY_ZER) }) },
    { icon: 'coin', text: t('vault.locked.rate', { percent: percent(VAULT_SELL_RATE, locale) }) },
    { icon: 'calendar', text: t('vault.locked.hold', { days: n(VAULT_HOLD_DAYS) }) },
  ];
  return (
    <>
      <Head state="locked">
        <Lead text={t('vault.locked.body')} />
      </Head>
      <GlassCard contentStyle={styles.offer}>
        <Text style={[styles.offerTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('vault.locked.title', { name: t('vault.name') })}
        </Text>
        {points.map((p) => (
          <View key={p.text} style={[styles.point, { flexDirection: dir.row }]}>
            <View style={[styles.pointIcon, { backgroundColor: colors.controlTrack }]}>
              <Icon name={p.icon} size={20} color={colors.gold} />
            </View>
            <Text style={[styles.pointText, dir.text, { color: colors.textPrimary }]}>{p.text}</Text>
          </View>
        ))}
        <PlusButton label={t('vault.locked.cta')} onJoin={() => navigation.navigate('Plus', { from: 'vault' })} />
        <Text style={[styles.quiet, dir.text, { color: colors.textSecondary }]}>{t('vault.locked.keep')}</Text>
      </GlassCard>
    </>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xxl },
  head: { alignItems: 'center', gap: spacing.xs, paddingTop: spacing.sm },
  name: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, marginTop: spacing.sm },
  meaning: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  lead: { fontSize: typography.sizes.text, textAlign: 'center', lineHeight: 23 },
  purse: { alignItems: 'center', gap: spacing.xs + 2, marginTop: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radii.pill },
  purseSum: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  meter: { gap: spacing.sm + 2 },
  meterHead: { alignItems: 'center', gap: spacing.sm },
  meterLeft: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  track: { height: 12, borderRadius: radii.pill, overflow: 'hidden' },
  fill: { height: '100%', width: '100%', borderRadius: radii.pill },
  section: { gap: spacing.sm },
  quiet: { fontSize: typography.sizes.text },
  list: { gap: 0 },
  row: { alignItems: 'center', gap: spacing.sm + spacing.xs, paddingVertical: spacing.sm + 2 },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  facts: { fontSize: typography.sizes.text, lineHeight: 22 },
  each: { alignItems: 'center', gap: spacing.xs, marginTop: 2 },
  eachText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  sale: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm + 2 },
  offer: { gap: spacing.md },
  offerTitle: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold },
  point: { alignItems: 'center', gap: spacing.sm + spacing.xs },
  pointIcon: { width: 36, height: 36, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  pointText: { flex: 1, fontSize: typography.sizes.text },
});
