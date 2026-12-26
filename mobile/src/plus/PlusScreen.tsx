import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { SvgXml } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  dateText,
  MEMBERS_BOX_ZER,
  numberFormat,
  OFFLINE_MAX_UNITS,
  PLUS_HERO_VIEW,
  PLUS_PAGE_PLANS,
  PLUS_PLANS,
  PLUS_TRIAL_REMIND_DAYS,
  QUIZ_SEATS_PLUS,
  REWARD_GOLD,
  plusHeroFigure,
  plusHeroSky,
  plusPerkOrder,
  plusPitch,
  type PlusFrom,
  type PlusGiftReceived,
  type MembersBoxView,
  type PlusGiftTime,
  type PlusMembershipView,
  type PlusPerk,
  type PlusPlan,
  type PlusPlanId,
} from '@kurda/shared';
import { DarkScheme, useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import type { Locale, TranslationKey } from '../i18n/translations';
import { useAuth } from '../auth/AuthContext';
import { useReducedMotion } from '../a11y/useReducedMotion';
import type { ScrollView } from '../theme/Scroll';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useDirection } from '../reports/direction';
import { Pressable } from '../theme/Pressable';
import { Icon, type IconName } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { PlusButton } from '../theme/PlusButton';
import { HeaderButton } from '../navigation/HeaderButton';
import { display } from '../theme/fonts';
import { radii, spacing, typography } from '../theme/tokens';
import { useOpenLegal } from '../legal/links';
import { formatDay, formatNumber, isRTL } from '../i18n/format';
import { isKnownAdult } from '../gifts/nudges';
import { readFamily } from '../family/api';
import { useCheckout } from '../checkout/CheckoutProvider';
import { CheckoutNote } from '../checkout/CheckoutNote';
import { PlusWelcome } from '../checkout/CheckoutMoments';
import { periodEnd, type CheckoutAvailability } from '../checkout/checkout';
import type { StoreIntro, StoreProduct, StorePeriod, StorePlatform } from '../checkout/store';
import { ClayButton } from '../theme/glass';
import { Skeleton } from '../theme/Skeleton';
import { PlusGiftArt } from '../gifts/plusGift';
import { FreeWeekTimeline } from './FreeWeekTimeline';
import { useZerValue } from '../shop/value';

const MONTHLY = PLUS_PLANS.find((p) => p.id === 'monthly')!;
const FAMILY = PLUS_PLANS.find((p) => p.id === 'family')!;
/** The plans for one person the page offers, the year first; the family plan stands apart beneath them. */
const OWN_PLANS = PLUS_PAGE_PLANS.map((id) => PLUS_PLANS.find((p) => p.id === id)!).filter((p) => p.people === 1);

export const PLAN_NAME: Readonly<Record<PlusPlanId, TranslationKey>> = {
  monthly: 'plus.plan.monthly',
  yearly: 'plus.plan.yearly',
  halfyear: 'plus.plan.halfyear',
  family: 'plus.plan.family',
};

/** A plan's renewal price with its period, by how many months it runs. */
const BILLED: Readonly<Record<PlusPlan['months'], TranslationKey>> = { 1: 'plus.price.month', 6: 'plus.price.halfyear', 12: 'plus.price.year' };

/**
 * The chosen plan's card: warm paper on the night page, so the plan that will be bought is the brightest thing on it.
 * Its ink and gold are the day palette's, which clear 4.5:1 on the paper.
 */
const PAPER = { fill: '#FFF7E8', ink: REWARD_GOLD.light.onGold, soft: '#6E5B40', gold: REWARD_GOLD.light.goldText } as const;

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

/** Where a member's perks are used, so the page can lead a new member there (the routes are the app's). */
export type PlusPlace = 'offline' | 'games' | 'host' | 'family' | 'box' | 'royal';

