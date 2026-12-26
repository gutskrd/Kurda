import type { ReactNode, Ref } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, type ScrollViewProps } from 'react-native';
import { ScrollView } from './Scroll';
import { KEYBOARD_ROOM } from './keyboard';

/** For a scroller with text fields: iOS insets the scroller itself while the keyboard is up. */
export const KEYBOARD_INSETS = Platform.OS === 'ios';

/** The room around such a scroller. Android draws edge to edge and resizes nothing, so there it gives up the keyboard's height (keyboard.ts). */
export function KeyboardRoom({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <KeyboardAvoidingView style={styles.flex} behavior={KEYBOARD_ROOM} enabled={Platform.OS === 'android'}>
      {children}
    </KeyboardAvoidingView>
  );
}

/** A scroller holding text fields, kept clear of the keyboard. A list does the same with `KeyboardRoom` and `KEYBOARD_INSETS`. */
export function KeyboardScrollView({ ref, ...props }: ScrollViewProps & { ref?: Ref<ScrollView> }): React.JSX.Element {
  return (
    <KeyboardRoom>
      <ScrollView ref={ref} keyboardShouldPersistTaps="handled" {...props} automaticallyAdjustKeyboardInsets={KEYBOARD_INSETS} />
    </KeyboardRoom>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
