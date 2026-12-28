import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import type { EmptySceneName } from '@kurda/shared';
import { Text } from './Text';
import { Pressable, ReachGroup } from './Pressable';
import { PressableScale } from './MotionParts';
import { radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { display } from './fonts';
import { useTheme } from './ThemeProvider';
import { useDirection } from '../reports/direction';
import { useI18n } from '../i18n/I18nContext';
import { HevaloPeek } from '../characters/HevaloPeek';
import { EmptyScene } from './EmptyScene';
import { pressedDim } from './motion';

/**
 * How wide the scene is drawn, in points: on a page of its own, on a page of a low phone (where the words and the
 * buttons need the room), and as one part of a page or in a sheet.
 */
const WIDTH = { page: 248, low: 200, part: 176, note: 104 } as const;
/** Phones no higher than this give the scene the smaller width. */
const LOW = 700;

/** Hevalo alone, puzzled, for the crash screen: it must draw when much else no longer does, so it is no moving scene. */
export function CrashPicture({ testID }: { testID?: string }): React.JSX.Element {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
      <HevaloPeek size={132} pop={false} still brows="one" />
    </View>
  );
}

/** The width of a scene on a page of its own on this phone. */
export function useSceneWidth(): number {
  return useWindowDimensions().height <= LOW ? WIDTH.low : WIDTH.page;
}

/**
 * What a screen says when it has nothing to show: an animal of the garden that has moved in and is up to something
 * (EmptyScene), what is not here as a heading, one line, and the button that fills it, so an empty page reads as a
 * beginning rather than a failure. The line belongs to the scene; `body` takes its place where there is something the
 * reader needs to know, and `both` keeps the two. Each kind of emptiness has its own scene, the same one everywhere:
 *
 *   duck nothing found · cat nothing to report · tortoise all read, or a race nobody runs yet · stork offline or not
 *   loaded · hen not ready yet · hedgehog nothing kept yet · frog no comments · hare nobody here yet · ladybird nothing
 *   posted · woodpecker no messages · gone not here any more · hoopoe where one starts looking or learning · chick at the
 *   typewriter nothing written · snail nothing passed on
 */
export function EmptyState({
  scene,
  title,
  line,
  body,
  both = false,
  action,
  secondary,
  part = false,
  testID,
}: {
  scene: EmptySceneName;
  /** What is not here, in a few words. */
  title: string;
  /** Said in place of the scene's own line. */
  line?: string;
  /** Something the reader needs to know: it takes the place of the scene's line. */
  body?: string;
  /** Says the scene's line and the body. */
  both?: boolean;
  /** The way out, where the screen has one. */
  action?: { label: string; onPress: () => void };
  /** A second, quieter way out, never instead of `action` and never a third (an empty feed: find people, or write something). */
  secondary?: { label: string; onPress: () => void };
  /** For one part of a page, or a sheet: a smaller scene and less air. */
  part?: boolean;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const wide = useSceneWidth();
  const says = body === undefined || both ? (line ?? t(`empty.${scene}`)) : null;
  return (
    <View style={[styles.wrap, part && styles.part]} testID={testID}>
      <EmptyScene name={scene} width={part ? WIDTH.part : wide} />

      <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
        {title}
      </Text>
      {says ? <Text style={[styles.body, { color: colors.textSecondary }]}>{says}</Text> : null}
      {body ? <Text style={[styles.body, { color: colors.textSecondary }]}>{body}</Text> : null}

      {/* The way out stands alone, so it reaches 8 past its edges; two ways out share the gap between them half each. */}
      <ReachGroup rowGap={spacing.sm}>
        {action ? (
          <PressableScale
            onPress={action.onPress}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            reach="open"
            style={[styles.action, { backgroundColor: colors.accent }]}
          >
            <Text style={[styles.actionText, { color: colors.textOnAccent }]}>{action.label}</Text>
          </PressableScale>
        ) : null}
        {secondary ? (
          <Pressable
            onPress={secondary.onPress}
            accessibilityRole="button"
            accessibilityLabel={secondary.label}
            reach="open"
            style={({ pressed }) => [styles.secondary, { backgroundColor: colors.controlTrack, opacity: pressed ? pressedDim : 1 }]}
          >
            <Text style={[styles.actionText, { color: colors.textPrimary }]}>{secondary.label}</Text>
          </Pressable>
        ) : null}
      </ReachGroup>
    </View>
  );
}

/** One empty part of a page that holds more than this: the scene small, and the words beside it. */
export function EmptyNote({ scene, children, style, testID }: { scene: EmptySceneName; children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }): React.JSX.Element {
  const dir = useDirection();
  const { colors } = useTheme();
  return (
    <View style={[styles.note, { flexDirection: dir.row }, style]} testID={testID}>
      <EmptyScene name={scene} width={WIDTH.note} />
      <Text style={[styles.noteText, dir.text, { color: colors.textSecondary }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm },
  part: { paddingVertical: spacing.md },
  title: { ...display(typography.sizes.text), textAlign: 'center', marginTop: spacing.xs },
  body: { fontSize: typography.sizes.text, lineHeight: 22, textAlign: 'center', maxWidth: 300 },
  action: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
  },
  secondary: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  note: { alignItems: 'center', gap: spacing.ms, paddingVertical: spacing.sm },
  noteText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 23 },
});