/** A plan's prices as the store gives them for this storefront, and its renewal terms in words. */
export interface PlanPrices {
  /** what each renewal costs, as the store writes it ("€34.99") */
  price: string;
  /** the same with its period ("€34.99 a year"), as the terms and a screen reader say it */
  billed: string;
  /** what that comes to a month, short ("€2.92/mo") and in words for a screen reader */
  perMonth: { short: string; said: string } | null;
  /** how much it saves against the monthly plan in the same currency, a whole percent rounded down; null where nothing */
  save: number | null;
  /** the store gives this account a free first week on it */
  freeWeek: boolean;
  /** for a free week, the days its reminder comes and its plan starts, as the page writes a day; null otherwise */
  week: { remind: string; starts: string } | null;
  /** how it renews, said above the button that buys it */
  terms: string;
}

/** A price in a store's currency, written for the reader's language. */
function money(amount: number, currency: string, locale: string): string {
  try {
    return numberFormat(locale, { style: 'currency', currency }).format(amount);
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
  return dateText(date, locale, { day: 'numeric', month: 'long' });
}

/** What a cheaper start costs: a price paid once, or a price each month or year of it. */
function introCost(intro: StoreIntro & { price: string }, locale: Locale, t: Translate): string {
  const price = isolate(intro.price, locale);
  return intro.per === 'month' ? t('plus.price.month', { price }) : intro.per === 'year' ? t('plus.price.year', { price }) : price;
}

/** Seven days, however the store writes them. */
const isWeek = (period: StorePeriod): boolean => (period.unit === 'week' && period.count === 1) || (period.unit === 'day' && period.count === 7);

/** A plan's prices from the store; null while the store has not listed it, so no price is ever made up. */
export function pricesOf(plan: PlusPlan, products: Readonly<Record<string, StoreProduct>>, locale: Locale, t: Translate, now: Date = new Date()): PlanPrices | null {
  const own = products[plan.storeId];
  if (!own) return null;
  const monthly = products[MONTHLY.storeId];
  const price = isolate(own.price, locale);
  const billed = t(BILLED[plan.months], { price });
  const known = own.amount !== null && own.currency !== null;
  const month = plan.months === 1 ? price : known ? isolate(money(Math.round((own.amount! / plan.months) * 100) / 100, own.currency!, locale), locale) : null;
  const atMonthly = plan.people === 1 && plan.months > 1 && monthly?.amount && known && monthly.currency === own.currency ? monthly.amount * plan.months : null;
  const save = atMonthly !== null && atMonthly > own.amount! ? Math.floor((1 - own.amount! / atMonthly) * 100) : 0;
  const intro = own.intro;
  const ends = intro ? periodEnd(intro.lasts, now) : null;
  const date = ends ? isolate(shortDay(ends, locale), locale) : '';
  // the server reminds a free week's member two days before it ends, so the terms can name that day
  const remind = ends ? isolate(shortDay(new Date(ends.getTime() - PLUS_TRIAL_REMIND_DAYS * 86_400_000), locale), locale) : '';
  const freeWeek = intro !== null && intro.price === null && isWeek(intro.lasts);
  return {
    price,
    billed,
    perMonth: month ? { short: t('plus.perMonth', { price: month }), said: t('plus.price.month', { price: month }) } : null,
    save: save > 0 ? save : null,
    freeWeek,
    week: freeWeek ? { remind, starts: date } : null,
    terms: !intro
      ? t('plus.terms', { price: billed })
      : intro.price === null
        ? `${t('plus.terms.free', { date, price: billed })} ${t('plus.trialReminder', { date: remind })}`
        : t('plus.terms.paid', { intro: introCost({ ...intro, price: intro.price }, locale, t), date, price: billed }),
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
 * The Hevalo+ page, on its own night in either scheme: the deer under the sky, a headline for what the learner said they
 * learn for, the plans in one list with the chosen one lifted out on paper (what it bills standing out, what that comes
 * to a month beside it), the family plan beneath, and the gold button pinned at the foot with how the chosen plan renews
 * just above it. No plan is chosen in advance: until one is, the button says so and leads to the plans. Each reason to
 * join is told as what it changes, the one that opened the page first. A free first week is promised only
 * where the store says this account gets one. What members get, restore, offer codes, purchase history and the legal
 * links follow below. A member sees where their membership stands instead, and how to manage it in their app store, or
 * who manages a family's plan, and Hevalo+ they were given as a gift. Where buying is not open nothing suggests it.
 * Only a known adult sees the page: a child's profile and anyone under 18 or of unknown age are taken straight back.
 */
export function PlusScreen(props: {
  onClose: () => void;
  onHistory?: () => void;
  onGo?: (place: PlusPlace) => void;
  plan?: PlusPlanId;
  from?: PlusFrom;
}): React.JSX.Element {
  return (
    <DarkScheme>
      <StatusBar style="light" />
      <PlusPage {...props} />
    </DarkScheme>
  );
}

function PlusPage({
  onClose,
  onHistory,
  onGo,
  plan: initial,
  from,
}: {
  onClose: () => void;
  onHistory?: () => void;
  onGo?: (place: PlusPlace) => void;
  plan?: PlusPlanId;
  from?: PlusFrom;
}): React.JSX.Element | null {
  const openLegal = useOpenLegal();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const { user, client } = useAuth();
  const insets = useSafeAreaInsets();
  const dir = useDirection();
  const checkout = useCheckout();
  const zerValue = useZerValue();
  const pitch = plusPitch(user?.road?.for);
  // only a plan somebody asked for to get here starts chosen
  const [chosen, setChosen] = useState<PlusPlanId | null>(initial && PLUS_PAGE_PLANS.includes(initial) ? initial : null);
  const reduce = useReducedMotion();
  const page = useRef<ScrollView>(null);
  const body = useRef(0);
  const plans = useRef(0);
  const [footer, setFooter] = useState(0);
  const scrolled = useRef(new Animated.Value(0)).current;
  const topFade = scrolled.interpolate({ inputRange: [0, 96], outputRange: [0, 1], extrapolate: 'clamp' });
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
  // the page's opening is counted by where it came from, as a daily total and only for someone who could join
  useEffect(() => {
    if (away) return;
    const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';
    void client.post('/me/plus/views', { platform, ...(from ? { from } : {}) });
  }, [away, client, from]);
  const membership = checkout.state.membership;
  const member = !away && membership?.member === true;
  const box = useMonthBox(member);
  if (away) return null;

  const { state } = checkout;
  const open = state.availability === 'open';
  const loading = state.availability === 'loading';
  const busy = state.status.phase === 'buying' || state.status.phase === 'confirming' || state.status.phase === 'restoring';
  const onHold = membership && !membership.member && membership.subscription?.state === 'on_hold';
  const welcome = state.status.phase === 'done' && state.status.answer.kind === 'plus';
  const bought = state.status.phase === 'done' ? state.status.productId : null;
  const closed = closedWords(state.availability, t);
  // a plan is offered only where it could be bought now, or soon once the store or Hevalo can be reached again
  const offer = !membership?.member && !onHold && (open || loading || closed?.retry === true);
  const prices = Object.fromEntries(PLUS_PLANS.map((p) => [p.id, pricesOf(p, state.products, locale, t)])) as Record<PlusPlanId, PlanPrices | null>;
  // the plan just bought began with a free week when its store listing offered one
  const boughtPlan = bought ? PLUS_PLANS.find((p) => p.storeId === bought) : undefined;
  const boughtFreeWeek = boughtPlan ? prices[boughtPlan.id]?.freeWeek === true : false;
  const count = (n: number) => formatNumber(n, locale);
  const each = familyEach(state.products, locale);
  const perk: Record<PlusPerk, { icon: IconName; text: string }> = {
    family: { icon: 'people', text: each ? t('plus.perk.familyEach', { count: count(FAMILY.people), price: each }) : t('plus.perk.family', { count: FAMILY.people }) },
    host: { icon: 'crown', text: t('plus.perk.host', { count: count(QUIZ_SEATS_PLUS) }) },
    games: { icon: 'game', text: t('plus.perk.games') },
    offline: { icon: 'download', text: t('plus.perk.offline', { count: count(OFFLINE_MAX_UNITS) }) },
    box: { icon: 'gift', text: t('plus.perk.boxValue', { zer: count(MEMBERS_BOX_ZER), value: zerValue(MEMBERS_BOX_ZER) }) },
    royal: { icon: 'palette', text: t('plus.perk.royal') },
    earn: { icon: 'coin', text: t('plus.perk.earnLessons') },
    streak: { icon: 'ice', text: t('plus.perk.busyWeek') },
  };
  // a member is shown the same perks as ways in: each one used somewhere in the app leads there
  const ownsFamily = member && membership?.via === 'store' && membership.subscription?.plan === 'family';
  const use: Partial<Record<PlusPerk, { text: string; place: PlusPlace }>> =
    member && onGo
      ? {
          offline: { text: t('plus.use.offline', { count: count(OFFLINE_MAX_UNITS) }), place: 'offline' },
          games: { text: t('plus.use.games'), place: 'games' },
          host: { text: t('plus.use.host', { count: count(QUIZ_SEATS_PLUS) }), place: 'host' },
          ...(ownsFamily ? { family: { text: t('plus.use.family', { count: count(FAMILY.people) }), place: 'family' as const } } : {}),
          ...(box ? { box: { text: t('plus.use.boxReady'), place: 'box' as const } } : {}),
          royal: { text: t('plus.use.royal'), place: 'royal' },
        }
      : {};
  if (member && !box) perk.box = { ...perk.box, text: t('plus.use.boxNext') };
  const perks = plusPerkOrder(pitch, from ?? null).map((key) => ({ key, ...perk[key], use: use[key] }));
  const chosenPlan = PLUS_PLANS.find((p) => p.id === chosen);
  const chosenPrices = chosen ? prices[chosen] : null;
  const pinned = offer && open && (chosenPlan ? chosenPrices !== null : PLUS_PAGE_PLANS.some((id) => prices[id] !== null));
  const toPlans = () => page.current?.scrollTo({ y: Math.max(0, body.current + plans.current - insets.top - spacing.xxl), animated: !reduce });
  const extras = [
    open ? { label: t('plus.restore'), onPress: checkout.restore } : null,
    open && state.codes ? { label: t('plus.redeemCode'), onPress: checkout.redeemCode } : null,
    onHistory ? { label: t('checkout.history.title'), onPress: onHistory } : null,
  ].filter((link): link is { label: string; onPress: () => void } => link !== null);
  const row = (plan: PlusPlan) => (
    <PlanRow key={plan.id} plan={plan} prices={prices[plan.id]} loading={loading} chosen={plan.id === chosen} onChoose={() => setChosen(plan.id)} t={t} />
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Animated.ScrollView
        ref={page}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: (pinned ? footer : insets.bottom) + spacing.xl }}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrolled } } }], { useNativeDriver: true })}
      >
        <Hero />
        <View style={[styles.body, dir.text]} onLayout={(e) => (body.current = e.nativeEvent.layout.y)}>
          <View style={styles.head}>
            <View style={[styles.wordmark, { flexDirection: dir.row }]}>
              <Icon name="crown" size={28} color={colors.gold} />
              <Text style={[styles.wordmarkText, { color: colors.gold }]} accessibilityRole="header">
                {t('profile.premium')}
              </Text>
            </View>
            <Text style={[styles.lead, { color: colors.textPrimary }]}>
              {offer ? t(pitch === 'together' ? 'plus.pitch.together' : 'plus.pitch.own') : t('plus.mission')}
            </Text>
          </View>

          {welcome ? <PlusWelcome onDone={dismiss} freeWeek={boughtFreeWeek} /> : null}

          {membership && (membership.member || onHold) ? <Membership view={membership} phone={state.platform} onManage={checkout.manage} /> : null}
          {membership?.gifts && membership.gifts.gifts.length > 0 ? <GiftedTime time={membership.gifts} /> : null}

          {offer ? (
            <View accessibilityRole="radiogroup" accessibilityLabel={t('plus.choosePlan')} style={styles.plans} onLayout={(e) => (plans.current = e.nativeEvent.layout.y)}>
              <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.separator }]}>{OWN_PLANS.map(row)}</View>
              <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.separator }]}>{row(FAMILY)}</View>
              {open ? <Text style={[styles.centre, { color: colors.textSecondary }]}>{t('plus.cancelShort')}</Text> : null}
            </View>
          ) : null}
          {offer && open && chosenPrices?.week ? <FreeWeekTimeline {...chosenPrices.week} billed={chosenPrices.billed} /> : null}
          {closed && !membership?.member && !onHold ? (
            <View style={[styles.told, { backgroundColor: colors.controlTrack }]} testID="plus-closed">
              <Text style={[styles.toldText, { color: colors.textPrimary }]}>{closed.text}</Text>
              {closed.retry ? <ClayButton label={t('common.retry')} variant="outline" onPress={checkout.retry} testID="plus-retry" /> : null}
            </View>
          ) : null}

          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]} testID="plus-perks">
            {offer ? <Text style={[styles.perkText, dir.text, { color: colors.textSecondary }]}>{t('plus.mission')}</Text> : null}
            {member ? (
              <Text style={[styles.memberTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
                {t('plus.use.title')}
              </Text>
            ) : null}
            {perks.map((perk) => {
              const icon = (
                <View style={[styles.perkIcon, { backgroundColor: `${colors.gold}29` }]}>
                  <Icon name={perk.icon} size={20} color={colors.gold} />
                </View>
              );
              const way = perk.use;
              return way && onGo ? (
                <Pressable
                  key={perk.key}
                  onPress={() => onGo(way.place)}
                  accessibilityRole="link"
                  accessibilityLabel={way.text}
                  style={({ pressed }) => [styles.perk, { flexDirection: dir.row }, pressed && heldDim]}
                  testID={`plus-use-${way.place}`}
                >
                  {icon}
                  <Text style={[styles.perkText, dir.text, { color: colors.textPrimary }]}>{way.text}</Text>
                  <Icon name="chevron-right" size={16} color={colors.textSecondary} style={dir.flip ?? undefined} />
                </Pressable>
              ) : (
                <View key={perk.key} style={[styles.perk, { flexDirection: dir.row }]}>
                  {icon}
                  <Text style={[styles.perkText, dir.text, { color: colors.textPrimary }]}>{perk.text}</Text>
                </View>
              );
            })}
          </View>
          <CheckoutNote kind="plus" />
          {offer && open ? <Text style={[styles.centre, { color: colors.textSecondary }]}>{`${t('plus.cancelAnytime')} ${t('checkout.payNote')}`}</Text> : null}
          {extras.length > 0 ? (
            <View style={[styles.links, { flexDirection: dir.row }]}>
              {extras.map((link) => (
                <FineLink key={link.label} label={link.label} onPress={link.onPress} />
              ))}
            </View>
          ) : null}
          <View style={[styles.links, { flexDirection: dir.row }]}>
            <FineLink label={t('auth.legal.terms')} onPress={() => openLegal('terms')} />
            <FineLink label={t('auth.legal.privacy')} onPress={() => openLegal('privacy')} />
          </View>
        </View>
      </Animated.ScrollView>
      {pinned ? (
        <View
          style={[styles.foot, { paddingBottom: insets.bottom + spacing.sm, backgroundColor: colors.background }]}
          onLayout={(e) => setFooter(e.nativeEvent.layout.height)}
        >
          <LinearGradient colors={[`${colors.background}00`, colors.background]} style={styles.footFade} pointerEvents="none" />
          {chosenPrices ? (
            <Text style={[styles.centre, { color: colors.textSecondary }]} testID="plus-terms">
              {chosenPrices.terms}
            </Text>
          ) : null}
          <PlusButton
            label={t(!chosenPrices ? 'plus.choosePlan' : chosenPrices.freeWeek ? 'plus.cta.freeWeek' : 'plus.cta')}
            onJoin={() => (!chosenPlan ? toPlans() : busy ? undefined : checkout.buy(chosenPlan.storeId, from))}
          />
        </View>
      ) : null}
      <Animated.View pointerEvents="none" style={[styles.topFade, { height: insets.top + spacing.xxl, opacity: topFade }]}>
        <LinearGradient colors={[colors.background, colors.background, `${colors.background}00`]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <View style={[styles.close, { top: insets.top + spacing.sm, [dir.rtl ? 'right' : 'left']: spacing.md }]}>
        <HeaderButton icon="close" label={t('common.close')} onPress={onClose} testID="plus-close" />
      </View>
    </View>
  );
}

/** This month's members' box once read, for a member only; null when it is not there (not given yet, or a free week). */
function useMonthBox(member: boolean): MembersBoxView['box'] {
  const { client } = useAuth();
  const [box, setBox] = useState<MembersBoxView['box']>(null);
  useEffect(() => {
    if (!member) return;
    let live = true;
    void client.get<MembersBoxView>('/me/members-box').then((res) => {
      if (live && res.ok) setBox(res.data.box);
    });
    return () => {
      live = false;
    };
  }, [client, member]);
  return member ? box : null;
}

/** What the family plan comes to a month for each of its people, in the store's currency; null until the store lists it. */
function familyEach(products: Readonly<Record<string, StoreProduct>>, locale: Locale): string | null {
  const own = products[FAMILY.storeId];
  if (!own || own.amount === null || own.currency === null) return null;
  return isolate(money(Math.round((own.amount / FAMILY.months / FAMILY.people) * 100) / 100, own.currency, locale), locale);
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

/** The deer under the sky, floating a little; still under Reduce Motion. */
function Hero(): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const dark = scheme === 'dark';
  const reduce = useReducedMotion();
  const alive = useMotionAlive();
  const float = useRef(new Animated.Value(0)).current;
  const art = useMemo(() => ({ sky: plusHeroSky({ dark, idPrefix: 'plus-screen-sky' }), figure: plusHeroFigure({ idPrefix: 'plus-screen-deer' }) }), [dark]);
  useEffect(() => {
    if (reduce || !alive) {
      float.setValue(0);
      return;
    }
    const wave = (value: Animated.Value, ms: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(value, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
          Animated.timing(value, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
        ]),
      );
    const loop = wave(float, 2600);
    loop.start();
    return () => loop.stop();
  }, [reduce, alive, float]);
  // The crown stands clear of whatever the phone has at the top of its screen; the sky grows to fill the room.
  const lower = Math.max(0, useSafeAreaInsets().top - spacing.xl);
  const layer = (xml: string, fit = 'xMidYMid meet') => <SvgXml xml={xml} width="100%" height="100%" preserveAspectRatio={fit} />;
  return (
    <View style={[styles.hero, { paddingTop: lower }]} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={StyleSheet.absoluteFill}>{layer(art.sky, 'xMidYMax slice')}</View>
      <Animated.View style={[styles.heroFigure, { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }] }]}>
        {layer(art.figure)}
      </Animated.View>
      {/* The picture melts into the page instead of ending at an edge. */}
      <LinearGradient colors={[`${colors.background}00`, colors.background]} style={styles.heroFade} pointerEvents="none" />
    </View>
  );
}

