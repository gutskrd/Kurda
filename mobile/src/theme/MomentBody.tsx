import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLargeText } from '../a11y/useFontScale';
import { ScrollView } from './Scroll';
import { spacing } from './tokens';

/**
 * What a moment that fills the screen says (a badge earned, a gift opened): the picture and the words in the middle,
 * the ways on under them, clear of the phone's edges. What does not fit scrolls; in large letters the ways on stay in
 * reach at the foot instead.
 */
export function MomentBody({ ways, waysStyle, columnStyle, testID, children }: {
  /** The buttons; one of them leaves. */
  ways: ReactNode;
  waysStyle?: StyleProp<ViewStyle>;
  columnStyle?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const large = useLargeText();
  return (
    <View style={styles.fill} accessibilityViewIsModal testID={testID}>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.middle, { paddingTop: insets.top + spacing.lg, paddingBottom: large ? spacing.md : insets.bottom + spacing.lg }]}
        alwaysBounceVertical={false}
      >
        <View style={[styles.column, columnStyle]}>
          {children}
          {large ? null : <View style={[styles.ways, waysStyle]}>{ways}</View>}
        </View>
      </ScrollView>
      {large ? <View style={[styles.ways, styles.foot, { paddingBottom: insets.bottom + spacing.md }]}>{ways}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignSelf: 'stretch' },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  column: { width: '100%', maxWidth: 420, alignItems: 'center' },
  ways: { alignSelf: 'stretch' },
  foot: { alignSelf: 'center', width: '100%', maxWidth: 420, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
});
