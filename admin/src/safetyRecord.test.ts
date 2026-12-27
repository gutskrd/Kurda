// @vitest-environment jsdom
/** The words a record is read in: how often, how long, and what came of it. */
import { describe, expect, it } from 'vitest';
import { recordFigures, sanctionLength } from './safetyRecord';
import { safetyRecord } from './test/moderation';

const DAY = 86_400;
const short = (over: Parameters<typeof safetyRecord>[0]): string[] =>
  recordFigures(safetyRecord(over))
    .filter((f) => f.times > 0)
    .map((f) => f.short);

describe('a record in words', () => {
  it('says how often, how long in all, and which is in force', () => {
    const bans = { times: 2, seconds: 10 * DAY, lifted: 1, now: true, forever: false };
    expect(short({ reports: 5, reporters: 4, upheld: 2, cleared: 1, warnings: 2, removals: 3, bans })).toEqual([
      'reported 5 times (2 led to action)',
      'warned twice',
      '3 taken down',
      'banned twice (10 days in all)',
    ]);
    const ban = recordFigures(safetyRecord({ bans })).at(-1)!;
    expect(ban).toMatchObject({ now: true, more: ['in force now', '10 days in all', '1 lifted early'] });
  });

  it('says when nothing came of the reports, and that a ban has no end', () => {
    expect(short({ reports: 2, reporters: 1, cleared: 2 })).toEqual(['reported twice (no rule broken)']);
    expect(short({ reports: 1, reporters: 1 })).toEqual(['reported once']);
    expect(short({ bans: { times: 1, seconds: 60, lifted: 0, now: true, forever: true } })).toEqual(['banned once (no end)']);
  });

  it('gives a mute and a ban their length, and none to what happens once', () => {
    const at = { startsAt: '2026-10-01T10:00:00.000Z', endsAt: '2026-10-08T10:00:00.000Z' };
    expect(sanctionLength({ kind: 'suspension', ...at })).toBe('7 days');
    expect(sanctionLength({ kind: 'chat_mute', startsAt: at.startsAt, endsAt: '2026-10-02T10:00:00.000Z' })).toBe('24 h');
    expect(sanctionLength({ kind: 'permanent_ban', startsAt: at.startsAt, endsAt: null })).toBe('No end');
    expect(sanctionLength({ kind: 'warning', startsAt: at.startsAt, endsAt: null })).toBeNull();
  });
});
