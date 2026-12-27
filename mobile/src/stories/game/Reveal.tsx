import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../theme/Text';
import { Pressable } from '../../theme/Pressable';
import type { StoryDetail, StoryGameView } from '@kurda/shared';
import { useAuth } from '../../auth/AuthContext';
import { describeError } from '../../api/errors';
import type { ApiError, ApiResult } from '../../api/types';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import { GamePage } from '../../games/GamePage';
import { PIECE, Piece } from '../../games/pieces';
import { Icon } from '../../theme/Icon';
import { AnswerMotion, DrawnCheck, heldDim } from '../../theme/MotionParts';
import { haptic } from '../../feedback/haptics';
import { feelVerdict } from '../../feedback/verdict';
import { StillTile, TileButton } from '../../theme/Tile';
import { useTheme } from '../../theme/ThemeProvider';
import { display } from '../../theme/fonts';
import { radii, spacing, typography } from '../../theme/tokens';
import { useI18n } from '../../i18n/I18nContext';
import type { Translate } from '../../api/errors';
import { useDirection } from '../../reports/direction';
import { continueAfter } from '../api';
import { useStoryPrefs } from '../prefs';
import { evidenceText } from '../segments';
import { storyRowDirection, storyTextProps, storyTextStyle } from '../storyText';
import { Note } from '../ui';
import { OPTION_MIN_HEIGHT, QuestionSteps, showEnglish } from './Question';
import { questionIn } from '../legend';
import { translatedText, translationToggle } from './translated';

/** The one announcement on a reveal: the verdict and the right answer. */
function revealAnnouncement(myCorrect: boolean | null, right: string, t: Translate): string {
  const verdict = myCorrect === true ? t('stories.reveal.right') : myCorrect === false ? t('stories.reveal.wrong') : t('stories.reveal.noAnswer');
  return `${verdict} ${t('stories.reveal.answerWas', { answer: right })}`;
}

/**
 * The answer (contract §A1 "Reveal"): the right option with a tick and a wrong choice with a cross (never colour
 * alone), the explanation, and the story sentence that answers it in the story's direction. In
 * a duo or group, how many got it (not who) and a Continue that waits for everyone or the time limit; alone, Next.
 * The way on stays at the foot, so a long answer never pushes it off the screen.
 */
