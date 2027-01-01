// @vitest-environment jsdom
import { Skia } from '@shopify/react-native-skia';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PaperStroke } from '@kurda/shared';
import { makeMutable } from '../testing/reanimated';
import { DrawCanvas, type Settled } from './DrawCanvas';
import { drawingPicture } from './ink';

// Only a phone keeps what is drawn as a picture of its screen.
vi.mock('react-native', async () => {
  const web = await import('react-native-web');
  return { ...web, Platform: { ...web.Platform, OS: 'android' } };
});

const line = (y: number): PaperStroke => ({ tool: 'pen', color: 'navy', width: 6, points: [100, y, 500, y] });

/** What was painted into each picture that was kept, in order: a picture kept before, or a path. */
let kept: string[][] = [];
beforeEach(() => {
  kept = [];
  vi.spyOn(Skia.Surface, 'MakeOffscreen').mockImplementation(() => {
    const painted: string[] = [];
    const n = kept.push(painted);
    const canvas = {
      scale: () => undefined,
      translate: () => undefined,
      clipRect: () => undefined,
      drawImage: (image: { n: number }) => painted.push(`picture ${image.n}`),
      drawPicture: ({ laid }: { laid: { d: string }[] }) => painted.push(...laid.map(({ d }) => d)),
    };
    return { getCanvas: () => canvas, flush: () => undefined, dispose: () => undefined, makeImageSnapshot: () => ({ n, dispose: () => undefined }) } as never;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const settledOn = (strokes: PaperStroke[], version: number, added: PaperStroke[] | null): Settled => ({
  picture: drawingPicture(strokes, 'cream'),
  others: null,
  version,
  added: added && drawingPicture(added, 'cream'),
  next: 0,
  pour: null,
});

describe('the drawing as it is kept while it lies still', () => {
  const [a, b, c] = [line(100), line(200), line(300)] as const;
  const open = () => {
    const settled = makeMutable(settledOn([a, b], 1, null));
    const view = makeMutable({ zoom: 1, x: 0, y: 0 });
    render(
      <DrawCanvas
        stage={{ width: 360, height: 500 }}
        scale={0.36}
        length={1400}
        view={view as never}
        moving={makeMutable(false) as never}
        settled={settled as never}
        lines={makeMutable([]) as never}
        spread={makeMutable(1) as never}
      />,
    );
    return { settled, view };
  };

  it('has a finished line laid on it, without painting the others again', () => {
    const { settled } = open();
    expect(kept).toEqual([['M100 100L500 100', 'M100 200L500 200']]);
    act(() => settled.set(settledOn([a, b, c], 2, [c])));
    expect(kept[1]).toEqual(['picture 1', 'M100 300L500 300']);
  });

  it('is painted whole where more than that changed, or where it lies elsewhere', () => {
    const { settled, view } = open();
    act(() => settled.set(settledOn([a], 2, null)));
    expect(kept[1]).toEqual(['M100 100L500 100']);
    // Two changes at once: what is kept is not the drawing the line was laid on.
    act(() => settled.set(settledOn([a, b, c], 4, [c])));
    expect(kept[2]).toHaveLength(3);
    act(() => view.set({ zoom: 2, x: 0, y: 0 }));
    expect(kept[3]).toHaveLength(3);
  });
});
