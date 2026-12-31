import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../theme/Text';
import { Pressable } from '../../theme/Pressable';
import { PressableScale, heldDim } from '../../theme/MotionParts';
import type { StoryDetail, StoryDialect, StoryGameView, StoryGlossEntry } from '@kurda/shared';
import { useAuth } from '../../auth/AuthContext';
import { describeError } from '../../api/errors';
import type { ApiError, ApiResult } from '../../api/types';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import { GamePage } from '../../games/GamePage';
import { OnPaper, Piece } from '../../games/pieces';
import { ClayButton } from '../../theme/glass';
import { Icon } from '../../theme/Icon';
import { Tile } from '../../theme/Tile';
import { useTheme } from '../../theme/ThemeProvider';
import { display } from '../../theme/fonts';
import { fontScaleCap, radii, spacing, typography } from '../../theme/tokens';
import { SheetSlot } from '../../theme/SheetSlot';
import { useNewest } from '../../theme/useNewest';
import { useI18n } from '../../i18n/I18nContext';
import { useDirection } from '../../reports/direction';
import { advanceGame, answerQuestion } from '../api';
import { sendAnswer } from '../answer';
import { useStoryPrefs } from '../prefs';
import { STORY_BODY_SIZE, StoryText } from '../StoryText';
import { storyRowDirection, storyTextProps, storyTextStyle } from '../storyText';
import { Note, Sheet, useFocusOn } from '../ui';
import { closesSoon, isTimed, secondsLeft, useTicker } from './clock';
import { ExtraTimeSwitch } from './ExtraTimeSwitch';
import { questionIn } from '../legend';
import { translatedText, translationToggle } from './translated';

/** An option tile's minimum height, shared with the reveal. */
export const OPTION_MIN_HEIGHT = 60;

/** Progress under "Question 2 of 5": one short line per question, done and current ones in violet. Hidden from screen readers, which hear the words. */
export function QuestionSteps({ index, total }: { index: number; total: number }): React.JSX.Element {
  const { colors } = useTheme();
  const ui = useDirection();
  return (
    <View style={[styles.steps, { flexDirection: ui.row }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="question-steps">
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.step, { backgroundColor: i <= index ? colors.primary : colors.controlTrack }]} />
      ))}
    </View>
  );
}

/** Whether English shows under the question: this phone's setting, else only at level 1. */
export function showEnglish(pref: boolean | null, level: number): boolean {
  return pref ?? level === 1;
}

type Sending = { choice: number; state: 'sending' | 'failed' | 'late'; error?: string };

/**
 * One question (contract §A1 "Question"). Its title takes screen-reader focus when a new question arrives, and
 * nothing else here does. The timer is a bar announced once at ten seconds left; an untimed group question says only
 * that it closes soon in its last half minute. An answer is resent until it lands or the question closes (answer.ts),
 * showing "Sending…" then "Answer locked" with how many have answered, never who.
 */
