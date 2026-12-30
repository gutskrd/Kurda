import { describe, expect, it } from 'vitest';
import { DAYS_PLAN, FIRST_VIEWS, dayNormals, dayQuality, dayScore, daysWorthKeeping, endsUsually, layOutDays, type DayCandidate } from './dayOrder.js';

let n = 0;
const day = (over: Partial<DayCandidate> = {}): DayCandidate => {
  n += 1;
  return {
    id: `d${String(n).padStart(3, '0')}`, author: `a${n}`, kind: 'photo', ms: null, hours: 2, newcomer: false, dialect: 'kmr',
    seen: 100, reactions: 20, loves: 0, shares: 0, ended: 0, left: 0, reports: 0, circle: false, sameDialect: false, liked: 0, roll: 0.5, ...over,
  };
};
const video = (over: Partial<DayCandidate> = {}): DayCandidate => day({ kind: 'video', ms: 15_000, ended: 35, ...over });
const NORMALS = { video: 0.6, still: 0.2 };
const ids = (days: readonly DayCandidate[]): string[] => days.map((d) => d.id);

describe('how well a day was met', () => {
  it('starts at normal, and a few views move it little', () => {
    expect(dayQuality(day({ seen: 0, reactions: 0 }), NORMALS)).toBeCloseTo(1);
    const once = dayQuality(day({ seen: 1, reactions: 1 }), NORMALS);
    expect(once).toBeGreaterThan(1);
    expect(once).toBeLessThan(1.4);
  });

  it('goes by the share of those who saw it, not by how many did', () => {
    const large = day({ seen: 1000, reactions: 100 });
    const small = day({ seen: 60, reactions: 24 });
    expect(dayQuality(small, NORMALS)).toBeGreaterThan(dayQuality(large, NORMALS));
  });

  it('counts sending it on for more than a reaction, and a report against it', () => {
    const plain = dayQuality(day(), NORMALS);
    expect(dayQuality(day({ shares: 5 }), NORMALS)).toBeGreaterThan(dayQuality(day({ reactions: 25 }), NORMALS));
    expect(dayQuality(day({ reports: 1 }), NORMALS)).toBeLessThan(plain);
  });

  it('gives a short video nothing for being short', () => {
    expect(endsUsually(3000)).toBeGreaterThan(endsUsually(15_000));
    // Seen to the end by as many as usually do for their length, both are as good.
    const short = video({ ms: 3000, seen: 1000, ended: Math.round(1000 * endsUsually(3000)) });
    const long = video({ ms: 15_000, seen: 1000, ended: Math.round(1000 * endsUsually(15_000)) });
    expect(dayQuality(short, NORMALS)).toBeCloseTo(dayQuality(long, NORMALS), 2);
    expect(dayQuality(video({ left: 60 }), NORMALS)).toBeLessThan(dayQuality(video(), NORMALS));
  });

  it('holds videos and still days each to their own normal', () => {
    const still = Array.from({ length: 20 }, () => day({ seen: 200, reactions: 20 }));
    const moving = Array.from({ length: 20 }, () => video({ seen: 200, reactions: 60, ended: 120 }));
    const normals = dayNormals([...still, ...moving]);
    expect(normals.video).toBeGreaterThan(2 * normals.still);
    expect(dayQuality(still[0]!, normals)).toBeCloseTo(dayQuality(moving[0]!, normals), 0);
  });
});

describe('the order days come by in', () => {
  it('puts the fresher first, and the nearer', () => {
    expect(ids(layOutDays([day({ id: 'old', hours: 20 }), day({ id: 'new', hours: 1 })], NORMALS))).toEqual(['new', 'old']);
    expect(dayScore(day({ liked: 2 }), NORMALS)).toBeGreaterThan(dayScore(day({ circle: true }), NORMALS));
    expect(dayScore(day({ circle: true }), NORMALS)).toBeGreaterThan(dayScore(day(), NORMALS));
  });

  it('takes one day of a person, and no more than a visit needs', () => {
    const many = [day({ author: 'x' }), day({ author: 'x' }), ...Array.from({ length: 30 }, () => day())];
    const out = layOutDays(many, NORMALS);
    expect(out).toHaveLength(DAYS_PLAN);
    expect(new Set(out.map((d) => d.author)).size).toBe(out.length);
  });

  it('keeps every third place for the day whose first views run out of time', () => {
    const good = Array.from({ length: 10 }, () => day({ reactions: 60 }));
    const few = day({ id: 'few', seen: FIRST_VIEWS - 1, reactions: 0, hours: 18 });
    const fresher = day({ id: 'fresher', seen: 3, reactions: 0, hours: 12 });
    const out = ids(layOutDays([...good, few, fresher], NORMALS));
    expect([out[1], out[4]]).toEqual(['few', 'fresher']);
    // Seen by enough, one that was met badly has no place kept.
    expect(ids(layOutDays([...good, day({ id: 'dull', reactions: 0, hours: 18 })], NORMALS))[1]).not.toBe('dull');
  });

  it('changes the kinds: two alike may follow each other, never three', () => {
    const out = layOutDays([...Array.from({ length: 6 }, () => day({ reactions: 60 })), ...Array.from({ length: 3 }, () => day({ kind: 'words', reactions: 5 }))], NORMALS);
    for (let i = 2; i < 8; i++) expect(new Set(out.slice(i - 2, i + 1).map((d) => d.kind)).size).toBeGreaterThan(1);
  });

  it('shows one that several people reported to nobody more', () => {
    expect(layOutDays([day({ reports: 3, seen: 20 })], NORMALS)).toEqual([]);
    expect(layOutDays([day({ reports: 3, seen: 5000, reactions: 1000 })], NORMALS)).toHaveLength(1);
  });

  it('does not show everybody the same one first', () => {
    const [a, b] = [day({ id: 'a' }), day({ id: 'b' })];
    expect(ids(layOutDays([{ ...a, roll: 0.9 }, { ...b, roll: 0.1 }], NORMALS))[0]).toBe('a');
    expect(ids(layOutDays([{ ...a, roll: 0.1 }, { ...b, roll: 0.9 }], NORMALS))[0]).toBe('b');
  });
});

describe('what is kept of all days for every reader to choose from', () => {
  it('is the best met and those still without their first views', () => {
    const met = Array.from({ length: 400 }, (_, i) => day({ reactions: i % 60 }));
    const unseen = Array.from({ length: 100 }, (_, i) => day({ seen: 0, reactions: 0, hours: i / 5 }));
    const kept = daysWorthKeeping([...met, ...unseen], NORMALS);
    expect(kept.length).toBeLessThanOrEqual(210);
    expect(new Set(kept.map((d) => d.id)).size).toBe(kept.length);
    expect(kept.filter((d) => d.seen === 0).length).toBeGreaterThanOrEqual(60);
  });
});
