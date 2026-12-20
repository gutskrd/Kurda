import type { Ref } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, type ScrollViewProps } from 'react-native';
import { KEYBOARD_ROOM } from './keyboard';

/**
 * A scroller holding text fields, kept clear of the keyboard: iOS insets the scroller itself, while Android draws edge
 * to edge and resizes nothing, so the view gives up the keyboard's height there (keyboard.ts).
 */
export function KeyboardScrollView({ ref, ...props }: ScrollViewProps & { ref?: Ref<ScrollView> }): React.JSX.Element {
  return (
    <KeyboardAvoidingView style={styles.flex} behavior={KEYBOARD_ROOM} enabled={Platform.OS === 'android'}>
      <ScrollView ref={ref} keyboardShouldPersistTaps="handled" {...props} automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