/**
 * One plan in the list, a ring at its start that a tap fills. Chosen, it lifts out of the list onto paper with a gold
 * edge, the ring a gold tick, and, on a plan that saves, a tab saying how much. What it bills, with its period, is the strongest price on it, as the stores ask;
 * what that comes to a month sits quieter at the end. No price is struck through, since a crossed-out price reads as one
 * once charged. The monthly plan's price is its month, so it stands at the end in full. Without the store's prices yet,
 * a quiet block stands in.
 */
function PlanRow({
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
  const { colors } = useTheme();
  const { locale } = useI18n();
  const reduce = useReducedMotion();
  const dir = useDirection();
  const lift = useRef(new Animated.Value(chosen ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) lift.setValue(chosen ? 1 : 0);
    else Animated.spring(lift, { toValue: chosen ? 1 : 0, friction: 7, tension: 170, useNativeDriver: true }).start();
  }, [chosen, reduce, lift]);
  // a saving the store's prices give, never a claim about what most people choose
  const save = prices?.save ? t('plus.save', { percent: formatNumber(prices.save, locale) }) : null;
  const monthOnly = plan.months === 1;
  const ink = chosen ? PAPER.ink : colors.textPrimary;
  const soft = chosen ? PAPER.soft : colors.textSecondary;
  const people = plan.people > 1 ? t('plus.people', { count: plan.people }) : null;
  const freeWeek = prices?.freeWeek ? t('plus.firstWeekFree') : null;
  const label = [
    t(PLAN_NAME[plan.id]),
    prices?.billed ?? null,
    monthOnly ? null : (prices?.perMonth?.said ?? null),
    people,
    freeWeek,
    save,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <Pressable onPress={onChoose} accessibilityRole="radio" accessibilityState={{ checked: chosen }} aria-checked={chosen} accessibilityLabel={label} testID={`plus-plan-${plan.id}`}>
      <Animated.View
        style={[
          styles.row,
          chosen ? [styles.rowChosen, { backgroundColor: PAPER.fill, borderColor: colors.gold }] : null,
          { transform: [{ scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.02] }) }] },
        ]}
      >
        {chosen && save ? (
          <View style={[styles.tab, { backgroundColor: colors.gold }, dir.rtl ? styles.tabRtl : styles.tabLtr]}>
            <Text style={[styles.tabText, { color: colors.textOnGold }]}>{save}</Text>
          </View>
        ) : null}
        <View style={[styles.rowLine, { flexDirection: dir.row }]}>
          <View style={[styles.ring, chosen ? { backgroundColor: colors.gold, borderColor: colors.gold } : { borderColor: colors.textSecondary }]}>
            {chosen ? <Icon name="check" size={14} color={colors.textOnGold} weight="bold" /> : null}
          </View>
          <View style={styles.rowWords}>
            <View style={[styles.nameLine, { flexDirection: dir.row }]}>
              <Text style={[styles.planName, dir.text, { color: ink }]}>{t(PLAN_NAME[plan.id])}</Text>
              {save && !chosen ? (
                <View style={[styles.pill, { borderColor: colors.gold }]}>
                  <Text style={[styles.pillText, { color: colors.gold }]}>{save}</Text>
                </View>
              ) : null}
            </View>
            {people ? <Text style={[styles.planLine, dir.text, { color: soft }]}>{people}</Text> : null}
            {prices && !monthOnly ? (
              <Text style={[styles.price, dir.text, { color: ink }]}>{prices.billed}</Text>
            ) : !prices && loading ? (
              <Skeleton width={96} height={18} style={dir.rtl ? styles.end : undefined} />
            ) : null}
            {freeWeek ? <Text style={[styles.planLine, dir.text, { color: soft }]}>{freeWeek}</Text> : null}
          </View>
          {prices?.perMonth ? (
            <Text style={[monthOnly ? styles.price : styles.perMonth, { color: monthOnly ? ink : soft }]}>{prices.perMonth.short}</Text>
          ) : !prices && loading && monthOnly ? (
            <Skeleton width={80} height={18} />
          ) : null}
        </View>
      </Animated.View>
    </Pressable>
  );
}

