// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { act, renderHook, waitFor } from '@testing-library/react';
import { VISITOR_BEAUTY, isOpen } from '@kurda/shared';
import { memoryStore } from '../keyboard/deviceStore';
import { arrivingVisitor, gardenSeenKey, localDay, parseGardenSeen, useGardenSeen, visitorSquare } from './visits';

/* What the phone remembers of a garden’s moments, the animal that arrives, and the square it stands on. */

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
    expect(arrivingVisitor(VISITOR_BEAUTY.butterflies - 1, null)).toBeNull();
  });

  it('is only the newest met on a phone that has greeted none, and none once all met are greeted', () => {
    expect(arrivingVisitor(VISITOR_BEAUTY.hoopoe, null)).toEqual({ kind: 'hoopoe', greeted: 3 });
    expect(arrivingVisitor(VISITOR_BEAUTY.hoopoe, 2)).toEqual({ kind: 'hoopoe', greeted: 3 });
    expect(arrivingVisitor(VISITOR_BEAUTY.hoopoe, 3)).toBeNull();
  });

  it('is each in turn when two were met at once', () => {
    expect(arrivingVisitor(VISITOR_BEAUTY.hoopoe, 1)).toEqual({ kind: 'hedgehog', greeted: 2 });
    expect(arrivingVisitor(VISITOR_BEAUTY.hoopoe, 2)).toEqual({ kind: 'hoopoe', greeted: 3 });
  });
});

describe('where a visiting animal stands', () => {
  it('stands on the free open square nearest the front, nearest the middle of that row', () => {
    const at = visitorSquare(1, []);
    expect(isOpen(at[0], at[1], 1)).toBe(true);
    expect(at).toEqual([4, 4]);
  });

  it('never stands where something stands, and stands beside the land when the hill is full', () => {
    const at = visitorSquare(1, [{ u: 4, v: 4 }]);
    expect(at).not.toEqual([4, 4]);
    expect(at[0] + at[1]).toBe(7);
    const all = Array.from({ length: 9 }, (_, i) => ({ u: 2 + Math.floor(i / 3), v: 2 + (i % 3) }));
    expect(visitorSquare(1, all)).toEqual([5, 4]);
    const hill = Array.from({ length: 49 }, (_, i) => ({ u: Math.floor(i / 7), v: i % 7 }));
    expect(visitorSquare(3, hill)).toEqual([7, 6]);
  });
});
