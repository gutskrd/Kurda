import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

/** What a sheet hears from the slot it stands in: whether its page still wants it, and whom to tell once it has gone. */
interface Slot {
  wanted: boolean;
  gone: () => void;
}

const FREE: Slot = { wanted: true, gone: () => undefined };
const SlotContext = createContext<Slot>(FREE);
const InSheetContext = createContext(false);
const FootContext = createContext(0);

export const useSlot = (): Slot => useContext(SlotContext);

/** Whether this stands inside a sheet, so over it is the right place to open. */
export const useInSheet = (): boolean => useContext(InSheetContext);

/** The room a sheet that goes to the screen's edge (`toEdge`) leaves to its scroll view to keep clear at the end. */
export const useSheetFoot = (): number => useContext(FootContext);

/** A sheet's own content: a sheet inside it stands in no slot of the outer one's. */
export function InSheet({ children, foot = 0 }: { children: ReactNode; foot?: number }): React.JSX.Element {
  return (
    <InSheetContext value={true}>
      <FootContext value={foot}>
        <SlotContext value={FREE}>{children}</SlotContext>
      </FootContext>
    </InSheetContext>
  );
}

/**
 * Round a sheet that its page mounts only while it wants one (`{open ? <GiftSheet … /> : null}`): taken away by the
 * page, the sheet stays as it was until it has slid off, so it never blinks out from under the finger. `onGone` is told
 * then, for what is to be seen on the page the sheet covered.
 */
export function SheetSlot({ children, onGone }: { children: ReactNode; onGone?: () => void }): React.JSX.Element {
  const wanted = Boolean(children);
  const kept = useRef<ReactNode>(null);
  if (wanted) kept.current = children;
  const [, redraw] = useState(0);
  const tell = useRef(onGone);
  useEffect(() => {
    tell.current = onGone;
  });
  const gone = useCallback(() => {
    if (kept.current === null) return;
    kept.current = null;
    redraw((n) => n + 1);
    tell.current?.();
  }, []);
  const slot = useMemo(() => ({ wanted, gone }), [wanted, gone]);
  return <SlotContext value={slot}>{kept.current}</SlotContext>;
}
