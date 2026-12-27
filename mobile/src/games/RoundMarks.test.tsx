// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { View } from 'react-native';
import { ACCENT } from '@kurda/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../reports/testing/harness';
import { RoundMarks, type RoundMark } from './RoundMarks';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));

afterEach(cleanup);

const draw = (marks: RoundMark[]): HTMLElement => {
  renderWithProviders(
    <View testID="here">
      <RoundMarks marks={marks} />
    </View>,
  );
  return screen.getByTestId('here').firstElementChild as HTMLElement;
};
const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

describe('how a round went', () => {
  it('has a mark for each question in its order, and none in the one left open', () => {
    const row = draw(['right', 'later', 'wrong', 'open']);
    const marks = [...row.children] as HTMLElement[];
    expect(marks.map((m) => m.querySelectorAll('svg').length)).toEqual([1, 1, 1, 0]);
    expect(marks[0]!.style.backgroundColor).toBe(rgb(ACCENT.dark.fill));
    expect(new Set(marks.map((m) => m.style.backgroundColor)).size).toBe(4);
  });

  it('is left to the words beside it by a screen reader', () => {
    expect(draw(['right']).getAttribute('aria-hidden')).toBe('true');
  });

  it('stands smaller when there are many, so ten are one row on a small phone', () => {
    const wide = (n: number): number => {
      const row = draw(Array.from({ length: n }, () => 'right' as const));
      const width = parseFloat(getComputedStyle(row.firstElementChild!).width);
      cleanup();
      return width;
    };
    expect(wide(5)).toBeGreaterThan(wide(10));
    expect(wide(10) * 10).toBeLessThan(320);
  });
});
