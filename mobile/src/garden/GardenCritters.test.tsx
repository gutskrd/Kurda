// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { CRITTER_TIMES, gardenCamera, layOutGarden, type CritterSpot } from '@kurda/shared';
import { memoryStore } from '../keyboard/deviceStore';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { loadGardenMotion, resetGardenMotion, setGardenMotion, useCalmGarden } from './calm';
import { GardenCritters } from './GardenCritters';

/*
 * The bee and the sparrow over the phone's garden: one comes after a short wait to what calls it and nothing comes
 * while the learner is busy; the calm garden switch is kept on the phone, stored only when turned on.
 */

patchReactNativeWeb();

const view = gardenCamera(3);
const spots = (kind: 'well' | 'roses' | 'tomatoes'): CritterSpot[] =>
  layOutGarden([{ id: 'a', kind, stage: 2, u: 2, v: 2, ready: false }]).map(({ thing, picture, box }) => ({ thing, picture, box }));
const show = (kind: 'well' | 'roses' | 'tomatoes', quiet = false, still = true) => (
  <GardenCritters spots={spots(kind)} quiet={quiet} still={still} view={view} k={1} light={null} />
);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0);
  resetGardenMotion();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('garden critters on the phone', () => {
  it('brings a sparrow to the well and a bee to a flower after a short wait', () => {
    render(show('well'));
    expect(screen.queryByTestId('garden-critters')).toBeNull();
    act(() => vi.advanceTimersByTime(CRITTER_TIMES.first[0]));
    expect(screen.getByTestId('garden-critter-sparrow')).toBeTruthy();
    cleanup();
    render(show('roses'));
    act(() => vi.advanceTimersByTime(CRITTER_TIMES.first[0]));
    expect(screen.getByTestId('garden-critter-bee')).toBeTruthy();
  });

  it('brings nobody while the learner is busy, or where nothing calls a critter', () => {
    render(show('well', true));
    act(() => vi.advanceTimersByTime(CRITTER_TIMES.first[1] + CRITTER_TIMES.gap[1]));
    expect(screen.queryByTestId('garden-critters')).toBeNull();
    cleanup();
    render(show('tomatoes'));
    act(() => vi.advanceTimersByTime(CRITTER_TIMES.first[1] + CRITTER_TIMES.gap[1]));
    expect(screen.queryByTestId('garden-critters')).toBeNull();
  });

  it('keeps the calm garden on this phone, stored only when turned on', async () => {
    const store = memoryStore({});
    await loadGardenMotion(store);
    const { result } = renderHook(() => useCalmGarden());
    expect(result.current[0]).toBe(false);
    await act(() => setGardenMotion(false, store));
    expect(result.current[0]).toBe(true);
    expect(await store.get('hevalo_garden_motion')).toBe('off');
    await act(() => setGardenMotion(true, store));
    expect(result.current[0]).toBe(false);
    expect(await store.get('hevalo_garden_motion')).toBeNull();
  });
});
