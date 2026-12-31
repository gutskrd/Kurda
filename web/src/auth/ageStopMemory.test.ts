import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AGE_STOP_DAYS, DAY_MS } from '@kurda/shared';
import { ageStopRemembered, rememberAgeStop } from './ageStopMemory';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('remembering a stop on age', () => {
  it('keeps the stop in this browser beyond the session, saying which it was', () => {
    const at = Date.UTC(2026, 11, 1);
    rememberAgeStop('refused', at);
    // a new tab or a browser opened again has no session storage, only what the browser keeps
    sessionStorage.clear();
    expect(ageStopRemembered(at + DAY_MS)).toBe('refused');
    rememberAgeStop('closed', at);
    expect(ageStopRemembered(at)).toBe('closed');
  });

  it('forgets it once the days it is kept for have passed', () => {
    const at = Date.UTC(2026, 11, 1);
    rememberAgeStop('refused', at);
    expect(ageStopRemembered(at + AGE_STOP_DAYS * DAY_MS - 1)).toBe('refused');
    expect(ageStopRemembered(at + AGE_STOP_DAYS * DAY_MS)).toBeNull();
    // and it is gone, not merely read as gone
    expect(localStorage.getItem('hevalo.ageStop')).toBeNull();
  });

  it('reads anything it did not write as no stop', () => {
    localStorage.setItem('hevalo.ageStop', 'refused');
    expect(ageStopRemembered()).toBeNull();
    localStorage.setItem('hevalo.ageStop', JSON.stringify({ kind: 'maybe', at: Date.now() }));
    expect(ageStopRemembered()).toBeNull();
    localStorage.setItem('hevalo.ageStop', JSON.stringify({ kind: 'refused' }));
    expect(ageStopRemembered()).toBeNull();
  });

  it('carries on without storage, with nothing remembered', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage is off');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage is off');
    });
    expect(() => rememberAgeStop('refused')).not.toThrow();
    expect(ageStopRemembered()).toBeNull();
  });
});
