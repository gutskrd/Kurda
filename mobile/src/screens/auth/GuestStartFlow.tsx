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
import { ClayButton } from '../../theme/glass';
import { Icon, type IconName } from '../../theme/Icon';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing, typography } from '../../theme/tokens';

/** A new guest's daily goal, the server's default. */
const STARTING_GOAL: GoalOption = 20;

/** What a guest can do straight away, and the promise about later. */
const CAN_DO: ReadonlyArray<{ icon: IconName; key: TranslationKey }> = [
  { icon: 'book', key: 'guide.guest.can.lessons' },
  { icon: 'play', key: 'guide.guest.can.games' },
  { icon: 'translate', key: 'guide.guest.can.dictionary' },
  { icon: 'seal-check', key: 'guide.guest.can.later' },
];

/**
 * Trying Hevalo as a guest, in two steps: what a guest can do, then the daily goal. Start learning creates the guest
 * session (`continueAsGuest`) and sets the goal, and the app root then shows the signed-in screens. A refusal shows
 * under the picker, except during maintenance, which the screen over the app shows. Someone who has built their road
 * chose their goal there, so the first step starts learning and the road brings the goal with it (RoadDraftApplier).
 * When the server will not start another account here (too many from this phone or network), the way on is the
 * account already made: `onSignIn` opens Log in.
 */
export function GuestStartFlow({ onExit, onSignIn }: { onExit: () => void; onSignIn: () => void }): React.JSX.Element {
  const { continueAsGuest, client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [goal, setGoal] = useState<GoalOption>(STARTING_GOAL);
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
    if (!draft && goal !== STARTING_GOAL) void client.put('/me/daily-goal', { goal });
    return { ok: true };
  };

  // Under the step that starts learning once the server has said no: why, and the account already made.
  const otherWay = refused ? (
    <View style={styles.refused} testID="guest-refused">
      <Text style={[styles.rowText, dir.text, { color: colors.textPrimary }]} accessibilityLiveRegion="polite">
        {t('guide.guest.refused')}
      </Text>
      <ClayButton label={t('welcome.haveAccount')} variant="outline" size="large" onPress={onSignIn} />
    </View>
  ) : null;

  const hello: FlowStep = {
    key: 'hello',
    question: t('guide.guest.hello.question'),
    says: t('guide.guest.hello.says'),
    render: () => (
      <View style={styles.list} testID="guest-can-do">
        {CAN_DO.map(({ icon, key }) => (
          <View key={key} style={[styles.row, { flexDirection: dir.row }]}>
            <Icon name={icon} size={22} color={colors.primary} />
            <Text style={[styles.rowText, dir.text, { color: colors.textPrimary }]}>{t(key)}</Text>
          </View>
        ))}
        {draft ? otherWay : null}
      </View>
    ),
  };

  const steps: FlowStep[] = draft
    ? [{ ...hello, action: t('guide.guest.start'), commit: start }]
    : [
        hello,
        {
          key: 'goal',
          question: t('guide.guest.goal.question'),
          says: t('guide.guest.goal.says'),
          action: t('guide.guest.start'),
          render: (tools) => (
            <View>
              <GoalPicker value={goal} onChange={setGoal} disabled={tools.busy} />
              <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{t('guide.guest.goal.hint')}</Text>
              {otherWay}
            </View>
          ),
          commit: start,
        },
      ];

  // One question has nothing to count.
  return <StepFlow steps={steps} onFinish={() => undefined} onExit={onExit} progress={steps.length > 1} testID="guest-flow" />;
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  row: { alignItems: 'center', gap: spacing.md },
  rowText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 23 },
  hint: { fontSize: typography.sizes.text, marginTop: spacing.md },
  refused: { gap: spacing.md, marginTop: spacing.lg },
});
