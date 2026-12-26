import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop, SvgXml } from 'react-native-svg';
import { plusSealSvg } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { Avatar, ownAvatarUrl } from '../profile/Avatar';
import { PremiumSeal } from '../profile/cosmetic-parts';
import { useDirection } from '../reports/direction';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';

const FACE = 112;
/** The gold ring, and the page's own ground between it and the face. */
const RING = 4;
const ROOM = 5;
const WHOLE = FACE + 2 * (RING + ROOM);
/** The seal on the ring's edge, as large as a badge pinned to it. */
const SEAL = 46;
const GLOW = 300;

/**
 * The reader as a member: their own picture in a gold ring with the member's seal on its edge, and their name as others
 * then see it. The ring opens and the seal lands on it as the page comes; `cheer` turns the seal round once more.
 */
export function MemberFace({ cheer = false }: { cheer?: boolean }): React.JSX.Element {
  const { user } = useAuth();
  const { colors } = useTheme();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const come = useSharedValue(reduce ? 1 : 0);
  const land = useSharedValue(reduce ? 1 : 0);
  const spin = useSharedValue(0);
  const cheered = useRef(false);
  useEffect(() => {
    if (reduce) return;
    come.set(withDelay(80, withSpring(1, { damping: 13, stiffness: 120 })));
    land.set(withDelay(460, withSpring(1, { damping: 9, stiffness: 170 })));
  }, [come, land, reduce]);
  useEffect(() => {
    if (!cheer || cheered.current || reduce) return;
    cheered.current = true;
    spin.set(withSequence(withTiming(-14, { duration: 160 }), withSpring(360, { damping: 14, stiffness: 60 })));
  }, [cheer, reduce, spin]);
  const seal = useMemo(() => plusSealSvg({ size: SEAL, idPrefix: 'plus-face' }), []);
  const ringPose = useAnimatedStyle(() => ({ opacity: Math.min(1, come.get() * 1.6), transform: [{ scale: 0.72 + come.get() * 0.28 }] }));
  const sealPose = useAnimatedStyle(() => ({
    opacity: Math.min(1, land.get() * 3),
    transform: [{ scale: 1.7 - land.get() * 0.7 }, { rotate: `${(1 - land.get()) * -70 + spin.get()}deg` }],
  }));
  const name = user?.displayName || user?.username || '';
  return (
    <View style={styles.stage} testID="plus-face">
      <View pointerEvents="none" style={styles.glow}>
        <Svg width={GLOW} height={GLOW} viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id="plus-face-glow" cx="50" cy="50" rx="50" ry="50" gradientUnits="userSpaceOnUse">
              <Stop offset="0.25" stopColor="#58c7a0" stopOpacity="0.34" />
              <Stop offset="1" stopColor="#58c7a0" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Ellipse cx="50" cy="50" rx="50" ry="50" fill="url(#plus-face-glow)" />
        </Svg>
      </View>
      <Animated.View style={ringPose}>
        <View style={[styles.ring, { borderColor: colors.gold }]}>
          <Avatar name={name} size={FACE} photoUrl={ownAvatarUrl(user)} />
        </View>
        <Animated.View style={[styles.seal, dir.rtl ? styles.sealRtl : styles.sealLtr, sealPose]}>
          <SvgXml xml={seal} width={SEAL} height={SEAL} />
        </Animated.View>
      </Animated.View>
      <View style={[styles.named, { flexDirection: dir.row }]}>
        <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.heading}>
          {name}
        </Text>
        <PremiumSeal size={20} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center', gap: spacing.ms },
  glow: { position: 'absolute', top: (WHOLE - GLOW) / 2 },
  ring: { width: WHOLE, height: WHOLE, borderWidth: RING, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  seal: { position: 'absolute', bottom: -2 },
  sealLtr: { right: -2 },
  sealRtl: { left: -2 },
  named: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  name: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
