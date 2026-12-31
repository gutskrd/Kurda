import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SHOW_ANSWER, type SoloItemState } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { QuietLink } from '../theme/QuietLink';
import { Rise } from '../theme/MotionParts';
import { display } from '../theme/fonts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { TileButton } from '../theme/Tile';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { GamePage } from './GamePage';
import type { RoundMark } from './RoundMarks';

/**
 * The page of a round played alone. Its shell (SoloGameShell, the proverbs' round) says how far the round has got and
 * what came of an answer; the game brings its question and its own button. The verdict comes where that button was, so
 * the way on is under the same thumb.
 */

interface Frame {
  /** Which question of the round it is. */
  index: number;
  /** What came of the last answer; null before one. */
  verdict: Verdict | null;
  error: string | null;
  /** Sends an answer, or `SHOW_ANSWER` for one. */
  submit: (answer: unknown) => void;
}

export interface Verdict {
  text: string;
  /** Why it goes so. */
  why?: string | null;
  correct: boolean;
  /** The question is over, so its button gives way to the way on. */
  done: boolean;
  /** Its answer was asked for, which is nothing gone wrong. */
  shown?: boolean;
  /** The way on, once it is over. */
  next: string;
  onNext: () => void;
  busy: boolean;
}

const SoloFrame = createContext<Frame>({ index: 0, verdict: null, error: null, submit: () => undefined });
export const SoloFrameScope = SoloFrame.Provider;

/** The way past a question nobody has to be stuck on: its answer, and then the next one. A game puts it over its button. */
export function ShowAnswer({ busy = false }: { busy?: boolean }): React.JSX.Element {
  const { t } = useI18n();
  const { submit } = useContext(SoloFrame);
  return <QuietLink label={t('lore.riddle.showAnswer')} onPress={() => submit(SHOW_ANSWER)} disabled={busy} testID="show-answer" />;
}

export function SoloPage({ children, foot, told, centred = false, keepEnd = true, turn }: {
  children: ReactNode;
  /** The game's own hand: what is chosen from and its button. */
  foot?: ReactNode;
  /** What the game itself has to say about the answer, under the verdict. */
  told?: ReactNode;
  /** Few things on a tall screen stand in its middle. */
  centred?: boolean;
  /** Keeps the end of the page in sight once there is a verdict, for a game whose answer stands there. */
  keepEnd?: boolean;
  /** When the page goes back to its top, for a game where that is not at every question. */
  turn?: number;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { index, verdict, error } = useContext(SoloFrame);
  const tint = !verdict || verdict.shown ? undefined : verdict.correct ? colors.successFill : verdict.done ? colors.dangerFill : undefined;
  const hand = verdict?.done ? null : foot;
  return (
    <GamePage
      tint={tint}
      centred={centred}
      toEnd={keepEnd && verdict !== null}
      turn={turn ?? index}
      foot={
        verdict || hand || error ? (
          <>
            {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
            {verdict ? <SoloVerdict key={String(verdict.done)} {...verdict} told={told} /> : null}
            {hand}
          </>
        ) : null
      }
    >
      {children}
    </GamePage>
  );
}

/** It reads the theme where it is drawn, so a round that sets its own palette (the detective's paper) colours it. */
function SoloVerdict({ text, why, told, correct, done, next, onNext, busy }: Verdict & { told: ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <Rise delay={0} style={styles.risen}>
      <View accessibilityLiveRegion="polite" style={styles.said}>
        <View style={[styles.verdict, { flexDirection: dir.row }]}>
          {correct ? <Icon name="check" size={22} color={colors.success} /> : null}
          <Text style={[styles.verdictText, dir.text, { color: colors.textPrimary }]}>{text}</Text>
        </View>
        {told}
        {why ? (
          <Text style={[styles.why, dir.text, { color: colors.textPrimary }]}>
            <Text style={styles.whyLabel}>{t('games.solo.why')} </Text>
            {why}
          </Text>
        ) : null}
      </View>
      {done ? <TileButton label={next} onPress={onNext} busy={busy} /> : null}
    </Rise>
  );
}

/** How far a round has got, under its header: a stone per item and the count. */
export function SoloProgress({ states, here, tone, label }: { states: readonly SoloItemState[]; here: number; tone: string; label: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.bar, { flexDirection: dir.row }]}>
      <Stones states={states} here={here} tone={tone} />
      <Text style={[styles.count, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

/** A finished round's items as the marks its last page shows. */
export function marksOf(states: readonly SoloItemState[]): RoundMark[] {
  return states.map((s) => (!s.done ? 'open' : !s.correct ? 'wrong' : s.firstTry ? 'right' : 'later'));
}

/** A stone per item: the one you are on raised, the ones done filled by how they went. */
export function Stones({ states, here, tone }: { states: readonly SoloItemState[]; here: number; tone: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.stones, { flexDirection: dir.row }]} aria-hidden>
      {states.map((s) => (
        <View
          key={s.index}
          style={[
            styles.stone,
            { backgroundColor: s.done ? (s.correct ? tone : 'transparent') : colors.controlTrack, opacity: s.done && s.correct && !s.firstTry ? 0.55 : 1 },
            s.done && !s.correct && { borderWidth: 2, borderColor: colors.controlTrack },
            s.index === here && styles.stoneHere,
            s.index === here && !s.done && { backgroundColor: colors.textSecondary },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  error: { fontSize: typography.sizes.text, textAlign: 'center' },
  risen: { gap: spacing.ms },
  said: { gap: spacing.xs },
  verdict: { alignItems: 'center', gap: spacing.sm },
  verdictText: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  why: { fontSize: typography.sizes.text, lineHeight: 22 },
  whyLabel: { fontWeight: typography.weights.semibold },
  over: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  score: { ...display(typography.sizes.title), textAlign: 'center' },
  bar: { alignItems: 'center', gap: spacing.ms, paddingHorizontal: layout.gutter, paddingVertical: spacing.sm },
  count: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'] },
  stones: { flex: 1, gap: 6 },
  stone: { flex: 1, maxWidth: 44, height: 8, borderRadius: radii.pill },
  stoneHere: { transform: [{ scaleY: 1.5 }] },
});
