// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
const kept = vi.hoisted(() => new Map<string, string>());
vi.mock('../keyboard/deviceStore', () => ({
  deviceStore: { get: async (k: string) => kept.get(k) ?? null, set: async (k: string, v: string) => void kept.set(k, v), remove: async (k: string) => void kept.delete(k) },
}));
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { LOGO_GREEN, LOGO_GROUND, type LogoTime } from '@kurda/shared';
import { forgetLogoTimes, noteLogoTimes, useDayLogo } from './dayLogo';
import { HevaloIcon } from './HevaloIcon';

const newroz: LogoTime[] = [{ mood: 'newroz', from: '2027-03-20', until: '2027-03-21' }];
const on = (day: string): void => void vi.setSystemTime(new Date(`${day}T12:00:00`));

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  kept.clear();
  forgetLogoTimes();
});

describe('the face Hevalo’s logo wears today', () => {
  it('is the day’s own while it lasts, by the phone’s calendar', () => {
    on('2027-03-19');
    noteLogoTimes(newroz);
    const { result, rerender } = renderHook(useDayLogo);
    expect(result.current).toBeNull();
    on('2027-03-20');
    rerender();
    expect(result.current).toBe('newroz');
    on('2027-03-22');
    rerender();
    expect(result.current).toBeNull();
  });

  it('is known from last time before the account has been read, and follows the account once it has', async () => {
    on('2027-03-20');
    noteLogoTimes(newroz);
    forgetLogoTimes();
    const { result } = renderHook(useDayLogo);
    await waitFor(() => expect(result.current).toBe('newroz'));
    act(() => noteLogoTimes(undefined));
    expect(result.current).toBe('newroz');
    act(() => noteLogoTimes([]));
    expect(result.current).toBeNull();
    expect(kept.get('hevalo_logo_v1')).toBe('[]');
  });

  it('does not let what was kept take the place of what the account just said, and minds nothing unreadable', async () => {
    on('2027-03-20');
    kept.set('hevalo_logo_v1', JSON.stringify(newroz));
    const { result } = renderHook(useDayLogo);
    act(() => noteLogoTimes([]));
    await act(async () => {});
    expect(result.current).toBeNull();
    forgetLogoTimes();
    kept.set('hevalo_logo_v1', '{');
    const again = renderHook(useDayLogo);
    await act(async () => {});
    expect(again.result.current).toBeNull();
  });

  it('is drawn on its own ground wherever the logo stands', () => {
    on('2027-03-20');
    render(<HevaloIcon size={40} testID="logo" />);
    const ground = (): string => (screen.getByTestId('logo').firstElementChild as HTMLElement).style.backgroundColor;
    const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
    expect(ground().replace(/, 1(\.0+)?\)$/, ')').replace('rgba', 'rgb')).toBe(rgb(LOGO_GREEN));
    act(() => noteLogoTimes(newroz));
    expect(ground().replace(/, 1(\.0+)?\)$/, ')').replace('rgba', 'rgb')).toBe(rgb(LOGO_GROUND.newroz));
  });
});
