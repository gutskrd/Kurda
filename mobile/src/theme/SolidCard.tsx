import { StyleSheet, View, type ViewStyle } from 'react-native';
import { floating } from './floating';
import { useTheme } from './ThemeProvider';

/**
 * What a floating card that carries words is made of: the bar's solid fill, its lift, and a line of light round its edge.
 * It is never the phone's own glass (theme/LiquidGlass.tsx), which turns light or dark with whatever lies beneath it,
 * whichever scheme it is asked for, and would leave white words on white. `SolidEdge` goes first inside the card.
 */
export function useSolidCard(lift: 'control' | 'raised' = 'raised'): ViewStyle[] {
  const { colors } = useTheme();
  return [floating[lift], { backgroundColor: colors.barFill, shadowColor: colors.softShadow }];
}

export function SolidEdge({ radius }: { radius: number }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        styles.edge,
        { borderRadius: radius, borderTopColor: colors.glassRim, borderStartColor: colors.glassRimFar, borderEndColor: colors.glassRimFar, borderBottomColor: colors.glassRimFar },
      ]}
    />
  );
}

const styles = StyleSheet.create({ edge: { borderWidth: 1 } });
