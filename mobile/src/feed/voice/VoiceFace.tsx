import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { PostVoice } from '@kurda/shared';
import { decorative } from '../../a11y/a11y';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { useI18n } from '../../i18n/I18nContext';
import { outOf } from '../../i18n/format';
import { clock as clockOf } from '../../library/types';
import { Avatar } from '../../profile/Avatar';
import { useDirection } from '../../reports/direction';
import { timing } from '../../theme/animate';
import { Icon, type IconName } from '../../theme/Icon';
import { heldDim } from '../../theme/MotionParts';
import { duration } from '../../theme/motion';
import { Pressable } from '../../theme/Pressable';
import { Text } from '../../theme/Text';
import { fitted, fontScaleCap, radii, spacing, typography } from '../../theme/tokens';
import { loudness } from './loudness';
import { usePostVoice, type HeardVoice, type VoicePlace } from './usePostVoice';

/**
 * The voice of a post as its reader sees it: where it is the whole post, its writer's own picture that speaks, and
 * elsewhere a small loudspeaker over their name, each with how far it has come of how long it runs. A soft round behind it swells with the voice, and the line round it fills
 * as the voice is heard. Both run on the phone's own thread from one clock, set right only when it drifts.
 */

/** The page's ink, and the paper's colour for what stands on it. */
export interface VoiceLook {
  ink: string;
  glyph: string;
}

/** The writer's picture, large, with the loudspeaker at its corner. */
export function VoiceFace({
  voice,
  name,
  photoUrl,
  look,
  room,
  ...place
}: VoicePlace & { voice: PostVoice; name: string; photoUrl: string | null; look: VoiceLook; room: number }): React.JSX.Element {
  const heard = usePostVoice(voice, place);
  const dir = useDirection();
  const face = Math.round(Math.max(LEAST_FACE, Math.min(MOST_FACE, (room - TIME_TALL) / 1.6)));
  const ring = face + 2 * (LINE + ROUND_FACE);
  const said = useSaid(voice, heard);
  return (
    <View style={[styles.middle, { gap: Math.round(ring * SWELL_FACE * 0.5) + spacing.sm }]} testID="voice">
      <Pressable
        onPress={heard.press}
        disabled={!voice.url}
        accessibilityRole="button"
        accessibilityLabel={said}
        testID="voice-play"
        style={({ pressed }) => [styles.middle, { width: ring, height: ring }, pressed && heldDim]}
      >
        <Speaking voice={voice} heard={heard} size={ring} line={LINE} ink={look.ink} rest={face / ring} swell={SWELL_FACE} />
        <View {...decorative()}>
          <Avatar name={name} size={face} photoUrl={photoUrl} />
        </View>
        <View style={[styles.mark, { backgroundColor: look.ink, borderColor: look.glyph }, dir.rtl ? { left: MARK_IN } : { right: MARK_IN }]}>
          <Icon name={signOf(voice, heard)} size={22} color={look.glyph} />
        </View>
      </Pressable>
      <Time heard={heard} ink={look.ink} />
    </View>
  );
}

/** A loudspeaker in a line of its own, VOICE_TALL high. */
export function VoiceButton({ voice, look, ...place }: VoicePlace & { voice: PostVoice; look: VoiceLook }): React.JSX.Element {
  const dir = useDirection();
  const heard = usePostVoice(voice, place);
  return (
    <Pressable
      onPress={heard.press}
      disabled={!voice.url}
      accessibilityRole="button"
      accessibilityLabel={useSaid(voice, heard)}
      testID="voice-play"
      style={({ pressed }) => [styles.beside, dir.rtl && styles.end, { flexDirection: dir.row }, pressed && heldDim]}
    >
      <View style={[styles.middle, styles.button]}>
        <Speaking voice={voice} heard={heard} size={BUTTON} line={2} ink={look.ink} rest={DISC / BUTTON} swell={0.38} />
        <View style={[styles.middle, styles.disc, { backgroundColor: look.ink }]}>
          <Icon name={signOf(voice, heard)} size={17} color={look.glyph} />
        </View>
      </View>
      <Time heard={heard} ink={look.ink} />
    </Pressable>
  );
}

