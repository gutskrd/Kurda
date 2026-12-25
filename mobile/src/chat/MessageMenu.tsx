import { Fragment, useEffect, useEffectEvent, useRef, type ReactNode } from 'react';
import { Animated, Keyboard, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MESSAGE_REACTIONS, type MessageReaction } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { springTo, timing } from '../theme/animate';
import { Icon } from '../theme/Icon';
import { duration } from '../theme/motion';
import { PressAtOnce, Pressable, ReachReset } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { Modal } from '../theme/Modal';
import { reactionLabel, type MessageAction, type MessageOptions } from './messageOptions';

/** Where the held message is drawn, in the window's points. */
export interface HeldRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One emoji's button in the bar, the bar's inner padding and the gap between buttons. */
const EMOJI = 44;
const BAR_PAD = 6;
const EMOJI_GAP = 2;
export const BAR_HEIGHT = EMOJI + 2 * BAR_PAD;
export const BAR_WIDTH = MESSAGE_REACTIONS.length * EMOJI + (MESSAGE_REACTIONS.length - 1) * EMOJI_GAP + 2 * BAR_PAD;
/** One action's row, the list's inner padding, and its width. */
export const ACTION_ROW = 48;
const ACTIONS_PAD = 6;
export const ACTIONS_WIDTH = 272;
/** Between the bar, the message and the actions; and the least room kept from the screen's edges. */
const GAP = spacing.sm;
const EDGE = spacing.sm;
/** How far behind the one before it each emoji pops in. */
const STAGGER_MS = 24;
/** How long a chosen action waits for the menu to go, so a question or sheet it opens is not drawn under it. */
const AFTER_CLOSE_MS = 120;

/** Where the menu's three parts go: the bar over the message, the message, the actions under it. */
export interface MenuPlacement {
  barTop: number;
  previewTop: number;
  /** The message's drawn height, less what does not fit (a very long message is shown from its start). */
  previewHeight: number;
  actionsTop: number;
  /** The bar and the actions line up with the message's outer edge, kept on screen. */
  bar: { left: number } | { right: number };
  actions: { left: number } | { right: number };
}

/**
 * Where the menu's parts go, pure for the tests. The message stays where it was held when everything fits around it;
 * near the top or bottom of the screen the whole stack moves just enough to fit between `top` and `bottom`.
 */
export function placeMenu({
  anchor,
  side,
  width,
  top,
  bottom,
  bar,
  rows,
}: {
  anchor: HeldRect;
  side: 'left' | 'right';
  /** The window's width. */
  width: number;
  /** The highest and lowest points the menu may reach: under the status bar, over the home bar or keyboard. */
  top: number;
  bottom: number;
  /** Whether there is a reaction bar. */
  bar: boolean;
  /** How many actions are listed. */
  rows: number;
}): MenuPlacement {
  const barSpace = bar ? BAR_HEIGHT + GAP : 0;
  const actionsSpace = rows > 0 ? GAP + rows * ACTION_ROW + (rows - 1) * StyleSheet.hairlineWidth + 2 * ACTIONS_PAD : 0;
  const previewHeight = Math.max(0, Math.min(anchor.height, bottom - top - barSpace - actionsSpace));
  const start = Math.max(top, Math.min(anchor.y - barSpace, bottom - (barSpace + previewHeight + actionsSpace)));
  const previewTop = start + barSpace;
  const clamp = (v: number, most: number): number => Math.max(EDGE, Math.min(v, most));
  const along = (w: number): { left: number } | { right: number } =>
    side === 'right' ? { right: clamp(width - (anchor.x + anchor.width), width - EDGE - w) } : { left: clamp(anchor.x, width - EDGE - w) };
  return { barTop: start, previewTop, previewHeight, actionsTop: previewTop + previewHeight + GAP, bar: along(BAR_WIDTH), actions: along(ACTIONS_WIDTH) };
}

/** The top of the keyboard while it is up, which the menu stops short of; null when it is down or the platform cannot say. */
function keyboardTop(): number | null {
  const metrics = typeof Keyboard.metrics === 'function' ? Keyboard.metrics() : undefined;
  return metrics ? metrics.screenY : null;
}

/**
 * A held chat message's menu, as messaging apps draw it: the thread dims, the message is lifted out where it was,
 * the six reactions sit over it in a bar and its actions (Copy, Unsend, Report) under it. The reader's own reaction
 * is drawn as chosen, and choosing it again takes it off. A reaction shows on the message at once while the menu goes;
 * an action runs once it has gone, so a question it asks is not drawn under it. The dimmed thread, the back button or
 * a screen reader's escape close it with nothing done. Under Reduce Motion it only fades.
 */