/** A small link in the fine print, a fingertip tall. */
function FineLink({ label, onPress }: { label: string; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} style={({ pressed }) => [styles.link, pressed && heldDim]}>
      <Text style={[styles.linkText, { color: colors.textPrimary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hero: { width: '100%', overflow: 'hidden' },
  heroFigure: { width: '100%', aspectRatio: PLUS_HERO_VIEW.w / PLUS_HERO_VIEW.h },
  heroFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '24%' },
  close: { position: 'absolute' },
  // Once the page scrolls, the top darkens so prices slip under the close button instead of beside it.
  topFade: { position: 'absolute', left: 0, right: 0, top: 0 },
  body: { paddingHorizontal: spacing.md, gap: spacing.lg, marginTop: -spacing.md },
  head: { alignItems: 'center', gap: spacing.sm },
  wordmark: { alignItems: 'center', gap: spacing.sm },
  wordmarkText: { ...display(typography.sizes.title), fontWeight: typography.weights.bold },
  lead: { fontSize: typography.sizes.text, lineHeight: 24, textAlign: 'center', maxWidth: 340 },
  card: { borderRadius: radii.xl, borderWidth: 1, padding: spacing.md, gap: spacing.md },
  perk: { alignItems: 'center', gap: spacing.md },
  perkIcon: { width: 36, height: 36, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  perkText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 23 },
  plans: { gap: spacing.md },
  list: { borderRadius: radii.xl, borderWidth: 1, paddingVertical: spacing.xs },
  row: { minHeight: 76, paddingHorizontal: spacing.md, paddingVertical: spacing.md, justifyContent: 'center', borderRadius: radii.lg, borderWidth: 2, borderColor: 'transparent' },
  // The chosen row reaches past the list's edges, as a card laid on it.
  rowChosen: {
    marginHorizontal: -spacing.xs,
    marginVertical: spacing.xs,
    paddingTop: spacing.lg + spacing.sm,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 6,
  },
  tab: { position: 'absolute', top: -2, paddingHorizontal: spacing.md, paddingVertical: 3 },
  tabLtr: { left: -2, borderTopLeftRadius: radii.lg, borderBottomRightRadius: radii.md },
  tabRtl: { right: -2, borderTopRightRadius: radii.lg, borderBottomLeftRadius: radii.md },
  tabText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  rowLine: { alignItems: 'center', gap: spacing.md },
  rowWords: { flex: 1, gap: 2 },
  nameLine: { alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  planName: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  pill: { borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: spacing.sm },
  pillText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  planLine: { fontSize: typography.sizes.text, lineHeight: 22 },
  price: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  perMonth: { fontSize: typography.sizes.text, fontWeight: typography.weights.regular, fontVariant: ['tabular-nums'] },
  ring: { width: 26, height: 26, borderRadius: radii.pill, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  end: { alignSelf: 'flex-end' },
  told: { borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  toldText: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center' },
  centre: { fontSize: typography.sizes.text, lineHeight: 21, textAlign: 'center' },
  fineStart: { fontSize: typography.sizes.text, lineHeight: 21 },
  // The terms stay readable on a solid ground; only the strip above it fades the plans away.
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.sm },
  footFade: { position: 'absolute', left: 0, right: 0, top: -spacing.xl, height: spacing.xl },
  member: { borderRadius: radii.xl, borderWidth: 1.5, padding: spacing.md, gap: spacing.sm },
  memberTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  gifted: { alignItems: 'center', gap: spacing.md },
  giftedWords: { flex: 1, gap: 2 },
  links: { justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.md, marginTop: -spacing.lg },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: spacing.xs },
  linkText: { fontSize: typography.sizes.text, textDecorationLine: 'underline' },
});
