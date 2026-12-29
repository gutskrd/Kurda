import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { feelVerdict } from '../feedback/verdict';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { useAnnouncer } from '../stories/ui';
import { display } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { AnswerMotion, Pop } from '../theme/MotionParts';
import { pressedDim } from '../theme/motion';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import type { AlphabetAudio } from './audio';
import { PlayButton, SpokenStage } from './parts';
import type { ClipPlayer } from './useClipPlayer';

/** A letter or a word as an answer or a miss: what a screen reader says for it, and how it is drawn. */
export interface CheckFace {
  id: string;
  said: string;
  face: React.ReactNode;
}

/** What a set of questions brings to the round: how to ask, and how its answers look. */
export interface CheckRules<Q> {
  /** A new round, of these letters or words alone when some are given. */
  round: (focus: string[] | null) => Q[];
  /** The same question for its second time, its answers in another order. */
  again: (q: Q) => Q;
  answer: (q: Q) => string;
  /** The right answer in words, for the line under a wrong one. */
  answerSaid: (q: Q) => string;
  /** The recording a listening question plays, or null. */
  clip: (q: Q) => string | null;
  ask: (q: Q) => string;
  /** What a question without a recording shows. */
  prompt: (q: Q) => React.ReactNode;
  /** What stands beside the replay button. */
  beside?: (q: Q) => React.ReactNode;
  options: (q: Q) => CheckFace[];
  explain: (q: Q) => React.ReactNode;
  /** The letter or word a question is about, to go back to when it was missed. */
  topic: (q: Q) => CheckFace;
  words: { perfect: TranslationKey; reviewHint: TranslationKey; focus: TranslationKey };
}

interface Item<Q> {
  q: Q;
  /** A miss coming back later in the round; it does not count toward the score. */
  retry: boolean;
}

/** How far back a missed question comes: far enough to be recalled, not just remembered. */
const COMEBACK = 3;

/**
 * "Check yourself", for the letters (Practice.tsx) and the word sets (words/WordPractice.tsx): a few short questions.
 * A miss shows the right answer with its sound and returns later in the round; nothing is scored or saved, and the end
 * names what to revisit, with a round of just those. A listening question speaks as it appears (the Start tap allows
 * it), and its character, when there is one, says it beside the replay button.
 */
