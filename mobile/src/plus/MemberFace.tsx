import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { PLUS_WORN, SEASON_FRAME_INNER } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { assetUrl } from '../api/env';
import { useAuth } from '../auth/AuthContext';
import { Avatar, ownAvatarUrl } from '../profile/Avatar';
import { PremiumSeal } from '../profile/cosmetic-parts';
import { PictureFramed } from '../ranks/art';
import { useDirection } from '../reports/direction';
import { Picture } from '../theme/Picture';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';

const FACE = 112;
/** The emerald ring round the face, and the crown on its shoulder at the size a profile wears it. */
const WHOLE = Math.round(FACE / SEASON_FRAME_INNER);
const CROWN = Math.round(WHOLE * 0.34);
/** The plain gold ring that stands where the emerald one comes, until its picture is here or where it cannot be had. */
const PLAIN = FACE + 14;
const GLOW = 320;

/**
 * The reader as a member: their own picture wearing the royal set's ring and crown, and their name with the member's
 * seal, all as others then see them. The ring opens and the crown lands on it as the page comes; `cheer` lets it hop.
 */
export function MemberFace({ cheer = false }: { cheer?: boolean }): React.JSX.Element {
  const { user } = useAuth();
  const { colors } = useTheme();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const come = useSharedValue(reduce ? 1 : 0);
  const land = useSharedValue(reduce ? 1 : 0);
  const hop = useSharedValue(0);
  const cheered = useRef(false);
  useEffect(() => {
    if (reduce) return;
    come.set(withDelay(80, withSpring(1, { damping: 13, stiffness: 120 })));
    land.set(withDelay(460, withSpring(1, { damping: 9, stiffness: 170 })));
  }, [come, land, reduce]);
  useEffect(() => {
    if (!cheer || cheered.current || reduce) return;
    cheered.current = true;
    hop.set(withSequence(withTiming(1, { duration: 200 }), withSpring(0, { damping: 7, stiffness: 180 })));
  }, [cheer, reduce, hop]);
  const crown = assetUrl(PLUS_WORN.icon);
  const ringPose = useAnimatedStyle(() => ({ opacity: Math.min(1, come.get() * 1.6), transform: [{ scale: 0.72 + come.get() * 0.28 }] }));
  const crownPose = useAnimatedStyle(() => ({
    opacity: Math.min(1, land.get() * 3),
    transform: [{ translateY: (1 - land.get()) * -46 - hop.get() * 16 }, { rotate: `${(1 - land.get()) * 24 - hop.get() * 10}deg` }],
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
        <View style={[styles.plain, { borderColor: colors.gold }]} />
        <PictureFramed url={PLUS_WORN.frame} size={WHOLE}>
          <Avatar name={name} size={FACE} photoUrl={ownAvatarUrl(user)} />
        </PictureFramed>
        {crown ? (
          <Animated.View pointerEvents="none" style={[styles.crown, crownPose]}>
            <Picture uri={crown} style={styles.crownArt} fit="contain" />
          </Animated.View>
        ) : null}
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
  stage: { alignItems: 'center', gap: spacing.xs },
  glow: { position: 'absolute', top: (WHOLE - GLOW) / 2 },
  plain: { position: 'absolute', top: (WHOLE - PLAIN) / 2, left: (WHOLE - PLAIN) / 2, width: PLAIN, height: PLAIN, borderWidth: 3, borderRadius: radii.pill },
  crown: { position: 'absolute', top: Math.round(WHOLE * 0.04), right: Math.round(WHOLE * 0.02) },
  crownArt: { width: CROWN, height: CROWN },
  named: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  name: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
