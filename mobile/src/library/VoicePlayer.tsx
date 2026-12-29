import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { VOICE_BARS, type PostVoice } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useListening } from '../recording/audioSession';
import { useAwakeWhile } from '../recording/awake';
import { leaveTurn, takeTurn } from '../recording/oneVoice';
import { Icon } from '../theme/Icon';
import { IconSwap } from '../theme/IconSwap';
import { heldDim } from '../theme/MotionParts';
import { showNotice } from '../theme/notice';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { leaveVoice, onVoiceLeft, takeVoice } from './carriedVoice';
import { clock } from './types';

/**
 * Somebody's voice on a post or a comment: a round button, the voice as bars as loud as it was, and how long it runs.
 * Nothing is fetched until it is pressed, and one plays at a time. A press on the bars goes to that place. It plays on
 * while a post's pages are turned, stops when its screen or its post is left, and goes on where the same post is met
 * next (carriedVoice.ts). Time runs from left to right in every language, as on any player.
 */

/** Its colours: the theme's own when left out, or a page's ink with the paper's colour in the button. */
export interface VoiceLook {
  ink: string;
  glyph: string;
}

/** One that has not begun to play this long after it was pressed cannot be reached. */
const REACHED_MS = 10_000;
/** How often the phone says where it is, and how long the bars take to get there, so they fill without steps. */
const TICK_MS = 100;
/** What a recording from before voices were measured is drawn as. */
const LEVEL = '2'.repeat(VOICE_BARS);
/** The bars still to come, against those already heard. */
const TO_COME = 0.38;

export function VoicePlayer({
  voice,
  look,
  large = false,
  room = Infinity,
  front = true,
}: {
  voice: PostVoice;
  look?: VoiceLook;
  /** All there is on its page: set large, one part under the other. */
  large?: boolean;
  /** The height there is for it set large; in a low one it is drawn smaller. */
  room?: number;
  /** Its page is the one on screen. */
  front?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const awake = useScreenAwake() && front;
  const player = useAudioPlayer(null, { updateInterval: TICK_MS });
  const status = useAudioPlayerStatus(player);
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
  const at = loaded.current && seconds > 0 ? Math.min(1, now / seconds) : 0;

  const stop = useCallback(() => {
    setAsked(false);
    try {
      player.pause();
    } catch {
      // Let go of with its screen.
    }
  }, [player]);
  const play = (second?: number): void => {
    if (!url) return;
    takeTurn(stop);
    if (loaded.current !== url) {
      loaded.current = url;
      player.replace({ uri: url });
    }
    setFrom(second ?? null);
    if (second !== undefined) void player.seekTo(second);
    else if (at >= 0.99) void player.seekTo(0);
    player.play();
    setAsked(true);
  };
  const press = (): void => {
    haptic('tap');
    if (asked) stop();
    else play();
  };

  // Left with its screen while it played, not with its post or with the app.
  const leave = useEffectEvent(() => {
    if (url && asked && front && AppState.currentState !== 'background') leaveVoice(url, now);
  });
  const takeUp = useEffectEvent(() => {
    const second = url && !asked ? takeVoice(url) : null;
    if (second !== null) play(second);
  });
  useEffect(() => {
    if (!awake) {
      leave();
      stop();
      return undefined;
    }
    takeUp();
    return onVoiceLeft(() => takeUp());
  }, [awake, stop]);
  useEffect(
    () => () => {
      leave();
      leaveTurn(stop);
    },
    [stop],
  );
  const { didJustFinish, isLoaded } = status;
  // Some phones forget a place asked for before the sound was there.
  const settle = useEffectEvent(() => {
    if (asked && from !== null && status.currentTime < from - 1) void player.seekTo(from);
  });
  useEffect(() => {
    if (isLoaded) settle();
  }, [isLoaded]);
  useEffect(() => {
    if (!didJustFinish) return;
    stop();
    void player.seekTo(0);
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

  const ink = look?.ink ?? colors.textPrimary;
  const low = room < LARGE_TALL;
  const size = !large ? SMALL : low ? LOW : LARGE;
  const time = digits(clock(asked || at > 0 ? now : seconds));
  const button = (
    <Pressable
      onPress={press}
      disabled={!url}
      accessibilityRole="button"
      accessibilityLabel={!url ? t('picture.held.chip') : asked ? t('voice.pause') : t('voice.play', { time: digits(clock(seconds)) })}
      reachSize={{ width: size.button, height: size.button }}
      testID="voice-play"
      style={({ pressed }) => [styles.button, { width: size.button, height: size.button, backgroundColor: look?.ink ?? colors.primary }, pressed && heldDim]}
    >
      {url ? (
        <IconSwap swapped={asked} from="audio-play" to="audio-pause" size={size.glyph} color={look?.glyph ?? colors.textOnPrimary} />
      ) : (
        <Icon name="clock" size={size.glyph} color={look?.glyph ?? colors.textOnPrimary} />
      )}
    </Pressable>
  );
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
      <VoiceBars bars={voice.bars} at={at} moving={asked} height={size.bars} ink={ink} onWide={(w) => (wide.current = w)} />
    </Pressable>
  );
  const wide = useRef(0);
  const clockLine = (
    <Text
      {...decorative()}
      maxFontSizeMultiplier={fontScaleCap.page}
      style={[styles.time, { color: look?.ink ?? colors.textSecondary }]}
      testID="voice-time"
    >
      {time}
    </Text>
  );
  if (large) {
    return (
      <View style={[styles.large, low && styles.low]} testID="voice">
        {button}
        <View style={styles.wide}>{bars}</View>
        {clockLine}
      </View>
    );
  }
  return (
    <View style={styles.row} testID="voice">
      {button}
      {bars}
      {clockLine}
    </View>
  );
}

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

const SMALL = { button: 40, glyph: 18, bars: 30 };
const LARGE = { button: 88, glyph: 38, bars: 72 };
const LOW = { button: 60, glyph: 26, bars: 48 };
/** What the three parts set large take, with the room between them. */
const LARGE_TALL = LARGE.button + LARGE.bars + 2 * spacing.lg + 24;
/** The height of the strip, for a page that leaves it room. */
export const VOICE_TALL = SMALL.button;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.ms },
  large: { alignItems: 'center', gap: spacing.lg },
  low: { gap: spacing.ms },
  wide: { alignSelf: 'stretch', flexDirection: 'row' },
  button: { borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  bars: { flex: 1 },
  heard: { position: 'absolute', top: 0, bottom: 0, left: 0, overflow: 'hidden' },
  time: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
