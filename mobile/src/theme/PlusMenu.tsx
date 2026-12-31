import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { springTo, timing } from './animate';
import { Icon, type IconName } from './Icon';
import { duration } from './motion';
import { lastPress } from './origin';
import { whenClear } from './sheetLeaving';
import { Pressable, ReachReset } from './Pressable';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';
import { radii, spacing, typography } from './tokens';
import { Modal } from './Modal';
import { useAnimated } from './useAnimated';

/** One way on from the button: its words, its picture, and what it does. */
export interface PlusMenuItem {
  key: string;
  label: string;
  /** The picture in its disc. */
  art: ReactNode;
  /** The way taken last, ringed. */
  chosen?: boolean;
  onPress: () => void;
  testID?: string;
}

/** How big each way's disc is, and the gap between them. */
const DISC = 56;
const GAP = 14;
/** The button's own picture. */
const GLYPH = 22;
/** The ring round the way taken last. */
const RING = 3;
/** How far behind the one before it each way arrives. */
const STAGGER_MS = 45;
/** How long a chosen way waits for the menu to go before it opens, so what it opens is not drawn under it. */
const AFTER_CLOSE_MS = 120;

/**
 * A button opened into its ways: the page dims, the button turns into a ✕, and each way comes out of it in a column with
 * its name on a pill beside its disc, one after another. It is a "+" unless the button that opens it shows something else
 * (`icon`). It grows downward from the top of the screen and upward from the bottom. The ✕, the dimmed page or the back
 * button close it; a chosen way runs once it has gone. Under Reduce Motion it only fades.
 */
