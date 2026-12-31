import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import type { CharacterReaction } from '@kurda/shared';
import { Animated, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { ScrollView } from '../../theme/Scroll';
import { Text } from '../../theme/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../../feedback/haptics';
import { useI18n } from '../../i18n/I18nContext';
import { useHardwareBack } from '../../navigation/hardwareBack';
import { SwipeBack } from '../../navigation/SwipeBack';
import { useDirection } from '../../reports/direction';
import { timing, useShake } from '../../theme/animate';
import { duration } from '../../theme/motion';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { display } from '../../theme/fonts';
import { ClayButton, GradientBackground } from '../../theme/glass';
import { heldDim } from '../../theme/MotionParts';
import { Pressable } from '../../theme/Pressable';
import { SlideSwap, type SlideDirection } from '../../theme/SlideSwap';
import { useTheme } from '../../theme/ThemeProvider';
import type { Palette } from '../../theme/palette';
import { spacing, typography } from '../../theme/tokens';
import { GAZE_AT_FIELD, HevaloGuide } from './HevaloGuide';
import { PageDots } from './PageDots';
import { useGuideReaction } from './reaction';
import { KEYBOARD_ROOM } from '../../theme/keyboard';
import { useAnimated } from '../../theme/useAnimated';
import { useNewest } from '../../theme/useNewest';

/**
 * How a step's turn with the server ended: on to the next (after `hold` milliseconds on this step, for a moment such as a
 * seal pressing in), or refused, with the line for under the field (null when the screen said it its own way), the step
 * the refusal is really about when it is an earlier one, and what Hevalo says in place of his usual line.
 */
export type StepOutcome = { ok: true; hold?: number } | { ok: false; error: string | null; at?: string; says?: string };

/** What a step's field is given, to take part in the flow. */
export interface StepTools {
  /** Go on, as the main button does: for the keyboard's return key. */
  submit: () => void;
  /** The answer changed: the line that refused the last one goes. */
  edited: () => void;
  /** Why this step was refused, for the field to show it. */
  error: string | null;
  /** The server has the answer and the flow is waiting on it. */
  busy: boolean;
  /** Straight to another step by its key, as a choice inside a step does ("Continue with email", "Change the road"). */
  goTo: (key: string) => void;
  /** Which way this step turned in, or null for the step the flow opened on: for art that arrives after the words. */
  arriving: SlideDirection | null;
  /** Back a step, as the foot's Back does, for a step that draws its own page; null where there is no way back. */
  back: (() => void) | null;
  /** The colours where the flow is drawn, such as the evening sky's: a step built by a screen outside it reads these. */
  colors: Palette;
}

/** One question of a guided flow. */
export interface FlowStep {
  /** Names the step, for the slides and for a refusal that points back at it. */
  key: string;
  /** The question, as the large heading. */
  question: string;
  /** A quieter line under the question. */
  subtitle?: string;
  /** What Hevalo says on arriving at it. */
  says: string;
  /** Drawn over the question, such as the bell before "Reminders". */
  art?: ReactNode;
  /**
   * The step draws the whole page itself, its ways on included (the welcome): no dots, corner, guide, heading or foot,
   * and it is not one of the questions the dots count.
   */
  alone?: boolean;
  /** A picture behind the whole page, safe areas included, in place of the plain background; it fades in as the step arrives. */
  backdrop?: ReactNode;
  /** The one field or control under the question. */
  render: (tools: StepTools) => ReactNode;
  /**
   * Why the answer cannot go on, or null: said under the field with a shake, before the server is asked. `says` is a
   * question about it instead: Hevalo asks it, and nothing is marked as wrong.
   */
  check?: () => string | { says: string } | null;
  /** The server's turn, after the check; the flow waits on it. */
  commit?: () => Promise<StepOutcome>;
  /** The button's word, where it is not Continue (Create account, Start learning). */
  action?: string;
  /** False holds the button until the step is answered: a choice not yet made. */
  ready?: boolean;
  /** No main button: the step's own choices are the ways on (the sign-in choice). */
  choices?: boolean;
  /** Skip at the top, going straight to this step. */
  skipTo?: string;
  /** Under the field: a Forgot link, the terms line; given the step's tools where it acts on the field (a new code sent). */
  footer?: ReactNode | ((tools: StepTools) => ReactNode);
}

/**
 * Everything a flow's own frame needs to draw a step in place of the usual page (the welcome's sheet over the sky): the
 * step and its tools, Hevalo's line and reaction, the refusal, where the step stands among the questions, and the ways
 * back, across and on. The flow still decides which step shows and what each press does.
 */
export interface FlowFrame {
  step: FlowStep;
  index: number;
  tools: StepTools;
  says: string;
  reaction: CharacterReaction | null;
  error: string | null;
  busy: boolean;
  /** Nothing can be pressed: the server is answering, or a step that went through is holding a moment. */
  stuck: boolean;
  /** The step went through and stays a moment before the next. */
  holding: boolean;
  /** Which question this is of how many, where the flow counts them; null where it does not. `from` is where a flow
   * carried on from another screen starts, one step back. */
  progress: { at: number; count: number; from?: number } | null;
  /** Skip or Close, across from the progress. */
  corner: { label: string; onPress: () => void; testID: string } | null;
  back: (() => void) | null;
  submit: () => void;
  direction: SlideDirection;
  /** The step was turned to, rather than opened on. */
  turned: boolean;
  /** The refused answer's shake, as a sideways offset. */
  shake: Animated.Value;
  notice?: ReactNode;
}

/** Where a flow sits in a longer one that began on another screen, so its dots carry on from there. */
export interface Journey {
  /** Steps taken before this flow's first. */
  before: number;
  /** Steps in the whole journey. */
  count: number;
  /** The dots arrive one step back and move on, as if the flow had simply turned. */
  carriedOn?: boolean;
}

/**
 * Hands its child the colours where it is drawn, for a footer or notice a screen builds outside the flow: a screen's own
 * colours are the app's, which sink into the evening sky's dark sheet.
 */
export function FlowColors({ children }: { children: (colors: Palette) => ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  return <>{children(colors)}</>;
}

/**
 * One question per screen, with Hevalo as the guide, laid out like the first-launch intro: dots for where you are at the
 * top with Skip (or Close, for a flow opened over the app) across from them, Hevalo saying the step's line, the question
 * over one field, and Back and the main button along the foot, above the keyboard. Steps slide the way the reader reads.
 * A refused answer shakes, shows one line under the field and gets Hevalo's tilt (plus an error buzz when the server
 * refused it); a passing one gets a tick, his cheer, and the next question. Under Reduce Motion everything is simply
 * its end state.
 *
 * The flow owns which step shows and the refusals; the screen owns the answers and the steps (`FlowStep`). A `notice`
 * from the screen shows over the current step's field. `goTo` moves to a step by key whenever its `seq` changes.
 */
export function StepFlow({
  steps,
  onFinish,
  onExit,
  presented = false,
  notice,
  progress = true,
  initialStep,
  goTo: wanted,
  onStep,
  journey,
  frame,
  testID = 'step-flow',
}: {
  steps: readonly FlowStep[];
  /** The last step went through. */
  onFinish: () => void;
  /** Back from the first step, or Close on a presented flow; without it the first step has no way back. */
  onExit?: () => void;
  /** Opened over the app rather than pushed: Close at the top leaves from any step. */
  presented?: boolean;
  notice?: ReactNode;
  /** False leaves the dots out: a flow of one question (the emailed code) has nothing to count. */
  progress?: boolean;
  /** The step to open on, by key, where it is not the first. */
  initialStep?: string;
  /** A step to move to from outside the flow, such as a link that asks for sign-up. */
  goTo?: { key: string; seq: number } | null;
  /** A step came into view. */
  onStep?: (key: string) => void;
  journey?: Journey;
  /** Draws each step in a frame of the screen's own in place of the usual page. */
  frame?: (now: FlowFrame) => ReactNode;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(() => Math.max(0, initialStep ? steps.findIndex((s) => s.key === initialStep) : 0));
  const [direction, setDirection] = useState<SlideDirection>('forward');
  const [turned, setTurned] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A step that went through and stays a moment (`hold`): nothing can be pressed, and nothing spins.
  const [holding, setHolding] = useState(false);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(hold.current ?? undefined), []);
  // What Hevalo says in place of the step's line, after a refusal.
  const [said, setSaid] = useState<string | null>(null);
  const { reaction, react } = useGuideReaction();
  const shake = useShake();

  const step = steps[Math.min(index, steps.length - 1)]!;
  const stuck = busy || holding;
  // A screen that swaps in another step (Change the address) starts it without the last one's refusal; the flow's own
  // turns note where they land, so a refusal it carries back to an earlier step stays.
  const [shownKey, setShownKey] = useState(step.key);
  if (step.key !== shownKey) {
    setShownKey(step.key);
    setError(null);
    setSaid(null);
  }

  const turnTo = (next: number, way: SlideDirection): void => {
    setIndex(next);
    setShownKey(steps[Math.min(next, steps.length - 1)]!.key);
    setDirection(way);
    setTurned(true);
    setError(null);
    setSaid(null);
  };
  const jump = (key: string): void => {
    const at = steps.findIndex((s) => s.key === key);
    if (at < 0 || at === index || stuck) return;
    turnTo(at, at < index ? 'back' : 'forward');
  };

  // A step asked for from outside, each time it is asked: only a new request moves the flow, though the steps change on every answer.
  const seq = wanted?.seq;
  const asked = useEffectEvent(() => {
    if (wanted) jump(wanted.key);
  });
  useEffect(() => {
    asked();
  }, [seq]);

  const onStepRef = useRef(onStep);
  useNewest(onStepRef, onStep);
  useEffect(() => {
    onStepRef.current?.(step.key);
  }, [step.key]);

  const refuse = (why: string | null, line?: string): void => {
    setError(why);
    setSaid(line ?? t('guide.refused.says'));
    if (why) shake.run();
    react('hmm');
  };

  const advance = (): void => {
    if (index >= steps.length - 1) onFinish();
    else turnTo(index + 1, 'forward');
  };

  const submit = async (): Promise<void> => {
    if (stuck || step.ready === false) return;
    const why = step.check?.() ?? null;
    if (why) {
      if (typeof why === 'string') refuse(why);
      else refuse(null, why.says);
      return;
    }
    let stay = 0;
    if (step.commit) {
      setBusy(true);
      const out = await step.commit();
      setBusy(false);
      if (!out.ok) {
        // The server refused something that was asked for: felt as well as seen. An answer the screen turns back itself
        // is not, since that field is still being typed in.
        haptic('error');
        // A refusal about an earlier answer: back to that step, with the line under its field.
        const at = out.at !== undefined && out.at !== step.key ? steps.findIndex((s) => s.key === out.at) : -1;
        if (at >= 0) {
          turnTo(at, at < index ? 'back' : 'forward');
          setError(out.error);
          setSaid(out.says ?? t('guide.refused.says'));
          react('hmm');
          return;
        }
        refuse(out.error, out.says);
        return;
      }
      stay = out.hold ?? 0;
    }
    // Each answer is a light tick; the last, which does what the whole flow was for (signed in, account made, code
    // taken), is felt as an outcome.
    haptic(index >= steps.length - 1 ? 'correct' : 'select');
    react('cheer');
    if (stay <= 0) {
      advance();
      return;
    }
    setHolding(true);
    hold.current = setTimeout(() => {
      setHolding(false);
      advance();
    }, stay);
  };

  const canBack = index > 0 || (onExit !== undefined && !presented);
  const back = (): void => {
    if (stuck) return;
    if (index > 0) turnTo(index - 1, 'back');
    else onExit?.();
  };
  // Android's back goes back a question as Back does; from the first it leaves as any screen does.
  useHardwareBack(index > 0 ? back : null);
  // So does the iOS swipe, except on a flow opened over the app, which is pulled away whole.
  const swipe = index > 0 && !presented ? <SwipeBack onBack={back} /> : null;

  const tools: StepTools = {
    submit: () => void submit(),
    // What was said about the refused answer goes with it.
    edited: () => {
      if (error) setSaid(null);
      setError(null);
    },
    error,
    busy,
    goTo: jump,
    arriving: turned ? direction : null,
    back: canBack ? back : null,
    colors,
  };

  // A step standing alone is not one of the questions, so the dots count the others.
  const counted = steps.filter((s) => !s.alone);
  const dots = progress && !step.alone && (journey !== undefined || counted.length > 1);
  const count = journey?.count ?? counted.length;
  const at = (journey?.before ?? 0) + Math.max(0, counted.indexOf(step));
  // Across from the dots: Skip on a step that may be skipped, Close on a flow opened over the app.
  const corner = step.skipTo
    ? { label: t('common.skip'), onPress: () => jump(step.skipTo!), testID: 'step-skip' }
    : presented && onExit
      ? { label: t('common.close'), onPress: onExit, testID: 'step-close' }
      : null;

  if (frame) {
    return (
      <>
        {swipe}
        {frame({
          step,
          index,
          tools,
          says: said ?? step.says,
          reaction,
          error,
          busy,
          stuck,
          holding,
          progress: dots ? { at, count, from: journey?.carriedOn ? Math.max(0, at - 1) : undefined } : null,
          corner,
          back: canBack ? back : null,
          submit: () => void submit(),
          direction,
          turned,
          shake: shake.translateX,
          notice,
        })}
      </>
    );
  }

  return (
    <GradientBackground>
      {swipe}
      {step.backdrop ? <Backdrop key={step.key}>{step.backdrop}</Backdrop> : null}
      <KeyboardAvoidingView style={styles.flex} behavior={KEYBOARD_ROOM}>
        <View style={[styles.flex, { paddingTop: insets.top + spacing.md }]} testID={testID}>
          {/* The dots on the reading-start side and the corner action at the far end, mirrored for right-to-left. */}
          {step.alone ? null : (
            <View style={[styles.bar, { flexDirection: dir.row }]}>
              {dots ? (
                <PageDots
                  count={count}
                  index={at}
                  from={journey?.carriedOn ? Math.max(0, at - 1) : undefined}
                  mirrored={dir.rtl}
                  label={t('guide.step', { step: at + 1, count })}
                />
              ) : (
                <View />
              )}
              {corner ? (
                <Pressable
                  onPress={corner.onPress}
                  disabled={stuck}
                  accessibilityRole="button"
                  // A single line of text at the bar's end answers over a fingertip's height and a little past its ends.
                  reach="open"
                  reachSize={CORNER_LINE}
                  style={({ pressed }) => pressed && heldDim}
                  testID={corner.testID}
                >
                  <Text style={[styles.corner, { color: colors.textSecondary }]}>{corner.label}</Text>
                </Pressable>
              ) : null}
            </View>
          )}

          {step.alone ? null : <HevaloGuide says={said ?? step.says} reaction={reaction} gaze={GAZE_AT_FIELD} style={styles.guide} />}

          <ScrollView style={styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <SlideSwap id={step.key} direction={direction} mirrored={dir.rtl} style={styles.grow}>
              {step.alone ? (
                <View style={styles.alone}>{step.render(tools)}</View>
              ) : (
                <Animated.View style={{ transform: [{ translateX: shake.translateX }] }}>
                  {step.art}
                  <View style={styles.head}>
                    <Text style={[styles.question, { color: colors.textPrimary }]} accessibilityRole="header">
                      {step.question}
                    </Text>
                    {step.subtitle ? <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{step.subtitle}</Text> : null}
                  </View>
                  {notice}
                  {step.render(tools)}
                  {error ? (
                    <Text style={[styles.error, dir.text, { color: colors.danger }]} accessibilityLiveRegion="polite" testID="step-error">
                      {error}
                    </Text>
                  ) : null}
                  {typeof step.footer === 'function' ? step.footer(tools) : step.footer}
                </Animated.View>
              )}
            </SlideSwap>
          </ScrollView>

          {/* Back on the reading-start side, the way on across from it, as in the intro. */}
          {step.alone ? (
            <View style={{ paddingBottom: insets.bottom + spacing.md }} />
          ) : (
            <View style={[styles.foot, { flexDirection: dir.row, paddingBottom: insets.bottom + spacing.md }]}>
              {canBack ? (
                <Pressable onPress={back} disabled={stuck} accessibilityRole="button" style={({ pressed }) => [styles.back, pressed && heldDim]} testID="step-back">
                  <Text style={[styles.backText, { color: colors.textSecondary }]}>{t('common.back')}</Text>
                </Pressable>
              ) : (
                <View style={styles.flex} />
              )}
              {step.choices ? (
                <View style={styles.flex} />
              ) : (
                <ClayButton
                  label={step.action ?? t('common.continue')}
                  tone="primary"
                  busy={busy}
                  disabled={step.ready === false || holding}
                  onPress={() => void submit()}
                  style={styles.flex}
                  testID="step-continue"
                />
              )}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </GradientBackground>
  );
}

/** A step's picture behind the page, fading in over the plain background as the step arrives; at once under Reduce Motion. */
function Backdrop({ children }: { children: ReactNode }): React.JSX.Element {
  const reduce = useReducedMotion();
  const opacity = useAnimated(reduce ? 1 : 0);
  useEffect(() => {
    if (!reduce) timing(opacity, 1, duration.slow).start();
  }, [opacity, reduce]);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      {children}
    </Animated.View>
  );
}

/** Skip and Close are drawn one line of the body size tall, about this. */
const CORNER_LINE = { height: 20 };

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
  bar: { alignItems: 'center', justifyContent: 'space-between', minHeight: 32, paddingHorizontal: spacing.lg },
  corner: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  guide: { paddingHorizontal: spacing.lg, marginTop: spacing.md },
  body: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.md },
  // A page the step draws itself has all the room there is.
  alone: { flex: 1 },
  // One gap between the title and whatever the step asks, so no step has to make its own.
  head: { marginBottom: spacing.lg },
  question: { ...display(typography.sizes.title), textAlign: 'center' },
  subtitle: { fontSize: typography.sizes.text, textAlign: 'center', marginTop: spacing.sm, lineHeight: 22 },
  error: { fontSize: typography.sizes.text, marginTop: spacing.sm, lineHeight: 21 },
  foot: { alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  back: { paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  backText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
});
