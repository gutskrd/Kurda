// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { useLayoutEffect } from 'react';
import { cleanup } from '@testing-library/react';
import { useI18n } from '../i18n/I18nContext';
import type { Locale } from '../i18n/translations';
import { renderWithProviders } from '../reports/testing/harness';
import { Icon, type IconName } from './Icon';

afterEach(cleanup);

function Read({ locale, name }: { locale: Locale; name: IconName }): React.JSX.Element {
  const { setLocale } = useI18n();
  useLayoutEffect(() => setLocale(locale), [locale, setLocale]);
  return <Icon name={name} />;
}

function turned(name: IconName, locale: Locale): boolean {
  const { container } = renderWithProviders(<Read name={name} locale={locale} />);
  const drawn = container.querySelector('svg')!.parentElement!;
  return getComputedStyle(drawn).transform.includes('scaleX(-1)');
}

describe('Icon', () => {
  it('flies the paper plane the way the language reads', () => {
    for (const locale of ['ku', 'en'] as const) expect(turned('send', locale), locale).toBe(false);
    for (const locale of ['ar', 'ckb', 'fa'] as const) expect(turned('send', locale), locale).toBe(true);
    expect([turned('send-fill', 'ckb'), turned('share', 'ckb')]).toEqual([true, true]);
  });

  it('leaves every other glyph as it is drawn', () => {
    for (const name of ['heart', 'person', 'home'] as const) expect(turned(name, 'ckb'), name).toBe(false);
  });
});
