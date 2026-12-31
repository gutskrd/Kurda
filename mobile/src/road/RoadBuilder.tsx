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
  isGoalOption,
  parseRoadPlan,
  roadName,
  type DailyGoalStatus,
  type GoalOption,
  type KurdishSign,
  type RoadDialect,
  type RoadFor,
  type RoadView,
  type RoadWhen,
} from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { GuideField } from '../auth/guide/GuideField';
import { StepFlow, type FlowStep, type StepOutcome } from '../auth/guide/StepFlow';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { SignPicture } from '../kurdish/signs';
import { SIGN_WORDS } from '../kurdish/words';
import { rememberRoadDialect } from '../learn/courseDialect';
import { keepRoadDraft } from './draft';
import { RoadCard, SEAL_PRESS_MS } from './RoadCard';
import { RoadChoices } from './RoadChoices';
import { noteRoadSealed } from './sealMoment';
import { useRoadDraft } from './useRoadDraft';
import { DIALECT_WORDS, FOR_CHOICES, GOAL_WORDS, LEVEL_REPLIES, WHEN_WORDS, dialectNote } from './words';
import { FOR_PICTURES, GoalDeck, NameSeal, SkyRows, Thumb } from '../welcome/SkyParts';

/** How long the sealed card is shown before the builder moves on: the press and a breath after it. */
export const SEAL_MS = SEAL_PRESS_MS + 380;

/** The first word of a display name, as a starting point for the name on the road; the learner can change it. */
export function firstName(displayName: string | null | undefined): string {
  const first = (displayName ?? '').trim().split(/\s+/)[0] ?? '';
  return roadName(first) ? first : '';
}

/**
 * Build your own road, as the website's /start: which Kurdish, who it is for, how they live with the language, how many lessons a day, and
 * the name it carries, one question a step with Hevalo answering each choice, the card taking shape as the name is
 * typed. Sealing presses the seal in and holds it there a moment, and then it is theirs.
 *
 * Before there is an account (`draft`) the road is kept on this phone until one exists (RoadDraftApplier); with one
 * (`account`) it is saved to it at once (PUT /me/road, which sets the daily goal in the same breath) and Learn presses
 * the seal again as the learner arrives back on it. What was chosen before (a kept draft, the account's road and goal,
 * the first word of the display name) is filled in, so changing one thing never means choosing everything again.
 * `unseal` opens a sealed road again, for someone who comes back to change it.
 */
