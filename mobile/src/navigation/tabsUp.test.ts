import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const phone = vi.hoisted(() => ({ OS: 'ios' }));
vi.mock('react-native', () => ({ Platform: phone }));
import { tabsAreGone, tabsAreUp, tabsOf, whenTabsUp } from './tabsUp';

beforeEach(() => {
  vi.useFakeTimers();
  tabsAreGone();
});
afterEach(() => vi.useRealTimers());

describe('a page that opens as the app starts', () => {
  it('waits for the tabs, and opens once', () => {
    const open = vi.fn();
    whenTabsUp(open);
    vi.advanceTimersByTime(500);
    expect(open).not.toHaveBeenCalled();
    tabsAreUp();
    tabsAreUp();
    vi.advanceTimersByTime(5000);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('opens at once when the tabs are up, and waits again for new ones', () => {
    const [now, later] = [vi.fn(), vi.fn()];
    tabsAreUp();
    whenTabsUp(now);
    expect(now).toHaveBeenCalledTimes(1);
    tabsAreGone();
    whenTabsUp(later);
    expect(later).not.toHaveBeenCalled();
  });

  it('is never kept back for good, unless it is no longer wanted', () => {
    const [open, unwanted] = [vi.fn(), vi.fn()];
    whenTabsUp(open);
    whenTabsUp(unwanted)();
    vi.advanceTimersByTime(1000);
    tabsAreUp();
    expect(open).toHaveBeenCalledTimes(1);
    expect(unwanted).not.toHaveBeenCalled();
  });
});

describe('on Android, which never says that the tabs have come', () => {
  it('opens the page as soon as the screens stand', async () => {
    phone.OS = 'android';
    vi.resetModules();
    const android = await import('./tabsUp');
    const open = vi.fn();
    android.whenTabsUp(open);
    expect(open).not.toHaveBeenCalled();
    vi.advanceTimersByTime(0);
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe('a stack opened again as it was', () => {
  const tabs = { key: 'Tabs-1', name: 'Tabs' };

  it('starts with its tabs alone when pages stood on them', () => {
    expect(tabsOf({ index: 1, routes: [tabs, { key: 'Shop-1', name: 'Shop' }] })).toEqual({ index: 0, routes: [tabs] });
  });

  it('is left as it is otherwise', () => {
    const only = { index: 0, routes: [tabs] };
    const signIn = { index: 1, routes: [{ name: 'Welcome' }, { name: 'Login' }] };
    expect(tabsOf(only)).toBe(only);
    expect(tabsOf(signIn)).toBe(signIn);
    expect(tabsOf(undefined)).toBeUndefined();
  });
});
