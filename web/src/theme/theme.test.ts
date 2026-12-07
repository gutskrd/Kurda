import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { PAGE } from '@kurda/shared';
import { applyTheme, isFirstLook, readThemePreference, resolveScheme, setThemePreference, startTheme, usePublicPageTheme, DEFAULT_THEME } from './theme';

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
  document.head.querySelector('meta[name="theme-color"]')?.remove();
});

/** A device that says it prefers light, or dark. */
function deviceLight(light: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('light') ? light : !light,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

describe('the colour scheme', () => {
  it('names the scheme on the root, with no colour theme to switch, and gives the browser’s bar the page’s own colour', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
    deviceLight(false);
    setThemePreference('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.dataset.palette).toBeUndefined();
    expect(meta.content).toBe(PAGE.light.page);
    setThemePreference('dark');
    expect(meta.content).toBe(PAGE.dark.page);
  });

  it('is dark until somebody chooses otherwise, even on a light device', () => {
    deviceLight(true);
    expect(DEFAULT_THEME).toBe('dark');
    expect(readThemePreference()).toBe('dark');
    expect(applyTheme()).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('follows the device only when asked to', () => {
    expect(resolveScheme('system', true)).toBe('light');
    expect(resolveScheme('system', false)).toBe('dark');
    // A device that does not say is treated as dark.
    expect(resolveScheme('system', null)).toBe('dark');
    expect(resolveScheme('light', false)).toBe('light');
  });

  it('remembers the choice on this device and puts it on the page at once', () => {
    deviceLight(false);
    setThemePreference('light');
    expect(localStorage.getItem('hevalo_theme')).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(readThemePreference()).toBe('light');
  });

  it('ignores a stored value it does not know', () => {
    localStorage.setItem('hevalo_theme', 'sepia');
    expect(readThemePreference()).toBe('dark');
  });
});

describe('a first look at the public pages', () => {
  it('opens them light for a browser with no choice and no session, and gives the app back its own scheme on leaving', () => {
    deviceLight(false);
    const page = renderHook(() => usePublicPageTheme(false));
    expect(document.documentElement.dataset.theme).toBe('light');
    page.unmount();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('is not a first look once a scheme was chosen or a session is kept, in either store', () => {
    expect(isFirstLook()).toBe(true);
    localStorage.setItem('hevalo_theme', 'dark');
    expect(isFirstLook()).toBe(false);
    localStorage.clear();
    sessionStorage.setItem('hevalo_tokens', '{}');
    expect(isFirstLook()).toBe(false);
    sessionStorage.clear();
    localStorage.setItem('mykurda_tokens', '{}');
    expect(isFirstLook()).toBe(false);
  });

  it('keeps the reader’s own scheme when signed in or after choosing one', () => {
    deviceLight(true);
    renderHook(() => usePublicPageTheme(true));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    localStorage.setItem('hevalo_theme', 'dark');
    renderHook(() => usePublicPageTheme(false));
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('goes back to the reader’s scheme when they sign in on the page', () => {
    deviceLight(false);
    const page = renderHook(({ signedIn }) => usePublicPageTheme(signedIn), { initialProps: { signedIn: false } });
    expect(document.documentElement.dataset.theme).toBe('light');
    localStorage.setItem('hevalo_tokens', '{}');
    page.rerender({ signedIn: true });
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('starts on the scheme the page was first painted in, so a first look never flickers', () => {
    deviceLight(false);
    document.documentElement.dataset.theme = 'light';
    startTheme();
    expect(document.documentElement.dataset.theme).toBe('light');
    localStorage.setItem('hevalo_theme', 'dark');
    startTheme();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
