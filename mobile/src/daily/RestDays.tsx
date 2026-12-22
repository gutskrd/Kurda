import { useState } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import { Text } from '../theme/Text';
import {
  BREAK_MAX_DAYS,
  addDays,
  breakDayOpen,
  breakLength,
  breakMonths,
  figureDigits,
  localeDir,
  monthWeeks,
  shiftMonth,
  tapBreakDay,
  weekdayName,
  type BreakPick,
  type BreakRefusal,
  type StreakHolds,
} from '@kurda/shared';
import { describeError, type Translate } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { MONTH_KEYS } from '../auth/birthMonth';
import { haptic } from '../feedback/haptics';
import { formatNumber, plainDigits, dateTag } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { Locale, TranslationKey } from '../i18n/translations';
import { namesDates } from '../parental/format';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { ClayButton } from '../theme/glass';
import { pressedDim } from '../theme/motion';
import { radii, spacing, typography, wash } from '../theme/tokens';

/**
 * The weekly rest day and planned breaks, as on the website (shared streak-holds): a row in the day sheet saying what is
 * set, and the step it opens, where a weekday is chosen and a break is picked on a calendar, first day then last. The
 * server decides; each change answers with what the sheet then shows.
 */

/**
 * A calendar day ('YYYY-MM-DD') said in full in the reader's language, or briefly with `short`. Where the phone has no
 * dates for the language (Kurdish, often) the app's own day and month names stand in.
 */
