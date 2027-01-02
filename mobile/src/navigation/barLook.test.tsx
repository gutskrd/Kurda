// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
const phone = vi.hoisted(() => ({ dressed: [] as ('light' | 'dark' | null)[] }));
vi.mock('../../modules/hevalo-front', () => ({ front: { dressBarAsync: async (look: 'light' | 'dark' | null) => void phone.dressed.push(look) } }));
import { cleanup, renderHook } from '@testing-library/react';
import { noteTabInFront, useGroundUnderBar, type Ground } from './barLook';

afterEach(() => {
  cleanup();
  renderHook(() => useGroundUnderBar('Home', null));
  renderHook(() => useGroundUnderBar('Garden', null));
  phone.dressed.length = 0;
});

const home = (first: Ground | null) => renderHook(({ ground }) => useGroundUnderBar('Home', ground), { initialProps: { ground: first } });

describe('the tab bar over a page with a ground of its own', () => {
  it('turns light over a white page and back to the app’s look on a plain one, once each', () => {
    noteTabInFront('Home');
    const page = home(null);
    phone.dressed.length = 0;
    page.rerender({ ground: 'light' });
    page.rerender({ ground: 'light' });
    page.rerender({ ground: 'dark' });
    page.rerender({ ground: null });
    expect(phone.dressed).toEqual(['light', 'dark', null]);
  });

  it('has the look of the tab in front, whatever a page beside it says', () => {
    noteTabInFront('Home');
    home('light');
    renderHook(() => useGroundUnderBar('Garden', 'dark'));
    expect(phone.dressed.at(-1)).toBe('light');
    noteTabInFront('Garden');
    expect(phone.dressed.at(-1)).toBe('dark');
    noteTabInFront('Messages');
    expect(phone.dressed.at(-1)).toBeNull();
    noteTabInFront('Home');
    expect(phone.dressed.at(-1)).toBe('light');
  });

  it('is left alone by a garden that is not a tab', () => {
    noteTabInFront('Garden');
    phone.dressed.length = 0;
    renderHook(() => useGroundUnderBar(null, 'light'));
    expect(phone.dressed).toEqual([]);
  });
});
