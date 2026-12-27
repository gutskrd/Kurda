import { useCallback, useState } from 'react';
import { Alert, Keyboard, Linking, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { VOICE_MAX_SECONDS, voiceLoudness, type VoiceDraft } from '@kurda/shared';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { VoicePlayer } from '../library/VoicePlayer';
import { clock } from '../library/types';
import { discardRecording, useMicRecorder, type MicTake } from '../recording/useMicRecorder';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { showNotice } from '../theme/notice';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { dropPicture, keepPicture } from './drafts';

/**
 * The writer's voice on a post. The microphone among the tools begins a take and puts the keyboard away, so the words
 * can be read aloud; while it runs, the bar shows how long and how loud, with one large button to stop. Then the voice
 * stands over the tools as its readers will see it, to hear or to take off. It goes up only as the post does.
 */

/** Shorter than this is a slip of the finger. */
const LEAST_MS = 1000;
/** The clock turns red for the last of the time there is. */
const SOON_MS = (VOICE_MAX_SECONDS - 10) * 1000;

export interface PostVoiceDesk {
  voice: VoiceDraft | null;
  /** A take is running, being readied or being kept. */
  busy: boolean;
  recording: boolean;
  durationMs: number;
  levels: readonly number[];
  start: () => void;
  stop: () => void;
  remove: () => void;
}

export function usePostVoice(voice: VoiceDraft | null, onVoice: (voice: VoiceDraft | null) => void): PostVoiceDesk {
  const { t } = useI18n();
  const [keeping, setKeeping] = useState(false);
  const before = voice?.localUri ?? null;
  const keep = useCallback(
    async (take: MicTake | null): Promise<void> => {
      if (!take) return Alert.alert(t('recorder.failed'), t('recorder.couldNotSave'));
      const silent = /^0+$/.test(take.bars);
      if (take.durationMs < LEAST_MS || silent) {
        void discardRecording(take.uri);
        return showNotice(t(silent ? 'recorder.silent' : 'composer.voice.short'));
      }
      setKeeping(true);
      const localUri = await keepPicture(take.uri, 'm4a');
      setKeeping(false);
      if (localUri !== take.uri) void discardRecording(take.uri);
      onVoice({ localUri, mediaKey: null, ms: Math.min(take.durationMs, VOICE_MAX_SECONDS * 1000), bars: take.bars });
      // The one before is let go only once this one is safe.
      void dropPicture(before);
    },
    [before, onVoice, t],
  );
  const mic = useMicRecorder({ maxMs: VOICE_MAX_SECONDS * 1000, onStop: (take) => void keep(take) });
  const start = async (): Promise<void> => {
    Keyboard.dismiss();
    const outcome = await mic.start();
    if (outcome === 'denied') {
      Alert.alert(t('recorder.micNeeded'), t('composer.voice.micOff'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('notifications.device.openSettings'), onPress: () => void Linking.openSettings() },
      ]);
    } else if (outcome === 'failed') {
      Alert.alert(t('recorder.failed'), t('recorder.couldNotStart'));
    }
  };
  return {
    voice,
    busy: mic.busy || mic.recording || keeping,
    recording: mic.recording,
    durationMs: mic.durationMs,
    levels: mic.levels,
    start: () => void start(),
    stop: () => {
      haptic('tap');
      void mic.stop();
    },
    remove: () => {
      onVoice(null);
      void dropPicture(before);
    },
  };
}

/** A take running, in the place of the tools. */
export function RecordingBar({ desk }: { desk: Pick<PostVoiceDesk, 'durationMs' | 'levels' | 'stop'> }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const soon = desk.durationMs >= SOON_MS;
  return (
    <View style={styles.bar} testID="composer-recording">
      <View style={[styles.dot, { backgroundColor: colors.danger }]} />
      <Text {...decorative()} maxFontSizeMultiplier={fontScaleCap.page} style={[styles.time, { color: soon ? colors.danger : colors.textPrimary }]} testID="composer-recording-time">
        {digits(clock(desk.durationMs / 1000))}
      </Text>
      <LiveBars levels={desk.levels} ink={colors.textPrimary} />
      <Pressable
        onPress={desk.stop}
        accessibilityRole="button"
        accessibilityLabel={t('lesson.speak.stop')}
        testID="composer-voice-stop"
        style={({ pressed }) => [styles.stop, { backgroundColor: colors.danger }, pressed && heldDim]}
      >
        <Icon name="stop" size={18} color={colors.textOnScrim} />
      </Pressable>
    </View>
  );
}

/** The last moments of the take as bars, the newest at the right end, whatever the language. */
function LiveBars({ levels, ink }: { levels: readonly number[]; ink: string }): React.JSX.Element {
  const [width, setWidth] = useState(0);
  const last = levels.slice(-Math.floor(width / STEP));
  const d = last
    .map((db, i) => {
      const tall = Math.max(0.1, voiceLoudness(db) * (LIVE - THICK));
      return `M${(width - (last.length - i - 0.5) * STEP).toFixed(1)} ${((LIVE - tall) / 2).toFixed(1)}v${tall.toFixed(1)}`;
    })
    .join('');
  return (
    <View style={styles.live} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} {...decorative()}>
      {width > 0 ? (
        <Svg width={width} height={LIVE}>
          <Path d={d || 'M0 0'} stroke={ink} strokeWidth={THICK} strokeLinecap="round" fill="none" />
        </Svg>
      ) : null}
    </View>
  );
}

/** The voice as its readers will see it, with the way to take it off. */
export function VoiceRow({ voice, onRemove }: { voice: VoiceDraft; onRemove: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.row, { flexDirection: dir.row }]} testID="composer-voice">
      <View style={styles.player}>
        <VoicePlayer voice={{ url: voice.localUri, ms: voice.ms, bars: voice.bars }} />
      </View>
      <Pressable
        onPress={onRemove}
        accessibilityRole="button"
        accessibilityLabel={t('recorder.remove')}
        testID="composer-voice-remove"
        style={({ pressed }) => [styles.off, pressed && heldDim]}
      >
        <Icon name="close" size={20} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

const LIVE = 28;
const THICK = 3;
const STEP = 6;

const styles = StyleSheet.create({
  // As tall as the tools it stands in for.
  bar: { height: MIN_TOUCH_TARGET, flexDirection: 'row', alignItems: 'center', gap: spacing.ms, paddingHorizontal: spacing.md },
  dot: { width: 10, height: 10, borderRadius: radii.pill },
  time: { minWidth: 36, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  live: { flex: 1, height: LIVE },
  stop: { width: 40, height: 40, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  row: { alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingBottom: spacing.xs },
  player: { flex: 1 },
  off: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', marginHorizontal: -spacing.sm },
});
