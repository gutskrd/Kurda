import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Moving, { Easing as Linear, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { clockText, formatNumber } from '../i18n/format';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';

/**
 * A game's clocks. Each keeps its own time, so a second passing draws these few words again and not the game's whole
 * screen, and the bar beside the words drains by itself.
 */

/** From here on a clock running down is shown in the colour of a warning, and its hand goes with it. */
const LOW_MS = 10_000;
const TICK_MS = 250;

/** The milliseconds left until `endsAt` by this phone's clock, read again as each second changes. */
function useLeft(endsAt: number, running: boolean): number {
  const [left, setLeft] = useState(() => Math.max(0, endsAt - Date.now()));
  useEffect(() => {
    const read = (): void => setLeft((was) => {
      const now = Math.max(0, endsAt - Date.now());
      return Math.ceil(now / 1000) === Math.ceil(was / 1000) && now > 0 ? was : now;
    });
    read();
    if (!running) return;
    const timer = setInterval(read, TICK_MS);
    return () => clearInterval(timer);
  }, [endsAt, running]);
  return left;
}

/** Says once that the time is up. Read off the clock rather than a timer, so a phone that slept past the end says it on waking. */
function useOver(out: boolean, onOver: (() => void) | undefined): void {
  const over = useEffectEvent(() => onOver?.());
  useEffect(() => {
    if (out) over();
  }, [out]);
}

/** Time running down: a bar that drains and the time it still holds. `onOver` is called once, as it reaches zero. */
export function CountdownBar({ endsAt, total, running = true, stacked = false, onOver, testID }: {
  endsAt: number;
  /** What the full bar stands for. */
  total: number;
  running?: boolean;
  /** The time over its bar, for a clock between two players. */
  stacked?: boolean;
  onOver?: () => void;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const dir = useDirection();
  const left = useLeft(endsAt, running);
  const low = left <= LOW_MS;
  useOver(running && left <= 0, onOver);
  const bar = <Track endsAt={endsAt} total={total} running={running} low={low} left={left} />;
  const time = (
    <Text style={[styles.time, { color: low ? colors.danger : colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.heading}>
      {digits(clockText(left))}
    </Text>
  );
  return (
    <View
      accessible
      accessibilityRole="timer"
      accessibilityLabel={`${t('games.timeLeft')}: ${digits(clockText(left))}`}
      style={stacked ? styles.stacked : [styles.row, { flexDirection: dir.row }]}
      testID={testID}
    >
      {stacked ? (
        <>
          {time}
          <View style={styles.under}>{bar}</View>
        </>
      ) : (
        <>
          <Icon name="clock" size={20} color={low ? colors.danger : colors.textSecondary} />
          {bar}
          {time}
        </>
      )}
    </View>
  );
}

/** The seconds a player has when a turn's clock starts to warn. */
const TURN_LOW_S = 5;

/** A turn's time as the server set it, read on this phone's clock (`skew`: the server's less this phone's). */
interface Turn {
  startedAt: string;
  endsAt: string;
  skew: number;
}

const readTurn = ({ startedAt, endsAt, skew }: Turn): { ends: number; total: number } => ({
  ends: Date.parse(endsAt) - skew,
  total: Math.max(1, Date.parse(endsAt) - Date.parse(startedAt)),
});

/** The bar's colours where it does not lie on the page: while time runs, and as it ends. */

/** What is left of a turn as a bar alone, said as `label`. `urgent` is the reader's own turn: near its end the bar warns. */
export function TurnBar({ urgent = false, label, onOver, ...turn }: Turn & {
  urgent?: boolean;
  label: (seconds: number) => string;
  onOver?: () => void;
}): React.JSX.Element {
  const { ends, total } = readTurn(turn);
  const left = useLeft(ends, true);
  const seconds = Math.ceil(left / 1000);
  useOver(left <= 0, onOver);
  return (
    <View accessible accessibilityRole="timer" accessibilityLabel={label(seconds)} style={[styles.row, { flexDirection: 'row' }]}>
      <Track endsAt={ends} total={total} running low={urgent && seconds <= TURN_LOW_S} left={left} />
    </View>
  );
}

/** The seconds left of a turn, for the line that writes them. */
export function TurnSeconds({ children, ...turn }: Turn & { children: (seconds: number) => React.JSX.Element }): React.JSX.Element {
  const { ends } = readTurn(turn);
  return children(Math.ceil(useLeft(ends, true) / 1000));
}

const RING = 96;
const MovingCircle = Moving.createAnimatedComponent(Circle);

/** A ring round what a turn is about: whole as the turn starts, gone when its time is. */
export function TurnRing({ urgent, label, size = RING, children, ...turn }: Turn & { urgent: boolean; label: (seconds: number) => string; size?: number; children: ReactNode }): React.JSX.Element {
  const line = size > 72 ? 8 : 5;
  const radius = (size - line) / 2;
  const round = 2 * Math.PI * radius;
  const { colors } = useTheme();
  const still = useReducedMotion();
  const { ends, total } = readTurn(turn);
  const left = useLeft(ends, true);
  const seconds = Math.ceil(left / 1000);
  const share = useSharedValue(Math.max(0, Math.min(1, (ends - Date.now()) / total)));
  useEffect(() => {
    const rest = Math.max(0, ends - Date.now());
    share.set(Math.min(1, rest / total));
    if (!still) share.set(withTiming(0, { duration: rest, easing: Linear.linear }));
  }, [ends, total, still, share]);
  const steady = Math.max(0, Math.min(1, left / total));
  const drawn = useAnimatedProps(() => ({ strokeDashoffset: round * (1 - (still ? steady : share.get())) }));
  return (
    <View accessible accessibilityRole="timer" accessibilityLabel={label(seconds)} style={[styles.ring, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={colors.meterTrack} strokeWidth={line} fill="none" />
        <MovingCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={urgent && seconds <= TURN_LOW_S ? colors.danger : colors.primary}
          strokeWidth={line}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${round}`}
          animatedProps={drawn}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.ringIn}>{children}</View>
    </View>
  );
}

function Track({ endsAt, total, running, low, left }: { endsAt: number; total: number; running: boolean; low: boolean; left: number }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const still = useReducedMotion();
  const share = (ms: number): number => Math.max(0, Math.min(1, ms / total));
  const fill = useAnimated(share(endsAt - Date.now()));
  useEffect(() => {
    if (still || !running) return;
    const rest = Math.max(0, endsAt - Date.now());
    fill.setValue(Math.max(0, Math.min(1, rest / total)));
    const run = Animated.timing(fill, { toValue: 0, duration: rest, easing: Easing.linear, useNativeDriver: true, isInteraction: false });
    run.start();
    return () => run.stop();
  }, [endsAt, total, running, still, fill]);
  return (
    <View style={[styles.track, { backgroundColor: colors.meterTrack }]}>
      <Animated.View
        style={[
          styles.fill,
          { backgroundColor: low ? colors.danger : colors.primary, transformOrigin: dir.rtl ? 'right center' : 'left center', transform: [{ scaleX: still ? share(left) : fill }] },
        ]}
      />
    </View>
  );
}

const TENTHS: Intl.NumberFormatOptions = { minimumFractionDigits: 1, maximumFractionDigits: 1 };

/** Time running up since `since`, in tenths of a second. */
export function Stopwatch({ since }: { since: number | null }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === null) return;
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [since]);
  return (
    <Text style={[styles.time, styles.stopwatch, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.heading}>
      {t('games.party.seconds', { count: formatNumber(since === null ? 0 : Math.max(0, now - since) / 1000, locale, TENTHS) })}
    </Text>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: spacing.sm },
  stacked: { flex: 1, minWidth: 72, alignItems: 'center', gap: spacing.xs },
  under: { alignSelf: 'stretch', flexDirection: 'row' },
  track: { flex: 1, height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  fill: { flex: 1, borderRadius: radii.pill },
  time: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  stopwatch: { minWidth: 64 },
  ring: { width: RING, height: RING },
  ringIn: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
