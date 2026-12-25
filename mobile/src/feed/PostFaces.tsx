import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import type { PostReacted } from '@kurda/shared';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { FaceRound } from '../roj/FaceRound';
import { Reacted } from '../roj/Reacted';
import { usePop } from '../theme/animate';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import type { Mine } from './usePostEngagement';

/** The faces on a post: the reader's own in the button they gave it with, and a few of everybody else's. */

/** One's own reaction in the button's place: the face, or the emoji alone at the glyph's own size. It pops as it is given. */
export function MineMark({ mine, size, ink }: { mine: Mine; size: number; ink?: string }): React.JSX.Element {
  const { scale, run } = usePop();
  const was = useRef(mine.mark);
  useEffect(() => {
    if (was.current === mine.mark) return;
    was.current = mine.mark;
    run();
  }, [mine.mark, run]);
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <FaceRound mark={mine.mark} face={mine.face} size={size} ground="none" ink={ink} />
    </Animated.View>
  );
}

/** Everybody else's: a few in a pile with how many more there are. A tap shows them all. */
export function OthersReacted({ reacted, size, ink, line, onPress }: { reacted: PostReacted; size: number; ink?: string; line?: string; onPress: () => void }): React.JSX.Element | null {
  const { t, locale } = useI18n();
  if (reacted.count === 0) return null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t('chat.reactions.label')} (${formatNumber(reacted.count, locale)})`}
      reachSize={{ height: size + 2 * EDGE }}
      testID="post-reacted"
      style={({ pressed }) => [styles.pile, pressed && heldDim]}
    >
      <View pointerEvents="none">
        <Reacted {...reacted} size={size} ink={ink} line={line} />
      </View>
    </Pressable>
  );
}

const EDGE = 2;

const styles = StyleSheet.create({ pile: { alignSelf: 'flex-start' } });
