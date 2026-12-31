import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useScreenReader } from '../a11y/useScreenReader';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { timing, usePressSink } from './animate';
import { CLAY_LIP } from './glass';
import { DrawnCheck } from './MotionParts';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';
import { blend } from './tileTones';
import { radii, spacing, typography } from './tokens';
import { WhyBubble } from './WhyBubble';
import { useAnimated } from './useAnimated';
import { useNewest } from './useNewest';

/** How long a press must last to confirm. */
export const HOLD_MS = 800;

/** How quickly an unfinished hold drains back once let go, from full. */
const DRAIN_MS = 320;

/** A hold let go before this much of the fill is read as a tap, and answered with how to use the button. */
const TAP_SHARE = 0.3;

/** Where along the fill a light tick is felt, so the hold is felt to be getting somewhere. */
const TICKS = [0.34, 0.67];

/**
 * A button for a spend or an ending that should not happen by a slip: it fills from the reading side while held and
 * acts once full, with a light tick on the way and a firmer one as it takes; let go early and it drains back. A screen
 * reader's double tap, which cannot hold, acts at once, since choosing it there is already deliberate. A tap shows how
 * it works. The fill still runs under Reduce Motion, since it is the progress itself.
 */
export function HoldButton({
  label,
  onConfirm,
  tone = 'primary',
  busy = false,
  done = false,
  disabled = false,
  accessibilityLabel,
  style,
  testID,
  holdMs = HOLD_MS,
}: {
  /** What holding it does ("Send 120 Zêr"). */
  label: string;
  onConfirm: () => void;
  /** `danger` for an ending, such as deleting the account. */
  tone?: 'primary' | 'danger';
  busy?: boolean;
  /** The work is done: the check stays drawn. */
  done?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  holdMs?: number;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const reader = useScreenReader();
  const fill = useAnimated(0);
  const progress = useRef(0);
  const ticks = useRef<ReturnType<typeof setTimeout>[]>([]);
  const confirmed = useRef(onConfirm);
  useNewest(confirmed, onConfirm);
  const [full, setFull] = useState(false);
  const fired = useRef(false);
  const [tip, setTip] = useState(0);
  const off = disabled || busy || done;
  const press = usePressSink(CLAY_LIP, !off);

  const face = tone === 'danger' ? colors.danger : colors.accent;
  const lip = tone === 'danger' ? blend(colors.danger, '#000000', 0.38) : colors.accentLip;
  const ink = tone === 'danger' ? colors.textOnPrimary : colors.textOnAccent;

  useEffect(() => {
    const id = fill.addListener(({ value }) => {
      progress.current = value;
    });
    return () => {
      fill.removeListener(id);
      ticks.current.forEach(clearTimeout);
    };
  }, [fill]);

  // Back to empty when the work it started ends without leaving it done.
  useEffect(() => {
    if (!busy && !done && full) {
      setFull(false);
      fired.current = false;
      fill.setValue(0);
    }
  }, [busy, done, full, fill]);

  const clearTicks = (): void => {
    ticks.current.forEach(clearTimeout);
    ticks.current = [];
  };

  const confirm = (): void => {
    // Once per fill, however many ways a press reached it.
    if (fired.current) return;
    fired.current = true;
    clearTicks();
    fill.stopAnimation();
    fill.setValue(1);
    setFull(true);
    // Felt as the fill lands. Whether what it asked for came true is said by whoever asked the server.
    haptic('tap');
    confirmed.current();
  };

  const begin = (): void => {
    if (off || full) return;
    const from = progress.current;
    const left = (1 - from) * holdMs;
    clearTicks();
    ticks.current = TICKS.filter((at) => at > from).map((at) => setTimeout(() => haptic('select'), (at - from) * holdMs));
    fill.stopAnimation();
    timing(fill, 1, left, { easing: Easing.linear }).start(({ finished }) => finished && confirm());
  };

  const release = (): void => {
    if (off || full) return;
    clearTicks();
    fill.stopAnimation((value) => {
      if (value >= 1) return;
      if (value < TAP_SHARE && !reader) setTip((n) => n + 1);
      if (reduce) fill.setValue(0);
      else timing(fill, 0, value * DRAIN_MS).start();
    });
  };

  return (
    <Pressable
      onPressIn={() => {
        press.onPressIn();
        begin();
      }}
      onPressOut={() => {
        press.onPressOut();
        release();
      }}
      // A screen reader's double tap, which cannot hold, acts at once; a finger's tap only shows how it works.
      onPress={() => {
        if (reader && !off && !full) confirm();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      // Read aloud only to a finger: a screen reader's double tap confirms at once.
      accessibilityHint={reader ? undefined : t('press.holdHint')}
      accessibilityState={{ busy, disabled: off }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'activate' && !off && !full) confirm();
      }}
      testID={testID}
      reachSize={{ height: MIN_TOUCH_TARGET }}
      style={[{ opacity: disabled ? 0.5 : 1 }, styles.stretch, style]}
    >
      <View style={styles.stand}>
        <View style={[styles.lip, { backgroundColor: lip }]} />
        <Animated.View style={[styles.face, { backgroundColor: face, borderColor: face, transform: [{ translateY: press.sink }] }]}>
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: lip,
                transformOrigin: dir.rtl ? 'right center' : 'left center',
                transform: [{ scaleX: fill }],
              },
            ]}
          />
          <View style={[styles.words, { flexDirection: dir.row }, (busy || done) && styles.away]}>
            <Text style={[styles.text, { color: ink }]}>{label}</Text>
          </View>
          {busy ? (
            <View style={styles.over}>
              <ActivityIndicator color={ink} />
            </View>
          ) : done ? (
            <View style={styles.over}>
              <DrawnCheck size={22} color={ink} delayMs={0} />
            </View>
          ) : null}
        </Animated.View>
      </View>
      <WhyBubble text={t('press.holdHint')} shown={tip} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stretch: { alignSelf: 'stretch' },
  stand: { paddingBottom: CLAY_LIP },
  lip: { position: 'absolute', left: 0, right: 0, top: CLAY_LIP, bottom: 0, borderRadius: radii.lg },
  face: {
    minHeight: 50,
    borderWidth: 2,
    borderRadius: radii.lg,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { alignItems: 'center', gap: spacing.sm },
  away: { opacity: 0 },
  over: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
});
