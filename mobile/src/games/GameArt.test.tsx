// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
import { cleanup, render, waitFor } from '@testing-library/react';
import { gameEmblemLayers } from '@kurda/shared';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { GameArt } from './GameArt';

afterEach(cleanup);

describe('a game’s emblem on the phone', () => {
  it('is one ready-made picture unless it is asked to move', () => {
    patchReactNativeWeb({ reduceMotion: false });
    const { container, getByTestId } = render(<GameArt game="peyvok" size={76} />);
    expect(getByTestId('cover-picture')).toBeTruthy();
    expect(container.querySelectorAll('svg')).toHaveLength(0);
  });

  it('is laid out in its layers when it moves, every one drawn once', async () => {
    patchReactNativeWeb({ reduceMotion: false });
    const { container } = render(<GameArt game="detective" size={120} moving />);
    const layers = gameEmblemLayers({ game: 'detective', size: 120 });
    await waitFor(() => expect(container.querySelectorAll('svg')).toHaveLength(layers.length));
  });

  it('draws each moving part no larger than the part is', async () => {
    patchReactNativeWeb({ reduceMotion: false });
    const { container } = render(<GameArt game="last-letter" size={120} moving />);
    await waitFor(() => expect(container.querySelectorAll('svg')).toHaveLength(8));
    const widths = [...container.querySelectorAll('svg')].map((svg) => Number(svg.getAttribute('width')));
    expect(widths[0]).toBe(120);
    for (const width of widths.slice(1)) expect(width).toBeLessThan(26);
  });

  it('keeps its picture under the layers, so it is never bare as they come and go', async () => {
    patchReactNativeWeb({ reduceMotion: false });
    const { container, getByTestId, rerender } = render(<GameArt game="detective" size={120} />);
    const picture = getByTestId('cover-picture');
    rerender(<GameArt game="detective" size={120} moving />);
    await waitFor(() => expect(container.querySelectorAll('svg').length).toBeGreaterThan(0));
    expect(getByTestId('cover-picture')).toBe(picture);
    rerender(<GameArt game="detective" size={120} />);
    expect(container.querySelectorAll('svg')).toHaveLength(0);
    expect(getByTestId('cover-picture')).toBe(picture);
  });

  it('stays still with Reduce Motion on, whatever the screen asks', async () => {
    patchReactNativeWeb({ reduceMotion: true });
    const { container, getByTestId } = render(<GameArt game="detective" size={120} moving />);
    // The setting is read after the first frame; once it is, there is the picture and no layers.
    await waitFor(() => expect(container.querySelectorAll('svg')).toHaveLength(0));
    expect(getByTestId('cover-picture')).toBeTruthy();
  });

  it('is drawn whole on the page its game opens on, which shows more of it than the picture holds', async () => {
    patchReactNativeWeb({ reduceMotion: true });
    const { container, queryByTestId } = render(<GameArt game="detective" size={120} moving open />);
    await waitFor(() => expect(container.querySelectorAll('svg')).toHaveLength(1));
    expect(queryByTestId('cover-picture')).toBeNull();
  });
});
