import { useEffect, useEffectEvent, useState } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { messagePile, type MessageFace, type MessageReactionCount } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { Reacted } from '../roj/Reacted';
import { springTo } from '../theme/animate';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { useAnimated } from '../theme/useAnimated';

/** A round, and how tall the pile stands with the page round it. */
const ROUND = 28;
const EDGE = 2;
export const PILE_HEIGHT = ROUND + 2 * EDGE;

/**
 * Who reacted to a chat message, at its foot: a few small rounds, faces first, the last with how many more there are. A tap
 * shows everybody. One that comes while the thread is open springs in; what a thread opens with is simply there.
 */
export function MessagePile({
  reactions,
  faces,
  onOpen,
  away,
  style,
}: {
  reactions: readonly MessageReactionCount[] | undefined;
  faces: readonly MessageFace[] | undefined;
  onOpen: () => void;
  /** Its message is lifted out into its menu, and takes the pile with it out of sight. */
  away?: boolean;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const { count, rounds } = messagePile(reactions, faces);
  // Whether there was a pile as the message was first drawn.
  const [opening, setOpening] = useState(count > 0);
  if (count === 0) {
    if (opening) setOpening(false);
    return null;
  }
  const said = (reactions ?? []).map((r) => (r.emoji === 'now' ? t('roj.face.now') : `${r.emoji} ${formatNumber(r.count, locale)}`)).join(', ');
  return (
    <Coming spring={!opening} style={style}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${t('chat.reactions.label')}: ${said}`}
        reachSize={{ width: PILE_HEIGHT, height: PILE_HEIGHT }}
        testID="message-pile"
        style={({ pressed }) => (away ? styles.away : pressed && heldDim)}
      >
        <View pointerEvents="none">
          <Reacted count={count} latest={rounds} size={ROUND} ink={colors.textPrimary} line={colors.background} ground={colors.background} />
        </View>
      </Pressable>
    </Coming>
  );
}

function Coming({ spring, style, children }: { spring: boolean; style?: StyleProp<ViewStyle>; children: React.ReactNode }): React.JSX.Element {
  const reduce = useReducedMotion();
  const play = spring && !reduce;
  const p = useAnimated(play ? 0 : 1);
  const arrive = useEffectEvent(() => {
    if (!play) return;
    const run = springTo(p, 1, 'release');
    run.start();
    return () => run.stop();
  });
  // Once, as it arrives.
  useEffect(() => arrive(), []);
  return <Animated.View style={[styles.pile, style, { opacity: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }), transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] }]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({ pile: { alignSelf: 'flex-start' }, away: { opacity: 0 } });