export function Question({
  view,
  story,
  apply,
  refresh,
  serverNow,
  announce,
  onGloss,
}: {
  view: StoryGameView;
  story: StoryDetail | null;
  apply: (res: ApiResult<StoryGameView>) => ApiError | null;
  refresh: () => void;
  serverNow: () => number;
  announce: (message: string) => void;
  onGloss: (entry: StoryGlossEntry) => void;
}): React.JSX.Element | null {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const ui = useDirection();
  const { prefs, update } = useStoryPrefs();
  const q = view.question;
  const titleRef = useRef<Text>(null);
  const [sending, setSending] = useState<Sending | null>(null);
  const [storyOpen, setStoryOpen] = useState(false);
  const [hostBusy, setHostBusy] = useState(false);
  const warned = useRef<number | null>(null);
  const timed = isTimed(view);
  useTicker(timed ? 250 : 5_000, true);
  useFocusOn(titleRef, q ? q.index : null);

  // A new question clears the last one's sending state and story sheet.
  useEffect(() => {
    setSending(null);
    setStoryOpen(false);
  }, [q?.index]);

  // The question on screen now, so an answer still in flight when the next arrives cannot apply "too late" or its choice to it.
  const shownIndex = useRef(q?.index);
  useNewest(shownIndex, q?.index);

  const left = timed ? secondsLeft(view.phaseEndsAt, serverNow()) : null;
  useEffect(() => {
    if (left !== null && left <= 10 && left > 0 && warned.current !== q?.index && q?.myChoice === null) {
      warned.current = q?.index ?? null;
      announce(t('stories.question.tenSeconds'));
    }
  }, [left, q?.index, q?.myChoice, announce, t]);

  if (!q) return null;
  const dialect = view.settings.dialect;
  const english = showEnglish(prefs.englishUnder, view.settings.level);
  // The question in the reader's language where the story has it, else English (shown under the Kurdish on request).
  const tr = questionIn(q, locale);
  const trSet = tr ? translatedText(tr.lang) : null;
  const locked = q.myChoice !== null;
  const chosen = locked ? q.myChoice : (sending?.choice ?? null);
  const total = view.settings.timerSeconds * (view.extraTime ? 2 : 1);

  const answer = async (choice: number): Promise<void> => {
    if (locked || sending?.state === 'sending') return;
    const index = q.index;
    setSending({ choice, state: 'sending' });
    const out = await sendAnswer({
      send: () => answerQuestion(client, view.id, index, choice),
      serverNow,
      phaseEndsAt: view.phaseEndsAt,
      movedOn: () => shownIndex.current !== index,
    });
    // The game moved on meanwhile; the newer view already shows where it is.
    if (shownIndex.current !== index) return;
    switch (out.kind) {
      case 'accepted':
        apply({ ok: true, data: out.view });
        setSending(null);
        if (view.mode !== 'solo') announce(t('stories.question.locked'));
        return;
      case 'already':
      case 'not-current':
        // It arrived after all, or the question already moved on: show where the game is.
        refresh();
        setSending(null);
        return;
      case 'too-late':
        setSending({ choice, state: 'late' });
        announce(t('stories.question.tooLate'));
        return;
      case 'failed':
        setSending({ choice, state: 'failed', error: describeError(out.error, t) });
    }
  };

  const status = locked
    ? view.mode === 'solo'
      ? null
      : t('stories.question.lockedCount', { answered: view.answeredCount, total: view.activeCount })
    : sending?.state === 'sending'
      ? t('stories.question.sending')
      : null;

  return (
    <>
      <GamePage turn={q.index} contentStyle={styles.page}>
        <View style={styles.asked}>
        <View style={[styles.head, { flexDirection: ui.row }]}>
          <Text ref={titleRef} style={[styles.index, ui.text, { color: colors.textSecondary }]} accessibilityRole="header">
            {t('stories.questionOf', { index: q.index + 1, total: q.total })}
          </Text>
          {view.settings.textDuring === 'visible' && story ? (
            <PressableScale
              onPress={() => setStoryOpen(true)}
              accessibilityRole="button"
              style={[styles.storyButton, { flexDirection: ui.row, backgroundColor: colors.controlTrack }]}
            >
              <Icon name="story" size={16} color={colors.primary} grows />
              <Text style={[styles.storyButtonText, { color: colors.primary }]}>{t('stories.question.story')}</Text>
            </PressableScale>
          ) : null}
        </View>
        <QuestionSteps index={q.index} total={q.total} />

        {timed && left !== null ? <TimerBar left={left} total={total} /> : null}
        {/* In a room it was offered before; alone the questions can come straight away. */}
        {view.mode === 'solo' && q.index === 0 && !locked ? <ExtraTimeSwitch view={view} apply={apply} /> : null}

        </View>

        <Piece radius={radii.xl} lip={6} faceStyle={styles.paper}>
          <OnPaper>
            <Asked prompt={q.prompt} dialect={dialect} translation={tr?.prompt ? { text: tr.prompt, lang: tr.lang } : null} shown={english} onToggle={() => update({ englishUnder: !english })} />
          </OnPaper>
        </Piece>

        {/* What is said about an answer stands over the answers, so they never move under a finger. */}
        <View style={styles.answers}>
          {status ? (
            <View style={[styles.statusRow, { flexDirection: ui.row }]}>
              {/* Sent but not judged: ink, so no tick says "right" before the reveal. */}
              {locked ? <Icon name="check" size={16} color={colors.primary} grows /> : null}
              <Text style={[styles.status, { color: colors.textPrimary }]}>{status}</Text>
            </View>
          ) : null}
          {sending?.state === 'late' ? <Note tone="danger" icon="timer">{t('stories.question.tooLate')}</Note> : null}
          {sending?.state === 'failed' ? (
            <>
              <Note tone="danger" icon="alert">{sending.error ?? t('common.tryAgain')}</Note>
              <ClayButton label={t('stories.question.sendAgain')} tone="primary" onPress={() => void answer(sending.choice)} />
            </>
          ) : null}
          {closesSoon(view, serverNow()) && !locked ? (
            <Text style={[styles.soon, { color: colors.textSecondary }]}>{t('stories.question.closesSoon')}</Text>
          ) : null}
          <View style={styles.options}>
            {q.options.map((option, i) => {
              const on = chosen === i;
              return (
                // A lesson's lipped answer tile: it sinks under the finger, takes the brand ink once chosen, and fades when another is.
                <Tile
                  key={i}
                  state={on ? 'picked' : locked ? 'disabled' : 'idle'}
                  onPress={() => void answer(i)}
                  disabled={locked || sending?.state === 'sending'}
                  accessibilityLabel={`${i + 1}. ${option}`}
                  {...storyTextProps(dialect)}
                  selected={on}
                  faceStyle={[styles.option, { flexDirection: storyRowDirection(dialect) }]}
                >
                  {(ink) => (
                    <>
                      <View style={[styles.badge, { backgroundColor: on ? colors.pickedFill : colors.controlTrack }]}>
                        <Text style={[styles.badgeText, { color: on ? colors.pickedInk : colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                          {i + 1}
                        </Text>
                      </View>
                      <View style={styles.optionMain}>
                        <Text {...storyTextProps(dialect)} style={[styles.optionText, { color: ink }, storyTextStyle(dialect)]}>
                          {option}
                        </Text>
                        {english && trSet && tr?.options?.[i] ? (
                          <Text {...trSet.props} style={[styles.optionTranslation, { color: ink }, trSet.style]}>
                            {tr.options[i]}
                          </Text>
                        ) : null}
                      </View>
                    </>
                  )}
                </Tile>
              );
            })}
          </View>
          {view.isHost && view.mode !== 'solo' && view.settings.timerSeconds === 0 ? (
            <ClayButton
              label={t('stories.question.revealNow')}
              variant="outline"
              busy={hostBusy}
              onPress={() => {
                setHostBusy(true);
                void advanceGame(client, view.id, { status: 'question', index: q.index }).then((res) => {
                  setHostBusy(false);
                  apply(res);
                });
              }}
            />
          ) : null}
        </View>
      </GamePage>

      <SheetSlot>
        {storyOpen && story ? (
          <Sheet
            title={story.title}
            dialect={dialect}
            onClose={() => setStoryOpen(false)}
            // Looking at the story must not hide how long is left.
            footer={timed && left !== null ? <TimerBar left={left} total={total} withText /> : undefined}
          >
            <StoryText story={story} fontSize={Math.round(STORY_BODY_SIZE * prefs.textScale)} onGloss={onGloss} />
          </Sheet>
        ) : null}
      </SheetSlot>
    </>
  );
}

/** What is asked, on the paper: the question in the story's Kurdish, with its meaning under it on request. */
function Asked({ prompt, dialect, translation, shown, onToggle }: {
  prompt: string;
  dialect: StoryDialect;
  translation: { text: string; lang: Parameters<typeof translationToggle>[0] } | null;
  shown: boolean;
  onToggle: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const written = translation ? translatedText(translation.lang) : null;
  return (
    <>
      <Text {...storyTextProps(dialect)} style={[styles.prompt, { color: colors.textPrimary }, storyTextStyle(dialect), styles.middle]}>
        {prompt}
      </Text>
      {translation && written && shown ? (
        <Text {...written.props} style={[styles.english, { color: colors.textSecondary }, written.style, styles.middle]}>
          {translation.text}
        </Text>
      ) : null}
      {translation ? (
        <Pressable onPress={onToggle} accessibilityRole="button" style={({ pressed }) => [styles.toggle, pressed && heldDim]} hitSlop={8}>
          <Text style={[styles.toggleText, { color: colors.primary }]}>{translationToggle(translation.lang, shown, t)}</Text>
        </Pressable>
      ) : null}
    </>
  );
}

/**
 * The time left on a timed question: a bar that turns red in the last ten seconds, read as "12 seconds left".
 * `withText` shows the seconds too, where the bar stands alone (the Story sheet).
 */
function TimerBar({ left, total, withText }: { left: number; total: number; withText?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const ui = useDirection();
  const urgent = left <= 10;
  return (
    <View style={styles.timer}>
      {withText ? (
        <Text
          style={[styles.timerText, ui.text, { color: urgent ? colors.danger : colors.textSecondary }]}
          importantForAccessibility="no"
          accessibilityElementsHidden
        >
          {t('stories.question.timeLeft', { seconds: left })}
        </Text>
      ) : null}
      <View
        style={[styles.track, { backgroundColor: colors.meterTrack }]}
        accessibilityRole="progressbar"
        accessibilityLabel={t('stories.question.timeLeft', { seconds: left })}
        accessibilityValue={{ min: 0, max: total, now: left }}
      >
        <View
          style={[
            styles.fill,
            { width: `${total > 0 ? Math.min(100, (left / total) * 100) : 0}%`, backgroundColor: urgent ? colors.danger : colors.primary },
            ui.rtl && styles.fillEnd,
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { justifyContent: 'space-between' },
  asked: { gap: spacing.md },
  answers: { gap: spacing.md },
  steps: { flexDirection: 'row', gap: spacing.xs },
  step: { flex: 1, height: 4, borderRadius: radii.pill },
  timer: { gap: spacing.xs },
  timerText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  index: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, letterSpacing: 0.5 },
  storyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
  },
  storyButtonText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  track: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radii.pill },
  fillEnd: { alignSelf: 'flex-end' },
  // The question stands on its paper in the middle of what the answers leave.
  paper: { minHeight: 148, justifyContent: 'center', gap: spacing.xs, paddingTop: spacing.lg, paddingBottom: spacing.sm, paddingHorizontal: spacing.md },
  middle: { textAlign: 'center' },
  prompt: { ...display(typography.sizes.title) },
  english: { fontSize: typography.sizes.text, lineHeight: 23 },
  toggle: { alignSelf: 'center', minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
  toggleText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  options: { gap: spacing.sm },
  // A full-width tile's face: the number, then the words from where the text starts.
  option: {
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: spacing.md,
    minHeight: OPTION_MIN_HEIGHT,
    paddingVertical: spacing.sm,
  },
  badge: { width: 30, height: 30, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  optionMain: { flex: 1, gap: 2 },
  optionText: { fontSize: typography.sizes.text, lineHeight: 23 },
  optionTranslation: { fontSize: typography.sizes.text, lineHeight: 23, opacity: 0.8 },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  status: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  soon: { fontSize: typography.sizes.text, textAlign: 'center' },
});
