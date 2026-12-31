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
import { useState } from 'react';
import type { ApiClient } from '../api/client';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import { useAccountLocale } from './accountLocale';
import { I18nProvider, useI18n } from './I18nContext';

afterEach(cleanup);

function setUp(accountLocale: string) {
  const patch = vi.fn(async (_path: string, body: { locale: string }) => ({ ok: true as const, data: { user: { locale: body.locale, lessonLang: body.locale === 'de' ? 'de' : null } } }));
  const client = { patch } as unknown as ApiClient;
  const onSaved = vi.fn();
  const shown = { locale: '' as Locale, setLocale: (_: Locale) => undefined as void };
  function Sync(): null {
    const i18n = useI18n();
    shown.locale = i18n.locale;
    shown.setLocale = i18n.setLocale;
    useAccountLocale(client, 'u1', accountLocale, true, onSaved);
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
    // The explanations follow the new language, so the account's answer is kept whole.
    expect(onSaved).toHaveBeenCalledWith({ locale: 'de', lessonLang: 'de' });
  });

  it('is sent again once the connection is back, where it was chosen without one', async () => {
    const { patch, shown } = setUp('en');
    await act(async () => at.saved('en'));
    act(goOffline);
    patch.mockResolvedValueOnce({ ok: false, error: { kind: 'network', message: 'offline' } } as never);
    await act(async () => shown.setLocale('de'));
    expect(patch).toHaveBeenCalledTimes(1);
    act(goOnline);
    await vi.waitFor(() => expect(patch).toHaveBeenCalledTimes(2));
    expect(patch).toHaveBeenLastCalledWith('/me', { locale: 'de' });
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

  it('comes with the profile the phone passes to, and a choice made there is kept for that profile alone', async () => {
    const patch = vi.fn(async (_path: string, body: { locale: string }) => ({ ok: true as const, data: { user: { locale: body.locale, lessonLang: body.locale === 'de' ? 'de' : null } } }));
    const client = { patch } as unknown as ApiClient;
    const shown = { locale: '' as Locale, setLocale: (_: Locale) => undefined as void };
    const to = { account: (_: { id: string; locale: string }) => undefined as void };
    function Sync(): null {
      const i18n = useI18n();
      const [account, setAccount] = useState({ id: 'parent', locale: 'en' });
      to.account = setAccount;
      shown.locale = i18n.locale;
      shown.setLocale = i18n.setLocale;
      useAccountLocale(client, account.id, account.locale, true, () => undefined);
      return null;
    }
    render(
      <I18nProvider>
        <Sync />
      </I18nProvider>,
    );
    await act(async () => at.saved('en'));
    // Handed to a child whose account reads Kurmancî: the phone turns to it and the parent’s account is left alone.
    await act(async () => to.account({ id: 'child', locale: 'ku' }));
    expect(shown.locale).toBe('ku');
    expect(patch).not.toHaveBeenCalled();
    // The child picks German: it is the child’s account that learns it.
    await act(async () => shown.setLocale('de'));
    expect(patch).toHaveBeenCalledTimes(1);
    expect(patch).toHaveBeenCalledWith('/me', { locale: 'de' });
    // Given back, the phone speaks the parent’s English again and sends nothing.
    await act(async () => to.account({ id: 'parent', locale: 'en' }));
    expect(shown.locale).toBe('en');
    expect(patch).toHaveBeenCalledTimes(1);
  });
});
