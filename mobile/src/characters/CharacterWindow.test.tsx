// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { WINDOW_PLACE, WINDOW_VIEW, windowArt } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { sameIds } from '../reports/testing/sameIds';
import { CharacterWindow } from './CharacterWindow';
import { characterLayers } from './layers';

beforeEach(() => patchReactNativeWeb({ reduceMotion: true }));
afterEach(cleanup);

const settle = (): Promise<void> => act(() => new Promise<void>((r) => setTimeout(r, 0)));
const drawings = (): (string | null)[] => [...document.querySelectorAll('svg[data-markup]')].map((el) => el.getAttribute('data-markup'));

describe('somebody at the window', () => {
  it('stands Hamo outside it, seen through the arched opening, between the view and the sill', async () => {
    renderWithProviders(<CharacterWindow speaker="hamo" size={200} />);
    await settle();
    const body = drawings().indexOf(sameIds(characterLayers('hamo', 'half').body));
    expect(body).toBeGreaterThan(0);
    expect(drawings().findIndex((d) => d === sameIds(windowArt().front) || d === sameIds(windowArt({ dark: true }).front))).toBeGreaterThan(body);
    const opening = getComputedStyle(screen.getByTestId('window-figure').parentElement!);
    const width = (200 * WINDOW_VIEW.w) / WINDOW_VIEW.h;
    expect(parseFloat(opening.width)).toBeCloseTo(WINDOW_PLACE.opening.width * width, 1);
    expect(parseFloat(opening.borderTopLeftRadius)).toBeCloseTo((WINDOW_PLACE.opening.width * width) / 2, 1);
    expect(opening.overflowX).toBe('hidden');
  });

  it('is decoration until they say a recording: then a screen reader hears who, and a tap says it again', async () => {
    const again = vi.fn();
    const { unmount } = renderWithProviders(<CharacterWindow speaker="xezo" size={200} />);
    await settle();
    expect(screen.queryByRole('img', { name: 'Said by Xezo' })).toBeNull();
    unmount();
    renderWithProviders(<CharacterWindow speaker="xezo" size={200} speech={{ player: null, playing: false, source: 'a.wav' }} named onPress={again} />);
    await settle();
    fireEvent.click(screen.getByRole('img', { name: 'Said by Xezo' }));
    expect(again).toHaveBeenCalledOnce();
  });
});
