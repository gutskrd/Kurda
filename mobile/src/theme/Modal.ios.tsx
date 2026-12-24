import { useEffect, useState } from 'react';
import { Modal as SystemModal, type ModalProps } from 'react-native';
import { useGoneWithPage } from './goneWithPage';
import { whenClear, whenNoSheet } from './sheetLeaving';
import { useInSheet } from './SheetSlot';

/**
 * A page over the whole screen, shown once no sheet stands in its way: the system drops one asked for while a sheet is
 * up or sliding off, and it would then never be seen. One opened from inside a sheet stands over that sheet. It goes
 * with the page it stands on.
 */
export function Modal({ visible = true, ...props }: ModalProps): React.JSX.Element {
  const [clear, setClear] = useState(false);
  const inside = useInSheet();
  useGoneWithPage({ visible, onRequestClose: props.onRequestClose });
  useEffect(() => {
    if (!visible) return setClear(false);
    return (inside ? whenClear : whenNoSheet)(() => setClear(true));
  }, [visible, inside]);
  return <SystemModal {...props} visible={visible && clear} />;
}
