import { useRef } from 'react';
import { ActivityIndicator, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { PressableScale, heldDim } from '../theme/MotionParts';
import { MIN_REACH, MIN_TOUCH_TARGET } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import { clockText, trackAt, trackLength, type NarrationItem, type NarrationState, type Narrator } from './narration';
import { nextRate, type NarrationRate } from './prefs';
import { useNarrationPosition } from './useNarration';
import { IconSwap } from '../theme/IconSwap';

/** How far a screen reader's step along the line seeks. */
const SEEK_STEP_MS = 10_000;

/**
 * The track time a tap on the line names, as a share of the whole story, clamped. Computed from page coordinates,
 * not the touched view's own: a tap on the knob would measure from the knob, and the web build has lost the line
 * by the time the press ends.
 */
export function lineTime(pageX: number, lineLeft: number, lineWidth: number, total: number): number | null {
  if (!Number.isFinite(pageX) || lineWidth <= 0 || total <= 0) return null;
  const share = Math.max(0, Math.min(1, (pageX - lineLeft) / lineWidth));
  return share * total;
}

/** The speed chip's label: the spoken number with a times sign. */
export function rateLabel(rate: NarrationRate): string {
  return `${rate}×`;
}

/**
 * The player bar at the foot of the reader, for a story with recordings (design notes §4): a seek line over the
 * whole story as one stitched track with elapsed and total time, previous and next sentence, play and pause
 * (resuming inside the sentence it stopped in), a speed chip, the speaking character's name, "n of m sentences
 * recorded" when incomplete, and one line when playback fails. The sentence being read is highlighted in the text.
 */
export function NarrationBar({
  narrator,
  state,
  items,
  rate,
  onRate,
  speaker = null,
  recorded = null,
}: {
  narrator: Narrator;
  state: NarrationState;
  /** The whole story's queue in reading order, with each sentence's place on the track. */
  items: readonly NarrationItem[];
  rate: NarrationRate;
  onRate: (rate: NarrationRate) => void;
  /** Who reads the current sentence, when the recording has a character. */
  speaker?: string | null;
  /** How many sentences have recordings, when not all do. */
  recorded?: { recorded: number; total: number } | null;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const mine = state.scope === 'story';
  const playing = mine && state.playing;
  const total = trackLength(items);
  const position = useNarrationPosition(narrator, state);
  // Stopped part-way, the line stays where the story will resume.
  const resumeAt = mine ? null : narrator.resumeMs;
  const elapsed = Math.min(mine ? position : (resumeAt ?? 0), total);
  // The line's screen position, measured on layout and again as a finger lands.
  const line = useRef<View>(null);
  const lineBox = useRef({ left: 0, width: 0 });
  const measureLine = (): void => {
    line.current?.measureInWindow((left, _top, width) => {
      lineBox.current = { left, width };
    });
  };
  // In light mode the bar is the app's ink; in dark mode that ink is white and would pull the eye off the text, so
  // there it is the raised surface with its edge drawn and controls in the text colour.
  const dark = colors.scheme === 'dark';
  const ink = dark ? colors.surfaceRaised : colors.primary;
  const onInk = dark ? colors.textPrimary : colors.textOnPrimary;

  /** Pauses or resumes; a story stopped part-way resumes inside the sentence it stopped in. */
  const toggle = (): void => {
    if (mine) narrator.toggle();
    else if (resumeAt !== null && resumeAt > 0 && resumeAt < total) seekTo(resumeAt);
    else narrator.play(items, 'story');
  };

  /** Seeks to a track time: in the playing story, or as the start point of one not yet playing. */
  const seekTo = (ms: number): void => {
    const target = Math.max(0, Math.min(total, ms));
    if (!mine) narrator.play(items, 'story', Math.max(0, trackAt(items, target).index));
    narrator.seek(target);
  };

  const onLinePress = (e: GestureResponderEvent): void => {
    const at = lineTime(e.nativeEvent.pageX, lineBox.current.left, lineBox.current.width, total);
    if (at !== null) seekTo(at);
  };

  const step = (icon: 'skip-back' | 'skip-forward', label: string, onPress: () => void, disabled: boolean) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.round, { opacity: disabled ? 0.35 : 1 }, pressed && heldDim]}
    >
      <Icon name={icon} size={20} color={onInk} />
    </Pressable>
  );

  const times = t('stories.player.elapsed', { elapsed: digits(clockText(elapsed)), total: digits(clockText(total)) });

  return (
    <View style={[styles.bar, { backgroundColor: ink }, dark && { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassBorder }]}>
      <Pressable
        ref={line}
        onPress={onLinePress}
        onPressIn={measureLine}
        onLayout={measureLine}
        accessibilityRole="adjustable"
        accessibilityLabel={t('stories.player.seek')}
        // The aria form, which both phone screen readers and the web build read (as the age ruler does).
        aria-valuemin={0}
        aria-valuemax={Math.round(total)}
        aria-valuenow={Math.round(elapsed)}
        aria-valuetext={times}
        accessibilityActions={[
          { name: 'increment', label: t('stories.player.forward') },
          { name: 'decrement', label: t('stories.player.back') },
        ]}
        onAccessibilityAction={(e) => seekTo(elapsed + (e.nativeEvent.actionName === 'increment' ? SEEK_STEP_MS : -SEEK_STEP_MS))}
        style={styles.line}
      >
        {/* The line in the bar's ink, faint ahead and solid behind: gold is for what is earned, and a place in a story is not. */}
        <View pointerEvents="none" style={[styles.track, { backgroundColor: onInk }]} />
        <View pointerEvents="none" style={[styles.fill, { backgroundColor: onInk, width: total > 0 ? `${(elapsed / total) * 100}%` : '0%' }]} />
        <View pointerEvents="none" style={[styles.knob, { backgroundColor: onInk, left: total > 0 ? `${(elapsed / total) * 100}%` : '0%' }]} />
      </Pressable>
      <View style={styles.times}>
        <Text style={[styles.time, { color: onInk }]}>{digits(clockText(elapsed))}</Text>
        <Text style={[styles.position, { color: onInk }]} numberOfLines={1}>
          {mine ? t('stories.reader.sentenceOf', { index: state.index + 1, total: state.total }) : t('stories.reader.wholeStory')}
        </Text>
        <Text style={[styles.time, { color: onInk }]}>{digits(clockText(total))}</Text>
      </View>
      <View style={styles.controls}>
        {step('skip-back', t('stories.reader.previousSentence'), () => narrator.previous(), !mine || state.index === 0)}
        <PressableScale
          onPress={toggle}
          accessibilityRole="button"
          accessibilityLabel={playing ? t('stories.reader.pause') : t('stories.reader.listenWhole')}
          accessibilityState={{ busy: mine && state.buffering }}
          style={[styles.play, { backgroundColor: onInk }]}
        >
          {mine && state.buffering && playing ? (
            <ActivityIndicator color={ink} accessibilityLabel={t('stories.player.buffering')} />
          ) : (
            <IconSwap swapped={playing} from="audio-play" to="audio-pause" size={22} color={ink} />
          )}
        </PressableScale>
        {step('skip-forward', t('stories.reader.nextSentence'), () => narrator.next(), !mine || state.index >= state.total - 1)}
        <View style={styles.side}>
          {speaker ? (
            <Text style={[styles.speaker, { color: onInk }]} numberOfLines={1}>
              {t('stories.player.narrator', { name: speaker })}
            </Text>
          ) : null}
        </View>
        <PressableScale
          onPress={() => {
            haptic('select');
            onRate(nextRate(rate));
          }}
          accessibilityRole="button"
          accessibilityLabel={t('stories.player.speed', { rate })}
          style={[styles.rate, { borderColor: onInk }]}
        >
          <Text style={[styles.rateText, { color: onInk }]}>{rateLabel(rate)}</Text>
        </PressableScale>
      </View>
      {mine && state.error ? (
        <Text style={[styles.note, { color: onInk }]} accessibilityLiveRegion="polite">
          {t('stories.player.error')}
        </Text>
      ) : recorded && recorded.recorded < recorded.total ? (
        <Text style={[styles.note, { color: onInk }]}>{t('stories.player.recorded', { recorded: recorded.recorded, total: recorded.total })}</Text>
      ) : null}
    </View>
  );
}

