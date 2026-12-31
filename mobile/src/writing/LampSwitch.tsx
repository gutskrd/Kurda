import { useEffect } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { useI18n } from '../i18n/I18nContext';
import { haptic } from '../feedback/haptics';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { springTo } from '../theme/animate';
import { radii } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';

/**
 * The room's light switch beside the faces, drawn as the reference's dimmer: a dark knob with a slot across it and a
 * ring of short rays. Putting the lights out turns the knob a quarter and lights its rays warm. A switch for screen
 * readers, named "Lights out".
 */
export function LampSwitch({ on, onChange, testID }: { on: boolean; onChange: (on: boolean) => void; testID?: string }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const turn = useAnimated(on ? 1 : 0);
  useEffect(() => {
    if (reduce) turn.setValue(on ? 1 : 0);
    else springTo(turn, on ? 1 : 0, 'release').start();
  }, [on, reduce, turn]);
  const knob = colors.textPrimary;
  const rays = on ? RAYS_LIT : colors.textSecondary;
  return (
    <PressableScale
      onPress={() => {
        haptic('select');
        onChange(!on);
      }}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={t('writing.lightsOut')}
      testID={testID}
      style={styles.button}
    >
      <Svg width={DIAL} height={DIAL} viewBox="0 0 24 24">
        {RAY_ANGLES.map((a) => (
          <Line
            key={a}
            x1={12 + Math.cos(a) * 8.6}
            y1={12 + Math.sin(a) * 8.6}
            x2={12 + Math.cos(a) * (on ? 11 : 10.2)}
            y2={12 + Math.sin(a) * (on ? 11 : 10.2)}
            stroke={rays}
            strokeWidth={1.7}
            strokeLinecap="round"
          />
        ))}
        <Circle cx={12} cy={12} r={6.2} fill={knob} />
      </Svg>
      {/* The slot turns with the knob, on its own layer so the turn runs on the native side. */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.slot,
          { transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['-45deg', '45deg'] }) }] },
        ]}
      >
        <View style={[styles.slotLine, { backgroundColor: on ? RAYS_LIT : colors.background }]} />
      </Animated.View>
    </PressableScale>
  );
}

/** The knob's size in points, and its rays, lit a deep amber that reads on a pale screen. */
const DIAL = 26;
const RAYS_LIT = '#e09a24';
const RAY_ANGLES = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);
const SLOT = (DIAL / 24) * 9;

const styles = StyleSheet.create({
  button: { width: MIN_TOUCH_TARGET + 4, height: MIN_TOUCH_TARGET + 4, alignItems: 'center', justifyContent: 'center' },
  slot: { position: 'absolute', width: SLOT, height: SLOT, alignItems: 'center', justifyContent: 'center' },
  slotLine: { width: SLOT, height: 2.2, borderRadius: radii.pill },
});
