import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../theme/Text';
import { Pressable } from '../../theme/Pressable';
import { tileAnswer } from '@kurda/shared';
import { radii, spacing, typography } from '../../theme/tokens';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import { useTheme } from '../../theme/ThemeProvider';
import { useShortPhone } from '../shortPhone';
import type { Exercise } from '../types';
import type { PlaybackClock } from '../../characters/voice';
import { useAudio } from '../useAudio';
import { useAutoplayOnce } from '../useAutoplay';
import { useI18n } from '../../i18n/I18nContext';
import { useDirection } from '../../reports/direction';
import { knownVoice } from '../../characters/SpeakingCharacter';
import { lineSpeaker } from '../asks';
import { useAnswerMode } from '../answerModePref';
import { ExerciseHeadline } from './ExerciseHeadline';
import { KurdishAnswerInput } from './KurdishAnswerInput';
import { PlayDisc } from './ModelButton';
import { PromptScene } from './SpeechBubble';
import { SlowButton } from './AskParts';
import { AnswerModeSwitch, WordBank } from './WordBank';
import { pressedDim } from '../../theme/motion';

interface Props {
  exercise: Exercise;
  text: string;
  onChangeText: (text: string) => void;
  disabled: boolean;
  /** The course's variety of Kurdish, for the key bar. */
  dialect?: string | null;
  /** How the answer was graded, once it has been. */
  verdict?: 'right' | 'wrong' | null;
}

/**
 * Listen and give back what you heard. The speaker stands beside a bubble with the play mark and a waveform that
 * lights up as the clip plays; tapping the bubble replays it, and "Slow" (`SlowButton`) plays it at 0.75×. The clip
 * is the question, so it plays by itself a beat after the exercise appears, as on the website. "Can't listen now"
 * sits in the footer beside Check. With word tiles the answer is built from them, unless this device prefers
 * typing; otherwise it is typed with the Kurdish key bar.
 */
export function ListeningExercise({ exercise, text, onChangeText, disabled, dialect, verdict = null }: Props) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const short = useShortPhone();
  const dir = useDirection();
  const audio = useAudio(exercise.audioUrl);
  const voice = knownVoice(exercise.audioVoice);
  const bank = exercise.bank && exercise.bank.length > 0 ? exercise.bank : null;
  const [mode, setMode] = useAnswerMode();
  const tiles = !!bank && mode === 'tiles';
  const [placed, setPlaced] = useState<number[]>([]);
  // Playing slowly, so "Slow" is lit meanwhile.
  const [slow, setSlow] = useState(false);

  // The clip is the question, so it plays once by itself as the exercise appears, whatever Settings says.
  const { playing } = audio;
  useAutoplayOnce(audio, !disabled);
  useEffect(() => {
    if (!playing) setSlow(false);
  }, [playing]);

  // A clip that did not load says so and can be fetched again; "Can't listen now" in the footer is the way past it.
  const cannotPlay = !audio.supported || audio.error;

  // Back on the tiles, the answer is what they say again: only when the answer mode changes, since laying a tile
  // updates it by itself.
  const retell = useEffectEvent(() => {
    if (bank) onChangeText(tileAnswer(bank, placed));
  });
  useEffect(() => {
    if (tiles) retell();
  }, [tiles]);

  const lay = (next: number[]): void => {
    setPlaced(next);
    if (bank) onChangeText(tileAnswer(bank, next));
  };

  const playable = !disabled && !cannotPlay;
  const atSpeed = (): void => {
    setSlow(false);
    audio.play(1);
  };
  const slowly = (): void => {
    setSlow(true);
    audio.play(0.75);
  };
  return (
    <View style={[styles.container, short && styles.closer]}>
      <ExerciseHeadline>{t(tiles ? 'lesson.listen.tapPrompt' : 'lesson.listen.prompt')}</ExerciseHeadline>

      <PromptScene
        voice={voice}
        who={lineSpeaker(exercise)}
        audio={audio}
        reaction={verdict === 'right' ? 'cheer' : verdict === 'wrong' ? 'hmm' : null}
        onReplay={playable ? atSpeed : undefined}
        bubble={playable ? { onPress: atSpeed, label: t('lesson.listen.play') } : null}
        below={
          audio.error ? (
            <View style={[styles.failed, { flexDirection: dir.row }]} accessibilityLiveRegion="polite">
              <Text style={[styles.failedText, dir.text, { color: colors.textSecondary }]}>{t('lesson.listen.failed')}</Text>
              <Pressable
                onPress={audio.reload}
                accessibilityRole="button"
                style={({ pressed }) => [styles.slow, pressed && styles.pressed]}
              >
                <Text style={[styles.slowText, { color: colors.textPrimary }]}>{t('common.retry')}</Text>
              </Pressable>
            </View>
          ) : exercise.ask ? (
            <SlowButton onPress={slowly} disabled={!playable} lit={slow && audio.playing} />
          ) : (
            <Pressable
              onPress={() => audio.play(0.75)}
              disabled={!playable}
              accessibilityRole="button"
              accessibilityLabel={t('lesson.listen.playSlow')}
              accessibilityState={{ disabled: !playable }}
              style={({ pressed }) => [styles.slow, (pressed || !playable) && styles.pressed]}
            >
              <Text style={[styles.slowText, { color: colors.textPrimary }]}>{t('lesson.listen.slow')}</Text>
            </Pressable>
          )
        }
      >
        <View style={[styles.clip, { flexDirection: dir.row }]}>
          {/* The play mark at the bubble's start, with the clip's waveform after it. */}
          <PlayDisc size={36} playing={audio.playing && !slow} />
          <Waveform clock={audio.clock} playing={audio.playing} />
        </View>
      </PromptScene>

      {exercise.prompt ? <Text style={[styles.prompt, dir.free, { color: colors.textSecondary }]}>{exercise.prompt}</Text> : null}

      {tiles && bank ? (
        <WordBank bank={bank} placed={placed} onChange={lay} disabled={disabled} verdict={verdict} lineLabel={t('lesson.listen.answerLabel')} />
      ) : (
        <KurdishAnswerInput
          text={text}
          onChangeText={onChangeText}
          dialect={dialect}
          disabled={disabled}
          verdict={verdict}
          placeholder={t('lesson.listen.placeholder')}
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, disabled && styles.dim]}
          accessibilityLabel={t('lesson.listen.answerLabel')}
        />
      )}
      {bank && !disabled ? <AnswerModeSwitch mode={mode} onChange={setMode} end={dir.rtl ? 'left' : 'right'} /> : null}
    </View>
  );
}

