import { afterEach, describe, expect, it } from 'vitest';
import { apiBaseUrl, assetUrl, defaultApiBaseUrl } from './env.js';

// __DEV__ is injected by the bundler and undefined under vitest, so each test sets it through a typed cast.
const g = globalThis as typeof globalThis & { __DEV__?: boolean };
afterEach(() => {
  delete g.__DEV__;
});

describe('apiBaseUrl', () => {
  it('production points at the live API', () => {
    expect(apiBaseUrl('production')).toBe('https://kurda-api.onrender.com');
  });

  it('development is the local server', () => {
    expect(apiBaseUrl('development')).toBe('http://localhost:3000');
  });

  it('an explicit override wins', () => {
    expect(apiBaseUrl('production', 'https://custom.example')).toBe('https://custom.example');
  });
});

describe('defaultApiBaseUrl', () => {
  it('uses the live API in a release build (__DEV__ false) — never localhost', () => {
    g.__DEV__ = false;
    expect(defaultApiBaseUrl()).toBe('https://kurda-api.onrender.com');
  });

  it('uses the live API in a development build too: a phone cannot reach localhost', () => {
    g.__DEV__ = true;
    expect(defaultApiBaseUrl()).toBe('https://kurda-api.onrender.com');
  });
});

describe('assetUrl', () => {
  it('leaves an absolute url alone', () => {
    expect(assetUrl('https://storage.example.com/photos/a.jpg')).toBe('https://storage.example.com/photos/a.jpg');
    expect(assetUrl('//cdn.example.com/a.png')).toBe('//cdn.example.com/a.png');
  });

  it('resolves the site-relative paths the API hands out', () => {
    expect(assetUrl('/cosmetics/avatars/default-01.png')).toBe('https://hevalo.app/cosmetics/avatars/default-01.png');
  });

  it('copes with a path that forgot its leading slash', () => {
    expect(assetUrl('cosmetics/icons/x.png')).toBe('https://hevalo.app/cosmetics/icons/x.png');
  });

  it('passes nothing through as nothing', () => {
    expect(assetUrl(null)).toBeNull();
    expect(assetUrl(undefined)).toBeNull();
    expect(assetUrl('')).toBeNull();
  });
});

describe('avatar art', () => {
  // The import brings the whole art catalogue in, which alone takes seconds on a machine busy with the full suite.
  it('builds an absolute url from a key', { timeout: 20_000 }, async () => {
    const { avatarAssetUrl } = await import('../profile/cosmetics.js');
    expect(avatarAssetUrl('default-01')).toBe('https://hevalo.app/cosmetics/avatars/default-01.png');
  });
});