export function dayWords(t: Translate, date: string, locale: Locale, short = false): string {
  const at = new Date(`${date}T00:00:00Z`);
  if (namesDates(locale)) {
    const options: Intl.DateTimeFormatOptions = short ? { day: 'numeric', month: 'short', timeZone: 'UTC' } : { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' };
    return new Intl.DateTimeFormat(dateTag(locale), options).format(at);
  }
  const day = `${figureDigits(locale)(at.getUTCDate())} ${t(MONTH_KEYS[at.getUTCMonth()]!)}`;
  return short ? day : `${weekdayName(at.getUTCDay(), locale)}${localeDir(locale) === 'rtl' ? '،' : ','} ${day}`;
}

/** A calendar month ('YYYY-MM') with its year, as the calendar heads it. */
function monthWords(t: Translate, month: string, locale: Locale): string {
  if (namesDates(locale)) return new Intl.DateTimeFormat(dateTag(locale), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
  return `${t(MONTH_KEYS[Number(month.slice(5)) - 1]!)} ${figureDigits(locale)(month.slice(0, 4))}`;
}

const REFUSED: Record<BreakRefusal, TranslationKey> = {
  order: 'daily.rest.refused.order',
  too_soon: 'daily.rest.refused.too_soon',
  too_far: 'daily.rest.refused.too_far',
  too_long: 'daily.rest.refused.too_long',
  overlap: 'daily.rest.refused.overlap',
  year: 'daily.rest.refused.year',
};

/** The row: a moon, the name, and what is set now (a break first, then the next rest day). */
export function RestRow({ holds, today, onOpen }: { holds: StreakHolds; today: string; onOpen: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const note = holds.break
    ? holds.break.from <= today
      ? t('daily.rest.rowBreak', { date: dayWords(t, holds.break.until, locale, true) })
      : t('daily.rest.rowPlanned', { date: dayWords(t, holds.break.from, locale, true) })
    : holds.nextRest
      ? t('daily.rest.rowNext', { date: dayWords(t, holds.nextRest, locale) })
      : t('daily.rest.rowNone');
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${t('daily.rest.row')}. ${note}`}
      testID="daily-rest-row"
      style={({ pressed }) => [styles.row, { flexDirection: dir.row, backgroundColor: colors.surface, opacity: pressed ? pressedDim : 1 }]}
    >
      <View style={[styles.rowIcon, { backgroundColor: wash(colors.textSecondary) }]}>
        <Icon name="moon" size={18} color={colors.textSecondary} />
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.rowWords, dir.text, { color: colors.textPrimary }]}>{t('daily.rest.row')}</Text>
        <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{note}</Text>
      </View>
      <Icon name={dir.rtl ? 'chevron-left' : 'chevron-right'} size={18} color={colors.textSecondary} />
    </Pressable>
  );
}

/** The step's content under the sheet's own title and back: what a rest day does, the weekly day, then the break. */
export function RestStep({
  holds,
  today,
  weekStart,
  onChange,
}: {
  holds: StreakHolds;
  today: string;
  weekStart: number;
  onChange: (holds: StreakHolds) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={styles.step} testID="daily-rest-step">
      <Text style={[styles.lead, dir.text, { color: colors.textSecondary }]}>{t('daily.rest.lead')}</Text>
      <RestDayPicker holds={holds} today={today} weekStart={weekStart} onChange={onChange} />
      <BreakPlanner holds={holds} today={today} weekStart={weekStart} onChange={onChange} />
    </View>
  );
}

/** A choice of none or one of the seven days, in the reader's week order, with when the next rest day comes. */
function RestDayPicker({
  holds,
  today,
  weekStart,
  onChange,
}: {
  holds: StreakHolds;
  today: string;
  weekStart: number;
  onChange: (holds: StreakHolds) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const { client } = useAuth();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const chosen = holds.rest?.weekday ?? null;

  async function choose(weekday: number | null): Promise<void> {
    if (busy || weekday === chosen) return;
    haptic('select');
    setBusy(true);
    setProblem(null);
    const res = await client.put<{ holds: StreakHolds }>('/me/streak/rest-day', { weekday });
    setBusy(false);
    if (!res.ok) {
      haptic('error');
      setProblem(describeError(res.error, t));
      return;
    }
    haptic('correct');
    onChange(res.data.holds);
  }

  const days = Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);
  // A changed day begins a week after the last, so the next one may be further off than the weekday suggests.
  const waits = holds.rest !== null && holds.rest.from > addDays(today, 1);
  const chip = (on: boolean) => [styles.chip, on ? { backgroundColor: wash(colors.gold), borderColor: colors.gold } : { backgroundColor: colors.controlTrack, borderColor: 'transparent' }];
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} testID="rest-weekly">
      <Text style={[styles.cardTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('daily.rest.weekly')}
      </Text>
      <ReachGroup gap={CHIP_GAP}>
        <View style={[styles.chips, { flexDirection: dir.row }]} accessibilityRole="radiogroup">
          <Pressable
            onPress={() => void choose(null)}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen === null, busy }}
            testID="rest-day-none"
            style={({ pressed }) => [...chip(chosen === null), styles.chipNone, { opacity: pressed ? pressedDim : 1 }]}
          >
            <Text style={[styles.chipWord, { color: chosen === null ? colors.goldText : colors.textPrimary }]} maxFontSizeMultiplier={1.3}>
              {t('daily.rest.none')}
            </Text>
          </Pressable>
          {days.map((day) => (
            <Pressable
              key={day}
              onPress={() => void choose(day)}
              accessibilityRole="radio"
              accessibilityLabel={weekdayName(day, locale)}
              accessibilityState={{ checked: chosen === day, busy }}
              testID={`rest-day-${day}`}
              style={({ pressed }) => [...chip(chosen === day), styles.chipDay, { opacity: pressed ? pressedDim : 1 }]}
            >
              <Text style={[styles.chipWord, { color: chosen === day ? colors.goldText : colors.textPrimary }]} maxFontSizeMultiplier={1.3}>
                {weekdayName(day, locale, 'narrow')}
              </Text>
            </Pressable>
          ))}
        </View>
      </ReachGroup>
      {holds.nextRest ? (
        <Text style={[styles.note, dir.text, { color: colors.textSecondary }]} testID="rest-next">
          {t('daily.rest.next', { date: dayWords(t, holds.nextRest, locale) })}
          {waits ? ` ${t('daily.rest.waits')}` : ''}
        </Text>
      ) : null}
      {problem ? (
        <Text style={[styles.note, dir.text, { color: colors.danger }]} accessibilityLiveRegion="polite">
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

const CHIP_GAP = spacing.xs + 2;
const CELL = 40;

/**
 * The break: one under way or planned, with a way to end or cancel it, or else a month calendar on which a break is
 * picked by its first and last days, with the year's days left and why the server refused one, if it did.
 */
function BreakPlanner({
  holds,
  today,
  weekStart,
  onChange,
}: {
  holds: StreakHolds;
  today: string;
  weekStart: number;
  onChange: (holds: StreakHolds) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const { client } = useAuth();
  const months = breakMonths(today);
  const [month, setMonth] = useState(months.first);
  const [pick, setPick] = useState<BreakPick>({ from: null, until: null });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const n = (v: number) => formatNumber(v, locale);
  const digits = plainDigits(locale);
  const left = holds.breakDaysLeft;
  const pause = holds.break;

  async function send(call: () => ReturnType<typeof client.post<{ holds: StreakHolds }>>): Promise<void> {
    setBusy(true);
    setProblem(null);
    const res = await call();
    setBusy(false);
    if (!res.ok) {
      const reason = (res.error.details as { reason?: string } | undefined)?.reason;
      setProblem(reason && reason in REFUSED ? t(REFUSED[reason as BreakRefusal]) : describeError(res.error, t));
      haptic('error');
      return;
    }
    haptic('correct');
    setPick({ from: null, until: null });
    onChange(res.data.holds);
  }

  const title = (
    <Text style={[styles.cardTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
      {t('daily.rest.break')}
    </Text>
  );
  const refused = problem ? (
    <Text style={[styles.note, dir.text, { color: colors.danger }]} accessibilityLiveRegion="polite" testID="rest-problem">
      {problem}
    </Text>
  ) : null;

  // A break that goes on past today, or is still to come, is shown with a way out; one ending today leaves room to plan.
  if (pause && pause.until > today) {
    const under = pause.from <= today;
    return (
      <View style={[styles.card, { backgroundColor: colors.surface }]} testID="rest-break">
        {title}
        <Text style={[styles.now, dir.text, { color: colors.textPrimary }]}>
          {under
            ? t('daily.rest.on', { date: dayWords(t, pause.until, locale) })
            : t('daily.rest.planned', { from: dayWords(t, pause.from, locale), until: dayWords(t, pause.until, locale) })}
        </Text>
        <ClayButton
          label={under ? t('daily.rest.end') : t('daily.rest.cancel')}
          variant="outline"
          busy={busy}
          onPress={() => void send(() => client.delete<{ holds: StreakHolds }>('/me/streak/break'))}
          testID="rest-break-end"
        />
        {refused}
      </View>
    );
  }

  const prompt =
    pick.from === null
      ? t('daily.rest.pickFirst')
      : pick.until === null
        ? t('daily.rest.pickLast')
        : breakLength(pick.from, pick.until) === 1
          ? t('daily.rest.pickedOne', { from: dayWords(t, pick.from, locale, true) })
          : t('daily.rest.picked', { count: n(breakLength(pick.from, pick.until)), from: dayWords(t, pick.from, locale, true), until: dayWords(t, pick.until, locale, true) });
  const inPick = (date: string): 'start' | 'end' | 'inside' | null => {
    if (pick.from === null) return null;
    const until = pick.until ?? pick.from;
    if (date === pick.from) return 'start';
    if (date === until) return 'end';
    return date > pick.from && date < until ? 'inside' : null;
  };
  const banded = pick.until !== null && pick.until !== pick.from;
  // The band behind a picked break reaches halfway into its ends, on the side the days run towards.
  const half: DimensionValue = '50%';
  const bandAt = (place: 'start' | 'end' | 'inside') =>
    place === 'inside' ? { left: 0, right: 0 } : (place === 'start') !== dir.rtl ? { left: half, right: 0 } : { left: 0, right: half };
  const tap = (date: string) => {
    haptic('select');
    setProblem(null);
    setPick(tapBreakDay(pick, date, today, left));
  };
  const go = (by: number, label: string, disabled: boolean, back: boolean) => (
    <Pressable
      onPress={() => setMonth(shiftMonth(month, by))}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.monthGo, { opacity: disabled ? 0.35 : pressed ? pressedDim : 1 }]}
    >
      <Icon name={back !== dir.rtl ? 'chevron-left' : 'chevron-right'} size={20} color={colors.textPrimary} />
    </Pressable>
  );
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} testID="rest-break">
      {title}
      {pause ? <Text style={[styles.now, dir.text, { color: colors.textPrimary }]}>{t('daily.rest.endsToday')}</Text> : null}
      <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t('daily.rest.breakLead', { max: n(BREAK_MAX_DAYS) })}</Text>
      {left === 0 ? (
        <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t('daily.rest.noneLeft')}</Text>
      ) : (
        <>
          <View style={[styles.month, { flexDirection: dir.row }]}>
            {go(-1, t('daily.rest.prevMonth'), month <= months.first, true)}
            <Text style={[styles.monthName, { color: colors.textPrimary }]} accessibilityRole="header" accessibilityLiveRegion="polite" testID="rest-month">
              {monthWords(t, month, locale)}
            </Text>
            {go(1, t('daily.rest.nextMonth'), month >= months.last, false)}
          </View>
          <View style={[styles.week, { flexDirection: dir.row }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            {Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7).map((day) => (
              <Text key={day} style={[styles.weekName, { color: colors.textSecondary }]} maxFontSizeMultiplier={1.3}>
                {weekdayName(day, locale, 'narrow')}
              </Text>
            ))}
          </View>
          <View testID="rest-calendar">
            {monthWeeks(month, weekStart).map((week, w) => (
              <View key={w} style={[styles.week, { flexDirection: dir.row }]}>
                {week.map((date, d) => {
                  if (date === null) return <View key={d} style={styles.cell} />;
                  const place = inPick(date);
                  const open = !busy && breakDayOpen(pick, date, today, left);
                  const end = place === 'start' || place === 'end';
                  return (
                    <View key={date} style={styles.cell}>
                      {banded && place ? <View style={[styles.band, bandAt(place), { backgroundColor: wash(colors.gold) }]} /> : null}
                      <Pressable
                        onPress={() => tap(date)}
                        disabled={!open}
                        accessibilityRole="button"
                        accessibilityLabel={dayWords(t, date, locale)}
                        accessibilityState={{ disabled: !open, selected: place !== null }}
                        testID={`rest-cal-${date}`}
                        style={({ pressed }) => [styles.day, end && { backgroundColor: colors.gold }, { opacity: pressed && open ? pressedDim : 1 }]}
                      >
                        <Text
                          style={[
                            styles.dayWord,
                            { color: end ? colors.textOnGold : place === 'inside' ? colors.goldText : open ? colors.textPrimary : colors.lockedMark },
                            (end || date === today) && styles.dayStrong,
                          ]}
                          maxFontSizeMultiplier={1.3}
                        >
                          {digits(Number(date.slice(8)))}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
          <Text style={[styles.pick, dir.text, { color: colors.textPrimary }]} accessibilityLiveRegion="polite" testID="rest-pick">
            {prompt}
          </Text>
          <ClayButton
            label={t('daily.rest.plan')}
            tone="primary"
            disabled={pick.from === null}
            whyDisabled={t('daily.rest.pickFirst')}
            busy={busy}
            onPress={() => {
              if (pick.from === null) return;
              const from = pick.from;
              const until = pick.until ?? pick.from;
              void send(() => client.post<{ holds: StreakHolds }>('/me/streak/break', { from, until }));
            }}
            testID="rest-plan"
          />
          {refused}
          <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{left === 1 ? t('daily.rest.leftOne') : t('daily.rest.left', { count: n(left) })}</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: spacing.ms, minHeight: 56, paddingVertical: spacing.ms, paddingHorizontal: spacing.sm + 6, borderRadius: radii.lg },
  rowIcon: { width: 36, height: 36, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 1 },
  rowWords: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  step: { gap: spacing.md },
  lead: { fontSize: typography.sizes.text, lineHeight: 23 },
  card: { gap: spacing.ms, padding: spacing.md, borderRadius: radii.lg },
  cardTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  note: { fontSize: typography.sizes.text, lineHeight: 23 },
  now: { fontSize: typography.sizes.text, lineHeight: 23, fontWeight: typography.weights.semibold },
  chips: { gap: CHIP_GAP },
  chip: { minHeight: 40, borderRadius: radii.pill, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  chipNone: { paddingHorizontal: spacing.ms },
  chipDay: { flex: 1 },
  chipWord: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  month: { alignItems: 'center', justifyContent: 'space-between' },
  monthGo: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
  monthName: { flex: 1, textAlign: 'center', fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  week: { justifyContent: 'space-between' },
  weekName: { flex: 1, textAlign: 'center', fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  cell: { flex: 1, height: CELL + 4, justifyContent: 'center' },
  band: { position: 'absolute', top: 2, bottom: 2 },
  day: { height: CELL, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  dayWord: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'] },
  dayStrong: { fontWeight: typography.weights.bold },
  pick: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
