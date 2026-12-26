import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react';
import { Animated, Keyboard, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { springTo, timing } from './animate';
import { Icon, type IconName } from './Icon';
import { Modal } from './Modal';
import { duration } from './motion';
import { PressAtOnce, Pressable, ReachReset } from './Pressable';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';
import { radii, spacing, typography } from './tokens';

/** Where the held thing is drawn, in the window's points. */
export interface HeldRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One thing that can be done with it. */
export interface HeldAction {
  key: string;
  label: string;
  icon: IconName;
  /** The picture points along the line, so it is mirrored where reading goes right to left. */
  points?: boolean;
  /** In red: it cannot be taken back in a tap. */
  destructive?: boolean;
  onPress: () => void;
}

/**
 * Where something stands at rest that was measured while it sank under the finger. `around` is what sank, `size` the thing's
 * own size as laid out. A point is added on its inner side, so words lifted out never break where they did not before.
 */
export function atRest(seen: HeldRect, around: HeldRect, size: { width: number; height: number } | null, side: 'left' | 'right'): HeldRect {
  const by = size && size.width > 0 && seen.width > 0 ? size.width / seen.width : 1;
  const middle = { x: around.x + around.width / 2, y: around.y + around.height / 2 };
  const x = middle.x + (seen.x - middle.x) * by;
  return { x: side === 'right' ? x - 1 : x, y: middle.y + (seen.y - middle.y) * by, width: seen.width * by + 1, height: seen.height * by };
}

/** One action's row, the list's inner padding, and its width. */
export const ACTION_ROW = 48;
const ACTIONS_PAD = 6;
export const ACTIONS_WIDTH = 272;
/** Between the bar, the held thing and the actions; and the least room kept from the screen's edges. */
const GAP = spacing.sm;
const EDGE = spacing.sm;
/** How long a chosen action waits for the menu to go, so a question or sheet it opens is not drawn under it. */
const AFTER_CLOSE_MS = 120;
/** Over everything but a card of many, so nothing beside it is looked at. */
const DEEP = 'rgba(0,0,0,0.86)';

/** Where the menu's parts go: the bar over the held thing, the thing itself, and the actions under or over it. */
export interface MenuPlacement {
  barTop: number;
  previewTop: number;
  /** Its drawn height, less what does not fit (one that is very long is shown from its start). */
  previewHeight: number;
  actionsTop: number;
  /** The actions stand over the held thing. */
  over: boolean;
  /** The bar and the actions line up with its outer edge, kept on screen. */
  bar: { left: number } | { right: number };
  actions: { left: number } | { right: number };
}

const actionsHeight = (rows: number): number => (rows > 0 ? rows * ACTION_ROW + 2 * ACTIONS_PAD : 0);

/**
 * Where the menu's parts go, pure for the tests. The held thing stays where it was when everything fits around it; near
 * the top or bottom of the screen the whole stack moves just enough to fit between `top` and `bottom`.
 */
export function placeMenu({
  anchor,
  side,
  width,
  top,
  bottom,
  bar,
  rows,
  over = false,
}: {
  anchor: HeldRect;
  side: 'left' | 'right';
  /** The window's width. */
  width: number;
  /** The highest and lowest points the menu may reach: under the status bar, over the home bar or keyboard. */
  top: number;
  bottom: number;
  /** The size of a bar over it, or null for none. */
  bar: { width: number; height: number } | null;
  /** How many actions are listed. */
  rows: number;
  /** The actions go over the held thing where they fit there. */
  over?: boolean;
}): MenuPlacement {
  const clamp = (v: number, most: number): number => Math.max(EDGE, Math.min(v, most));
  const along = (w: number): { left: number } | { right: number } =>
    side === 'right' ? { right: clamp(width - (anchor.x + anchor.width), width - EDGE - w) } : { left: clamp(anchor.x, width - EDGE - w) };
  const beside = { bar: along(bar?.width ?? 0), actions: along(ACTIONS_WIDTH) };
  const actions = actionsHeight(rows);
  const above = anchor.y - GAP - actions;
  if (over && !bar && rows > 0 && above >= top && anchor.y + anchor.height <= bottom) {
    return { barTop: above, previewTop: anchor.y, previewHeight: anchor.height, actionsTop: above, over: true, ...beside };
  }
  const barSpace = bar ? bar.height + GAP : 0;
  const actionsSpace = actions > 0 ? GAP + actions : 0;
  const previewHeight = Math.max(0, Math.min(anchor.height, bottom - top - barSpace - actionsSpace));
  const start = Math.max(top, Math.min(anchor.y - barSpace, bottom - (barSpace + previewHeight + actionsSpace)));
  const previewTop = start + barSpace;
  return { barTop: start, previewTop, previewHeight, actionsTop: previewTop + previewHeight + GAP, over: false, ...beside };
}

/** The top of the keyboard while it is up, which the menu stops short of; null when it is down or the platform cannot say. */
function keyboardTop(): number | null {
  const metrics = typeof Keyboard.metrics === 'function' ? Keyboard.metrics() : undefined;
  return metrics ? metrics.screenY : null;
}

/**
 * The menu of something held down: the screen dims, the thing is lifted out where it was, and what can be done with it
 * stands beside it. An action runs once the menu has gone, so a question it asks is not drawn under it. The dimmed
 * screen, the back button or a screen reader's escape close it with nothing done. Under Reduce Motion it only fades.
 */
export function HeldMenu({
  anchor,
  side,
  preview,
  bar,
  actions,
  over = false,
  deep = false,
  testID,
  onClose,
}: {
  anchor: HeldRect;
  /** The side of the screen it is on, which the bar and actions line up with. */
  side: 'left' | 'right';
  /** The held thing as its screen draws it. */
  preview: ReactNode;
  /** A bar of its own over it. `draw` is given the way to close the menu. */
  bar?: { width: number; height: number; draw: (close: () => void) => ReactNode };
  actions: readonly HeldAction[];
  over?: boolean;
  /** Everything else goes nearly black, so one card of many stands alone. */
  deep?: boolean;
  /** Names the menu `<testID>-menu` and its actions `<testID>-<key>`. */
  testID: string;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const p = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const leaving = useRef(false);

  const arrive = useEffectEvent(() => {
    if (reduce) return;
    const run = springTo(p, 1, 'chrome');
    run.start();
    return () => run.stop();
  });
  // Once, as the menu opens.
  useEffect(() => arrive(), []);

  /** Closes the menu, then runs `then`. */
  const close = (then?: () => void): void => {
    if (leaving.current) return;
    leaving.current = true;
    const done = (): void => {
      onClose();
      if (then) setTimeout(then, AFTER_CLOSE_MS);
    };
    if (reduce) done();
    else timing(p, 0, duration.quick).start(done);
  };

  const place = placeMenu({
    anchor,
    side,
    width: window.width,
    top: insets.top + EDGE,
    bottom: Math.min(window.height - insets.bottom, keyboardTop() ?? Infinity) - EDGE,
    bar: bar ?? null,
    rows: actions.length,
    over,
  });
  const clipped = place.previewHeight < anchor.height;

  return (
    <Modal visible transparent animationType="none" onRequestClose={() => close()} statusBarTranslucent>
      <ReachReset>
        <PressAtOnce>
          <View style={styles.fill} accessibilityViewIsModal onAccessibilityEscape={() => close()} testID={`${testID}-menu`}>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: deep ? DEEP : colors.scrim, opacity: p }]}>
              <Pressable style={styles.fill} onPress={() => close()} accessibilityRole="button" accessibilityLabel={t('common.close')} reach="none" />
            </Animated.View>

            {/* Over the dimmed screen where it was held; moved only as far as the menu needs to fit. */}
            <Animated.View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[
                styles.preview,
                clipped && styles.clipped,
                { left: anchor.x, width: anchor.width, top: place.previewTop, height: place.previewHeight },
                { transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [anchor.y - place.previewTop, 0] }) }] },
              ]}
            >
              {preview}
            </Animated.View>

            {bar ? (
              <Animated.View
                style={[
                  styles.bar,
                  place.bar,
                  { top: place.barTop, width: bar.width, height: bar.height, backgroundColor: colors.panel, shadowColor: colors.softShadow },
                  { opacity: p, transformOrigin: `${side} bottom`, transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] },
                ]}
              >
                {bar.draw(() => close())}
              </Animated.View>
            ) : null}

            {actions.length > 0 ? (
              <Animated.View
                style={[
                  styles.actions,
                  place.actions,
                  { top: place.actionsTop, backgroundColor: colors.panel, shadowColor: colors.softShadow },
                  { opacity: p, transformOrigin: `${side} ${place.over ? 'bottom' : 'top'}`, transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] },
                ]}
              >
                {actions.map((action) => {
                  const ink = action.destructive ? colors.danger : colors.textPrimary;
                  return (
                    <Pressable
                      key={action.key}
                      onPress={() => close(action.onPress)}
                      accessibilityRole="button"
                      accessibilityLabel={action.label}
                      testID={`${testID}-${action.key}`}
                      style={({ pressed }) => [styles.action, { flexDirection: dir.row }, pressed && { backgroundColor: colors.controlTrack }]}
                    >
                      <Icon name={action.icon} size={22} color={ink} style={action.points ? dir.flip : undefined} />
                      <Text style={[styles.actionLabel, dir.text, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                        {action.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </Animated.View>
            ) : null}
          </View>
        </PressAtOnce>
      </ReachReset>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  preview: { position: 'absolute' },
  // Too tall for the screen, it is shown from its start.
  clipped: { overflow: 'hidden' },
  // Floating over the dimmed screen: a raised pill and a raised card.
  bar: {
    position: 'absolute',
    borderRadius: radii.pill,
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  actions: {
    position: 'absolute',
    width: ACTIONS_WIDTH,
    paddingVertical: ACTIONS_PAD,
    borderRadius: radii.md,
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  // Inset from the card's sides, so a held row's rounded fill stays inside its corners.
  action: { height: ACTION_ROW, alignItems: 'center', gap: spacing.ms, marginHorizontal: ACTIONS_PAD, paddingHorizontal: spacing.md - ACTIONS_PAD, borderRadius: radii.sm },
  actionLabel: { flex: 1, fontSize: typography.sizes.text },
});
