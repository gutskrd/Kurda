import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { WELCOME_BACK_CARD_FROM, daysMissed, fireLevel, homeRow, questRing, type HomeRow, type HomeStep, type QuestDay } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { learnedToday, useToday, type Today, type TodayView } from '../daily/today';
import { thisWeek } from '../daily/WeekRow';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useQuestToday, type QuestToday } from '../quests/useQuestToday';
import { useDirection } from '../reports/direction';
import { dailyAction, hasDailyZer } from '../rewards/daily';
import { ease, timing, useEnter } from '../theme/animate';
import { Fire } from '../theme/Fire';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { RollingNumber } from '../theme/RollingNumber';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { pressedDim } from '../theme/motion';
import { radii, spacing, typography } from '../theme/tokens';
import { FirstLessonCard } from './FirstLessonCard';
import { WeekRecapCard, useWeekRecap, type WeekRecapState } from './WeekRecap';
import { WelcomeBackCard, useWelcomeBack, type WelcomeBack } from './WelcomeBack';
import { useSeen, type Seen } from './seen';
import { TodaySheet, type TodayPart } from './TodaySheet';

/** The fire's height in the row and by the title: the largest of the plain flames drawn beside numbers (shared `FIRE_SMALL`). */
const ROW_FIRE = 28;
/** The row's presses, a fingertip tall. */
const ROW_HEIGHT = 48;
/** Room under the presses matching the room over them, so the button, lip and all, sits midway between the lines. */
const ROW_UNDER = spacing.sm;

/** How long a finished day's lit row stays before it folds away, unless the wall is scrolled first. */
const DWELL_MS = 1500;
/** The fold's own length, after which the row is gone; instant under Reduce Motion. */
const FOLD_MS = 300;
/** How long the number rolls on and the quest ring sweeps on from what the last visit showed. */
const ROLL_MS = 240;
const SWEEP_MS = 360;
/** The quests' ring, of about the fire's weight: its box and its line. */
const RING = { size: 24, stroke: 3 } as const;
/** The grey of a fire not lit yet today, drawn quieter than the lit one. */
const UNLIT = '#8F969B';
const UNLIT_SHOWS = 0.55;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** How the row stands once today's lesson is done and nothing waits: shown, folding, or folded into the title's fire. */
type Fold = 'open' | 'folding' | 'folded';

/** Home's day as one piece of state, shared by the row over the wall, the fire by the title and the day's sheet. */
export interface HomeDay {
  today: Today;
  quests: QuestToday;
  /** The row's look and step, once the day and the quests are read; null until then. */
  row: HomeRow | null;
  /** Shown this week's learned days rather than a day count. */
  weekly: boolean;
  seen: Seen;
  /** The kept record has been read, so the row may be drawn moving on from it. */
  seenReady: boolean;
  onHome: boolean;
  showOnHome: (show: boolean) => void;
  fold: Fold;
  /** The row has folded away for the rest of the day. */
  folded: boolean;
  sheet: { open: boolean; at: TodayPart };
  openSheet: (at: TodayPart) => void;
  closeSheet: () => void;
  /** Opens the waiting chests, one after another, on the quests screen. */
  openChest: () => void;
  openLesson: () => void;
  /** The wall was scrolled: a finished day's row folds away at once. */
  scrolled: () => void;
  /** Home's greeting after a gap of three days or more, shown over the row (home/WelcomeBack). */
  welcome: WelcomeBack;
  /** Last week's card early in a new one, shown over the row (home/WeekRecap). */
  lastWeek: WeekRecapState;
}

/**
 * Home's day for a signed-in account, as on the website (shared `homeRow`): the streak and its week, today's quests and
 * the one next step, read again whenever Home comes back into view. Null for a guest, who has no streak or quests yet.
 * Once the lesson is done and nothing waits, the lit row stays a moment and folds away (at the wall's first scroll or
 * after `DWELL_MS`) for the rest of the day, never while the sheet covers it.
 */
