import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import type { CanDoToy } from '@kurda/shared';
import { Text } from '../../theme/Text';
import { useAuth } from '../../auth/AuthContext';
import type { FlowStep, StepOutcome } from '../../auth/guide/StepFlow';
import { SkyFlow } from '../../welcome/SkySheet';
import { GoalPicker } from '../../goals/GoalPicker';
import type { GoalOption } from '../../goals/format';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../i18n/translations';
import { currentMaintenance } from '../../maintenance/maintenance';
import { useDirection } from '../../reports/direction';
import { useRoadDraft } from '../../road/useRoadDraft';
import { useTheme } from '../../theme/ThemeProvider';
import { LinkText } from './AuthForm';
import { ToyStamp } from './ToyStamp';
import { spacing, typography } from '../../theme/tokens';

/** A new guest's daily goal, the server's default. */
const STARTING_GOAL: GoalOption = 20;

/**
 * What a guest can do straight away, a toy and a word each: a glance says it, with nothing to read through. Each toy
 * stands in a stamp turned a little as if stuck on by hand, and plays when tapped.
 */
const CAN_DO: ReadonlyArray<{ toy: CanDoToy; tilt: number; key: TranslationKey }> = [
  { toy: 'lessons', tilt: -3, key: 'learn.view.lessons' },
  { toy: 'dictionary', tilt: 2, key: 'nav.dictionary' },
  { toy: 'games', tilt: -2, key: 'learn.view.games' },
];

/**
 * Trying Hevalo as a guest, in two steps: what a guest can do, then the daily goal. Start learning creates the guest
 * session (`continueAsGuest`) and sets the goal, and the app root then shows the signed-in screens. A refusal shows
 * under the picker, except during maintenance, which the screen over the app shows. Someone who has built their road
 * chose their goal there, so the first step starts learning and the road brings the goal with it (RoadDraftApplier).
 * When the server will not start another guest here (too many new sessions from this device or network), the step
 * becomes the two ways in that are left, as on the web: Hevalo says why, Create account goes to signing up
 * (`onRegister`), and the line under it opens the account already made (`onSignIn`). `refused` opens on that answer,
 * for a refusal that came before the flow (the first lesson started from the sign-in choice).
 */
export function GuestStartFlow({
  onExit,
  onSignIn,
  onRegister,
  refused: refusedBefore = false,
}: {
  onExit: () => void;
  onSignIn: () => void;
  onRegister: () => void;
  refused?: boolean;
}): React.JSX.Element {
  const { continueAsGuest, client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const screen = useWindowDimensions();
  const [rowWidth, setRowWidth] = useState(0);
  // Three stamps share the row; until it is measured, the window says how wide it will be.
  const across = rowWidth > 0 ? rowWidth : screen.width - spacing.lg * 2;
  const stampWidth = Math.max(STAMP_MIN, Math.min(STAMP_MAX, Math.floor((across - STAMP_GAP * 2) / CAN_DO.length)));
  const [goalChoice, setGoal] = useState<GoalOption>(STARTING_GOAL);
  const { draft } = useRoadDraft();
  const [refused, setRefused] = useState(refusedBefore);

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
      <View style={[styles.canDo, { flexDirection: dir.row }]} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)} testID="guest-can-do">
        {CAN_DO.map(({ toy, tilt, key }, i) => (
          // They land one after another, as if pressed onto the page.
          <ToyStamp key={key} toy={toy} label={t(key)} width={stampWidth} tilt={dir.rtl ? -tilt : tilt} after={STAMP_LANDS + i * STAMP_STEP} />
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

  // The last step starts learning. Once the server has said no, it offers only an account, new or already made:
  // asking again would only be refused again.
  const last = draft ? hello : goal;
  const haveAccount = <LinkText label={`${t('auth.register.haveAccount')} ${t('auth.login.submit')}`} onPress={onSignIn} />;
  const ending: FlowStep = refused
    ? {
        key: last.key,
        question: t('guide.guest.refused.question'),
        says: t('guide.guest.refused.says'),
        render: () => null,
        action: t('auth.register.submit'),
        footer: haveAccount,
      }
    : { ...last, action: t('guide.guest.start'), commit: start };
  const steps: FlowStep[] = draft ? [ending] : [hello, ending];

  // One question has nothing to count.
  return <SkyFlow steps={steps} onFinish={refused ? onRegister : () => undefined} onExit={onExit} progress={steps.length > 1} testID="guest-flow" />;
}

/** The widest a stamp grows, so on a large screen the three stay a row of stamps rather than posters, and the narrowest. */
const STAMP_MAX = 128;
const STAMP_MIN = 88;
const STAMP_GAP = spacing.md;

/** When the first stamp lands, and how far apart the three land, in milliseconds. */
const STAMP_LANDS = 180;
const STAMP_STEP = 110;

const styles = StyleSheet.create({
  canDo: { justifyContent: 'center', alignItems: 'flex-end', gap: STAMP_GAP },
  hint: { fontSize: typography.sizes.text, marginTop: spacing.md },
});
