import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import {
  GOAL_OPTIONS,
  KURDISH_SIGNS,
  LEVEL_SIGN,
  ROAD_DIALECTS,
  ROAD_FOR,
  ROAD_NAME_MAX,
  ROAD_TITLE_MAX,
  ROAD_WHEN,
  SIGN_LEVEL,
  defaultRoadTitle,
  parseRoadPlan,
  type DailyGoalStatus,
  type GoalOption,
  type KurdishSign,
  type RoadDialect,
  type RoadFor,
  type RoadView,
  type RoadWhen,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { GuideField } from '../auth/guide/GuideField';
import type { StepTools } from '../auth/guide/StepFlow';
import { haptic } from '../feedback/haptics';
import { rememberRoadDialect } from '../learn/courseDialect';
import { useI18n } from '../i18n/I18nContext';
import { SIGN_WORDS } from '../kurdish/words';
import { useDirection } from '../reports/direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing, typography } from '../theme/tokens';
import { RoadCard } from './RoadCard';
import { RoadChoices } from './RoadChoices';
import { DIALECT_WORDS, FOR_CHOICES, GOAL_WORDS, WHEN_WORDS } from './words';

/**
 * Changing the road later, from its card on Learn, as the website's sheet does: the name, its title, which Kurdish, who
 * it is for, how they live with Kurdish, the lessons a day and when in the day, with the card redrawn as they go. Saved whole
 * (PUT /me/road), which sets the daily goal too; the day it was first sealed stays.
 */
export function RoadSheet({
  road,
  goal,
  visible,
  onClose,
  onSaved,
}: {
  road: RoadView;
  goal: GoalOption;
  visible: boolean;
  onClose: () => void;
  /** The goal as the server now keeps it, for the bar's ring and the Today card. */
  onSaved: (goal: DailyGoalStatus) => void;
}): React.JSX.Element {
  const { client, keepRoad } = useAuth();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [name, setName] = useState(road.name);
  const [title, setTitle] = useState(road.title ?? '');
  const [dialect, setDialect] = useState<RoadDialect | null>(road.dialect);
  const [whom, setWhom] = useState<RoadFor>(road.for);
  const [sign, setSign] = useState<KurdishSign>(LEVEL_SIGN[road.level]);
  const [daily, setDaily] = useState<GoalOption>(goal);
  const [when, setWhen] = useState<RoadWhen | null>(road.when);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Each opening starts from the road as it is now.
  useEffect(() => {
    if (!visible) return;
    setName(road.name);
    setTitle(road.title ?? '');
    setDialect(road.dialect);
    setWhom(road.for);
    setSign(LEVEL_SIGN[road.level]);
    setDaily(goal);
    setWhen(road.when);
    setProblem(null);
  }, [visible, road, goal]);

  const plan = parseRoadPlan({ name, title: title.trim() || null, dialect, for: whom, level: SIGN_LEVEL[sign], goal: daily, when });

  const save = async (): Promise<void> => {
    if (busy) return;
    if (!plan) {
      haptic('error');
      setProblem(t('road.invalid'));
      return;
    }
    setBusy(true);
    const res = await client.put<{ road: RoadView; goal: DailyGoalStatus }>('/me/road', plan);
    setBusy(false);
    if (!res.ok) {
      haptic('error');
      setProblem(res.error.kind === 'client' && res.error.status === 400 ? t('road.invalid') : t('road.saveFailed'));
      return;
    }
    haptic('correct');
    rememberRoadDialect(res.data.road.dialect);
    keepRoad(res.data.road);
    onSaved(res.data.goal);
    onClose();
  };

  // All the questions on one sheet, so there is no other step to go to and nothing arrives.
  const tools: StepTools = { submit: () => void save(), edited: () => setProblem(null), error: problem, busy, goTo: () => undefined, arriving: null, back: null, colors };
  const shownName = name.trim() || road.name;

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('road.edit')} dismissible={!busy} detents={['large']} toEdge contentStyle={styles.scroller} testID="road-sheet">
      <SheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <RoadCard road={{ name: shownName, title: title.trim() || null, for: whom }} goal={daily} testID="road-sheet-card" />
        <View style={styles.field}>
          <Text style={[styles.label, dir.text, { color: colors.textPrimary }]}>{t('start.name.label')}</Text>
          <GuideField
            tools={tools}
            value={name}
            onChangeText={setName}
            label={t('start.name.label')}
            complete="given-name"
            capitalize="words"
            maxLength={ROAD_NAME_MAX}
            autoFocus={false}
            testID="road-sheet-name"
          />
        </View>
        <View style={styles.field}>
          <Text style={[styles.label, dir.text, { color: colors.textPrimary }]}>{t('start.title.label')}</Text>
          <GuideField
            tools={tools}
            value={title}
            onChangeText={setTitle}
            label={t('start.title.label')}
            capitalize="words"
            maxLength={ROAD_TITLE_MAX}
            placeholder={defaultRoadTitle(shownName, locale)}
            autoFocus={false}
            last
            testID="road-sheet-title"
          />
        </View>
        <RoadChoices
          chips
          legend={t('start.dialect.title')}
          value={dialect}
          options={ROAD_DIALECTS.map((k) => ({ value: k, label: t(DIALECT_WORDS[k].label) }))}
          onChange={setDialect}
          testID="road-sheet-dialect"
        />
        <RoadChoices
          chips
          legend={t('landing.who.title')}
          value={whom}
          options={ROAD_FOR.map((k) => ({ value: k, label: t(FOR_CHOICES[k].label) }))}
          onChange={setWhom}
          testID="road-sheet-for"
        />
        <RoadChoices
          chips
          legend={t('kurdishYou.title')}
          value={sign}
          options={KURDISH_SIGNS.map((k) => ({ value: k, label: t(SIGN_WORDS[k].label) }))}
          onChange={setSign}
          testID="road-sheet-level"
        />
        <RoadChoices
          chips
          legend={t('start.goal.title')}
          value={daily}
          options={GOAL_OPTIONS.map((g) => ({ value: g, label: t(GOAL_WORDS[g].label) }))}
          onChange={setDaily}
          testID="road-sheet-goal"
        />
        <RoadChoices
          chips
          legend={t('start.when.title')}
          value={when}
          options={ROAD_WHEN.map((w) => ({ value: w, label: t(WHEN_WORDS[w]) }))}
          onChange={setWhen}
          testID="road-sheet-when"
        />
        {problem ? (
          <Text style={[styles.problem, dir.text, { color: colors.danger }]} accessibilityLiveRegion="polite" testID="road-sheet-problem">
            {problem}
          </Text>
        ) : null}
        <ClayButton label={t('road.save')} tone="primary" size="large" busy={busy} onPress={() => void save()} testID="road-sheet-save" />
      </SheetScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroller: { flex: 1, paddingHorizontal: 0, gap: 0 },
  content: { paddingHorizontal: layout.gutter, paddingBottom: spacing.lg, gap: spacing.md },
  field: { gap: spacing.xs },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  problem: { fontSize: typography.sizes.text },
});