export function useHomeDay(): HomeDay | null {
  const { client, user, isGuest, refreshUser } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const member = !!user && !isGuest;
  const today = useToday(member);
  const quests = useQuestToday(member);
  const who = member ? user.id : '';
  const { ready: seenReady, seen, write } = useSeen(who);
  const reduce = useReducedMotion();
  const [fold, setFold] = useState<Fold>('open');
  const [sheet, setSheet] = useState<{ open: boolean; at: TodayPart }>({ open: false, at: 'top' });
  // Shown at once and saved; a refusal puts it back.
  const [onHomeChosen, setOnHomeChosen] = useState<boolean | null>(null);
  const onHome = onHomeChosen ?? user?.homeToday !== false;

  // The first focus is the first read; each later one asks again, since a lesson may have changed the day.
  const { reload } = today;
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focused.current) reload();
      focused.current = true;
    }, [reload]),
  );

  const view = today.view;
  const welcome = useWelcomeBack(member ? view : null);
  const adult = user?.knownAdult === true;
  // The server says who sees a day count; an older one leaves it to whether the learner is known to be an adult.
  const weekly = view?.dailyStreak !== undefined ? !view.dailyStreak : !adult;
  const row: HomeRow | null =
    view && quests.status !== 'loading'
      ? homeRow({
          chests: quests.chests.length,
          zer: hasDailyZer(view.daily) && dailyAction(view.daily) === 'claim',
          learnedToday: learnedToday(view),
          streak: view.streak.current,
          questsLeft: quests.day ? Math.max(0, quests.day.quests.length - quests.done) : 0,
          daysLearned: view.streak.daysLearned ?? (view.streak.longest > 0 ? 1 : 0),
          young: !adult,
          hour: new Date().getHours(),
        })
      : null;
  const dayDone = !!row && (row.mood === 'done' || (row.mood === 'learned' && !row.action));
  // Early in a new week, a look back at the last one; a return after a gap is greeted first, and someone new not at all.
  const away = view ? daysMissed(view.lastLearnedOn ?? null, view.today) : null;
  const returning = !!view && away !== null && away >= WELCOME_BACK_CARD_FROM && !learnedToday(view);
  const lastWeek = useWeekRecap(member ? view : null, !onHome || returning || !!welcome.back || !row || row.mood === 'first');
  const date = view?.today ?? null;
  const foldedBefore = dayDone && seenReady && seen.folded === date;
  const folded = dayDone && (foldedBefore || fold === 'folded');

  // A finished day's row folds at the first scroll or after the dwell, and is kept folded for the day. Never under the
  // sheet, where the fold would go unseen: the dwell starts again once it closes.
  const foldNow = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!dayDone || foldedBefore || fold !== 'open' || !onHome || !date || sheet.open || !seenReady) return undefined;
    const start = (): void => {
      clearTimeout(timer);
      foldNow.current = null;
      write({ folded: date });
      setFold('folding');
    };
    const timer = setTimeout(start, DWELL_MS);
    foldNow.current = start;
    return () => {
      clearTimeout(timer);
      foldNow.current = null;
    };
  }, [dayDone, foldedBefore, fold, onHome, date, sheet.open, seenReady, write]);
  useEffect(() => {
    if (fold !== 'folding') return undefined;
    const timer = setTimeout(() => setFold('folded'), reduce ? 0 : FOLD_MS);
    return () => clearTimeout(timer);
  }, [fold, reduce]);

  // The streak and the ring as shown now are where the next visit moves on from.
  const streakNow = view?.streak.current;
  useEffect(() => {
    if (streakNow !== undefined && seenReady) write({ streak: streakNow });
  }, [streakNow, seenReady, write]);
  const sharesKey = quests.day ? JSON.stringify(barShares(quests.day)) : null;
  useEffect(() => {
    if (sharesKey && seenReady) write({ bars: JSON.parse(sharesKey) as Record<string, number> });
  }, [sharesKey, seenReady, write]);

  const showOnHome = useCallback(
    (show: boolean) => {
      setOnHomeChosen(show);
      void client.patch('/me', { homeToday: show }).then((res) => {
        // Saved, the account says it from now on, so a later change in Settings is not held back by this one.
        if (res.ok) void refreshUser().then(() => setOnHomeChosen(null));
        else setOnHomeChosen(!show);
      });
    },
    [client, refreshUser],
  );
  const openSheet = useCallback((at: TodayPart) => setSheet({ open: true, at }), []);
  const closeSheet = useCallback(() => setSheet((was) => ({ ...was, open: false })), []);
  const openChest = useCallback(() => {
    setSheet((was) => ({ ...was, open: false }));
    navigation.navigate('Quests', { chest: true });
  }, [navigation]);
  const openLesson = useCallback(() => navigation.navigate('NextLesson'), [navigation]);
  const scrolled = useCallback(() => foldNow.current?.(), []);

  if (!member) return null;
  return {
    today,
    quests,
    row,
    weekly,
    seen,
    seenReady,
    onHome,
    showOnHome,
    fold,
    folded,
    sheet,
    openSheet,
    closeSheet,
    openChest,
    openLesson,
    scrolled,
    welcome,
    lastWeek,
  };
}

