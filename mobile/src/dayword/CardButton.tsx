import { StyleSheet } from 'react-native';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useDirection } from '../reports/direction';
import { Icon, type IconName } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';

/** A button on a word's card: a wash of the card's own ink, round where it is a picture alone, else as wide as it may be. */
export function CardButton({
  icon,
  label,
  bare = false,
  ink,
  on = false,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  /** Shows the picture alone; the label is then for screen readers. */
  bare?: boolean;
  ink: string;
  /** Lit, while what it plays is sounding. */
  on?: boolean;
  onPress: () => void;
  testID?: string;
}): React.JSX.Element {
  const dir = useDirection();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={[styles.button, bare ? styles.round : styles.wide, { flexDirection: dir.row, backgroundColor: `${ink}${on ? LIT : WASH}` }]}
    >
      <Icon name={icon} size={22} color={ink} />
      {bare ? null : (
        <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.label, { color: ink }]} numberOfLines={2} adjustsFontSizeToFit>
          {label}
        </Text>
      )}
    </PressableScale>
  );
}

/** How much of the ink the wash holds, as the two digits after its colour. */
const WASH = '1A';
const LIT = '38';
const SIDE = MIN_TOUCH_TARGET + 4;

const styles = StyleSheet.create({
  button: { minHeight: SIDE, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  round: { width: SIDE },
  wide: { flexGrow: 1, flexShrink: 1, paddingHorizontal: spacing.md - 2, paddingVertical: spacing.xs },
  label: { flexShrink: 1, fontSize: typography.sizes.text, lineHeight: 21, fontWeight: typography.weights.semibold, textAlign: 'center' },
});
