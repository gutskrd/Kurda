import { useEffect, useRef, useState } from 'react';
import { Modal as SystemModal, type ModalProps } from 'react-native';
import { useGoneWithPage } from './goneWithPage';
import { leftAtOnce, whenClear, whenNoSheet } from './sheetLeaving';
import { useInSheet } from './SheetSlot';

/**
 * A page over the whole screen, shown once no sheet stands in its way: the system drops one asked for while a sheet is
 * up or sliding off, and it would then never be seen. One opened from inside a sheet stands over that sheet. It goes
 * with the page it stands on, and what opens after it waits until the system says it has gone.
 */
export function Modal({ visible = true, onDismiss, ...props }: ModalProps): React.JSX.Element {
  const [clear, setClear] = useState(false);
  const inside = useInSheet();
  useGoneWithPage({ visible, onRequestClose: props.onRequestClose });
  useEffect(() => {
    if (!visible) return setClear(false);
    return (inside ? whenClear : whenNoSheet)(() => setClear(true));
  }, [visible, inside]);

  const shown = visible && clear;
  const gone = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!shown) return;
    return () => {
      gone.current = leftAtOnce();
    };
  }, [shown]);

  return (
    <SystemModal
      {...props}
      visible={shown}
      onDismiss={() => {
        gone.current?.();
        onDismiss?.();
      }}
    />
  );
}