export function Reveal({
  view,
  story,
  apply,
  announce,
}: {
  view: StoryGameView;
  story: StoryDetail | null;
  apply: (res: ApiResult<StoryGameView>) => ApiError | null;
  announce: (message: string) => void;
}): React.JSX.Element | null {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const ui = useDirection();
  const { prefs, update } = useStoryPrefs();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const r = view.reveal;
  const q = view.question;
  const said = useRef<number | null>(null);

  // Once the game is over the review item carries the prompt and options; before that, the question does.
  const item = view.results?.review.find((x) => x.index === r?.index);
  const prompt = item?.prompt ?? q?.prompt ?? '';
  const options = item?.options ?? q?.options ?? [];
  const right = r ? (options[r.correctIndex] ?? '') : '';

  // Announced without moving focus: focusing the verdict would cut the announcement off before the right answer.
  // Only a new question moves focus.
  useEffect(() => {
    if (!r || said.current === r.index) return;
    said.current = r.index;
    announce(revealAnnouncement(r.myCorrect, right, t));
    // The verdict on your answer, and nothing when you gave none. Only a right one is heard: a miss is yours to know.
    if (r.myCorrect) feelVerdict(true);
    else if (r.myCorrect === false) haptic('wrong');
  }, [r, right, announce, t]);

  if (!r) return null;
  const dialect = view.settings.dialect;
  const dir = storyTextStyle(dialect);
  const props = storyTextProps(dialect);
  const english = showEnglish(prefs.englishUnder, view.settings.level);
  // The explanation in the reader's language where the story has it, else English.
  const tr = questionIn(item ?? r, locale);
  const trSet = tr ? translatedText(tr.lang) : null;
  const evidence = story ? evidenceText(story.paragraphs, r.evidenceParagraph, r.evidenceSentence) : null;
  // An explanation that repeats the story's sentence already says it.
  const quote = evidence && !r.explanation?.includes(evidence) ? evidence : null;
  const last = r.index === (q?.total ?? view.settings.questionCount) - 1;
  const solo = view.mode === 'solo';

  const next = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const err = apply(await continueAfter(client, view.id, r.index));
    setBusy(false);
    if (err && err.status !== 409) setError(describeError(err, t));
  };

  const verdictIcon = r.myCorrect === true ? 'check' : r.myCorrect === false ? 'close' : 'timer';
  const verdictColor = r.myCorrect === true ? colors.success : r.myCorrect === false ? colors.danger : colors.textSecondary;
  const verdictFill = r.myCorrect === true ? colors.successFill : r.myCorrect === false ? colors.dangerFill : undefined;
  const total = q?.total ?? view.settings.questionCount;

  return (
    <GamePage
      turn={r.index}
      tint={verdictFill}
      foot={
        <>
          <AnswerMotion
            key={r.index}
            onMount
            verdict={r.myCorrect === true ? 'right' : r.myCorrect === false ? 'wrong' : null}
            style={[styles.verdict, { flexDirection: ui.row }]}
          >
            {r.myCorrect === true ? <DrawnCheck size={24} color={verdictColor} /> : <Icon name={verdictIcon} size={24} color={verdictColor} />}
            <Text style={[styles.verdictText, ui.text, { color: verdictColor }]} accessibilityRole="header">
              {r.myCorrect === true ? t('stories.reveal.right') : r.myCorrect === false ? t('stories.reveal.wrong') : t('stories.reveal.noAnswer')}
            </Text>
            {!solo ? (
              <Text style={[styles.count, { color: colors.textSecondary }]}>{t('stories.reveal.gotIt', { correct: r.correctCount, answered: r.answeredCount })}</Text>
            ) : null}
          </AnswerMotion>
          {error ? <Note tone="danger" icon="alert">{error}</Note> : null}
          {!solo && view.meContinued ? (
            <Text style={[styles.waiting, { color: colors.textPrimary }]} accessibilityLiveRegion="polite">
              {t('stories.reveal.waiting', { done: view.continuedCount, total: view.activeCount })}
            </Text>
          ) : (
            <TileButton label={last ? t('stories.reveal.results') : solo ? t('stories.reveal.next') : t('common.continue')} busy={busy} onPress={() => void next()} />
          )}
        </>
      }
    >
      <Text style={[styles.index, ui.text, { color: colors.textSecondary }]}>{t('stories.questionOf', { index: r.index + 1, total })}</Text>
      <QuestionSteps index={r.index} total={total} />

      <Piece radius={radii.xl} lip={6} faceStyle={styles.paper}>
        <Text {...props} style={[styles.prompt, dir, styles.onPaper]}>
          {prompt}
        </Text>
      </Piece>

      <View style={styles.options}>
        {options.map((option, i) => {
          const correct = i === r.correctIndex;
          const mine = i === r.myChoice;
          // Answered right, the verdict below and the tick have said it.
          const tag = correct ? (mine ? null : t('stories.reveal.rightAnswer')) : mine ? t('stories.reveal.yourAnswer') : null;
          return (
            // The question's own tiles, their colours said. No label for the row: the option is read in the story's
            // language and its tag ("Right answer") in the app's, each in its own voice.
            <StillTile key={i} state={correct ? 'right' : mine ? 'wrong' : 'disabled'} faceStyle={[styles.option, { flexDirection: storyRowDirection(dialect) }]}>
              {(ink) => (
                <>
                  {correct || mine ? <Icon name={correct ? 'check' : 'close'} size={18} color={ink} /> : <View style={styles.iconSpace} />}
                  <View style={styles.optionMain}>
                    <Text {...props} style={[styles.optionText, { color: ink }, dir]}>
                      {option}
                    </Text>
                    {tag ? <Text style={[styles.tag, { color: ink, textAlign: dir.textAlign }]}>{tag}</Text> : null}
                  </View>
                </>
              )}
            </StillTile>
          );
        })}
      </View>

      {r.explanation ? (
        <View style={styles.explain}>
          <Text {...props} style={[styles.explanation, { color: colors.textPrimary }, dir]}>
            {r.explanation}
          </Text>
          {tr?.explanation && trSet && english ? (
            <Text {...trSet.props} style={[styles.english, { color: colors.textSecondary }, trSet.style]}>
              {tr.explanation}
            </Text>
          ) : null}
          {tr?.explanation ? (
            <Pressable
              onPress={() => update({ englishUnder: !english })}
              accessibilityRole="button"
              style={({ pressed }) => [styles.toggle, ui.rtl && styles.toggleEnd, pressed && heldDim]}
              hitSlop={8}
            >
              <Text style={[styles.toggleText, ui.text, { color: colors.primary }]}>{translationToggle(tr.lang, english, t)}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {quote ? (
        // The bar marks the quoted sentence, so it stands where the story's text starts, and the label lines up with it.
        <View style={[styles.quote, { flexDirection: storyRowDirection(dialect), backgroundColor: colors.controlTrack }]}>
          <View style={[styles.quoteBar, { backgroundColor: colors.primary }]} />
          <View style={styles.quoteMain}>
            <Text style={[styles.quoteLabel, { color: colors.textSecondary, textAlign: dir.textAlign }]}>{t('stories.reveal.fromStory')}</Text>
            <Text {...props} style={[styles.quoteText, { color: colors.textPrimary }, dir]}>
              {quote}
            </Text>
          </View>
        </View>
      ) : null}

    </GamePage>
  );
}

const styles = StyleSheet.create({
  index: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  verdict: { alignItems: 'center', gap: spacing.sm },
  verdictText: { ...display(typography.sizes.text), flexGrow: 1 },
  paper: { minHeight: 104, justifyContent: 'center', padding: spacing.md },
  prompt: { ...display(typography.sizes.title) },
  onPaper: { color: PIECE.cream.ink, textAlign: 'center' },
  options: { gap: spacing.sm },
  option: { alignItems: 'center', justifyContent: 'flex-start', gap: spacing.sm, minHeight: OPTION_MIN_HEIGHT, paddingVertical: spacing.sm },
  optionMain: { flex: 1, gap: 2 },
  optionText: { fontSize: typography.sizes.text, lineHeight: 23 },
  tag: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  explain: { gap: spacing.xs },
  explanation: { fontSize: typography.sizes.text, lineHeight: 24 },
  english: { fontSize: typography.sizes.text, lineHeight: 21 },
  toggle: { alignSelf: 'flex-start', minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
  toggleEnd: { alignSelf: 'flex-end' },
  toggleText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  quote: { flexDirection: 'row', borderRadius: radii.md, padding: spacing.md, gap: spacing.md },
  quoteBar: { width: 3, borderRadius: radii.pill },
  quoteMain: { flex: 1, gap: spacing.xs },
  iconSpace: { width: 18 },
  quoteLabel: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  quoteText: { fontSize: typography.sizes.text, lineHeight: 26, fontStyle: 'italic' },
  count: { fontSize: typography.sizes.text },
  waiting: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
});
