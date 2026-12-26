import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { StatusBar } from 'expo-status-bar';
import { PALETTES, type Palette } from '../theme/palette';
import { PaletteScope } from '../theme/ThemeProvider';

/**
 * The room a typewriter stands in: the page turns dark round its paper, whatever the app's scheme, for as long as
 * something on the page types on one (`useTypeRoom`), and takes its own colours back when another face is chosen.
 */

/** Darker and greyer than the app's night, so the paper is what is lit. */
const WALL = '#1D1D1D';
const ROOM: Palette = { ...PALETTES.dark, background: WALL, gradient: [WALL, WALL, WALL] };

const RoomContext = createContext<(dark: boolean) => void>(() => undefined);

export function TypeRoom({ children }: { children: ReactNode }): React.JSX.Element {
  const [dark, setDark] = useState(false);
  const palettes = useMemo(() => ({ ...PALETTES, dark: dark ? ROOM : PALETTES.dark }), [dark]);
  return (
    <RoomContext value={setDark}>
      <PaletteScope palettes={palettes} scheme={dark ? 'dark' : undefined}>
        {dark ? <StatusBar style="light" animated /> : null}
        {children}
      </PaletteScope>
    </RoomContext>
  );
}

/** Keeps the room round this dark while `typing`. */
export function useTypeRoom(typing: boolean): void {
  const setDark = useContext(RoomContext);
  useLayoutEffect(() => {
    setDark(typing);
    return () => setDark(false);
  }, [setDark, typing]);
}
