import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { SvgXml } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  MEMBERS_BOX_FREE_GIFTS,
  MEMBERS_BOX_ZER,
  PLUS_HERO_VIEW,
  PLUS_PLANS,
  plusHeroFigure,
  plusHeroSky,
  plusHeroSparkles,
  type PlusGiftReceived,
  type PlusGiftTime,
  type PlusMembershipView,
  type PlusPlan,
  type PlusPlanId,
} from '@kurda/shared';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import type { Locale, TranslationKey } from '../i18n/translations';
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
import { formatDay, isRTL } from '../i18n/format';
import { isKnownAdult } from '../gifts/nudges';
import { readFamily } from '../family/api';
import { useCheckout } from '../checkout/CheckoutProvider';
import { CheckoutNote } from '../checkout/CheckoutNote';
import { PlusWelcome } from '../checkout/CheckoutMoments';
import { periodEnd, type CheckoutAvailability } from '../checkout/checkout';
import type { StoreIntro, StoreProduct, StorePlatform } from '../checkout/store';
import { ClayButton } from '../theme/glass';
import { Skeleton } from '../theme/Skeleton';
import { PlusGiftArt } from '../gifts/plusGift';

const MONTHLY = PLUS_PLANS.find((p) => p.id === 'monthly')!;
const FAMILY_PEOPLE = PLUS_PLANS.find((p) => p.id === 'family')!.people;

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

/** A plan's prices as the store gives them for this storefront, and its renewal terms in words. */
interface PlanPrices {
  /** what each renewal costs, with its period */
  billed: string;
  /** a yearly plan's price spread over its months */
  monthly: string | null;
  /** a cheaper start, what it costs and when it ends */
  intro: string | null;
  saving: number;
  /** how it renews, said beside the button that buys it */
  terms: string;
}

