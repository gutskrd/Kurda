import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isStaleBuild, reloadForNewBuild } from './staleBuild';

const reload = vi.fn();
const realLocation = window.location;
beforeEach(() => {
  sessionStorage.clear();
  reload.mockReset();
  Object.defineProperty(window, 'location', { value: { ...realLocation, reload }, configurable: true });
});
afterEach(() => {
  Object.defineProperty(window, 'location', { value: realLocation, configurable: true });
  vi.restoreAllMocks();
});

describe('a page from an older release', () => {
  it('is told apart from any other error, in each browser’s words', () => {
    expect(isStaleBuild(new TypeError('Failed to fetch dynamically imported module: https://x/assets/Shop-a1.js'))).toBe(true);
    expect(isStaleBuild(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(isStaleBuild(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isStaleBuild(new Error('Unable to preload CSS for /assets/Shop-a1.css'))).toBe(true);
    expect(isStaleBuild(new Error('boom from the page'))).toBe(false);
    expect(isStaleBuild(null)).toBe(false);
  });

  it('reloads once, and not again while that reload is fresh', () => {
    expect(reloadForNewBuild(1_000_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reloadForNewBuild(1_030_000)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    // A later release in the same tab gets its own reload.
    expect(reloadForNewBuild(1_200_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('does not reload while offline, where a reload would only lose the page', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(reloadForNewBuild()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