export function useRoadSteps({
  mode,
  onHaveAccount,
  look = 'app',
}: {
  mode: 'draft' | 'account';
  /** Before there is an account: "I already have an account", under the first question. */
  onHaveAccount?: () => void;
  /** 'sky': drawn for the welcome's sheet over the evening sky (welcome/SkySheet), with its pictures, cards and seal. */
  look?: 'app' | 'sky';
}): { steps: FlowStep[]; unseal: () => void } {
  const { client, user, keepRoad } = useAuth();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const { draft } = useRoadDraft();
  const road: RoadView | null = mode === 'account' ? (user?.road ?? null) : null;
  const was = road ?? draft;

  const [dialect, setDialect] = useState<RoadDialect | null>(was?.dialect ?? null);
  const [whom, setWhom] = useState<RoadFor | null>(was?.for ?? null);
  /** "Kurdish and you", which says where the road starts. */
  const [sign, setSign] = useState<KurdishSign | null>(was ? LEVEL_SIGN[was.level] : null);
  const level = sign ? SIGN_LEVEL[sign] : null;
  const [goal, setGoal] = useState<GoalOption | null>(draft?.goal ?? null);
  const [when, setWhen] = useState<RoadWhen | null>(was?.when ?? null);
  const [name, setName] = useState(was?.name ?? (mode === 'account' ? firstName(user?.displayName) : ''));
  const [title, setTitle] = useState(was?.title ?? '');
  const [naming, setNaming] = useState(Boolean(was?.title));
  const [sealed, setSealed] = useState(false);

  // A draft read back after the screen opened fills in what is still empty, never undoing a choice already made.
  useEffect(() => {
    if (!draft || mode !== 'draft') return;
    setDialect((d) => d ?? draft.dialect);
    setWhom((w) => w ?? draft.for);
    setSign((s) => s ?? LEVEL_SIGN[draft.level]);
    setGoal((g) => g ?? draft.goal);
    setName((n) => n || draft.name);
    setTitle((v) => v || (draft.title ?? ''));
    if (draft.title) setNaming(true);
  }, [draft, mode]);

  // Someone changing the road they have starts from the goal they already keep.
  useEffect(() => {
    if (mode !== 'account') return;
    let live = true;
    void client.get<DailyGoalStatus>('/me/daily-goal').then((res) => {
      if (live && res.ok && isGoalOption(res.data.goal)) setGoal((g) => g ?? (res.data.goal as GoalOption));
    });
    return () => {
      live = false;
    };
  }, [client, mode]);

  const shownName = name.trim();
  const plan = (): ReturnType<typeof parseRoadPlan> => parseRoadPlan({ name, title: title.trim() || null, dialect, for: whom, level, goal, when });

  const seal = async (): Promise<StepOutcome> => {
    const next = plan();
    if (!next) return { ok: false, error: roadName(name) ? t('start.title.invalid') : t('start.name.invalid') };
    rememberRoadDialect(next.dialect);
    if (mode === 'draft') {
      // A phone that cannot store it still holds it for this run, which is where the account is usually made.
      await keepRoadDraft(next);
    } else {
      const res = await client.put<{ road: RoadView; goal: DailyGoalStatus }>('/me/road', next);
      if (!res.ok) return { ok: false, error: res.error.kind === 'client' && res.error.status === 400 ? t('road.invalid') : t('road.saveFailed') };
      keepRoad(res.data.road);
      noteRoadSealed(res.data.goal ?? null);
    }
    // The seal presses in on the card, and the step stays for that before the flow goes on.
    setSealed(true);
    return { ok: true, hold: SEAL_MS };
  };

  const sky = look === 'sky';
  const steps: FlowStep[] = [
    {
      key: 'dialect',
      question: sky ? t('welcome.ask.dialect') : t('start.dialect.title'),
      // Asked first, so a Soranî learner hears plainly what their road holds before building the rest of it.
      says: dialect ? t(DIALECT_WORDS[dialect].reply) : t('road.build.hello'),
      ready: dialect !== null,
      render: () => {
        const options = ROAD_DIALECTS.map((k) => ({ value: k, label: t(DIALECT_WORDS[k].label), note: dialectNote(k, t) }));
        return sky ? (
          <SkyRows legend={t('start.dialect.title')} value={dialect} options={options} onChange={setDialect} testID="road-dialect" />
        ) : (
          <RoadChoices legend={t('start.dialect.title')} value={dialect} options={options} onChange={setDialect} testID="road-dialect" />
        );
      },
      footer: onHaveAccount ? <StepLink label={t('start.haveAccount')} onPress={onHaveAccount} testID="road-have-account" /> : undefined,
    },
    {
      key: 'for',
      question: sky ? t('welcome.ask.for') : t('landing.who.title'),
      // Hevalo answers the choice in the front page's own words.
      says: whom ? t(FOR_CHOICES[whom].reply) : t('road.build.for'),
      ready: whom !== null,
      render: () =>
        sky ? (
          <SkyRows
            legend={t('landing.who.title')}
            value={whom}
            options={ROAD_FOR.map((k) => ({ value: k, label: t(FOR_CHOICES[k].label), lead: <Thumb picture={FOR_PICTURES[k]} /> }))}
            onChange={setWhom}
            testID="road-for"
          />
        ) : (
          <RoadChoices
            legend={t('landing.who.title')}
            value={whom}
            options={ROAD_FOR.map((k) => ({ value: k, label: t(FOR_CHOICES[k].label) }))}
            onChange={setWhom}
            testID="road-for"
          />
        ),
    },
    {
      key: 'level',
      question: sky ? t('welcome.ask.level') : t('kurdishYou.title'),
      says: level ? t(LEVEL_REPLIES[level]) : t('road.build.level'),
      ready: level !== null,
      // Four answers side by side rather than an amount: whoever understands every word and answers in another language is
      // no less at home than a reader.
      render: () => {
        const options = KURDISH_SIGNS.map((k) => ({ value: k, label: t(SIGN_WORDS[k].label), lead: <SignPicture sign={k} size={44} /> }));
        return sky ? (
          <SkyRows legend={t('kurdishYou.title')} value={sign} options={options} onChange={setSign} height={62} testID="road-level" />
        ) : (
          <RoadChoices legend={t('kurdishYou.title')} value={sign} options={options} onChange={setSign} testID="road-level" />
        );
      },
    },
    {
      key: 'goal',
      question: sky ? t('welcome.ask.goal') : t('start.goal.title'),
      says: t('start.goal.body'),
      ready: goal !== null,
      render: () =>
        sky ? (
          <GoalDeck value={goal} onChange={setGoal} />
        ) : (
          <RoadChoices
            legend={t('start.goal.title')}
            value={goal}
            options={GOAL_OPTIONS.map((g) => ({ value: g, label: t(GOAL_WORDS[g].label), note: t(GOAL_WORDS[g].note) }))}
            onChange={setGoal}
            testID="road-goal"
          />
        ),
    },
    {
      key: 'when',
      question: sky ? t('welcome.ask.when') : t('start.when.title'),
      says: t('start.when.body'),
      ready: when !== null,
      render: () => {
        const options = ROAD_WHEN.map((w) => ({ value: w, label: t(WHEN_WORDS[w]) }));
        return sky ? (
          <SkyRows legend={t('start.when.title')} value={when} options={options} onChange={setWhen} testID="road-when" />
        ) : (
          <RoadChoices legend={t('start.when.title')} value={when} options={options} onChange={setWhen} testID="road-when" />
        );
      },
    },
    {
      key: 'name',
      question: sky ? t('welcome.ask.name') : t('start.name.title'),
      says: sealed ? t('start.sealed') : t('start.name.body'),
      action: sealed ? t('start.sealed') : t('start.seal'),
      ready: !sealed && shownName !== '',
      check: () => (roadName(name) ? (plan() ? null : t('start.title.invalid')) : t('start.name.invalid')),
      commit: seal,
      render: (tools) =>
        sky ? (
          <NameSeal
            tools={tools}
            name={name}
            onName={setName}
            title={title}
            onTitle={setTitle}
            naming={naming}
            onNaming={() => setNaming(true)}
            sealed={sealed}
            maxName={ROAD_NAME_MAX}
            maxTitle={ROAD_TITLE_MAX}
          />
        ) : (
          <View style={styles.naming}>
            {whom && (
              <RoadCard
                // Until it has a name, the card is simply "Your road".
                road={{ name: shownName, title: title.trim() || (shownName ? null : t('road.label')), for: whom }}
                goal={goal}
                sealed={sealed}
                testID="road-preview"
              />
            )}
            <View style={styles.field}>
              <Text style={[styles.label, dir.text, { color: tools.colors.textPrimary }]}>{t('start.name.label')}</Text>
              <GuideField
                tools={sealed ? { ...tools, busy: true } : tools}
                value={name}
                onChangeText={setName}
                label={t('start.name.label')}
                complete="given-name"
                capitalize="words"
                maxLength={ROAD_NAME_MAX}
                last={!naming}
                testID="road-name"
              />
              <Text style={[styles.hint, dir.text, { color: tools.colors.textSecondary }]}>{t('road.private')}</Text>
            </View>
            {naming ? (
              <View style={styles.field}>
                <Text style={[styles.label, dir.text, { color: tools.colors.textPrimary }]}>{t('start.title.label')}</Text>
                <GuideField
                  tools={sealed ? { ...tools, busy: true } : tools}
                  value={title}
                  onChangeText={setTitle}
                  label={t('start.title.label')}
                  capitalize="words"
                  maxLength={ROAD_TITLE_MAX}
                  placeholder={shownName ? defaultRoadTitle(shownName, locale) : undefined}
                  autoFocus={false}
                  last
                  testID="road-title"
                />
              </View>
            ) : (
              !sealed && <StepLink label={t('start.title.change')} onPress={() => setNaming(true)} testID="road-rename" />
            )}
          </View>
        ),
    },
  ];

  return { steps, unseal: () => setSealed(false) };
}

/** A quiet link under a step, in the colours of wherever the step is drawn: white on the evening sky, ink in the app. */
function StepLink({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.link, pressed && heldDim]} testID={testID}>
      <Text style={[styles.linkText, { color: colors.primary }]}>{label}</Text>
    </Pressable>
  );
}

/** The road builder on its own, opened over the app to change the road an account has. */
export function RoadBuilder({ onSealed, onExit }: { onSealed: () => void; onExit: () => void }): React.JSX.Element {
  const { steps } = useRoadSteps({ mode: 'account' });
  // After the seal has pressed, back to Learn; Close leaves from any question.
  return <StepFlow steps={steps} onFinish={onSealed} onExit={onExit} presented testID="road-builder" />;
}

const styles = StyleSheet.create({
  naming: { gap: spacing.md },
  field: { gap: spacing.xs },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  hint: { fontSize: typography.sizes.text },
  link: { marginTop: spacing.sm, minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium, textAlign: 'center' },
});
