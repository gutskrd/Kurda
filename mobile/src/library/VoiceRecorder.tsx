import { useCallback, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Alert } from '../theme/Alert';
import { showNotice } from '../theme/notice';
import { Text } from '../theme/Text';
import { PressAtOnce, Pressable } from '../theme/Pressable';
import { PressableScale, heldDim } from '../theme/MotionParts';
import { radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from '../theme/Icon';
import { VoicePlayer } from './VoicePlayer';
import { clock } from './types';
import { useI18n } from '../i18n/I18nContext';
import { VOICE_MAX_SECONDS, type PostVoice } from '@kurda/shared';
import { useMicRecorder, type MicTake } from '../recording/useMicRecorder';
import { useDirection } from '../reports/direction';

/** A voice note beside a written answer: the microphone to press, and what it recorded or is recording. */
export interface VoiceNote {
  recording: boolean;
  /** The microphone, for the place Send takes once there is something to send. */
  button: ReactNode;
  /** The running recording, which a tap stops, or the kept note to hear or take away; null before. */
  note: ReactNode;
}

/**
 * Record a voice note: ask for the microphone, record (stopping at `VOICE_MAX_SECONDS` or when the app leaves the
 * foreground), hear it with the shared VoicePlayer, then keep or re-record. Reports the take, played from its file,
 * through `onChange` (null when cleared); the parent uploads it via /media/voice. The microphone itself is
 * useMicRecorder, shared with speaking exercises.
 */
export function useVoiceNote({ value, onChange }: { value: PostVoice | null; onChange: (voice: PostVoice | null) => void }): VoiceNote {
  const { colors } = useTheme();
  const dir = useDirection();
  const { t, digits } = useI18n();

  const keep = useCallback(
    (take: MicTake | null) => {
      if (take) onChange({ url: take.uri, ms: take.durationMs, bars: take.bars });
      else showNotice(t('recorder.couldNotSave'));
    },
    [onChange, t],
  );
  const mic = useMicRecorder({ maxMs: VOICE_MAX_SECONDS * 1000, onStop: keep });
  const { start: begin } = mic;

  const start = useCallback(async () => {
    const outcome = await begin();
    if (outcome === 'denied') Alert.alert(t('recorder.micNeeded'), t('recorder.micHelp'));
    else if (outcome === 'failed') showNotice(t('recorder.couldNotStart'));
  }, [begin, t]);

  const button = (
    // Beside the keyboard, where nothing scrolls under it.
    <PressAtOnce>
      <Pressable
        onPress={() => void start()}
        disabled={mic.busy}
        accessibilityRole="button"
        accessibilityLabel={t('recorder.startNote')}
        accessibilityState={{ disabled: mic.busy }}
        style={({ pressed }) => [styles.mic, (pressed || mic.busy) && heldDim]}
        testID="voice-start"
      >
        <Icon name="microphone" size={22} color={colors.textPrimary} />
      </Pressable>
    </PressAtOnce>
  );

  const note = value ? (
    <View style={[styles.row, { flexDirection: dir.row }]}>
      <View style={styles.player}>
        <VoicePlayer voice={value} />
      </View>
      <Pressable
        onPress={() => onChange(null)}
        // One 18-point line of words beside the player, caught at 48 and a little past its ends.
        reach="open"
        reachSize={WORD}
        accessibilityRole="button"
        accessibilityLabel={t('recorder.remove')}
        style={({ pressed }) => pressed && heldDim}
      >
        <Text style={[styles.action, { color: colors.danger }]}>{t('common.remove')}</Text>
      </Pressable>
    </View>
  ) : mic.recording ? (
    <PressableScale
      onPress={() => void mic.stop()}
      style={[styles.running, { flexDirection: dir.row, backgroundColor: colors.dangerFill }]}
      accessibilityRole="button"
      accessibilityLabel={t('lesson.speak.stop')}
    >
      <View style={[styles.dot, { backgroundColor: colors.danger }]} />
      <Text style={[styles.runningText, { color: colors.danger }]}>{t('recorder.recording', { time: digits(clock(mic.durationMs / 1000)) })}</Text>
    </PressableScale>
  ) : null;

  return { recording: mic.recording, button, note };
}

/** A line of small words is about 18 points tall. */
const WORD = { height: 18 };

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  player: { flex: 1 },
  action: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  mic: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  // As tall as the comment box it stands in for while it runs.
  running: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: 48, borderRadius: radii.lg, paddingHorizontal: spacing.md },
  runningText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  dot: { width: 10, height: 10, borderRadius: radii.pill },
});