/** Each of today's quests' filled share, 0 to 1, by quest. */
function barShares(day: QuestDay): Record<string, number> {
  return Object.fromEntries(day.quests.map((q) => [q.id, Math.min(1, q.target > 0 ? q.progress / q.target : 0)]));
}

/**
 * The day as one slim row over the wall, in the wall's own surface: the streak's fire and days, today's quests as a
 * ring, and at most one button. Someone new sees only the first lesson's card, and anyone not shown a day count this week's learned
 * days as dots; only an adult ever sees the late tint. A finished day folds away into the fire by the title. Each part
 * opens the day's sheet, and a press is felt as the app's light tick.
 */
export function TodayRow({ day }: { day: HomeDay }): React.JSX.Element | null {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const { today, row, onHome, folded, seenReady } = day;
  const view = today.view;
  // A return after a gap is met first, even with the row kept off Home; it holds the way back in, so the row has no button.
  const back = row && view && row.mood !== 'first' ? day.welcome.back : null;
  const card = back && view ? (
    <WelcomeBackCard back={back} view={view} onPutAway={day.welcome.putAway} onLesson={day.openLesson} onRepair={() => day.openSheet('top')} />
  ) : null;
  const recap = day.lastWeek.recap ? <WeekRecapCard recap={day.lastWeek.recap} onPutAway={day.lastWeek.putAway} /> : null;
  if (!onHome || folded) return card ?? recap;
  if (!row || !view || !seenReady) {
    if (today.failed && !view) {
      return (
        <View style={[styles.row, { flexDirection: dir.row, borderBottomColor: colors.separator }]} testID="today-row">
          <Pressable onPress={today.reload} accessibilityRole="button" style={({ pressed }) => [styles.chip, styles.lead, { flexDirection: dir.row }, pressed && styles.pressed]}>
            <Text style={[styles.words, { color: colors.textSecondary }]}>{t('net.loadFailed')}</Text>
            <Text style={[styles.words, styles.strong, { color: colors.textPrimary }]}>{t('common.retry')}</Text>
          </Pressable>
          <View style={styles.gap} />
          <ClayButton label={t('learn.continue.button')} tone="primary" size="compact" onPress={day.openLesson} />
        </View>
      );
    }
    return <View style={[styles.row, { borderBottomColor: colors.separator }]} testID="today-row-loading" />;
  }
  if (row.mood === 'first') return <FirstLessonCard onStart={day.openLesson} />;
  if (card) {
    return (
      <>
        {card}
        <RowBody day={day} row={{ ...row, action: false }} view={view} />
      </>
    );
  }
  return (
    <>
      {recap}
      <RowBody day={day} row={row} view={view} />
    </>
  );
}

