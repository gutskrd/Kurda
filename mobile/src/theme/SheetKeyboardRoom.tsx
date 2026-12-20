import { useRef, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { KEYBOARD_ROOM } from './keyboard';

/**
 * Keyboard room inside a page sheet. iOS sets the sheet below the top of the screen while the keyboard's edge is counted
 * from the window's top, so the view measures where the sheet starts and offsets by it, or the last field stays hidden.
 */
export function SheetKeyboardRoom({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }): React.JSX.Element {
  const holder = useRef<View>(null);
  const [top, setTop] = useState(0);
  return (
    <View ref={holder} style={styles.flex} onLayout={() => holder.current?.measureInWindow?.((_x, y) => setTop(Math.max(0, Math.round(y))))}>
      <KeyboardAvoidingView style={[styles.flex, style]} behavior={KEYBOARD_ROOM} keyboardVerticalOffset={top}>
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
