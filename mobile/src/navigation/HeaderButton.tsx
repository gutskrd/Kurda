import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { MIN_TOUCH_TARGET, REACH_OPEN } from '../a11y/a11y';
import { ActionMenu } from '../theme/ActionMenu';
import type { SheetAction } from '../theme/actionSheet';
import { Icon, type IconName } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { usePressOrigin } from '../theme/origin';
import { useTheme } from '../theme/ThemeProvider';
import { radii } from '../theme/tokens';
import { useDirection } from '../reports/direction';
import { GlassFill, useGlassShape } from '../theme/LiquidGlass';
import { InSystemBar } from './pageBar';

/** The glyph in a header control: a little under the tab bar's, since it sits in a shape of its own. */
const GLYPH = 22;

/**
 * A button's share of a pill: a little wider than a fingertip, so the pill's ends belong to its buttons rather than to
 * padding that takes no taps.
 */
const PILL_BUTTON = 46;

/** How far a pill button's centre sits from where a lone button's does, so the dot stays over the glyph. */
const PILL_NUDGE = (PILL_BUTTON - MIN_TOUCH_TARGET) / 2;

/** A lone button in the phone's own bar, which adds its own room at the sides: together a disc as wide as it is high. */
export const BAR_BUTTON = MIN_TOUCH_TARGET - 8;

/** Whether a header button is inside a pill of them: the pill is the shape then, and the button draws none of its own. */
const InPill = createContext(false);

/**
 * An icon button at the top of a page (search, a tab's "+", the profile's menu): a 44pt disc of glass
 * with a 22pt glyph. Buttons that belong together stand in one `ActionPill` and draw no disc of their own.
 *
 * `dot` marks something new without a number; `label` must say it too, since a screen reader cannot see the dot.
 *
 * It reaches a fingertip past its edge (`reach="open"`); in a pill, neighbours meet exactly at the pill's middle. In the
 * phone's own bar (pageBar) the glass is the system's, and button and pill draw none.
 */
export function HeaderButton({
  icon,
  label,
  onPress,
  dot = false,
  testID,
}: {
  icon: IconName;
  /** What a screen reader says, including whatever the dot means. */
  label: string;
  onPress: () => void;
  dot?: boolean;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const grouped = useContext(InPill);
  // A menu this opens stands beside the button, inside a pill too.
  const origin = usePressOrigin();
  const glass = useGlassShape('control');
  const bare = useContext(InSystemBar);
  const marks = (
    <>
      <Icon name={icon} size={GLYPH} color={colors.textPrimary} />
      {dot ? (
        <View
          style={[styles.dot, grouped ? styles.dotInPill : bare && styles.dotInBar, { backgroundColor: colors.primary, borderColor: colors.barFill }]}
          pointerEvents="none"
          testID={testID ? `${testID}-dot` : undefined}
        />
      ) : null}
    </>
  );
  if (grouped) {
    return (
      <Pressable
        ref={origin.ref}
        onPress={onPress}
        onPressIn={() => origin.note()}
        accessibilityRole="button"
        accessibilityLabel={label}
        testID={testID}
        // Above and below as far as a lone button; sideways the pill's group stops it at its neighbour and the pill's ends.
        reach="open"
        style={({ pressed }) => [styles.button, styles.inPill, pressed && { backgroundColor: colors.controlTrack }]}
      >
        {marks}
      </Pressable>
    );
  }
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      reach="open"
      style={[styles.button, ...(bare ? [styles.inBar] : glass)]}
    >
      {bare ? null : <GlassFill interactive />}
      {marks}
    </PressableScale>
  );
}

/**
 * A header "⋯" and its actions, in the system's own menu on a phone (theme/ActionMenu). In a pill it reaches up and down
 * only, since its neighbours meet it at the sides.
 */
export function HeaderMenu({
  label,
  title,
  actions,
  cancel,
  testID,
}: {
  label: string;
  title?: string;
  actions: readonly SheetAction[];
  cancel: string;
  testID?: string;
}): React.JSX.Element {
  const grouped = useContext(InPill);
  const reach = grouped ? { top: REACH_OPEN, bottom: REACH_OPEN } : { top: REACH_OPEN, bottom: REACH_OPEN, left: REACH_OPEN, right: REACH_OPEN };
  return (
    <ActionMenu title={title} actions={actions} cancel={cancel} hitSlop={reach}>
      {(open) => <HeaderButton icon="more" label={label} onPress={open} testID={testID} />}
    </ActionMenu>
  );
}

/**
 * Header buttons that belong together, in one rounded shape: a group's people and its menu, say. One
 * shape reads as one thing in the corner. The buttons touch, so their group gives neither any sideways reach.
 */
export function ActionPill({ children }: { children: ReactNode }): React.JSX.Element {
  const dir = useDirection();
  const glass = useGlassShape('control');
  const bare = useContext(InSystemBar);
  return (
    <InPill.Provider value>
      <View style={[styles.pill, ...(bare ? [] : glass), { flexDirection: dir.row }]}>
        {bare ? null : <GlassFill />}
        <ReachGroup gap={0}>{children}</ReachGroup>
      </View>
    </InPill.Provider>
  );
}

const styles = StyleSheet.create({
  button: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The room at each end is in the wider buttons, where a tap on it counts.
  inPill: { width: PILL_BUTTON },
  inBar: { width: BAR_BUTTON },
  pill: { height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center' },
  // Over the glyph's top-end corner, ringed in the shape's colour so it reads as sitting on the icon.
  dot: { position: 'absolute', top: 10, end: 10, width: 10, height: 10, borderRadius: radii.pill, borderWidth: 2 },
  dotInPill: { end: 10 + PILL_NUDGE },
  dotInBar: { end: 10 - (MIN_TOUCH_TARGET - BAR_BUTTON) / 2 },
});
