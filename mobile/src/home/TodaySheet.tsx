import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { questRows, type LeagueView } from '@kurda/shared';
import { useFocusRead } from '../api/focusRead';
import { useAuth } from '../auth/AuthContext';
import { DailyBody, STEP_TITLE, type DailyStep } from '../daily/DailySheet';
import type { Today } from '../daily/today';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { GoalRing } from '../leagues/GoalRing';
import { knownTier, leagueLabel, leagueName } from '../leagues/format';
import type { RootNavigation } from '../navigation/rootStack';
import type { QuestToday } from '../quests/useQuestToday';
import { QuestRows } from '../quests/QuestRows';
import { LeagueEmblem } from '../ranks/art';
import { getLeague } from '../ranks/api';
import { leagueTint } from '../ranks/tint';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { type ScrollView } from '../theme/Scroll';
import { sectionLabel } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { pressedDim } from '../theme/motion';
import { radii, spacing, typography } from '../theme/tokens';
import { TodayScene } from './TodayScene';

/** Where the sheet opens: at the top, or scrolled to today's quests. */
export type TodayPart = 'top' | 'quests';

/** The league's emblem or the goal ring in its row. */
const LEAGUE_ART = 36;

/**
 * Home's day in one sheet, as on the website, opened from the row over the wall or the fire by the title: the painting
 * of the hour, the streak (or for anyone not shown a day count, the week) with today's Zêr, today's quests, the week's
 * league for an adult who takes part, and the choice to keep the day's row on Home. The insights open as a second step
 * in the same sheet, with a ‹ back.
 */
export function TodaySheet({
  visible,
  at,
  onClose,
  today,
  quests,
  weekly,
  onHome,
  onShowOnHome,
  onOpenChest,
}: {
  visible: boolean;
  at: TodayPart;
  onClose: () => void;
  today: Today;
  quests: QuestToday;
  weekly: boolean;
  /** Whether the day's row shows on Home. */
  onHome: boolean;
  onShowOnHome: (show: boolean) => void;
  onOpenChest: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const [step, setStep] = useState<DailyStep>('view');
  useEffect(() => {
    if (visible) setStep('view');
  }, [visible]);
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={step === 'view' ? t('learn.today.title') : t(STEP_TITLE[step])}
      onBack={step === 'view' ? undefined : () => setStep('view')}
      contentStyle={styles.scroller}
      testID="today-sheet"
    >
      {visible ? (
        <TodayBody
          at={at}
          step={step}
          onInsights={() => setStep('insights')}
          onRest={() => setStep('rest')}
          today={today}
          quests={quests}
          weekly={weekly}
          onHome={onHome}
          onShowOnHome={onShowOnHome}
          onOpenChest={onOpenChest}
          onLearn={() => {
            onClose();
            navigation.navigate('NextLesson');
          }}
        />
      ) : null}
    </BottomSheet>
  );
}

