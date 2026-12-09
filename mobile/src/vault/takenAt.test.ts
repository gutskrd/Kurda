// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { useTakenAt } from './takenAt';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the moment a value was had', () => {
  it('holds while the value stays, and is taken again for a new one', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const first = { sku: 'rose' };
    const { result, rerender } = renderHook(({ value }) => useTakenAt(value), { initialProps: { value: first } });
    expect(result.current.getTime()).toBe(1_000);

    vi.setSystemTime(5_000);
    rerender({ value: first });
    expect(result.current.getTime()).toBe(1_000);

    rerender({ value: { sku: 'rose' } });
    expect(result.current.getTime()).toBe(5_000);
  });
});
