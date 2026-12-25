// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { act, renderHook, waitFor } from '@testing-library/react';
import { memoryStore } from '../keyboard/deviceStore';
import { animalsOn, arrivingVisitor, gardenSeenKey, localDay, parseGardenSeen, useGardenSeen } from './visits';

/* What the phone remembers of a garden’s moments, the animal that arrives, and those that stand on a hill. */

describe('what the phone remembers', () => {
  it('reads what was stored field by field, and anything else as nothing seen', () => {
    expect(parseGardenSeen('{"rain":"2026-12-11","met":2,"told":5}')).toEqual({ rain: '2026-12-11', met: 2, told: 5 });
    expect(parseGardenSeen('{"rain":"2026-12-11","met":2}')).toEqual({ rain: '2026-12-11', met: 2, told: null });
    expect(parseGardenSeen('{"rain":"yesterday","met":-1,"told":"5"}')).toEqual({ rain: null, met: null, told: null });
    expect(parseGardenSeen('not json')).toEqual({ rain: null, met: null, told: null });
    expect(parseGardenSeen(null)).toEqual({ rain: null, met: null, told: null });
  });

  it('names the learner’s own day on this phone', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });

  it('waits for the store before saying what was seen, and keeps what is marked for that account', async () => {
    const store = memoryStore({ [gardenSeenKey('u1')]: JSON.stringify({ rain: '2026-12-10', met: 1 }) });
    const { result } = renderHook(() => useGardenSeen('u1', store));
    expect(result.current.loaded).toBe(false);
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.seen).toEqual({ rain: '2026-12-10', met: 1, told: null });
    act(() => {
      result.current.markRain('2026-12-11');
      result.current.markMet(3);
      result.current.markTold(4);
    });
    expect(result.current.seen).toEqual({ rain: '2026-12-11', met: 3, told: 4 });
    expect(JSON.parse(store.data.get(gardenSeenKey('u1'))!)).toEqual({ rain: '2026-12-11', met: 3, told: 4 });
    // A count never goes back down.
    act(() => {
      result.current.markMet(1);
      result.current.markTold(2);
    });
    expect(result.current.seen.met).toBe(3);
    expect(result.current.seen.told).toBe(4);
  });
});

describe('the animal that arrives', () => {
  it('is none before the first has come', () => {
    expect(arrivingVisitor([], null)).toBeNull();
  });

  it('is only the newest on a phone that has greeted none, and none once all are greeted', () => {
    expect(arrivingVisitor(['butterflies', 'hedgehog', 'hoopoe'], null)).toEqual({ kind: 'hoopoe', greeted: 3 });
    expect(arrivingVisitor(['butterflies', 'hedgehog', 'hoopoe'], 2)).toEqual({ kind: 'hoopoe', greeted: 3 });
    expect(arrivingVisitor(['butterflies', 'hedgehog', 'hoopoe'], 3)).toBeNull();
  });

  it('is each in turn when two came at once', () => {
    expect(arrivingVisitor(['butterflies', 'tortoise', 'cat'], 1)).toEqual({ kind: 'tortoise', greeted: 2 });
    expect(arrivingVisitor(['butterflies', 'tortoise', 'cat'], 2)).toEqual({ kind: 'cat', greeted: 3 });
  });
});

describe('the animals on somebody’s hill', () => {
  it('are none in a garden from a server that does not know them', () => {
    expect(animalsOn({ level: 1, things: [] }, '2026-12-25')).toEqual([]);
  });

  it('are those with something to do there first, each on a free square', () => {
    const animals = animalsOn({ level: 1, things: [{ kind: 'bench', u: 3, v: 3, stage: 2 }], visitors: ['butterflies', 'hedgehog', 'hoopoe', 'tortoise', 'cat'] }, '2026-12-25', ['cat']);
    expect(animals).toHaveLength(3);
    expect(animals[0]).toEqual({ kind: 'cat', u: 3, v: 4 });
    expect(new Set(animals.map((a) => `${a.u},${a.v}`)).size).toBe(3);
  });
});