/** A price in a store's currency, written for the reader's language. */
function money(amount: number, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** A store's price or a date inside a right-to-left sentence, kept whole in its own direction. */
function isolate(text: string, locale: Locale): string {
  return isRTL(locale) ? `⁨${text}⁩` : text;
}

/** The day and month a cheaper start ends ("2 January"). */
function shortDay(date: Date, locale: Locale): string {
  try {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(date);
  } catch {
    return formatDay(date, locale);
  }
}

/** What a cheaper start costs: nothing, a price paid once, or a price each month or year of it. */
function introCost(intro: StoreIntro, locale: Locale, t: Translate): string | null {
  if (intro.price === null) return null;
  const price = isolate(intro.price, locale);
  return intro.per === 'month' ? t('plus.price.month', { price }) : intro.per === 'year' ? t('plus.price.year', { price }) : price;
}

/** A plan's prices from the store; null while the store has not listed it, so no price is ever made up. */
export function pricesOf(plan: PlusPlan, products: Readonly<Record<string, StoreProduct>>, locale: Locale, t: Translate, now: Date = new Date()): PlanPrices | null {
  const own = products[plan.storeId];
  if (!own) return null;
  const monthly = products[MONTHLY.storeId];
  const billed = t(plan.period === 'year' ? 'plus.price.year' : 'plus.price.month', { price: isolate(own.price, locale) });
  const spread = plan.period === 'year' && own.amount !== null && own.currency ? money(Math.round((own.amount / 12) * 100) / 100, own.currency, locale) : null;
  const saving =
    plan.id === 'yearly' && own.amount !== null && monthly?.amount && monthly.currency === own.currency
      ? Math.max(0, Math.floor((1 - own.amount / (monthly.amount * 12)) * 100))
      : 0;
  if (!own.intro) return { billed, monthly: spread ? t('plus.price.month', { price: isolate(spread, locale) }) : null, intro: null, saving, terms: t('plus.terms', { price: billed }) };
  const date = isolate(shortDay(periodEnd(own.intro.lasts, now), locale), locale);
  const cost = introCost(own.intro, locale, t);
  return {
    billed,
    monthly: spread ? t('plus.price.month', { price: isolate(spread, locale) }) : null,
    intro: cost === null ? t('plus.intro.free', { date, price: billed }) : t('plus.intro.paid', { intro: cost, date, price: billed }),
    saving,
    terms: t('plus.terms.intro', { date, price: billed }),
  };
}

/** Why nothing can be bought here just now: for a while (tried again), or not at all; null while buying is open. */
function closedWords(availability: CheckoutAvailability, t: Translate): { text: string; retry: boolean } | null {
  switch (availability) {
    case 'open':
    case 'loading':
      return null;
    case 'store':
      return { text: t('checkout.storeClosed'), retry: true };
    case 'offline':
      return { text: t('checkout.offline'), retry: true };
    case 'age':
    case 'parent':
      return { text: t('checkout.failed.notAllowed'), retry: false };
    default:
      return { text: t('checkout.off'), retry: false };
  }
}

/**
 * The Hevalo+ page, matching the website's: the deer under a warm sky, what members get, the three plans at the prices
 * the phone's app store gives them (none is made up while it has not), each billed price standing largest with its
 * cheaper start and the day that ends, and the gold button that opens the store's own purchase sheet, with how it
 * renews, restore, offer codes, purchase history and the legal links beneath it. A member sees where their
 * membership stands instead, and how to manage it in their app store, or who manages a family's plan, and Hevalo+ they
 * were given as a gift, from whom and when it runs ("1 month from @azad", "Starts when your subscription stops"). Where
 * buying is not open nothing suggests it. Only a known adult sees the page: a child's profile and anyone under 18 or of
 * unknown age are taken straight back.
 */
export function PlusScreen({ onClose, onHistory, plan: initial }: { onClose: () => void; onHistory?: () => void; plan?: PlusPlanId }): React.JSX.Element | null {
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
  // where the membership stands is read again each time the page opens, and what it said is let go as it closes
  const { refreshMembership, dismiss } = checkout;
  useEffect(() => {
    if (away) return;
    refreshMembership();
    return dismiss;
  }, [away, refreshMembership, dismiss]);
  if (away) return null;

  const { state } = checkout;
  const membership = state.membership;
  const open = state.availability === 'open';
  const busy = state.status.phase === 'buying' || state.status.phase === 'confirming' || state.status.phase === 'restoring';
  const onHold = membership && !membership.member && membership.subscription?.state === 'on_hold';
  const welcome = state.status.phase === 'done' && state.status.answer.kind === 'plus';
  const closed = closedWords(state.availability, t);
  // a plan is offered only where it could be bought now, or soon once the store or Hevalo can be reached again
  const offer = !membership?.member && !onHold && (open || state.availability === 'loading' || closed?.retry === true);
  const perks: { icon: IconName; text: string }[] = [
    { icon: 'gift', text: t('plus.perk.box', { zer: MEMBERS_BOX_ZER, gifts: MEMBERS_BOX_FREE_GIFTS }) },
    { icon: 'sparkle', text: t('plus.perk.earn') },
    { icon: 'ice', text: t('plus.perk.streak') },
    { icon: 'palette', text: t('plus.perk.looks') },
    { icon: 'people', text: t('plus.perk.family', { count: FAMILY_PEOPLE }) },
  ];
  const gold = scheme === 'dark' ? colors.gold : colors.goldText;
  const chosenPlan = PLUS_PLANS.find((p) => p.id === chosen)!;
  const chosenPrices = pricesOf(chosenPlan, state.products, locale, t);
  const extras = [
    open ? { label: t('plus.restore'), onPress: checkout.restore } : null,
    open && state.codes ? { label: t('plus.redeemCode'), onPress: checkout.redeemCode } : null,
    onHistory ? { label: t('checkout.history.title'), onPress: onHistory } : null,
  ].filter((link): link is { label: string; onPress: () => void } => link !== null);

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

          {welcome ? <PlusWelcome onDone={dismiss} /> : null}

          {membership && (membership.member || onHold) ? <Membership view={membership} phone={state.platform} onManage={checkout.manage} /> : null}
          {membership?.gifts && membership.gifts.gifts.length > 0 ? <GiftedTime time={membership.gifts} /> : null}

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

          {offer ? (
            <>
              <View accessibilityRole="radiogroup" accessibilityLabel={t('plus.choosePlan')} style={styles.plans}>
                {PLUS_PLANS.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    prices={pricesOf(plan, state.products, locale, t)}
                    loading={state.availability === 'loading'}
                    chosen={plan.id === chosen}
                    onChoose={() => setChosen(plan.id)}
                    t={t}
                  />
                ))}
              </View>
              {open && chosenPrices ? (
                <>
                  <PlusButton label={t('plus.cta')} onJoin={() => (busy ? undefined : checkout.buy(chosenPlan.storeId))} />
                  <Text style={[styles.fine, { color: colors.textSecondary }]} testID="plus-terms">
                    {`${chosenPrices.terms} ${t('plus.cancelAnytime')}`}
                  </Text>
                </>
              ) : null}
            </>
          ) : null}
          {closed && !membership?.member && !onHold ? (
            <View style={[styles.told, { backgroundColor: colors.controlTrack }]} testID="plus-closed">
              <Text style={[styles.toldText, { color: colors.textPrimary }]}>{closed.text}</Text>
              {closed.retry ? <ClayButton label={t('common.retry')} variant="outline" onPress={checkout.retry} testID="plus-retry" /> : null}
            </View>
          ) : null}
          <CheckoutNote kind="plus" />
          {offer && open ? <Text style={[styles.fine, { color: colors.textSecondary }]}>{t('checkout.payNote')}</Text> : null}
          {extras.length > 0 ? (
            <View style={[styles.links, { flexDirection: dir.row }]}>
              {extras.map((link, i) => (
                <View key={link.label} style={[styles.linkPair, { flexDirection: dir.row }]}>
                  {i > 0 ? <Text style={[styles.dot, { color: colors.textSecondary }]}>·</Text> : null}
                  <FineLink label={link.label} onPress={link.onPress} />
                </View>
              ))}
            </View>
          ) : null}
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

