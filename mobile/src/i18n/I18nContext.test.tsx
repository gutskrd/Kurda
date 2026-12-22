// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Locale } from './translations';

const at = vi.hoisted(() => ({ reads: [] as string[], saved: (_: Locale) => undefined as void }));
vi.mock('react-native', () => import('react-native-web'));
vi.mock('./catalogueFiles', async () => {
  const { CATALOGUES } = await import('./testing/catalogueFiles');
  return { CATALOGUES: Object.fromEntries(Object.entries(CATALOGUES).map(([locale, load]) => [locale, () => (at.reads.push(locale), load())])) };
});
// The saved language arrives when the test says, as it does on a phone after the first frame.
vi.mock('./localePref', () => ({
  deviceLocale: () => 'en',
  getSavedLocale: () => new Promise<Locale>((resolve) => (at.saved = resolve)),
  setSavedLocale: async () => undefined,
}));

import { act, cleanup, render, waitFor } from '@testing-library/react';
import { I18nProvider, useI18n } from './I18nContext';

afterEach(cleanup);

describe('the language provider', () => {
  it('shows words in every frame while the saved language arrives, never a key', async () => {
    const seen: string[] = [];
    function Title(): null {
      seen.push(useI18n().t('stories.title'));
      return null;
    }
    render(
      <I18nProvider>
        <Title />
      </I18nProvider>,
    );
    expect(at.reads).toEqual(['en']);
    await act(async () => at.saved('ku'));
    await waitFor(() => expect(seen.at(-1)).toBe('Çîrok'));
    expect(new Set(seen)).toEqual(new Set(['Stories', 'Çîrok']));
    expect(at.reads).toEqual(['en', 'ku']);
  });

  it('keeps a plus in front of its number in a right-to-left language', async () => {
    let said = '';
    function Well(): null {
      const { t, digits } = useI18n();
      said = `${t('garden.well.full', { count: 16 })} | ${digits('+3')}`;
      return null;
    }
    render(
      <I18nProvider>
        <Well />
      </I18nProvider>,
    );
    await act(async () => at.saved('fa'));
    await waitFor(() => expect(said).toBe('پر است: \u200E+۱۶ سطل | \u200E+۳'));
  });
});
