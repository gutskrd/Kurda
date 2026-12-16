import { describe, it, expect } from 'vitest';
import { SITE_KEY, challengeSiteKey, widgetLanguage } from './challenge';

describe('challengeSiteKey', () => {
  it('is the site’s own key in a production build', () => {
    expect(challengeSiteKey({ PROD: true })).toBe(SITE_KEY);
  });

  it('is null in development and test builds, which send no token', () => {
    expect(challengeSiteKey({})).toBeNull();
    expect(challengeSiteKey({ PROD: false, VITE_TURNSTILE_SITE_KEY: '   ' })).toBeNull();
  });

  it('takes a configured key over the site’s own', () => {
    expect(challengeSiteKey({ VITE_TURNSTILE_SITE_KEY: ' 0x4AAAA ' })).toBe('0x4AAAA');
    expect(challengeSiteKey({ PROD: true, VITE_TURNSTILE_SITE_KEY: '0x4BBBB' })).toBe('0x4BBBB');
  });
});

describe('widgetLanguage', () => {
  it('speaks the reader’s language where the check knows it, and follows the browser for Kurdish', () => {
    expect(widgetLanguage('de')).toBe('de');
    expect(widgetLanguage('ar')).toBe('ar');
    expect(widgetLanguage('ku')).toBe('auto');
    expect(widgetLanguage('ckb')).toBe('auto');
  });
});
