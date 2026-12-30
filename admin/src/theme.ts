/**
 * The console's light or dark look: the person's choice, kept on this device, or by default their system's. It is set
 * on <html> as data-theme only while the console is open, so the sign-in is always dark. Behind the console the sign-in's
 * picture is faint, and in the light look it is away: no veil leaves both a picture and dark text easy to see.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { setBackdrop } from './backdrop/Backdrop';

export type ThemeChoice = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

const KEY = 'hevalo-admin-theme';
/** The browser's own bar takes the page's canvas colour in each theme (styles.css --canvas). */
const BAR_COLOUR: Record<Theme, string> = { dark: '#0e1211', light: '#f4f6f4' };
/** The sign-in's bar colour (index.html), put back when the console closes. */
const SIGN_IN_BAR = '#02080a';

const listeners = new Set<() => void>();

function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

let choice: ThemeChoice = readChoice();

export function setThemeChoice(next: ThemeChoice): void {
  choice = next;
  try {
    if (next === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch {
    // A private window may refuse storage; the choice still holds until the page closes.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, () => choice);
}

function systemTheme(): Theme {
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function setBarColour(colour: string): void {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colour);
}

/** Applies the chosen look while the console is mounted, following the system when that is the choice. */
export function useConsoleTheme(): void {
  const current = useThemeChoice();

  useEffect(() => {
    return () => {
      document.documentElement.removeAttribute('data-theme');
      setBarColour(SIGN_IN_BAR);
      setBackdrop('sign-in');
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: light)');
    const apply = (): void => {
      const theme = current === 'system' ? systemTheme() : current;
      document.documentElement.setAttribute('data-theme', theme);
      setBarColour(BAR_COLOUR[theme]);
      setBackdrop(theme === 'dark' ? 'console' : 'away');
    };
    apply();
    if (current !== 'system') return;
    media?.addEventListener?.('change', apply);
    return () => media?.removeEventListener?.('change', apply);
  }, [current]);
}
