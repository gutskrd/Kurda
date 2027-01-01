import { StyleSheet, View } from 'react-native';
import Moving, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { decorative } from '../a11y/a11y';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { radii } from '../theme/tokens';
import { usePlate } from './ground/ChatGround';
import { REPLY_AT } from './useReplySwipe';

/**
 * The arrow in the room a pulled message leaves: it comes in with the pull, and stands whole where letting go will answer.
 * A thread holds dozens of messages, so each makes its arrow only once it is first pulled.
 */
export function ReplyArrow({ offset, right }: { offset: SharedValue<number>; /** Whether that room is at the right. */ right: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const plate = usePlate();
  const coming = useAnimatedStyle(() => ({
    opacity: interpolate(offset.get(), [8, REPLY_AT], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(offset.get(), [8, REPLY_AT - 1, REPLY_AT], [0.6, 0.86, 1], 'clamp') }],
  }));
  return (
    <Moving.View {...decorative()} pointerEvents="none" testID="reply-arrow" style={[styles.arrow, right ? styles.right : styles.left, coming]}>
      {/* On a picture it stands on the same plate as the words beside the bubbles. */}
      <View style={plate ? [styles.plate, { backgroundColor: plate.backgroundColor }] : null}>
        <Icon name="reply" size={22} color={colors.accentText} style={dir.flip} />
      </View>
    </Moving.View>
  );
}

const styles = StyleSheet.create({
  arrow: { position: 'absolute', top: 0, bottom: 0, width: 40, alignItems: 'center', justifyContent: 'center' },
  right: { right: 0 },
  left: { left: 0 },
  plate: { borderRadius: radii.pill, padding: 6 },
});