export function SelfCheck<Q>({
  rules,
  audio,
  player,
  centred = false,
  optionsID,
  onBegin,
  onVerdict,
  onOpen,
}: {
  rules: CheckRules<Q>;
  audio: Pick<AlphabetAudio, 'voiceOf'>;
  player: ClipPlayer;
  /** What is asked about stands in the middle rather than where reading begins. */
  centred?: boolean;
  optionsID: string;
  /** A round has begun and grown to its height: the screen brings it into view. */
  onBegin: () => void;
  /** A verdict or the round's end has appeared; `end` is its bottom edge in this card, for the screen to keep in view. */
  onVerdict: (end: number) => void;
  /** Open a letter or word missed in the round. */
  onOpen: (id: string) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const { announce, region } = useAnnouncer();
  const [queue, setQueue] = useState<Item<Q>[] | null>(null);
  const [at, setAt] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [missed, setMissed] = useState<CheckFace[]>([]);
  const [results, setResults] = useState<Array<boolean | null>>([]);
  const { play } = player;
  /* Scroll a new round into view once the card has grown to hold it; scrolling at once would stop short of the questions. */
  const begun = useRef(false);
  // Where the question sits in the card, and which step was last shown, so a verdict is revealed once as it appears.
  const questionY = useRef(0);
  const shown = useRef<number | null>(null);
  const showing = (step: number, end: number): void => {
    if (shown.current === step) return;
    shown.current = step;
    onVerdict(end);
  };

  const start = (focus: string[] | null = null): void => {
    const round = rules.round(focus);
    setQueue(round.map((q) => ({ q, retry: false })));
    setResults(round.map(() => null));
    setAt(0);
    setChosen(null);
    setMissed([]);
    shown.current = null;
    begun.current = true;
  };

  const item = queue?.[at];
  const done = queue !== null && at >= queue.length;
  const clip = item ? rules.clip(item.q) : null;

  useEffect(() => {
    if (item && clip) play(clip);
  }, [item, clip, play]);

  const choose = (id: string): void => {
    if (!item || chosen !== null) return;
    const { q, retry } = item;
    const right = id === rules.answer(q);
    setChosen(id);
    feelVerdict(right);
    announce(right ? t('alphabet.practice.right') : t('alphabet.practice.wrong', { letter: rules.answerSaid(q) }));
    if (!retry) {
      const original = queue!.slice(0, at + 1).filter((i) => !i.retry).length - 1;
      setResults((r) => r.map((v, i) => (i === original ? right : v)));
    }
    if (right) return;
    const topic = rules.topic(q);
    setMissed((m) => (m.some((x) => x.id === topic.id) ? m : [...m, topic]));
    if (!retry) {
      setQueue((qs) => {
        const list = [...qs!];
        list.splice(Math.min(at + 1 + COMEBACK, list.length), 0, { q: rules.again(q), retry: true });
        return list;
      });
    }
  };

  const firstTries = results.length;
  const firstRight = results.filter((r) => r === true).length;
  const answered = results.filter((r) => r !== null).length;
  const right = item ? rules.answer(item.q) : null;
  const promptRow = [styles.prompt, centred && styles.centred, { flexDirection: dir.row }];

  const sounded =
    item && clip ? (
      <>
        <PlayButton src={clip} label={t('alphabet.practice.replay')} player={player} size="large" />
        {rules.beside?.(item.q)}
      </>
    ) : null;

  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface }]}
      onLayout={() => {
        if (!begun.current) return;
        begun.current = false;
        onBegin();
      }}
    >
      {region}
      <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('alphabet.practice.title')}
      </Text>

      {!queue ? (
        <>
          <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>{t('alphabet.practice.body')}</Text>
          <ClayButton label={t('alphabet.practice.start')} tone="primary" onPress={() => start()} style={[styles.action, dir.rtl && styles.actionEnd]} />
        </>
      ) : null}

      {item ? (
        <View
          style={styles.question}
          onLayout={(e: LayoutChangeEvent) => {
            questionY.current = e.nativeEvent.layout.y;
          }}
        >
          <View style={[styles.top, { flexDirection: dir.row }]}>
            <Dots
              results={results}
              label={t('alphabet.practice.progress', { n: Math.min(answered + (item.retry || chosen !== null ? 0 : 1), firstTries), total: firstTries })}
            />
            {item.retry ? (
              <View style={[styles.pill, { backgroundColor: colors.controlTrack }]}>
                <Text style={[styles.pillText, { color: colors.primary }]}>{t('alphabet.practice.retry')}</Text>
              </View>
            ) : null}
          </View>

          <Text style={[styles.ask, dir.text, { color: colors.textSecondary }]}>{rules.ask(item.q)}</Text>

          {clip ? (
            // Whoever says it stands on a stage beside its button, and is pleased with a right answer.
            <SpokenStage
              srcs={[clip]}
              audio={audio}
              player={player}
              reaction={chosen === null ? null : chosen === right ? 'cheer' : 'hmm'}
              fallback={<View style={promptRow}>{sounded}</View>}
            >
              <View style={styles.staged}>{sounded}</View>
            </SpokenStage>
          ) : (
            <View style={promptRow}>{rules.prompt(item.q)}</View>
          )}

          <View style={[styles.options, { flexDirection: dir.row }]} testID={optionsID}>
            {rules.options(item.q).map((o) => (
              <Choice
                key={o.id}
                option={o}
                state={chosen === null ? 'open' : o.id === right ? 'right' : o.id === chosen ? 'wrong' : 'dim'}
                picked={o.id === chosen}
                onPress={() => choose(o.id)}
              />
            ))}
          </View>

          {chosen !== null ? (
            <View
              style={styles.feedback}
              onLayout={(e: LayoutChangeEvent) => showing(at, questionY.current + e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
            >
              <Text style={[styles.verdict, dir.text, { color: chosen === right ? colors.success : colors.danger }]}>
                {chosen === right ? t('alphabet.practice.right') : t('alphabet.practice.wrong', { letter: rules.answerSaid(item.q) })}
                {chosen !== right && !item.retry ? (
                  <Text style={[styles.comeback, { color: colors.textSecondary }]}>{` ${t('alphabet.practice.comeback')}`}</Text>
                ) : null}
              </Text>
              {rules.explain(item.q)}
              <ClayButton
                label={t('alphabet.practice.next')}
                tone="primary"
                onPress={() => {
                  setAt((n) => n + 1);
                  setChosen(null);
                }}
                style={[styles.action, dir.rtl && styles.actionEnd]}
              />
            </View>
          ) : null}
        </View>
      ) : null}

      {done ? (
        <View style={styles.done} onLayout={(e: LayoutChangeEvent) => showing(at, e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
          <Dots results={results} />
          <Pop when={missed.length === 0}>
            <Text style={[styles.score, dir.text, { color: missed.length === 0 ? colors.success : colors.textPrimary }]} accessibilityLiveRegion="polite">
              {t('alphabet.practice.score', { right: firstRight, total: firstTries })}
            </Text>
          </Pop>
          {missed.length === 0 ? (
            <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>{t(rules.words.perfect)}</Text>
          ) : (
            <>
              <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>{`${t('alphabet.practice.review')} ${t(rules.words.reviewHint)}`}</Text>
              <View style={[styles.review, { flexDirection: dir.row }]}>
                {missed.map((m) => (
                  <Pressable
                    key={m.id}
                    onPress={() => onOpen(m.id)}
                    accessibilityRole="button"
                    accessibilityLabel={m.said}
                    style={({ pressed }) => [styles.reviewTile, { backgroundColor: colors.controlTrack, opacity: pressed ? pressedDim : 1 }]}
                  >
                    {m.face}
                  </Pressable>
                ))}
              </View>
            </>
          )}
          <View style={[styles.actions, { flexDirection: dir.row }]}>
            {missed.length > 0 ? <ClayButton label={t(rules.words.focus)} tone="primary" onPress={() => start(missed.map((m) => m.id))} /> : null}
            <ClayButton label={t('alphabet.practice.again')} variant={missed.length > 0 ? 'outline' : 'solid'} tone="primary" onPress={() => start()} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** One answer tile that shows, once chosen, whether it was right: colour, a mark, and a pop or a shake. */
function Choice({ option, state, picked, onPress }: { option: CheckFace; state: 'open' | 'right' | 'wrong' | 'dim'; picked: boolean; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const fill = state === 'right' ? colors.successFill : state === 'wrong' ? colors.dangerFill : colors.controlTrack;
  const edge = state === 'right' ? colors.success : state === 'wrong' ? colors.danger : 'transparent';
  return (
    <AnswerMotion verdict={picked ? (state === 'right' ? 'right' : 'wrong') : null} style={styles.choiceWrap}>
      <Pressable
        onPress={onPress}
        disabled={state !== 'open'}
        accessibilityRole="button"
        accessibilityLabel={state === 'right' ? `${option.said}, ${t('lesson.correct')}` : option.said}
        accessibilityState={{ disabled: state !== 'open' }}
        style={({ pressed }) => [styles.choice, { backgroundColor: fill, borderColor: edge, opacity: state === 'dim' ? 0.45 : pressed ? pressedDim : 1 }]}
      >
        {option.face}
        {state === 'right' ? <Icon name="check" size={16} color={colors.success} style={styles.choiceMark} /> : null}
        {state === 'wrong' ? <Icon name="close" size={16} color={colors.danger} style={styles.choiceMark} /> : null}
      </Pressable>
    </AnswerMotion>
  );
}

/** The round so far: a dot per first try, green when right and red when not. */
function Dots({ results, label }: { results: Array<boolean | null>; label?: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View
      style={[styles.dots, { flexDirection: dir.row }]}
      accessible={!!label}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      accessibilityElementsHidden={!label}
    >
      {results.map((r, i) => (
        <View key={i} style={[styles.dot, { backgroundColor: r === true ? colors.success : r === false ? colors.danger : colors.textSecondary }, r === null && styles.dotOpen]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.lg, padding: spacing.ml, gap: spacing.ms },
  title: { ...display(typography.sizes.text) },
  body: { fontSize: typography.sizes.text, lineHeight: 22 },
  // At the reading side: the right, in Soranî and Arabic.
  action: { alignSelf: 'flex-start' },
  actionEnd: { alignSelf: 'flex-end' },

  question: { gap: spacing.ms },
  top: { alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, minHeight: 22 },
  pill: { borderRadius: radii.pill, paddingHorizontal: spacing.sm + 2, paddingVertical: 3 },
  pillText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  ask: { fontSize: typography.sizes.text },
  prompt: { alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm + 6, minHeight: 56 },
  centred: { justifyContent: 'center' },
  staged: { alignItems: 'center', gap: spacing.sm },

  options: { gap: spacing.sm + 2 },
  choiceWrap: { flex: 1 },
  choice: {
    minHeight: 72,
    borderRadius: radii.md,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
  },
  choiceMark: { position: 'absolute', top: 6, right: 6 },

  feedback: { gap: spacing.ms },
  verdict: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  comeback: { fontWeight: typography.weights.regular },

  dots: { flexWrap: 'wrap', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: radii.pill },
  // Still to come: the grey of the words, faint, so it shows on the card in either theme.
  dotOpen: { opacity: 0.3 },

  done: { gap: spacing.ms },
  score: { ...display(typography.sizes.title) },
  review: { flexWrap: 'wrap', gap: spacing.sm },
  reviewTile: { minWidth: 56, minHeight: 56, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
  actions: { flexWrap: 'wrap', gap: spacing.sm },
});
