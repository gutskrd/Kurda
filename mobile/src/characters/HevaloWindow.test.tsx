// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', async () => {
  const { createElement } = await import('react');
  const { sameIds } = await import('../reports/testing/sameIds');
  return {
    SvgXml: ({ xml, width, height }: { xml: string; width: number; height: number }) => createElement('svg', { width, height, 'data-markup': sameIds(xml) }),
  };
});
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
// The springs his head rises on, held at their start; test animations otherwise end as they begin.
const springs = vi.hoisted(() => ({ asked: [] as { to: number; kind: string; delay: number }[] }));
vi.mock('../theme/animate', async (original) => ({
  ...(await original<typeof import('../theme/animate')>()),
  springTo: (_value: unknown, to: number, kind = 'standard', delay = 0) => {
    springs.asked.push({ to, kind, delay });
    return { start: () => undefined, stop: () => undefined, reset: () => undefined };
  },
}));

import { act, cleanup, screen } from '@testing-library/react';
import { WINDOW_PLACE, WINDOW_POP, WINDOW_VIEW, windowArt } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { characterLayers } from './layers';
import { sameIds } from '../reports/testing/sameIds';
import { shareOrigin } from '../theme/turnPoint';
import { HevaloWindow } from './HevaloWindow';

/*
 * Hevalo at the window: the view and wall behind him, his head and neck cut off at the sill, the curtains, sill
 * and pot in front of him, and his shadow on the sill. He rises in over the sill as it appears (static under
 * Reduce Motion), reacts as usual, and the whole scene is mirrored for right-to-left languages.
 */

const NECK = sameIds(characterLayers('hevalo', 'head'));
// The test's screen is dark, as the app is unless asked otherwise: the window at dusk.
const DUSK = windowArt({ dark: true });

beforeEach(() => {
  patchReactNativeWeb({ reduceMotion: true });
  springs.asked = [];
});
afterEach(() => {
  cleanup();
});

async function settle(): Promise<void> {
  await act(async () => undefined);
}

/** The element a drawing rendered as. */
const drawing = (markup: string): HTMLElement | undefined =>
  [...document.querySelectorAll<HTMLElement>('svg[data-markup]')].find((el) => el.getAttribute('data-markup') === markup);

/** How far down his head is from its place, in points. */
const lowered = (): number => Number(/translateY\((-?[\d.e-]+)px\)/.exec(screen.getByTestId('hevalo-window-figure').style.transform)?.[1] ?? 0);
/** How big he is, as a share of his size in his place. */
const grown = (): number => Number(/scale\((-?[\d.e-]+)\)/.exec(screen.getByTestId('hevalo-window-figure').style.transform)?.[1] ?? 1);
/** How much of his shadow lies on the sill. */
const shaded = (): number => Number(getComputedStyle(screen.getByTestId('hevalo-window-shadow')).opacity || 1);

/** A device that has said whether it wants motion, known from a window's first frame. */
async function device({ reduceMotion }: { reduceMotion: boolean }): Promise<void> {
  patchReactNativeWeb({ reduceMotion });
  renderWithProviders(<HevaloWindow size={200} pop={false} />).unmount();
  await settle();
  springs.asked = [];
}

/** Whether an element, or one it is in, short of `top`, is turned round. */
function turned(el: Element | null | undefined, top: Element): boolean {
  for (let at = el; at && at !== top; at = at.parentElement) if (getComputedStyle(at).transform.includes('scaleX(-1)')) return true;
  return false;
}

describe('HevaloWindow', () => {
  it('draws his head and neck between what lies behind him and what is on our side of him, then his shadow, as wide as the window is for its height', async () => {
    renderWithProviders(<HevaloWindow size={200} />);
    await settle();
    const back = drawing(DUSK.back)!;
    const front = drawing(DUSK.front)!;
    const shadow = drawing(DUSK.shadow)!;
    const body = drawing(NECK.body)!;
    // His head and neck, never the whole figure.
    expect(body).toBeTruthy();
    expect(drawing(sameIds(characterLayers('hevalo', 'full').body))).toBeUndefined();
    // The outside and the wall behind him, him, our side of him, then his shadow on the sill.
    const order = [...document.querySelectorAll('svg[data-markup]')];
    expect(order.indexOf(back)).toBeGreaterThanOrEqual(0);
    expect(order.indexOf(back)).toBeLessThan(order.indexOf(body));
    expect(order.indexOf(body)).toBeLessThan(order.indexOf(front));
    expect(order.indexOf(front)).toBeLessThan(order.indexOf(shadow));
    expect(Number(back.getAttribute('width'))).toBeCloseTo((200 * WINDOW_VIEW.w) / WINDOW_VIEW.h);
    expect(Number(body.getAttribute('width'))).toBeCloseTo(WINDOW_PLACE.figure.width * Number(back.getAttribute('width')));
    // A picture beside words that say it all: nothing for a screen reader.
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('brings him in from outside on a spring as it appears, rising over the sill and growing as he comes closer', async () => {
    await device({ reduceMotion: false });
    renderWithProviders(<HevaloWindow size={200} />);
    await settle();
    // Waiting outside, below the sill and farther off, his shadow not on it yet.
    expect(lowered()).toBeCloseTo(WINDOW_PLACE.drop * 200);
    expect(grown()).toBeCloseTo(WINDOW_PLACE.far);
    expect(shaded()).toBe(0);
    expect(springs.asked).toEqual([{ to: 0, kind: 'bouncy', delay: WINDOW_POP.delayMs }]);
    // Growing from the middle of his neck where it comes in over the sill.
    const { through } = WINDOW_PLACE;
    expect(screen.getByTestId('hevalo-window-figure').style.transformOrigin).toBe(`${shareOrigin(through.x, through.y).join(' ')}px`);
  });

  it('has him simply there under Reduce Motion, and when asked not to pop', async () => {
    await device({ reduceMotion: true });
    renderWithProviders(<HevaloWindow size={200} />);
    await settle();
    expect(lowered()).toBe(0);
    expect(grown()).toBe(1);
    expect(shaded()).toBe(1);
    expect(springs.asked).toEqual([]);
    cleanup();
    await device({ reduceMotion: false });
    renderWithProviders(<HevaloWindow size={200} pop={false} />);
    await settle();
    expect(lowered()).toBe(0);
    expect(springs.asked).toEqual([]);
  });

  it('reacts as he always does: a cheer smiles, even with motion turned down', async () => {
    renderWithProviders(<HevaloWindow size={200} reaction="cheer" />);
    await act(() => new Promise((r) => setTimeout(r, 400)));
    expect(drawing(NECK.eyes.happy)).toBeTruthy();
  });

  it('turns round for a language read from the right, the window mirrored with him', async () => {
    renderWithProviders(<HevaloWindow size={160} flip />);
    await settle();
    const framed = screen.getByTestId('hevalo-window');
    for (const layer of [DUSK.back, DUSK.front, DUSK.shadow]) expect(turned(drawing(layer), framed)).toBe(true);
    // And he faces the other way in it.
    expect(turned(drawing(NECK.body), screen.getByTestId('hevalo-window-figure'))).toBe(true);
    cleanup();
    renderWithProviders(<HevaloWindow size={160} />);
    await settle();
    expect(turned(drawing(DUSK.back), screen.getByTestId('hevalo-window'))).toBe(false);
    expect(turned(drawing(NECK.body), screen.getByTestId('hevalo-window'))).toBe(false);
  });
});
