import { useEffect, useEffectEvent } from 'react';
import { setLeaveGuard } from '../nav';
import { useDialogs } from './Dialog';

/** While `dirty`, leaving the page (a link, Back, closing the tab) asks first, so unsaved words are not lost by a slip. */
export function useLeaveGuard(dirty: boolean, question: { title: string; body: string }): void {
  const dialogs = useDialogs();
  const ask = useEffectEvent(() => dialogs.confirm({ ...question, confirmLabel: 'Leave', cancelLabel: 'Stay', tone: 'danger' }));
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent): void => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    setLeaveGuard(() => ask());
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      setLeaveGuard(null);
    };
  }, [dirty]);
}
