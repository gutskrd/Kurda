import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { roadTitleShown, type GoalOption, type RoadView } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { useDirection } from '../reports/direction';
import { ease, timing } from '../theme/animate';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { pressedDim } from '../theme/motion';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { RoadSeal } from './RoadSeal';
import { FOR_WORDS, GOAL_WORDS } from './words';

/** The seal on the card. */
const SEAL = 52;
/** The press, as the website's `road-press`: from above and turned, down a little past flat, and settling. */
export const SEAL_PRESS_MS = 720;
/** The warm ring after the press, as the website's `road-glow`. */
const GLOW_MS = 1400;
const GLOW_DELAY_MS = 240;

/**
 * The seal pressed in: it comes down from above, turned, lands a touch deep, rises and settles, and a warm ring spreads
 * from the card and fades. The press is felt as it lands. Under Reduce Motion the seal is simply there, still felt.
 */
function useSealPress(sealed: boolean): { seal: object; ring: object } {
  const reduce = useReducedMotion();
  const press = useRef(new Animated.Value(sealed && !reduce ? 0 : 1)).current;
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    // Left before the press had finished, the seal is simply in place.
    if (!sealed) {
      press.setValue(1);
      glow.setValue(0);
      return;
    }
    const felt = setTimeout(() => haptic('celebrate'), reduce ? 0 : SEAL_PRESS_MS * 0.55);
    if (reduce) return () => clearTimeout(felt);
    // A card already on screen when it is sealed lifts its seal first, to press it in.
    press.setValue(0);
    glow.setValue(0);
    const run = Animated.parallel([timing(press, 1, SEAL_PRESS_MS, { easing: ease.emphasis }), timing(glow, 1, GLOW_MS, { delay: GLOW_DELAY_MS })]);
    run.start();
    return () => {
      clearTimeout(felt);
      run.stop();
    };
  }, [sealed, reduce, press, glow]);
  const at = [0, 0.55, 0.78, 1];
  return {
    seal: {
      opacity: press.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 1, 1] }),
      transform: [
        { scale: press.interpolate({ inputRange: at, outputRange: [1.8, 0.9, 1.04, 1] }) },
        { rotate: press.interpolate({ inputRange: at, outputRange: ['-16deg', '3deg', '-1deg', '0deg'] }) },
      ],
    },
    ring: {
      opacity: glow.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.9, 0] }),
      transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }],
    },
  };
}

/**
 * The learner's own road at the head of Learn: their seal, the name they gave it, and what they chose (lessons a day,
 * who it is for), as the website draws it (web road/RoadCard.tsx). With `onEdit` the whole card opens the road to
 * change, its pencil saying so. `sealed` presses the seal in as the card arrives, the first time it is shown.
 */
export function RoadCard({
  road,
  goal,
  onEdit,
  sealed = false,
  testID = 'road-card',
}: {
  road: Pick<RoadView, 'name' | 'title' | 'for'>;
  goal: GoalOption | null;
  onEdit?: () => void;
  sealed?: boolean;
  testID?: string;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const motion = useSealPress(sealed);
  const title = roadTitleShown(road, locale);
  const meta = [goal ? t(GOAL_WORDS[goal].label) : null, t(FOR_WORDS[road.for])].filter(Boolean).join(' · ');
  const body = (
    <>
      <Animated.View style={motion.seal}>
        <RoadSeal name={road.name} size={SEAL} />
      </Animated.View>
      <View style={styles.text}>
        <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[styles.meta, dir.text, { color: colors.textSecondary }]}>{meta}</Text>
      </View>
      {onEdit && (
        <View style={styles.pencil}>
          <Icon name="pencil" size={18} color={colors.textSecondary} />
        </View>
      )}
    </>
  );
  const ring = <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: colors.gold }, motion.ring]} />;
  if (!onEdit) {
    return (
      <View style={styles.wrap} testID={testID}>
        {ring}
        <View
          accessible
          accessibilityLabel={`${t('road.label')}: ${title}. ${meta}`}
          style={[styles.card, { flexDirection: dir.row, backgroundColor: colors.surface }]}
        >
          {body}
        </View>
      </View>
    );
  }
  return (
    <View style={styles.wrap}>
      {ring}
      <PressableScale
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityLabel={`${t('road.label')}: ${title}. ${meta}`}
        accessibilityHint={t('road.edit')}
        style={[styles.card, { flexDirection: dir.row, backgroundColor: colors.surface }]}
        testID={testID}
      >
        {body}
      </PressableScale>
    </View>
  );
}

const HIDDEN_KEY = 'hevalo.roadInvite.hidden';

/**
 * For someone who has not built a road yet: a smooth seal, one line on what building it gives, and one way to build
 * it. Put away once, it stays away on this phone for that account.
 */
export function RoadInvite({ onBuild, store = deviceStore }: { onBuild: () => void; store?: DeviceStore }): React.JSX.Element | null {
  const { user } = useAuth();
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [state, setState] = useState<'deciding' | 'shown' | 'hidden'>('deciding');
  const userId = user?.id;

  useEffect(() => {
    let live = true;
    void store
      .get(HIDDEN_KEY)
      .then((who) => {
        if (live) setState(userId !== undefined && who === userId ? 'hidden' : 'shown');
      });
    return () => {
      live = false;
    };
  }, [store, userId]);

  if (state !== 'shown' || !userId) return null;
  const hide = (): void => {
    haptic('tap');
    setState('hidden');
    // Nowhere to keep it means it is away until the app is opened again.
    void store.set(HIDDEN_KEY, userId);
  };
  return (
    <View style={[styles.card, styles.invite, { flexDirection: dir.row, backgroundColor: colors.surface }]} testID="road-invite">
      <View style={styles.inviteSeal}>
        <RoadSeal name="" size={SEAL} />
      </View>
      {/* The words over their button, so neither is squeezed by a long word or a large text size. */}
      <View style={[styles.text, styles.inviteWords, { alignItems: dir.rtl ? 'flex-end' : 'flex-start' }]}>
        <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('road.invite.title')}
        </Text>
        <Text style={[styles.meta, dir.text, { color: colors.textSecondary }]}>{t('road.invite.body')}</Text>
        <ClayButton label={t('road.invite.go')} tone="primary" size="compact" onPress={onBuild} testID="road-invite-go" />
      </View>
      <Pressable
        onPress={hide}
        accessibilityRole="button"
        accessibilityLabel={t('road.invite.hide')}
        style={({ pressed }) => [styles.hide, { opacity: pressed ? pressedDim : 1 }]}
        testID="road-invite-hide"
      >
        <Icon name="close" size={16} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  card: { alignItems: 'center', gap: spacing.sm + 4, borderRadius: radii.lg, paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.sm + 4 },
  ring: { ...StyleSheet.absoluteFill, borderRadius: radii.lg, borderWidth: 2, opacity: 0 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 22 },
  meta: { fontSize: typography.sizes.text, lineHeight: 22 },
  pencil: { width: 32, alignItems: 'center', justifyContent: 'center' },
  invite: { alignItems: 'flex-start', paddingEnd: spacing.xs },
  inviteSeal: { opacity: 0.85, paddingTop: 2 },
  inviteWords: { gap: spacing.xs },
  // A 16pt ✕ in a fingertip's target.
  hide: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
});
