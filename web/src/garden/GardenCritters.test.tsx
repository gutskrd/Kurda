import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { CRITTER_TIMES, layOutGarden, type CritterSpot } from '@kurda/shared';
import { GardenCritters } from './GardenCritters';
import { calmGarden, setCalmGarden } from './calm';

/*
 * The bee and the sparrow over the web garden: one comes after a short wait to what calls it, stays and leaves, and
 * nothing comes while the learner is busy; the calm garden switch is kept per device.
 */

const spots = (kind: 'well' | 'roses' | 'tomatoes', stage: 0 | 1 | 2 = 2): CritterSpot[] =>
  layOutGarden([{ id: 'a', kind, stage, u: 2, v: 2, ready: false }]).map(({ thing, picture, box }) => ({ thing, picture, box }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  setCalmGarden(false);
});

const critter = (): Element | null => document.querySelector('.garden-critter');

describe('garden critters on the web', () => {
  it('brings a sparrow to the well after a short wait, and it leaves after its stay', () => {
    render(<GardenCritters spots={spots('well')} quiet={false} still={false} />);
    expect(critter()).toBeNull();
    act(() => vi.advanceTimersByTime(CRITTER_TIMES.first[0]));
    expect(critter()?.className).toContain('is-sparrow');
    expect(document.querySelector('.garden-critters')?.getAttribute('aria-hidden')).toBe('true');
    act(() => vi.advanceTimersByTime(CRITTER_TIMES.stay.sparrow[0]));
    expect(critter()).toBeNull();
  });

  it('brings a bee to a flower in bloom', () => {
    render(<GardenCritters spots={spots('roses')} quiet={false} still={false} />);
    act(() => vi.advanceTimersByTime(CRITTER_TIMES.first[0]));
    expect(critter()?.className).toContain('is-bee');
  });

  it('brings nobody while the learner is busy, or where nothing calls a critter', () => {
    const { rerender } = render(<GardenCritters spots={spots('well')} quiet still={false} />);
    act(() => vi.advanceTimersByTime(CRITTER_TIMES.first[1] + CRITTER_TIMES.gap[1]));
    expect(critter()).toBeNull();
    rerender(<GardenCritters spots={spots('tomatoes')} quiet={false} still={false} />);
    act(() => vi.advanceTimersByTime(CRITTER_TIMES.first[1] + CRITTER_TIMES.gap[1]));
    expect(critter()).toBeNull();
  });

  it('sends one that has landed away when the learner gets busy', () => {
    const { rerender } = render(<GardenCritters spots={spots('well')} quiet={false} still={false} />);
    act(() => vi.advanceTimersByTime(CRITTER_TIMES.first[0]));
    expect(critter()).not.toBeNull();
    rerender(<GardenCritters spots={spots('well')} quiet still={false} />);
    expect(critter()).toBeNull();
  });

  it('keeps a still critter where it sits, without flying', () => {
    render(<GardenCritters spots={spots('well')} quiet={false} still />);
    act(() => vi.advanceTimersByTime(CRITTER_TIMES.first[0]));
    expect(critter()?.className).toContain('is-still');
    expect(critter()?.className).not.toContain('is-flying');
  });

  it('remembers the calm garden on this device', () => {
    expect(calmGarden()).toBe(false);
    setCalmGarden(true);
    expect(calmGarden()).toBe(true);
    expect(localStorage.getItem('hevalo_garden_motion')).toBe('off');
    setCalmGarden(false);
    expect(localStorage.getItem('hevalo_garden_motion')).toBeNull();
  });
});
