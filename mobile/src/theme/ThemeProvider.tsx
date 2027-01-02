import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';
import { phoneLook } from '../../modules/hevalo-look';
import { DEFAULT_PREFERENCE, normalizePreference, resolveScheme, type ColorScheme, type ThemePreference } from './appearance';
import { useIncreasedContrast } from '../a11y/useIncreasedContrast';
import { heightened } from './heightened';
import { PALETTES, type Palette } from './palette';
import { createThemeModeStore } from './themeModeStore';

const store = createThemeModeStore();

interface ThemeValue {
  scheme: ColorScheme;
  colors: Palette;
  /** The system asks for stronger contrast, so every palette drawn below is heightened (heightened.ts). */
  contrast: boolean;
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
  /** On a place's own ground (a game's page): the app's palette round it, and the ground's colour, for what is cut through to it. */
  app?: ThemeValue;
  ground?: string;
}

const ThemeContext = createContext<ThemeValue | null>(null);

function drawn(palette: Palette, contrast: boolean): Palette {
  return contrast ? heightened(palette) : palette;
}

/**
 * App-wide light and dark theming: resolves the stored preference against the OS scheme (appearance.ts) and provides
 * the active palette; `system` tracks the OS live.
 */
function dressPhone(preference: ThemePreference): void {
  try {
    Appearance.setColorScheme?.(preference === 'system' ? 'unspecified' : preference);
  } catch {
    // An older system without the setting keeps its own look.
  }
}

export function ThemeProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const os = useColorScheme();
  const contrast = useIncreasedContrast();
  const systemScheme: ColorScheme | null = os === 'dark' || os === 'light' ? os : null;
  const [preference, setPref] = useState<ThemePreference>(DEFAULT_PREFERENCE);

  useEffect(() => {
    let active = true;
    void store.get().then((p) => {
      if (!active) return;
      const kept = normalizePreference(p);
      setPref(kept);
      phoneLook?.keep(kept);
    });
    return () => {
      active = false;
    };
  }, []);

  // The phone's own pieces drawn over the app (keyboard, alerts, action sheets, Android's bars) follow the app's choice
  // rather than the phone's, so a dark app never opens a white keyboard.
  useEffect(() => {
    if (Platform.OS !== 'web') dressPhone(preference);
  }, [preference]);

  const setPreference = useCallback((p: ThemePreference) => {
    setPref(p);
    void store.set(p);
    phoneLook?.keep(p);
  }, []);

  const scheme = resolveScheme(preference, systemScheme);
  const value = useMemo<ThemeValue>(
    () => ({ scheme, colors: drawn(PALETTES[scheme], contrast), contrast, preference, setPreference }),
    [scheme, contrast, preference, setPreference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Draws its children with the dark palette whatever the app's scheme, for a moment staged on its own dark backdrop (a legendary gift's unwrap). */
export function DarkScheme({ children }: { children: ReactNode }): React.JSX.Element {
  const outer = useTheme();
  const value = useMemo<ThemeValue>(() => ({ ...outer, scheme: 'dark', colors: drawn(PALETTES.dark, outer.contrast) }), [outer]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** The dark palette as DarkScheme gives it, for the component that sets up the dark stage itself. */
export function useDarkColors(): Palette {
  return drawn(PALETTES.dark, useTheme().contrast);
}

/**
 * Draws its children in a palette of their own, in the app's current scheme or the one `scheme` names: a place with its
 * own look (a lesson's warm paper, the welcome's evening sky), so anything the app draws inside it, from a sheet to a
 * button, uses that place's colours. `ground` names the colour of a place that is only what the app's own parts stand
 * on, such as a game's page: those take their colours back with `AppPalette`.
 */
export function PaletteScope({
  palettes,
  scheme,
  ground,
  children,
}: {
  palettes: Record<ColorScheme, Palette>;
  scheme?: ColorScheme;
  ground?: string;
  children: ReactNode;
}): React.JSX.Element {
  const outer = useTheme();
  const value = useMemo<ThemeValue>(() => {
    const now = scheme ?? outer.scheme;
    return { ...outer, scheme: now, colors: drawn(palettes[now], outer.contrast), app: ground ? outer : undefined, ground };
  }, [outer, palettes, scheme, ground]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Gives what stands on a place's ground the app's own colours back; anywhere else it changes nothing. */
export function AppPalette({ children }: { children: ReactNode }): React.JSX.Element {
  const now = useTheme();
  return <ThemeContext.Provider value={now.app ?? now}>{children}</ThemeContext.Provider>;
}

/** Gives what is drawn away from its page, as a button in the phone's own bar is, the colours of that page. */
export function ThemeOf({ theme, children }: { theme: ThemeValue; children: ReactNode }): React.JSX.Element {
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
