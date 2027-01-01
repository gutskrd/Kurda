import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { AudioStatus } from 'expo-audio';
import { VOICE_BARS, type PostVoice } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useListening } from '../recording/audioSession';
import { useAwakeWhile } from '../recording/awake';
import { useLatePlayer, useStatusOf } from '../recording/latePlayer';
import { leaveTurn, takeTurn } from '../recording/oneVoice';
import { Icon } from '../theme/Icon';
import { IconSwap } from '../theme/IconSwap';
import { heldDim } from '../theme/MotionParts';
import { showNotice } from '../theme/notice';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { clock } from './types';
import { useMeasured } from '../theme/useLastWhile';

/**
 * A voice as a note: on a comment, and a take before it is sent. A round button, the voice as bars as loud as it was, and
 * how long it runs. Nothing is fetched until it is pressed, one plays at a time, and it stops when its screen is left. A
 * press on the bars goes to that place. Time runs from left to right in every language, as on any player. The voice of a
 * post is heard and seen otherwise (feed/voice/VoiceFace.tsx).
 */

/** One that has not begun to play this long after it was pressed cannot be reached. */
const REACHED_MS = 10_000;
/** How often the phone says where it is, and how long the bars take to get there, so they fill without steps. */
const TICK_MS = 100;
/** Before it was played at all. */
const SILENT = { playing: false, isLoaded: false, currentTime: 0, duration: 0, didJustFinish: false };
/** What a recording from before voices were measured is drawn as. */
const LEVEL = '2'.repeat(VOICE_BARS);
/** The bars still to come, against those already heard. */
const TO_COME = 0.38;

export function VoicePlayer({ voice }: { voice: PostVoice }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const awake = useScreenAwake();
  const { player, ready, pause } = useLatePlayer(TICK_MS);
  const [status, setStatus] = useState<Pick<AudioStatus, 'playing' | 'isLoaded' | 'currentTime' | 'duration' | 'didJustFinish'>>(SILENT);
  useStatusOf(player, setStatus);
  // Pressed and not stopped since, whether or not the first of it has come.
  const [asked, setAsked] = useState(false);
  useListening(asked);
  useAwakeWhile(asked);
  const loaded = useRef<string | null>(null);
  const { url } = voice;
  const seconds = voice.ms > 0 ? voice.ms / 1000 : status.duration || 0;
  // Where it is to begin, until it has.
  const [from, setFrom] = useState<number | null>(null);
  const now = asked && !status.playing && from !== null ? from : status.currentTime;
  const here = useMeasured(() => loaded.current !== null);
  const at = here && seconds > 0 ? Math.min(1, now / seconds) : 0;

  const stop = useCallback(() => {
    setAsked(false);
    pause();
  }, [pause]);
  const play = (second?: number): void => {
    if (!url) return;
    takeTurn(stop);
    const sound = ready();
    if (loaded.current !== url) {
      loaded.current = url;
      sound.replace({ uri: url });
    }
    setFrom(second ?? null);
    if (second !== undefined) void sound.seekTo(second);
    else if (at >= 0.99) void sound.seekTo(0);
    sound.play();
    setAsked(true);
  };
  const press = (): void => {
    haptic('tap');
    if (asked) stop();
    else play();
  };

  useEffect(() => {
    if (!awake) stop();
  }, [awake, stop]);
  useEffect(() => () => leaveTurn(stop), [stop]);
  const { didJustFinish, isLoaded } = status;
  // Some phones forget a place asked for before the sound was there.
  const settle = useEffectEvent(() => {
    if (asked && from !== null && status.currentTime < from - 1) void player?.seekTo(from);
  });
  useEffect(() => {
    if (isLoaded) settle();
  }, [isLoaded]);
  useEffect(() => {
    if (!didJustFinish) return;
    stop();
    void player?.seekTo(0);
  }, [didJustFinish, player, stop]);
  useEffect(() => {
    if (!asked || isLoaded) return undefined;
    const timer = setTimeout(() => {
      stop();
      loaded.current = null;
      showNotice(t('games.hear.cantPlay'));
    }, REACHED_MS);
    return () => clearTimeout(timer);
  }, [asked, isLoaded, stop, t]);

  const time = digits(clock(asked || at > 0 ? now : seconds));
  const button = (
    <Pressable
      onPress={press}
      disabled={!url}
      accessibilityRole="button"
      accessibilityLabel={!url ? t('picture.held.chip') : asked ? t('voice.pause') : t('voice.play', { time: digits(clock(seconds)) })}
      reachSize={{ width: BUTTON, height: BUTTON }}
      testID="voice-play"
      style={({ pressed }) => [styles.button, { backgroundColor: colors.primary }, pressed && heldDim]}
    >
      {url ? (
        <IconSwap swapped={asked} from="audio-play" to="audio-pause" size={GLYPH} color={colors.textOnPrimary} />
      ) : (
        <Icon name="clock" size={GLYPH} color={colors.textOnPrimary} />
      )}
    </Pressable>
  );
  const wide = useRef(0);
  const bars = (
    <Pressable
      onPress={(e) => {
        const { locationX } = e.nativeEvent;
        if (wide.current > 0) play(seconds * Math.min(1, Math.max(0, locationX / wide.current)));
      }}
      disabled={!url}
      reach="open"
      style={styles.bars}
      {...decorative()}
      testID="voice-bars"
    >
      <VoiceBars bars={voice.bars} at={at} moving={asked} height={BARS} ink={colors.textPrimary} onWide={(w) => (wide.current = w)} />
    </Pressable>
  );
  const clockLine = (
    <Text
      {...decorative()}
      maxFontSizeMultiplier={fontScaleCap.page}
      style={[styles.time, { color: colors.textSecondary }]}
      testID="voice-time"
    >
      {time}
    </Text>
  );
  return (
    <View style={styles.row} testID="voice">
      {button}
      {bars}
      {clockLine}
    </View>
  );
}

