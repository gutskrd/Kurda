import type { ModalProps } from 'react-native';
import { useOnLeave } from '../navigation/useOnLeave';

/** Closes a page over the whole screen, as Android's back does, when another page comes in front of the one it stands on. */
export function useGoneWithPage({ visible = true, onRequestClose }: Pick<ModalProps, 'visible' | 'onRequestClose'>): void {
  useOnLeave(() => {
    if (visible) onRequestClose?.({} as Parameters<NonNullable<ModalProps['onRequestClose']>>[0]);
  });
}
