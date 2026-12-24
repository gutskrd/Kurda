import { StyleSheet } from 'react-native';
import { Icon, type IconName } from './Icon';
import { pressedDim } from './motion';
import { Pressable } from './Pressable';
import { useTheme } from './ThemeProvider';
import { radii } from './tokens';

/** Its width and height: a whole thumb, so two of them side by side are never mixed up. */
export const PICTURE_BUTTON = 48;

/**
 * One thing to do with a person or a row, as a round picture: a speech bubble to write to them, a game controller to
 * play. The words are its name for a screen reader. `accent` marks the one to try first where two stand together.
 */
export function PictureButton({
  icon,
  label,
  onPress,
  accent = false,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  accent?: boolean;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [styles.button, { backgroundColor: accent ? colors.accentSoft : colors.controlTrack, opacity: pressed ? pressedDim : 1 }]}
    >
      <Icon name={icon} size={26} color={accent ? colors.accentText : colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: PICTURE_BUTTON, height: PICTURE_BUTTON, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