export function MessageMenu({
  anchor,
  side,
  preview,
  react,
  actions,
  onClose,
}: {
  anchor: HeldRect;
  /** The side of the screen the message is on, which the bar and actions line up with. */
  side: 'left' | 'right';
  /** The message as the thread draws it. */
  preview: ReactNode;
  react?: MessageOptions['react'];
  actions: readonly MessageAction[];
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const p = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const pops = useRef(MESSAGE_REACTIONS.map(() => new Animated.Value(reduce ? 1 : 0))).current;
  const leaving = useRef(false);

  const arrive = useEffectEvent(() => {
    if (reduce) return;
    const run = Animated.parallel([springTo(p, 1, 'chrome'), Animated.stagger(STAGGER_MS, pops.map((v) => springTo(v, 1, 'release')))]);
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

  const keyboard = keyboardTop();
  const place = placeMenu({
    anchor,
    side,
    width: window.width,
    top: insets.top + EDGE,
    bottom: Math.min(window.height - insets.bottom, keyboard ?? Infinity) - EDGE,
    bar: react !== undefined,
    rows: actions.length,
  });
  const corner = side === 'right' ? 'right' : 'left';
  const clipped = place.previewHeight < anchor.height;

  return (
    <Modal visible transparent animationType="none" onRequestClose={() => close()} statusBarTranslucent>
      <ReachReset>
        <PressAtOnce>
          <View style={styles.fill} accessibilityViewIsModal onAccessibilityEscape={() => close()} testID="message-menu">
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim, opacity: p }]}>
              <Pressable style={styles.fill} onPress={() => close()} accessibilityRole="button" accessibilityLabel={t('common.close')} reach="none" />
            </Animated.View>

            {/* The message, over the dimmed thread where it was held; moved only as far as the menu needs to fit. */}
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

            {react ? (
              <Animated.View
                style={[
                  styles.bar,
                  place.bar,
                  { top: place.barTop, flexDirection: dir.row, backgroundColor: colors.panel, shadowColor: colors.softShadow },
                  {
                    opacity: p,
                    transformOrigin: `${corner} bottom`,
                    transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
                  },
                ]}
              >
                {MESSAGE_REACTIONS.map((emoji: MessageReaction, i) => {
                  const chosen = react.mine === emoji;
                  return (
                    <Animated.View key={emoji} style={{ opacity: pops[i], transform: [{ scale: pops[i]!.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
                      <Pressable
                        onPress={() => {
                          haptic('select');
                          react.onReact(chosen ? null : emoji);
                          close();
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={reactionLabel(t, emoji, react.mine)}
                        accessibilityState={{ selected: chosen }}
                        testID={`react-${emoji}`}
                        style={({ pressed }) => [styles.emojiButton, chosen && { backgroundColor: colors.chosenFill }, pressed && styles.emojiPressed]}
                      >
                        <Text style={styles.emoji} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                          {emoji}
                        </Text>
                      </Pressable>
                    </Animated.View>
                  );
                })}
              </Animated.View>
            ) : null}

            {actions.length > 0 ? (
              <Animated.View
                style={[
                  styles.actions,
                  place.actions,
                  { top: place.actionsTop, backgroundColor: colors.panel, shadowColor: colors.softShadow },
                  { opacity: p, transformOrigin: `${corner} top`, transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] },
                ]}
              >
                {actions.map((action, i) => {
                  const ink = action.destructive ? colors.danger : colors.textPrimary;
                  return (
                    <Fragment key={action.key}>
                      {i > 0 ? <View style={[styles.divider, { backgroundColor: colors.separator }]} /> : null}
                      <Pressable
                        onPress={() => close(action.onPress)}
                        accessibilityRole="button"
                        accessibilityLabel={action.label}
                        testID={`message-${action.key}`}
                        style={({ pressed }) => [styles.action, { flexDirection: dir.row }, pressed && { backgroundColor: colors.controlTrack }]}
                      >
                        <Text style={[styles.actionLabel, dir.text, { color: ink }]} numberOfLines={1}>
                          {action.label}
                        </Text>
                        <Icon name={action.icon} size={20} color={ink} />
                      </Pressable>
                    </Fragment>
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
  // A message too tall for the screen is shown from its start.
  clipped: { overflow: 'hidden' },
  // Floating over the dimmed thread: a raised pill and a raised card.
  bar: {
    position: 'absolute',
    height: BAR_HEIGHT,
    width: BAR_WIDTH,
    padding: BAR_PAD,
    gap: EMOJI_GAP,
    alignItems: 'center',
    borderRadius: radii.pill,
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  emojiButton: { width: EMOJI, height: EMOJI, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  // A pressed emoji swells toward the finger, as it is about to land on the message.
  emojiPressed: { transform: [{ scale: 1.25 }] },
  emoji: { fontSize: typography.sizes.title, lineHeight: 34, textAlign: 'center' },
  actions: {
    position: 'absolute',
    width: ACTIONS_WIDTH,
    paddingVertical: ACTIONS_PAD,
    borderRadius: radii.lg,
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  // Inset from the card's sides, so a held row's rounded fill stays inside its corners.
  action: { height: ACTION_ROW, alignItems: 'center', gap: spacing.sm, marginHorizontal: ACTIONS_PAD, paddingHorizontal: spacing.md - ACTIONS_PAD, borderRadius: radii.md },
  actionLabel: { flex: 1, fontSize: typography.sizes.text },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: spacing.md },
});
