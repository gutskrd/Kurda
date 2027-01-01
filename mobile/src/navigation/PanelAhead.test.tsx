// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noteCurrentRoute } from './currentRoute';
import { PanelAhead } from './PanelAhead';

const panel = (open = false) => (
  <PanelAhead page="Profile" open={open}>
    <p>The menu</p>
  </PanelAhead>
);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  noteCurrentRoute(undefined);
  vi.useRealTimers();
});

describe('a panel beyond the screen’s edge', () => {
  it('is not built while another page is in front, however long it stands', () => {
    noteCurrentRoute({ name: 'Home' });
    render(panel());
    act(() => void vi.advanceTimersByTime(60_000));
    expect(screen.queryByText('The menu')).toBeNull();
  });

  it('is built once the page its button is on has stood for a moment, and stays', () => {
    noteCurrentRoute({ name: 'Home' });
    render(panel());
    act(() => noteCurrentRoute({ name: 'Profile' }));
    act(() => void vi.advanceTimersByTime(300));
    expect(screen.queryByText('The menu')).toBeNull();
    act(() => void vi.advanceTimersByTime(400));
    expect(screen.getByText('The menu')).toBeTruthy();
    act(() => noteCurrentRoute({ name: 'Home' }));
    expect(screen.getByText('The menu')).toBeTruthy();
  });

  it('is there at once for a button pressed before that', () => {
    noteCurrentRoute({ name: 'Profile' });
    const { rerender } = render(panel());
    rerender(panel(true));
    expect(screen.getByText('The menu')).toBeTruthy();
  });
});
