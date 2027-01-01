import { describe, expect, it } from 'vitest';
import { asBefore } from './asBefore';

const answer = () => ({ garden: { level: 2, things: [{ id: 'a', kind: 'rose', at: [1, 2] }, { id: 'b', kind: 'fig', at: [3, 4] }] }, at: null as string | null });

describe('an answer that came again', () => {
  it('is the one before when it says the same', () => {
    const was = answer();
    expect(asBefore(was, answer())).toBe(was);
  });

  it('keeps every part that did not change', () => {
    const was = answer();
    const next = answer();
    next.garden.things[1]!.kind = 'pear';
    const now = asBefore(was, next);
    expect(now).toEqual(next);
    expect(now).not.toBe(was);
    expect(now.garden.things).not.toBe(was.garden.things);
    expect(now.garden.things[0]).toBe(was.garden.things[0]);
    expect(now.garden.things[1]!.at).toBe(was.garden.things[1]!.at);
  });

  it('knows an entry again by its name when the list has moved on', () => {
    const was = [{ id: 'a', n: 1 }, { id: 'b', n: 2 }];
    const now = asBefore(was, [{ id: 'new', n: 9 }, { id: 'a', n: 1 }, { id: 'b', n: 3 }]);
    expect(now).toEqual([{ id: 'new', n: 9 }, { id: 'a', n: 1 }, { id: 'b', n: 3 }]);
    expect(now[1]).toBe(was[0]);
    expect(now[2]).not.toBe(was[1]);
  });

  it('sees what was taken away, added or emptied', () => {
    expect(asBefore([1, 2, 3], [1, 2])).toEqual([1, 2]);
    expect(asBefore({ a: 1, b: 2 }, { a: 1 })).toEqual({ a: 1 });
    expect(asBefore({ a: 1 }, { a: 1, b: undefined })).toEqual({ a: 1, b: undefined });
    expect('b' in asBefore({ a: 1 } as { a: number; b?: number }, { a: 1, b: undefined })).toBe(true);
    expect(asBefore({ a: { x: 1 } }, { a: null })).toEqual({ a: null });
    expect(asBefore(null, { a: 1 })).toEqual({ a: 1 });
    expect(asBefore([{ id: 'a' }], null)).toBeNull();
  });

  it('gives back the new answer itself where nothing of the old one is in it, and never looks into what is not plain', () => {
    const next = { a: 2 };
    expect(asBefore({ a: 1 }, next)).toBe(next);
    const day = new Date(5);
    expect(asBefore({ day: new Date(5) }, { day }).day).toBe(day);
  });

  it('leaves both answers as they were', () => {
    const was = answer();
    const next = answer();
    next.garden.level = 3;
    asBefore(was, next);
    expect(was).toEqual(answer());
    expect(next.garden.level).toBe(3);
    expect(next.garden.things).not.toBe(was.garden.things);
  });
});
