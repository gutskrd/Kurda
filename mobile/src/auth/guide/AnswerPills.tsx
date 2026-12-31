import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import { useFontScale } from '../../a11y/useFontScale';
import { useDirection } from '../../reports/direction';
import { Icon, type IconName } from '../../theme/Icon';
import { PressableScale } from '../../theme/MotionParts';
import { Text } from '../../theme/Text';
import { usePageWidth } from '../../theme/pageWidth';
import type { Palette } from '../../theme/palette';
import { radii, spacing, typography } from '../../theme/tokens';
import { wordsCap } from '../../theme/wordWidth';

const ICON = 16;

/**
 * Whole answers to tap under a field: an address, or a few usernames. They grow with the reader's text only as far as
 * the longest stands on one line, and one longer than that takes a second: its end is what people check. `labelOf`
 * says what the tap does where the answer alone does not.
 */
export function AnswerPills({
  answers,
  icon,
  labelOf = (answer) => answer,
  onPick,
  disabled = false,
  start = false,
  colors,
  testID,
}: {
  answers: readonly string[];
  icon?: IconName;
  labelOf?: (answer: string) => string;
  onPick: (answer: string) => void;
  disabled?: boolean;
  /** Along the side the page is read from, where the words above stand there too; otherwise centred. */
  start?: boolean;
  colors: Palette;
  testID: string;
}): React.JSX.Element {
  const dir = useDirection();
  const fontScale = useFontScale({ max: Infinity });
  const page = usePageWidth();
  const [row, setRow] = useState<number | null>(null);
  const room = (row ?? page - spacing.lg * 2) - spacing.md * 2 - (icon ? spacing.sm + ICON : 0);
  const cap = wordsCap(answers, room, fontScale);
  return (
    <View style={[styles.row, { flexDirection: dir.row, justifyContent: start ? 'flex-start' : 'center' }]} onLayout={(e) => setRow(e.nativeEvent.layout.width)}>
      {answers.map((answer) => (
        <PressableScale
          key={answer}
          onPress={() => onPick(answer)}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={labelOf(answer)}
          style={[styles.pill, { backgroundColor: colors.controlTrack, flexDirection: dir.row }]}
          testID={testID}
        >
          <Text style={[styles.answer, { color: colors.textPrimary }]} numberOfLines={2} maxFontSizeMultiplier={cap}>
            {answer}
          </Text>
          {icon ? <Icon name={icon} size={ICON} color={colors.textSecondary} /> : null}
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexWrap: 'wrap', gap: spacing.sm },
  pill: {
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    maxWidth: '100%',
  },
  answer: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