/** The row itself, which folds to nothing once the day is done, closing the gap over the wall. */
function RowBody({ day, row, view }: { day: HomeDay; row: HomeRow; view: TodayView }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const lit = row.mood === 'learned' || row.mood === 'done';
  const [height, setHeight] = useState(0);
  const fold = useRef(new Animated.Value(0)).current;
  const folding = day.fold === 'folding';
  useEffect(() => {
    if (!folding || reduce) return undefined;
    const run = Animated.timing(fold, { toValue: 1, duration: FOLD_MS, easing: ease.out, useNativeDriver: false });
    run.start();
    return () => run.stop();
  }, [folding, reduce, fold]);
  const shut = folding && height > 0 ? { height: fold.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }), opacity: fold.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 0, 0] }) } : null;
  return (
    <Animated.View style={[styles.fold, shut]}>
      <View
        style={[styles.row, { flexDirection: dir.row, borderBottomColor: colors.separator }]}
        onLayout={(e) => (folding ? undefined : setHeight(e.nativeEvent.layout.height))}
        testID={`today-row-${row.mood}`}
      >
        <StreakChip view={view} mood={row.mood} lit={lit} weekly={day.weekly} from={day.seen.streak} onOpen={() => day.openSheet('top')} />
        <QuestsChip quests={day.quests} from={day.seen.bars} onOpen={() => day.openSheet('quests')} />
        <View style={styles.gap} />
        {row.action ? <StepButton step={row.step} onChest={day.openChest} onZer={() => day.openSheet('top')} onLesson={day.openLesson} /> : null}
      </View>
    </Animated.View>
  );
}

