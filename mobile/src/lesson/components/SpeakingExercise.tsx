import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../theme/Text';
import { spacing, typography } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeProvider';
import { ClayButton } from '../../theme/glass';
import { haptic } from '../../feedback/haptics';
import { recordingRejection, type Take } from '../recording';
import type { Exercise, SelfRating } from '../types';
import { useAudio } from '../useAudio';
import { useAutoplayOnce } from '../useAutoplay';
import { autoplayOn } from '../../feedback/autoplayPref';
import { useRecorder } from '../useRecorder';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../i18n/translations';
import { knownVoice } from '../../characters/SpeakingCharacter';
import { askHeadline, lineSpeaker } from '../asks';
import { SaidLine } from './AskParts';
import { ExerciseHeadline } from './ExerciseHeadline';
import { PromptScene, saidStyle } from './SpeechBubble';
import { TakeButton } from './TakeButton';

interface Props {
  exercise: Exercise;
  /** Reports whether there is a take to rate (it stays on the device). */
  onSetRecorded: (recorded: boolean) => void;
  /** The learner's own rating of the recording, once given. */
  selfRating: SelfRating | null;
  onRate: (rating: SelfRating | null) => void;
  disabled: boolean;
}

const RATINGS: Array<{ rating: SelfRating; label: TranslationKey }> = [
  { rating: 'good', label: 'lesson.speak.rateGood' },
  { rating: 'close', label: 'lesson.speak.rateClose' },
  { rating: 'retry', label: 'lesson.speak.rateRetry' },
];

const FAILED: Record<'start' | 'save', TranslationKey> = {
  start: 'recorder.couldNotStart',
  save: 'recorder.couldNotSave',
};

/**
 * Speaking: record, hear it beside the native speaker, and rate how close it was ("Sounded right / Close / Try
 * again"). The server cannot judge a recording, so the rating is what is submitted, and the take never leaves the
 * phone, since storing learners' voices would serve no purpose.
 *
 * The microphone is requested at the first press of record. If refused, the exercise says so and offers the
 * phone's settings, and "Can't speak now" in the footer skips speaking without a mistake. A 'repeat' item is headed
 * "Repeat after Hamo" (whoever says its recording), or "Say it aloud" when nobody does.
 */
export function SpeakingExercise({ exercise, onSetRecorded, selfRating, onRate, disabled }: Props) {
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
  useAutoplayOnce(model, autoplayOn());
  // Who says the native model, when an editor chose someone.
  const voice = knownVoice(exercise.modelAudioVoice);
  const headline = askHeadline(exercise, { lang: locale });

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

  const say = (): void => model.play(1);
  const micOff = recorder.permission === 'denied';
  const note = message ?? (recorder.failed ? t(FAILED[recorder.failed]) : null);

  return (
    <View style={styles.container}>
      <ExerciseHeadline>{headline ? t(headline.key, headline.params) : t('lesson.speak.prompt')}</ExerciseHeadline>
      {exercise.prompt ? (
        <PromptScene
          voice={voice}
          who={lineSpeaker(exercise)}
          audio={model}
          // Pleased when the learner rates it good; a near miss is theirs to judge.
          reaction={selfRating === 'good' ? 'cheer' : null}
          onReplay={model.supported ? say : undefined}
        >
          <SaidLine onSay={model.supported ? say : null} playing={model.playing}>
            <Text style={[saidStyle(exercise.prompt), { color: colors.textPrimary }]}>{exercise.prompt}</Text>
          </SaidLine>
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
        <View style={styles.recordingBox}>
          <View style={styles.row}>
            {ownAudio.supported ? (
              <ClayButton label={t('lesson.speak.playOwn')} icon="audio-play" variant="outline" tone="primary" onPress={() => ownAudio.play(1)} />
            ) : null}
            <ClayButton label={t('lesson.speak.reRecord')} icon="microphone" variant="outline" disabled={disabled} onPress={record} />
          </View>
          <Text style={[styles.detail, { color: colors.textPrimary }]}>{t('lesson.speak.rateQuestion')}</Text>
          <View style={styles.row}>
            {RATINGS.map(({ rating, label }) => (
              <ClayButton
                key={rating}
                label={t(label)}
                icon={selfRating === rating ? 'check' : undefined}
                tone={selfRating === rating ? 'primary' : 'neutral'}
                disabled={disabled}
                onPress={() => onRate(rating)}
              />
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

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  detail: { fontSize: typography.sizes.text, textAlign: 'center' },
  recordingBox: { alignItems: 'center', gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
});
