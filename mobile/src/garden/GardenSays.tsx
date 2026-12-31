/**
 * The one line under a garden and the one green button beside it. The line says what just happened or what is worth
 * doing next; the button does that next thing, whatever it is, so somebody who does not read a word can tend a garden
 * by pressing it. A quieter button may stand before the green one. In the learner's own garden Hevalo's head stands before
 * the line, and a tap on it opens what he asks for. After a line break comes what a Kurdish line means, set quieter.
 */
import { useEffect } from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { GardenVisitorKey } from '@kurda/shared';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useDirection } from '../reports/direction';
import { Icon, type IconName } from '../theme/Icon';
import { PULSE_MS, pressedDim } from '../theme/motion';
import { usePressOrigin } from '../theme/origin';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { AnimalFace, KeeperFace } from './Keeper';
import { FLOATS } from './World';

/** The green button: the largest thing to press on the page after the hill itself. */
const GO = 56;
const GO_GLYPH = 28;
const GLOW_REACH = 6;
const ASIDE = 48;
const ASIDE_GLYPH = 24;
/** How tall the plate is with a line or two in it, which its page keeps free for it. */
export const SAYS_TALL = GO + 2 * spacing.sm;

export interface GoButton {
  icon: IconName;
  /** what it does, for a screen reader */
  label: string;
  busy?: boolean;
  onPress: () => void;
  testID: string;
}

export function GardenSays({
  words,
  testID,
  wrong = false,
  go,
  aside,
  hevalo,
}: {
  words: string;
  testID: string;
  /** something went wrong, said in red */
  wrong?: boolean;
  go?: GoButton | null;
  /** a quieter button before it, for what may be done besides */
  aside?: GoButton | null;
  /** Hevalo's head before the line: what a tap on it opens, its name, whether he rests, since nothing is left to do, and whether he has just been made glad; or the `animal` that asks in his place */
  hevalo?: { label: string; onPress: () => void; rests?: boolean; glad?: boolean; animal?: GardenVisitorKey };
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  // Either button may open a menu, which grows out of it.
  const { ref: asideRef, note: noteAside } = usePressOrigin();
  const { ref: goRef, note: noteGo } = usePressOrigin();
  const [line, meaning] = words.split('\n');
  return (
    <View style={[styles.plate, FLOATS, { flexDirection: dir.row, backgroundColor: colors.panel, shadowColor: colors.softShadow }]} testID="garden-says">
      {hevalo ? (
        <Pressable
          onPress={hevalo.onPress}
          accessibilityRole="button"
          accessibilityLabel={hevalo.label}
          style={({ pressed }) => ({ opacity: pressed ? pressedDim : 1 })}
          testID="garden-hevalo"
        >
          {hevalo.animal ? <AnimalFace who={hevalo.animal} /> : <KeeperFace who="hevalo" rests={hevalo.rests} glad={hevalo.glad} />}
        </Pressable>
      ) : null}
      <Text
        style={[styles.words, dir.text, { color: wrong ? colors.danger : colors.textPrimary }]}
        maxFontSizeMultiplier={fontScaleCap.page}
        accessibilityLiveRegion="polite"
        accessibilityRole={wrong ? 'alert' : undefined}
        testID={testID}
      >
        {line}
        {meaning ? <Text style={{ color: colors.textSecondary }}>{`\n${meaning}`}</Text> : null}
      </Text>
      {aside ? (
        <Pressable
          ref={asideRef}
          onPressIn={noteAside}
          onPress={aside.onPress}
          disabled={aside.busy}
          accessibilityRole="button"
          accessibilityLabel={aside.label}
          accessibilityState={{ busy: aside.busy ?? false, disabled: aside.busy ?? false }}
          style={({ pressed }) => [styles.aside, { backgroundColor: colors.controlTrack, opacity: pressed ? pressedDim : 1 }]}
          testID={aside.testID}
        >
          {aside.busy ? <ActivityIndicator color={colors.textPrimary} /> : <Icon name={aside.icon} size={ASIDE_GLYPH} color={colors.textPrimary} />}
        </Pressable>
      ) : null}
      {go ? (
        <Pressable
          ref={goRef}
          onPressIn={noteGo}
          onPress={go.onPress}
          disabled={go.busy}
          accessibilityRole="button"
          accessibilityLabel={go.label}
          accessibilityState={{ busy: go.busy ?? false, disabled: go.busy ?? false }}
          style={({ pressed }) => ({ opacity: pressed ? pressedDim : 1 })}
          testID={go.testID}
        >
          <NextGlow style={styles.halo} />
          <View style={[styles.go, { backgroundColor: colors.accent }]}>
            {go.busy ? <ActivityIndicator color={colors.textOnAccent} /> : <Icon name={go.icon} size={GO_GLYPH} color={colors.textOnAccent} />}
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A soft glow behind what the next step is done with: the accent breathing in and out, still under Reduce Motion. */
export function NextGlow({ style }: { style: StyleProp<ViewStyle> }): React.JSX.Element {
  const { colors } = useTheme();
  const alive = useMotionAlive();
  const glow = useAnimated(0);
  useEffect(() => {
    if (!alive) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: PULSE_MS.breath, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0, duration: PULSE_MS.breath, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      glow.setValue(0);
    };
  }, [alive, glow]);
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        style,
        {
          backgroundColor: colors.accent,
          opacity: alive ? glow.interpolate({ inputRange: [0, 1], outputRange: [0.16, 0.4] }) : 0.28,
          transform: [{ scale: alive ? glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) : 1 }],
        },
      ]}
      testID="garden-next-glow"
    />
  );
}

const styles = StyleSheet.create({
  plate: { alignItems: 'center', gap: spacing.ms, minHeight: SAYS_TALL, padding: spacing.sm, borderRadius: radii.xl },
  words: { flex: 1, fontSize: typography.sizes.text },
  go: { width: GO, height: GO, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  aside: { width: ASIDE, height: ASIDE, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', top: -GLOW_REACH, bottom: -GLOW_REACH, left: -GLOW_REACH, right: -GLOW_REACH, borderRadius: radii.pill },
});