/** How far it has come, of how long it runs. The button's name says the length to a screen reader. */
function Time({ heard, ink }: { heard: HeardVoice; ink: string }): React.JSX.Element {
  const { digits } = useI18n();
  return (
    <Text style={[styles.time, { color: ink }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.heading} {...decorative()} testID="voice-time">
      {outOf(digits(clockOf(heard.second)), digits(clockOf(heard.seconds)))}
    </Text>
  );
}

/** What stands on the loudspeaker: sounding, kept quiet, waiting for somebody of the team, or there to be played. */
const signOf = (voice: PostVoice, heard: HeardVoice): IconName => (!voice.url ? 'clock' : heard.on ? 'speaker-high' : heard.off ? 'mute' : 'audio-play');

function useSaid(voice: PostVoice, heard: HeardVoice): string {
  const { t, digits } = useI18n();
  if (!voice.url) return t('picture.held.chip');
  return heard.on ? t('voice.pause') : t('voice.play', { time: digits(clockOf(heard.seconds)) });
}

/** Further off than this from where the voice is, the clock is set right. */
const DRIFT = 0.6;

/** The round that swells and the line that fills. */
function Speaking({
  voice,
  heard,
  size,
  line,
  ink,
  rest,
  swell,
}: {
  voice: PostVoice;
  heard: HeardVoice;
  size: number;
  line: number;
  ink: string;
  /** The part of the size that what lies on it covers: silent, the rounds are hidden behind that. */
  rest: number;
  /** How far past the line the outer round goes where the voice is loudest. */
  swell: number;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const { sounding, second, seconds } = heard;
  const [clock] = useState(() => new Animated.Value(0));
  const [alive] = useState(() => new Animated.Value(0));
  const runs = useRef<{ from: number; at: number } | null>(null);
  useEffect(() => {
    if (!sounding || seconds <= 0) {
      runs.current = null;
      clock.setValue(second);
      return;
    }
    const due = runs.current ? runs.current.from + (Date.now() - runs.current.at) / 1000 : null;
    if (due !== null && Math.abs(due - second) < DRIFT) return;
    runs.current = { from: second, at: Date.now() };
    clock.setValue(second);
    Animated.timing(clock, { toValue: seconds, duration: Math.max(0, seconds - second) * 1000, easing: Easing.linear, useNativeDriver: true }).start();
  }, [sounding, second, seconds, clock]);
  useEffect(() => {
    const run = timing(alive, sounding ? 1 : 0, duration.base);
    run.start();
    return () => run.stop();
  }, [sounding, alive]);
  useEffect(() => () => clock.stopAnimation(), [clock]);

  const round = useMemo(() => {
    const { at, loud } = loudness(voice.bars, seconds);
    const level = Animated.multiply(clock.interpolate({ inputRange: at, outputRange: reduce ? at.map(() => 0.4) : loud, extrapolate: 'clamp' }), alive);
    const grown = (by: number) => ({ transform: [{ scale: level.interpolate({ inputRange: [0, 1], outputRange: [rest, 1 + by] }) }] });
    return { near: grown(swell / 3), far: grown(swell) };
  }, [voice.bars, seconds, clock, alive, reduce, rest, swell]);
  const halves = useMemo(() => {
    const whole = Math.max(1, seconds);
    const turned = (from: number, to: number) => ({
      // Not there before its turn, or a hair of it shows at the edge it comes from.
      opacity: clock.interpolate({ inputRange: [from * whole, from * whole + 0.05], outputRange: [0, 1], extrapolate: 'clamp' }),
      transform: [{ rotate: clock.interpolate({ inputRange: [from * whole, to * whole], outputRange: ['0deg', '180deg'], extrapolate: 'clamp' }) }],
    });
    return { first: turned(0, 0.5), second: turned(0.5, 1) };
  }, [clock, seconds]);

  const half = size / 2;
  const arc = (way: 0 | 1): React.JSX.Element => (
    <Svg width={size} height={size}>
      <Path d={`M${half} ${line / 2}A${half - line / 2} ${half - line / 2} 0 0 ${way} ${half} ${size - line / 2}`} stroke={ink} strokeWidth={line} fill="none" />
    </Svg>
  );
  const disc = { width: size, height: size, borderRadius: half, backgroundColor: ink };
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" {...decorative()} testID="voice-speaking">
      <Animated.View style={[styles.over, disc, styles.far, round.far]} />
      <Animated.View style={[styles.over, disc, styles.near, round.near]} />
      {/* The line: each half turns out from behind the middle, the right one first. */}
      <View style={[styles.over, styles.whole]}>
        {arc(0)}
        <View style={styles.over}>{arc(1)}</View>
      </View>
      <View style={[styles.over, styles.window, { left: half, width: half, height: size }]}>
        <Animated.View style={[styles.over, { left: -half, width: size, height: size }, halves.first]}>{arc(0)}</Animated.View>
      </View>
      <View style={[styles.over, styles.window, { width: half, height: size }]}>
        <Animated.View style={[styles.over, { width: size, height: size }, halves.second]}>{arc(1)}</Animated.View>
      </View>
    </View>
  );
}

const LEAST_FACE = 72;
const MOST_FACE = 168;
/** The line under the picture, with the round's room over it. */
const TIME_TALL = 56;
const SWELL_FACE = 0.32;
/** The line round the picture, and the air between them. */
const LINE = 4;
const ROUND_FACE = 6;
/** Its corner mark, a little inside the line. */
const MARK = 44;
const MARK_IN = 2;
const BUTTON = 40;
export const VOICE_TALL = BUTTON;
const TIME = 0.88;
const DISC = 30;

const styles = StyleSheet.create({
  middle: { alignItems: 'center', justifyContent: 'center' },
  beside: { alignSelf: 'flex-start', alignItems: 'center', gap: spacing.sm + 2 },
  end: { alignSelf: 'flex-end' },
  button: { width: BUTTON, height: BUTTON },
  time: { fontSize: fitted(typography.sizes.text, TIME), lineHeight: 20, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  disc: { width: DISC, height: DISC, borderRadius: radii.pill },
  mark: { position: 'absolute', bottom: MARK_IN, width: MARK, height: MARK, borderRadius: radii.pill, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  over: { position: 'absolute', top: 0, left: 0 },
  near: { opacity: 0.14 },
  far: { opacity: 0.1 },
  whole: { opacity: 0.2 },
  window: { overflow: 'hidden' },
});
