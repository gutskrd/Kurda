import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  MEMBERS_BOX_FREE_GIFTS,
  MEMBERS_BOX_ZER,
  PLUS_HERO_VIEW,
  PLUS_PLANS,
  formatEuros,
  planMonthlyCents,
  planSavingPercent,
  plusHeroFigure,
  plusHeroSky,
  plusHeroSparkles,
  type PlusMembershipView,
  type PlusPlan,
  type PlusPlanId,
} from '@kurda/shared';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useAuth } from '../auth/AuthContext';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useDirection } from '../reports/direction';
import { Pressable } from '../theme/Pressable';
import { Icon, type IconName } from '../theme/Icon';
import { PlusButton } from '../theme/PlusButton';
import { HeaderButton } from '../navigation/HeaderButton';
import { display } from '../theme/fonts';
import { radii, spacing, typography } from '../theme/tokens';
import { openLegal } from '../legal/links';
import { formatDay } from '../i18n/format';
import { isKnownAdult } from '../gifts/nudges';
import { useCheckout } from '../checkout/CheckoutProvider';
import { CheckoutNote } from '../checkout/CheckoutNote';
import type { StoreProduct } from '../checkout/store';
import { ClayButton } from '../theme/glass';

const MONTHLY = PLUS_PLANS.find((p) => p.id === 'monthly')!;
const FAMILY_PEOPLE = PLUS_PLANS.find((p) => p.id === 'family')!.people;

/** A plan's prices as the page shows them: the store's own for this storefront, or the catalogue's in euros without one. */
interface PlanPrices {
  billed: string;
  /** a yearly plan's price spread over its months */
  monthly: string | null;
  intro: string | null;
  saving: number;
}

