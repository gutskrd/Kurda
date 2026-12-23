import { Modal as SystemModal, type ModalProps } from 'react-native';
import { useGoneWithPage } from './goneWithPage';

/** A page over the whole screen, gone with the page it stands on. An iPhone's also waits for a sheet to go first (Modal.ios.tsx). */
export function Modal(props: ModalProps): React.JSX.Element {
  useGoneWithPage(props);
  return <SystemModal {...props} />;
}
