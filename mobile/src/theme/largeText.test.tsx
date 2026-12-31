// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
/** The phone's text size, 1 at its usual. */
const phone = vi.hoisted(() => ({ fontScale: 1 }));
vi.mock('react-native', async () => ({
  ...(await import('react-native-web')),
  useWindowDimensions: () => ({ width: 390, height: 844, scale: 2, fontScale: phone.fontScale }),
  PixelRatio: { get: () => 2, getFontScale: () => phone.fontScale, roundToNearestPixel: (n: number) => n },
}));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { SettingsRow, SettingsSwitch } from '../settings/list';
import { phoneProps } from '../testing/phoneProps';
import { Icon } from './Icon';
import { titleCap } from './Text';
import { fontScaleCap, typography } from './tokens';

const letters = (scale: number): void => void (phone.fontScale = scale);

beforeEach(() => patchReactNativeWeb());
afterEach(() => {
  letters(1);
  cleanup();
});

describe('large letters', () => {
  it('hold a title to its cap, and leave the words under it to grow', () => {
    letters(2);
    expect(titleCap({ fontSize: typography.sizes.title }, undefined)).toBe(fontScaleCap.title);
    expect(titleCap([{ fontSize: typography.sizes.text }, null], undefined)).toBeUndefined();
    expect(titleCap({ fontSize: typography.sizes.title }, fontScaleCap.fixedBox)).toBe(fontScaleCap.fixedBox);
  });

  it('take the icon beside words with them, never past its row', () => {
    const drawn = (scale: number, grows?: boolean): number => {
      letters(scale);
      const { container } = renderWithProviders(<Icon name="lock" size={20} grows={grows} />);
      const width = Number(container.querySelector('svg')?.getAttribute('width'));
      cleanup();
      return width;
    };
    expect(drawn(1, true)).toBe(20);
    expect(drawn(1.5, true)).toBe(30);
    expect(drawn(3, true)).toBe(32);
    expect(drawn(3)).toBe(20);
  });

  it('put a setting’s value under its name, where beside it would break a word of the name or of the line below', () => {
    const under = (scale: number, row: Parameters<typeof SettingsRow>[0]): boolean => {
      letters(scale);
      renderWithProviders(<SettingsRow {...row} />);
      const answer = screen.getByText(row.value!).parentElement === screen.getByText(row.title).parentElement;
      cleanup();
      return answer;
    };
    const language = { icon: 'translate', title: 'Sprache', value: 'Deutsch', onPress: () => undefined } as const;
    expect(under(1, language)).toBe(false);
    expect(under(2, language)).toBe(true);
    const pictures = { icon: 'image', title: 'Bilder und Töne', subtitle: 'Gespeichert, damit Hevalo schneller öffnet.', value: '0 KB' } as const;
    expect(under(1, pictures)).toBe(false);
    expect(under(2, pictures)).toBe(true);
  });

  it('let a setting’s name grow only as far as its longest word stays whole beside what the row ends in', () => {
    letters(2);
    const cap = (title: string, row: React.JSX.Element): number | undefined => {
      renderWithProviders(row);
      const most = phoneProps(screen.getByText(title), 'maxFontSizeMultiplier').maxFontSizeMultiplier as number | undefined;
      cleanup();
      return most;
    };
    const title = 'Datenschutzerklärung';
    const opens = cap(title, <SettingsRow icon="lock" title={title} onPress={() => undefined} />)!;
    const switches = cap(title, <SettingsSwitch icon="lock" title={title} value onValueChange={() => undefined} />)!;
    expect(opens).toBeLessThan(2);
    expect(switches).toBeLessThan(opens);
    expect(switches).toBeGreaterThanOrEqual(1);
    expect(cap('Konto', <SettingsRow icon="lock" title="Konto" onPress={() => undefined} />)).toBeUndefined();
  });
});