/** The open sheet's contents, mounted only while open, so it opens fresh at its part each time. */
function TodayBody({
  at,
  step,
  onInsights,
  onRest,
  today,
  quests,
  weekly,
  onHome,
  onShowOnHome,
  onOpenChest,
  onLearn,
}: {
  at: TodayPart;
  step: DailyStep;
  onInsights: () => void;
  onRest: () => void;
  today: Today;
  quests: QuestToday;
  weekly: boolean;
  onHome: boolean;
  onShowOnHome: (show: boolean) => void;
  onOpenChest: () => void;
  onLearn: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const { user } = useAuth();
  const scroll = useRef<ScrollView>(null);
  const [hour] = useState(() => new Date().getHours());
  // Opened at the quests, the sheet goes there once their place is known, and only the first time.
  const wanted = useRef(at === 'quests');
  // An adult in the leagues sees the week's place; everyone else's week is the streak and the quests alone.
  const league = user?.knownAdult === true && user.leaguesEnabled !== false;
  const rows = quests.day ? questRows(quests.day, []) : [];

  return (
    <DailyBody
      today={today}
      step={step}
      onInsights={onInsights}
      onRest={onRest}
      onLearn={onLearn}
      weekly={weekly}
      scrollRef={scroll}
      top={<TodayScene hour={hour} />}
      after={
        <>
          {quests.day && rows.length > 0 ? (
            <View
              style={[styles.part, { borderTopColor: colors.separator }]}
              onLayout={(e) => {
                if (!wanted.current) return;
                wanted.current = false;
                scroll.current?.scrollTo({ y: e.nativeEvent.layout.y, animated: false });
              }}
              testID="today-sheet-quests"
            >
              <Text style={[styles.label, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
                {t('quests.title')}
              </Text>
              <QuestRows rows={rows} />
              {quests.chests.length > 0 ? <ClayButton label={t('quests.openChest')} tone="primary" icon="gift" onPress={onOpenChest} /> : null}
            </View>
          ) : null}
          {league ? <LeagueLine /> : null}
          <View style={[styles.part, styles.home, { borderTopColor: colors.separator }]}>
            <ClayButton
              label={onHome ? t('home.today.hide') : t('home.today.show')}
              variant="outline"
              size="compact"
              onPress={() => onShowOnHome(!onHome)}
              testID="today-sheet-home"
            />
            <Text style={[styles.quiet, { color: colors.textSecondary }]}>{onHome ? t('home.today.hideNote') : t('home.today.showNote')}</Text>
          </View>
        </>
      }
    />
  );
}

/** The week's league in one row leading to the rankings: the emblem, the league's name and the place, or the week's goal. */
function LeagueLine(): React.JSX.Element | null {
  const { client } = useAuth();
  const { colors, scheme } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const [league, setLeague] = useState<LeagueView | null>(null);
  useFocusRead(
    useCallback(
      (live: () => boolean) => {
        void getLeague(client).then((res) => {
          // An answer without the week's numbers is not shown; a failed read leaves the row out.
          if (live() && res.ok && typeof res.data?.weeklyXp === 'number') setLeague(res.data);
        });
      },
      [client],
    ),
  );
  if (!league) return null;
  const n = (v: number): string => formatNumber(v, locale);
  const personal = league.mode === 'personal' || league.optedOut;
  const tier = personal ? null : knownTier(league.tier);
  const goal = t('leagues.goalProgress', { xp: n(league.weeklyXp), goal: n(league.goalXp) });
  let title: string;
  let detail: string;
  if (!tier) {
    // Out of the leagues it is the week's own goal; someone never placed is told how to join.
    title = personal ? t('leagues.home.personal') : t('leagues.home.join');
    detail = league.safe ? t('leagues.safe') : personal ? goal : t('leagues.home.joinHint');
  } else {
    title = league.joined ? t('leagues.home.place', { tier: leagueName(t, tier), rank: n(league.rank) }) : leagueName(t, tier);
    detail = !league.joined ? t('leagues.home.joinHint') : league.safe ? t('leagues.safe') : goal;
  }
  return (
    <Pressable
      onPress={() => navigation.navigate('Rankings', { span: 'week' })}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      testID="today-sheet-league"
      style={({ pressed }) => [styles.row, { flexDirection: dir.row, backgroundColor: colors.surface, opacity: pressed ? pressedDim : 1 }]}
    >
      <View style={styles.art}>
        {tier ? (
          <LeagueEmblem tier={tier} size={LEAGUE_ART} label={leagueLabel(t, tier)} />
        ) : (
          <GoalRing xp={league.weeklyXp} goal={league.goalXp} size={LEAGUE_ART} tint={leagueTint(null, scheme)} showNumbers={false} />
        )}
      </View>
      <View style={styles.words}>
        <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[styles.detail, dir.text, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
      <Icon name={dir.rtl ? 'chevron-left' : 'chevron-right'} size={18} color={colors.textSecondary} grows />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroller: { paddingHorizontal: 0 },
  // Each of Home's own parts under a hairline, after the daily view's.
  part: { gap: spacing.ms, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  label: sectionLabel,
  home: { alignItems: 'center', gap: spacing.xs },
  quiet: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center' },
  row: { alignItems: 'center', gap: spacing.ms, minHeight: 56, paddingVertical: spacing.ms, paddingHorizontal: spacing.sm + 6, borderRadius: radii.lg },
  art: { width: LEAGUE_ART, height: LEAGUE_ART, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 1 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  detail: { fontSize: typography.sizes.text, lineHeight: 23 },
});