/** A price in a store's currency, written for the reader's language. */
function money(amount: number, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

function pricesOf(plan: PlusPlan, products: Readonly<Record<string, StoreProduct>>, locale: string): PlanPrices {
  const own = products[plan.storeId];
  const monthly = products[MONTHLY.storeId];
  if (!own) {
    return {
      billed: formatEuros(plan.priceCents, locale),
      monthly: plan.period === 'year' ? formatEuros(planMonthlyCents(plan), locale) : null,
      intro: plan.introCents !== undefined ? formatEuros(plan.introCents, locale) : null,
      saving: plan.id === 'yearly' ? planSavingPercent(plan, MONTHLY) : 0,
    };
  }
  const spread = plan.period === 'year' && own.amount !== null && own.currency ? money(Math.round((own.amount / 12) * 100) / 100, own.currency, locale) : null;
  const saving =
    plan.id === 'yearly' && own.amount !== null && monthly?.amount && monthly.currency === own.currency
      ? Math.max(0, Math.floor((1 - own.amount / (monthly.amount * 12)) * 100))
      : 0;
  return { billed: own.price, monthly: spread, intro: own.introPrice, saving };
}

/**
 * The Hevalo+ page, matching the website's: the deer under a warm sky, what members get, the three plans at the prices
 * the phone's app store gives them, each billed price standing largest, and the gold button that opens the store's own
 * purchase sheet, with the renewal terms, restore and the legal links beneath it. A member sees where their
 * membership stands instead, and how to manage it in their app store. Only a known adult sees it: a child's profile
 * and anyone under 18 or of unknown age are taken straight back.
 */
export function PlusScreen({ onClose, plan: initial }: { onClose: () => void; plan?: PlusPlanId }): React.JSX.Element | null {
  const { colors, scheme } = useTheme();
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const dir = useDirection();
  const checkout = useCheckout();
  const [chosen, setChosen] = useState<PlusPlanId>(initial ?? 'yearly');
  const away = user?.kind === 'child' || !isKnownAdult(user);
  useEffect(() => {
    if (away) onClose();
  }, [away, onClose]);
  // where the membership stands is read again each time the page opens
  const { refreshMembership } = checkout;
  useEffect(() => {
    if (!away) refreshMembership();
  }, [away, refreshMembership]);
  if (away) return null;

  const { state } = checkout;
  const membership = state.membership;
  const open = state.availability === 'open';
  const busy = state.status.phase === 'buying' || state.status.phase === 'confirming' || state.status.phase === 'restoring';
  const onHold = membership && !membership.member && membership.subscription?.state === 'on_hold';
  const perks: { icon: IconName; text: string }[] = [
    { icon: 'gift', text: t('plus.perk.box', { zer: MEMBERS_BOX_ZER, gifts: MEMBERS_BOX_FREE_GIFTS }) },
    { icon: 'sparkle', text: t('plus.perk.earn') },
    { icon: 'ice', text: t('plus.perk.streak') },
    { icon: 'palette', text: t('plus.perk.looks') },
    { icon: 'people', text: t('plus.perk.family', { count: FAMILY_PEOPLE }) },
  ];
  const gold = scheme === 'dark' ? colors.gold : colors.goldText;
  const chosenPlan = PLUS_PLANS.find((p) => p.id === chosen)!;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}>
        <Hero dark={scheme === 'dark'} />
        <View style={[styles.body, dir.text]}>
          <View style={styles.head}>
            <View style={[styles.wordmark, { flexDirection: dir.row }]}>
              <Icon name="crown" size={28} color={gold} />
              <Text style={[styles.wordmarkText, { color: gold }]} accessibilityRole="header">
                {t('profile.premium')}
              </Text>
            </View>
            <Text style={[styles.promise, { color: colors.textSecondary }]}>{t('plus.promise')}</Text>
          </View>

          {membership && (membership.member || onHold) ? <Membership view={membership} canManage={open} onManage={checkout.manage} /> : null}

          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
            {perks.map((perk) => (
              <View key={perk.icon} style={[styles.perk, { flexDirection: dir.row }]}>
                <View style={[styles.perkIcon, { backgroundColor: `${colors.gold}29` }]}>
                  <Icon name={perk.icon} size={20} color={gold} />
                </View>
                <Text style={[styles.perkText, dir.text, { color: colors.textPrimary }]}>{perk.text}</Text>
              </View>
            ))}
            <Rim />
          </View>

          {membership?.member || onHold ? null : (
            <>
              <View accessibilityRole="radiogroup" accessibilityLabel={t('plus.choosePlan')} style={styles.plans}>
                {PLUS_PLANS.map((plan) => (
                  <PlanCard key={plan.id} plan={plan} prices={pricesOf(plan, state.products, locale)} chosen={plan.id === chosen} onChoose={() => setChosen(plan.id)} t={t} />
                ))}
              </View>
              {open ? (
                <PlusButton label={t('plus.cta')} onJoin={() => (busy ? undefined : checkout.buy(chosenPlan.storeId))} />
              ) : state.availability !== 'loading' ? (
                <Text style={[styles.told, { color: colors.textPrimary, backgroundColor: colors.controlTrack }]}>{t('checkout.storeClosed')}</Text>
              ) : null}
            </>
          )}
          <CheckoutNote kind="plus" />
          <Text style={[styles.fine, { color: colors.textSecondary }]}>{t('plus.renews')}</Text>
          <Text style={[styles.fine, { color: colors.textSecondary }]}>{t('checkout.payNote')}</Text>
          {open ? <FineLink label={t('plus.restore')} onPress={checkout.restore} /> : null}
          <View style={[styles.links, { flexDirection: dir.row }]}>
            <FineLink label={t('auth.legal.terms')} onPress={() => openLegal('terms')} />
            <Text style={[styles.dot, { color: colors.textSecondary }]}>·</Text>
            <FineLink label={t('auth.legal.privacy')} onPress={() => openLegal('privacy')} />
          </View>
        </View>
      </ScrollView>
      <View style={[styles.close, { top: insets.top + spacing.sm, [dir.rtl ? 'left' : 'right']: spacing.md }]}>
        <HeaderButton icon="close" label={t('common.close')} onPress={onClose} testID="plus-close" />
      </View>
    </View>
  );
}

/**
 * Where a membership stands: until when and by what, whether it renews, a payment the store is retrying, and the way
 * to the app store's own subscription page, which is where it is changed or cancelled.
 */
