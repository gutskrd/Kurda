import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../theme/Text';
import { useAuth } from '../../auth/AuthContext';
import { StepFlow, type FlowStep, type StepOutcome } from '../../auth/guide/StepFlow';
import { GoalPicker } from '../../goals/GoalPicker';
import type { GoalOption } from '../../goals/format';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../i18n/translations';
import { currentMaintenance } from '../../maintenance/maintenance';
import { useDirection } from '../../reports/direction';
import { useRoadDraft } from '../../road/useRoadDraft';
import { Icon, type IconName } from '../../theme/Icon';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing, typography } from '../../theme/tokens';

/** A new guest's daily goal, the server's default. */
const STARTING_GOAL: GoalOption = 20;

/** What a guest can do straight away, a picture and a word each: a glance says it, with nothing to read through. */
const CAN_DO: ReadonlyArray<{ icon: IconName; key: TranslationKey }> = [
  { icon: 'book', key: 'learn.view.lessons' },
  { icon: 'play', key: 'learn.view.games' },
  { icon: 'translate', key: 'nav.dictionary' },
];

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
        {CAN_DO.map(({ icon, key }) => (
          <View key={key} style={styles.tile}>
            <View style={[styles.disc, { backgroundColor: colors.controlTrack }]}>
              <Icon name={icon} size={28} tone="primary" />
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

const DISC = 64;

const styles = StyleSheet.create({
  canDo: { justifyContent: 'space-between', gap: spacing.md, marginTop: spacing.sm },
  tile: { flex: 1, alignItems: 'center', gap: spacing.sm },
  disc: { width: DISC, height: DISC, borderRadius: DISC / 2, alignItems: 'center', justifyContent: 'center' },
  tileText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 22, textAlign: 'center' },
  hint: { fontSize: typography.sizes.text, marginTop: spacing.md },
});
