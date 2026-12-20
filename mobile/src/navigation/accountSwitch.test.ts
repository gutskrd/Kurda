// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { accountSwitched, useRestartOnAccountSwitch } from './accountSwitch';

describe('accountSwitched', () => {
  it('is true only when one signed-in account follows another', () => {
    expect(accountSwitched('parent', 'child')).toBe(true);
    expect(accountSwitched('child', 'parent')).toBe(true);
    expect(accountSwitched(null, 'parent')).toBe(false);
    expect(accountSwitched('parent', null)).toBe(false);
    expect(accountSwitched('parent', 'parent')).toBe(false);
  });
});

describe('useRestartOnAccountSwitch', () => {
  it('restarts once when the phone is handed to a child and once when it comes back', () => {
    const restart = vi.fn();
    const { rerender } = renderHook(({ account }: { account: string | null }) => useRestartOnAccountSwitch(account, restart), {
      initialProps: { account: 'parent' as string | null },
    });
    rerender({ account: 'parent' });
    expect(restart).not.toHaveBeenCalled();
    rerender({ account: 'child' });
    expect(restart).toHaveBeenCalledTimes(1);
    rerender({ account: 'child' });
    rerender({ account: 'parent' });
    expect(restart).toHaveBeenCalledTimes(2);
  });

  it('leaves signing in and out alone', () => {
    const restart = vi.fn();
    const { rerender } = renderHook(({ account }: { account: string | null }) => useRestartOnAccountSwitch(account, restart), {
      initialProps: { account: null as string | null },
    });
    rerender({ account: 'parent' });
    rerender({ account: null });
    expect(restart).not.toHaveBeenCalled();
  });
});