/** The waveform's bars as fractions of its height: a fixed shape, the same for every clip. */
const BARS = [0.25, 0.4, 0.6, 0.35, 0.8, 1, 0.55, 0.75, 0.4, 0.9, 0.65, 0.3, 0.7, 0.95, 0.5, 0.35, 0.6, 0.25];

/**
 * The clip's waveform: bars light gold along the clip as it plays, read from the player each frame, and rest in ink.
 * Colour only, so it is the same under Reduce Motion.
 */
function Waveform({ clock, playing }: { clock: PlaybackClock | null; playing: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const [lit, setLit] = useState(-1);
  useEffect(() => {
    if (!playing || !clock) {
      setLit(-1);
      return;
    }
    let frame: number | null = null;
    const tick = (): void => {
      const share = clock.duration > 0 ? clock.currentTime / clock.duration : 0;
      setLit(Math.floor(share * BARS.length));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [playing, clock]);
  return (
    <View style={styles.wave} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="listening-waveform">
      {BARS.map((h, i) => (
        <View
          key={i}
          style={[
            styles.bar,
            { height: Math.max(4, h * WAVE), backgroundColor: !playing ? colors.primary : i <= lit ? colors.goldText : colors.textSecondary },
          ]}
        />
      ))}
    </View>
  );
}

/** The waveform's height. */
const WAVE = 30;

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  closer: { gap: spacing.md },
  clip: { alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH_TARGET },
  wave: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: WAVE },
  bar: { width: 3, borderRadius: radii.pill },
  slow: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.sm },
  failed: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  failedText: { fontSize: typography.sizes.text },
  slowText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, letterSpacing: 0.4 },
  pressed: { opacity: pressedDim },
  prompt: { fontSize: typography.sizes.text },
  // The field's card, edge and face match the answer box (KurdishAnswerInput).
  input: { minHeight: MIN_TOUCH_TARGET, paddingVertical: spacing.md, paddingHorizontal: spacing.md },
  dim: { opacity: 0.4 },
});
