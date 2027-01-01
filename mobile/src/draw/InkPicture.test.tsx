// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PaperStroke } from '@kurda/shared';
import { InkPicture } from './InkPicture';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));

afterEach(cleanup);

const line = (points: number[], over: Partial<PaperStroke> = {}): PaperStroke => ({ tool: 'pen', color: 'navy', width: 10, points, ...over });
/** A sheet half a point to the page unit: 500 points wide. */
const shown = (strokes: PaperStroke[]): HTMLElement => render(<InkPicture strokes={strokes} tone="cream" width={500} height={800} testID="ink" />).getByTestId('ink');

describe('a finished drawing', () => {
  it('has a surface no larger than what is drawn, where it belongs on its sheet', () => {
    const ink = shown([line([200, 400, 400, 600])]);
    expect(ink.style).toMatchObject({ width: '500px', height: '800px' });
    const { left, top, width, height } = ink.querySelector('svg')!.style;
    const [x, y, w, h] = [left, top, width, height].map(parseFloat) as [number, number, number, number];
    // The line with its width, and a dot of the screen round it.
    expect([x, y]).toEqual([95, 195]);
    expect([x + w, y + h]).toEqual([205, 305]);
    expect(ink.querySelectorAll('path')).toHaveLength(1);
  });

  it('ends where its sheet does, and has no surface at all where nothing is left of it', () => {
    const { left, top, width, height } = shown([line([-300, 100, 1400, 2000], { tool: 'watercolour', width: 60 })]).querySelector('svg')!.style;
    expect([left, top, width]).toEqual(['0px', '28px', '500px']);
    expect(height).toBe('772px');
    cleanup();
    expect(shown([line([100, 100, 200, 200], { tool: 'eraser' })]).querySelector('svg')).toBeNull();
  });

  it('keeps one surface while it is drawn again line by line', () => {
    const all = [line([100, 100, 200, 200]), line([700, 900, 800, 1000])];
    const at = (count: number): React.JSX.Element => <InkPicture strokes={all.slice(0, count)} grows={all} tone="cream" width={500} height={800} testID="ink" />;
    const { getByTestId, rerender } = render(at(0));
    const surface = getByTestId('ink').querySelector('svg')!;
    const size = surface.style.cssText;
    expect(surface.querySelectorAll('path')).toHaveLength(0);
    rerender(at(2));
    expect(getByTestId('ink').querySelector('svg')).toBe(surface);
    expect(surface.style.cssText).toBe(size);
    expect(surface.querySelectorAll('path')).toHaveLength(2);
  });
});
