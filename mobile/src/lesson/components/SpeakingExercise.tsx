import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../../theme/Text';
import { fontScaleCap, spacing, typography } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeProvider';
import { ClayButton } from '../../theme/glass';
import { Icon, type IconName } from '../../theme/Icon';
import { Tile } from '../../theme/Tile';
import { useLargeText } from '../../a11y/useFontScale';
import { useDirection } from '../../reports/direction';
import { haptic } from '../../feedback/haptics';
import { useEnter } from '../../theme/animate';
import { duration } from '../../theme/motion';
import { recordingRejection, type Take } from '../recording';
import type { Exercise, SelfRating } from '../types';
import { useAudio } from '../useAudio';
import { useAutoplayOnce } from '../useAutoplay';
import { autoplayOn } from '../../feedback/autoplayPref';
import { useRecorder } from '../useRecorder';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../i18n/translations';
import { knownVoice } from '../../characters/SpeakingCharacter';
import { askHeadline, lineSpeaker, saidFromMemory } from '../asks';
import { meaningText } from '../meaningText';
import { ENGLISH, SaidLine, ShowButton } from './AskParts';
import { ExerciseHeadline } from './ExerciseHeadline';
import { PromptScene, saidStyle } from './SpeechBubble';
import { TakeButton } from './TakeButton';

interface Props {
  exercise: Exercise;
  /** The course's variety, which a line said from memory is asked for in. */
  dialect?: string | null;
  /** Reports whether there is a take to rate (it stays on the device). */
  onSetRecorded: (recorded: boolean) => void;
  /** The learner's own rating of the recording, once given. */
  selfRating: SelfRating | null;
  onRate: (rating: SelfRating | null) => void;
  disabled: boolean;
}

const RATINGS: Array<{ rating: SelfRating; label: TranslationKey; face: IconName }> = [
  { rating: 'good', label: 'lesson.speak.rateGood', face: 'smiley' },
  { rating: 'close', label: 'lesson.speak.rateClose', face: 'smiley-meh' },
  { rating: 'retry', label: 'lesson.speak.rateRetry', face: 'smiley-sad' },
];

const FAILED: Record<'start' | 'save', TranslationKey> = {
  start: 'recorder.couldNotStart',
  save: 'recorder.couldNotSave',
};

/**
 * Speaking: record, hear it beside the native speaker, and rate how close it was with one of three faces ("Sounded
 * right", "Nearly", "Not yet"). The server cannot judge a recording, so the rating is what is submitted, and the take never leaves the
 * phone, since storing learners' voices would serve no purpose.
 *
 * The microphone is requested at the first press of record. If refused, the exercise says so and offers the
 * phone's settings, and "Can't speak now" in the footer skips speaking without a mistake. A 'repeat' item is headed
 * "Repeat after Hamo" (whoever says its recording), or "Say it aloud" when nobody does.
 *
 * A line the learner has met before is asked for by its meaning and said from memory (`saidFromMemory`): the line and
 * its voice come after the take, to compare, or before it for a learner who asks to see them.
 */
