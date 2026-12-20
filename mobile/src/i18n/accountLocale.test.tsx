// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Locale } from './translations';

const at = vi.hoisted(() => ({ saved: (_: Locale | null) => undefined as void }));
vi.mock('react-native', () => import('react-native-web'));
vi.mock('./catalogueFiles', () => import('./testing/catalogueFiles'));
// The saved language arrives when the test says, as it does on a phone after the first frame.
vi.mock('./localePref', () => ({
  deviceLocale: () => 'en',
  getSavedLocale: () => new Promise<Locale | null>((resolve) => (at.saved = resolve)),
  setSavedLocale: async () => undefined,
}));

import { act, cleanup, render } from '@testing-library/react';
import type { ApiClient } from '../api/client';
import { useAccountLocale } from './accountLocale';
import { I18nProvider, useI18n } from './I18nContext';

afterEach(cleanup);

function setUp(accountLocale: string) {
  const patch = vi.fn(async (_path: string, body: { locale: string }) => ({ ok: true as const, data: { user: { locale: body.locale } } }));
  const client = { patch } as unknown as ApiClient;
  const onSaved = vi.fn();
  const shown = { locale: '' as Locale, setLocale: (_: Locale) => undefined as void };
  function Sync(): null {
    const i18n = useI18n();
    shown.locale = i18n.locale;
    shown.setLocale = i18n.setLocale;
    useAccountLocale(client, accountLocale, true, onSaved);
    return null;
  }
  render(
    <I18nProvider>
      <Sync />
    </I18nProvider>,
  );
  return { patch, onSaved, shown };
}

describe('the account’s language', () => {
  it('is sent when a language is chosen on the phone, so emails and explanations follow it', async () => {
    const { patch, onSaved, shown } = setUp('en');
    await act(async () => at.saved('en'));
    expect(patch).not.toHaveBeenCalled();
    await act(async () => shown.setLocale('de'));
    expect(patch).toHaveBeenCalledWith('/me', { locale: 'de' });
    expect(onSaved).toHaveBeenCalledWith('de');
  });

  it('waits for the saved choice, never sending the opening default', async () => {
    const { patch, shown } = setUp('de');
    expect(patch).not.toHaveBeenCalled();
    await act(async () => at.saved('de'));
    expect(shown.locale).toBe('de');
    expect(patch).not.toHaveBeenCalled();
  });

  it('is taken by a phone where nobody chose a language, so it follows the person to a new phone', async () => {
    const { patch, shown } = setUp('ku');
    await act(async () => at.saved(null));
    expect(shown.locale).toBe('ku');
    expect(patch).not.toHaveBeenCalled();
  });

  it('gives way to a language chosen on this phone', async () => {
    const { patch, shown } = setUp('ku');
    await act(async () => at.saved('tr'));
    expect(shown.locale).toBe('tr');
    expect(patch).toHaveBeenCalledWith('/me', { locale: 'tr' });
  });
});
