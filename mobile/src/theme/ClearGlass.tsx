import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import { PALETTES } from './palette';
import { PaletteScope } from './ThemeProvider';

/**
 * Whether the system's glass lets the page's own lightness through: from iOS 27 on it no longer turns dark over a pale page
 * in a dark app.
 */
export const clearGlass = (): boolean => Platform.OS === 'ios' && Number.parseInt(String(Platform.Version), 10) >= 27;

/** The look the system's own box or menu is given over a ground of its own: that ground's, where its glass shows it, else the app's. */
export const glassOver = (ground: 'light' | 'dark' | null): 'light' | 'dark' | undefined => (ground && clearGlass() ? ground : undefined);

/** Gives the signs on glass the ink of the ground they float over, where the glass shows it. */
export function SignsOver({ ground, children }: { ground: 'light' | 'dark'; children: ReactNode }): React.JSX.Element {
  if (!clearGlass()) return <>{children}</>;
  return (
    <PaletteScope palettes={PALETTES} scheme={ground}>
      {children}
    </PaletteScope>
  );
}