/** The speed pill's height; its Pressable reaches 8 above and below, as tall as the play button and the row. */
const RATE_HEIGHT = 32;

/**
 * The line is 4 points tall in a 32-point band and answers taps 8 beyond it, to `MIN_REACH`. Above, that reach is
 * the bar's padding; below, the times stand 8 further off than other rows, so the reach covers empty bar rather
 * than turning a tap on the clock into a seek.
 */
const LINE_HEIGHT = MIN_TOUCH_TARGET - 12;
const LINE_REACH = (MIN_REACH - LINE_HEIGHT) / 2;

const styles = StyleSheet.create({
  bar: { borderRadius: radii.lg, paddingHorizontal: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.sm, gap: 2 },
  line: { height: LINE_HEIGHT, marginBottom: LINE_REACH, justifyContent: 'center', position: 'relative' },
  track: { height: 4, borderRadius: radii.pill, opacity: 0.3 },
  fill: { position: 'absolute', left: 0, height: 4, borderRadius: radii.pill },
  knob: { position: 'absolute', width: 12, height: 12, borderRadius: radii.pill, marginLeft: -6 },
  times: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  time: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'], opacity: 0.85 },
  position: { flex: 1, fontSize: typography.sizes.text, textAlign: 'center', opacity: 0.85 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  round: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  play: { width: 48, height: 48, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  side: { flex: 1, minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.xs },
  speaker: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  rate: { minWidth: MIN_TOUCH_TARGET, minHeight: RATE_HEIGHT, borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: spacing.sm, alignItems: 'center', justifyContent: 'center' },
  rateText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  note: { fontSize: typography.sizes.text, opacity: 0.85, paddingTop: spacing.xs },
});