/** The name of whoever owns the family whose plan makes this account a member, once read. */
function useFamilyManager(enabled: boolean): string | null {
  const { client, user } = useAuth();
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void readFamily(client).then((res) => {
      const family = res.ok ? res.data.family : null;
      const owner = family?.members.find((m) => m.userId === family.ownerId);
      if (live && owner && owner.userId !== user?.id) setName(owner.name);
    });
    return () => {
      live = false;
    };
  }, [enabled, client, user?.id]);
  return enabled ? name : null;
}

/**
 * Where a membership stands: until when and by what, whether it renews, a payment the store is retrying, and the way
 * to the app store's own subscription page, which is where it is changed or cancelled; or, for a family's plan, who
 * manages it.
 */
function Membership({ view, phone, onManage }: { view: PlusMembershipView; phone: StorePlatform | null; onManage: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const day = (iso: string | null) => (iso ? isolate(formatDay(new Date(iso), locale), locale) : '');
  const sub = view.subscription;
  const own = view.via === 'store' && sub;
  const manager = useFamilyManager(view.member && view.via === 'family');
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
  return (
    <View style={[styles.member, { backgroundColor: colors.surface, borderColor: colors.gold }]} testID="plus-membership">
      {view.member ? (
        <Text style={[styles.memberTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('plus.member.title')}
        </Text>
      ) : null}
      <Text style={[styles.perkText, dir.text, { color: colors.textPrimary }]}>{line}</Text>
      {manager ? <Text style={[styles.fineStart, dir.text, { color: colors.textSecondary }]}>{t('plus.member.familyBy', { name: manager })}</Text> : null}
      {sub && (view.via === 'store' || !view.member) ? (
        sub.platform === phone ? (
          <ClayButton label={t('plus.manage')} onPress={onManage} testID="plus-manage" />
        ) : phone ? (
          <Text style={[styles.fineStart, dir.text, { color: colors.textSecondary }]}>{t('plus.manageElsewhere')}</Text>
        ) : null
      ) : null}
    </View>
  );
}

/** Who gave a Hevalo+ gift and how long it is: "1 month from @azad", or from a member the reader may not see. */
function giftedFrom(gift: PlusGiftReceived, locale: Locale, t: Translate): string {
  const year = gift.gift === 'year';
  if (!gift.from) return t(year ? 'plus.gifted.yearMember' : 'plus.gifted.monthMember');
  return t(year ? 'plus.gifted.year' : 'plus.gifted.month', { name: isolate(`@${gift.from.username}`, locale) });
}

/**
 * Hevalo+ given to them as gifts, oldest first, each with who gave it and when it runs: until a day while it runs, from a
 * day while it waits after what covers them now, or once their own subscription stops while it is kept for them.
 */
function GiftedTime({ time }: { time: PlusGiftTime }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const day = (iso: string | null) => (iso ? isolate(formatDay(new Date(iso), locale), locale) : '');
  const when = (gift: PlusGiftReceived): string =>
    gift.state === 'banked'
      ? t('plus.gifted.banked')
      : gift.state === 'waiting'
        ? t('plus.gifted.waiting', { date: day(gift.startsAt) })
        : t('plus.gifted.running', { date: day(gift.endsAt) });
  return (
    <View style={[styles.member, { backgroundColor: colors.surface, borderColor: colors.separator }]} testID="plus-gifted">
      <Text style={[styles.memberTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('plus.gifted.title')}
      </Text>
      {time.gifts.map((gift, i) => (
        <View key={gift.giftId ?? `${gift.givenAt}-${i}`} style={[styles.gifted, { flexDirection: dir.row }]} accessible accessibilityLabel={`${giftedFrom(gift, locale, t)}. ${when(gift)}`}>
          <PlusGiftArt term={gift.gift} size={40} play={false} />
          <View style={styles.giftedWords}>
            <Text style={[styles.perkText, dir.text, { color: colors.textPrimary }]}>{giftedFrom(gift, locale, t)}</Text>
            <Text style={[styles.fineStart, dir.text, { color: colors.textSecondary }]}>{when(gift)}</Text>
          </View>
        </View>
      ))}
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

/**
 * One plan to choose: what it bills, standing largest, then what that is a month, its cheaper start and when that
 * ends, its saving or the people it covers. Without the store's prices yet, a quiet block stands in for them.
 */
function PlanCard({
  plan,
  prices,
  loading,
  chosen,
  onChoose,
  t,
}: {
  plan: PlusPlan;
  prices: PlanPrices | null;
  loading: boolean;
  chosen: boolean;
  onChoose: () => void;
  t: Translate;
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
  const saving = prices?.saving ?? 0;
  const lines = [prices?.monthly ?? null, prices?.intro ?? null, plan.people > 1 ? t('plus.people', { count: plan.people }) : null].filter((line): line is string => line !== null);
  const gold = scheme === 'dark' ? colors.gold : colors.goldText;
  const edge = chosen ? colors.gold : colors.separator;
  const label = [t(name), prices?.billed ?? null, ...lines, saving > 0 ? t('plus.save', { percent: saving }) : null].filter(Boolean).join(', ');
  return (
    <Pressable onPress={onChoose} accessibilityRole="radio" accessibilityState={{ checked: chosen }} aria-checked={chosen} accessibilityLabel={label} testID={`plus-plan-${plan.id}`}>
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
        {prices ? (
          <Text style={[styles.planPrice, dir.text, { color: colors.textPrimary }]}>{prices.billed}</Text>
        ) : loading ? (
          <Skeleton width="45%" height={22} style={dir.rtl ? styles.end : undefined} />
        ) : null}
        {lines.length > 0 || saving > 0 ? (
          <View style={[styles.planLines, { flexDirection: dir.row }]}>
            {lines.length > 0 ? <Text style={[styles.planLine, dir.text, { color: colors.textSecondary }]}>{lines.join(' · ')}</Text> : null}
            {saving > 0 ? <Text style={[styles.planSave, { color: gold }]}>{t('plus.save', { percent: saving })}</Text> : null}
          </View>
        ) : null}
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
  promise: { fontSize: typography.sizes.text, lineHeight: 24, textAlign: 'center', maxWidth: 320 },
  card: { borderRadius: radii.xl, borderWidth: 1, padding: spacing.md, gap: spacing.md, overflow: 'hidden' },
  perk: { alignItems: 'center', gap: spacing.md },
  perkIcon: { width: 36, height: 36, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  perkText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 23 },
  plans: { gap: spacing.md },
  plan: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.xs, overflow: 'hidden' },
  planTop: { alignItems: 'center', gap: spacing.sm },
  planName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  badge: { borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 2 },
  badgeText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  tick: { width: 24, height: 24, borderRadius: radii.pill, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginStart: 'auto' },
  planPrice: { ...display(typography.sizes.title), fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  planLines: { flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  planLine: { flexShrink: 1, fontSize: typography.sizes.text, lineHeight: 22 },
  planSave: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  end: { alignSelf: 'flex-end' },
  told: { borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  toldText: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center' },
  fine: { fontSize: typography.sizes.text, lineHeight: 21, textAlign: 'center', marginTop: -spacing.sm },
  fineStart: { fontSize: typography.sizes.text, lineHeight: 21 },
  member: { borderRadius: radii.xl, borderWidth: 1.5, padding: spacing.md, gap: spacing.sm },
  memberTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  gifted: { alignItems: 'center', gap: spacing.md },
  giftedWords: { flex: 1, gap: 2 },
  links: { justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs, marginTop: -spacing.lg },
  linkPair: { alignItems: 'center', gap: spacing.xs },
  dot: { fontSize: typography.sizes.text },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: spacing.xs },
  linkText: { fontSize: typography.sizes.text, textDecorationLine: 'underline' },
  rim: { position: 'absolute', top: 0, left: 0, right: 0, height: 1 },
});