export function PlusMenu({
  visible,
  items,
  icon = 'plus',
  title,
  onClose,
  testID,
}: {
  visible: boolean;
  /** What the button that opens it shows, which turns into the ✕. */
  icon?: IconName;
  items: readonly PlusMenuItem[];
  /** What the ways are for, for screen readers ("New post"). */
  title: string;
  onClose: () => void;
  testID?: string;
}): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [up, setUp] = useState(false);
  const [anchor, setAnchor] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const open = useAnimated(0);
  // One for each way; a page may have more ways once it is read.
  const count = items.length;
  const each = useMemo(() => Array.from({ length: count }, () => new Animated.Value(0)), [count]);
  const chosen = useRef<PlusMenuItem | null>(null);

  // Where the button is: the press that opened it, read again a frame later where the platform measures after the press.
  useEffect(() => {
    if (!visible) return;
    const fallback = { x: window.width - insets.right - spacing.md - MIN_TOUCH_TARGET, y: insets.top + spacing.sm, width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET };
    setAnchor(lastPress() ?? fallback);
    const frame = requestAnimationFrame(() => {
      const pressed = lastPress();
      if (pressed) setAnchor(pressed);
    });
    return () => cancelAnimationFrame(frame);
  }, [visible, window.width, insets.right, insets.top]);

  // Only opening and closing start motion; the values are made once, and the rest is read as it is at that moment.
  const move = useEffectEvent((opening: boolean) => {
    if (opening) {
      setUp(true);
      haptic('select');
      if (reduce) {
        open.setValue(1);
        each.forEach((v) => v.setValue(1));
        return;
      }
      springTo(open, 1, 'chrome').start();
      Animated.stagger(STAGGER_MS, each.map((v) => springTo(v, 1, 'release'))).start();
      return;
    }
    if (!up) return;
    const leave = Animated.parallel([timing(open, 0, duration.base), ...each.map((v) => timing(v, 0, duration.quick))]);
    const done = (): void => {
      setUp(false);
      const action = chosen.current;
      chosen.current = null;
      if (action) setTimeout(() => whenClear(action.onPress), AFTER_CLOSE_MS);
    };
    if (reduce) {
      open.setValue(0);
      each.forEach((v) => v.setValue(0));
      done();
    } else leave.start(done);
  });
  useEffect(() => move(visible), [visible]);

  if (!anchor) return null;
  // Below a button in the top half of the screen, above one in the bottom half.
  const downward = anchor.y + anchor.height / 2 < window.height / 2;
  const centre = anchor.x + anchor.width / 2;
  // The discs line up under the button and the names reach back across the page, whichever side it is on.
  const atRight = centre > window.width / 2;
  const side = atRight ? { right: Math.max(window.width - (centre + DISC / 2), spacing.sm) } : { left: Math.max(centre - DISC / 2, spacing.sm) };
  const start = downward ? anchor.y + anchor.height + GAP : undefined;
  const end = downward ? undefined : window.height - anchor.y + GAP;
  const turn = open.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '135deg'] });

  return (
    <Modal visible={up} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {/* The page under it no longer caps what reaches: the ways start afresh. */}
      <ReachReset>
        <View style={styles.fill} accessibilityViewIsModal onAccessibilityEscape={onClose} testID={testID} accessibilityLabel={title}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim, opacity: open }]}>
            <Pressable style={styles.fill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} />
          </Animated.View>

          <View
            style={[
              styles.column,
              side,
              { alignItems: atRight ? 'flex-end' : 'flex-start', flexDirection: downward ? 'column' : 'column-reverse' },
              start !== undefined ? { top: start } : { bottom: end },
            ]}
            pointerEvents="box-none"
          >
            {items.map((item, i) => {
              const p = each[i]!;
              return (
                <Animated.View
                  key={item.key}
                  style={{
                    opacity: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
                    transform: [
                      { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [(downward ? -1 : 1) * (DISC + GAP) * (i + 0.6), 0] }) },
                      { scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
                    ],
                  }}
                >
                  <Pressable
                    onPress={() => {
                      haptic('tap');
                      chosen.current = item;
                      onClose();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    accessibilityState={item.chosen === undefined ? undefined : { selected: item.chosen }}
                    testID={item.testID}
                    style={({ pressed }) => [styles.way, { flexDirection: atRight ? 'row' : 'row-reverse' }, pressed && styles.held]}
                  >
                    <View style={[styles.name, { backgroundColor: colors.panel, shadowColor: colors.softShadow }]}>
                      <Text style={[styles.nameText, { color: colors.textPrimary }]} numberOfLines={2}>
                        {item.label}
                      </Text>
                    </View>
                    <View style={[styles.disc, item.chosen && { borderWidth: RING, borderColor: colors.accent }, { backgroundColor: colors.panel, shadowColor: colors.softShadow }]} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                      {item.art}
                    </View>
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>

          {/* The button itself, over the dimmed page where it stood, turned into a ✕. */}
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            testID={testID ? `${testID}-close` : undefined}
            style={[styles.plus, { left: anchor.x, top: anchor.y, width: anchor.width, height: anchor.height, backgroundColor: colors.panel }]}
          >
            {/* A "+" turned is a ✕ already; any other picture turns away as the ✕ turns in. */}
            {icon === 'plus' ? null : (
              <Animated.View style={[styles.mark, { opacity: open.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp' }), transform: [{ rotate: turn }] }]}>
                <Icon name={icon} size={GLYPH} color={colors.textPrimary} />
              </Animated.View>
            )}
            <Animated.View style={[styles.mark, icon !== 'plus' && { opacity: open.interpolate({ inputRange: [0.4, 1], outputRange: [0, 1], extrapolate: 'clamp' }) }, { transform: [{ rotate: turn }] }]}>
              <Icon name="plus" size={GLYPH} color={colors.textPrimary} />
            </Animated.View>
          </Pressable>
        </View>
      </ReachReset>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  column: { position: 'absolute', gap: GAP },
  way: { alignItems: 'center', gap: spacing.sm },
  held: { transform: [{ scale: 0.96 }] },
  name: {
    maxWidth: 220,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  nameText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  plus: { position: 'absolute', borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  mark: { position: 'absolute' },
});
