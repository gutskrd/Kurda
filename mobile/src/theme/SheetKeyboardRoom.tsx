import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { KeyboardFollow } from './KeyboardFollow';

/**
 * Keyboard room inside a page sheet. A sheet starts below the top of the screen but reaches down to its bottom edge, so
 * the keyboard's own height is the room it needs, wherever the sheet stands.
 */
export function SheetKeyboardRoom({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }): React.JSX.Element {
  return (
    <View style={[styles.flex, style]}>
      <KeyboardFollow>{children}</KeyboardFollow>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
