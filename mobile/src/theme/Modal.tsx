import { Modal as SystemModal, StyleSheet, type ModalProps } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useGoneWithPage } from './goneWithPage';

/**
 * A page over the whole screen, gone with the page it stands on. An iPhone's also waits for a sheet to go first
 * (Modal.ios.tsx). Android gives it a window of its own, so what a finger drags in it needs its own gesture root.
 */
export function Modal({ children, ...props }: ModalProps): React.JSX.Element {
  useGoneWithPage(props);
  return (
    <SystemModal {...props}>
      <GestureHandlerRootView style={styles.root}>{children}</GestureHandlerRootView>
    </SystemModal>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
