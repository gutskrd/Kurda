// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { Text } from 'react-native';
import { act, cleanup, render, screen } from '@testing-library/react';
import { makeMutable, type SharedValue } from 'react-native-reanimated';
import { LeavesWhole } from './LeavesWhole';

afterEach(cleanup);

const row = (): HTMLElement => screen.getByText('Add a title').parentElement!;
const shown = (): number => Number(getComputedStyle(row()).opacity || 1);

describe('LeavesWhole', () => {
  it('fades a row as the page carries it past, takes no touches once it is gone, and brings it back', () => {
    const past: SharedValue<number> = makeMutable(0);
    render(
      <LeavesWhole past={past}>
        <Text>Add a title</Text>
      </LeavesWhole>,
    );
    expect(shown()).toBe(1);
    act(() => past.set(9));
    expect(shown()).toBe(0.5);
    expect(getComputedStyle(row()).pointerEvents).not.toBe('none');
    act(() => past.set(60));
    expect(shown()).toBe(0);
    expect(getComputedStyle(row()).pointerEvents).toBe('none');
    act(() => past.set(0));
    expect(shown()).toBe(1);
    expect(getComputedStyle(row()).pointerEvents).not.toBe('none');
  });

  it('leaves a row as it is on a page that carries nothing past', () => {
    render(
      <LeavesWhole>
        <Text>Add a title</Text>
      </LeavesWhole>,
    );
    expect(shown()).toBe(1);
  });
});
