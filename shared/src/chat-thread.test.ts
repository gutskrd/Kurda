import { describe, expect, it } from 'vitest';
import { dayLabel, endsAMoment, groupMessages, isEmojiOnly, placeMessages, timeLabel, type DayWords } from './chat-thread.js';

const WORDS: DayWords = { locale: 'en-GB', today: 'Today', yesterday: 'Yesterday', earlier: 'Earlier' };

/** Local-time ISO for a date, so the tests read the same in any time zone. */
function local(y: number, m: number, d: number, hh: number, mm: number): string {
  return new Date(y, m - 1, d, hh, mm).toISOString();
}

/** A message at a local time. */
const msg = (id: string, senderId: string, iso: string) => ({ id, senderId, createdAt: iso });

/** A message at a local time on a day of October 2026. */
const at = (id: string, senderId: string, day: number, hour: number, minute = 0) => msg(id, senderId, local(2026, 10, day, hour, minute));

const NOW = new Date(2026, 9, 20, 18, 0);

describe('groupMessages', () => {
  const noon = new Date(2026, 8, 4, 12, 0);

  it('keeps a one-tap thanks out of the bubbles around it, as an event run of its own', () => {
    const sections = groupMessages(
      [msg('1', 'a', local(2026, 9, 4, 10, 0)), { ...msg('2', 'a', local(2026, 9, 4, 10, 1)), kind: 'thanks' }, msg('3', 'a', local(2026, 9, 4, 10, 2))],
      noon,
    );
    const runs = sections[0]!.runs;
    expect(runs.map((r) => r.messages.map((m) => m.id))).toEqual([['1'], ['2'], ['3']]);
    expect(runs.map((r) => r.event === true)).toEqual([false, true, false]);
  });

  it('keeps a burst from one sender in a single run', () => {
    const sections = groupMessages(
      [msg('1', 'a', local(2026, 9, 4, 10, 0)), msg('2', 'a', local(2026, 9, 4, 10, 1)), msg('3', 'a', local(2026, 9, 4, 10, 3))],
      noon,
    );
    expect(sections).toHaveLength(1);
    expect(sections[0]!.runs).toHaveLength(1);
    expect(sections[0]!.runs[0]!.messages.map((m) => m.id)).toEqual(['1', '2', '3']);
  });

  it('starts a new run when the sender changes', () => {
    const sections = groupMessages(
      [msg('1', 'a', local(2026, 9, 4, 10, 0)), msg('2', 'b', local(2026, 9, 4, 10, 1)), msg('3', 'a', local(2026, 9, 4, 10, 2))],
      noon,
    );
    expect(sections[0]!.runs.map((r) => r.senderId)).toEqual(['a', 'b', 'a']);
  });

  it('starts a new run after a long gap from the same sender', () => {
    const sections = groupMessages([msg('1', 'a', local(2026, 9, 4, 10, 0)), msg('2', 'a', local(2026, 9, 4, 11, 0))], noon);
    expect(sections[0]!.runs).toHaveLength(2);
  });

  it('splits at midnight even for an unbroken burst', () => {
    const sections = groupMessages([msg('1', 'a', local(2026, 9, 3, 23, 59)), msg('2', 'a', local(2026, 9, 4, 0, 0))], noon);
    expect(sections.map((s) => s.label)).toEqual(['Yesterday', 'Today']);
  });

  it('groups by local day, not UTC', () => {
    // Built from local parts, so this is one in the morning wherever the test runs.
    const sections = groupMessages([msg('1', 'a', local(2026, 9, 4, 1, 0))], noon);
    expect(sections[0]!.label).toBe('Today');
  });

  it('never merges a message whose timestamp will not parse', () => {
    const sections = groupMessages([msg('1', 'a', local(2026, 9, 4, 10, 0)), msg('2', 'a', 'not-a-date'), msg('3', 'a', local(2026, 9, 4, 10, 1))], noon);
    expect(sections.map((s) => s.day)).toEqual(['2026-09-04', 'unknown', '2026-09-04']);
    expect(sections[1]!.label).toBe('Earlier');
  });

  it('returns nothing for an empty thread', () => {
    expect(groupMessages([])).toEqual([]);
  });
});

