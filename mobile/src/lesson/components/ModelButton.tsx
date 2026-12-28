import { StyleSheet, View } from 'react-native';
import { radii } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeProvider';
import { Icon } from '../../theme/Icon';
import { useValley } from '../ValleyScope';

/**
 * The lesson's round play mark: a play icon on the lesson's ink, becoming a sounding speaker ringed in green while it
 * plays. Used in speech bubbles and on listening clips. Only the look: whatever holds it handles the press and the label.
 */
export function PlayDisc({ size, playing }: { size: number; playing: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const valley = useValley();
  return (
    <View
      style={[styles.disc, { width: size, height: size, backgroundColor: valley.red, borderColor: playing ? colors.accent : valley.red }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* The play and speaker icons point the same way in every language. */}
      <Icon name={playing ? 'speaker-high' : 'audio-play'} size={Math.round(size * (playing ? 0.5 : 0.42))} color={valley.onRed} />
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { borderRadius: radii.pill, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