function Membership({ view, canManage, onManage }: { view: PlusMembershipView; canManage: boolean; onManage: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const day = (iso: string | null) => (iso ? formatDay(new Date(iso), locale) : '');
  const sub = view.subscription;
  const own = view.via === 'store' && sub;
  const line = !view.member
    ? t('plus.member.onHold')
    : own && sub.state === 'grace'
      ? t('plus.member.grace', { date: day(sub.expiresAt) })
      : own && sub.autoRenews && sub.state === 'active'
        ? t('plus.member.renews', { date: day(sub.expiresAt) })
        : own
          ? t('plus.member.ends', { date: day(sub.expiresAt) })
          : view.via === 'family'
            ? t('plus.member.family', { date: day(view.until) })
            : t('plus.member.until', { date: day(view.until) });
  const store = Platform.OS === 'ios' ? 'apple' : 'google';
  return (
    <View style={[styles.member, { backgroundColor: colors.surface, borderColor: colors.gold }]} testID="plus-membership">
      {view.member ? (
        <Text style={[styles.memberTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('plus.member.title')}
        </Text>
      ) : null}
      <Text style={[styles.perkText, dir.text, { color: colors.textPrimary }]}>{line}</Text>
      {sub && (view.via === 'store' || !view.member) ? (
        sub.platform === store ? (
          canManage ? <ClayButton label={t('plus.manage')} onPress={onManage} testID="plus-manage" /> : null
        ) : (
          <Text style={[styles.fineStart, dir.text, { color: colors.textSecondary }]}>{t('plus.manageElsewhere')}</Text>
        )
      ) : null}
    </View>
  );
}

/** The deer under the sky, floating a little, with sparkles that twinkle; all still under Reduce Motion. */
function Hero({ dark }: { dark: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const alive = useMotionAlive();
  const float = useRef(new Animated.Value(0)).current;
  const twinkle = useRef(new Animated.Value(0)).current;
  const art = useMemo(() => ({ sky: plusHeroSky({ dark, idPrefix: 'plus-screen-sky' }), figure: plusHeroFigure({ idPrefix: 'plus-screen-deer' }), sparkles: plusHeroSparkles({ dark }) }), [dark]);
  useEffect(() => {
    if (reduce || !alive) {
      float.setValue(0);
      twinkle.setValue(0);
      return;
    }
    const wave = (value: Animated.Value, ms: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(value, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
          Animated.timing(value, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
        ]),
      );
    const loops = Animated.parallel([wave(float, 2600), wave(twinkle, 1700)]);
    loops.start();
    return () => loops.stop();
  }, [reduce, alive, float, twinkle]);
  const layer = (xml: string) => <SvgXml xml={xml} width="100%" height="100%" />;
  return (
    <View style={styles.hero} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={StyleSheet.absoluteFill}>{layer(art.sky)}</View>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }] }]}>
        {layer(art.figure)}
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: twinkle.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] }) }]}>{layer(art.sparkles)}</Animated.View>
      {/* The picture melts into the page instead of ending at an edge. */}
      <LinearGradient colors={[`${colors.background}00`, colors.background]} style={styles.heroFade} pointerEvents="none" />
    </View>
  );
}

