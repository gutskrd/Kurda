import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { MESSAGE_REACTIONS, type MessageReaction } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { springTo } from '../theme/animate';
import { HeldMenu, type HeldRect } from '../theme/HeldMenu';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, typography } from '../theme/tokens';
import { reactionLabel, type MessageAction, type MessageOptions } from './messageOptions';

/** One emoji's button in the bar, the bar's inner padding and the gap between buttons. */
const EMOJI = 44;
const BAR_PAD = 6;
const EMOJI_GAP = 2;
export const REACTION_BAR = {
  width: MESSAGE_REACTIONS.length * EMOJI + (MESSAGE_REACTIONS.length - 1) * EMOJI_GAP + 2 * BAR_PAD,
  height: EMOJI + 2 * BAR_PAD,
} as const;
/** How far behind the one before it each emoji pops in. */
const STAGGER_MS = 24;

/**
 * A held chat message's menu, as messaging apps draw it (theme/HeldMenu.tsx): the six reactions sit over the message in
 * a bar and its actions (Copy, Unsend, Report) under it. The reader's own reaction is drawn as chosen, and choosing it
 * again takes it off. A reaction shows on the message at once while the menu goes.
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
  side: 'left' | 'right';
  /** The message as the thread draws it. */
  preview: ReactNode;
  react?: MessageOptions['react'];
  actions: readonly MessageAction[];
  onClose: () => void;
}): React.JSX.Element {
  return (
    <HeldMenu
      anchor={anchor}
      side={side}
      preview={preview}
      bar={react ? { ...REACTION_BAR, draw: (close) => <Reactions react={react} onDone={close} /> } : undefined}
      actions={actions}
      testID="message"
      onClose={onClose}
    />
  );
}

function Reactions({ react, onDone }: { react: NonNullable<MessageOptions['react']>; onDone: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const pops = useRef(MESSAGE_REACTIONS.map(() => new Animated.Value(reduce ? 1 : 0))).current;
  const arrive = useEffectEvent(() => {
    if (reduce) return;
    const run = Animated.stagger(STAGGER_MS, pops.map((v) => springTo(v, 1, 'release')));
    run.start();
    return () => run.stop();
  });
  // Once, as the menu opens.
  useEffect(() => arrive(), []);
  return (
    <View style={[styles.bar, { flexDirection: dir.row }]}>
      {MESSAGE_REACTIONS.map((emoji: MessageReaction, i) => {
        const chosen = react.mine === emoji;
        return (
          <Animated.View key={emoji} style={{ opacity: pops[i], transform: [{ scale: pops[i]!.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
            <Pressable
              onPress={() => {
                haptic('select');
                react.onReact(chosen ? null : emoji);
                onDone();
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
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { padding: BAR_PAD, gap: EMOJI_GAP, alignItems: 'center' },
  emojiButton: { width: EMOJI, height: EMOJI, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  // A pressed emoji swells toward the finger, as it is about to land on the message.
  emojiPressed: { transform: [{ scale: 1.25 }] },
  emoji: { fontSize: typography.sizes.title, lineHeight: 34, textAlign: 'center' },
});