/** A comment's voice, for a thread (comments/CommentList.tsx): the same function each time, so nothing is drawn again for it. */
export const commentVoice = (voice: PostVoice): React.JSX.Element => <VoicePlayer voice={voice} />;

/** The bars, those already heard drawn whole over the rest. */
export function VoiceBars({ bars, at, moving, height, ink, onWide }: { bars: string; at: number; moving: boolean; height: number; ink: string; onWide: (width: number) => void }): React.JSX.Element {
  const [width, setWidth] = useState(0);
  const path = useMemo(() => barsPath(bars || LEVEL, width, height), [bars, width, height]);
  const [heard] = useState(() => new Animated.Value(at));
  useEffect(() => {
    if (!moving) {
      heard.setValue(at);
      return undefined;
    }
    const run = Animated.timing(heard, { toValue: at, duration: TICK_MS * 1.2, easing: Easing.linear, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [at, moving, heard]);
  const art = (
    <Svg width={width} height={height}>
      <Path d={path.d} stroke={ink} strokeWidth={path.thick} strokeLinecap="round" fill="none" />
    </Svg>
  );
  // The heard part is a window over the same bars that opens as they are heard: it moves one way and they the other.
  const shift = heard.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] });
  const back = heard.interpolate({ inputRange: [0, 1], outputRange: [width, 0] });
  return (
    <View
      style={{ height, overflow: 'hidden' }}
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        setWidth(w);
        onWide(w);
      }}
    >
      {width > 0 ? (
        <>
          <View style={{ opacity: TO_COME }}>{art}</View>
          <Animated.View style={[styles.heard, { width, transform: [{ translateX: shift }] }]}>
            <Animated.View style={{ transform: [{ translateX: back }] }}>{art}</Animated.View>
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

/** One upright round-ended line for each bar, standing on the middle. */
export function barsPath(bars: string, width: number, height: number): { d: string; thick: number } {
  const step = width / Math.max(1, bars.length);
  const thick = Math.min(5, step * 0.56);
  const most = Math.max(0, height - thick);
  const d = [...bars]
    .map((digit, i) => {
      const x = (step * (i + 0.5)).toFixed(1);
      const tall = Math.max(0.1, (Number(digit) / 9) * most);
      return `M${x} ${((height - tall) / 2).toFixed(1)}v${tall.toFixed(1)}`;
    })
    .join('');
  return { d, thick };
}

const BUTTON = 40;
const GLYPH = 18;
const BARS = 30;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.ms },
  button: { width: BUTTON, height: BUTTON, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  bars: { flex: 1 },
  heard: { position: 'absolute', top: 0, bottom: 0, left: 0, overflow: 'hidden' },
  time: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