describe('endsAMoment', () => {
  const iso = (h: number, m: number): string => local(2026, 5, 20, h, m);
  const run = (senderId: string, ...times: string[]) => ({
    senderId,
    messages: times.map((createdAt, i) => ({ id: `${senderId}-${createdAt}-${i}`, senderId, createdAt })),
  });

  it('is the last run of a day, and the last before a pause of ten minutes', () => {
    const runs = [run('a', iso(10, 0)), run('b', iso(10, 1), iso(10, 3)), run('a', iso(10, 12)), run('b', iso(10, 22))];
    // Nine minutes is still the same moment; ten is a pause.
    expect(runs.map((_, i) => endsAMoment(runs, i))).toEqual([false, false, true, true]);
  });

  it('gives a run its time when a timestamp will not parse, rather than guess', () => {
    const runs = [run('a', 'not a date'), run('b', iso(10, 1))];
    expect(endsAMoment(runs, 0)).toBe(true);
  });
});

describe('placeMessages', () => {
  it('reads one person’s messages in a row as one run: the first, the ones between, the last', () => {
    const places = placeMessages([at('a', 'u1', 20, 10, 0), at('b', 'u1', 20, 10, 1), at('c', 'u1', 20, 10, 2), at('d', 'u2', 20, 10, 3)], NOW, WORDS);
    expect([places.get('a')!.first, places.get('a')!.last]).toEqual([true, false]);
    expect([places.get('b')!.first, places.get('b')!.last]).toEqual([false, false]);
    expect([places.get('c')!.first, places.get('c')!.last]).toEqual([false, true]);
    expect([places.get('d')!.first, places.get('d')!.last]).toEqual([true, true]);
  });

  it('keeps a one-tap thanks out of the runs around it, so the bubbles on either side close their own runs', () => {
    const places = placeMessages([at('a', 'u1', 20, 10, 0), { ...at('b', 'u1', 20, 10, 1), kind: 'thanks' }, at('c', 'u1', 20, 10, 2)], NOW, WORDS);
    for (const id of ['a', 'b', 'c']) expect([places.get(id)!.first, places.get(id)!.last], id).toEqual([true, true]);
  });

  it('starts a new run after five minutes, even for the same sender', () => {
    const places = placeMessages([at('a', 'u1', 20, 10, 0), at('b', 'u1', 20, 10, 6)], NOW, WORDS);
    expect(places.get('a')!.last).toBe(true);
    expect(places.get('b')!.first).toBe(true);
  });

  it('names a day over its first message only, and a new day always starts a new run', () => {
    const places = placeMessages([at('a', 'u1', 19, 23, 58), at('b', 'u1', 20, 0, 1), at('c', 'u1', 20, 0, 2)], NOW, WORDS);
    expect(places.get('a')!.day).toBe('Yesterday');
    expect(places.get('b')!.day).toBe('Today');
    expect(places.get('c')!.day).toBeNull();
    // Two minutes apart, but midnight is between them.
    expect(places.get('a')!.last).toBe(true);
    expect(places.get('b')!.first).toBe(true);
  });

  it('says the time once a moment: under the run a pause follows, and the last of a day', () => {
    const places = placeMessages(
      [at('a', 'u1', 20, 10, 0), at('b', 'u2', 20, 10, 1), at('c', 'u1', 20, 10, 2), at('d', 'u2', 20, 11, 0), at('e', 'u2', 20, 11, 1)],
      NOW,
      WORDS,
    );
    // A lively exchange: no column of the same minute down its side.
    expect(places.get('a')!.timed).toBe(false);
    expect(places.get('b')!.timed).toBe(false);
    // The talk paused here for most of an hour.
    expect(places.get('c')!.timed).toBe(true);
    // The time belongs to the last message of the run, not to each of them.
    expect(places.get('d')!.timed).toBe(false);
    expect(places.get('e')!.timed).toBe(true);
  });

  it('keeps a message whose time will not parse on its own, under the earlier heading', () => {
    const places = placeMessages([{ id: 'x', senderId: 'u1', createdAt: 'not a date' }, at('a', 'u1', 20, 10, 0)], NOW, WORDS);
    expect(places.get('x')).toEqual({ day: 'Earlier', first: true, last: true, timed: true });
    expect(places.get('a')!.first).toBe(true);
  });
});

