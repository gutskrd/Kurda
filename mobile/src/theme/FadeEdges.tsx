import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { clearOf } from './palette';
import { layout } from './tokens';
import { useTheme } from './ThemeProvider';

/**
 * A sideways row that melts into the page at both sides, so a card running past the edge reads as more to come
 * rather than one sliced off. The page's colour is laid over the row's inset at each side: at rest it covers only
 * the empty inset, and only what scrolls under it fades. `style` places the row as its scroller was placed.
 */
export function FadeEdges({
  style,
  ground,
  width = layout.gutter,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  /** What the row sits on, when it is not the page: a sheet or a panel. */
  ground?: string;
  /** How far in from each side the fade reaches: the row's inset. */
  width?: number;
  children: ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  const solid = ground ?? colors.background;
  const clear = clearOf(solid);
  return (
    <View style={style} testID="fade-edges">
      {children}
      <LinearGradient
        colors={[solid, clear]}
        start={START}
        end={END}
        style={[styles.edge, { left: 0, width }]}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <LinearGradient
        colors={[clear, solid]}
        start={START}
        end={END}
        style={[styles.edge, { right: 0, width }]}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    </View>
  );
}

const START = { x: 0, y: 0 };
const END = { x: 1, y: 0 };

const styles = StyleSheet.create({
  edge: { position: 'absolute', top: 0, bottom: 0 },
});
