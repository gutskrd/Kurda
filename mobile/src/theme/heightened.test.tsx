// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// The phone's setting, as the system reports it and as it changes while the app is open.
const setting = vi.hoisted(() => ({ on: true, changed: null as null | ((value: boolean) => void) }));
vi.mock('react-native', async () => {
  const web = await vi.importActual<Record<string, unknown> & { Platform: object; AccessibilityInfo: object }>('react-native-web');
  return {
    ...web,
    Platform: { ...web.Platform, OS: 'ios' },
    AccessibilityInfo: {
      ...web.AccessibilityInfo,
      isDarkerSystemColorsEnabled: async () => setting.on,
      addEventListener: (_event: string, listener: (value: boolean) => void) => {
        setting.changed = listener;
        return { remove: () => undefined };
      },
    },
  };
});
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));

import { AAA_NORMAL, contrastRatio } from '../a11y/contrast';
import { heightened } from './heightened';
import { DARK, LIGHT, PALETTES } from './palette';
import { PaletteScope, ThemeProvider, useTheme } from './ThemeProvider';

afterEach(cleanup);

describe('the heightened palette', () => {
  it('sets secondary text at 7:1 on the page and on a card, in both schemes', () => {
    for (const palette of [LIGHT, DARK]) {
      const strong = heightened(palette);
      expect(contrastRatio(strong.textSecondary, strong.background), palette.scheme).toBeGreaterThanOrEqual(AAA_NORMAL);
      expect(contrastRatio(strong.textSecondary, strong.surface), palette.scheme).toBeGreaterThanOrEqual(AAA_NORMAL);
    }
  });

  it('draws only the quiet inks and edges stronger, and keeps every other colour', () => {
    const strong = heightened(LIGHT);
    const changed = Object.keys(LIGHT).filter((key) => strong[key as keyof typeof LIGHT] !== LIGHT[key as keyof typeof LIGHT]);
    expect(changed.sort()).toEqual(['controlTrack', 'glassBorder', 'separator', 'textSecondary']);
    expect(heightened(LIGHT)).toBe(strong);
  });
});

function Probe({ id }: { id: string }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  return (
    <span data-testid={id} data-scheme={scheme}>
      {colors.textSecondary}
    </span>
  );
}

describe('Increase Contrast', () => {
  it('heightens the app’s palette and a place’s own, and lets go when the setting is turned off', async () => {
    setting.on = true;
    const place = { light: { ...LIGHT, textSecondary: '#8a8f93' }, dark: { ...DARK, textSecondary: '#8a8f93' } };
    render(
      <ThemeProvider>
        <Probe id="app" />
        <PaletteScope palettes={place}>
          <Probe id="place" />
        </PaletteScope>
      </ThemeProvider>,
    );
    const scheme = (await screen.findByTestId('app')).getAttribute('data-scheme') as 'light' | 'dark';
    await waitFor(() => expect(screen.getByTestId('app').textContent).toBe(heightened(PALETTES[scheme]).textSecondary));
    expect(screen.getByTestId('place').textContent).toBe(heightened(place[scheme]).textSecondary);

    act(() => setting.changed?.(false));
    expect(screen.getByTestId('app').textContent).toBe(PALETTES[scheme].textSecondary);
    expect(screen.getByTestId('place').textContent).toBe('#8a8f93');
  });
});
