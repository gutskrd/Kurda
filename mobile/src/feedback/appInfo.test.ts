import { describe, expect, it, vi } from 'vitest';
import { requestStoreReview } from './storeReview';
import { APP_VERSION, appPlatform, appVersionTag, nativeBuildNumber, rateUrl, storeUrl } from './appInfo';

describe('appInfo', () => {
  it('reads the version the build was made from', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('reads the build number from the binary, and has none where there is no binary', () => {
    expect(nativeBuildNumber({ ExpoApplication: { nativeBuildVersion: '42' } })).toBe('42');
    expect(nativeBuildNumber({ ExpoApplication: { nativeBuildVersion: ' ' } })).toBeNull();
    expect(nativeBuildNumber({})).toBeNull();
    // A test, like the web preview, has no native modules at all.
    expect(nativeBuildNumber()).toBeNull();
  });

  it('names the platform as the API does', () => {
    expect(appPlatform('ios')).toBe('ios');
    expect(appPlatform('android')).toBe('android');
    expect(appPlatform('web')).toBe('web');
  });

  it('opens the store at the place to write a review, once the owner has put the address in', () => {
    const urls = { ios: 'https://apps.apple.com/app/id123', android: 'https://play.google.com/store/apps/details?id=app.hevalo.mobile' };
    expect(rateUrl('ios', urls)).toBe('https://apps.apple.com/app/id123?action=write-review');
    expect(rateUrl('android', urls)).toBe('https://play.google.com/store/apps/details?id=app.hevalo.mobile&showAllReviews=true');
    expect(rateUrl('web', urls)).toBeNull();
  });

  it('names this app to the server by store and version, and the web preview not at all', () => {
    expect(appVersionTag('ios', '1.4.0')).toBe('ios/1.4.0');
    expect(appVersionTag('android', '2.0')).toBe('android/2.0');
    expect(appVersionTag('web', '1.4.0')).toBeNull();
    expect(appVersionTag('ios')).toBe(`ios/${APP_VERSION}`);
  });

  it('sends "Update" to the store page, and on Android to the page of its package until one is set', () => {
    expect(storeUrl('ios', { ios: 'https://apps.apple.com/app/id123' })).toBe('https://apps.apple.com/app/id123');
    expect(storeUrl('ios', { ios: '' })).toBeNull();
    expect(storeUrl('ios', { ios: 'javascript:alert(1)' })).toBeNull();
    expect(storeUrl('android', { android: 'https://play.google.com/store/apps/details?id=x' })).toBe('https://play.google.com/store/apps/details?id=x');
    expect(storeUrl('android', { android: '', androidPackage: 'app.hevalo.mobile' })).toBe('https://play.google.com/store/apps/details?id=app.hevalo.mobile');
    expect(storeUrl('web', { ios: 'https://apps.apple.com/app/id123' })).toBeNull();
    // As shipped: the Android page is known from the package, the iPhone one only once the app is listed.
    expect(storeUrl('android')).toBe('https://play.google.com/store/apps/details?id=app.hevalo.mobile');
  });

  it('has no "Rate Hevalo" until the addresses exist', () => {
    expect(rateUrl('ios', { ios: '', android: '' })).toBeNull();
    expect(rateUrl('ios')).toBeNull(); // app.json ships them empty.
  });
});

describe('requestStoreReview', () => {
  it('asks the system only when its own prompt is there', async () => {
    const module = { isAvailableAsync: vi.fn(async () => true), requestReview: vi.fn(async () => undefined) };
    expect(await requestStoreReview(module)).toBe(true);
    expect(module.requestReview).toHaveBeenCalledOnce();
  });

  it('never falls back to the store page (TestFlight, an old Android)', async () => {
    const module = { isAvailableAsync: vi.fn(async () => false), requestReview: vi.fn(async () => undefined) };
    expect(await requestStoreReview(module)).toBe(false);
    expect(module.requestReview).not.toHaveBeenCalled();
  });

  it('does nothing in a build without the module', async () => {
    expect(await requestStoreReview(null)).toBe(false);
  });

  it('swallows a failure in the native call', async () => {
    const module = { isAvailableAsync: vi.fn(async () => true), requestReview: vi.fn(async () => Promise.reject(new Error('x'))) };
    expect(await requestStoreReview(module)).toBe(false);
  });
});
