import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** The module afresh, as a new page load finds it. */
async function load(): Promise<typeof import('./inApp')> {
  vi.resetModules();
  return import('./inApp');
}

describe('a page the phone app opened', () => {
  beforeEach(() => {
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('is an ordinary visit without the app’s mark', async () => {
    window.history.replaceState(null, '', '/faq?l=ku');
    const inApp = await load();
    expect(inApp.openedInApp()).toBe(false);
    expect(inApp.appLocale()).toBeNull();
  });

  it('reads the app’s language, and keeps both for the pages reached from it and after a reload', async () => {
    window.history.replaceState(null, '', '/faq?in=app&l=ckb');
    const first = await load();
    expect(first.openedInApp()).toBe(true);
    expect(first.appLocale()).toBe('ckb');
    window.history.replaceState(null, '', '/privacy');
    expect(first.openedInApp()).toBe(true);
    const reloaded = await load();
    expect(reloaded.openedInApp()).toBe(true);
    expect(reloaded.appLocale()).toBe('ckb');
  });

  it('is still the app’s page when the language is missing or not one of the app’s', async () => {
    window.history.replaceState(null, '', '/about?in=app&l=xx');
    const inApp = await load();
    expect(inApp.openedInApp()).toBe(true);
    expect(inApp.appLocale()).toBeNull();
  });

  it('keeps the mark for the pages reached without a reload when the browser’s storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    window.history.replaceState(null, '', '/terms?in=app&l=ar');
    const inApp = await load();
    expect(inApp.appLocale()).toBe('ar');
    window.history.replaceState(null, '', '/privacy');
    expect(inApp.openedInApp()).toBe(true);
  });
});
