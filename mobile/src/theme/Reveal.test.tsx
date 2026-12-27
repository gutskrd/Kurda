// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
const reduced = vi.hoisted(() => ({ on: false }));
vi.mock('../a11y/useReducedMotion', () => ({ useReducedMotion: () => reduced.on }));
import { act, cleanup, render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { Reveal } from './Reveal';

/** What the phone tells it once it is laid out: how tall it is. */
function layOut(view: HTMLElement, { height }: { height: number }): void {
  (view as unknown as { __reactLayoutHandler?: (e: unknown) => void }).__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height } } });
}

const line = (open: boolean, words = 'Zelal dinivîse', swap?: string): React.JSX.Element => (
  <Reveal open={open} swap={swap}>
    <Text>{words}</Text>
  </Reveal>
);

afterEach(() => {
  cleanup();
  reduced.on = false;
});

describe('Something that comes and goes in the middle of a page', () => {
  it('is simply there when the page opens with it', () => {
    render(line(true));
    expect(screen.getByText('Zelal dinivîse').parentElement!.parentElement!.style.height).toBe('');
  });

  it('waits to be measured before its room opens, then stands at its own height, and is gone once it has closed', () => {
    const { rerender } = render(line(false));
    expect(screen.queryByText('Zelal dinivîse')).toBeNull();
    rerender(line(true));
    const box = (): HTMLElement => screen.getByText('Zelal dinivîse').parentElement!.parentElement!;
    expect(box().style.height).toBe('0px');
    act(() => layOut(screen.getByText('Zelal dinivîse').parentElement!, { height: 40 }));
    expect(box().style.height).toBe('');
    rerender(line(false, ''));
    expect(screen.queryByText('Zelal dinivîse')).toBeNull();
  });

  it('goes at once when something else has taken its place', () => {
    const { rerender } = render(line(true, 'Zelal dinivîse', 'm1'));
    act(() => layOut(screen.getByText('Zelal dinivîse').parentElement!, { height: 40 }));
    rerender(line(false, '', 'm2'));
    expect(screen.queryByText('Zelal dinivîse')).toBeNull();
  });

  it('is there or not under Reduce Motion, with nothing in between', () => {
    reduced.on = true;
    const { rerender } = render(line(false));
    rerender(line(true));
    act(() => layOut(screen.getByText('Zelal dinivîse').parentElement!, { height: 40 }));
    expect(screen.getByText('Zelal dinivîse').parentElement!.parentElement!.style.height).toBe('');
    rerender(line(false));
    expect(screen.queryByText('Zelal dinivîse')).toBeNull();
  });
});
