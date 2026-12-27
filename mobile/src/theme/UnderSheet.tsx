import { createContext, use, useCallback, useEffect, useState } from 'react';
import { Platform, View, type ViewProps } from 'react-native';

/** Says that a sheet stands over what is round it. The returned call says it no longer does. */
const Covering = createContext<(() => () => void) | null>(null);

/**
 * What a sheet can stand over: a page that fills the screen, or another sheet. An iPhone's screen reader goes on reading
 * those as if nothing were in front of them, and over a full page it does not find the sheet at all. So they are out of
 * its reach while a sheet asked for in them is up. A page pushed in the app's own stack needs none of this.
 */
export function UnderSheet({ children, ...view }: ViewProps): React.JSX.Element {
  const [sheets, setSheets] = useState(0);
  const cover = useCallback(() => {
    setSheets((n) => n + 1);
    return () => setSheets((n) => n - 1);
  }, []);
  return (
    <Covering value={cover}>
      <View {...view} collapsable={false} aria-hidden={sheets > 0}>
        {children}
      </View>
    </Covering>
  );
}

/** For a sheet: puts what it was asked for in out of the screen reader's reach while it is `up`. */
export function useCovering(up: boolean): void {
  const cover = use(Covering);
  useEffect(() => (up ? cover?.() : undefined), [up, cover]);
}

/** Whether a page of this kind is laid over the whole screen by an iPhone, and so needs `UnderSheet` round it. */
export const fillsScreen = (presentation: string | undefined): boolean =>
  Platform.OS === 'ios' && (presentation === 'fullScreenModal' || presentation === 'transparentModal');
