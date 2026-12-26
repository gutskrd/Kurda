import { type ReactNode } from 'react';

/**
 * For what must be seen over any screen, such as a notice. A page the iPhone brings up as a sheet lies over everything
 * the app draws at its root, so there it goes into a layer of the window itself (OverSheets.ios.tsx).
 */
export function OverSheets({ children }: { children: ReactNode; modal?: boolean }): React.JSX.Element {
  return <>{children}</>;
}
