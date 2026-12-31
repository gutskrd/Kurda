import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createTokenStorage, persistTokens } from './tokenStorage';

const tokens = { accessToken: 'a', refreshToken: 'r' };

describe('token storage', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('round-trips tokens', () => {
    const s = createTokenStorage();
    s.set(tokens);
    expect(s.get()).toEqual(tokens);
  });

  it('clear() removes tokens from both stores', () => {
    persistTokens(tokens, true);
    const s = createTokenStorage();
    s.clear();
    expect(s.get()).toBeNull();
    expect(localStorage.getItem('hevalo_tokens')).toBeNull();
    expect(sessionStorage.getItem('hevalo_tokens')).toBeNull();
  });

  it('remember=false keeps tokens in sessionStorage only', () => {
    persistTokens(tokens, false);
    expect(sessionStorage.getItem('hevalo_tokens')).not.toBeNull();
    expect(localStorage.getItem('hevalo_tokens')).toBeNull();
    expect(createTokenStorage().get()).toEqual(tokens);
  });

  it('remember=true persists in localStorage', () => {
    persistTokens(tokens, true);
    expect(localStorage.getItem('hevalo_tokens')).not.toBeNull();
    expect(sessionStorage.getItem('hevalo_tokens')).toBeNull();
  });

  it('ignores malformed stored data', () => {
    localStorage.setItem('hevalo_tokens', '{not json');
    expect(createTokenStorage().get()).toBeNull();
  });

  describe('where the browser blocks site data', () => {
    const real = ['localStorage', 'sessionStorage'].map((name) => [name, Object.getOwnPropertyDescriptor(window, name)!] as const);

    beforeEach(() => {
      for (const [name] of real) {
        Object.defineProperty(window, name, {
          configurable: true,
          get() {
            throw new DOMException('denied', 'SecurityError');
          },
        });
      }
    });

    afterEach(() => {
      for (const [name, descriptor] of real) Object.defineProperty(window, name, descriptor);
      createTokenStorage().clear();
    });

    it('reads no session rather than throwing', () => {
      expect(createTokenStorage().get()).toBeNull();
    });

    it('keeps a sign-in in memory for the life of the page', () => {
      persistTokens(tokens, true);
      expect(createTokenStorage().get()).toEqual(tokens);
    });

    it('keeps refreshed tokens and forgets them on sign-out', () => {
      const s = createTokenStorage();
      s.set(tokens);
      s.renew?.({ accessToken: 'a2', refreshToken: 'r2' });
      expect(s.get()).toEqual({ accessToken: 'a2', refreshToken: 'r2' });
      s.clear();
      expect(s.get()).toBeNull();
    });
  });
});