describe('dayLabel', () => {
  it('names today and yesterday, the rest of the week by weekday, and anything older by date', () => {
    expect(dayLabel(new Date(2026, 9, 20, 9), NOW, WORDS)).toBe('Today');
    expect(dayLabel(new Date(2026, 9, 19, 23), NOW, WORDS)).toBe('Yesterday');
    expect(dayLabel(new Date(2026, 9, 16, 12), NOW, WORDS)).toBe('Friday');
    expect(dayLabel(new Date(2026, 9, 1, 12), NOW, WORDS)).toBe('1 October');
    // Another year says which.
    expect(dayLabel(new Date(2025, 2, 3, 12), NOW, WORDS)).toBe('3 March 2025');
  });

  it('falls back to English names and the device’s language when given no words', () => {
    expect(dayLabel(new Date(2026, 9, 20, 9), NOW)).toBe('Today');
    expect(dayLabel(new Date(2026, 9, 19, 9), NOW)).toBe('Yesterday');
    expect(dayLabel(new Date(2026, 9, 16, 12), NOW)).toBe(new Date(2026, 9, 16).toLocaleDateString(undefined, { weekday: 'long' }));
  });

  it('writes a date in the device’s language when the asked-for language is not one it knows', () => {
    expect(dayLabel(new Date(2026, 9, 1, 12), NOW, { locale: 'not a locale' })).toContain('1');
  });
});

describe('timeLabel', () => {
  it('writes the time on the clock, and nothing for a time that will not parse', () => {
    expect(timeLabel(local(2026, 10, 20, 14, 5), 'en-GB')).toBe('14:05');
    // The hour as the apps write it elsewhere, with no zero before it.
    expect(timeLabel(local(2026, 10, 20, 19, 46), 'en-US')).toMatch(/^7:46\sPM$/);
    expect(timeLabel('not a date', 'en-GB')).toBe('');
  });
});

describe('isEmojiOnly', () => {
  it('is one to three emoji and nothing else', () => {
    for (const body of ['❤️', '😄', '👋', '👋🏽', '🙋 😄', '😀 😀 😀', '🇳🇱', '👨‍👩‍👧', '👍👍👍']) expect(isEmojiOnly(body), body).toBe(true);
  });

  it('is not words, not words with an emoji, not four emoji, not nothing', () => {
    for (const body of ['spas', 'spas ❤️', 'Silav 👋', 'ok', '😄😄😄😄', '', '   ', '123', '#1', ':)']) expect(isEmojiOnly(body), body).toBe(false);
    expect(isEmojiOnly(null)).toBe(false);
    expect(isEmojiOnly(undefined)).toBe(false);
  });

  it('counts a joined emoji, a skin tone and a flag as one each', () => {
    // A family is four people joined into one picture.
    expect(isEmojiOnly('👨‍👩‍👧‍👦')).toBe(true);
    expect(isEmojiOnly('👍🏽👍🏽👍🏽')).toBe(true);
    expect(isEmojiOnly('🧑🏽‍🤝‍🧑🏻')).toBe(true);
    // Two halves make one flag.
    expect(isEmojiOnly('🇩🇪🇳🇱🇫🇷')).toBe(true);
    expect(isEmojiOnly('🇩🇪🇳🇱🇫🇷🇪🇸')).toBe(false);
  });

  it('counts a keycap and a regional flag as one each', () => {
    expect(isEmojiOnly('1️⃣')).toBe(true);
    expect(isEmojiOnly('#️⃣ 2️⃣ *⃣')).toBe(true);
    expect(isEmojiOnly('1️⃣2️⃣3️⃣4️⃣')).toBe(false);
    // A black flag with the tags that make it Scotland's.
    expect(isEmojiOnly('🏴\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}')).toBe(true);
  });
});