/** The fire in the row's state: grey and quieter before today's lesson, amber late in an adult's day, burning once done. */
function RowFire({ days, mood, weekly }: { days: number; mood: HomeRow['mood'] | 'lit'; weekly?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  // One size for anyone shown the week rather than a count, so the fire's growth never stands in for the number.
  const level = fireLevel(weekly ? 1 : Math.max(1, days));
  const unlit = mood === 'todo';
  return (
    <View style={[styles.fire, unlit && { opacity: UNLIT_SHOWS }]}>
      <Fire size={ROW_FIRE} level={level} still accent={unlit ? UNLIT : mood === 'late' ? colors.gold : null} />
    </View>
  );
}

/**
 * The streak: the fire, the number (rolled on from what was last shown) and, with a lesson done today, a check. For
 * anyone not shown a day count, this week's days as dots. A press opens the day's sheet.
 */
function StreakChip({
  view,
  mood,
  lit,
  weekly,
  from,
  onOpen,
}: {
  view: TodayView;
  mood: HomeRow['mood'];
  lit: boolean;
  weekly: boolean;
  from?: number;
  onOpen: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const days = view.streak.current;
  if (weekly) {
    const week = thisWeek(view.days, view.today, view.weekStart, view.holds);
    const learned = week.filter((d) => d.state === 'learned').length;
    return (
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={learned === 1 ? t('home.row.weekDaysOne') : t('home.row.weekDays', { count: formatNumber(learned, locale) })}
        testID="today-row-week"
        style={({ pressed }) => [styles.chip, styles.lead, { flexDirection: dir.row }, pressed && styles.pressed]}
      >
        <View style={[styles.dots, { flexDirection: dir.row }]}>
          {week.map((d) => (
            <View
              key={d.date}
              style={[
                styles.dot,
                { backgroundColor: d.state === 'learned' ? colors.accent : colors.controlTrack },
                d.isToday && { borderWidth: 1.5, borderColor: colors.textSecondary },
              ]}
            />
          ))}
        </View>
      </Pressable>
    );
  }
  const words = days > 0 ? t(days === 1 ? 'streak.day' : 'streak.days', { count: formatNumber(days, locale) }) : t('learn.today.streakStart');
  const ink = mood === 'todo' ? colors.textSecondary : mood === 'late' ? colors.goldText : colors.textPrimary;
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={lit ? `${words}. ${t('home.today.learned')}` : words}
      testID="today-row-streak"
      style={({ pressed }) => [styles.chip, styles.lead, { flexDirection: dir.row }, pressed && styles.pressed]}
    >
      <RowFire days={days} mood={lit ? 'lit' : mood} />
      <StreakNumber days={days} from={from} colour={ink} />
      {lit ? <Icon name="check" size={14} color={colors.accent} /> : null}
    </Pressable>
  );
}

/** The streak's number, rolled once up from the number last shown; a streak that ended simply shows its new number. */
function StreakNumber({ days, from, colour }: { days: number; from?: number; colour: string }): React.JSX.Element {
  const { locale } = useI18n();
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(days);
  const [rollFrom, setRollFrom] = useState<number | null>(from !== undefined && from < days ? from : null);
  // A later read (back from a lesson) rolls on from what was on screen.
  if (shown !== days) {
    setShown(days);
    setRollFrom(shown < days ? shown : null);
  }
  const progress = useRef(new Animated.Value(rollFrom === null ? 1 : 0)).current;
  useEffect(() => {
    if (rollFrom === null) return undefined;
    progress.setValue(0);
    const run = timing(progress, 1, ROLL_MS);
    run.start();
    return () => run.stop();
  }, [rollFrom, days, progress]);
  if (rollFrom === null) {
    return (
      <Text style={[styles.number, { color: colour }]} maxFontSizeMultiplier={1.3}>
        {formatNumber(days, locale)}
      </Text>
    );
  }
  return <RollingNumber from={rollFrom} to={days} progress={progress} travel={!reduce} text={styles.number} colour={colour} maxScale={1.3} />;
}

/**
 * Today's quests as one ring, an arc each filling in gold on from the share last shown, with how many are done beside
 * it and a check in the ring once all are. A press opens them in the sheet.
 */
function QuestsChip({ quests, from, onOpen }: { quests: QuestToday; from?: Record<string, number>; onOpen: () => void }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const day = quests.day;
  const shares = day ? barShares(day) : {};
  const key = JSON.stringify(shares);
  const [sweep, setSweep] = useState(() => ({ key, from: from ?? shares, to: shares }));
  if (sweep.key !== key) setSweep({ key, from: sweep.to, to: shares });
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    progress.setValue(0);
    const run = Animated.timing(progress, { toValue: 1, duration: reduce ? 0 : SWEEP_MS, easing: ease.out, useNativeDriver: false });
    run.start();
    return () => run.stop();
  }, [sweep.key, reduce, progress]);
  if (!day || day.quests.length === 0) return null;
  const total = day.quests.length;
  const all = quests.done >= total;
  const words = t('quests.card.done', { done: formatNumber(quests.done, locale), total: formatNumber(total, locale) });
  const ring = questRing(total, RING.size, RING.stroke);
  const mid = RING.size / 2;
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${t('quests.title')}, ${words}`}
      testID="today-row-quests"
      style={({ pressed }) => [styles.chip, styles.quests, { flexDirection: dir.row }, pressed && styles.pressed]}
    >
      <View style={styles.ring}>
        <Svg width={RING.size} height={RING.size}>
          {day.quests.map((q, i) => {
            const arc = ring.arcs[i]!;
            const now = sweep.to[q.id] ?? 0;
            const before = Math.min(now, sweep.from[q.id] ?? now);
            const dash = `${arc.length} ${ring.around}`;
            const offset = progress.interpolate({ inputRange: [0, 1], outputRange: [arc.length * (1 - before), arc.length * (1 - now)] });
            return (
              // Turned so the arc starts at its place from twelve o'clock; a shortened dash is its filled share.
              <G key={q.id} transform={`rotate(${arc.turn - 90} ${mid} ${mid})`}>
                <Circle cx={mid} cy={mid} r={ring.r} stroke={colors.controlTrack} strokeWidth={ring.stroke} strokeLinecap="round" strokeDasharray={dash} fill="none" />
                {now > 0 ? (
                  <AnimatedCircle
                    cx={mid}
                    cy={mid}
                    r={ring.r}
                    stroke={colors.gold}
                    strokeWidth={ring.stroke}
                    strokeLinecap="round"
                    strokeDasharray={dash}
                    strokeDashoffset={offset}
                    fill="none"
                  />
                ) : null}
              </G>
            );
          })}
        </Svg>
        {all ? (
          <View style={styles.ringCheck} pointerEvents="none">
            <Icon name="check" size={12} color={colors.goldText} weight="bold" />
          </View>
        ) : null}
      </View>
      <Text style={[styles.count, { color: colors.textSecondary }]} maxFontSizeMultiplier={1.3}>
        {formatNumber(quests.done, locale)}/{formatNumber(total, locale)}
      </Text>
    </Pressable>
  );
}

/** The row's one button: a waiting reward first, else the lesson. */
function StepButton({ step, onChest, onZer, onLesson }: { step: HomeStep; onChest: () => void; onZer: () => void; onLesson: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const [label, onPress] =
    step.kind === 'chest' ? [t('quests.openChest'), onChest] : step.kind === 'zer' ? [t('daily.claimNow'), onZer] : [t('learn.continue.button'), onLesson];
  return <ClayButton label={label} tone="primary" size="compact" onPress={onPress} testID="today-row-step" />;
}

/**
 * The fire by the title: lit once today's lesson is done, grey before, with the streak beside it for anyone shown a day
 * count. Shown while the row is hidden from Home or has folded away, fading in as it folds. A press opens the sheet.
 */
export function TodayTitleFire({ day }: { day: HomeDay }): React.JSX.Element | null {
  const view = day.today.view;
  // Taken off Home, the fire stays even before the first lesson, as the switch promises; on Home that first card stands in for it.
  const show = !!view && !!day.row && (!day.onHome || (day.row.mood !== 'first' && (day.folded || day.fold === 'folding')));
  if (!show || !view) return null;
  return <TitleFire view={view} lit={learnedToday(view)} weekly={day.weekly} appear={day.fold === 'folding'} onOpen={() => day.openSheet('top')} />;
}

function TitleFire({ view, lit, weekly, appear, onOpen }: { view: TodayView; lit: boolean; weekly: boolean; appear: boolean; onOpen: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const shows = useEnter(appear);
  const days = view.streak.current;
  const number = formatNumber(days, locale);
  const state = lit ? t('home.today.learned') : t('learn.today.title');
  const label = weekly ? state : `${t(days === 1 ? 'streak.day' : 'streak.days', { count: number })}. ${state}`;
  return (
    <Animated.View style={{ opacity: shows }}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={label}
        testID="today-title-fire"
        style={({ pressed }) => [styles.chip, styles.title, { flexDirection: dir.row }, pressed && styles.pressed]}
      >
        <RowFire days={days} mood={lit ? 'lit' : 'todo'} weekly={weekly} />
        {weekly ? null : (
          <Text style={[styles.number, { color: lit ? colors.textPrimary : colors.textSecondary }]} maxFontSizeMultiplier={1.3}>
            {number}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** The day's sheet, opened from any part of the row or the fire by the title. */
export function TodayDaySheet({ day }: { day: HomeDay }): React.JSX.Element {
  return (
    <TodaySheet
      visible={day.sheet.open}
      at={day.sheet.at}
      onClose={day.closeSheet}
      today={day.today}
      quests={day.quests}
      weekly={day.weekly}
      onHome={day.onHome}
      onShowOnHome={day.showOnHome}
      onOpenChest={day.openChest}
    />
  );
}

const styles = StyleSheet.create({
  fold: { overflow: 'hidden' },
  row: { alignItems: 'center', gap: spacing.sm, minHeight: ROW_HEIGHT + ROW_UNDER, paddingBottom: ROW_UNDER, borderBottomWidth: StyleSheet.hairlineWidth },
  // Each part is one press the row's full height; the first lines its fire up with the gutter's edge.
  chip: { alignItems: 'center', gap: spacing.sm, minHeight: ROW_HEIGHT, minWidth: ROW_HEIGHT, paddingHorizontal: spacing.sm, borderRadius: radii.md },
  lead: { marginStart: -spacing.sm },
  title: { minHeight: 44, gap: 4 },
  pressed: { opacity: pressedDim },
  gap: { flex: 1 },
  // As wide as its drawing, and raised a little, as a young flame stands low in its box.
  fire: { height: ROW_FIRE, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  number: { fontSize: typography.sizes.text, lineHeight: 22, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  words: { fontSize: typography.sizes.text },
  strong: { fontWeight: typography.weights.bold },
  dots: { gap: 5 },
  dot: { width: 8, height: 8, borderRadius: radii.pill },
  quests: { gap: 6 },
  ring: { width: RING.size, height: RING.size },
  ringCheck: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  count: { fontSize: typography.sizes.text, lineHeight: 22, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
});
