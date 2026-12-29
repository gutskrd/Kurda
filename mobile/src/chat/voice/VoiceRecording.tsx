import { useMemo, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Moving, { interpolate, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { MIN_TOUCH_TARGET, decorative } from '../../a11y/a11y';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { useScreenReader } from '../../a11y/useScreenReader';
import { useI18n } from '../../i18n/I18nContext';
import { VoicePlayer } from '../../library/VoicePlayer';
import { clock } from '../../library/types';
import { LiveBars } from '../../recording/LiveBars';
import { useDirection } from '../../reports/direction';
import { useEnter } from '../../theme/animate';
import { Icon } from '../../theme/Icon';
import type { IconName } from '../../theme/Icon';
import { duration, pressedDim } from '../../theme/motion';
import { PressAtOnce, Pressable } from '../../theme/Pressable';
import { Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../../theme/tokens';
import { SOON_MS, type VoiceTakeDesk } from './useVoiceTake';

/** How long a finger rests on the microphone before it records for as long as it stays. */
const HOLD_MS = 260;
/** How far aside it goes before letting go throws the take away. */
const AWAY = 84;

/** Where the finger that holds the microphone has gone, shared by the button and the bar over it. */
export function useVoicePull(): SharedValue<number> {
  return useSharedValue(0);
}

/**
 * The microphone inside a message field: a tap records without a hand, holding it records until the finger lifts. With a screen
 * reader only the tap, since holding is its own gesture there.
 */
export function MicButton({ desk, pull }: { desk: VoiceTakeDesk; pull: SharedValue<number> }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const reader = useScreenReader();
  const sign = useDirection().row === 'row-reverse' ? 1 : -1;
  const out = useSharedValue(false);
  const { tap, hold, aside, release } = desk;
  const talk = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!reader)
        .activateAfterLongPress(HOLD_MS)
        .onStart(() => {
          pull.set(0);
          out.set(false);
          scheduleOnRN(hold);
        })
        .onUpdate((e) => {
          const by = Math.max(0, e.translationX * sign);
          pull.set(by);
          if (by >= AWAY !== out.get()) {
            out.set(by >= AWAY);
            scheduleOnRN(aside, by >= AWAY);
          }
        })
        .onEnd(() => scheduleOnRN(release)),
    [reader, sign, pull, out, hold, aside, release],
  );
  return (
    <GestureDetector gesture={talk}>
      <View collapsable={false}>
        <PressAtOnce>
          <Pressable
            onPress={tap}
            disabled={desk.busy}
            accessibilityRole="button"
            accessibilityLabel={t('chat.voice.record')}
            testID="chat-mic"
            style={({ pressed }) => [styles.button, { opacity: pressed ? pressedDim : 1 }]}
          >
            <Icon name="microphone" size={22} color={colors.textPrimary} />
          </Pressable>
        </PressAtOnce>
      </View>
    </GestureDetector>
  );
}

/**
 * The row a message is written in, `children`, and over it the take while there is one: how long and how loud it is, with
 * the ways on. The row stays where it is underneath, so the keyboard does not move and a finger on the microphone keeps it.
 */
export function VoiceOver({ desk, pull, children }: { desk: VoiceTakeDesk | undefined; pull: SharedValue<number>; children: ReactNode }): React.JSX.Element {
  const on = desk !== undefined && desk.phase !== 'none';
  return (
    <View>
      <View style={on ? styles.under : null} {...(on ? decorative() : null)}>
        {children}
      </View>
      {on ? <TakeBar desk={desk} pull={pull} /> : null}
    </View>
  );
}

function TakeBar({ desk, pull }: { desk: VoiceTakeDesk; pull: SharedValue<number> }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const shown = useEnter(!reduce, 0, duration.quick);
  const soon = desk.durationMs >= SOON_MS;
  const running = (
    <>
      <View style={[styles.dot, { backgroundColor: colors.danger }]} />
      <Text {...decorative()} maxFontSizeMultiplier={fontScaleCap.page} style={[styles.time, { color: soon ? colors.danger : colors.textPrimary }]} testID="chat-voice-clock">
        {digits(clock(desk.durationMs / 1000))}
      </Text>
    </>
  );
  return (
    <Animated.View style={[styles.over, { opacity: shown }]} testID={desk.phase === 'ready' ? 'chat-voice-ready' : 'chat-voice-recording'}>
      <View style={[styles.bar, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
        {desk.held ? (
          <>
            <View style={styles.running}>{running}</View>
            <Aside away={desk.away} pull={pull} />
            <View style={[styles.talking, { backgroundColor: desk.away ? colors.danger : colors.bubbleMine }]}>
              <Icon name={desk.away ? 'trash' : 'microphone'} size={26} color={desk.away ? colors.textOnScrim : colors.bubbleMineInk} />
            </View>
          </>
        ) : (
          <>
            <Tool icon="trash" label={t('recorder.remove')} color={colors.danger} onPress={desk.drop} testID="chat-voice-drop" />
            {desk.take ? (
              <View style={styles.listen}>
                <VoicePlayer voice={{ url: desk.take.uri, ms: desk.take.ms, bars: desk.take.bars }} />
              </View>
            ) : (
              <>
                <View style={styles.live}>
                  {running}
                  <LiveBars levels={desk.levels} ink={colors.textPrimary} />
                </View>
                <Tool icon="stop" label={t('chat.voice.finish')} color={colors.textPrimary} onPress={desk.finish} testID="chat-voice-finish" />
              </>
            )}
            <Pressable
              onPress={desk.send}
              disabled={desk.busy}
              accessibilityRole="button"
              accessibilityLabel={t('chat.voice.send')}
              testID="chat-voice-send"
              style={({ pressed }) => [styles.button, { opacity: pressed ? pressedDim : 1 }]}
            >
              <View style={[styles.disc, { backgroundColor: colors.bubbleMine }]}>
                <Icon name="send" size={18} color={colors.bubbleMineInk} />
              </View>
            </Pressable>
          </>
        )}
      </View>
    </Animated.View>
  );
}

/** Which way to slide to throw it away, going with the finger; past the point, that letting go does. */
function Aside({ away, pull }: { away: boolean; pull: SharedValue<number> }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const sign = dir.row === 'row-reverse' ? 1 : -1;
  const goes = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(pull.get(), [0, AWAY], [0, AWAY * 0.3], 'clamp') * sign }] }));
  const color = away ? colors.danger : colors.textSecondary;
  return (
    <Moving.View style={[styles.aside, { flexDirection: dir.row }, goes]}>
      <Icon name={dir.row === 'row-reverse' ? 'chevron-right' : 'chevron-left'} size={18} color={color} />
      <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.asideWord, { color }]}>
        {t(away ? 'chat.voice.letGo' : 'chat.voice.slide')}
      </Text>
    </Moving.View>
  );
}

