import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Platform, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Text } from '../theme/Text';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  dateText,
  CHAT_BACKGROUNDS_MAX,
  MEMBERS_BOX_ZER,
  numberFormat,
  OFFLINE_MAX_UNITS,
  PLUS_PAGE_PLANS,
  PLUS_PLANS,
  PLUS_TRIAL_REMIND_DAYS,
  QUIZ_SEATS_FREE,
  QUIZ_SEATS_PLUS,
  ROJ_VIDEO_MAX_SECONDS,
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
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import type { Locale, TranslationKey } from '../i18n/translations';
import { useAuth } from '../auth/AuthContext';
import { useDirection } from '../reports/direction';
import { Pressable } from '../theme/Pressable';
import { HevaloName } from '../theme/HevaloName';
import { Icon, type IconName } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { PlusButton } from '../theme/PlusButton';
import { HeaderButton } from '../navigation/HeaderButton';
import { useHardwareBack } from '../navigation/hardwareBack';
import { display } from '../theme/fonts';
import { SlideSwap } from '../theme/SlideSwap';
import { layout, radii, spacing, typography } from '../theme/tokens';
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
import { useAnimated } from '../theme/useAnimated';
import { PlusGiftArt } from '../gifts/plusGift';
import { FreeWeekTimeline } from './FreeWeekTimeline';
import { Compare, type CompareRow } from './Compare';
import { CloudTop } from './CloudTop';
import { MemberFace, MemberName } from './MemberFace';
import { PlanRows, type PlanRow } from './PlanRows';
import { RoadLead } from './RoadLead';
import { useRoj } from '../roj/store';
import { useZerValue } from '../shop/value';

const MONTHLY = PLUS_PLANS.find((p) => p.id === 'monthly')!;
const FAMILY = PLUS_PLANS.find((p) => p.id === 'family')!;
/** The plans in the page's order: the year, the family's, then a month. */
const SHOWN_PLANS = (['yearly', 'family', 'monthly'] as const).filter((id) => PLUS_PAGE_PLANS.includes(id)).map((id) => PLUS_PLANS.find((p) => p.id === id)!);

/** The reasons the website tells too, and videos, which are only in the app. */
type Perk = PlusPerk | 'video';

/** Videos stand fourth, or first for somebody who came for them; not at all while they are everybody's or nobody's. */
function withVideos(perks: readonly Perk[], from: PlusFrom | null, videos: boolean): readonly Perk[] {
  if (!videos) return perks;
  const at = from === 'video' ? 0 : 3;
  return [...perks.slice(0, at), 'video', ...perks.slice(at)];
}

/** The mark beside each thing members get. */
const PERK_ICON: Readonly<Record<Perk, IconName>> = {
  family: 'people',
  host: 'question',
  games: 'game',
  offline: 'download',
  book: 'story',
  box: 'gift',
  royal: 'crown',
  grounds: 'image',
  earn: 'coin',
  streak: 'ice',
  video: 'video',
};

/** Where a step's title begins, between the buttons in the page's corners. */
const UP = 8;
/** How near the sky's end comes to the page's top before the page stands there instead of it. */
const PAST = 72;

/** A plan's renewal price with its period, by how many months it runs. */
const BILLED: Readonly<Record<PlusPlan['months'], TranslationKey>> = { 1: 'plus.price.month', 6: 'plus.price.halfyear', 12: 'plus.price.year' };

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

/** Where a member's perks are used, so the page can lead a new member there (the routes are the app's). */
export type PlusPlace = 'offline' | 'book' | 'games' | 'host' | 'family' | 'box' | 'royal';

