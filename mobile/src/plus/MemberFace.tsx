import { PLUS_RING, SEASON_FRAME_INNER } from '@kurda/shared';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { Avatar, ownAvatarUrl } from '../profile/Avatar';
import { PremiumSeal } from '../profile/cosmetic-parts';
import { PictureFramed } from '../ranks/art';
import { useDirection } from '../reports/direction';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';

const FACE = 106;
/** The crown ring round the face. */
const WHOLE = Math.round(FACE / SEASON_FRAME_INNER);
/** The plain gold ring that stands where the crown ring comes, until its picture is here or where it cannot be had. */
const PLAIN = FACE + 14;
/** How far under its place the ring waits before it rises out of the cloud. */
const UNDER = 96;

/** The reader's name, or their username where they gave none. */
function useOwnName(): string {
  const { user } = useAuth();
  return user?.displayName || user?.username || '';
}

/**
 * The reader as a member: their own picture in the royal set's crown ring, rising out of the clouds as the page comes.
 * `cheer` lets them hop.
 */
export function MemberFace({ cheer = false }: { cheer?: boolean }): React.JSX.Element {
  const { user } = useAuth();
  const { colors } = useTheme();
  const name = useOwnName();
  const reduce = useReducedMotion();
  const come = useSharedValue(reduce ? 1 : 0);
  const hop = useSharedValue(0);
  const cheered = useRef(false);
  useEffect(() => {
    if (reduce) return;
    come.set(withDelay(80, withSpring(1, { damping: 15, stiffness: 110 })));
  }, [come, reduce]);
  useEffect(() => {
    if (!cheer || cheered.current || reduce) return;
    cheered.current = true;
    hop.set(withSequence(withTiming(1, { duration: 200 }), withSpring(0, { damping: 7, stiffness: 180 })));
  }, [cheer, reduce, hop]);
  const pose = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - come.get()) * UNDER + hop.get() * -12 }] }));
  return (
    <View style={styles.stage} testID="plus-face">
      <Animated.View style={pose}>
        <View style={[styles.plain, { borderColor: colors.gold }]} />
        <PictureFramed url={PLUS_RING} size={WHOLE}>
          <Avatar name={name} size={FACE} photoUrl={ownAvatarUrl(user)} />
        </PictureFramed>
      </Animated.View>
    </View>
  );
}

/** The reader's name with the member's seal, as others then see it. */
export function MemberName(): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.named, { flexDirection: dir.row }]} testID="plus-name">
      <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.heading}>
        {useOwnName()}
      </Text>
      <PremiumSeal size={20} />
    </View>
  );
}

const styles = StyleSheet.create({
  // The nearest cloud covers the ring's foot, never the picture in it.
  stage: { alignItems: 'center', paddingTop: spacing.sm, paddingBottom: 18 },
  plain: { position: 'absolute', top: (WHOLE - PLAIN) / 2, left: (WHOLE - PLAIN) / 2, width: PLAIN, height: PLAIN, borderWidth: 3, borderRadius: radii.pill },
  // On the heap the ring stands behind, in the room the page leaves under its sky.
  named: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, marginTop: -(spacing.ml + spacing.ms), marginBottom: -spacing.sm },
  name: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
