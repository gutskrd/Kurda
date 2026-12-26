import { type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { FullWindowOverlay } from 'react-native-screens';

/**
 * A layer over the whole window, sheets and all. Touches beside what is in it go to the screen under it, and a screen
 * reader still reaches that screen, unless it is `modal`. It has a gesture root of its own, being outside the app's.
 */
export function OverSheets({ children, modal = false }: { children: ReactNode; modal?: boolean }): React.JSX.Element {
  return (
    <FullWindowOverlay unstable_accessibilityContainerViewIsModal={modal}>
      <GestureHandlerRootView pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        {children}
      </GestureHandlerRootView>
    </FullWindowOverlay>
  );
}