/** One plan to choose: what it bills, standing largest, then what that is a month, its saving or the people it covers. */
function PlanCard({
  plan,
  prices,
  chosen,
  onChoose,
  t,
}: {
  plan: PlusPlan;
  prices: PlanPrices;
  chosen: boolean;
  onChoose: () => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const reduce = useReducedMotion();
  const dir = useDirection();
  const scale = useRef(new Animated.Value(chosen ? 1.015 : 1)).current;
  useEffect(() => {
    const to = chosen ? 1.015 : 1;
    if (reduce) scale.setValue(1);
    else Animated.spring(scale, { toValue: to, friction: 6, tension: 160, useNativeDriver: true }).start();
  }, [chosen, reduce, scale]);
  const name: TranslationKey = plan.id === 'yearly' ? 'plus.plan.yearly' : plan.id === 'monthly' ? 'plus.plan.monthly' : 'plus.plan.family';
  const billed = t(plan.period === 'year' ? 'plus.price.year' : 'plus.price.month', { price: prices.billed });
  const saving = prices.saving;
  const lines = [
    prices.monthly ? t('plus.price.month', { price: prices.monthly }) : null,
    prices.intro ? t('plus.firstMonth', { price: prices.intro }) : null,
    plan.people > 1 ? t('plus.people', { count: plan.people }) : null,
  ].filter((line): line is string => line !== null);
  const gold = scheme === 'dark' ? colors.gold : colors.goldText;
  const edge = chosen ? colors.gold : colors.separator;
  return (
    <Pressable onPress={onChoose} accessibilityRole="radio" accessibilityState={{ checked: chosen }} aria-checked={chosen} accessibilityLabel={[t(name), billed, ...lines].join(', ')} testID={`plus-plan-${plan.id}`}>
      <Animated.View
        style={[
          styles.plan,
          { backgroundColor: chosen ? `${colors.gold}1A` : colors.surface, borderColor: edge, borderWidth: chosen ? 2 : 1.5, transform: [{ scale }] },
        ]}
      >
        <View style={[styles.planTop, { flexDirection: dir.row }]}>
          <Text style={[styles.planName, { color: colors.textPrimary }]}>{t(name)}</Text>
          {saving > 0 ? (
            <View style={[styles.badge, { backgroundColor: colors.gold }]}>
              <Text style={[styles.badgeText, { color: colors.textOnGold }]}>{t('plus.bestValue')}</Text>
            </View>
          ) : null}
          <View style={[styles.tick, { borderColor: chosen ? colors.gold : colors.switchOff, backgroundColor: chosen ? colors.gold : 'transparent' }]}>
            {chosen ? <Icon name="check" size={14} color={colors.textOnGold} /> : null}
          </View>
        </View>
        <Text style={[styles.planPrice, dir.text, { color: colors.textPrimary }]}>{billed}</Text>
        <View style={[styles.planLines, { flexDirection: dir.row }]}>
          {lines.length > 0 ? <Text style={[styles.planLine, { color: colors.textSecondary }]}>{lines.join(' · ')}</Text> : null}
          {saving > 0 ? <Text style={[styles.planSave, { color: gold }]}>{t('plus.save', { percent: saving })}</Text> : null}
        </View>
        {scheme === 'dark' ? <Rim /> : null}
      </Animated.View>
    </Pressable>
  );
}

/** A faint warm light along a card's top edge by night (palette `cardRim`). */
function Rim(): React.JSX.Element | null {
  const { colors, scheme } = useTheme();
  return scheme === 'dark' ? <View pointerEvents="none" style={[styles.rim, { backgroundColor: colors.cardRim }]} /> : null;
}

/** A small link in the fine print, a fingertip tall. */
function FineLink({ label, onPress }: { label: string; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} style={styles.link}>
      <Text style={[styles.linkText, { color: colors.textPrimary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hero: { width: '100%', aspectRatio: PLUS_HERO_VIEW.w / PLUS_HERO_VIEW.h, overflow: 'hidden' },
  heroFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '24%' },
  close: { position: 'absolute' },
  body: { paddingHorizontal: spacing.md, gap: spacing.lg, marginTop: -spacing.md },
  head: { alignItems: 'center', gap: spacing.sm },
  wordmark: { alignItems: 'center', gap: spacing.sm },
  wordmarkText: { ...display(typography.sizes.title), fontWeight: typography.weights.bold },
  promise: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center', maxWidth: 320 },
  card: { borderRadius: radii.xl, borderWidth: 1, padding: spacing.md, gap: spacing.md, overflow: 'hidden' },
  perk: { alignItems: 'center', gap: spacing.md },
  perkIcon: { width: 36, height: 36, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  perkText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 22 },
  plans: { gap: spacing.md },
  plan: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.xs, overflow: 'hidden' },
  planTop: { alignItems: 'center', gap: spacing.sm },
  planName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  badge: { borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 2 },
  badgeText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  tick: { width: 24, height: 24, borderRadius: radii.pill, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginStart: 'auto' },
  planPrice: { ...display(typography.sizes.title), fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  planLines: { flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  planLine: { fontSize: typography.sizes.text },
  planSave: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  told: { fontSize: typography.sizes.text, textAlign: 'center', borderRadius: radii.md, padding: spacing.md, overflow: 'hidden' },
  fine: { fontSize: typography.sizes.text, textAlign: 'center', marginTop: -spacing.sm },
  fineStart: { fontSize: typography.sizes.text, lineHeight: 20 },
  member: { borderRadius: radii.xl, borderWidth: 1.5, padding: spacing.md, gap: spacing.sm },
  memberTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  links: { justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs, marginTop: -spacing.lg },
  dot: { fontSize: typography.sizes.text },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: spacing.xs },
  linkText: { fontSize: typography.sizes.text, textDecorationLine: 'underline' },
  rim: { position: 'absolute', top: 0, left: 0, right: 0, height: 1 },
});
