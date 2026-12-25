import { describe, expect, it } from 'vitest';
import type { GardenGlimpse, MyGarden } from './garden.js';
import { knownGarden } from './garden-known.js';
import { gardenEmblem, layOutGarden } from './garden-scene.js';

const thing = (kind: string, u: number, v: number) => ({ kind, u, v, stage: 2, ready: false, level: 1 });
const newer = {
  level: 2,
  theme: 'moonlight',
  things: [thing('watermill', 2, 2), thing('beru', 3, 3), thing('daisies', 4, 3)],
  tiles: [{ u: 2, v: 2, kind: 'glassTiles' }, { u: 3, v: 2, kind: 'gravel' }],
} as unknown as GardenGlimpse;

describe('a garden newer than the app', () => {
  it('leaves out things, tiles and a look the app has no picture for, and keeps the rest', () => {
    const known = knownGarden(newer);
    expect(known.things.map((t) => t.kind)).toEqual(['beru', 'daisies']);
    expect(known.tiles).toEqual([{ u: 3, v: 2, kind: 'gravel' }]);
    expect(known.theme).toBe('default');
    expect(known.level).toBe(2);
    expect(layOutGarden(known.things)).toHaveLength(2);
  });

  it('is still known by its best known thing on a profile, and by none when it has only new ones', () => {
    expect(gardenEmblem(newer)).toBe('beru-2');
    expect(gardenEmblem({ ...newer, things: newer.things.slice(0, 1) })).toBeNull();
  });

  it('keeps the very lists of a garden it knows whole, so nothing is drawn again', () => {
    const garden = { ...newer, theme: 'spring', things: newer.things.slice(1), tiles: newer.tiles!.slice(1) } as GardenGlimpse;
    const known = knownGarden(garden);
    expect(known).toEqual(garden);
    expect(known.things).toBe(garden.things);
    expect(known.tiles).toBe(garden.tiles);
  });

  it('adds nothing an older server did not send', () => {
    expect(knownGarden({ level: 1, things: [] })).toEqual({ level: 1, things: [] });
  });

  it('leaves out an ask for something it cannot draw, and what a place it does not know makes', () => {
    const waiting = [
      { n: 3, wants: ['daisies'], given: [] },
      { n: 4, wants: ['daisies', 'butter'], given: [] },
    ];
    const mine = { ...newer, asking: { waiting, stones: 9, making: { oven: 'bread', churn: 'butter' }, goods: { flour: 1, butter: 2 } } } as unknown as MyGarden;
    expect(knownGarden(mine).asking).toEqual({ waiting: [waiting[0]], stones: 9, making: { oven: 'bread' }, goods: { flour: 1 } });
    const whole = { waiting: [waiting[0]!], stones: 9, making: {}, goods: { flour: 1 } } as MyGarden['asking'];
    expect(knownGarden({ ...mine, asking: whole }).asking).toBe(whole);
  });

  it('shows a visit without a greeting the app does not know, and only the looks it can wear', () => {
    const mine = {
      ...newer,
      themes: ['default', 'moonlight'],
      visits: [
        { id: 'a', username: 'azad', name: 'Azad', reaction: 'clever', watered: true, at: '2026-12-24T10:00:00Z' },
        { id: 'b', username: 'narin', name: 'Narîn', reaction: 'cozy', watered: false, at: '2026-12-24T11:00:00Z' },
      ],
    } as unknown as MyGarden;
    const known = knownGarden(mine);
    expect(known.themes).toEqual(['default']);
    expect(known.visits?.map((v) => v.reaction)).toEqual([null, 'cozy']);
  });
});