/** A plan's prices as the store gives them for this storefront, and its renewal terms in words. */
export interface PlanPrices {
  /** what each renewal costs, as the store writes it ("€34.99") */
  price: string;
  /** the same with its period ("€34.99 a year"), as the terms and a screen reader say it */
  billed: string;
  /** what that comes to a month ("€2.92 a month") */
  perMonth: string | null;
  /** how much it saves against the monthly plan in the same currency, a whole percent rounded down; null where nothing */
  save: number | null;
  /** how many single months cost at least as much, for a year that costs no more than ten; null where nothing is saved */
  priceOf: number | null;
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
  const singles = save > 0 ? Math.ceil(own.amount! / monthly!.amount!) : 0;
  const intro = own.intro;
  const ends = intro ? periodEnd(intro.lasts, now) : null;
  const date = ends ? isolate(shortDay(ends, locale), locale) : '';
  // the server reminds a free week's member two days before it ends, so the terms can name that day
  const remind = ends ? isolate(shortDay(new Date(ends.getTime() - PLUS_TRIAL_REMIND_DAYS * 86_400_000), locale), locale) : '';
  const freeWeek = intro !== null && intro.price === null && isWeek(intro.lasts);
  return {
    price,
    billed,
    perMonth: month ? t('plus.price.month', { price: month }) : null,
    save: save > 0 ? save : null,
    priceOf: plan.months === 12 && singles >= 3 && singles <= 10 ? singles : null,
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
 * The Hevalo+ page, whose top is a sky with clouds that turn into the page, in two steps. First what it is: the reader's
 * own picture as a member's, standing in the clouds, and everyone's side beside a member's, the reason that opened the
 * page first of all. Then the plans
 * (PlanRows), each with its price and terms at its own button, how a free week goes and everything members get. A free
 * first week is promised only where the store says this account gets one. A member sees one
 * page instead: where their membership stands, how to manage it in their app store or who manages a family's plan, what
 * they were given as a gift, and where each thing is used. Where buying is not open nothing suggests it. Only a known
 * adult sees any of it: a child's profile and anyone under 18 or of unknown age are taken straight back.
 */
export function PlusScreen({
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
  // told only while videos are the members' alone
  const videos = useRoj().videos === 'plus';
  const pitch = plusPitch(user?.road?.for);
  // somebody who asked for a plan to get here finds it open; for everyone else that is the year
  const asked = initial && PLUS_PAGE_PLANS.includes(initial) ? initial : null;
  const [step, setStep] = useState<'why' | 'plans'>(asked ? 'plans' : 'why');
  const [front, setFront] = useState<PlusPlanId>(asked ?? 'yearly');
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
  // Android's Back on the plans leads to the page before them, as the arrow in the corner does
  useHardwareBack(!away && step === 'plans' && !member ? () => setStep('why') : null);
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
  const perk: Record<Perk, string> = {
    family: each ? t('plus.perk.familyEach', { count: count(FAMILY.people), price: each }) : t('plus.perk.family', { count: FAMILY.people }),
    host: t('plus.perk.host', { count: count(QUIZ_SEATS_PLUS) }),
    games: t('plus.perk.games'),
    offline: t('plus.perk.offline', { count: count(OFFLINE_MAX_UNITS) }),
    book: t('plus.perk.book'),
    box: t('plus.perk.boxValue', { zer: count(MEMBERS_BOX_ZER), value: zerValue(MEMBERS_BOX_ZER) }),
    royal: t('plus.perk.royal'),
    grounds: t('plus.perk.grounds', { count: count(CHAT_BACKGROUNDS_MAX) }),
    earn: t('plus.perk.earnLessons'),
    streak: t('plus.perk.busyWeek'),
    video: t('plus.perk.video', { count: count(ROJ_VIDEO_MAX_SECONDS) }),
  };
  // a member is shown the same perks as ways in: each one used somewhere in the app leads there
  const ownsFamily = member && membership?.via === 'store' && membership.subscription?.plan === 'family';
  const use: Partial<Record<Perk, { text: string; place: PlusPlace }>> =
    member && onGo
      ? {
          offline: { text: t('plus.use.offline', { count: count(OFFLINE_MAX_UNITS) }), place: 'offline' },
          games: { text: t('plus.use.games'), place: 'games' },
          host: { text: t('plus.use.host', { count: count(QUIZ_SEATS_PLUS) }), place: 'host' },
          ...(ownsFamily ? { family: { text: t('plus.use.family', { count: count(FAMILY.people) }), place: 'family' as const } } : {}),
          ...(box ? { box: { text: t('plus.use.boxReady'), place: 'box' as const } } : {}),
          book: { text: t('plus.perk.book'), place: 'book' },
          royal: { text: t('plus.use.royal'), place: 'royal' },
        }
      : {};
  if (member && !box) perk.box = t('plus.use.boxNext');
  const shares: Partial<Record<Perk, Pick<CompareRow, 'label' | 'free' | 'plus'>>> = {
    games: { label: t('plus.compare.games'), free: count(1), plus: 'all' },
    offline: { label: t('plus.compare.offline'), free: null, plus: count(OFFLINE_MAX_UNITS) },
    host: { label: t('plus.compare.host'), free: count(QUIZ_SEATS_FREE), plus: count(QUIZ_SEATS_PLUS) },
    book: { label: t('book.title'), free: null, plus: 'yes' },
    box: { label: t('plus.compare.box'), free: null, plus: count(MEMBERS_BOX_ZER) },
    royal: { label: t('plus.compare.badge'), free: null, plus: 'yes' },
    grounds: { label: t('plus.compare.grounds'), free: null, plus: count(CHAT_BACKGROUNDS_MAX) },
    video: { label: t('plus.compare.video'), free: null, plus: 'yes' },
  };
  const perks = withVideos(plusPerkOrder(pitch, from ?? null), from ?? null, videos).map((key) => ({ key, text: perk[key], use: use[key] }));
  const [before, after] = t('plus.title').split('{plus}');
  const reads = { writingDirection: dir.rtl ? ('rtl' as const) : ('ltr' as const) };
  const rows: CompareRow[] = perks.flatMap(({ key, text }) => {
    const row = shares[key];
    return row ? [{ key, icon: PERK_ICON[key], said: text, ...row }] : [];
  });
  rows.unshift({ key: 'lessons', icon: 'book', label: t('plus.compare.lessons'), free: 'yes', plus: 'yes', said: t('plus.mission') });
  rows.push({ key: 'support', icon: 'hand-heart', label: t('plus.compare.support'), free: null, plus: 'yes', said: t('plus.perk.support') });
  const choices: PlanRow[] = SHOWN_PLANS.map((plan) => ({ plan, prices: prices[plan.id], each: plan.people > 1 && each ? t('plus.eachMonth', { price: each }) : null }));
  const freeWeek = PLUS_PAGE_PLANS.some((id) => prices[id]?.freeWeek);
  const plans = offer && !closed && step === 'plans';
  const frontPrices = prices[front];
  const extras = [
    open ? { label: t('plus.restore'), onPress: checkout.restore } : null,
    open && state.codes ? { label: t('plus.redeemCode'), onPress: checkout.redeemCode } : null,
    onHistory ? { label: t('checkout.history.title'), onPress: onHistory } : null,
  ].filter((link): link is { label: string; onPress: () => void } => link !== null);
  const told = closed && !membership?.member && !onHold ? (
    <View style={[styles.told, { backgroundColor: colors.controlTrack }]} testID="plus-closed">
      <Text style={[styles.toldText, reads, { color: colors.textPrimary }]}>{closed.text}</Text>
      {closed.retry ? <ClayButton label={t('common.retry')} variant="outline" onPress={checkout.retry} testID="plus-retry" /> : null}
    </View>
  ) : null;
  // what a restore came to is said right where it was asked for, at the page's foot; a purchase, under the plans
  const restoring = state.status.phase === 'restoring' || state.status.phase === 'restored' || (state.status.phase === 'failed' && state.status.productId === null);
  const legal = (
    <View>
      {restoring ? <CheckoutNote kind="plus" /> : null}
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
  );
  const everything = (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]} testID="plus-perks">
      <Text style={[styles.memberTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t(member ? 'plus.use.title' : pitch === 'together' ? 'plus.pitch.together' : 'plus.pitch.own')}
      </Text>
      {perks.map((perk) => {
        const way = perk.use;
        const mark = (
          <View style={[styles.mark, { backgroundColor: `${colors.gold}24` }]}>
            <Icon name={PERK_ICON[perk.key]} size={20} color={colors.goldText} weight="bold" />
          </View>
        );
        return way && onGo ? (
          <Pressable
            key={perk.key}
            onPress={() => onGo(way.place)}
            accessibilityRole="link"
            accessibilityLabel={way.text}
            style={({ pressed }) => [styles.perk, { flexDirection: dir.row }, pressed && heldDim]}
            testID={`plus-use-${way.place}`}
          >
            {mark}
            <Text style={[styles.perkText, dir.text, { color: colors.textPrimary }]}>{way.text}</Text>
            <Icon name="chevron-right" size={16} color={colors.textSecondary} style={dir.flip ?? undefined} grows />
          </Pressable>
        ) : (
          <View key={perk.key} style={[styles.perk, { flexDirection: dir.row }]}>
            {mark}
            <Text style={[styles.perkText, dir.text, { color: colors.textPrimary }]}>{perk.text}</Text>
          </View>
        );
      })}
      <View style={[styles.perk, { flexDirection: dir.row }]}>
        <View style={[styles.mark, { backgroundColor: `${colors.gold}24` }]}>
          <Icon name="hand-heart" size={20} color={colors.goldText} weight="bold" />
        </View>
        <Text style={[styles.perkText, dir.text, { color: colors.textPrimary }]}>{t('plus.perk.support')}</Text>
      </View>
    </View>
  );
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <SlideSwap id={plans ? 'plans' : 'why'} direction={plans ? 'forward' : 'back'} mirrored={dir.rtl} held>
        {plans ? (
          <Page sky={<Title>{t('plus.choosePlan')}</Title>}>
            <PlanRows plans={choices} open={front} onOpen={setFront} loading={loading} onBuy={(plan) => (busy ? undefined : checkout.buy(plan.storeId, from))} />
            {restoring ? null : <CheckoutNote kind="plus" />}
            {frontPrices?.week ? <FreeWeekTimeline {...frontPrices.week} billed={frontPrices.billed} /> : null}
            {everything}
            <Text style={[styles.centre, reads, { color: colors.textSecondary }]}>{t('plus.mission')}</Text>
            {open ? <Text style={[styles.centre, reads, { color: colors.textSecondary }]}>{`${t('plus.cancelAnytime')} ${t('checkout.payNote')}`}</Text> : null}
            {legal}
          </Page>
        ) : (
          <Page
            sky={
              <>
                <Title>
                  {before}
                  <GoldName />
                  {after}
                </Title>
                <RoadLead member={member} />
              </>
            }
            face={<MemberFace cheer={welcome} />}
            foot={
              offer && !closed ? (
                <>
                  <PlusButton label={t('plus.seePlans')} onJoin={() => setStep('plans')} testID="plus-see-plans" />
                  <Text style={[styles.centre, reads, { color: colors.textSecondary }]}>{t(freeWeek ? 'plus.firstWeekFree' : 'plus.cancelShort')}</Text>
                </>
              ) : null
            }
          >
            <MemberName />
            {welcome ? <PlusWelcome onDone={dismiss} freeWeek={boughtFreeWeek} /> : null}
            {membership && (membership.member || onHold) ? <Membership view={membership} phone={state.platform} onManage={checkout.manage} /> : null}
            {membership?.gifts && membership.gifts.gifts.length > 0 ? <GiftedTime time={membership.gifts} /> : null}
            {told}
            {member ? everything : <Compare rows={rows} />}
            {(offer && !closed) || restoring ? null : <CheckoutNote kind="plus" />}
            {offer && !closed ? null : legal}
          </Page>
        )}
      </SlideSwap>
      {plans ? (
        <View style={[styles.corner, { top: insets.top + spacing.sm }, dir.rtl ? { right: spacing.md } : { left: spacing.md }]}>
          <HeaderButton icon="chevron-left" label={t('common.back')} onPress={() => setStep('why')} testID="plus-back" />
        </View>
      ) : null}
      <View style={[styles.corner, { top: insets.top + spacing.sm }, dir.rtl ? { left: spacing.md } : { right: spacing.md }]}>
        <HeaderButton icon="close" label={t('common.close')} onPress={onClose} testID="plus-close" />
      </View>
    </View>
  );
}

/** A step's title, on the page's sky. */
function Title({ children }: { children: ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={styles.between}>
      <Text style={[styles.title, { writingDirection: dir.rtl ? 'rtl' : 'ltr', color: colors.textPrimary }]} accessibilityRole="header">
        {children}
      </Text>
    </View>
  );
}

/** Hevalo+'s name in a title, in the gold of the sky it stands in. */
function GoldName(): React.JSX.Element {
  const { colors } = useTheme();
  return <HevaloName plus style={{ color: colors.goldText }} />;
}

/**
 * One step of the page: its sky with what is written there and who stands in its clouds, what follows on the page, and
 * what stays in sight at its foot.
 */
function Page({ sky, face, foot, children }: { sky: ReactNode; face?: ReactNode; foot?: ReactNode; children: ReactNode }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const [footer, setFooter] = useState(0);
  const [end, setEnd] = useState(0);
  const [past, setPast] = useState(false);
  const scrolled = useAnimated(0);
  const gone = Math.max(1, end - insets.top - PAST);
  return (
    <View style={styles.screen}>
      <StatusBar style={past && scheme === 'light' ? 'dark' : 'light'} />
      <Animated.ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.body, { paddingBottom: (foot ? footer : insets.bottom) + spacing.lg }]}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrolled } } }], {
          useNativeDriver: true,
          listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => setPast(e.nativeEvent.contentOffset.y > gone),
        })}
      >
        <View onLayout={(e) => setEnd(e.nativeEvent.layout.height)}>
          <CloudTop top={insets.top + UP} face={face}>
            {sky}
          </CloudTop>
        </View>
        {children}
      </Animated.ScrollView>
      {/* Once the sky has gone by, the page's own colour stands at its top, so what goes under the buttons there never stands beside them. */}
      <Animated.View
        pointerEvents="none"
        style={[styles.topFade, { height: insets.top + spacing.xxl, opacity: scrolled.interpolate({ inputRange: [gone - 1, gone + PAST / 2], outputRange: [0, 1], extrapolate: 'clamp' }) }]}
      >
        <LinearGradient colors={[colors.background, colors.background, `${colors.background}00`]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {foot ? (
        <View style={[styles.foot, { paddingBottom: insets.bottom + spacing.sm, backgroundColor: colors.background }]} onLayout={(e) => setFooter(e.nativeEvent.layout.height)}>
          <LinearGradient colors={[`${colors.background}00`, colors.background]} style={styles.footFade} pointerEvents="none" />
          {foot}
        </View>
      ) : null}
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
  corner: { position: 'absolute' },
  topFade: { position: 'absolute', left: 0, right: 0, top: 0 },
  body: { paddingHorizontal: layout.gutter, gap: spacing.ml },
  between: { minHeight: 44, justifyContent: 'center', marginHorizontal: 52 },
  title: { ...display(typography.sizes.title), fontWeight: typography.weights.bold, textAlign: 'center' },
  card: { borderRadius: radii.xl, borderWidth: 1, padding: spacing.md, gap: spacing.md },
  perk: { alignItems: 'center', gap: spacing.ms },
  perkText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 23 },
  mark: { width: 40, height: 40, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  told: { borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  toldText: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center' },
  centre: { fontSize: typography.sizes.text, lineHeight: 21, textAlign: 'center' },
  fineStart: { fontSize: typography.sizes.text, lineHeight: 21 },
  // The button stands on solid ground; only the strip above it fades the page away.
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.sm },
  footFade: { position: 'absolute', left: 0, right: 0, top: -spacing.xl, height: spacing.xl },
  member: { borderRadius: radii.xl, borderWidth: 1.5, padding: spacing.md, gap: spacing.sm },
  memberTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  gifted: { alignItems: 'center', gap: spacing.md },
  giftedWords: { flex: 1, gap: 2 },
  links: { justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.md },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: spacing.xs },
  linkText: { fontSize: typography.sizes.text, textDecorationLine: 'underline' },
});
