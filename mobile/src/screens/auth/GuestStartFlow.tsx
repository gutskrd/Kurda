import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import type { HueName } from '@kurda/shared';
import { Text } from '../../theme/Text';
import { useAuth } from '../../auth/AuthContext';
import { StepFlow, type FlowStep, type StepOutcome } from '../../auth/guide/StepFlow';
import { GoalPicker } from '../../goals/GoalPicker';
import type { GoalOption } from '../../goals/format';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../i18n/translations';
import { IconStamp } from '../../games/IconStamp';
import { currentMaintenance } from '../../maintenance/maintenance';
import { useDirection } from '../../reports/direction';
import { useRoadDraft } from '../../road/useRoadDraft';
import type { IconName } from '../../theme/icon-paths';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing, typography } from '../../theme/tokens';

/** A new guest's daily goal, the server's default. */
const STARTING_GOAL: GoalOption = 20;

/**
 * What a guest can do straight away, a stamp and a word each: a glance says it, with nothing to read through. They are
 * old stamps from a collection, each turned a little as if stuck on by hand and cancelled on its own corner.
 */
const CAN_DO: ReadonlyArray<{ icon: IconName; hue: HueName; tilt: number; postmark: 'left' | 'right'; key: TranslationKey }> = [
  { icon: 'book', hue: 'green', tilt: -3, postmark: 'right', key: 'learn.view.lessons' },
  { icon: 'play', hue: 'orange', tilt: 2, postmark: 'left', key: 'learn.view.games' },
  { icon: 'translate', hue: 'violet', tilt: -2, postmark: 'right', key: 'nav.dictionary' },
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
  const screen = useWindowDimensions();
  const [rowWidth, setRowWidth] = useState(0);
  // Three stamps share the row; until it is measured, the window says how wide it will be.
  const across = rowWidth > 0 ? rowWidth : screen.width - spacing.lg * 2;
  const stampWidth = Math.max(STAMP_MIN, Math.min(STAMP_MAX, Math.floor((across - STAMP_GAP * 2) / CAN_DO.length)));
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
      <View style={[styles.canDo, { flexDirection: dir.row }]} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)} testID="guest-can-do">
        {CAN_DO.map(({ icon, hue, tilt, postmark, key }, i) => (
          // They land one after another, as if pressed onto the page.
          <IconStamp
            key={key}
            icon={icon}
            hue={hue}
            label={t(key)}
            width={stampWidth}
            tilt={dir.rtl ? -tilt : tilt}
            postmark={postmark}
            after={STAMP_LANDS + i * STAMP_STEP}
          />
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

/** The widest a stamp grows, so on a large screen the three stay a row of stamps rather than posters, and the narrowest. */
const STAMP_MAX = 128;
const STAMP_MIN = 88;
const STAMP_GAP = spacing.md;

/** When the first stamp lands, and how far apart the three land, in milliseconds. */
const STAMP_LANDS = 180;
const STAMP_STEP = 110;

const styles = StyleSheet.create({
  canDo: { justifyContent: 'center', gap: STAMP_GAP, marginTop: spacing.lg },
  hint: { fontSize: typography.sizes.text, marginTop: spacing.md },
});