export function SpeakingExercise({ exercise, dialect, onSetRecorded, selfRating, onRate, disabled }: Props) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const recorder = useRecorder();
  const [status, setStatus] = useState<'idle' | 'ready' | 'rejected'>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const processed = useRef<Take | null>(null);
  // The learner's own press ended the take, rather than the time limit or the app leaving the front.
  const stoppedByHand = useRef(false);
  const ownAudio = useAudio(recorder.result?.uri || undefined);
  const model = useAudio(exercise.modelAudioUrl);
  // Heard on its turn, before it is said back, unless Settings keeps recordings to a tap.
  // One said from memory is heard after that instead.
  const fromMemory = saidFromMemory(exercise);
  const [shown, setShown] = useState(!fromMemory);
  // Never into the learner's own take.
  const taking = recorder.recording || recorder.busy;
  useAutoplayOnce(model, shown && autoplayOn() && !taking);
  // Who says the native model, when an editor chose someone.
  const voice = knownVoice(exercise.modelAudioVoice);
  const headline = askHeadline(exercise, { dialect, lang: locale });

  // A fresh recording is validated, then ready to rate.
  const { result, reset } = recorder;
  useEffect(() => {
    if (!result || processed.current === result) return;
    processed.current = result;
    const byHand = stoppedByHand.current;
    stoppedByHand.current = false;
    onRate(null);

    const reject = recordingRejection({ durationMs: result.durationMs, byteSize: result.byteSize });
    if (reject) {
      setStatus('rejected');
      setMessage(t(reject));
      onSetRecorded(false);
      reset();
      return;
    }
    onSetRecorded(true);
    setShown(true);
    setStatus('ready');
    setMessage(null);
    // A take kept by the learner's Stop gets a haptic; one that stopped by itself does not.
    if (byHand) haptic('tap');
  }, [result, reset, onSetRecorded, onRate, t]);

  // A take that could not be started or kept is reported.
  useEffect(() => {
    if (recorder.failed) haptic('error');
  }, [recorder.failed]);

  const record = (): void => {
    // Whatever was shown concerned the take this one replaces.
    stoppedByHand.current = false;
    setStatus('idle');
    setMessage(null);
    onRate(null);
    onSetRecorded(false);
    void recorder.start();
  };

  const finish = (): void => {
    stoppedByHand.current = true;
    recorder.stop();
  };

  const say =
    shown && model.supported
      ? (): void => {
          if (!taking) model.play(1);
        }
      : null;
  const meaning = meaningText(exercise.meaningLang);
  const large = useLargeText();
  const dir = useDirection();
  const micOff = recorder.permission === 'denied';
  const note = message ?? (recorder.failed ? t(FAILED[recorder.failed]) : null);

  return (
    <View style={styles.container}>
      <ExerciseHeadline>{headline ? t(headline.key, headline.params) : t('lesson.speak.prompt')}</ExerciseHeadline>
      {exercise.prompt ? (
        <PromptScene
          voice={shown ? voice : null}
          who={lineSpeaker(exercise)}
          audio={shown ? model : null}
          // Pleased when the learner rates it good; a near miss is theirs to judge.
          reaction={selfRating === 'good' ? 'cheer' : null}
          onReplay={say ?? undefined}
          below={shown ? undefined : <ShowButton onPress={() => setShown(true)} />}
        >
          {shown ? (
            <Revealed at={fromMemory}>
              <SaidLine onSay={say} playing={model.playing}>
                <Text style={[saidStyle(exercise.prompt), { color: colors.textPrimary }]}>{exercise.prompt}</Text>
              </SaidLine>
            </Revealed>
          ) : null}
          {fromMemory ? (
            <Text style={[shown ? styles.meaning : ENGLISH, meaning.style, { color: shown ? colors.textSecondary : colors.textPrimary }]} accessibilityLanguage={meaning.lang}>
              {exercise.meaning}
            </Text>
          ) : null}
        </PromptScene>
      ) : null}

      {!recorder.supported ? (
        <Text style={[styles.detail, { color: colors.textSecondary }]}>{t('lesson.speak.unavailable')}</Text>
      ) : micOff ? (
        <View style={styles.recordingBox}>
          <Text style={[styles.detail, { color: colors.textSecondary }]}>{t('lesson.speak.micOff')}</Text>
          {recorder.openSettings ? (
            <ClayButton label={t('lesson.speak.openSettings')} icon="gear" variant="outline" tone="primary" onPress={recorder.openSettings} />
          ) : null}
        </View>
      ) : status === 'ready' && !recorder.recording ? (
        <View style={styles.take}>
          <View style={[styles.row, { flexDirection: dir.row }]}>
            {ownAudio.supported ? <TakeTile icon="audio-play" label={t('lesson.speak.playOwn')} onPress={() => ownAudio.play(1)} /> : null}
            <TakeTile icon="microphone" label={t('lesson.speak.reRecord')} disabled={disabled} onPress={record} />
          </View>
          <Text style={[styles.question, { color: colors.textPrimary }]}>{t('lesson.speak.rateQuestion')}</Text>
          <View style={[styles.row, { flexDirection: large ? 'column' : dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('lesson.speak.rateQuestion')}>
            {RATINGS.map(({ rating, label, face }) => (
              <TakeTile key={rating} icon={face} label={t(label)} chosen={selfRating === rating} disabled={disabled} onPress={() => onRate(rating)} />
            ))}
          </View>
        </View>
      ) : (
        <TakeButton recorder={recorder} disabled={disabled} onRecord={record} onStop={finish} />
      )}

      {note ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{note}</Text> : null}
    </View>
  );
}

/** The line fading in above its meaning (`at`), or simply there when it stood there from the start. */
function Revealed({ at, children }: { at: boolean; children: ReactNode }): React.JSX.Element {
  const seen = useEnter(at, 0, duration.base);
  return <Animated.View style={{ opacity: seen }}>{children}</Animated.View>;
}

/**
 * What to do with a take, or how it sounded: a picture over its word, as wide as its neighbours. `chosen` for one of a
 * choice, which with large letters stand one under the other.
 */
function TakeTile({ icon, label, chosen, disabled, onPress }: { icon: IconName; label: string; chosen?: boolean; disabled?: boolean; onPress: () => void }): React.JSX.Element {
  const choice = chosen !== undefined;
  const listed = useLargeText() && choice;
  const dir = useDirection();
  return (
    <Tile
      state={chosen ? 'picked' : 'idle'}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole={choice ? 'radio' : 'button'}
      accessibilityLabel={label}
      selected={chosen}
      style={listed ? styles.whole : styles.tile}
      faceStyle={[styles.face, listed ? [styles.listed, { flexDirection: dir.row }] : choice && styles.level]}
    >
      {(ink) => (
        <>
          <Icon name={icon} size={choice ? 34 : 28} color={ink} grows />
          <Text maxFontSizeMultiplier={listed ? undefined : fontScaleCap.page} style={[styles.word, listed && [styles.beside, dir.text], { color: ink }]}>
            {label}
          </Text>
        </>
      )}
    </Tile>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  meaning: { fontSize: typography.sizes.text, marginTop: spacing.xs },
  detail: { fontSize: typography.sizes.text, textAlign: 'center' },
  recordingBox: { alignItems: 'center', gap: spacing.sm },
  take: { gap: spacing.sm },
  row: { alignItems: 'stretch', gap: spacing.sm },
  tile: { flex: 1 },
  whole: { width: '100%' },
  face: { flexGrow: 1, minHeight: 72, alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm },
  // The faces stand level, whichever has the longer words.
  level: { justifyContent: 'flex-start', paddingVertical: spacing.ms },
  word: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  listed: { gap: spacing.ms, paddingHorizontal: spacing.md },
  beside: { flex: 1, textAlign: undefined },
  question: { fontSize: typography.sizes.text, textAlign: 'center', marginTop: spacing.sm },
});