function Tool({ icon, label, color, onPress, testID }: { icon: IconName; label: string; color: string; onPress: () => void; testID: string }): React.JSX.Element {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={({ pressed }) => [styles.button, { opacity: pressed ? pressedDim : 1 }]}>
      <Icon name={icon} size={22} color={color} />
    </Pressable>
  );
}

const DISC = 34;
const TALKING = 52;

const styles = StyleSheet.create({
  button: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  disc: { width: DISC, height: DISC, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  // Out of sight, not taken away: what a finger or the keyboard holds in it is kept.
  under: { opacity: 0 },
  over: { position: 'absolute', left: spacing.sm, right: spacing.sm, top: spacing.sm, bottom: 0 },
  bar: { flex: 1, alignItems: 'center', borderRadius: radii.xl },
  // Time and voice run from left to right in every language.
  running: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  live: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  listen: { flex: 1, marginHorizontal: spacing.xs },
  dot: { width: 10, height: 10, borderRadius: radii.pill },
  time: { minWidth: 36, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  aside: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  asideWord: { flexShrink: 1, fontSize: typography.sizes.text },
  // Under the finger, and wider than it.
  talking: { width: TALKING, height: TALKING, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', marginVertical: -(TALKING - MIN_TOUCH_TARGET) / 2, marginHorizontal: -(TALKING - MIN_TOUCH_TARGET) / 2 },
});
