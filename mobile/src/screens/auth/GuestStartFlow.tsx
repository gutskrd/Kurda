import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { pathWaxSvg } from '@kurda/shared';
import { Text } from '../../theme/Text';
import { useAuth } from '../../auth/AuthContext';
import { StepFlow, type FlowStep, type StepOutcome } from '../../auth/guide/StepFlow';
import { GoalPicker } from '../../goals/GoalPicker';
import type { GoalOption } from '../../goals/format';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../i18n/translations';
import { DictionaryArt } from '../../dictionary/DictionaryArt';
import { GameArt } from '../../games/GameArt';
import { currentMaintenance } from '../../maintenance/maintenance';
import { useDirection } from '../../reports/direction';
import { useRoadDraft } from '../../road/useRoadDraft';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing, typography } from '../../theme/tokens';

/** A new guest's daily goal, the server's default. */
const STARTING_GOAL: GoalOption = 20;

/**
 * What a guest can do straight away, a picture and a word each: a glance says it, with nothing to read through. Each is
 * drawn with the art they will meet there: the road's wax seal, a game's cover and the dictionary's open book.
 */
const CAN_DO: ReadonlyArray<{ art: CanDo; key: TranslationKey }> = [
  { art: 'lessons', key: 'learn.view.lessons' },
  { art: 'games', key: 'learn.view.games' },
  { art: 'dictionary', key: 'nav.dictionary' },
];

type CanDo = 'lessons' | 'games' | 'dictionary';

/**
 * Trying Hevalo as a guest, in two steps: what a guest can do, then the daily goal. Start learning creates the guest
 * session (`continueAsGuest`) and sets the goal, and the app root then shows the signed-in screens. A refusal shows
 * under the picker, except during maintenance, which the screen over the app shows. Someone who has built their road
 * chose their goal there, so the first step starts learning and the road brings the goal with it (RoadDraftApplier).
 * When the server will not start another account here (too many from this phone or network), the step becomes one
 * question with one button: Hevalo says why, and Sign in opens the account already made (`onSignIn`).
 */
export function GuestStartFlow({ onExit, onSignIn }: { onExit: () => void; onSignIn: () => void }): React.JSX.Element {
  const { continueAsGuest, client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [goalChoice, setGoal] = useState<GoalOption>(STARTING_GOAL);
  const { draft } = useRoadDraft();
  const [refused, setRefused] = useState(false);

  const start = async (): Promise<StepOutcome> => {
    const error = await continueAsGuest();
    if (error?.code === 'SIGNUP_REJECTED') {
      setRefused(true);
      return { ok: false, error: null, says: t('guide.guest.refused.says') };
    }
    // Maintenance is shown by the screen over the app, not under the picker.
    if (error) return { ok: false, error: currentMaintenance() ? null : error.message };
    // The session is already applied, so the goal is sent while the screens change.
    if (!draft && goalChoice !== STARTING_GOAL) void client.put('/me/daily-goal', { goal: goalChoice });
    return { ok: true };
  };

  const hello: FlowStep = {
    key: 'hello',
    question: t('guide.guest.hello.question'),
    says: t('guide.guest.hello.says'),
    render: () => (
      <View style={[styles.canDo, { flexDirection: dir.row }]} testID="guest-can-do">
        {CAN_DO.map(({ art, key }) => (
          <View key={key} style={styles.tile}>
            <View style={styles.art}>
              <CanDoArt art={art} />
            </View>
            <Text style={[styles.tileText, { color: colors.textPrimary }]} numberOfLines={2}>
              {t(key)}
            </Text>
          </View>
        ))}
      </View>
    ),
  };

  const goal: FlowStep = {
    key: 'goal',
    question: t('guide.guest.goal.question'),
    says: t('guide.guest.goal.says'),
    render: (tools) => (
      <View>
        <GoalPicker value={goalChoice} onChange={setGoal} disabled={tools.busy} />
        <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{t('guide.guest.goal.hint')}</Text>
      </View>
    ),
  };

  // The last step starts learning. Once the server has said no, it asks only for the account already made: asking
  // again would only be refused again, and someone just turned away should not have a wall of words to read.
  const last = draft ? hello : goal;
  const ending: FlowStep = refused
    ? { key: last.key, question: t('auth.register.haveAccount'), says: t('guide.guest.refused.says'), render: () => null, action: t('auth.login.submit') }
    : { ...last, action: t('guide.guest.start'), commit: start };
  const steps: FlowStep[] = draft ? [ending] : [hello, ending];

  // One question has nothing to count.
  return <StepFlow steps={steps} onFinish={refused ? onSignIn : () => undefined} onExit={onExit} progress={steps.length > 1} testID="guest-flow" />;
}

/** The square each picture stands in: the three read as one row of equals. */
const ART = 88;

/** The road's red seal with its three apples, laid so the seal (not its drawing's square) fills the picture's square. */
const SEAL = { box: 112, cx: 56, cy: 61, across: 80 } as const;

function CanDoArt({ art }: { art: CanDo }): React.JSX.Element {
  const { scheme } = useTheme();
  const dark = scheme === 'dark';
  const size = (SEAL.box * (ART - spacing.sm)) / SEAL.across;
  const k = size / SEAL.box;
  const seal = useMemo(() => (art === 'lessons' ? pathWaxSvg({ apples: 3, seed: 'guest', size, dark, idPrefix: dark ? 'gsd' : 'gsl' }) : null), [art, size, dark]);
  if (art === 'games') return <GameArt game="rhyme" size={ART - spacing.sm} moving />;
  if (art === 'dictionary') return <DictionaryArt size={ART + spacing.lg} />;
  return (
    <View style={[styles.seal, { left: ART / 2 - SEAL.cx * k, top: ART / 2 - SEAL.cy * k }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <SvgXml xml={seal ?? ''} width={size} height={size} />
    </View>
  );
}

const styles = StyleSheet.create({
  canDo: { justifyContent: 'space-between', gap: spacing.md, marginTop: spacing.sm },
  tile: { flex: 1, alignItems: 'center', gap: spacing.md },
  art: { width: ART, height: ART, alignItems: 'center', justifyContent: 'center' },
  seal: { position: 'absolute' },
  tileText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 22, textAlign: 'center' },
  hint: { fontSize: typography.sizes.text, marginTop: spacing.md },
});
