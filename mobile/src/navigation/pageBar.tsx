import { createContext, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

/** The phone's own bar over a pushed page, as the page's header (ScreenHeader.ios) fills it. */
export interface PageBar {
  /** `header` stands for the one that fills it, so an old header going away never clears what a newer one has set. */
  set(header: object, options: NativeStackNavigationOptions): void;
  /** Takes the bar away with the last header, for a page that goes on without one. */
  clear(header: object): void;
}

/** Null where a header draws itself: over the app, in a sheet or a window of its own, and before signing in. */
export const PageBarContext = createContext<PageBar | null>(null);

/** Whether a header's button stands in the phone's own bar, which gives it its shape: it draws none of its own. */
export const InSystemBar = createContext(false);

/** Gives a pushed page the phone's bar to fill. */
export function PageBarHost({
  navigation,
  children,
}: {
  navigation: { setOptions(options: NativeStackNavigationOptions): void };
  children: ReactNode;
}): React.JSX.Element {
  const open = useRef(false);
  const filledBy = useRef<object | null>(null);
  useLayoutEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  const bar = useMemo<PageBar>(
    () => ({
      set: (header, options) => {
        filledBy.current = header;
        navigation.setOptions(options);
      },
      clear: (header) => {
        if (filledBy.current !== header) return;
        filledBy.current = null;
        // A page that is closing keeps its bar until it is gone.
        if (open.current) navigation.setOptions({ headerShown: false });
      },
    }),
    [navigation],
  );
  return <PageBarContext.Provider value={bar}>{children}</PageBarContext.Provider>;
}
